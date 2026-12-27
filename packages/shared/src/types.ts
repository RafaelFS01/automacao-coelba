export type NeoenergiaStatus = 'LIGADA' | 'DESLIGADA';

export type BillingMode = 'KWH_PADRAO' | 'KWH_INDIVIDUAL' | 'FATURA_REAL';

export type EmailSendStatus = 'ENVIADO' | 'ERRO';

export type ScraperRunStatus = 'RODANDO' | 'SUCESSO' | 'ERRO';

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

export interface ConfiguracoesSistema {
  id: number;
  neoenergia_documento_enc: string | null;
  neoenergia_senha_enc: string | null;
  estado_padrao: string;
  valor_kwh_padrao: number;
  dia_envio_padrao: number;
  email_remetente: string;
  email_assunto_template: string;
  email_html_template: string;
  updated_at?: string;
}

export interface UnidadeConsumidora {
  id: string;
  numero_uc: string;
  codigo_cliente: string | null;
  endereco: string | null;
  status_neoenergia: NeoenergiaStatus;
  responsavel_nome: string | null;
  responsavel_email: string | null;
  modo_cobranca: BillingMode;
  valor_kwh_individual: number | null;
  taxa_fixa_adicional: number;
  dia_envio_individual: number | null;
  envio_email_ativo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LeituraConsumo {
  id: string;
  uc_id: string;
  mes_referencia: string;
  consumo_kwh: number;
  media_diaria_kwh: number | null;
  valor_fatura_real: number | null;
  vencimento_fatura: string | null;
  capturado_em?: string;
}

export interface LogEnvioEmail {
  id: string;
  uc_id: string;
  mes_referencia: string;
  destinatario: string;
  consumo_kwh: number;
  tarifa_aplicada: number | null;
  valor_cobrado: number;
  status: EmailSendStatus;
  erro_detalhe: string | null;
  enviado_em: string;
}

export interface LogExecucaoScraper {
  id: string;
  iniciado_em: string;
  finalizado_em: string | null;
  status: ScraperRunStatus;
  ucs_encontradas: number;
  ucs_atualizadas: number;
  mensagem_erro: string | null;
  screenshot_url: string | null;
}
