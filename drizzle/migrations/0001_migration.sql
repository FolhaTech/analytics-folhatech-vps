CREATE OR REPLACE FUNCTION public.revincular_movimentos()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH e AS (
    SELECT DISTINCT ON (cod_epr, upper(trim(nome)))
      id, cod_epr, nome, departamento, empresa
    FROM empregados
    ORDER BY cod_epr, upper(trim(nome)), (data_demissao IS NULL) DESC
  ), upd AS (
    UPDATE movimentos m
    SET empregado_id = e.id, departamento = e.departamento, empresa = e.empresa
    FROM e
    WHERE m.cod_epr = e.cod_epr
      AND upper(trim(m.nome_empregado)) = upper(trim(e.nome))
    RETURNING m.id
  )
  SELECT count(*)::integer FROM upd;
$$;

REVOKE ALL ON FUNCTION public.revincular_movimentos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revincular_movimentos() TO service_role;