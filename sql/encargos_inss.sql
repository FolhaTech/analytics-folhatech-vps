-- Encargos de INSS da empresa (INSS patronal, RAT e terceiros) da folha mensal, rateados por empregado.
-- Banco: MySQL 8 (VPS, schema bethadba)
--
-- Origem dos valores: foguiainss (a GPS que o Domínio calcula), por empresa (codi_emp), filial e competência:
--   empresa = INSS patronal | acid_trab = RAT (acidente de trabalho) | terceiros = outras entidades (Sistema S etc.)
-- A réplica não traz esses valores por empregado (as colunas de fobasesserv vêm vazias), e uma guia pode cobrir
-- vários serviços (ex.: empresa 4 tem dezenas de serviços na mesma filial). Para o painel poder filtrar por
-- empresa/serviço, departamento, cargo etc., cada guia é rateada entre os empregados da mesma empresa e filial
-- na proporção dos proventos (P) da folha mensal no mês. Sem filtros, a soma bate com a guia.
--
-- Filial do empregado: fobasesserv (i_filiais da folha mensal do mês); sem essa linha, assume a filial 1.
-- Guia sem empregado com proventos (ex.: só pró-labore) vira uma linha sem empregado (cod_empregado NULL).

WITH guia AS (
    SELECT codi_emp,
           i_filiais,
           SUM(empresa)   AS patronal,
           SUM(acid_trab) AS rat,
           SUM(terceiros) AS terceiros
    FROM bethadba.foguiainss
    WHERE tipo_process = 11
      AND competencia >= '{{MOV_INICIO}}' AND competencia < '{{MOV_FIM}}'
    GROUP BY codi_emp, i_filiais
),
filial AS (
    SELECT codi_emp, i_empregados, MIN(i_filiais) AS i_filiais
    FROM bethadba.fobasesserv
    WHERE rateio = 0 AND simulacao = 0 AND tipo_process = 11
      AND competencia >= '{{MOV_INICIO}}' AND competencia < '{{MOV_FIM}}'
    GROUP BY codi_emp, i_empregados
),
proventos AS (
    SELECT m.codi_emp, m.i_empregados, SUM(m.valor_cal) AS proventos
    FROM bethadba.fomovtoserv m
    WHERE m.rateio = 0 AND m.simulacao = 0 AND m.tipo_proces = 11 AND m.prov_desc = 'P'
      AND m.data >= '{{MOV_INICIO}}' AND m.data < '{{MOV_FIM}}'
    GROUP BY m.codi_emp, m.i_empregados
),
base AS (
    SELECT p.codi_emp, COALESCE(f.i_filiais, 1) AS i_filiais, p.i_empregados, p.proventos
    FROM proventos p
    LEFT JOIN filial f ON f.codi_emp = p.codi_emp AND f.i_empregados = p.i_empregados
    WHERE p.proventos > 0
),
total AS (
    SELECT codi_emp, i_filiais, SUM(proventos) AS proventos
    FROM base
    GROUP BY codi_emp, i_filiais
)
SELECT
    g.codi_emp                                                        AS cod_empresa,
    g.i_filiais                                                       AS filial,
    '{{MOV_INICIO}}'                                                  AS competencia,
    b.i_empregados                                                    AS cod_empregado,
    COALESCE(b.proventos, 0)                                          AS proventos,
    CASE WHEN t.proventos > 0 THEN g.patronal  * b.proventos / t.proventos ELSE g.patronal  END AS patronal,
    CASE WHEN t.proventos > 0 THEN g.rat       * b.proventos / t.proventos ELSE g.rat       END AS rat,
    CASE WHEN t.proventos > 0 THEN g.terceiros * b.proventos / t.proventos ELSE g.terceiros END AS terceiros
FROM guia g
LEFT JOIN total t ON t.codi_emp = g.codi_emp AND t.i_filiais = g.i_filiais
LEFT JOIN base  b ON b.codi_emp = g.codi_emp AND b.i_filiais = g.i_filiais
WHERE g.patronal <> 0 OR g.rat <> 0 OR g.terceiros <> 0
