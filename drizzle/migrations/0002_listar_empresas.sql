create or replace function public.listar_empresas()
returns table(code integer, name text)
language sql stable security definer set search_path = public as $$
  select e.cod_emp, (array_agg(regexp_replace(coalesce(e.empresa,'Não informado'), '^\d+\s*-\s*', '') order by e.cod_epr))[1]
  from public.empregados e
  where public.has_role(auth.uid(), 'admin')
  group by e.cod_emp order by e.cod_emp
$$;
revoke all on function public.listar_empresas() from public, anon;
grant execute on function public.listar_empresas() to authenticated;