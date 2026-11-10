<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Tudo vem do PostgreSQL na Azure via src/lib/azure-sync.server.ts (tabelas empregados — mapeamento posicional porque os cabeçalhos estão deslocados —, movimentos, provisao_decimo_terc_salario, provisao_de_ferias, programacao_de_ferias). A sincronização sobrescreve provisões, programação e movimentos; empregados é upsert para preservar vínculos. O envio por planilha na aba Importar continua disponível como alternativa.
- Company access is stored separately in user_company_access and enforced with restrictive RLS on every payroll table; use empregados.cod_emp as the canonical company code, because the display label prefix is not unique. Admins retain unrestricted access; legacy accounts without a scope retain their existing access. Ambiguous code/name links fail closed for non-admins.
- Create users with company scope before granting roles; company scope updates use the admin-validated set_user_company_access RPC, and clear query caches on identity transitions to prevent cross-account data reuse.
