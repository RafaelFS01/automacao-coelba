'use client';

import { useEffect, useState } from 'react';
import { Send, Save, RotateCw, Loader2 } from 'lucide-react';
import { renderEmailTemplate } from '@neoenergia/shared/billing';
import type { LogEnvioEmail } from '@neoenergia/shared/types';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Badge';
import { createClient } from '@/lib/supabase/client';
import { formatBrl, formatDateTimeBr } from '@/lib/utils';

const VARIABLES = [
  'responsavel_nome',
  'uc_numero',
  'endereco',
  'mes_referencia',
  'consumo_kwh',
  'tarifa_aplicada',
  'taxa_fixa_adicional',
  'valor_total',
  'vencimento_fatura',
];

const SAMPLE_VARS = {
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

type EmailLogWithUc = LogEnvioEmail & {
  unidades_consumidoras?: { numero_uc?: string } | null;
};

export default function EmailsPage() {
  const [subject, setSubject] = useState('');
  const [html, setHtml] = useState('');
  const [testTo, setTestTo] = useState('');
  const [logs, setLogs] = useState<EmailLogWithUc[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  async function loadAll() {
    setLoading(true);
    const [cfgRes, logsRes] = await Promise.all([
      fetch('/api/config'),
      createClient()
        .from('logs_envio_email')
        .select('*, unidades_consumidoras(numero_uc)')
        .order('enviado_em', { ascending: false })
        .limit(50),
    ]);

    if (cfgRes.ok) {
      const cfg = await cfgRes.json();
      setSubject(cfg.email_assunto_template ?? '');
      setHtml(cfg.email_html_template ?? '');
    }

    if (!logsRes.error) {
      setLogs((logsRes.data ?? []) as EmailLogWithUc[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSaveTemplate() {
    setSaving(true);
    setFeedback(null);
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email_assunto_template: subject,
        email_html_template: html,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    setFeedback(
      res.ok
        ? { type: 'ok', msg: 'Template salvo com sucesso.' }
        : { type: 'err', msg: data.error || 'Erro ao salvar template.' }
    );
  }

  async function handleSendTest() {
    if (!testTo.trim()) return;
    setSendingTest(true);
    setFeedback(null);
    const res = await fetch('/api/emails/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: testTo.trim(),
        subjectTemplate: subject,
        htmlTemplate: html,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSendingTest(false);
    setFeedback(
      res.ok
        ? { type: 'ok', msg: `E-mail de teste enviado para ${testTo.trim()}.` }
        : { type: 'err', msg: data.error || 'Erro ao enviar e-mail de teste.' }
    );
  }

  async function handleResend(log: EmailLogWithUc) {
    setResendingId(log.id);
    setFeedback(null);
    const res = await fetch('/api/emails/resend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ucId: log.uc_id,
        mesReferencia: log.mes_referencia,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setResendingId(null);
    if (res.ok) {
      setFeedback({ type: 'ok', msg: `Reenvio processado para ${log.destinatario}.` });
      loadAll();
    } else {
      setFeedback({ type: 'err', msg: data.error || 'Erro ao reenviar.' });
    }
  }

  const previewHtml = renderEmailTemplate(html, SAMPLE_VARS);
  const previewSubject = renderEmailTemplate(subject, SAMPLE_VARS);

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">E-mails & Templates</h1>
        <p className="mt-1 text-sm text-slate-500">
          Edite o template de cobrança, envie testes e acompanhe o histórico com reenvio.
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

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Editor de Template</h2>

          <div className="mb-4">
            <label className="mb-1 block text-xs font-medium text-slate-700">Assunto</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="mb-3">
            <label className="mb-1 block text-xs font-medium text-slate-700">Corpo HTML</label>
            <textarea
              rows={8}
              value={html}
              onChange={(e) => setHtml(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="mb-4">
            <p className="mb-1.5 text-xs font-medium text-slate-500">Variáveis disponíveis (clique para inserir):</p>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setHtml((prev) => `${prev}{{${v}}}`)}
                  className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar Template
            </button>

            <div className="flex items-center gap-2">
              <input
                type="email"
                placeholder="email@teste.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={handleSendTest}
                disabled={sendingTest || !testTo.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {sendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Testar
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Pré-visualização (Dados Fictícios)</h2>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="mb-3 border-b border-slate-200 pb-2 text-xs text-slate-600">
              <span className="font-semibold">Assunto:</span> {previewSubject || '-'}
            </p>
            <div
              className="prose prose-sm max-w-none text-slate-800"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        </div>
      </div>

      {/* History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Histórico de Envios</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">UC</th>
                <th className="px-4 py-3">Destinatário</th>
                <th className="px-4 py-3">Ref.</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Carregando histórico...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Nenhum envio registrado ainda.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDateTimeBr(log.enviado_em)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {log.unidades_consumidoras?.numero_uc ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{log.destinatario}</td>
                    <td className="px-4 py-3 text-slate-600">{log.mes_referencia}</td>
                    <td className="px-4 py-3 text-slate-800">{formatBrl(log.valor_cobrado)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={log.status === 'ENVIADO' ? 'success' : 'danger'}>
                        {log.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleResend(log)}
                        disabled={resendingId === log.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                      >
                        <RotateCw
                          className={`h-3.5 w-3.5 ${resendingId === log.id ? 'animate-spin' : ''}`}
                        />
                        Reenviar
                      </button>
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
