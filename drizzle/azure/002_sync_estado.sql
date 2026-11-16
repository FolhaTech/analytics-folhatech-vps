-- Estado da sincronizacao: assinatura (contadores de escrita) das tabelas de origem na ultima sync
-- e quando uma mudanca na origem foi percebida pela primeira vez.
create table if not exists painel.sync_estado (
  id boolean primary key default true check (id),
  assinatura text,
  alterado_em timestamptz,
  verificado_em timestamptz
);
