# Analytics Folhatech (VPS)

Painel de análise da folha (TanStack Start + React). Lê o **MySQL da VPS**:

- banco `bethadba`: réplica do Domínio (somente leitura, atualizada com os logs do Domínio);
- banco `folhatech`: login, permissões e a cópia dos dados que alimenta as telas.

As consultas que transformam o Domínio nas tabelas do painel estão em `sql/*.sql` (somente SELECT).

## Configuração
1. Preencha as variáveis de `.env.example` (local: `.env`; produção: Vercel → Settings → Environment Variables).
2. Criar o banco e as tabelas do painel: `node scripts/db.mjs migrar`
3. Criar o primeiro administrador: `ADMIN_SENHA='...' node scripts/db.mjs admin email@dominio.com "Nome"`
4. `npm install && npm run dev` (http://localhost:8080)
5. Primeira carga: entre como administrador → aba Importar → "Sincronizar agora" (roda melhor localmente: na Vercel a função tem limite de tempo).

## Versão
A versão aparece no rodapé do menu lateral, no topo das telas no celular e na tela de login, no formato `v1.0.0 · a1b2c3d`:
o campo `version` do `package.json` mais o commit do build (passe o mouse para ver a data do build).

A cada alteração, suba a versão antes do commit:
- `npm run versao:patch`: correções e ajustes pequenos (1.0.0 → 1.0.1)
- `npm run versao:minor`: telas ou funcionalidades novas (1.0.1 → 1.1.0)
- `npm run versao:major`: mudanças que quebram compatibilidade (1.1.0 → 2.0.0)

## Deploy
Vercel detecta o Nitro automaticamente. Sincronização: botão "Sincronizar agora" (aba Importar) ou `POST /api/public/sync`
com `Authorization: Bearer <SYNC_TOKEN>`. Depois da primeira carga, a sincronização agendada regrava só os 2 meses mais recentes de movimentos.

`drizzle/migrations/` é o histórico do backend antigo (Supabase) e não é mais usado; o schema atual está em `drizzle/mysql/`.
