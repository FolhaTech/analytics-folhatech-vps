-- Banco "folhatech" no MySQL da VPS: login, permissoes e copia dos dados do painel.
-- Datas/horas em UTC. Os dados de origem ficam no banco "bethadba" (replica do Dominio) e nao sao alterados.
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  email VARCHAR(255) NOT NULL,
  nome VARCHAR(255) NULL,
  departamento VARCHAR(255) NULL,
  senha_hash TEXT NOT NULL,
  session_version INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (id),
  UNIQUE KEY users_email_uq (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_roles (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  role VARCHAR(20) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (id),
  UNIQUE KEY user_roles_uq (user_id, role),
  CONSTRAINT user_roles_role_ck CHECK (role IN ('diretoria','gestor','rh','financeiro','admin')),
  CONSTRAINT user_roles_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_company_access (
  user_id CHAR(36) NOT NULL,
  all_companies TINYINT(1) NOT NULL DEFAULT 0,
  company_codes JSON NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (user_id),
  CONSTRAINT uca_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS importacoes (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  tipo VARCHAR(40) NOT NULL,
  arquivo VARCHAR(400) NOT NULL,
  competencia DATE NULL,
  linhas INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'ok',
  mensagem TEXT NULL,
  user_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (id),
  KEY importacoes_tipo_idx (tipo, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS empregados (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  cod_emp INT NOT NULL,
  cod_epr INT NOT NULL,
  nome VARCHAR(255) NOT NULL,
  admissao DATE NULL, salario DOUBLE NULL, categoria VARCHAR(100) NULL, cargo VARCHAR(255) NULL,
  cbo VARCHAR(40) NULL, funcao VARCHAR(255) NULL,
  empresa VARCHAR(255) NULL, departamento VARCHAR(255) NULL, sindicato VARCHAR(255) NULL,
  cpf VARCHAR(40) NULL, pis VARCHAR(40) NULL, rg VARCHAR(60) NULL,
  data_nascimento DATE NULL, endereco VARCHAR(255) NULL, numero VARCHAR(40) NULL, bairro VARCHAR(120) NULL,
  cep VARCHAR(20) NULL, cidade VARCHAR(120) NULL, uf VARCHAR(10) NULL,
  telefone VARCHAR(60) NULL, celular VARCHAR(60) NULL, email VARCHAR(255) NULL,
  sexo VARCHAR(30) NULL, estado_civil VARCHAR(60) NULL, raca_cor VARCHAR(60) NULL,
  grau_instrucao VARCHAR(120) NULL, situacao VARCHAR(120) NULL, data_demissao DATE NULL,
  motivo_demissao VARCHAR(200) NULL, tipo_empregado VARCHAR(60) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (id),
  UNIQUE KEY empregados_uq (cod_emp, cod_epr),
  KEY empregados_identity_idx (cod_epr, nome(100)),
  KEY empregados_nome_idx (nome(100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS movimentos (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  competencia DATE NOT NULL,
  cod_emp INT NULL,
  cod_epr INT NOT NULL,
  nome_empregado VARCHAR(255) NOT NULL,
  codigo_rubrica INT NULL,
  rubrica VARCHAR(255) NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  familia VARCHAR(60) NOT NULL DEFAULT 'OUTROS',
  unidade VARCHAR(40) NULL,
  valor_calculado DOUBLE NOT NULL DEFAULT 0,
  valor_informado DOUBLE NOT NULL DEFAULT 0,
  empresa VARCHAR(255) NULL, departamento VARCHAR(255) NULL,
  empregado_id CHAR(36) NULL,
  importacao_id CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (id),
  KEY movimentos_empregado_id_idx (empregado_id),
  KEY movimentos_competencia_idx (competencia),
  KEY movimentos_emp_epr_idx (cod_emp, cod_epr),
  KEY movimentos_identity_idx (cod_epr, nome_empregado(100)),
  CONSTRAINT movimentos_emp_fk FOREIGN KEY (empregado_id) REFERENCES empregados(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS provisoes_13 (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  competencia DATE NOT NULL, cod_epr INT NOT NULL, nome VARCHAR(255) NOT NULL,
  admissao DATE NULL, avos VARCHAR(20) NULL,
  valor DOUBLE NULL, vantagens DOUBLE NULL, decimo_salario DOUBLE NULL,
  devido DOUBLE NULL, do_mes DOUBLE NULL, inss DOUBLE NULL, fgts DOUBLE NULL, pis DOUBLE NULL,
  PRIMARY KEY (id),
  KEY provisoes_13_ident_idx (cod_epr, nome(100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS provisoes_ferias (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  competencia DATE NOT NULL, cod_epr INT NOT NULL, nome VARCHAR(255) NOT NULL,
  vencimento DATE NULL,
  dias_vencidos DOUBLE NULL, dias_proporcionais DOUBLE NULL, faltas DOUBLE NULL,
  ferias DOUBLE NULL, vantagens DOUBLE NULL, um_terco DOUBLE NULL,
  devido DOUBLE NULL, do_mes DOUBLE NULL, inss DOUBLE NULL, fgts DOUBLE NULL, pis DOUBLE NULL,
  PRIMARY KEY (id),
  KEY provisoes_ferias_ident_idx (cod_epr, nome(100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS programacao_ferias (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  cod_epr INT NOT NULL, nome VARCHAR(255) NOT NULL,
  admissao DATE NULL, vencimento DATE NULL, vencidas DOUBLE NULL, avos VARCHAR(20) NULL,
  inicio DATE NULL, fim DATE NULL, dias_direito DOUBLE NULL, gozados DOUBLE NULL,
  restante DOUBLE NULL, limite DATE NULL, dias_afast DOUBLE NULL, dias_faltas DOUBLE NULL,
  PRIMARY KEY (id),
  KEY programacao_ferias_ident_idx (cod_epr, nome(100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sync_estado (
  id TINYINT NOT NULL DEFAULT 1,
  assinatura TEXT NULL,
  alterado_em DATETIME(3) NULL,
  verificado_em DATETIME(3) NULL,
  PRIMARY KEY (id),
  CONSTRAINT sync_estado_ck CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_tentativas (
  chave VARCHAR(300) NOT NULL,
  tentativas INT NOT NULL DEFAULT 0,
  bloqueado_ate DATETIME(3) NULL,
  atualizado_em DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (chave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
