'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';

export function SyncButton() {
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  async function handleSync() {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 202 || res.ok) {
        setFeedback({ type: 'ok', msg: 'Sincronização iniciada no worker.' });
      } else {
        setFeedback({ type: 'err', msg: data.error || 'Erro ao iniciar sincronização.' });
      }
    } catch {
      setFeedback({ type: 'err', msg: 'Falha de comunicação com o servidor.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={handleSync}
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-60"
      >
        <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        {loading ? 'Iniciando...' : 'Sincronizar Agora'}
      </button>
      {feedback && (
        <span
          className={`text-xs ${feedback.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}
        >
          {feedback.msg}
        </span>
      )}
    </div>
  );
}
