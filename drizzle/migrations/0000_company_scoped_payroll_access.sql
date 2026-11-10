CREATE TABLE public.user_company_access (
 user_id uuid PRIMARY KEY,
 all_companies boolean NOT NULL DEFAULT false,
 company_codes integer[] NOT NULL DEFAULT '{}',
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_company_access TO authenticated;
GRANT ALL ON public.user_company_access TO service_role;
ALTER TABLE public.user_company_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_access_read ON public.user_company_access FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY company_access_admin ON public.user_company_access FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE OR REPLACE FUNCTION public.can_view_company(_code integer) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT auth.uid() IS NOT NULL AND (
 public.has_role(auth.uid(), 'admin') OR
 NOT EXISTS (SELECT 1 FROM public.user_company_access WHERE user_id = auth.uid()) OR
 EXISTS (SELECT 1 FROM public.user_company_access WHERE user_id = auth.uid() AND (all_companies OR _code = ANY(company_codes)))
 );
$$;
CREATE OR REPLACE FUNCTION public.can_view_payroll_person(_code integer, _name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (SELECT count(DISTINCT e.cod_emp) FROM public.empregados e WHERE e.cod_epr = _code AND upper(trim(e.nome)) = upper(trim(_name))) = 1
 AND EXISTS (SELECT 1 FROM public.empregados e WHERE e.cod_epr = _code AND upper(trim(e.nome)) = upper(trim(_name)) AND public.can_view_company(e.cod_emp) AND public.can_view_dept(e.departamento));
$$;
CREATE OR REPLACE FUNCTION public.can_view_payroll_movement(_employee uuid, _code integer, _name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT CASE WHEN _employee IS NOT NULL THEN EXISTS (
 SELECT 1 FROM public.empregados e WHERE e.id = _employee AND public.can_view_company(e.cod_emp) AND public.can_view_dept(e.departamento)
 ) ELSE public.can_view_payroll_person(_code, _name) END;
$$;
REVOKE ALL ON FUNCTION public.can_view_company(integer), public.can_view_payroll_person(integer,text), public.can_view_payroll_movement(uuid,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_company(integer), public.can_view_payroll_person(integer,text), public.can_view_payroll_movement(uuid,integer,text) TO authenticated, service_role;
CREATE POLICY empregados_company_scope ON public.empregados AS RESTRICTIVE FOR ALL TO authenticated USING (public.can_view_company(cod_emp)) WITH CHECK (public.can_view_company(cod_emp));
CREATE POLICY movimentos_company_scope ON public.movimentos AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_movement(empregado_id,cod_epr,nome_empregado)) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_movement(empregado_id,cod_epr,nome_empregado));
CREATE POLICY prov13_company_scope ON public.provisoes_13 AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome)) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome));
CREATE POLICY provfer_company_scope ON public.provisoes_ferias AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome)) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome));
CREATE POLICY progfer_company_scope ON public.programacao_ferias AS RESTRICTIVE FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome)) WITH CHECK (public.has_role(auth.uid(),'admin') OR public.can_view_payroll_person(cod_epr,nome));
CREATE POLICY importacoes_admin_scope ON public.importacoes AS RESTRICTIVE FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.set_user_company_access(_user_id uuid, _all_companies boolean, _company_codes integer[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Apenas administradores podem alterar empresas permitidas'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
 IF NOT _all_companies AND (coalesce(cardinality(_company_codes),0) = 0 OR array_position(_company_codes,NULL) IS NOT NULL) THEN RAISE EXCEPTION 'Selecione pelo menos uma empresa'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(_company_codes) c WHERE NOT EXISTS (SELECT 1 FROM public.empregados e WHERE e.cod_emp = c)) THEN RAISE EXCEPTION 'Empresa não encontrada'; END IF;
 INSERT INTO public.user_company_access(user_id,all_companies,company_codes) VALUES (_user_id,_all_companies,CASE WHEN _all_companies THEN '{}'::integer[] ELSE _company_codes END) ON CONFLICT(user_id) DO UPDATE SET all_companies=excluded.all_companies,company_codes=excluded.company_codes,updated_at=now();
END;
$$;
REVOKE ALL ON FUNCTION public.set_user_company_access(uuid,boolean,integer[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_user_company_access(uuid,boolean,integer[]) TO authenticated;
CREATE INDEX empregados_payroll_identity_idx ON public.empregados(cod_epr,upper(trim(nome)));