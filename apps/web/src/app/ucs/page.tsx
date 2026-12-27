'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, X, Search, Loader2, MapPin, User, Calendar } from 'lucide-react';
import type { BillingMode, UnidadeConsumidora } from '@neoenergia/shared/types';
import { AppShell } from '@/components/AppShell';
import { Badge } from '@/components/ui/Badge';
import { Switch } from '@/components/ui/Switch';
import { Pagination, type PaginationInfo } from '@/components/ui/Pagination';
import { createClient } from '@/lib/supabase/client';

const BILLING_MODE_LABELS: Record<BillingMode, string> = {
  KWH_PADRAO: 'kWh Padrão',
  KWH_INDIVIDUAL: 'kWh Individual',
  FATURA_REAL: 'Fatura Real',
};

export default function UcsPage() {
  const [units, setUnits] = useState<UnidadeConsumidora[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editing, setEditing] = useState<UnidadeConsumidora | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounce search input before hitting backend
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadUnits = useCallback(async (page: number, pageSize: number, search: string) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (search) params.set('search', search);

    const res = await fetch(`/api/ucs?${params.toString()}`);
    const payload = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(payload.error || 'Erro ao carregar unidades consumidoras.');
    } else {
      setUnits((payload.data ?? []) as UnidadeConsumidora[]);
      if (payload.pagination) setPagination(payload.pagination as PaginationInfo);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUnits(pagination.page, pagination.pageSize, searchQuery);
  }, [loadUnits, pagination.page, pagination.pageSize, searchQuery]);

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
      loadUnits(pagination.page, pagination.pageSize, searchQuery);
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
    loadUnits(pagination.page, pagination.pageSize, searchQuery);
  }

  return (
    <AppShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Unidades Consumidoras
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure responsável, e-mail, modo de cobrança e envio automático por UC.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar UC, endereço ou nome..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/30">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Mobile Card View (no horizontal scroll) */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
          {loading ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Carregando unidades...
            </div>
          ) : units.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Nenhuma unidade encontrada.
            </div>
          ) : (
            units.map((unit) => (
              <div key={unit.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {unit.numero_uc}
                    </p>
                    <p className="mt-0.5 flex items-start gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{unit.endereco || '-'}</span>
                    </p>
                  </div>
                  <Badge variant={unit.status_neoenergia === 'LIGADA' ? 'success' : 'neutral'}>
                    {unit.status_neoenergia}
                  </Badge>
                </div>

                <div className="grid gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                  <div className="flex items-start gap-2">
                    <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {unit.responsavel_nome || 'Sem responsável'}
                      </p>
                      <p className="break-all text-slate-500 dark:text-slate-400">
                        {unit.responsavel_email || '-'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {BILLING_MODE_LABELS[unit.modo_cobranca]}
                      {unit.dia_envio_individual ? ` • Dia ${unit.dia_envio_individual}` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <Switch
                      checked={unit.envio_email_ativo}
                      onCheckedChange={(checked) => toggleEmail(unit, checked)}
                      label={`Ativar envio para UC ${unit.numero_uc}`}
                    />
                    Envio ativo
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditing({ ...unit })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">UC</th>
                <th className="px-4 py-3">Responsável</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Cobrança</th>
                <th className="px-4 py-3 text-center">Envio Ativo</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    Carregando unidades...
                  </td>
                </tr>
              ) : units.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                    Nenhuma unidade encontrada.
                  </td>
                </tr>
              ) : (
                units.map((unit) => (
                  <tr
                    key={unit.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {unit.numero_uc}
                      </p>
                      <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                        {unit.endereco || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800 dark:text-slate-200">
                        {unit.responsavel_nome || '-'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {unit.responsavel_email || '-'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={unit.status_neoenergia === 'LIGADA' ? 'success' : 'neutral'}>
                        {unit.status_neoenergia}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-slate-700 dark:text-slate-300">
                        {BILLING_MODE_LABELS[unit.modo_cobranca]}
                      </span>
                      {unit.dia_envio_individual && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Dia {unit.dia_envio_individual}
                        </p>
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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

        <Pagination
          pagination={pagination}
          disabled={loading}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          onPageSizeChange={(pageSize) => setPagination((prev) => ({ ...prev, page: 1, pageSize }))}
        />
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:border dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Editar UC {editing.numero_uc}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editing.endereco || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nome do responsável
                  </label>
                  <input
                    type="text"
                    value={editing.responsavel_nome ?? ''}
                    onChange={(e) => setEditing({ ...editing, responsavel_nome: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    E-mail do responsável
                  </label>
                  <input
                    type="email"
                    value={editing.responsavel_email ?? ''}
                    onChange={(e) => setEditing({ ...editing, responsavel_email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Modo de cobrança
                  </label>
                  <select
                    value={editing.modo_cobranca}
                    onChange={(e) =>
                      setEditing({ ...editing, modo_cobranca: e.target.value as BillingMode })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="KWH_PADRAO">kWh Padrão</option>
                    <option value="KWH_INDIVIDUAL">kWh Individual</option>
                    <option value="FATURA_REAL">Fatura Real</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Envio de e-mail ativo
                </span>
                <Switch
                  checked={editing.envio_email_ativo}
                  onCheckedChange={(checked) => setEditing({ ...editing, envio_email_ativo: checked })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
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
