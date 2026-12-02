-- Movimentos da folha por rubrica (lançamentos mensais: proventos, descontos e informativos)
-- Banco: MySQL 8 (VPS, schema bethadba) | tradução da versão SQL Anywhere 17 (Domínio)
-- Ajuste o período no WHERE (data >= início e < fim). "data" é a competência (dia 1) nos lançamentos
-- mensais; férias, rescisão e 13º podem ter outras datas dentro do mês, por isso a competência é
-- normalizada para o dia 1.
--
-- fomovtoserv guarda cada lançamento duas vezes: rateio = 0 (consolidado) e rateio = 1 (por serviço).
-- Usamos só rateio = 0 para não duplicar valores.
--
-- tipo: P = provento, D = desconto, I = informativo/encargo do empregador (o Domínio usa "ID" p/ alguns; vira "I").
-- tipo_proces: 11 folha mensal, 41 adiantamento, 42/51/60/61/70/92 = férias, 13º, rescisão e demais processos.
--
-- Tradução: YMD(YEAR(data), MONTH(data), 1) -> DATE_SUB(data, INTERVAL DAYOFMONTH(data) - 1 DAY)

SELECT
    m.codi_emp                                       AS cod_empresa,
    m.i_empregados                                   AS cod_empregado,
    e.nome                                           AS nome_colaborador,
    g.nome_emp                                       AS empresa,
    DATE_SUB(m.data, INTERVAL DAYOFMONTH(m.data) - 1 DAY) AS competencia,
    m.tipo_proces                                    AS tipo_processo,
    m.i_eventos                                      AS codigo,
    ev.nome                                          AS rubrica,
    -- D que não compõe o líquido (ex.: dedução de dependente do IRRF) é "informativa dedutora" (ID), como no extrato do Domínio.
    CASE WHEN m.prov_desc = 'D' AND ev.compoe_liquido = 0 THEN 'ID' ELSE LEFT(m.prov_desc, 1) END AS tipo,
    CASE ev.tipo_inf WHEN 'H' THEN 'Horas' WHEN 'D' THEN 'Dias' WHEN 'V' THEN 'Valor'
                     WHEN 'P' THEN 'Percentual' WHEN 'A' THEN 'Avos' END AS unidade,
    m.valor_cal                                      AS valor,
    m.valor_inf                                      AS referencia
FROM bethadba.fomovtoserv m
JOIN bethadba.foeventos ev
      ON ev.codi_emp = m.codi_emp AND ev.i_eventos = m.i_eventos
JOIN bethadba.foempregados e
      ON e.codi_emp = m.codi_emp AND e.i_empregados = m.i_empregados
JOIN bethadba.geempre g
      ON g.codi_emp = m.codi_emp
WHERE m.rateio = 0
  AND m.simulacao = 0
  AND m.tipo_proces = 11             -- folha mensal, como o Extrato Mensal do Domínio (41 = adiantamento pago; 60/92 repetem lançamentos da folha)
  AND m.data >= '{{MOV_INICIO}}'     -- <== início do período
  AND m.data <  '{{MOV_FIM}}'     -- <== fim (exclusivo)
ORDER BY m.codi_emp, m.i_empregados, m.data, m.tipo_proces, m.i_eventos;
