'use client';

import { useEffect, useState } from 'react';
import { Save, Loader2, ExternalLink, ShieldCheck } from 'lucide-react';
import type { LogExecucaoScraper } from '@neoenergia/shared/types';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Badge';
import { createClient } from '@/lib/supabase/client';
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  async function loadAll() {
    setLoading(true);
    const [cfgRes, logsRes] = await Promise.all([
      fetch('/api/config'),
      createClient()
        .from('logs_execucao_scraper')
        .select('*')
        .order('iniciado_em', { ascending: false })
        .limit(20),
    ]);

    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      setHasCredentials(Boolean(cfg.has_credentials));
      setEstadoPadrao(cfg.estado_padrao ?? 'Bahia');
      setValorKwhPadrao(String(cfg.valor_kwh_padrao ?? 0));
      setDiaEnvioPadrao(String(cfg.dia_envio_padrao ?? 10));
      setEmailRemetente(cfg.email_remetente ?? '');
    }

    if (!logsRes.error) {
      setLogs((logsRes.data ?? []) as LogExecucaoScraper[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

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
      loadAll();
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
        <h1 className="text-2xl font-semibold text-slate-900">Configurações</h1>
        <p className="mt-1 text-sm text-slate-500">
          Credenciais criptografadas da Neoenergia, parâmetros globais e logs do scraper.
        </p>
      </div>

      {feedback && (
        <div
          className={`mb-4 rounded-lg px-4 py-3 text-sm ring-1 ring-inset ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
              : 'bg-rose-50 text-rose-700 ring-rose-600/20'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <form onSubmit={handleSave} className="mb-8 rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Parâmetros & Credenciais</h2>
          {hasCredentials && (
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Credenciais salvas (AES-256-GCM)
            </Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              CPF/CNPJ Neoenergia {hasCredentials && '(deixe vazio para manter)'}
            </label>
            <input
              type="text"
              value={documento}
              onChange={(e) => setDocumento(e.target.value)}
              placeholder="00000000000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Senha Neoenergia {hasCredentials && '(deixe vazio para manter)'}
            </label>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Estado padrão</label>
            <input
              type="text"
              value={estadoPadrao}
              onChange={(e) => setEstadoPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              E-mail remetente (Resend)
            </label>
            <input
              type="email"
              value={emailRemetente}
              onChange={(e) => setEmailRemetente(e.target.value)}
              placeholder="cobranca@seudominio.com.br"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Tarifa kWh padrão (R$)
            </label>
            <input
              type="number"
              step="0.0001"
              min={0}
              value={valorKwhPadrao}
              onChange={(e) => setValorKwhPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Dia de envio padrão (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={diaEnvioPadrao}
              onChange={(e) => setDiaEnvioPadrao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar Configurações
          </button>
        </div>
      </form>

      {/* Scraper Logs */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Logs de Execução do Scraper</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Início</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">UCs (Atualizadas / Total)</th>
                <th className="px-4 py-3">Erro</th>
                <th className="px-4 py-3 text-right">Screenshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Carregando logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Nenhuma execução registrada ainda.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600">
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
                    <td className="px-4 py-3 text-slate-700">
                      {log.ucs_atualizadas} / {log.ucs_encontradas}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-rose-600">
                      {log.mensagem_erro || '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {log.screenshot_url ? (
                        <button
                          type="button"
                          onClick={() => openScreenshot(log.screenshot_url!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
      </div>
    </AppShell>
  );
}
