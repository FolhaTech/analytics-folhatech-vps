-- Schema do painel no PostgreSQL da Azure. Cria apenas objetos novos (schema "painel");
-- nao altera nenhuma tabela existente em "public".
create schema if not exists painel;

create table if not exists painel.users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  nome text,
  departamento text,
  senha_hash text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists users_email_uq on painel.users (lower(email));

create table if not exists painel.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references painel.users(id) on delete cascade,
  role text not null check (role in ('diretoria','gestor','rh','financeiro','admin')),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table if not exists painel.user_company_access (
  user_id uuid primary key references painel.users(id) on delete cascade,
  all_companies boolean not null default false,
  company_codes integer[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists painel.importacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  arquivo text not null,
  competencia date,
  linhas integer not null default 0,
  status text not null default 'ok',
  mensagem text,
  user_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists painel.empregados (
  id uuid primary key default gen_random_uuid(),
  cod_emp integer not null,
  cod_epr integer not null,
  nome text not null,
  admissao date, salario double precision, categoria text, cargo text, cbo text, funcao text,
  empresa text, departamento text, sindicato text, cpf text, pis text, rg text,
  data_nascimento date, endereco text, numero text, bairro text, cep text, cidade text, uf text,
  telefone text, celular text, email text, sexo text, estado_civil text, raca_cor text,
  grau_instrucao text, situacao text, data_demissao date, motivo_demissao text, tipo_empregado text,
  updated_at timestamptz not null default now(),
  unique (cod_emp, cod_epr)
);
create index if not exists empregados_identity_idx on painel.empregados (cod_epr, upper(trim(nome)));
create index if not exists empregados_nome_idx on painel.empregados (nome);

create table if not exists painel.movimentos (
  id uuid primary key default gen_random_uuid(),
  competencia date not null,
  cod_epr integer not null,
  nome_empregado text not null,
  codigo_rubrica integer,
  rubrica text not null,
  tipo text not null,
  familia text not null default 'OUTROS',
  unidade text,
  valor_calculado double precision not null default 0,
  valor_informado double precision not null default 0,
  empresa text, departamento text,
  empregado_id uuid references painel.empregados(id) on delete set null,
  importacao_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists movimentos_empregado_id_idx on painel.movimentos (empregado_id);
create index if not exists movimentos_competencia_idx on painel.movimentos (competencia);
create index if not exists movimentos_identity_idx on painel.movimentos (cod_epr, upper(trim(nome_empregado)));

create table if not exists painel.provisoes_13 (
  id uuid primary key default gen_random_uuid(),
  competencia date not null, cod_epr integer not null, nome text not null,
  admissao date, avos text,
  valor double precision, vantagens double precision, decimo_salario double precision,
  devido double precision, do_mes double precision, inss double precision, fgts double precision, pis double precision
);

create table if not exists painel.provisoes_ferias (
  id uuid primary key default gen_random_uuid(),
  competencia date not null, cod_epr integer not null, nome text not null,
  vencimento date,
  dias_vencidos double precision, dias_proporcionais double precision, faltas double precision,
  ferias double precision, vantagens double precision, um_terco double precision,
  devido double precision, do_mes double precision, inss double precision, fgts double precision, pis double precision
);

create table if not exists painel.programacao_ferias (
  id uuid primary key default gen_random_uuid(),
  cod_epr integer not null, nome text not null,
  admissao date, vencimento date, vencidas double precision, avos text,
  inicio date, fim date, dias_direito double precision, gozados double precision,
  restante double precision, limite date, dias_afast double precision, dias_faltas double precision
);

-- Vincula movimentos ao cadastro por codigo + nome, preferindo o ativo.
create or replace function painel.revincular_movimentos() returns integer
language sql as $$
  with e as (
    select distinct on (cod_epr, upper(trim(nome))) id, cod_epr, nome, departamento, empresa
    from painel.empregados
    order by cod_epr, upper(trim(nome)), (data_demissao is null) desc
  ), upd as (
    update painel.movimentos m
    set empregado_id = e.id, departamento = e.departamento, empresa = e.empresa
    from e
    where m.cod_epr = e.cod_epr and upper(trim(m.nome_empregado)) = upper(trim(e.nome))
    returning m.id
  )
  select count(*)::integer from upd;
$$;
