-- Etapa 3: movimentações e histórico.

create table public.movimentacoes (
  id             bigint generated always as identity primary key,
  -- cadastro: o pneu já estava no lugar quando o mapa foi preenchido.
  -- situacao: mudança fora do veículo (estoque, recapagem, descarte).
  tipo           text not null check (tipo in
                   ('cadastro', 'entrada', 'saida', 'rodizio', 'troca', 'medicao', 'situacao')),
  data           date not null,
  implemento_id  bigint references public.implementos (id),
  km             int check (km between 0 and 9999999),
  km_antes       int,
  vistoriador    text not null check (trim(vistoriador) <> ''),
  observacao     text,
  registrado_por uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em      timestamptz not null default now(),
  check ((tipo = 'situacao') = (implemento_id is null)),
  check ((implemento_id is null) = (km is null))
);
create index on public.movimentacoes (implemento_id, data desc, id desc);
create index on public.movimentacoes (data desc, id desc);

create table public.movimentacao_itens (
  id                 bigint generated always as identity primary key,
  movimentacao_id    bigint not null references public.movimentacoes (id) on delete cascade,
  pneu_id            bigint not null references public.pneus (id),
  origem_situacao    text,              -- nulo no cadastro
  origem_posicao_id  bigint references public.posicoes (id),
  destino_situacao   text not null,
  destino_posicao_id bigint references public.posicoes (id),
  sulco              numeric(4, 1) check (sulco between 0 and 40),  -- nulo = não medido
  sulco_antes        numeric(4, 1),
  vida               int not null,
  vida_antes         int,
  banda_antes        text,
  unique (movimentacao_id, pneu_id)
);
create index on public.movimentacao_itens (pneu_id, movimentacao_id);
create index on public.movimentacao_itens (origem_posicao_id);
create index on public.movimentacao_itens (destino_posicao_id);

-- ----------------------------------------------------------------- pneus
create function interno.limpar(t text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(trim(t), '\s+', ' ', 'g'), '')
$$;

create function interno.conferir_data(d date) returns void
language plpgsql set search_path = '' as $$
begin
  -- +1 dia de folga: o servidor está em UTC.
  if d is null or d > current_date + 1 then
    raise exception 'Informe uma data válida, que não esteja no futuro.';
  end if;
end $$;

-- Com posicao_id: pneu que já está no veículo (mapa). Sem: pneu novo no estoque.
create function public.cadastrar_pneu(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_pos posicoes;
  v_id  bigint;
  v_mov bigint;
begin
  if p ->> 'posicao_id' is not null then
    perform interno.conferir_data((p ->> 'data')::date);
    select * into v_pos from posicoes where id = (p ->> 'posicao_id')::bigint for update;
    if not found then raise exception 'Posição não encontrada.'; end if;
    if exists (select 1 from pneus where posicao_id = v_pos.id) then
      raise exception 'Já existe um pneu nesta posição.';
    end if;
    if exists (select 1 from movimentacao_itens where v_pos.id in (origem_posicao_id, destino_posicao_id)) then
      raise exception 'Esta posição já teve pneu. Registre uma entrada em Movimentações.';
    end if;
  end if;

  insert into pneus (marca, modelo, vida, sulco_atual, dot, fogo, banda, serie, situacao, posicao_id)
  values (
    interno.limpar(p ->> 'marca'), interno.limpar(p ->> 'modelo'), (p ->> 'vida')::int,
    (p ->> 'sulco')::numeric, interno.limpar(upper(p ->> 'dot')), interno.limpar(upper(p ->> 'fogo')),
    case when (p ->> 'vida')::int > 1 then interno.limpar(p ->> 'banda') end,
    interno.limpar(upper(p ->> 'serie')),
    case when v_pos.id is null then 'estoque' else 'montado' end, v_pos.id
  ) returning id into v_id;

  if v_pos.id is not null then
    insert into movimentacoes (tipo, data, implemento_id, km, vistoriador)
    select 'cadastro', (p ->> 'data')::date, i.id, i.km_atual, p ->> 'vistoriador'
    from implementos i where i.id = v_pos.implemento_id
    returning id into v_mov;
    insert into movimentacao_itens (movimentacao_id, pneu_id, destino_situacao, destino_posicao_id, sulco, vida)
    values (v_mov, v_id, 'montado', v_pos.id, (p ->> 'sulco')::numeric, (p ->> 'vida')::int);
  end if;
  return v_id;
end $$;

-- Corrige os dados. O sulco só pode ser corrigido enquanto não houver movimentação
-- depois do cadastro; a partir daí ele vem das medições.
create function public.editar_pneu(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
declare
  v_id bigint := (p ->> 'id')::bigint;
  v_so_cadastro boolean;
begin
  perform 1 from pneus where id = v_id for update;
  if not found then raise exception 'Pneu não encontrado.'; end if;
  select not exists (
    select 1 from movimentacao_itens i join movimentacoes m on m.id = i.movimentacao_id
    where i.pneu_id = v_id and m.tipo <> 'cadastro'
  ) into v_so_cadastro;

  update pneus set
    marca = interno.limpar(p ->> 'marca'), modelo = interno.limpar(p ->> 'modelo'),
    vida = (p ->> 'vida')::int, dot = interno.limpar(upper(p ->> 'dot')),
    fogo = interno.limpar(upper(p ->> 'fogo')),
    banda = case when (p ->> 'vida')::int > 1 then interno.limpar(p ->> 'banda') end,
    serie = interno.limpar(upper(p ->> 'serie')),
    sulco_atual = case when v_so_cadastro then coalesce((p ->> 'sulco')::numeric, sulco_atual) else sulco_atual end
  where id = v_id;

  if v_so_cadastro then
    update movimentacao_itens i set sulco = t.sulco_atual, vida = t.vida
    from pneus t where t.id = v_id and i.pneu_id = v_id;
  end if;
end $$;

create function public.excluir_pneu(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v_id bigint := (p ->> 'id')::bigint;
begin
  if exists (
    select 1 from movimentacao_itens i join movimentacoes m on m.id = i.movimentacao_id
    where i.pneu_id = v_id and m.tipo <> 'cadastro'
  ) then
    raise exception 'Este pneu já tem movimentações. Registre a saída como descarte em vez de excluir.';
  end if;
  delete from movimentacoes where id in (select movimentacao_id from movimentacao_itens where pneu_id = v_id);
  delete from pneus where id = v_id;
end $$;

-- --------------------------------------------------------- movimentações
-- p: { tipo, implemento_id, data, km, vistoriador, observacao,
--      itens: [{ pneu_id, destino_posicao_id | destino_situacao, sulco }] }
create function public.registrar_movimentacao(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_tipo text   := p ->> 'tipo';
  v_impl bigint := (p ->> 'implemento_id')::bigint;
  v_data date   := (p ->> 'data')::date;
  v_km   int    := (p ->> 'km')::int;
  v_km_antes int;
  v_mov  bigint;
  v_n    int := jsonb_array_length(coalesce(p -> 'itens', '[]'));
  v_ent  int := 0;
  v_sai  int := 0;
  v_ultima date;
  r record;
begin
  if v_tipo is null or v_tipo not in ('entrada', 'saida', 'rodizio', 'troca', 'medicao') then
    raise exception 'Tipo de movimentação inválido.';
  end if;
  if v_n = 0 then raise exception 'Nenhum pneu informado.'; end if;
  perform interno.conferir_data(v_data);
  if v_km is null then raise exception 'Informe a quilometragem.'; end if;

  select km_atual into v_km_antes from implementos where id = v_impl and ativo for update;
  if not found then raise exception 'Implemento não encontrado ou desativado.'; end if;
  if exists (
    select 1 from movimentacoes where implemento_id = v_impl and tipo <> 'cadastro'
      and ((data < v_data and km > v_km) or (data > v_data and km < v_km))
  ) then
    raise exception 'A quilometragem não combina com as movimentações já registradas em outras datas. Confira o km e a data.';
  end if;

  insert into movimentacoes (tipo, data, implemento_id, km, km_antes, vistoriador, observacao)
  values (v_tipo, v_data, v_impl, v_km, v_km_antes, trim(p ->> 'vistoriador'), interno.limpar(p ->> 'observacao'))
  returning id into v_mov;

  for r in
    select t.id, t.situacao, t.posicao_id, t.sulco_atual, t.vida, t.banda,
           po.implemento_id as origem_impl,
           (i ->> 'destino_posicao_id')::bigint as dest_pos,
           i ->> 'destino_situacao' as dest_sit,
           (i ->> 'sulco')::numeric as sulco,
           pd.implemento_id as dest_impl
    from jsonb_array_elements(p -> 'itens') i
    left join pneus t on t.id = (i ->> 'pneu_id')::bigint
    left join posicoes po on po.id = t.posicao_id
    left join posicoes pd on pd.id = (i ->> 'destino_posicao_id')::bigint
    order by t.id
  loop
    if r.id is null then raise exception 'Pneu não encontrado.'; end if;
    perform 1 from pneus
      where id = r.id and situacao = r.situacao and posicao_id is not distinct from r.posicao_id for update;
    if not found then raise exception 'O pneu acabou de ser movimentado. Recarregue e tente de novo.'; end if;

    if v_tipo = 'medicao' then
      if r.sulco is null then raise exception 'Informe o sulco medido.'; end if;
      r.dest_pos := r.posicao_id; r.dest_impl := r.origem_impl; r.dest_sit := null;
    end if;

    if r.posicao_id is null then
      if r.situacao <> 'estoque' then
        raise exception 'O pneu precisa estar no estoque para entrar no veículo.';
      end if;
      v_ent := v_ent + 1;
    elsif r.origem_impl is distinct from v_impl then
      raise exception 'O pneu está em outro veículo. Registre a saída lá primeiro.';
    end if;

    if r.dest_pos is null then
      if r.posicao_id is null or coalesce(r.dest_sit, '') not in ('estoque', 'recapagem', 'descartado') then
        raise exception 'Informe para onde vai o pneu.';
      end if;
      v_sai := v_sai + 1;
    elsif r.dest_impl is distinct from v_impl then
      raise exception 'A posição de destino não é deste veículo.';
    end if;

    if v_tipo = 'rodizio' and r.dest_pos = r.posicao_id then
      raise exception 'No rodízio o pneu precisa mudar de posição.';
    end if;

    select max(m.data) into v_ultima
    from movimentacao_itens i join movimentacoes m on m.id = i.movimentacao_id
    where i.pneu_id = r.id;
    if v_ultima > v_data then
      raise exception 'Um dos pneus já tem movimentação em %, depois desta data.', to_char(v_ultima, 'DD/MM/YYYY');
    end if;

    insert into movimentacao_itens (movimentacao_id, pneu_id, origem_situacao, origem_posicao_id,
      destino_situacao, destino_posicao_id, sulco, sulco_antes, vida, vida_antes, banda_antes)
    values (v_mov, r.id, r.situacao, r.posicao_id,
      case when r.dest_pos is null then r.dest_sit else 'montado' end, r.dest_pos,
      r.sulco, r.sulco_atual, r.vida, r.vida, r.banda);
  end loop;

  if (v_tipo = 'entrada' and (v_ent <> v_n))
     or (v_tipo = 'saida' and (v_sai <> v_n))
     or (v_tipo in ('rodizio', 'medicao') and v_ent + v_sai > 0)
     or (v_tipo = 'troca' and not (v_n = 2 and v_ent = 1 and v_sai = 1 and (
           select count(distinct coalesce(origem_posicao_id, destino_posicao_id))
           from movimentacao_itens where movimentacao_id = v_mov) = 1)) then
    raise exception 'Os pneus informados não combinam com o tipo de movimentação.';
  end if;

  perform interno.aplicar_destino(v_mov);
  update implementos set km_atual = greatest(km_atual, v_km) where id = v_impl;
  return v_mov;
end $$;

-- Libera todas as posições antes de ocupar: num rodízio os pneus trocam entre si.
create function interno.aplicar_destino(p_mov bigint) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  update pneus t set situacao = 'estoque', posicao_id = null
  from movimentacao_itens i
  where i.movimentacao_id = p_mov and i.pneu_id = t.id
    and i.destino_posicao_id is distinct from t.posicao_id;
  update pneus t set situacao = i.destino_situacao, posicao_id = i.destino_posicao_id,
    sulco_atual = coalesce(i.sulco, t.sulco_atual), vida = i.vida
  from movimentacao_itens i where i.movimentacao_id = p_mov and i.pneu_id = t.id;
exception when unique_violation then
  raise exception 'A posição de destino já está ocupada.';
end $$;

-- Pneu fora do veículo: envia para recapagem, volta dela (com vida nova) ou descarta.
-- p: { pneu_id, situacao, data, vistoriador, observacao, recapado, banda, sulco }
create function public.mudar_situacao_pneu(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  t pneus;
  v_data date := (p ->> 'data')::date;
  v_dest text := p ->> 'situacao';
  v_recap boolean := coalesce((p ->> 'recapado')::boolean, false);
  v_ultima date;
  v_mov bigint;
begin
  perform interno.conferir_data(v_data);
  select * into t from pneus where id = (p ->> 'pneu_id')::bigint for update;
  if not found then raise exception 'Pneu não encontrado.'; end if;
  if t.situacao not in ('estoque', 'recapagem') or v_dest is null
     or v_dest not in ('estoque', 'recapagem', 'descartado') or v_dest = t.situacao then
    raise exception 'Mudança de situação inválida para este pneu.';
  end if;
  if v_recap and (t.situacao <> 'recapagem' or v_dest <> 'estoque' or p ->> 'sulco' is null) then
    raise exception 'Para registrar a recapagem, informe o sulco da banda nova.';
  end if;
  select max(m.data) into v_ultima
  from movimentacao_itens i join movimentacoes m on m.id = i.movimentacao_id where i.pneu_id = t.id;
  if v_ultima > v_data then
    raise exception 'O pneu já tem movimentação em %, depois desta data.', to_char(v_ultima, 'DD/MM/YYYY');
  end if;

  insert into movimentacoes (tipo, data, vistoriador, observacao)
  values ('situacao', v_data, trim(p ->> 'vistoriador'), interno.limpar(p ->> 'observacao'))
  returning id into v_mov;
  insert into movimentacao_itens (movimentacao_id, pneu_id, origem_situacao, destino_situacao,
    sulco, sulco_antes, vida, vida_antes, banda_antes)
  values (v_mov, t.id, t.situacao, v_dest, (p ->> 'sulco')::numeric, t.sulco_atual,
    t.vida + v_recap::int, t.vida, t.banda);
  perform interno.aplicar_destino(v_mov);
  if v_recap then
    update pneus set banda = interno.limpar(p ->> 'banda') where id = t.id;
  end if;
  return v_mov;
end $$;

-- Lançamento errado: só o último de cada pneu pode ser desfeito.
create function public.desfazer_movimentacao(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
declare m movimentacoes;
begin
  select * into m from movimentacoes where id = (p ->> 'id')::bigint for update;
  if not found then raise exception 'Movimentação não encontrada.'; end if;
  if m.tipo = 'cadastro' then
    raise exception 'Para desfazer um cadastro, exclua o pneu.';
  end if;
  perform 1 from pneus where id in (select pneu_id from movimentacao_itens where movimentacao_id = m.id)
    order by id for update;
  if exists (
    select 1 from movimentacao_itens i join movimentacao_itens d
      on d.pneu_id = i.pneu_id and d.movimentacao_id > i.movimentacao_id
    where i.movimentacao_id = m.id
  ) then
    raise exception 'Há movimentações mais novas destes pneus. Desfaça primeiro a mais recente.';
  end if;

  begin
    update pneus t set situacao = 'estoque', posicao_id = null
    from movimentacao_itens i where i.movimentacao_id = m.id and i.pneu_id = t.id
      and i.origem_posicao_id is distinct from t.posicao_id;
    update pneus t set situacao = i.origem_situacao, posicao_id = i.origem_posicao_id,
      sulco_atual = i.sulco_antes,
      vida  = case when i.vida <> i.vida_antes then i.vida_antes else t.vida end,
      banda = case when i.vida <> i.vida_antes then i.banda_antes else t.banda end
    from movimentacao_itens i where i.movimentacao_id = m.id and i.pneu_id = t.id;
  exception when unique_violation then
    raise exception 'Não dá para desfazer: a posição de origem já recebeu outro pneu.';
  end;

  delete from movimentacoes where id = m.id;
  update implementos i set km_atual = greatest(
      m.km_antes, (select max(o.km) from movimentacoes o where o.implemento_id = i.id))
  where i.id = m.implemento_id and i.km_atual = m.km;
end $$;

-- ----------------------------------------------------------------- views
create view public.v_pneus with (security_invoker = true) as
select t.*, po.implemento_id, po.codigo as posicao_codigo, po.nome as posicao_nome,
       i.placa as implemento_placa, i.tipo as implemento_tipo, i.ativo as implemento_ativo,
       h.ultima_medicao, coalesce(h.movimentado, false) as movimentado
from public.pneus t
left join public.posicoes po on po.id = t.posicao_id
left join public.implementos i on i.id = po.implemento_id
left join lateral (
  select max(m.data) filter (where x.sulco is not null) as ultima_medicao,
         bool_or(m.tipo <> 'cadastro') as movimentado
  from public.movimentacao_itens x join public.movimentacoes m on m.id = x.movimentacao_id
  where x.pneu_id = t.id
) h on true;

create view public.v_posicoes with (security_invoker = true) as
select p.*, exists (
    select 1 from public.movimentacao_itens x where p.id in (x.origem_posicao_id, x.destino_posicao_id)
  ) as usada
from public.posicoes p;

create view public.v_implementos with (security_invoker = true) as
select i.*, mo.nome as motorista, s.total_posicoes, s.total_pneus, s.menor_sulco,
       coalesce(g.engatados, '[]') as engatados
from public.implementos i
left join public.motoristas mo on mo.id = i.motorista_id
left join lateral (
  select count(*)::int as total_posicoes, count(t.id)::int as total_pneus, min(t.sulco_atual) as menor_sulco
  from public.posicoes p left join public.pneus t on t.posicao_id = p.id
  where p.implemento_id = i.id
) s on true
left join lateral (
  select jsonb_agg(jsonb_build_object('engate_id', e.id, 'id', o.id, 'placa', o.placa,
           'modelo', o.modelo, 'desde', e.engatado_em) order by e.id) as engatados
  from public.engates e
  join public.implementos o on o.id = case when i.tipo = 'cavalo' then e.carreta_id else e.cavalo_id end
  where e.desengatado_em is null and i.id in (e.cavalo_id, e.carreta_id)
) g on true;

create view public.v_movimentacoes with (security_invoker = true) as
select m.id, m.tipo, m.data, m.implemento_id, m.km, m.vistoriador, m.observacao, m.criado_em,
       i.placa as implemento_placa, i.tipo as implemento_tipo,
       x.pneu_ids, x.itens,
       m.tipo <> 'cadastro' and not exists (
         select 1 from public.movimentacao_itens a join public.movimentacao_itens d
           on d.pneu_id = a.pneu_id and d.movimentacao_id > a.movimentacao_id
         where a.movimentacao_id = m.id
       ) as pode_desfazer
from public.movimentacoes m
left join public.implementos i on i.id = m.implemento_id
join lateral (
  select array_agg(it.pneu_id) as pneu_ids,
         jsonb_agg(jsonb_build_object(
           'pneu_id', it.pneu_id, 'marca', t.marca, 'modelo', t.modelo, 'fogo', t.fogo, 'serie', t.serie,
           'origem_situacao', it.origem_situacao, 'origem', po.nome,
           'destino_situacao', it.destino_situacao, 'destino', pd.nome,
           'sulco', it.sulco, 'sulco_antes', it.sulco_antes, 'vida', it.vida, 'vida_antes', it.vida_antes
         ) order by coalesce(po.ordem, pd.ordem), it.id) as itens
  from public.movimentacao_itens it
  join public.pneus t on t.id = it.pneu_id
  left join public.posicoes po on po.id = it.origem_posicao_id
  left join public.posicoes pd on pd.id = it.destino_posicao_id
  where it.movimentacao_id = m.id
) x on true;
