import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page, type Response } from 'patchright';
import type {
  ScrapedConsumerUnit,
  ScrapedConsumptionReading,
  NeoenergiaStatus,
} from '@neoenergia/shared';
import { getSupabaseClient } from '../lib/supabase.js';

export interface ScraperConfig {
  doc: string;
  pass: string;
  state: string;
  headless: boolean;
}

const PORTAL_LOGIN_URL = 'https://agenciavirtual.neoenergia.com/#/login';
const DEBUG_DIR = path.resolve(process.cwd(), 'debug');

const API_KEYWORDS = ['consumo', 'fatura', 'historico', 'billing', 'invoice', 'leitura'];

async function ensureDebugDir(): Promise<void> {
  await fs.mkdir(DEBUG_DIR, { recursive: true });
}

function sanitizeFilename(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
}

function parsePtBrNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const normalized = value.trim().replace(/\./g, '').replace(',', '.');
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toYearMonth(mesReferencia: string): string {
  const clean = mesReferencia.trim();
  const parts = clean.split('/');
  if (parts.length !== 2) return clean;
  // Handles both "11/2026" and "2026/11"
  return parts[0].length === 4 ? `${parts[0]}-${parts[1].padStart(2, '0')}` : `${parts[1]}-${parts[0].padStart(2, '0')}`;
}

function toIsoDate(dateStr: string | null | undefined): string | null {
  if (!dateStr || dateStr.startsWith('00/00') || dateStr.startsWith('0000-00')) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parts = dateStr.trim().split('/');
  if (parts.length !== 3) return null;
  return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
}

function parseDaysBetween(startBr: string | null | undefined, endBr: string | null | undefined): number | null {
  const startIso = toIsoDate(startBr);
  const endIso = toIsoDate(endBr);
  if (!startIso || !endIso) return null;
  const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return days > 0 ? days : null;
}

function parseConsumosPayload(
  numeroUc: string,
  consumosPayload: { historicoConsumo?: Array<Record<string, unknown>> },
  faturasPayload?: { faturas?: Array<Record<string, unknown>> } | null
): ScrapedConsumptionReading[] {
  const list = [...(consumosPayload.historicoConsumo ?? [])]
    .filter((item) => typeof item.mesReferencia === 'string')
    .sort((a, b) => toYearMonth(String(b.mesReferencia)).localeCompare(toYearMonth(String(a.mesReferencia))));

  const faturasMap = new Map<string, { valor: number; vencimento: string | null }>();

  for (const fat of faturasPayload?.faturas ?? []) {
    const mesRef = typeof fat.mesReferencia === 'string' ? toYearMonth(fat.mesReferencia) : null;
    if (!mesRef) continue;
    const valor = Number.parseFloat(String(fat.valorEmissao ?? '0'));
    const venc = toIsoDate(typeof fat.dataVencimento === 'string' ? fat.dataVencimento : null);
    if (!faturasMap.has(mesRef)) {
      faturasMap.set(mesRef, { valor: Number.isFinite(valor) ? valor : 0, vencimento: venc });
    }
  }

  return list.map((item, idx) => {
    const mesRef = toYearMonth(String(item.mesReferencia));
    const faturaComplemento = faturasMap.get(mesRef);
    const valorFatura =
      item.valorFatura !== undefined && item.valorFatura !== null
        ? parsePtBrNumber(String(item.valorFatura))
        : (faturaComplemento?.valor ?? null);

    let consumoKwh = parsePtBrNumber(item.consumoKw as string | number | null | undefined);
    let mediaDiariaKwh =
      item.mediadiaria !== undefined && item.mediadiaria !== null
        ? Number.parseFloat(String(item.mediadiaria)) || 0
        : null;

    // Fallback: when Neoenergia returns consumoKw = 0.00, compute consumption from meter readings (numeroLeitura)
    if (consumoKwh === 0 && idx < list.length - 1) {
      const currReading = parsePtBrNumber(item.numeroLeitura as string | number | null | undefined);
      const prevReading = parsePtBrNumber(list[idx + 1].numeroLeitura as string | number | null | undefined);
      if (currReading > 0 && prevReading > 0 && currReading >= prevReading) {
        consumoKwh = Number((currReading - prevReading).toFixed(2));
        const days = parseDaysBetween(
          typeof item.dataInicioPeriodoCalc === 'string' ? item.dataInicioPeriodoCalc : null,
          typeof item.dataFimPeriodoCalc === 'string' ? item.dataFimPeriodoCalc : null
        );
        if (days && (!mediaDiariaKwh || mediaDiariaKwh === 0)) {
          mediaDiariaKwh = Number((consumoKwh / days).toFixed(2));
        }
      }
    }

    return {
      numero_uc: numeroUc,
      mes_referencia: mesRef,
      consumo_kwh: consumoKwh,
      media_diaria_kwh: mediaDiariaKwh,
      valor_fatura_real: valorFatura,
      vencimento_fatura:
        toIsoDate(typeof item.dataVencimento === 'string' ? item.dataVencimento : null) ??
        faturaComplemento?.vencimento ??
        null,
    };
  });
}

function attachNetworkDebugListener(page: Page, ucNumber: string): () => void {
  let counter = 0;

  const onResponse = async (response: Response) => {
    const url = response.url();
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('application/json')) return;

    const lowerUrl = url.toLowerCase();
    const isRelevant = API_KEYWORDS.some((kw) => lowerUrl.includes(kw));
    if (!isRelevant) return;

    try {
      const payload = await response.json();
      counter += 1;
      const safeUc = sanitizeFilename(ucNumber);
      const urlPart = sanitizeFilename(new URL(url).pathname);
      const filename = `${safeUc}_${String(counter).padStart(2, '0')}_${urlPart}.json`;
      await fs.writeFile(
        path.join(DEBUG_DIR, filename),
        JSON.stringify({ url, status: response.status(), payload }, null, 2),
        'utf-8'
      );
      console.log(`[debug] Saved JSON response: ${filename}`);
    } catch {
      // Ignore responses whose body cannot be parsed as JSON
    }
  };

  page.on('response', onResponse);
  return () => page.off('response', onResponse);
}

async function waitForSpinner(page: Page, timeout = 60000): Promise<void> {
  await page.waitForTimeout(300);
  const spinner = page.locator('app-spinner .loading-spinner, text=/Aguarde um instante/i').first();
  if (await spinner.isVisible().catch(() => false)) {
    await spinner.waitFor({ state: 'hidden', timeout });
  }
}

async function loginAndSelectState(page: Page, config: ScraperConfig): Promise<void> {
  await page.goto(PORTAL_LOGIN_URL, { waitUntil: 'domcontentloaded' });
  await waitForSpinner(page);

  const openLoginBtn = page.getByRole('button', { name: /login/i }).first();
  await openLoginBtn.click();

  const docInput = page.getByLabel(/CPF\/CNPJ/i).or(page.locator('mat-dialog-container input').first());
  const passInput = page.getByLabel(/Senha/i).or(page.locator('mat-dialog-container input[type="password"]'));

  await docInput.waitFor({ state: 'visible', timeout: 15000 });
  await docInput.click();
  await docInput.fill(config.doc);
  await passInput.click();
  await passInput.fill(config.pass);

  const submitBtn = page.getByRole('button', { name: /entrar/i });
  await submitBtn.click();

  // Wait until the login modal closes and the authenticated header appears
  await page.locator('text=/Olá,/i').first().waitFor({ state: 'visible', timeout: 45000 });
  await waitForSpinner(page);

  // Give the Angular router time to settle on selecionar-estado or meus-imoveis (important on slower 1-vCPU Cloud Run)
  await page
    .waitForURL(/#\/home\/(selecionar-estado|meus-imoveis)/, { timeout: 25000 })
    .catch(() => {});
  await waitForSpinner(page);
  console.log('[debug] URL after login:', page.url());

  const stateOption = page.locator('mat-card.card-estado', { hasText: config.state }).first();
  if (
    page.url().includes('selecionar-estado') ||
    (await stateOption.isVisible().catch(() => false))
  ) {
    await stateOption.waitFor({ state: 'visible', timeout: 15000 });
    await stateOption.click();
    await page.waitForURL(/#\/home\/meus-imoveis/, { timeout: 30000 });
    await waitForSpinner(page);
    console.log('[debug] URL after state select:', page.url());
  }
}

async function extractUnits(page: Page): Promise<ScrapedConsumerUnit[]> {
  await page.waitForSelector('app-uc-list-item', { timeout: 20000 });
  const items = page.locator('app-uc-list-item');
  const count = await items.count();
  const units: ScrapedConsumerUnit[] = [];

  for (let i = 0; i < count; i++) {
    const item = items.nth(i);
    const numeroUc = (await item.locator('.col-uc-numero .unidade-consumidora-value').innerText()).trim();
    const codigoCliente = (await item.locator('.col-uc-codigo .unidade-consumidora-value').innerText()).trim();
    const endereco = (await item.locator('.endereco').innerText()).trim();
    const statusText = (await item.locator('.btn-status-imovel').innerText()).trim().toUpperCase();
    const status: NeoenergiaStatus = statusText.includes('DESLIGADA') ? 'DESLIGADA' : 'LIGADA';

    units.push({
      numero_uc: numeroUc,
      codigo_cliente: codigoCliente || null,
      endereco: endereco || null,
      status_neoenergia: status,
    });
  }

  return units;
}

export async function runScraperJob(config: ScraperConfig) {
  await ensureDebugDir();
  const supabase = getSupabaseClient();
  let logId: string | null = null;

  if (supabase) {
    const { data: logRow, error: logErr } = await supabase
      .from('logs_execucao_scraper')
      .insert({ status: 'RODANDO' })
      .select('id')
      .single();

    if (logErr) {
      console.warn('[supabase] Failed to create scraper log:', logErr.message);
    } else {
      logId = logRow.id;
    }
  }

  const profileDir = path.join(DEBUG_DIR, 'chrome-profile');
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: config.headless,
    channel: 'chrome',
    viewport: { width: 1366, height: 768 },
    args: ['--disable-blink-features=AutomationControlled'],
  });
  const page = context.pages()[0] ?? (await context.newPage());

  page.on('response', (res) => {
    if (res.status() >= 400) {
      console.log(`[HTTP ${res.status()}] ${res.request().method()} ${res.url()}`);
    }
  });

  try {
    await loginAndSelectState(page, config);
    const units = await extractUnits(page);
    console.log(`Found ${units.length} consumer units.`);

    const ucIdByNumber = new Map<string, string>();
    if (supabase && units.length > 0) {
      const { data: upsertedUnits, error: ucErr } = await supabase
        .from('unidades_consumidoras')
        .upsert(
          units.map((u) => ({
            numero_uc: u.numero_uc,
            codigo_cliente: u.codigo_cliente,
            endereco: u.endereco,
            status_neoenergia: u.status_neoenergia,
            updated_at: new Date().toISOString(),
          })),
          { onConflict: 'numero_uc' }
        )
        .select('id, numero_uc');

      if (ucErr) {
        console.warn('[supabase] Failed to upsert unidades_consumidoras:', ucErr.message);
      } else {
        for (const row of upsertedUnits ?? []) {
          ucIdByNumber.set(row.numero_uc, row.id);
        }
        console.log(`[supabase] Upserted ${ucIdByNumber.size} UCs.`);
      }
    }

    const activeUnits = units.filter((u) => u.status_neoenergia === 'LIGADA');
    const readingsByUc: Record<string, ScrapedConsumptionReading[]> = {};
    let ucsUpdated = 0;

    for (let idx = 0; idx < activeUnits.length; idx++) {
      const unit = activeUnits[idx];
      console.log(`Inspecting active UC ${unit.numero_uc}...`);

      let readings: ScrapedConsumptionReading[] = [];
      let lastError: unknown = null;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const detach = attachNetworkDebugListener(page, unit.numero_uc);
        let faturasPayload: { faturas?: Array<Record<string, unknown>> } | null = null;

        const onFaturaResponse = async (res: Response) => {
          if (res.url().includes('/faturas/ucs/faturas') && res.status() === 200) {
            faturasPayload = await res.json().catch(() => null);
          }
        };
        page.on('response', onFaturaResponse);

        try {
          await waitForSpinner(page);
          const card = page.locator('app-uc-list-item', { hasText: unit.numero_uc }).first();
          await card.click();
          await page.waitForURL(/#\/home$/, { timeout: 25000 });
          await waitForSpinner(page);

          const [consumosRes] = await Promise.all([
            page.waitForResponse(
              (res) => res.url().includes('/historicos/ucs/') && res.status() === 200,
              { timeout: 30000 }
            ),
            page.goto('https://agenciavirtual.neoenergia.com/#/home/servicos/historico-de-consumo', {
              waitUntil: 'domcontentloaded',
            }),
          ]);

          await waitForSpinner(page);
          const consumosPayload = (await consumosRes.json()) as {
            historicoConsumo?: Array<Record<string, unknown>>;
          };
          readings = parseConsumosPayload(unit.numero_uc, consumosPayload, faturasPayload);
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          console.warn(
            `[retry] UC ${unit.numero_uc} attempt ${attempt}/2 failed:`,
            err instanceof Error ? err.message : err
          );
          await page
            .goto('https://agenciavirtual.neoenergia.com/#/home/meus-imoveis', {
              waitUntil: 'domcontentloaded',
            })
            .catch(() => {});
          await waitForSpinner(page).catch(() => {});
        } finally {
          page.off('response', onFaturaResponse);
          detach();
        }
      }

      if (lastError) {
        console.error(`[error] Skipping UC ${unit.numero_uc} after 2 failed attempts.`);
      } else {
        readingsByUc[unit.numero_uc] = readings;
        ucsUpdated += 1;
        console.log(
          `[parsed] UC ${unit.numero_uc} (${readings.length} meses) — últimas 3 leituras:`,
          JSON.stringify(readings.slice(0, 3), null, 2)
        );

        const ucId = ucIdByNumber.get(unit.numero_uc);
        if (supabase && ucId && readings.length > 0) {
          const { error: readErr } = await supabase.from('leituras_consumo').upsert(
            readings.map((r) => ({
              uc_id: ucId,
              mes_referencia: r.mes_referencia,
              consumo_kwh: r.consumo_kwh,
              media_diaria_kwh: r.media_diaria_kwh,
              valor_fatura_real: r.valor_fatura_real,
              vencimento_fatura: r.vencimento_fatura,
              capturado_em: new Date().toISOString(),
            })),
            { onConflict: 'uc_id,mes_referencia' }
          );

          if (readErr) {
            console.warn(`[supabase] Failed to upsert readings for UC ${unit.numero_uc}:`, readErr.message);
          } else {
            console.log(`[supabase] Upserted ${readings.length} readings for UC ${unit.numero_uc}.`);
          }
        }
      }

      if (idx < activeUnits.length - 1) {
        const jitterMs = 2000 + Math.floor(Math.random() * 2000);
        await page.waitForTimeout(jitterMs);
      }

      await page.goto('https://agenciavirtual.neoenergia.com/#/home/meus-imoveis', {
        waitUntil: 'domcontentloaded',
      });
      await waitForSpinner(page);
      await page.waitForSelector('app-uc-list-item', { timeout: 25000 });
    }

    if (supabase && logId) {
      await supabase
        .from('logs_execucao_scraper')
        .update({
          status: 'SUCESSO',
          finalizado_em: new Date().toISOString(),
          ucs_encontradas: units.length,
          ucs_atualizadas: ucsUpdated,
        })
        .eq('id', logId);
    }

    return {
      unitsFound: units.length,
      activeInspected: activeUnits.length,
      units,
      latestReadings: Object.fromEntries(
        Object.entries(readingsByUc).map(([uc, list]) => [uc, list[0] ?? null])
      ),
    };
  } catch (error) {
    const filename = `error_${Date.now()}.png`;
    const screenshotPath = path.join(DEBUG_DIR, filename);
    const screenshotBuffer = await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => null);
    console.error(`Saved error screenshot to ${screenshotPath}`);

    let screenshotUrl: string | null = null;
    if (supabase && screenshotBuffer) {
      const { error: uploadErr } = await supabase.storage
        .from('scraper-screenshots')
        .upload(filename, screenshotBuffer, { contentType: 'image/png', upsert: true });

      if (!uploadErr) {
        // Bucket is private: store object path and generate signed URLs on demand in apps/web
        screenshotUrl = filename;
      } else {
        console.warn('[supabase] Failed to upload error screenshot:', uploadErr.message);
      }
    }

    if (supabase && logId) {
      await supabase
        .from('logs_execucao_scraper')
        .update({
          status: 'ERRO',
          finalizado_em: new Date().toISOString(),
          mensagem_erro: error instanceof Error ? error.message : String(error),
          screenshot_url: screenshotUrl,
        })
        .eq('id', logId);
    }

    throw error;
  } finally {
    await context.close();
  }
}
