# ADR 001 — Patchright, Perfil Persistente e xvfb-run

- **Status:** Aceito
- **Contexto:** Durante a Sprint 1, o portal `agenciavirtual.neoenergia.com` (protegido por Akamai Bot Manager / `edgesuite.net`) bloqueou requisições com HTTP 403 quando automatizado com `playwright` padrão e também ao rodar em `HEADLESS=true`. Além disso, abrir um contexto limpo a cada execução descartava cookies de sessão/desafio e forçava logins repetidos.

## Decisão
1. Substituir `playwright` por **`patchright`** no `apps/worker` (drop-in replacement que reduz vazamentos de CDP e `navigator.webdriver`).
2. Usar o Google Chrome instalado (`channel: 'chrome'`) com `--disable-blink-features=AutomationControlled`.
3. Adotar **`launchPersistentContext`** apontando para `apps/worker/debug/chrome-profile` para reaproveitar cookies e sessão entre execuções.
4. Executar o scraper com **`HEADLESS=false`** (em produção Linux/Docker, usando **`xvfb-run`** para fornecer um display virtual X11).

## Alternativas Consideradas
- **`playwright` padrão com `channel: 'chrome'`:** Continuou sofrendo bloqueio e impediu a progressão confiável após o login.
- **`HEADLESS=true` com `patchright`:** Ainda retornou `HTTP 403` logo no `GET https://agenciavirtual.neoenergia.com/`.

## Consequências
- **Positivas:** Login, seleção de estado/perfil, listagem de UCs e coleta das APIs JSON (`/historicos/ucs/` e `/faturas/ucs/faturas`) funcionaram de forma estável com HTTP 200.
- **Negativas / Atenção:** O `Dockerfile` do worker na Sprint 4 precisará incluir `xvfb` e iniciar o processo via `xvfb-run`, além de manter um volume persistente (opcional) ou intervalo seguro entre execuções.
