import { Zap, Activity, Mail, Gauge } from 'lucide-react';
import {
  calculateBilling,
  type LeituraConsumo,
  type LogEnvioEmail,
  type LogExecucaoScraper,
  type UnidadeConsumidora,
} from '@neoenergia/shared';
import { AppShell } from '@/components/AppShell';
import { ConsumptionChart, type MonthlyConsumptionPoint } from '@/components/ConsumptionChart';
import { SyncButton } from '@/components/SyncButton';
import { Badge } from '@/components/ui/Badge';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { formatBrl, formatDateTimeBr, formatNumberPtBr } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();

  const [unitsRes, readingsRes, configRes, emailsRes, scraperRes] = await Promise.all([
    supabase.from('unidades_consumidoras').select('*'),
    supabase.from('leituras_consumo').select('*').order('mes_referencia', { ascending: false }),
    supabase.from('configuracoes_sistema').select('valor_kwh_padrao').eq('id', 1).maybeSingle(),
    supabase
      .from('logs_envio_email')
      .select('*, unidades_consumidoras(numero_uc)')
      .order('enviado_em', { ascending: false })
      .limit(8),
    supabase
      .from('logs_execucao_scraper')
      .select('*')
      .order('iniciado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const units = (unitsRes.data ?? []) as UnidadeConsumidora[];
  const readings = (readingsRes.data ?? []) as LeituraConsumo[];
  const defaultTariff = Number(configRes.data?.valor_kwh_padrao ?? 0);
  const recentEmails = (emailsRes.data ?? []) as Array<
    LogEnvioEmail & { unidades_consumidoras?: { numero_uc?: string } | null }
  >;
  const lastRun = scraperRes.data as LogExecucaoScraper | null;

  const activeUnits = units.filter((u) => u.status_neoenergia === 'LIGADA');
  const latestByUc = new Map<string, LeituraConsumo>();
  const monthlyTotals = new Map<string, number>();

  for (const r of readings) {
    if (!latestByUc.has(r.uc_id)) {
      latestByUc.set(r.uc_id, r);
    }
    monthlyTotals.set(
      r.mes_referencia,
      (monthlyTotals.get(r.mes_referencia) ?? 0) + Number(r.consumo_kwh)
    );
  }

  let totalKwhLatest = 0;
  let totalEstimatedBilling = 0;

  for (const u of activeUnits) {
    const r = latestByUc.get(u.id);
    if (!r) continue;
    totalKwhLatest += Number(r.consumo_kwh);
    try {
      const calc = calculateBilling({
        modoCobranca: u.modo_cobranca,
        consumoKwh: Number(r.consumo_kwh),
        valorKwhPadrao: defaultTariff,
        valorKwhIndividual: u.valor_kwh_individual !== null ? Number(u.valor_kwh_individual) : null,
        taxaFixaAdicional: Number(u.taxa_fixa_adicional ?? 0),
        valorFaturaReal: r.valor_fatura_real !== null ? Number(r.valor_fatura_real) : null,
      });
      totalEstimatedBilling += calc.valorTotal;
    } catch {
      // Ignore units missing valor_fatura_real in FATURA_REAL mode
    }
  }

  const chartData: MonthlyConsumptionPoint[] = Array.from(monthlyTotals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([mes, kwh]) => ({ mes, kwh: Number(kwh.toFixed(2)) }));

  const emailsSentCount = recentEmails.filter((e) => e.status === 'ENVIADO').length;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Visão geral do consumo, faturamento estimado e execuções do scraper.
          </p>
        </div>
        <SyncButton />
      </div>

      {/* KPIs */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-sm font-medium">UCs Ativas / Total</span>
            <Zap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {activeUnits.length}{' '}
            <span className="text-base font-normal text-slate-400 dark:text-slate-500">
              / {units.length}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-sm font-medium">Consumo Última Leitura</span>
            <Gauge className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {formatNumberPtBr(totalKwhLatest)}{' '}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">kWh</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-sm font-medium">Faturamento Estimado</span>
            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {formatBrl(totalEstimatedBilling)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-sm font-medium">Último Scraper</span>
            <Mail className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {lastRun ? (
              <>
                <Badge
                  variant={
                    lastRun.status === 'SUCESSO'
                      ? 'success'
                      : lastRun.status === 'ERRO'
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {lastRun.status}
                </Badge>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDateTimeBr(lastRun.iniciado_em)}
                </span>
              </>
            ) : (
              <span className="text-sm text-slate-500 dark:text-slate-400">Sem execuções</span>
            )}
          </div>
        </div>
      </div>

      {/* Chart + Recent Emails */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Consumo Mensal Consolidado (kWh)
          </h2>
          <ConsumptionChart data={chartData} />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Últimos E-mails
            </h2>
            <Badge variant="neutral">{emailsSentCount} enviados</Badge>
          </div>
          {recentEmails.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nenhum e-mail registrado ainda.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentEmails.map((log) => (
                <li key={log.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {log.unidades_consumidoras?.numero_uc ?? log.destinatario}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {log.mes_referencia} • {formatBrl(log.valor_cobrado)}
                    </p>
                  </div>
                  <Badge variant={log.status === 'ENVIADO' ? 'success' : 'danger'}>
                    {log.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
