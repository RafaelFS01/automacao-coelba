import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page, type Response } from 'playwright';
import type { ScrapedConsumerUnit, NeoenergiaStatus } from '@neoenergia/shared';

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
  const spinner = page.locator('app-spinner .loading-spinner');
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
  console.log('[debug] URL after login:', page.url());
  await page.pause();

  // Navigate via hash change so Angular Router processes the route
  await page.evaluate(() => {
    window.location.hash = '#/home/selecionar-estado';
  });
  await waitForSpinner(page);

  const stateOption = page.locator('mat-card.card-estado', { hasText: config.state }).first();
  await stateOption.waitFor({ state: 'visible', timeout: 15000 });
  await stateOption.click();
  await waitForSpinner(page);
  console.log('[debug] URL after state select:', page.url());

  if (!page.url().includes('meus-imoveis')) {
    await page.goto('https://agenciavirtual.neoenergia.com/#/home/meus-imoveis', {
      waitUntil: 'domcontentloaded',
    });
    await waitForSpinner(page);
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

  const browser = await chromium.launch({
    headless: config.headless,
    channel: 'chrome',
  });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  try {
    await loginAndSelectState(page, config);
    const units = await extractUnits(page);
    console.log(`Found ${units.length} consumer units.`);

    const activeUnits = units.filter((u) => u.status_neoenergia === 'LIGADA');
    for (const unit of activeUnits) {
      console.log(`Inspecting active UC ${unit.numero_uc}...`);
      const detach = attachNetworkDebugListener(page, unit.numero_uc);

      try {
        const card = page.locator('app-uc-list-item', { hasText: unit.numero_uc }).first();
        await card.click();
        await page.waitForURL(/#\/home$/, { timeout: 20000 });
        await page.waitForTimeout(3000);

        // Navigate to consumption history to ensure consumption APIs are triggered
        await page.goto('https://agenciavirtual.neoenergia.com/#/home/servicos/historico-de-consumo', {
          waitUntil: 'domcontentloaded',
        });
        await page.waitForTimeout(4000);
      } finally {
        detach();
      }

      await page.goto('https://agenciavirtual.neoenergia.com/#/home/meus-imoveis', {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('app-uc-list-item', { timeout: 20000 });
    }

    return { unitsFound: units.length, activeInspected: activeUnits.length, units };
  } catch (error) {
    const screenshotPath = path.join(DEBUG_DIR, `error_${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
    console.error(`Saved error screenshot to ${screenshotPath}`);
    throw error;
  } finally {
    await browser.close();
  }
}
