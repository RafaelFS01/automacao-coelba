# Documentação — Neoenergia Manager

Sistema para automatizar a coleta mensal de consumo de energia (kWh) e faturas na Agência Virtual da Neoenergia (Coelba/Bahia), centralizar os dados no Supabase e (nas próximas sprints) gerenciar cobranças e disparos de e-mail via painel web.

## Sumário

- [Plano de Execução (Sprints 1 a 4)](./plano-execucao.md) — Status atual e tarefas pendentes.
- [Arquitetura e Stack](./arquitetura.md) — Visão geral do monorepo, tecnologias atuais e planejadas.
- [Estrutura de Pastas e Arquivos](./estrutura-arquivos.md) — Índice com a função de cada pasta e arquivo.
- [Fluxos de Execução](./fluxos-execucao.md) — Passo a passo do scraper (implementado) e cobrança (planejada).
- [Configuração Manual e Setup](./configuracao-e-setup.md) — Como inicializar o projeto em um computador novo e configurar serviços externos.
- [Deploy em Nuvem](./deploy-nuvem.md) — Passo a passo para publicar `apps/worker` (Railway) e `apps/web` (Vercel).
- **Decisões de Arquitetura (ADR):**
  - [001 — Patchright, perfil persistente e xvfb-run](./decisoes/001-patchright-e-perfil-persistente.md)
