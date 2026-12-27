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
- [ ] Ajustar `scraper.job.ts` para usar URL assinada (`createSignedUrl`) ou salvar apenas o path do screenshot (bucket privado)

## Sprint 3 — Painel Web (Pendente)
- [ ] Criar `apps/web` com Next.js 15 (App Router), Tailwind CSS, shadcn/ui e Supabase Auth
- [ ] Implementar tela `/login`
- [ ] Implementar tela `/config` (credenciais criptografadas, tarifa padrão, dia de envio, remetente e logs do scraper)
- [ ] Implementar tela `/ucs` (listagem, switch de envio ativo e modal/drawer de edição)
- [ ] Implementar tela `/` (Dashboard com KPIs, gráfico Recharts, últimos e-mails e botão "Sincronizar Agora")
- [ ] Conectar `/api/config` e `/api/sync` ao endpoint HTTP do `apps/worker` (`WORKER_WEBHOOK_SECRET`)

## Sprint 4 — E-mails, Cron e Deploy (Pendente)
- [ ] Implementar `apps/worker/src/jobs/billing.job.ts` com integração Resend e idempotência
- [ ] Implementar `apps/worker/src/server.ts` (Express/Fastify leve para trigger manual)
- [ ] Implementar tela `/emails` (editor de template HTML com variáveis, envio de teste e histórico com reenvio)
- [ ] Configurar agendamentos `node-cron` em `apps/worker/src/index.ts` (scraper e cobrança)
- [ ] Configurar `apps/worker/Dockerfile` com `xvfb-run` + `HEADLESS=false` e preparar deploy (`apps/web` na Vercel, `apps/worker` no Railway/Render)
