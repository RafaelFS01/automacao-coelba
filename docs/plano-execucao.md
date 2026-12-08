# Plano de Execução — Neoenergia Manager

Este documento acompanha o desenvolvimento do monorepo **Neoenergia Manager** (`Turborepo + pnpm`), dividido em `apps/web`, `apps/worker` e `packages/shared`.

## Sprint 1 — Validação do Scraper (Dias 1 a 3)
- [x] Inicializar monorepo (`pnpm-workspace.yaml`, `turbo.json`, `package.json` raiz, `tsconfig.base.json`)
- [x] Criar `packages/shared` com tipos base (`types.ts`)
- [x] Criar `apps/worker` com Playwright e TypeScript
- [/] Implementar fluxo de login, seleção de estado e listagem de UCs em modo visível (`headless: false`) para validar seletores e identificar a API JSON de histórico de consumo
- [ ] Validar execução em modo `headless: true` (verificação de comportamento do reCAPTCHA)

## Sprint 2 — Banco de Dados e Persistência (Dias 4 a 6)
- [/] Configurar projeto no Supabase e executar o schema SQL (`configuracoes_sistema`, `unidades_consumidoras`, `leituras_consumo`, `logs_envio_email`, `logs_execucao_scraper`)
- [x] Implementar `packages/shared/crypto.ts` (AES-256-GCM) e `packages/shared/billing.ts`
- [ ] Conectar `apps/worker` ao Supabase (upsert de UCs, upsert de leituras e upload de screenshot de erro no Storage)

## Sprint 3 — Painel Web (Dias 7 a 11)
- [ ] Criar `apps/web` com Next.js 15 (App Router), Tailwind CSS, shadcn/ui e Supabase Auth
- [ ] Implementar tela `/login`
- [ ] Implementar tela `/config` (credenciais criptografadas, tarifa padrão, dia de envio, remetente e logs do scraper)
- [ ] Implementar tela `/ucs` (listagem, switch de envio ativo e modal/drawer de edição)
- [ ] Implementar tela `/` (Dashboard com KPIs, gráfico Recharts, últimos e-mails e botão "Sincronizar Agora")
- [ ] Conectar `/api/sync` ao endpoint HTTP do `apps/worker` (`WORKER_WEBHOOK_SECRET`)

## Sprint 4 — E-mails, Cron e Deploy (Dias 12 a 15)
- [ ] Implementar `billing.job.ts` com `node-cron` e integração Resend
- [ ] Implementar tela `/emails` (editor de template HTML com variáveis, envio de teste e histórico com reenvio)
- [ ] Configurar agendamentos `node-cron` no `apps/worker` (scraper e cobrança)
- [ ] Configurar `Dockerfile` do `apps/worker` e preparar deploy (`apps/web` na Vercel, `apps/worker` no Railway/Render)
