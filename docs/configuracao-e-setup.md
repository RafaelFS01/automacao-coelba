# Configuração Manual e Setup Local

Guia para subir o projeto em um computador novo a partir do repositório clonado e concluir os ajustes manuais nos serviços externos.

## 1. Pré-requisitos
- **Node.js 22** (recomendado via `nvm`).
- **pnpm 9.x** (`corepack enable` ou `npm install -g pnpm`).
- **Google Chrome** instalado no sistema (o worker usa `channel: 'chrome'` via `patchright`).

## 2. Inicialização em um Computador Novo
```powershell
git clone https://github.com/RafaelFS01/automacao-coelba.git
cd automacao-coelba

# Ativar Node.js 22 (se usar nvm)
nvm install 22
nvm use 22

# Instalar dependências do monorepo
pnpm install
# (Caso o pnpm não esteja no PATH no PowerShell, use: npx pnpm install)

# Compilar pacote compartilhado e worker
pnpm --filter @neoenergia/shared build
pnpm --filter @neoenergia/worker build
```

## 3. Variáveis de Ambiente do Worker
Copie `apps/worker/.env.example` para `apps/worker/.env` e preencha:

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `NEOENERGIA_DOC` | Fallback | CPF/CNPJ da conta Neoenergia (usado se não estiver cadastrado no Supabase). |
| `NEOENERGIA_PASS` | Fallback | Senha da conta Neoenergia (usada se não estiver cadastrada no Supabase). |
| `NEOENERGIA_STATE` | Não | Estado padrão na seleção inicial (default: `Bahia`). |
| `HEADLESS` | Sim (local) | Use `false` (com `true`, o Akamai bloqueia com HTTP 403). |
| `SUPABASE_URL` | Para persistir | URL do projeto Supabase (`https://...supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Para persistir | Chave `service_role` (nunca expor no frontend). |
| `ENCRYPTION_KEY` | Para credenciais no banco | Chave hex de 32 bytes (64 caracteres) para AES-256-GCM. |

Gerar uma `ENCRYPTION_KEY` válida:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 4. Executar o Scraper Localmente
```powershell
pnpm worker:dev
# ou: npx pnpm worker:dev
```
Na primeira execução, será criada a pasta `apps/worker/debug/` (ignorada pelo Git) contendo o perfil persistente do Chrome (`chrome-profile/`), respostas JSON de debug e eventuais screenshots de erro.

## 5. Checklist de Configuração Manual (Serviços Externos)

### Supabase (Sprint 2)
- [ ] Criar o projeto no Supabase.
- [ ] Executar o conteúdo de [supabase/schema.sql](../supabase/schema.sql) no **SQL Editor**.
- [ ] Criar o bucket privado `scraper-screenshots` no **Supabase Storage**.
- [ ] Preencher `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `ENCRYPTION_KEY` em `apps/worker/.env`.
- [ ] Rodar `pnpm worker:dev` e conferir registros em `unidades_consumidoras`, `leituras_consumo` e `logs_execucao_scraper`.

### Resend e Deploy (Sprints 3 e 4 — futuro)
- [ ] Configurar conta, domínio verificado e chave de API no **Resend**.
- [ ] Criar um usuário administrador no **Supabase Auth** (desabilitando auto-registro público).
- [ ] Definir `WORKER_WEBHOOK_SECRET` compartilhado entre `apps/web` e `apps/worker`.
- [ ] Deploy do `apps/web` na Vercel e do `apps/worker` (Docker com `xvfb-run` e `HEADLESS=false`) no Railway ou Render.
