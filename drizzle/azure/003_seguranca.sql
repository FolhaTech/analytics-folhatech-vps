-- Versão da sessão (trocar a senha invalida cookies antigos) e controle de tentativas de login.
alter table painel.users add column if not exists session_version integer not null default 0;

create table if not exists painel.login_tentativas (
  chave text primary key,
  tentativas integer not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
