'use client';

import { useEffect, useState } from 'react';
import { Pencil, X, Search, Loader2 } from 'lucide-react';
import type { BillingMode, UnidadeConsumidora } from '@neoenergia/shared/types';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Switch } from '@/components/ui/Switch';
import { createClient } from '@/lib/supabase/client';

const BILLING_MODE_LABELS: Record<BillingMode, string> = {
  KWH_PADRAO: 'kWh Padrão',
  KWH_INDIVIDUAL: 'kWh Individual',
  FATURA_REAL: 'Fatura Real',
};

export default function UcsPage() {
  const [units, setUnits] = useState<UnidadeConsumidora[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UnidadeConsumidora | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadUnits() {
    setLoading(true);
    const supabase = createClient();
    const { data, error: err } = await supabase
      .from('unidades_consumidoras')
      .select('*')
      .order('numero_uc', { ascending: true });
    if (err) {
      setError(err.message);
    } else {
      setUnits((data ?? []) as UnidadeConsumidora[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadUnits();
  }, []);

  async function toggleEmail(unit: UnidadeConsumidora, enabled: boolean) {
    const supabase = createClient();
    setUnits((prev) =>
      prev.map((u) => (u.id === unit.id ? { ...u, envio_email_ativo: enabled } : u))
    );
    const { error: err } = await supabase
      .from('unidades_consumidoras')
      .update({ envio_email_ativo: enabled, updated_at: new Date().toISOString() })
      .eq('id', unit.id);
    if (err) {
      setError(err.message);
      loadUnits();
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);

    const supabase = createClient();
    const { error: err } = await supabase
      .from('unidades_consumidoras')
      .update({
        responsavel_nome: editing.responsavel_nome?.trim() || null,
        responsavel_email: editing.responsavel_email?.trim() || null,
        modo_cobranca: editing.modo_cobranca,
        valor_kwh_individual:
          editing.valor_kwh_individual !== null && String(editing.valor_kwh_individual) !== ''
            ? Number(editing.valor_kwh_individual)
            : null,
        taxa_fixa_adicional: Number(editing.taxa_fixa_adicional || 0),
        dia_envio_individual:
          editing.dia_envio_individual !== null && String(editing.dia_envio_individual) !== ''
            ? Number(editing.dia_envio_individual)
            : null,
        envio_email_ativo: editing.envio_email_ativo,
        updated_at: new Date().toISOString(),
      })
      .eq('id', editing.id);

    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }

    setEditing(null);
    loadUnits();
  }

  const filtered = units.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.numero_uc.toLowerCase().includes(q) ||
      (u.endereco ?? '').toLowerCase().includes(q) ||
      (u.responsavel_nome ?? '').toLowerCase().includes(q) ||
      (u.responsavel_email ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Unidades Consumidoras</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure responsável, e-mail, modo de cobrança e envio automático por UC.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar UC, endereço ou nome..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-600/20">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">UC</th>
                <th className="px-4 py-3">Responsável</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Cobrança</th>
                <th className="px-4 py-3 text-center">Envio Ativo</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Carregando unidades...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Nenhuma unidade encontrada.
                  </td>
                </tr>
              ) : (
                filtered.map((unit) => (
                  <tr key={unit.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{unit.numero_uc}</p>
                      <p className="max-w-xs truncate text-xs text-slate-500">
                        {unit.endereco || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{unit.responsavel_nome || '-'}</p>
                      <p className="text-xs text-slate-500">{unit.responsavel_email || '-'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={unit.status_neoenergia === 'LIGADA' ? 'success' : 'neutral'}>
                        {unit.status_neoenergia}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-slate-700">{BILLING_MODE_LABELS[unit.modo_cobranca]}</span>
                      {unit.dia_envio_individual && (
                        <p className="text-xs text-slate-500">Dia {unit.dia_envio_individual}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Switch
                        checked={unit.envio_email_ativo}
                        onCheckedChange={(checked) => toggleEmail(unit, checked)}
                        label={`Ativar envio para UC ${unit.numero_uc}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...unit })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Editar UC {editing.numero_uc}</h2>
                <p className="text-xs text-slate-500">{editing.endereco || '-'}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome do responsável
                  </label>
                  <input
                    type="text"
                    value={editing.responsavel_nome ?? ''}
                    onChange={(e) => setEditing({ ...editing, responsavel_nome: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    E-mail do responsável
                  </label>
                  <input
                    type="email"
                    value={editing.responsavel_email ?? ''}
                    onChange={(e) => setEditing({ ...editing, responsavel_email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Modo de cobrança
                  </label>
                  <select
                    value={editing.modo_cobranca}
                    onChange={(e) =>
                      setEditing({ ...editing, modo_cobranca: e.target.value as BillingMode })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    <option value="KWH_PADRAO">kWh Padrão</option>
                    <option value="KWH_INDIVIDUAL">kWh Individual</option>
                    <option value="FATURA_REAL">Fatura Real</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Dia de envio individual (1–28)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={editing.dia_envio_individual ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        dia_envio_individual: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="Usar padrão"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tarifa kWh individual (R$)
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    min={0}
                    value={editing.valor_kwh_individual ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        valor_kwh_individual: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder="Ex: 0.9850"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Taxa fixa adicional (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editing.taxa_fixa_adicional ?? 0}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        taxa_fixa_adicional: Number(e.target.value || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                <span className="text-sm font-medium text-slate-700">Envio de e-mail ativo</span>
                <Switch
                  checked={editing.envio_email_ativo}
                  onCheckedChange={(checked) => setEditing({ ...editing, envio_email_ativo: checked })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
