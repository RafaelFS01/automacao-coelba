'use client';

import { useCallback, useEffect, useState } from 'react';
import { Save, Loader2, ExternalLink, ShieldCheck } from 'lucide-react';
import type { LogExecucaoScraper } from '@neoenergia/shared/types';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Pagination, type PaginationInfo } from '@/components/ui/Pagination';
import { MobileCardsSkeleton, Skeleton, TableRowsSkeleton } from '@/components/ui/Skeleton';
import { formatDateTimeBr } from '@/lib/utils';

export default function ConfigPage() {
  const [hasCredentials, setHasCredentials] = useState(false);
  const [documento, setDocumento] = useState('');
  const [senha, setSenha] = useState('');
  const [estadoPadrao, setEstadoPadrao] = useState('Bahia');
  const [valorKwhPadrao, setValorKwhPadrao] = useState('0');
  const [diaEnvioPadrao, setDiaEnvioPadrao] = useState('10');
  const [emailRemetente, setEmailRemetente] = useState('');
  const [logs, setLogs] = useState<LogExecucaoScraper[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadConfig = useCallback(async () => {
    setLoadingConfig(true);
    const res = await fetch('/api/config');
    if (res.ok) {
      const cfg = await res.json();
      setHasCredentials(Boolean(cfg.has_credentials));
      setEstadoPadrao(cfg.estado_padrao ?? 'Bahia');
      setValorKwhPadrao(String(cfg.valor_kwh_padrao ?? 0));
      setDiaEnvioPadrao(String(cfg.dia_envio_padrao ?? 10));
      setEmailRemetente(cfg.email_remetente ?? '');
    }
    setLoadingConfig(false);
  }, []);

  const loadLogs = useCallback(async (page: number, pageSize: number) => {
    setLoadingLogs(true);
    const res = await fetch(`/api/scraper/logs?page=${page}&pageSize=${pageSize}`);
    const payload = await res.json().catch(() => ({}));
    if (res.ok) {
      setLogs((payload.data ?? []) as LogExecucaoScraper[]);
      if (payload.pagination) setPagination(payload.pagination as PaginationInfo);
    }
    setLoadingLogs(false);
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    loadLogs(pagination.page, pagination.pageSize);
  }, [loadLogs, pagination.page, pagination.pageSize]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const payload: Record<string, unknown> = {
      estado_padrao: estadoPadrao,
      valor_kwh_padrao: Number(valorKwhPadrao),
      dia_envio_padrao: Number(diaEnvioPadrao),
      email_remetente: emailRemetente,
    };

    if (documento.trim()) payload.neoenergia_documento = documento.trim();
    if (senha) payload.neoenergia_senha = senha;

    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    setSaving(false);

    if (res.ok) {
      setDocumento('');
      setSenha('');
      setFeedback({ type: 'ok', msg: 'Configurações salvas com sucesso.' });
      loadConfig();
    } else {
      setFeedback({ type: 'err', msg: data.error || 'Erro ao salvar configurações.' });
    }
  }

  async function openScreenshot(objectPath: string) {
    if (objectPath.startsWith('http')) {
      window.open(objectPath, '_blank', 'noopener,noreferrer');
      return;
    }
    const res = await fetch(`/api/screenshots?path=${encodeURIComponent(objectPath)}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) {
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } else {
      setFeedback({ type: 'err', msg: data.error || 'Erro ao abrir screenshot.' });
    }
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Credenciais criptografadas da Neoenergia, parâmetros globais e logs do scraper.
        </p>
      </div>

      {feedback && (
        <div
          className={`mb-4 rounded-lg px-4 py-3 text-sm ring-1 ring-inset ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/30'
              : 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/30'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="mb-8 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Parâmetros & Credenciais
          </h2>
          {hasCredentials && (
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Credenciais salvas (AES-256-GCM)
            </Badge>
          )}
        </div>

        {loadingConfig ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              CPF/CNPJ Neoenergia {hasCredentials && '(deixe vazio para manter)'}
            </label>
            <input
              type="text"
              value={documento}
              onChange={(e) => setDocumento(e.target.value)}
              placeholder="00000000000"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Senha Neoenergia {hasCredentials && '(deixe vazio para manter)'}
            </label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Estado padrão
            </label>
            <input
              type="text"
              value={estadoPadrao}
              onChange={(e) => setEstadoPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              E-mail remetente (Gmail / Resend)
            </label>
            <input
              type="email"
              value={emailRemetente}
              onChange={(e) => setEmailRemetente(e.target.value)}
              placeholder="cobranca@seudominio.com.br"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tarifa kWh padrão (R$)
            </label>
            <input
              type="number"
              step="0.0001"
              min={0}
              value={valorKwhPadrao}
              onChange={(e) => setValorKwhPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Dia de envio padrão (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={diaEnvioPadrao}
              onChange={(e) => setDiaEnvioPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving || loadingConfig}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar Configurações
          </button>
        </div>
      </form>

      {/* Scraper Logs */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Logs de Execução do Scraper
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
          {loadingLogs ? (
            <MobileCardsSkeleton count={3} />
          ) : logs.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Nenhuma execução registrada ainda.
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="space-y-2 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {formatDateTimeBr(log.iniciado_em)}
                  </span>
                  <Badge
                    variant={
                      log.status === 'SUCESSO'
                        ? 'success'
                        : log.status === 'ERRO'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {log.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  UCs: <strong className="text-slate-800 dark:text-slate-200">{log.ucs_atualizadas}</strong> / {log.ucs_encontradas}
                </p>
                {log.mensagem_erro && (
                  <p className="break-words text-xs text-rose-600 dark:text-rose-400">
                    {log.mensagem_erro}
                  </p>
                )}
                {log.screenshot_url && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => openScreenshot(log.screenshot_url!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Ver screenshot <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Início</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">UCs (Atualizadas / Total)</th>
                <th className="px-4 py-3">Erro</th>
                <th className="px-4 py-3 text-right">Screenshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loadingLogs ? (
                <TableRowsSkeleton rows={5} columns={5} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    Nenhuma execução registrada ainda.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {formatDateTimeBr(log.iniciado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          log.status === 'SUCESSO'
                            ? 'success'
                            : log.status === 'ERRO'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {log.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {log.ucs_atualizadas} / {log.ucs_encontradas}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-rose-600 dark:text-rose-400">
                      {log.mensagem_erro || '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {log.screenshot_url ? (
                        <button
                          type="button"
                          onClick={() => openScreenshot(log.screenshot_url!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Ver <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          pagination={pagination}
          disabled={loadingLogs}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          onPageSizeChange={(pageSize) => setPagination((prev) => ({ ...prev, page: 1, pageSize }))}
        />
      </div>
    </AppShell>
  );
}
