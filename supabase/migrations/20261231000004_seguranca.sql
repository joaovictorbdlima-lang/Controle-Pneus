-- Quem pode o quê. V1: só administrador ativo lê e grava.
-- Quando borracheiros e motoristas entrarem, acrescente políticas aqui (nova migração).

do $$
declare t text;
begin
  foreach t in array array['motoristas', 'implementos', 'posicoes', 'engates', 'pneus',
                           'configuracoes', 'movimentacoes', 'movimentacao_itens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy admin_tudo on public.%I for all to authenticated
         using ((select interno.eh_admin())) with check ((select interno.eh_admin()))', t);
  end loop;
end $$;

alter table public.perfis enable row level security;
create policy ver_perfil on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select interno.eh_admin()));
create policy admin_altera_perfil on public.perfis for update to authenticated
  using ((select interno.eh_admin())) with check ((select interno.eh_admin()));

revoke all on all tables in schema public from anon, public;
revoke execute on all functions in schema public from anon, public;
revoke execute on all functions in schema interno from anon, public;

grant usage on schema public, interno to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function interno.eh_admin(), interno.sincronizar_posicoes(bigint), interno.posicoes_alvo(bigint), interno.limpar(text),
  interno.conferir_data(date), interno.aplicar_destino(bigint) to authenticated;
