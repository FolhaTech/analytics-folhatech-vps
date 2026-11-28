-- Sinalizador de carga em andamento: enquanto em_andamento = 1, a sincronização do painel não roda.
-- É ligado/desligado pelos scripts de carga da VPS (carga_flag.cjs).
create table if not exists controle_carga (
  id tinyint not null primary key,
  em_andamento tinyint(1) not null default 0,
  iniciado_em datetime null,
  atualizado_em datetime null,
  detalhe varchar(200) null
);
insert ignore into controle_carga (id, em_andamento) values (1, 0);
