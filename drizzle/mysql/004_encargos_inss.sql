-- Encargos de INSS da empresa (patronal, RAT e terceiros) da folha mensal, vindos da GPS do Domínio (foguiainss)
-- e rateados por empregado na proporção dos proventos (ver sql/encargos_inss.sql). cod_epr NULL = parte da guia
-- sem empregado com proventos na empresa/filial (ex.: só pró-labore).
CREATE TABLE IF NOT EXISTS encargos_inss (
  id CHAR(36) NOT NULL DEFAULT (UUID()),
  competencia DATE NOT NULL,
  cod_emp INT NOT NULL,
  filial INT NULL,
  cod_epr INT NULL,
  proventos DOUBLE NULL,
  patronal DOUBLE NULL,
  rat DOUBLE NULL,
  terceiros DOUBLE NULL,
  PRIMARY KEY (id),
  KEY encargos_inss_comp_idx (competencia),
  KEY encargos_inss_emp_idx (cod_emp, cod_epr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
