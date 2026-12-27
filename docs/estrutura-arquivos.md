# Estrutura de Pastas e Arquivos

Índice dos arquivos versionados atualmente no repositório (arquivos gerados ou sensíveis como `node_modules/`, `dist/`, `.env` e `debug/` são ignorados pelo `.gitignore`).

```text
automacao-coelba/
├── .gitignore                        # Ignora node_modules, dist, .next, .turbo, .env*, debug e logs
├── package.json                      # Scripts raiz (dev, build, typecheck, worker:dev) e deps do monorepo
├── pnpm-lock.yaml                    # Lockfile de dependências do pnpm
├── pnpm-workspace.yaml               # Define os workspaces: apps/* e packages/*
├── tsconfig.base.json                # Configuração TypeScript base compartilhada
├── turbo.json                        # Pipeline de tarefas do Turborepo (build, typecheck, dev)
├── apps/
│   └── worker/                       # Worker Node.js de scraping e persistência
│       ├── .env.example              # Modelo das variáveis de ambiente necessárias no worker
│       ├── package.json              # Dependências (patchright, supabase-js, dotenv) e scripts
│       ├── tsconfig.json             # Config TS estendendo tsconfig.base.json
│       └── src/
│           ├── index.ts              # Ponto de entrada: resolve credenciais (Supabase ou .env) e executa o scraper
│           ├── jobs/
│           │   └── scraper.job.ts    # Automação Neoenergia, interceptação JSON, parser, retry e upsert no Supabase
│           └── lib/
│               └── supabase.ts       # Inicialização singleton do cliente Supabase (service role)
├── packages/
│   └── shared/                       # Código compartilhado entre worker e futuro apps/web
│       ├── package.json              # Definição e exports do pacote @neoenergia/shared
│       ├── tsconfig.json             # Config TS estendendo tsconfig.base.json
│       └── src/
│           ├── index.ts              # Re-exporta types, crypto e billing
│           ├── types.ts              # Tipos base (NeoenergiaStatus, BillingMode, UCs e leituras)
│           ├── crypto.ts             # Funções encrypt() e decrypt() com AES-256-GCM
│           └── billing.ts            # calculateBilling() e renderEmailTemplate()
├── supabase/
│   └── schema.sql                    # Schema PostgreSQL completo (5 tabelas, índice de idempotência e RLS)
└── docs/                             # Documentação técnica e planejamento (este diretório)
    ├── README.md                     # Sumário principal da documentação
    ├── arquitetura.md                # Arquitetura, stack atual vs. planejada e diagrama
    ├── estrutura-arquivos.md         # Este índice de pastas e arquivos
    ├── fluxos-execucao.md            # Fluxos detalhados do scraper e cobrança
    ├── configuracao-e-setup.md       # Setup em computador novo e configurações manuais
    ├── plano-execucao.md             # Checklist de acompanhamento das Sprints 1 a 4
    └── decisoes/
        └── 001-patchright-e-perfil-persistente.md  # ADR sobre Patchright, perfil persistente e xvfb-run
```
