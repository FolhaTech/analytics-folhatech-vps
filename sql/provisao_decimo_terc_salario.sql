-- Provisão de 13º salário por funcionário (equivale ao provisao_decimo_terc_salario.csv)
-- Banco: MySQL 8 (VPS, schema bethadba) | tradução da versão SQL Anywhere 17 (Domínio)
-- Ajuste a competência (1º dia do mês) no WHERE do final e, se quiser, filtre a empresa.
--
-- foprovisoes.tipo = 2 é a provisão de 13º (tipo 1 é a de férias).
-- Regra dos valores (foprovisoes_valores, tipo = 2):
--   saldo      = saldo atual (tipo_valor 18);
--                se não houver (13º pago na rescisão do mês) = saldo anterior (1) + provisão do mês (2)
--   decimo_terc_salario = saldo.valor | medias = saldo.valor_medias_vantagens
--   valor_devido = decimo_terc_salario + medias
--   mes          = provisão do mês (2): valor + médias
--   inss = empresa + RAT + terceiros | fgts = valor_fgts   (do saldo)
--
-- Tradução: CROSS APPLY -> CROSS JOIN LATERAL (MySQL >= 8.0.14);
--           RIGHT('0' || TRIM(STR(avos, 2, 0)), 2) -> RIGHT(CONCAT('0', avos), 2) (avos NULL vira '0'; fora de -9..99 vira '**', como o STR do SQL Anywhere)

SELECT
    p.codi_emp                                       AS cod_emp,
    p.i_empregados                                   AS cod,
    e.nome                                           AS nome,
    g.nome_emp                                       AS empresa,
    e.admissao                                       AS admissao,
    CONCAT(RIGHT(CONCAT('0', CASE WHEN p.avos IS NULL THEN ''
                                  WHEN p.avos BETWEEN -9 AND 99 THEN CAST(p.avos AS CHAR)
                                  ELSE '**' END), 2), '/12')            AS avos,
    s.valor                                          AS decimo_terc_salario,
    s.medias                                         AS medias,
    COALESCE(p.adiant_13, 0)                         AS adto_decimo_terceiro,
    s.valor + s.medias                               AS valor_devido,
    COALESCE(m.valor, 0) + COALESCE(m.valor_medias_vantagens, 0)           AS mes,
    s.inss                                           AS inss,
    s.fgts                                           AS fgts
FROM bethadba.foprovisoes p
JOIN bethadba.foempregados e
      ON e.codi_emp = p.codi_emp AND e.i_empregados = p.i_empregados
JOIN bethadba.geempre g
      ON g.codi_emp = p.codi_emp
-- Saldo atual (18)
LEFT JOIN bethadba.foprovisoes_valores v18
      ON v18.codi_emp = p.codi_emp AND v18.i_empregados = p.i_empregados
     AND v18.competencia = p.competencia AND v18.tipo = p.tipo AND v18.tipo_valor = 18
-- Saldo do mês anterior (1)
LEFT JOIN bethadba.foprovisoes_valores v1
      ON v1.codi_emp = p.codi_emp AND v1.i_empregados = p.i_empregados
     AND v1.competencia = p.competencia AND v1.tipo = p.tipo AND v1.tipo_valor = 1
-- Provisão do mês (2)
LEFT JOIN bethadba.foprovisoes_valores m
      ON m.codi_emp = p.codi_emp AND m.i_empregados = p.i_empregados
     AND m.competencia = p.competencia AND m.tipo = p.tipo AND m.tipo_valor = 2
-- Saldo efetivo: 18 se existir; senão 1 + 2
CROSS JOIN LATERAL (
    SELECT
        CASE WHEN v18.tipo_valor IS NOT NULL THEN COALESCE(v18.valor, 0)
             ELSE COALESCE(v1.valor, 0) + COALESCE(m.valor, 0) END                       AS valor,
        CASE WHEN v18.tipo_valor IS NOT NULL THEN COALESCE(v18.valor_medias_vantagens, 0)
             ELSE COALESCE(v1.valor_medias_vantagens, 0) + COALESCE(m.valor_medias_vantagens, 0) END AS medias,
        CASE WHEN v18.tipo_valor IS NOT NULL
             THEN COALESCE(v18.valor_inss_empresa, 0) + COALESCE(v18.valor_inss_rat, 0) + COALESCE(v18.valor_inss_terceiros, 0)
             ELSE COALESCE(v1.valor_inss_empresa, 0) + COALESCE(v1.valor_inss_rat, 0) + COALESCE(v1.valor_inss_terceiros, 0)
                + COALESCE(m.valor_inss_empresa, 0) + COALESCE(m.valor_inss_rat, 0) + COALESCE(m.valor_inss_terceiros, 0) END AS inss,
        CASE WHEN v18.tipo_valor IS NOT NULL THEN COALESCE(v18.valor_fgts, 0)
             ELSE COALESCE(v1.valor_fgts, 0) + COALESCE(m.valor_fgts, 0) END             AS fgts
) s
WHERE p.competencia = '{{COMPETENCIA}}'   -- <== competência
  AND p.tipo = 2
  AND v18.tipo_valor IS NOT NULL     -- só quem tem saldo atual: quem recebeu o 13º na rescisão do mês sai, como no relatório do Domínio
  AND s.valor + s.medias > 0         -- só quem tem saldo
ORDER BY g.nome_emp, p.i_empregados;
