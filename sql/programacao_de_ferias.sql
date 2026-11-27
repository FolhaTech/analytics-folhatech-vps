-- Programação de férias (equivale ao programacao_de_ferias.csv)
-- Banco: MySQL 8 (VPS, schema bethadba) | tradução da versão SQL Anywhere 17 (Domínio)
-- Uma linha por período aquisitivo ainda não totalmente gozado (situação <> 3), até a data de referência.
--
-- Data de referência (usada p/ "direito" proporcional, "proporcional" e "ferias_vencidas"):
-- por padrão é hoje; para reproduzir um relatório antigo, troque por uma data fixa.
-- (o programacao_de_ferias.csv foi gerado em 13/11/2026: use DATE('2026-11-13') no lugar de CURDATE() para reproduzi-lo.)
--
-- Obs.: no CSV exportado a coluna "empresa" repete a mesma empresa em todas as linhas (erro do relatório);
--       aqui "empresa" é a empresa real do empregado.
--
-- Tradução: CURRENT DATE -> CURDATE(); DATEDIFF(month, a, b) do SQL Anywhere (conta viradas de mês do calendário)
--           -> (YEAR(b)-YEAR(a))*12 + MONTH(b)-MONTH(a); TOP 1 + derived table -> ORDER BY ... LIMIT 1 direto no
--           subselect correlacionado (MySQL não permite referência externa dentro de derived table).

WITH par AS (SELECT CURDATE() AS ref)
SELECT
    e.i_empregados                                   AS cod,
    e.nome                                           AS nome,
    e.admissao                                       AS admissao,
    -- vencimento do período vencido mais antigo
    (SELECT MIN(v.data_fim) FROM bethadba.foferias_aquisitivos v
      WHERE v.codi_emp = e.codi_emp AND v.i_empregados = e.i_empregados
        AND v.situacao IN (1, 2) AND v.data_fim < par.ref)             AS vecto_ferias,
    -- quantidade de períodos vencidos e não gozados
    (SELECT COUNT(*) FROM bethadba.foferias_aquisitivos v
      WHERE v.codi_emp = e.codi_emp AND v.i_empregados = e.i_empregados
        AND v.situacao IN (1, 2) AND v.data_fim < par.ref)             AS ferias_vencidas,
    -- avos do período em curso, no formato MM/12 (meses completos, limitados a 0..12)
    (SELECT CONCAT(LPAD(LEAST(GREATEST(
                    (YEAR(par.ref) - YEAR(c.data_inicio)) * 12 + MONTH(par.ref) - MONTH(c.data_inicio)
                    - CASE WHEN DAY(par.ref) < DAY(c.data_inicio) THEN 1 ELSE 0 END, 0), 12), 2, '0'), '/12')
       FROM bethadba.foferias_aquisitivos c
      WHERE c.codi_emp = e.codi_emp AND c.i_empregados = e.i_empregados
        AND c.data_inicio <= par.ref AND c.data_fim >= par.ref
      ORDER BY c.data_inicio DESC
      LIMIT 1)                                                          AS proporcional,
    a.data_inicio                                    AS inicio_aquisitivo,
    a.data_fim                                       AS fim_aquisitivo,
    pr.gozo_inicio                                   AS inicio_gozo_ferias,
    pr.dias_gozo                                     AS quantidade_de_dias,
    CASE WHEN pr.paga_abono = 'S' THEN pr.dias_abono END              AS abono,
    CASE pr.paga_ad13 WHEN 'S' THEN 'Sim' WHEN 'N' THEN 'Não' END      AS decimo_terceiro_salario,
    -- direito: período em curso é proporcional aos avos já cumpridos
    CASE WHEN a.data_fim >= par.ref
         THEN 2.5 * LEAST(
                    (YEAR(par.ref) - YEAR(a.data_inicio)) * 12 + MONTH(par.ref) - MONTH(a.data_inicio)
                    - CASE WHEN DAY(par.ref) < DAY(a.data_inicio) THEN 1 ELSE 0 END, 12)
         ELSE a.dias_direito END                     AS direito,
    a.dias_gozados                                   AS dias_gozados,
    a.dias_direito - a.dias_gozados - a.dias_abono   AS dias_restante,
    a.limite_para_gozo                               AS limite,
    NULLIF(a.afast_previdencia + a.afast_sem_remuneracao + a.afast_com_remuneracao, 0) AS dias_afastado,
    NULLIF(a.dias_faltas, 0)                         AS quantidade_faltas,
    g.nome_emp                                       AS empresa
FROM par
CROSS JOIN bethadba.foferias_aquisitivos a
JOIN bethadba.foempregados e ON e.codi_emp = a.codi_emp AND e.i_empregados = a.i_empregados
JOIN bethadba.geempre g      ON g.codi_emp = a.codi_emp
LEFT JOIN bethadba.foferias_programacao pr
       ON pr.codi_emp = a.codi_emp AND pr.i_empregados = a.i_empregados
      AND pr.i_ferias_aquisitivos = a.i_ferias_aquisitivos AND pr.tipo = 1
      -- só programações ainda não realizadas (sem gozo lançado) ou com início no futuro
      AND (pr.i_ferias_gozo IS NULL OR pr.gozo_inicio >= par.ref)
WHERE a.situacao <> 3
  AND a.data_inicio <= par.ref
ORDER BY g.nome_emp, e.i_empregados, a.data_inicio;
