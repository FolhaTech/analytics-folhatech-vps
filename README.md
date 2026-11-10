# Analytics Folhatech

Painel de análise da folha (TanStack Start + React). Roda na Vercel e usa **somente o PostgreSQL da Azure**:
tabelas de origem em `public` e, para o painel, o schema `painel` (usuários, papéis, acesso por empresa e cópia dos dados).

## Configuração
1. Preencha as variáveis de `.env.example` (local: `.env`; produção: Vercel → Settings → Environment Variables).
2. Criar as tabelas do painel: `node scripts/db.mjs migrar`
3. Criar o primeiro administrador: `ADMIN_SENHA='...' node scripts/db.mjs admin email@dominio.com "Nome"`
4. `npm install && npm run dev` (http://localhost:8080)

## Deploy
Vercel detecta o Nitro automaticamente. Sincronização: botão "Sincronizar agora" (aba Importar) ou `POST/GET /api/public/sync-azure`
com `Authorization: Bearer <AZURE_SYNC_TOKEN>`.

`drizzle/migrations/` é o histórico do backend antigo (Supabase) e não é mais usado; o schema atual está em `drizzle/azure/`.
