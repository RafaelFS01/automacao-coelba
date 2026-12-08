-- 1. Configurações Globais (linha única: id = 1)
CREATE TABLE IF NOT EXISTS configuracoes_sistema (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  neoenergia_documento_enc TEXT,          -- Criptografado (AES-256-GCM)
  neoenergia_senha_enc TEXT,              -- Criptografado (AES-256-GCM)
  estado_padrao TEXT NOT NULL DEFAULT 'Bahia',
  valor_kwh_padrao NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
  dia_envio_padrao INTEGER NOT NULL DEFAULT 10 CHECK (dia_envio_padrao BETWEEN 1 AND 28),
  email_remetente TEXT NOT NULL DEFAULT 'cobranca@seudominio.com.br',
  email_assunto_template TEXT NOT NULL DEFAULT 'Fatura de Energia - {{mes_referencia}} ({{uc_numero}})',
  email_html_template TEXT NOT NULL DEFAULT '<p>Olá {{responsavel_nome}},</p><p>Sua fatura da UC {{uc_numero}} ({{mes_referencia}}) fechou em <strong>R$ {{valor_total}}</strong> ({{consumo_kwh}} kWh).</p>',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Unidades Consumidoras (alimentada automaticamente pelo scraper)
CREATE TABLE IF NOT EXISTS unidades_consumidoras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_uc TEXT UNIQUE NOT NULL,         -- Ex: '8.771.471.028-75'
  codigo_cliente TEXT,                    -- Ex: '007089709738'
  endereco TEXT,
  status_neoenergia TEXT NOT NULL DEFAULT 'LIGADA', -- 'LIGADA' | 'DESLIGADA'
  responsavel_nome TEXT,
  responsavel_email TEXT,
  modo_cobranca TEXT NOT NULL DEFAULT 'KWH_PADRAO', -- 'KWH_PADRAO' | 'KWH_INDIVIDUAL' | 'FATURA_REAL'
  valor_kwh_individual NUMERIC(10, 4),
  taxa_fixa_adicional NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  dia_envio_individual INTEGER CHECK (dia_envio_individual BETWEEN 1 AND 28),
  envio_email_ativo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Leituras Mensais de Consumo
CREATE TABLE IF NOT EXISTS leituras_consumo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uc_id UUID NOT NULL REFERENCES unidades_consumidoras(id) ON DELETE CASCADE,
  mes_referencia TEXT NOT NULL,           -- Formato 'YYYY-MM' (ex: '2026-11')
  consumo_kwh NUMERIC(10, 2) NOT NULL,
  media_diaria_kwh NUMERIC(10, 2),
  valor_fatura_real NUMERIC(10, 2),       -- Capturado do card 'Última Fatura'
  vencimento_fatura DATE,
  capturado_em TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(uc_id, mes_referencia)           -- Garante atualização limpa (upsert)
);

-- 4. Logs de Envio de E-mail (Idempotência)
CREATE TABLE IF NOT EXISTS logs_envio_email (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uc_id UUID NOT NULL REFERENCES unidades_consumidoras(id) ON DELETE CASCADE,
  mes_referencia TEXT NOT NULL,
  destinatario TEXT NOT NULL,
  consumo_kwh NUMERIC(10, 2) NOT NULL,
  tarifa_aplicada NUMERIC(10, 4),
  valor_cobrado NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL,                   -- 'ENVIADO' | 'ERRO'
  erro_detalhe TEXT,
  enviado_em TIMESTAMPTZ DEFAULT NOW()
);

-- Índice parcial: impede enviar dois e-mails com status 'ENVIADO' para a mesma UC no mesmo mês
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_enviado_unico
  ON logs_envio_email (uc_id, mes_referencia)
  WHERE status = 'ENVIADO';

-- 5. Logs de Execução do Scraper
CREATE TABLE IF NOT EXISTS logs_execucao_scraper (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  iniciado_em TIMESTAMPTZ DEFAULT NOW(),
  finalizado_em TIMESTAMPTZ,
  status TEXT NOT NULL,                   -- 'RODANDO' | 'SUCESSO' | 'ERRO'
  ucs_encontradas INTEGER DEFAULT 0,
  ucs_atualizadas INTEGER DEFAULT 0,
  mensagem_erro TEXT,
  screenshot_url TEXT                     -- URL no Supabase Storage em caso de falha
);

-- RLS (Row Level Security)
ALTER TABLE configuracoes_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE unidades_consumidoras ENABLE ROW LEVEL SECURITY;
ALTER TABLE leituras_consumo ENABLE ROW LEVEL SECURITY;
ALTER TABLE logs_envio_email ENABLE ROW LEVEL SECURITY;
ALTER TABLE logs_execucao_scraper ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated full access" ON configuracoes_sistema
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access" ON unidades_consumidoras
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access" ON leituras_consumo
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access" ON logs_envio_email
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access" ON logs_execucao_scraper
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
