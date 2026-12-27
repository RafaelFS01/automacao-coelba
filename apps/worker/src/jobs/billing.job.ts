import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import {
  calculateBilling,
  renderEmailTemplate,
  type ConfiguracoesSistema,
  type LeituraConsumo,
  type UnidadeConsumidora,
} from '@neoenergia/shared';
import { getSupabaseClient } from '../lib/supabase.js';

export interface BillingJobOptions {
  /** Force sending even if today is not the unit's scheduled day */
  ignoreDayCheck?: boolean;
  /** Restrict execution to a single UC */
  ucId?: string;
  /** Specific reference month ('YYYY-MM') */
  mesReferencia?: string;
  /** Allow resending even if an 'ENVIADO' log already exists */
  forceResend?: boolean;
}

export interface BillingJobResult {
  processed: number;
  sent: number;
  skipped: number;
  failed: number;
  details: Array<{
    ucId: string;
    numeroUc: string;
    mesReferencia: string | null;
    status: 'ENVIADO' | 'IGNORADO' | 'ERRO';
    reason?: string;
  }>;
}

function getCurrentDayInTimezone(tz: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    day: 'numeric',
  });
  return Number.parseInt(formatter.format(new Date()), 10);
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateBr(isoDate: string | null): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

async function sendEmail(params: {
  from: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ id?: string }> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();

  if (smtpUser && smtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number.parseInt(process.env.SMTP_PORT || '465', 10);
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user: smtpUser, pass: smtpPass },
    });

    const sender =
      params.from && !params.from.includes('seudominio.com.br') ? params.from : smtpUser;

    const info = await transporter.sendMail({
      from: sender,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });

    return { id: info.messageId };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (apiKey) {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from: params.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { id: data?.id };
  }

  throw new Error(
    'Nenhum provedor de e-mail configurado. Preencha SMTP_USER/SMTP_PASS (Gmail/SMTP) ou RESEND_API_KEY.'
  );
}

export async function runBillingJob(options: BillingJobOptions = {}): Promise<BillingJobResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase client is not configured (missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  }

  const timezone = process.env.CRON_TZ || 'America/Bahia';
  const todayDay = getCurrentDayInTimezone(timezone);

  const { data: configRow, error: configErr } = await supabase
    .from('configuracoes_sistema')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (configErr) {
    throw new Error(`Failed to load configuracoes_sistema: ${configErr.message}`);
  }

  const config: ConfiguracoesSistema = configRow ?? {
    id: 1,
    neoenergia_documento_enc: null,
    neoenergia_senha_enc: null,
    estado_padrao: 'Bahia',
    valor_kwh_padrao: 0,
    dia_envio_padrao: 10,
    email_remetente: 'cobranca@seudominio.com.br',
    email_assunto_template: 'Fatura de Energia - {{mes_referencia}} ({{uc_numero}})',
    email_html_template:
      '<p>Olá {{responsavel_nome}},</p><p>Sua fatura da UC {{uc_numero}} ({{mes_referencia}}) fechou em <strong>R$ {{valor_total}}</strong> ({{consumo_kwh}} kWh).</p>',
  };

  let query = supabase
    .from('unidades_consumidoras')
    .select('*')
    .eq('status_neoenergia', 'LIGADA')
    .not('responsavel_email', 'is', null);

  if (options.ucId) {
    query = query.eq('id', options.ucId);
  } else {
    query = query.eq('envio_email_ativo', true);
  }

  const { data: unitsData, error: unitsErr } = await query;
  if (unitsErr) {
    throw new Error(`Failed to load unidades_consumidoras: ${unitsErr.message}`);
  }

  const units = (unitsData ?? []) as UnidadeConsumidora[];
  const result: BillingJobResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    details: [],
  };

  for (const unit of units) {
    const email = unit.responsavel_email?.trim();
    if (!email) {
      result.skipped += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: null,
        status: 'IGNORADO',
        reason: 'Sem e-mail do responsável.',
      });
      continue;
    }

    const scheduledDay = unit.dia_envio_individual ?? config.dia_envio_padrao;
    if (!options.ignoreDayCheck && !options.ucId && scheduledDay !== todayDay) {
      result.skipped += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: null,
        status: 'IGNORADO',
        reason: `Dia de envio configurado (${scheduledDay}) difere de hoje (${todayDay}).`,
      });
      continue;
    }

    let readingQuery = supabase
      .from('leituras_consumo')
      .select('*')
      .eq('uc_id', unit.id)
      .order('mes_referencia', { ascending: false })
      .limit(1);

    if (options.mesReferencia) {
      readingQuery = supabase
        .from('leituras_consumo')
        .select('*')
        .eq('uc_id', unit.id)
        .eq('mes_referencia', options.mesReferencia)
        .limit(1);
    }

    const { data: readingsData, error: readingErr } = await readingQuery;
    if (readingErr) {
      result.failed += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: options.mesReferencia ?? null,
        status: 'ERRO',
        reason: readingErr.message,
      });
      continue;
    }

    const reading = (readingsData?.[0] ?? null) as LeituraConsumo | null;
    if (!reading) {
      result.skipped += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: options.mesReferencia ?? null,
        status: 'IGNORADO',
        reason: 'Nenhuma leitura de consumo encontrada.',
      });
      continue;
    }

    if (!options.forceResend) {
      const { data: existingLog } = await supabase
        .from('logs_envio_email')
        .select('id')
        .eq('uc_id', unit.id)
        .eq('mes_referencia', reading.mes_referencia)
        .eq('status', 'ENVIADO')
        .maybeSingle();

      if (existingLog) {
        result.skipped += 1;
        result.details.push({
          ucId: unit.id,
          numeroUc: unit.numero_uc,
          mesReferencia: reading.mes_referencia,
          status: 'IGNORADO',
          reason: 'E-mail já enviado para esta referência.',
        });
        continue;
      }
    }

    result.processed += 1;

    try {
      const billing = calculateBilling({
        modoCobranca: unit.modo_cobranca,
        consumoKwh: Number(reading.consumo_kwh),
        valorKwhPadrao: Number(config.valor_kwh_padrao),
        valorKwhIndividual:
          unit.valor_kwh_individual !== null ? Number(unit.valor_kwh_individual) : null,
        taxaFixaAdicional: Number(unit.taxa_fixa_adicional ?? 0),
        valorFaturaReal:
          reading.valor_fatura_real !== null ? Number(reading.valor_fatura_real) : null,
      });

      const templateVars = {
        responsavel_nome: unit.responsavel_nome || 'Cliente',
        uc_numero: unit.numero_uc,
        endereco: unit.endereco || '',
        mes_referencia: reading.mes_referencia,
        consumo_kwh: formatBrl(Number(reading.consumo_kwh)),
        tarifa_aplicada:
          billing.tarifaAplicada !== null ? billing.tarifaAplicada.toFixed(4).replace('.', ',') : '-',
        taxa_fixa_adicional: formatBrl(Number(unit.taxa_fixa_adicional ?? 0)),
        valor_total: formatBrl(billing.valorTotal),
        vencimento_fatura: formatDateBr(reading.vencimento_fatura),
      };

      const subject = renderEmailTemplate(config.email_assunto_template, templateVars);
      const html = renderEmailTemplate(config.email_html_template, templateVars);

      await sendEmail({
        from: config.email_remetente,
        to: email,
        subject,
        html,
      });

      if (!options.forceResend) {
        await supabase.from('logs_envio_email').insert({
          uc_id: unit.id,
          mes_referencia: reading.mes_referencia,
          destinatario: email,
          consumo_kwh: reading.consumo_kwh,
          tarifa_aplicada: billing.tarifaAplicada,
          valor_cobrado: billing.valorTotal,
          status: 'ENVIADO',
          erro_detalhe: null,
        });
      }

      result.sent += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: reading.mes_referencia,
        status: 'ENVIADO',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);

      await supabase.from('logs_envio_email').insert({
        uc_id: unit.id,
        mes_referencia: reading.mes_referencia,
        destinatario: email,
        consumo_kwh: reading.consumo_kwh,
        tarifa_aplicada: null,
        valor_cobrado: 0,
        status: 'ERRO',
        erro_detalhe: message,
      });

      result.failed += 1;
      result.details.push({
        ucId: unit.id,
        numeroUc: unit.numero_uc,
        mesReferencia: reading.mes_referencia,
        status: 'ERRO',
        reason: message,
      });
    }
  }

  return result;
}

export interface TestEmailInput {
  to: string;
  subjectTemplate?: string;
  htmlTemplate?: string;
  from?: string;
}

export async function sendTestEmail(input: TestEmailInput): Promise<{ id?: string }> {
  const supabase = getSupabaseClient();

  let config: Partial<ConfiguracoesSistema> = {};
  if (supabase) {
    const { data } = await supabase
      .from('configuracoes_sistema')
      .select('email_remetente, email_assunto_template, email_html_template')
      .eq('id', 1)
      .maybeSingle();
    if (data) config = data;
  }

  const sampleVars = {
    responsavel_nome: 'Maria Exemplo',
    uc_numero: '8.771.471.028-75',
    endereco: 'Rua das Palmeiras, 123 - Salvador/BA',
    mes_referencia: '2026-12',
    consumo_kwh: '245,00',
    tarifa_aplicada: '0,9850',
    taxa_fixa_adicional: '12,00',
    valor_total: '253,33',
    vencimento_fatura: '15/01/2027',
  };

  const from = input.from || config.email_remetente || 'cobranca@seudominio.com.br';
  const subjectTpl =
    input.subjectTemplate ||
    config.email_assunto_template ||
    'Fatura de Energia - {{mes_referencia}} ({{uc_numero}})';
  const htmlTpl =
    input.htmlTemplate ||
    config.email_html_template ||
    '<p>Olá {{responsavel_nome}},</p><p>Sua fatura da UC {{uc_numero}} ({{mes_referencia}}) fechou em <strong>R$ {{valor_total}}</strong> ({{consumo_kwh}} kWh).</p>';

  const subject = `[TESTE] ${renderEmailTemplate(subjectTpl, sampleVars)}`;
  const html = renderEmailTemplate(htmlTpl, sampleVars);

  return sendEmail({
    from,
    to: input.to,
    subject,
    html,
  });
}
