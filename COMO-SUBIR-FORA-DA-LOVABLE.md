# Como subir este painel fora da Lovable

Este pacote contém o código-fonte completo do painel de folha de pagamento
(TanStack Start + React + Tailwind), os arquivos de configuração, o arquivo de
dependências e os scripts que criam as tabelas e funções do banco.

## O que está no pacote

| Pasta / arquivo | O que é |
| - | - |
| `src/` | Todo o código do painel: telas, relatórios, login, sincronização com a Azure |
| `public/` | Ícone e arquivo de robôs |
| `drizzle/migrations/` | Scripts que criam tabelas, políticas de acesso e funções no banco |
| `supabase/config.toml` | Configuração do backend |
| `.env` | Endereço e chave pública do backend atual (já preenchidos) |
| `package.json`, `bun.lock` | Lista de dependências e versão travada delas |
| `Dockerfile` | Arquivo para rodar em contêiner (Docker) |
| `.env.example` | Modelo das variáveis que você precisa preencher |

## O que NÃO está no pacote (você precisa fornecer)

Estes valores ficam guardados como segredos no servidor e não vão no download:

- `AZURE_PG_HOST`, `AZURE_PG_PORT`, `AZURE_PG_DATABASE`, `AZURE_PG_USER`, `AZURE_PG_PASSWORD` — acesso ao banco PostgreSQL na Azure
- `AZURE_SYNC_TOKEN` — senha que protege a rotina de sincronização
- `SUPABASE_SERVICE_ROLE_KEY` — chave administrativa do backend (só o servidor usa)

Sem essas variáveis o painel abre, faz login e mostra os dados que já estão no
banco, mas o botão **Sincronizar agora** e a leitura automática ficam com erro.

## 1. Rodar no seu computador (teste)

Pré-requisito: Node.js 22 ou mais novo.

```bash
npm install        # ou: bun install
npm run dev        # abre em http://localhost:8080
```

## 2. Gerar a versão de produção

O painel roda código no servidor, então precisa de um servidor — não basta
hospedar arquivos estáticos.

```bash
# para rodar no seu próprio servidor / contêiner
NITRO_PRESET=node_server npm run build
node .output/server/index.mjs     # sobe em http://localhost:3000
```

Para outra plataforma (Vercel, Netlify, Cloudflare, AWS...), o Nitro reconhece
a maioria sozinho; veja a lista em https://nitro.build/deploy

## 3. Rodar com Docker

```bash
docker build -t folha-analytics .
docker run -p 3000:3000 --env-file .env folha-analytics
```

## 4. Variáveis de ambiente

Copie `.env.example` para `.env` e preencha. As que o painel lê:

| Variável | Para que serve | Onde é obrigatória |
| - | - | - |
| `VITE_SUPABASE_URL` | Endereço do backend (navegador) | sempre |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave pública do backend (navegador) | sempre |
| `SUPABASE_URL` | Endereço do backend (servidor) | sempre |
| `SUPABASE_PUBLISHABLE_KEY` | Chave pública (servidor) | sempre |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave administrativa do backend | servidor |
| `AZURE_PG_HOST` / `_PORT` / `_DATABASE` / `_USER` / `_PASSWORD` | Banco na Azure | servidor |
| `AZURE_SYNC_TOKEN` | Protege a rota de sincronização | servidor |

## 5. Banco de dados e login

O backend (banco, login, permissões) hoje fica na Lovable Cloud. Duas opções:

**a) Manter o backend onde está** — basta apontar as variáveis acima para o
mesmo endereço do `.env` deste pacote. Login, perfis e restrição por empresa
continuam funcionando igual.

**b) Levar o backend para o seu próprio servidor** — é preciso criar um
Supabase (gerenciado ou auto-hospedado) seu, aplicar os scripts de
`drizzle/migrations/` nesse banco, copiar os dados e só então trocar as
variáveis. Somente mover o PostgreSQL não leva login, armazenamento e
permissões junto.

## 6. Sincronização automática (8h e 19h)

Hoje ela é disparada por uma rotina do backend, que chama
`POST /api/public/sync-azure` com o token de acesso. Fora da Lovable, você
precisa criar a rotina no seu servidor, por exemplo no crontab:

```cron
0 8,19 * * * curl -X POST -H "Authorization: Bearer SEU_TOKEN" https://SEU-DOMINIO/api/public/sync-azure
```

O botão **Sincronizar agora** na aba Importar continua funcionando do mesmo jeito.

## 7. Antes de usar de verdade

- Confira se login, uma aba de relatório e o botão Sincronizar agora funcionam
  no novo endereço.
- Cadastre o novo endereço nas URLs de redirecionamento permitidas do login.
- Troque as senhas que circularam pelo chat.
