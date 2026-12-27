# Deploy em Nuvem — Neoenergia Manager

Guia passo a passo para publicar o **worker** (`apps/worker`) e o **painel web** (`apps/web`) em produção.

> A aplicação não possui vendor lock-in: o `apps/web` é um Next.js 15 padrão e o `apps/worker` usa um `Dockerfile` padrão (Node 22 + Google Chrome + `xvfb-run`). Eles se comunicam exclusivamente via HTTP (`WORKER_URL` + `WORKER_WEBHOOK_SECRET`).

---

## 1. Deploy do `apps/worker` no Railway

1. Acesse [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo** → selecione `automacao-coelba`.
2. Nas configurações do serviço (**Settings**):
   - **Dockerfile Path:** `apps/worker/Dockerfile`
   - Mantenha o **Root Directory** na raiz do repositório, pois o Dockerfile copia `pnpm-lock.yaml`, `packages/shared` e `apps/worker`.
3. Em **Variables**, adicione as mesmas variáveis do seu `apps/worker/.env`:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(sua Secret key `sb_secret_...`)*
   - `ENCRYPTION_KEY` *(chave hex de 64 caracteres — deve ser idêntica à do `apps/web`)*
   - `WORKER_WEBHOOK_SECRET` *(segredo compartilhado — deve ser idêntico ao do `apps/web`)*
   - `NEOENERGIA_DOC`, `NEOENERGIA_PASS`, `NEOENERGIA_STATE` (`Bahia`) *(fallback opcional)*
   - `HEADLESS=false` *(obrigatório para evitar HTTP 403 do Akamai com `xvfb-run`)*
   - `PORT=3001`
   - `ENABLE_CRON=true`
   - `CRON_TZ=America/Bahia`
   - `SCRAPER_CRON=0 6 * * *`
   - `BILLING_CRON=0 8 * * *`
   - **E-mail (configure apenas um provedor):**
     - **SMTP (ex.: Gmail com Senha de App):** `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER`, `SMTP_PASS`
     - **Ou Resend:** `RESEND_API_KEY`
4. Em **Settings → Networking → Generate Domain**, gere a URL pública (ex.: `https://seu-worker.up.railway.app`).
5. Teste no navegador: `https://seu-worker.up.railway.app/health` → deve retornar `{"ok":true,...}`.

---

## 2. Deploy do `apps/web` na Vercel

1. Acesse [vercel.com](https://vercel.com) → **Add New → Project** → importe `automacao-coelba`.
2. Em **Root Directory**, clique em **Edit** e escolha **`apps/web`**.
   - Framework Preset: **Next.js** (detectado automaticamente).
3. Em **Environment Variables**, adicione (mesmas chaves de `apps/web/.env.local`, ajustando apenas `WORKER_URL`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(sua Publishable key `sb_publishable_...`)*
   - `SUPABASE_SERVICE_ROLE_KEY` *(sua Secret key `sb_secret_...`)*
   - `ENCRYPTION_KEY` *(idêntica à do Railway)*
   - `WORKER_WEBHOOK_SECRET` *(idêntica à do Railway)*
   - `WORKER_URL` → URL pública do Railway (ex.: `https://seu-worker.up.railway.app`, **sem barra no final**)
4. Clique em **Deploy**.

---

## 3. Validação Final em Produção

1. Abra a URL da Vercel e faça login com o usuário criado no **Supabase Auth**.
2. Em **`/config`**, salve suas credenciais da Neoenergia (criptografadas via AES-256-GCM no banco), a tarifa kWh padrão e o dia de envio.
3. No **Dashboard (`/`)**, clique em **Sincronizar Agora** e acompanhe o resultado em **`/config` → Logs de Execução do Scraper**.
4. Em **`/emails`**, envie um e-mail de teste para validar o provedor de e-mail (SMTP do Gmail ou Resend).
