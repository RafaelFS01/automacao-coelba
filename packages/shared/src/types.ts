export type NeoenergiaStatus = 'LIGADA' | 'DESLIGADA';

export type BillingMode = 'KWH_PADRAO' | 'KWH_INDIVIDUAL' | 'FATURA_REAL';

export interface ScrapedConsumerUnit {
  numero_uc: string;
  codigo_cliente: string | null;
  endereco: string | null;
  status_neoenergia: NeoenergiaStatus;
}

export interface ScrapedConsumptionReading {
  numero_uc: string;
  mes_referencia: string; // Format 'YYYY-MM'
  consumo_kwh: number;
  media_diaria_kwh: number | null;
  valor_fatura_real: number | null;
  vencimento_fatura: string | null;
}
