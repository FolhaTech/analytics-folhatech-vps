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

## Deploy
Vercel detecta o Nitro automaticamente. Sincronização: botão "Sincronizar agora" (aba Importar) ou `POST /api/public/sync`
com `Authorization: Bearer <SYNC_TOKEN>`. Depois da primeira carga, a sincronização agendada regrava só os 2 meses mais recentes de movimentos.

`drizzle/migrations/` é o histórico do backend antigo (Supabase) e não é mais usado; o schema atual está em `drizzle/mysql/`.
