-- Guarda o km do cavalo também no fim do engate, para no futuro calcular o km da carreta.

alter table public.engates
  add column km_cavalo_fim int check (km_cavalo_fim between 0 and 9999999),
  add constraint km_fim_depois_do_inicio check (km_cavalo_fim >= km_cavalo);

create or replace function public.engatar(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_cavalo  bigint := (p ->> 'cavalo_id')::bigint;
  v_carreta bigint := (p ->> 'carreta_id')::bigint;
  v_data    date   := (p ->> 'data')::date;
  v_km      int    := (p ->> 'km_cavalo')::int;
  v_manter  boolean := coalesce((p ->> 'manter_atuais')::boolean, false);
  v_km_ant  int    := (p ->> 'km_cavalo_anterior')::int;  -- do cavalo que está soltando a carreta
  v_id      bigint;
begin
  perform 1 from implementos where id in (v_cavalo, v_carreta) order by id for update;
  if not exists (select 1 from implementos where id = v_cavalo and tipo = 'cavalo' and ativo)
     or not exists (select 1 from implementos where id = v_carreta and tipo = 'carreta' and ativo) then
    raise exception 'Escolha um cavalo e uma carreta ativos.';
  end if;
  if v_data is null or v_data > current_date + 1 then
    raise exception 'Informe uma data de engate válida.';
  end if;
  if exists (select 1 from engates where carreta_id = v_carreta and cavalo_id = v_cavalo and desengatado_em is null) then
    raise exception 'Esta carreta já está engatada neste cavalo.';
  end if;
  if exists (
    select 1 from engates
    where (carreta_id = v_carreta or (cavalo_id = v_cavalo and not v_manter))
      and coalesce(desengatado_em, engatado_em) > v_data
  ) then
    raise exception 'Já existe engate registrado em data posterior a esta.';
  end if;

  if exists (
    select 1 from engates where desengatado_em is null
      and (carreta_id = v_carreta or (cavalo_id = v_cavalo and not v_manter))
      and case when cavalo_id = v_cavalo then v_km else v_km_ant end < km_cavalo
  ) then
    raise exception 'O km informado é menor que o km do engate que está sendo encerrado.';
  end if;

  update implementos set km_atual = greatest(km_atual, v_km_ant)
  where id = (select cavalo_id from engates
              where carreta_id = v_carreta and cavalo_id <> v_cavalo and desengatado_em is null);

  update engates set desengatado_em = v_data,
    km_cavalo_fim = case when cavalo_id = v_cavalo then v_km else v_km_ant end
  where desengatado_em is null
    and (carreta_id = v_carreta or (cavalo_id = v_cavalo and not v_manter));

  insert into engates (cavalo_id, carreta_id, engatado_em, km_cavalo)
  values (v_cavalo, v_carreta, v_data, v_km) returning id into v_id;

  update implementos set km_atual = greatest(km_atual, v_km) where id = v_cavalo;
  return v_id;
end $$;

create or replace function public.desengatar(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  e engates;
  v_data date := (p ->> 'data')::date;
  v_km   int  := (p ->> 'km_cavalo')::int;
begin
  select * into e from engates
  where id = (p ->> 'engate_id')::bigint and desengatado_em is null for update;
  if not found then raise exception 'Este engate já foi encerrado.'; end if;
  if v_data is null or v_data > current_date + 1 then
    raise exception 'Informe uma data de desengate válida, que não esteja no futuro.';
  end if;
  if v_data < e.engatado_em then
    raise exception 'A data de desengate é anterior à do engate.';
  end if;
  if v_km < e.km_cavalo then
    raise exception 'O km do desengate é menor que o km do engate.';
  end if;
  update engates set desengatado_em = v_data, km_cavalo_fim = v_km where id = e.id;
  update implementos set km_atual = greatest(km_atual, v_km) where id = e.cavalo_id;
end $$;

-- Coluna nova no fim: é o que "create or replace view" permite.
create or replace view public.v_engates with (security_invoker = true) as
select e.id, e.cavalo_id, e.carreta_id, e.engatado_em, e.desengatado_em, e.km_cavalo, e.criado_em,
       c.placa as cavalo_placa, c.modelo as cavalo_modelo,
       r.placa as carreta_placa, r.modelo as carreta_modelo,
       e.km_cavalo_fim
from public.engates e
join public.implementos c on c.id = e.cavalo_id
join public.implementos r on r.id = e.carreta_id;
