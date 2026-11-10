CREATE INDEX IF NOT EXISTS movimentos_empregado_id_idx ON public.movimentos (empregado_id);
CREATE INDEX IF NOT EXISTS movimentos_competencia_idx ON public.movimentos (competencia);
CREATE INDEX IF NOT EXISTS movimentos_identity_idx ON public.movimentos (cod_epr, upper(trim(nome_empregado)));
CREATE INDEX IF NOT EXISTS empregados_nome_idx ON public.empregados (nome);
CREATE INDEX IF NOT EXISTS user_roles_user_role_idx ON public.user_roles (user_id, role);