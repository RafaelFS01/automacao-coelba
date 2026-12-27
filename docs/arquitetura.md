# Arquitetura e Stack — Neoenergia Manager

## Visão Geral

O projeto utiliza um **monorepo TypeScript** (`Turborepo + pnpm`) separando o código compartilhado (`packages/shared`), o worker de automação (`apps/worker`) e o futuro painel administrativo (`apps/web`), conectados ao mesmo banco **PostgreSQL (Supabase)**.

```mermaid
flowchart LR
  Portal["Agência Virtual Neoenergia"] --> Worker["apps/worker (Node.js + Patchright)"]
  Worker --> Shared["packages/shared (types, crypto, billing)"]
  Worker --> Supabase[("Supabase (PostgreSQL + Storage)")]
  Web["apps/web (Planejado - Next.js 15)"] -.-> Shared
  Web -.-> Supabase
  Web -.->|"Webhook /api/sync (Planejado)"| Worker
  Worker -.->|"E-mails (Planejado - Resend)"| Resend["Resend"]
```

## Tecnologias Utilizadas

### Implementadas no repositório
| Camada | Tecnologia | Uso atual |
| --- | --- | --- |
| **Monorepo** | Turborepo `^2.3.3` + pnpm `9.15.0` | Orquestração de scripts (`build`, `typecheck`, `dev`) e compartilhamento de pacotes. |
| **Linguagem** | TypeScript `^5.7.2` (ES2022 / NodeNext) | Tipagem estrita compartilhada via `tsconfig.base.json`. |
| **Automação Web** | `patchright` `^1.49.1` | Drop-in replacement do Playwright com menor detecção pelo Akamai/CDP. |
| **Banco & Storage** | `@supabase/supabase-js` `^2.49.1` | Persistência em PostgreSQL e upload de screenshots de erro no Storage. |
| **Criptografia** | Node.js `node:crypto` (AES-256-GCM) | Proteção de CPF/CNPJ e senha da Neoenergia antes de salvar no banco. |
| **Execução Worker** | `tsx` `^4.19.2` + `dotenv` `^16.4.7` | Execução direta em TS e leitura de `.env` local. |

### Planejadas (Sprints 3 e 4)
| Camada | Tecnologia | Papel previsto |
| --- | --- | --- |
| **Painel Web** | Next.js 15 (App Router) + Tailwind CSS + shadcn/ui + Recharts | Dashboard, CRUD de UCs, editor de e-mail, configurações e rotas de API. |
| **Autenticação** | Supabase Auth | Login administrativo com RLS já configurado nas tabelas. |
| **Agendamento** | `node-cron` | Execução periódica do scraper e disparo diário de cobranças. |
| **Servidor HTTP Worker** | Express ou Fastify | Receber trigger manual do botão *Sincronizar Agora*. |
| **E-mails** | Resend (SDK Node.js) | Envio transacional com logs e idempotência. |
| **Deploy Worker** | Docker + `xvfb-run` (Railway/Render) | Rodar com `HEADLESS=false` em display virtual para evitar bloqueio 403 do Akamai. |

## Estado Atual vs. Alvo
- **Implementado:** Base do monorepo, `packages/shared` (tipos, AES-256-GCM, cálculo e template de e-mail), `supabase/schema.sql` e `apps/worker` (login, extração de UCs, parser de histórico de consumo/faturas, resiliência por UC e persistência no Supabase).
- **Pendente:** Validação manual final do Supabase/Storage, `apps/web/`, `billing.job.ts`, `server.ts`, `node-cron` e `Dockerfile`.
