import type { BillingMode } from './types.js';

export interface BillingInput {
  modoCobranca: BillingMode;
  consumoKwh: number;
  valorKwhPadrao: number;
  valorKwhIndividual: number | null;
  taxaFixaAdicional: number;
  valorFaturaReal: number | null;
}

export interface BillingResult {
  tarifaAplicada: number | null;
  valorTotal: number;
}

export function calculateBilling(input: BillingInput): BillingResult {
  const taxaFixa = Number(input.taxaFixaAdicional || 0);

  if (input.modoCobranca === 'FATURA_REAL') {
    if (input.valorFaturaReal === null || input.valorFaturaReal === undefined) {
      throw new Error('valor_fatura_real is required when modo_cobranca is FATURA_REAL.');
    }
    return {
      tarifaAplicada: null,
      valorTotal: Number(Number(input.valorFaturaReal).toFixed(2)),
    };
  }

  const tarifa =
    input.modoCobranca === 'KWH_INDIVIDUAL'
      ? Number(input.valorKwhIndividual ?? input.valorKwhPadrao)
      : Number(input.valorKwhPadrao);

  const total = input.consumoKwh * tarifa + taxaFixa;

  return {
    tarifaAplicada: tarifa,
    valorTotal: Number(total.toFixed(2)),
  };
}

export function renderEmailTemplate(
  template: string,
  variables: Record<string, string | number>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = variables[key];
    return value !== undefined && value !== null ? String(value) : '';
  });
}
