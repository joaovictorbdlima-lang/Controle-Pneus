-- O km é controlado só no cavalo. A carreta não tem km no cadastro nem nas movimentações.
-- Valores de km de carreta gravados antes desta migração são mantidos.

alter table public.implementos alter column km_atual drop not null, alter column km_atual drop default;
alter table public.implementos add constraint cavalo_tem_km check (tipo = 'carreta' or km_atual is not null);

-- Antes, toda movimentação em veículo exigia km.
do $$
declare c text;
begin
  select conname into strict c from pg_constraint
  where conrelid = 'public.movimentacoes'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%implemento_id IS NULL) = (km IS NULL)%';
  execute format('alter table public.movimentacoes drop constraint %I', c);
end $$;
alter table public.movimentacoes add constraint km_so_em_veiculo check (implemento_id is not null or km is null);

create or replace function public.salvar_implemento(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_id   bigint := (p ->> 'id')::bigint;
  v_nome text   := nullif(regexp_replace(trim(p ->> 'motorista'), '\s+', ' ', 'g'), '');
  v_mot  bigint;
  v_placa text  := regexp_replace(upper(p ->> 'placa'), '[^A-Z0-9]', '', 'g');
  v_eixos text[] := array(select jsonb_array_elements_text(p -> 'eixos'));
  v_est   text[] := array(select jsonb_array_elements_text(p -> 'estepes'));
begin
  if p ->> 'tipo' = 'cavalo' and v_nome is not null then
    insert into motoristas (nome) values (v_nome)
    on conflict (lower(nome)) do update set nome = motoristas.nome
    returning id into v_mot;
  end if;

  if v_id is null then
    insert into implementos (tipo, placa, modelo, km_atual, disposicao, eixos, estepes)
    values (p ->> 'tipo', v_placa, p ->> 'modelo', case when p ->> 'tipo' = 'cavalo' then 0 end, p ->> 'disposicao', v_eixos, v_est)
    returning id into v_id;
  elsif not exists (select 1 from implementos where id = v_id and tipo = p ->> 'tipo') then
    raise exception 'Implemento não encontrado.';
  end if;

  if not coalesce((p ->> 'ativo')::boolean, true) and exists (
    select 1 from engates where desengatado_em is null and v_id in (cavalo_id, carreta_id)
  ) then
    raise exception 'Desengate antes de desativar.';
  end if;

  update implementos set
    placa = v_placa,
    marca = nullif(trim(p ->> 'marca'), ''),
    modelo = trim(p ->> 'modelo'),
    ano = (p ->> 'ano')::int,
    km_atual = case when tipo = 'cavalo' then coalesce((p ->> 'km_atual')::int, 0) else km_atual end,
    disposicao = p ->> 'disposicao',
    eixos = v_eixos,
    estepes = v_est,
    motorista_id = v_mot,
    tipo_tanque = nullif(trim(p ->> 'tipo_tanque'), ''),
    capacidade_litros = (p ->> 'capacidade_litros')::int,
    numero_frota = nullif(trim(p ->> 'numero_frota'), ''),
    cor = nullif(trim(p ->> 'cor'), ''),
    chassi = nullif(upper(trim(p ->> 'chassi')), ''),
    renavam = nullif(trim(p ->> 'renavam'), ''),
    observacoes = nullif(trim(p ->> 'observacoes'), ''),
    ativo = coalesce((p ->> 'ativo')::boolean, true)
  where id = v_id;

  perform interno.sincronizar_posicoes(v_id);
  return v_id;
end $$;

create or replace function public.cadastrar_pneu(p jsonb) returns bigint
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
    select 'cadastro', (p ->> 'data')::date, i.id, case when i.tipo = 'cavalo' then i.km_atual end, p ->> 'vistoriador'
    from implementos i where i.id = v_pos.implemento_id
    returning id into v_mov;
    insert into movimentacao_itens (movimentacao_id, pneu_id, destino_situacao, destino_posicao_id, sulco, vida)
    values (v_mov, v_id, 'montado', v_pos.id, (p ->> 'sulco')::numeric, (p ->> 'vida')::int);
  end if;
  return v_id;
end $$;

create or replace function public.registrar_movimentacao(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_tipo text   := p ->> 'tipo';
  v_impl bigint := (p ->> 'implemento_id')::bigint;
  v_data date   := (p ->> 'data')::date;
  v_km   int    := (p ->> 'km')::int;
  v_km_antes int;
  v_veiculo text;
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

  select km_atual, tipo into v_km_antes, v_veiculo from implementos where id = v_impl and ativo for update;
  if not found then raise exception 'Implemento não encontrado ou desativado.'; end if;
  if v_veiculo = 'carreta' then
    v_km := null;
  elsif v_km is null then
    raise exception 'Informe a quilometragem.';
  end if;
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
