# Plano de Execução — Neoenergia Manager

Este documento acompanha o desenvolvimento do monorepo **Neoenergia Manager** (`Turborepo + pnpm`), dividido em `apps/web`, `apps/worker` e `packages/shared`.

## Sprint 1 — Validação do Scraper (Concluída)
- [x] Inicializar monorepo (`pnpm-workspace.yaml`, `turbo.json`, `package.json` raiz, `tsconfig.base.json`)
- [x] Criar `packages/shared` com tipos base (`types.ts`)
- [x] Criar `apps/worker` com `patchright` + TypeScript (`launchPersistentContext`, `channel: 'chrome'`)
- [x] Validar fluxo completo (login, seleção de estado/perfil, listagem de UCs e interceptação JSON de `/historicos/ucs/` e `/faturas/ucs/faturas`)
- [x] Implementar parser de `historicoConsumo[]`, `parsePtBrNumber()`, retry por UC e jitter de 2–4s
- [x] Validar comportamento em `HEADLESS=true` (confirmado bloqueio HTTP 403 do Akamai; produção usará `xvfb-run` + `HEADLESS=false`)

## Sprint 2 — Banco de Dados e Persistência (Em finalização)
- [x] Criar `supabase/schema.sql` (`configuracoes_sistema`, `unidades_consumidoras`, `leituras_consumo`, `logs_envio_email`, `logs_execucao_scraper` e RLS)
- [x] Implementar `packages/shared/src/crypto.ts` (AES-256-GCM) e `packages/shared/src/billing.ts`
- [x] Conectar `apps/worker` ao Supabase (credenciais criptografadas, upsert de UCs, upsert de leituras e log com upload de screenshot)
- [ ] Executar `supabase/schema.sql` no projeto Supabase, criar bucket privado `scraper-screenshots` e validar primeira gravação real
- [x] Ajustar `scraper.job.ts` para salvar apenas o path do screenshot (bucket privado) e gerar URL assinada sob demanda via `/api/screenshots`

## Sprint 3 — Painel Web (Implementada — pendente validação com Supabase)
- [x] Criar `apps/web` com Next.js 15 (App Router), Tailwind CSS, Recharts e Supabase Auth
- [x] Implementar tela `/login`
- [x] Implementar tela `/config` (credenciais criptografadas, tarifa padrão, dia de envio, remetente e logs do scraper com URL assinada)
- [x] Implementar tela `/ucs` (listagem, switch de envio ativo e modal de edição)
- [x] Implementar tela `/` (Dashboard com KPIs, gráfico Recharts, últimos e-mails e botão "Sincronizar Agora")
- [x] Conectar `/api/config` e `/api/sync` ao endpoint HTTP do `apps/worker` (`WORKER_WEBHOOK_SECRET`)

## Sprint 4 — E-mails, Cron e Deploy (Implementada — pendente contas e deploy)
- [x] Implementar `apps/worker/src/jobs/billing.job.ts` com integração Resend e idempotência
- [x] Implementar `apps/worker/src/server.ts` (Express leve para trigger manual, reenvio e teste)
- [x] Implementar tela `/emails` (editor de template HTML com variáveis, preview, envio de teste e histórico com reenvio)
- [x] Configurar agendamentos `node-cron` em `apps/worker/src/index.ts` (scraper e cobrança)
- [x] Configurar `apps/worker/Dockerfile` com `xvfb-run` + `HEADLESS=false`
- [ ] Realizar deploy (`apps/web` na Vercel, `apps/worker` no Railway/Render)
