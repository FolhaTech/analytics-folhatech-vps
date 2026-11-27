-- Cadastro de empregados (equivale ao empregados.csv)
-- Banco: MySQL 8 (VPS, schema bethadba) | tradução da versão SQL Anywhere 17 (Domínio)
-- Tradução: || -> CONCAT com COALESCE (no SQL Anywhere NULL || texto = texto); TOP 1 -> LIMIT 1; CURRENT DATE -> CURDATE().
-- Uma linha por empregado. Para filtrar: ajuste o WHERE no final (ex.: e.codi_emp = 2).
-- Dependentes: até 7 colunas; cada dependente fica na posição do seu i_filhos (1 a 7).

WITH dep AS (
    SELECT codi_emp, i_empregados, nome, data_nascto, cpf, grau_parentesco,
           i_filhos AS rn            -- a posição (1..7) é o próprio número do dependente
    FROM bethadba.fofilhos
)
SELECT
    e.codi_emp                         AS cod_empresa,
    e.i_empregados                     AS cod_empregado,
    e.nome                             AS nome_colaborador,
    e.CODIGO_ESOCIAL                   AS cod_esocial,
    e.admissao                         AS admissao,
    e.fim_praz_det                     AS fim_determinado,
    e.pro_praz_det                     AS fim_prorrogacao,
    e.salario                          AS salario,
    CASE e.categoria WHEN 1 THEN 'Mensalista' WHEN 2 THEN 'Quinzenalista' WHEN 3 THEN 'Semanalista'
         WHEN 4 THEN 'Diarista' WHEN 5 THEN 'Horista' WHEN 6 THEN 'Tarefeiro' WHEN 7 THEN 'Comissão' END AS categoria,
    e.i_cargos                         AS cod_cargo,
    cg.nome                            AS descricao,
    cg.cbo_2002                        AS cbo,
    e.i_funcao                         AS cod_funcao,
    fu.nome                            AS descricao_funcao,
    e.i_ccustos                        AS cod_ccusto,
    cc.nome                            AS descricao_ccusto,
    e.i_servicos                       AS cod_servico,
    sv.nome                            AS descricao_servico,
    e.i_depto                          AS cod_depto,
    dp.nome                            AS descricao_dpto,
    e.i_sindicatos                     AS cod_sindicato,
    sn.nome                            AS sindicato,
    e.cpf, e.pis,
    e.identidade                       AS rg,
    e.uf_exp_ident                     AS uf_rg,
    CASE e.ORGAO_EXPEDICAO_RG WHEN 1 THEN 'SSP' WHEN 9 THEN 'DPF' WHEN 11 THEN 'SRF'
         WHEN 34 THEN 'DOC ESTR' WHEN 37 THEN 'DETRAN' END AS orgao_rg,
    e.dt_exp_ident                     AS data_expedicao,
    e.data_nascimento,
    mn.nome_municipio                  AS cidade_nascimento,
    e.uf_nascimento,
    pn.nome_pais                       AS pais_nascimento,
    TRIM(CONCAT(COALESCE(CASE e.TIPO_ENDERECO
        WHEN 2 THEN 'Alameda' WHEN 4 THEN 'Avenida' WHEN 8 THEN 'Condomínio' WHEN 9 THEN 'Conjunto'
        WHEN 13 THEN 'Estrada' WHEN 15 THEN 'Fazenda' WHEN 17 THEN 'Jardim' WHEN 18 THEN 'Ladeira'
        WHEN 21 THEN 'Largo' WHEN 22 THEN 'Loteamento' WHEN 24 THEN 'Núcleo' WHEN 28 THEN 'Praça'
        WHEN 29 THEN 'Quadra' WHEN 32 THEN 'Rodovia' WHEN 33 THEN 'Rua' WHEN 35 THEN 'Sítio'
        WHEN 36 THEN 'Travessa' WHEN 39 THEN 'Vale' WHEN 41 THEN 'Via' WHEN 43 THEN 'Viela'
        WHEN 44 THEN 'Vila' WHEN 49 THEN 'CAMPO' WHEN 51 THEN 'COLÔNIA' WHEN 52 THEN 'CONDOMÍNIO'
        WHEN 54 THEN 'DISTRITO' WHEN 61 THEN 'JARDIM' WHEN 62 THEN 'LADEIRA' WHEN 66 THEN 'LOTEAMENTO'
        WHEN 68 THEN 'NÚCLEO' WHEN 71 THEN 'PÁTIO' WHEN 74 THEN 'RECANTO' WHEN 77 THEN 'RUA'
        WHEN 99 THEN 'Outro' END, ''), ' ', COALESCE(LEFT(e.endereco, 40), ''))) AS endereco,
    e.numero_end                       AS numero,
    e.complemento,
    e.bairro,
    e.cep,
    me.nome_municipio                  AS cidade,
    e.estado                           AS uf_endereco,
    TRIM(CONCAT(COALESCE(e.DDD_FONE, ''), COALESCE(e.fone, '')))        AS telefone,
    TRIM(CONCAT(COALESCE(e.DDD_CELULAR, ''), COALESCE(e.CELULAR, '')))  AS celular,
    e.EMAIL                            AS email,
    e.NUMERO_RIC                       AS ric,
    e.ORGAO_EMISSOR_RIC                AS orgao_ric,
    e.LOCAL_RIC                        AS local_ric,
    e.DATA_EXPEDICAO_RIC               AS data_expedicao_ric,
    e.DATA_VALIDADE_RIC                AS validade_ric,
    e.NUMERO_PASSAPORTE                AS passaporte,
    e.UF_PASSAPORTE                    AS uf_passaporte,
    e.DATA_EMISSAO_PASSAPORTE          AS data_emissao_passaporte,
    e.DATA_VALIDADE_PASSAPORTE         AS validade_passaporte,
    e.NUMERO_RNE                       AS rne,
    e.ORGAO_EMISSOR_RNE                AS orgao_rne,
    e.DATA_EXPEDICAO_RNE               AS data_expedicao_rne,
    e.cart_motorista                   AS numero_cnh,
    e.categ_cart_mot                   AS categoria_cnh,
    e.DATA_EXPEDICAO_CNH               AS data_expedicao_cnh,
    e.venc_cart_mot                    AS vencimento_cnh,
    e.cart_reservista                  AS reservista,
    e.titulo_eleit                     AS titulo_eleitoral,
    e.zona_eleit                       AS zona_eleitoral,
    e.secao_eleit                      AS secao,
    e.cart_prof                        AS ctps,
    e.serie_cart_prof                  AS serie_ctps,
    e.uf_cart_prof                     AS uf_ctps,
    e.dt_exp_cprof                     AS data_expedicao_cpts,
    e.nome_mae, e.nome_pai,
    CASE e.sexo WHEN 'M' THEN 'Masculino' WHEN 'F' THEN 'Feminino' END AS sexo,
    CASE e.estado_civil WHEN 'S' THEN 'Solteiro' WHEN 'C' THEN 'Casado' WHEN 'D' THEN 'Divorciado'
         WHEN 'J' THEN 'Separado Judicialmente' WHEN 'O' THEN 'Concubinato' WHEN 'U' THEN 'União Estável'
         WHEN 'V' THEN 'Viúvo' END AS estado_civil,
    CASE e.cor WHEN 0 THEN 'Indigena' WHEN 2 THEN 'Branca' WHEN 4 THEN 'Preta' WHEN 6 THEN 'Amarela'
         WHEN 8 THEN 'Parda' WHEN 9 THEN 'Não Informada' END AS raca_cor,
    jr.nome                            AS jornada_trabalho,
    bc.nome                            AS nome_banco,
    CASE e.TIPO_CONTA WHEN 1 THEN 'Não informada' WHEN 2 THEN 'Conta corrente'
         WHEN 3 THEN 'Conta salário' WHEN 4 THEN 'Conta poupança' END AS tipo_conta,
    -- Obs.: no CSV exportado pelo Domínio esses dois campos aparecem trocados em ~35% das linhas;
    -- aqui "agencia" é a agência do banco e "conta" é a conta corrente do empregado.
    TRIM(CONCAT(COALESCE(bc.agencia, ''), ' - ', COALESCE(bc.dig_agencia, '')))        AS agencia,
    CASE WHEN COALESCE(e.conta_corr, '') <> ''
         THEN CONCAT(e.conta_corr, ' - ', COALESCE(e.DIGITO_CONTA_PAGAMENTO, '')) END  AS conta,
    e.NOME_SOCIAL                      AS nome_social,
    CASE e.grau_instrucao WHEN 2 THEN 'Ensino Fundamental até 5º Incompleto' WHEN 3 THEN 'Ensino Fundamental 5º Completo'
         WHEN 4 THEN 'Ensino Fundamental 6º ao 9º' WHEN 5 THEN 'Ensino Fundamental Completo'
         WHEN 6 THEN 'Ensino Médio Incompleto' WHEN 7 THEN 'Ensino Médio Completo'
         WHEN 8 THEN 'Superior Incompleto' WHEN 9 THEN 'Superior Completo' WHEN 10 THEN 'Mestrado'
         WHEN 11 THEN 'Doutorado' WHEN 13 THEN 'Pós-Graduação' END AS grau_instrucao,
    COALESCE((SELECT t.descricao
              FROM bethadba.foafastamentos a
              JOIN bethadba.foafastamentos_tipos t ON t.i_afastamentos = a.i_afastamentos
              WHERE a.codi_emp = e.codi_emp AND a.i_empregados = e.i_empregados
                AND (a.data_fim IS NULL OR a.data_fim < '1950-01-01' OR a.data_fim >= CURDATE())
              ORDER BY a.data_real DESC LIMIT 1), 'Trabalhando')              AS situacao,
    rs.demissao                        AS data_demissao,
    CASE rs.motivo WHEN 1 THEN 'Demitido COM justa causa' WHEN 2 THEN 'Demitido SEM justa causa'
         WHEN 4 THEN 'Pedido de demissão SEM justa causa'
         WHEN 6 THEN 'Transferência do empregado sem ônus para a mesma empresa' WHEN 8 THEN 'Morte'
         WHEN 10 THEN 'Rescisão contrato experiência antecipado pelo empregador'
         WHEN 11 THEN 'Rescisão contrato experiência antecipado pelo empregado'
         WHEN 12 THEN 'Término do contrato de experiência'
         WHEN 22 THEN 'Término do contrato de trabalho por tempo determinado'
         WHEN 23 THEN 'Antecipado pelo empregador(tempo determinado)'
         WHEN 24 THEN 'Antecipado pelo empregado (tempo determinado)'
         WHEN 27 THEN 'Transferência do empregado sem ônus para outra empresa' END AS motivo_demissao,
    CASE WHEN e.tipo_epr = 2 THEN 'Contribuinte'
         WHEN e.I_INSTITUICAO_ENSINO IS NOT NULL THEN 'Estágiario'
         ELSE 'Empregado' END          AS tipo_empregado,
    CASE e.POSSUI_DEFICIENCIA WHEN 1 THEN 'Sim' ELSE 'Não' END           AS possui_deficiencia,
    CASE e.POSSUI_DEFICIENCIA_MOTORA WHEN 1 THEN 'Sim' ELSE 'Não' END    AS deficiencia_fisica,
    CASE e.POSSUI_DEFICIENCIA_VISUAL WHEN 1 THEN 'Sim' ELSE 'Não' END    AS deficiencia_visual,
    CASE e.POSSUI_DEFICIENCIA_AUDITIVA WHEN 1 THEN 'Sim' ELSE 'Não' END  AS deficiencia_auditiva,
    CASE e.POSSUI_DEFICIENCIA_INTELECTUAL WHEN 1 THEN 'Sim' ELSE 'Não' END AS deficiencia_intelectual,
    CASE e.POSSUI_DEFICIENCIA_MENTAL WHEN 1 THEN 'Sim' ELSE 'Não' END    AS deficiencia_mental,
    CASE e.POSSUI_DEFICIENCIA_OUTRAS WHEN 1 THEN 'Sim' ELSE 'Não' END    AS outra_deficiencia,
    CASE e.POSSUI_DEFICIENCIA_REABILITADO WHEN 1 THEN 'Sim' ELSE 'Não' END AS reabilitado,
    e.OBSERVACAO_DEFICIENCIA           AS observacao_deficiencia,
    CASE e.COTA_DIFICIENTE WHEN 1 THEN 'Sim' ELSE 'Não' END              AS cota_deficiente,
    co.conselho                        AS nome_conselho,
    co.numero_registro                 AS numero_conselho,
    co.data_expedicao                  AS data_expedicao_conselho,
    co.data_validade                   AS validade_conselho,
    d1.nome AS nome_dependente_1, d1.data_nascto AS nascimento_dependente_1, d1.cpf AS cpf_dependente_1,
    CASE d1.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_1,
    d2.nome AS nome_dependente_2, d2.data_nascto AS nascimento_dependente_2, d2.cpf AS cpf_dependente_2,
    CASE d2.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_2,
    d3.nome AS nome_dependente_3, d3.data_nascto AS nascimento_dependente_3, d3.cpf AS cpf_dependente_3,
    CASE d3.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_3,
    d4.nome AS nome_dependente_4, d4.data_nascto AS nascimento_dependente_4, d4.cpf AS cpf_dependente_4,
    CASE d4.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_4,
    d5.nome AS nome_dependente_5, d5.data_nascto AS nascimento_dependente_5, d5.cpf AS cpf_dependente_5,
    CASE d5.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_5,
    d6.nome AS nome_dependente_6, d6.data_nascto AS nascimento_dependente_6, d6.cpf AS cpf_dependente_6,
    CASE d6.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_6,
    d7.nome AS nome_dependente_7, d7.data_nascto AS nascimento_dependente_7, d7.cpf AS cpf_dependente_7,
    CASE d7.grau_parentesco
        WHEN 1  THEN 'Cônjuge ou companheiro(a) com o (a) qual tenha filho ou viva há mais de 5 anos'
        WHEN 2  THEN 'Filho(a) ou enteado(a) até 21 anos'
        WHEN 3  THEN 'Filho(a) ou enteado(a) universitário(a) ou cursando escola técnica de 2º grau, até 24 anos'
        WHEN 5  THEN 'Irmão(ã), neto(a) ou bisneto(a) sem arrimo dos pais, do qual detenha guarda judicial, até 21 anos'
        WHEN 8  THEN 'Pais, avós e bisavós'
        WHEN 11 THEN 'Companheiro(a) com o(a) qual tenha filho ou vivá há mais de 5 anos'
     END AS parentesco_dependente_7
FROM bethadba.foempregados e
LEFT JOIN bethadba.focargos      cg ON cg.codi_emp = e.codi_emp AND cg.i_cargos    = e.i_cargos
LEFT JOIN bethadba.fofuncoes     fu ON fu.codi_emp = e.codi_emp AND fu.i_funcao    = e.i_funcao
LEFT JOIN bethadba.foccustos     cc ON cc.codi_emp = e.codi_emp AND cc.i_ccustos   = e.i_ccustos
LEFT JOIN bethadba.foservicos    sv ON sv.codi_emp = e.codi_emp AND sv.i_servicos  = e.i_servicos
LEFT JOIN bethadba.fodepto       dp ON dp.codi_emp = e.codi_emp AND dp.i_depto     = e.i_depto
LEFT JOIN bethadba.fosindicatos  sn ON sn.i_sindicatos = e.i_sindicatos
LEFT JOIN bethadba.fojornadas    jr ON jr.codi_emp = e.codi_emp AND jr.i_jornada   = e.i_jornada
LEFT JOIN bethadba.fobancos      bc ON bc.i_bancos = e.i_bancos
LEFT JOIN bethadba.gemunicipio   mn ON mn.codigo_municipio = e.MUNICIPIO_NASCIMENTO
LEFT JOIN bethadba.gemunicipio   me ON me.codigo_municipio = e.MUNICIPIO_ENDERECO
LEFT JOIN bethadba.gepais        pn ON pn.codigo_pais = e.PAIS_NASCIMENTO
-- Última rescisão do empregado
LEFT JOIN bethadba.forescisoes   rs ON rs.codi_emp = e.codi_emp AND rs.i_empregados = e.i_empregados
     AND rs.demissao = (SELECT MAX(r2.demissao) FROM bethadba.forescisoes r2
                        WHERE r2.codi_emp = e.codi_emp AND r2.i_empregados = e.i_empregados)
-- Conselho regional (primeiro registro)
LEFT JOIN bethadba.foempregados_conselhos_regionais co ON co.codi_emp = e.codi_emp AND co.i_empregados = e.i_empregados
     AND co.i_conselho_regional = (SELECT MIN(c2.i_conselho_regional) FROM bethadba.foempregados_conselhos_regionais c2
                                   WHERE c2.codi_emp = e.codi_emp AND c2.i_empregados = e.i_empregados)
LEFT JOIN dep d1 ON d1.codi_emp = e.codi_emp AND d1.i_empregados = e.i_empregados AND d1.rn = 1
LEFT JOIN dep d2 ON d2.codi_emp = e.codi_emp AND d2.i_empregados = e.i_empregados AND d2.rn = 2
LEFT JOIN dep d3 ON d3.codi_emp = e.codi_emp AND d3.i_empregados = e.i_empregados AND d3.rn = 3
LEFT JOIN dep d4 ON d4.codi_emp = e.codi_emp AND d4.i_empregados = e.i_empregados AND d4.rn = 4
LEFT JOIN dep d5 ON d5.codi_emp = e.codi_emp AND d5.i_empregados = e.i_empregados AND d5.rn = 5
LEFT JOIN dep d6 ON d6.codi_emp = e.codi_emp AND d6.i_empregados = e.i_empregados AND d6.rn = 6
LEFT JOIN dep d7 ON d7.codi_emp = e.codi_emp AND d7.i_empregados = e.i_empregados AND d7.rn = 7

ORDER BY e.codi_emp, e.i_empregados;