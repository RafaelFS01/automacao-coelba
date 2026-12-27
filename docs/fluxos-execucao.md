# Fluxos de Execução

## 1. Fluxo do Scraper (Implementado)

O ponto de entrada atual é [apps/worker/src/index.ts](../apps/worker/src/index.ts), que executa [scraper.job.ts](../apps/worker/src/jobs/scraper.job.ts).

### Etapa A — Resolução de Credenciais
1. Se `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `ENCRYPTION_KEY` estiverem definidos, consulta `configuracoes_sistema` (`id = 1`).
2. Se houver `neoenergia_documento_enc` e `neoenergia_senha_enc`, descriptografa em memória com `decrypt()` (`AES-256-GCM`).
3. Caso contrário, usa fallback de `NEOENERGIA_DOC`, `NEOENERGIA_PASS` e `NEOENERGIA_STATE` (padrão `Bahia`) do arquivo `.env`.

### Etapa B — Inicialização e Log
1. Garante a existência de `apps/worker/debug/` (arquivos de debug e perfil persistente do Chrome).
2. Se o Supabase estiver ativo, cria um registro em `logs_execucao_scraper` com `status = 'RODANDO'`.
3. Abre o Google Chrome instalado via `patchright` usando `launchPersistentContext` em `apps/worker/debug/chrome-profile` e `--disable-blink-features=AutomationControlled`.
4. Registra um listener global para logar respostas HTTP `>= 400`.

### Etapa C — Autenticação e Listagem de UCs
1. Acessa `https://agenciavirtual.neoenergia.com/#/login` e aguarda o spinner (`app-spinner .loading-spinner`).
2. Abre o modal de login, preenche CPF/CNPJ e senha com `fill()` (para não quebrar a máscara dinâmica) e clica em **ENTRAR**.
3. Aguarda o texto `Olá,` no cabeçalho.
4. Se estiver em `#/home/selecionar-estado`, seleciona o card do estado (`Bahia`) e aguarda o redirecionamento natural para `#/home/meus-imoveis` (o portal passa por `#/home/selecionar-perfil-de-acesso` automaticamente quando há apenas um perfil).
5. Extrai os itens `app-uc-list-item` (`numero_uc`, `codigo_cliente`, `endereco`, `status_neoenergia`).
6. Faz `UPSERT` em `unidades_consumidoras` usando `numero_uc` como chave (sem sobrescrever `responsavel_nome`, `responsavel_email`, `envio_email_ativo` ou tarifas).

### Etapa D — Coleta de Consumo por UC Ativa
Para cada UC com status `LIGADA`:
1. Executa em até **2 tentativas** isoladas (`try/catch`), para que uma falha pontual não interrompa as demais UCs.
2. Clica no card da UC, aguarda `#/home` e navega para `#/home/servicos/historico-de-consumo` usando `Promise.all` com `page.waitForResponse` filtrando `/historicos/ucs/` (timeout de 30s).
3. Endpoints reais mapeados:
   - **Principal (kWh, média, valor, vencimento):** `GET .../multilogin/2.0.0/servicos/historicos/ucs/{codigo_cliente}/consumos` (`payload.historicoConsumo[]`).
   - **Complemento opcional (faturas):** `GET .../multilogin/2.0.0/servicos/faturas/ucs/faturas` (`payload.faturas[]`).
   - *Observação:* HTTP 400 em `falta-energia-ocorrencia` é esperado quando não há ocorrência aberta e pode ser ignorado.
4. Salva cópias JSON relevantes em `apps/worker/debug/` para inspeção.
5. Normaliza os campos com `parsePtBrNumber()`, `toYearMonth()` (`YYYY-MM`) e `toIsoDate()` (`YYYY-MM-DD`).
6. Faz `UPSERT` de todos os meses parseados em `leituras_consumo` (`onConflict: 'uc_id,mes_referencia'`).
7. Aplica jitter aleatório de **2 a 4 segundos** antes de ir para a próxima UC.

### Etapa E — Finalização e Tratamento de Erro
- **Sucesso:** atualiza `logs_execucao_scraper` para `SUCESSO` com `ucs_encontradas` e `ucs_atualizadas`.
- **Erro:** salva screenshot local em `apps/worker/debug/error_<timestamp>.png`, envia para o bucket `scraper-screenshots` no Supabase Storage e atualiza `logs_execucao_scraper` para `ERRO` com `mensagem_erro` e `screenshot_url`.
- Fecha o contexto persistente do navegador no bloco `finally`.

> **Pendência conhecida:** em [scraper.job.ts](../apps/worker/src/jobs/scraper.job.ts), o código atual chama `getPublicUrl()` para o print de erro, mas o bucket `scraper-screenshots` foi definido como privado. Recomenda-se ajustar para `createSignedUrl()` ou armazenar apenas o caminho do arquivo.

---

## 2. Fluxo de Cobrança e E-mails (Planejado — Sprint 4)
1. `node-cron` dispara `billing.job.ts` diariamente às 08:00.
2. Seleciona UCs com `envio_email_ativo = true`, `status_neoenergia = 'LIGADA'`, `responsavel_email` preenchido e dia de envio igual ao dia atual.
3. Busca a leitura mais recente e valida idempotência (índice único `idx_email_enviado_unico` impedindo dois `ENVIADO` para o mesmo `(uc_id, mes_referencia)`).
4. Calcula o valor com `calculateBilling()` (`KWH_PADRAO`, `KWH_INDIVIDUAL` ou `FATURA_REAL`).
5. Renderiza assunto e corpo HTML com `renderEmailTemplate()`.
6. Envia via Resend e grava o resultado (`ENVIADO` ou `ERRO`) em `logs_envio_email`.
