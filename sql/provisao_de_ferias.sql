-- Provisão de férias por funcionário (equivale ao movimentos.csv)
-- Banco: MySQL 8 (VPS, schema bethadba) | tradução da versão SQL Anywhere 17 (Domínio)
-- Ajuste a competência (1º dia do mês) no WHERE do final e, se quiser, filtre a empresa.
--
-- Regra dos valores (foprovisoes_valores, tipo = 1):
--   devido = saldo atual (18)
--          + férias gozadas em meses posteriores (9)
--          + abono em meses posteriores (11)
--          + estorno de abono em meses posteriores (17)
--   mes    = provisão do mês (2)
--
-- Tradução: DATEDIFF(day, a, b) -> DATEDIFF(b, a); o CASE WHEN x > 0 THEN x ELSE 0 END com o subselect
--           repetido virou COALESCE(GREATEST(x, 0), 0) (equivalente, inclusive com qtde_dias NULL).

SELECT
    p.codi_emp                                       AS cod_emp,
    p.i_empregados                                   AS cod,
    e.nome                                           AS nome,
    g.nome_emp                                       AS empresa,
    p.vencto_ferias                                  AS vcto_ferias,
    COALESCE(per.dias_completos, 0)                  AS dias_ferias,
    COALESCE(per.dias_proporcional, 0)               AS proporcional,
    p.faltas                                         AS faltas,
    COALESCE(v.ferias, 0)                            AS ferias,
    COALESCE(v.medias, 0)                            AS medias,
    COALESCE(v.adic, 0)                              AS decimo_terc_ferias,
    COALESCE(v.ferias, 0) + COALESCE(v.medias, 0) + COALESCE(v.adic, 0)  AS devido,
    COALESCE(m.ferias, 0) + COALESCE(m.medias, 0) + COALESCE(m.adic, 0)  AS mes,
    COALESCE(v.inss, 0)                              AS inss,
    COALESCE(v.fgts, 0)                              AS fgts
FROM bethadba.foprovisoes p
JOIN bethadba.foempregados e
      ON e.codi_emp = p.codi_emp AND e.i_empregados = p.i_empregados
JOIN bethadba.geempre g
      ON g.codi_emp = p.codi_emp
-- Devido: soma dos tipos de valor 18, 9, 11 e 17
LEFT JOIN (
    SELECT codi_emp, i_empregados, competencia, tipo,
           SUM(valor)                                   AS ferias,
           SUM(valor_medias_vantagens)                  AS medias,
           SUM(valor_adicional_ferias)                  AS adic,
           SUM(valor_inss_empresa + valor_inss_rat + valor_inss_terceiros) AS inss,
           SUM(valor_fgts)                              AS fgts
    FROM bethadba.foprovisoes_valores
    WHERE tipo_valor IN (18, 9, 11, 17)
    GROUP BY codi_emp, i_empregados, competencia, tipo
) v ON v.codi_emp = p.codi_emp AND v.i_empregados = p.i_empregados
   AND v.competencia = p.competencia AND v.tipo = p.tipo
-- Provisão do mês (tipo_valor 2)
LEFT JOIN (
    SELECT codi_emp, i_empregados, competencia, tipo,
           valor AS ferias, valor_medias_vantagens AS medias, valor_adicional_ferias AS adic
    FROM bethadba.foprovisoes_valores
    WHERE tipo_valor = 2
) m ON m.codi_emp = p.codi_emp AND m.i_empregados = p.i_empregados
   AND m.competencia = p.competencia AND m.tipo = p.tipo
-- Dias por período: só períodos com saldo; desconta dias gozados/abono ANTES da competência
-- e arredonda para cima em avos de 2,5 dias. >=30 dias = completo, senão proporcional.
LEFT JOIN (
    SELECT x.codi_emp, x.i_empregados, x.competencia, x.tipo,
           SUM(CASE WHEN x.qtde_dias >= 30 THEN x.qtde_dias ELSE 0 END) AS dias_completos,
           SUM(CASE WHEN x.qtde_dias <  30 THEN x.dias_liq ELSE 0 END) AS dias_proporcional
    FROM (
        SELECT pe.codi_emp, pe.i_empregados, pe.competencia, pe.tipo, pe.qtde_dias,
               CEILING(COALESCE(GREATEST(pe.qtde_dias - COALESCE((
                   SELECT SUM((DATEDIFF(gz.gozo_fim, gz.gozo_inicio) + 1)
                              + CASE WHEN gz.abono_paga = 'S'
                                     THEN DATEDIFF(gz.abono_fim, gz.abono_inicio) + 1
                                     ELSE 0 END)
                   FROM bethadba.foferias_gozo gz
                   WHERE gz.codi_emp = pe.codi_emp AND gz.i_empregados = pe.i_empregados
                     AND gz.i_ferias_aquisitivos = pe.i_ferias_aquisitivos
                     AND gz.gozo_inicio < pe.competencia), 0), 0), 0) / 2.5) * 2.5 AS dias_liq
        FROM bethadba.foprovisoes_periodos pe
        JOIN (
            SELECT codi_emp, i_empregados, competencia, tipo, i_ferias_aquisitivos,
                   SUM(valor + valor_adicional_ferias + valor_medias_vantagens) AS saldo
            FROM bethadba.foprovisoes_periodos_valores
            WHERE tipo_valor IN (18, 9, 11, 17)
            GROUP BY codi_emp, i_empregados, competencia, tipo, i_ferias_aquisitivos
        ) pv ON pv.codi_emp = pe.codi_emp AND pv.i_empregados = pe.i_empregados
            AND pv.competencia = pe.competencia AND pv.tipo = pe.tipo
            AND pv.i_ferias_aquisitivos = pe.i_ferias_aquisitivos AND pv.saldo > 0
    ) x
    GROUP BY x.codi_emp, x.i_empregados, x.competencia, x.tipo
) per ON per.codi_emp = p.codi_emp AND per.i_empregados = p.i_empregados
     AND per.competencia = p.competencia AND per.tipo = p.tipo
WHERE p.competencia = '{{COMPETENCIA}}'   -- <== competência
  AND p.tipo = 1
ORDER BY g.nome_emp, p.i_empregados;
