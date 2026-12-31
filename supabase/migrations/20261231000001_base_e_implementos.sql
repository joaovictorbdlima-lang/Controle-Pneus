-- Etapa 1: acesso, implementos (cavalos e carretas), posições e engates.

create schema if not exists interno;

-- ---------------------------------------------------------------- acesso
create table public.perfis (
  id        uuid primary key references auth.users (id) on delete cascade,
  nome      text not null,
  papel     text not null default 'motorista' check (papel in ('admin', 'borracheiro', 'motorista')),
  ativo     boolean not null default false,
  criado_em timestamptz not null default now()
);

-- O primeiro usuário criado vira administrador. Os seguintes nascem sem acesso,
-- até um administrador liberar.
create function interno.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare primeiro boolean;
begin
  lock table public.perfis in share row exclusive mode;
  select not exists (select 1 from public.perfis) into primeiro;
  insert into public.perfis (id, nome, papel, ativo)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)),
    case when primeiro then 'admin' else 'motorista' end,
    primeiro
  );
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function interno.criar_perfil();

create function interno.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfis
    where id = (select auth.uid()) and ativo and papel = 'admin'
  )
$$;

-- ------------------------------------------------------------- cadastros
create table public.motoristas (
  id         bigint generated always as identity primary key,
  nome       text not null check (trim(nome) <> ''),
  usuario_id uuid references auth.users (id) on delete set null,
  criado_em  timestamptz not null default now()
);
create unique index motoristas_nome_unico on public.motoristas (lower(nome));

create table public.implementos (
  id                bigint generated always as identity primary key,
  tipo              text not null check (tipo in ('cavalo', 'carreta')),
  placa             text not null constraint implementos_placa_valida
                      check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  marca             text,
  modelo            text not null check (trim(modelo) <> ''),
  ano               int check (ano between 1950 and 2100),
  km_atual          int not null default 0 check (km_atual between 0 and 9999999),
  disposicao        text not null,           -- rótulo: '6x2', '3 eixos'...
  eixos             text[] not null,         -- um item por eixo, da frente para trás
  estepes           text[] not null default '{}',
  motorista_id      bigint references public.motoristas (id),
  tipo_tanque       text,
  capacidade_litros int check (capacidade_litros > 0),
  numero_frota      text,
  cor               text,
  chassi            text,
  renavam           text,
  observacoes       text,
  ativo             boolean not null default true,
  criado_em         timestamptz not null default now(),
  check (cardinality(eixos) between 1 and 9 and eixos <@ array['simples', 'duplo']),
  check (cardinality(estepes) <= 6 and estepes <@ array['liso', 'borrachudo']),
  check (tipo = 'cavalo' or motorista_id is null)
);
create unique index implementos_placa_unica on public.implementos (placa);
create index on public.implementos (motorista_id);

-- Cada lugar físico de pneu. Gerado a partir de eixos e estepes.
create table public.posicoes (
  id            bigint generated always as identity primary key,
  implemento_id bigint not null references public.implementos (id) on delete cascade,
  codigo        text not null,   -- 1E, 1D, 2EE, 2EI, 2DI, 2DE, EL1, EB1
  nome          text not null,
  ordem         int  not null,
  eixo          int,             -- nulo = estepe
  lado          text check (lado in ('E', 'D')),
  montagem      text check (montagem in ('unico', 'externo', 'interno')),
  estepe        text check (estepe in ('liso', 'borrachudo')),
  unique (implemento_id, codigo),
  check ((eixo is null) = (estepe is not null))
);

create table public.engates (
  id             bigint generated always as identity primary key,
  cavalo_id      bigint not null references public.implementos (id),
  carreta_id     bigint not null references public.implementos (id),
  engatado_em    date not null,
  desengatado_em date,
  km_cavalo      int check (km_cavalo between 0 and 9999999),
  criado_em      timestamptz not null default now(),
  check (desengatado_em >= engatado_em)
);
-- Uma carreta só pode estar em um cavalo por vez; o cavalo pode puxar mais de uma (bitrem).
create unique index engates_carreta_ativa on public.engates (carreta_id) where desengatado_em is null;
create index on public.engates (cavalo_id);
create index on public.engates (carreta_id);

-- --------------------------------------------------------------- funções
-- As posições que o implemento deve ter, a partir de eixos e estepes.
create function interno.posicoes_alvo(p_id bigint)
returns table (codigo text, nome text, ordem int, eixo int, lado text, montagem text, estepe text)
language sql stable set search_path = public, pg_temp as $$
  select e.n || v.sufixo,
         'Eixo ' || e.n || ' · ' || v.nome,
         (e.n * 10 + v.o)::int, e.n::int, v.lado, v.montagem, null
  from implementos i
  cross join lateral unnest(i.eixos) with ordinality as e (rodado, n)
  join (values
    ('simples', 'E',  'esquerdo',         1, 'E', 'unico'),
    ('simples', 'D',  'direito',          2, 'D', 'unico'),
    ('duplo',   'EE', 'esquerdo externo', 1, 'E', 'externo'),
    ('duplo',   'EI', 'esquerdo interno', 2, 'E', 'interno'),
    ('duplo',   'DI', 'direito interno',  3, 'D', 'interno'),
    ('duplo',   'DE', 'direito externo',  4, 'D', 'externo')
  ) as v (rodado, sufixo, nome, o, lado, montagem) on v.rodado = e.rodado
  where i.id = p_id
  union all
  select 'E' || upper(left(s.tipo, 1)) || s.k,
         'Estepe ' || s.tipo || case when s.k > 1 then ' ' || s.k else '' end,
         1000 + s.n::int, null, null, null, s.tipo
  from (
    select t.tipo, t.n, row_number() over (partition by t.tipo order by t.n) as k
    from implementos i cross join lateral unnest(i.estepes) with ordinality as t (tipo, n)
    where i.id = p_id
  ) s;
$$;

create function interno.sincronizar_posicoes(p_id bigint) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  begin
    delete from posicoes p
    where p.implemento_id = p_id
      and not exists (select 1 from interno.posicoes_alvo(p_id) a where a.codigo = p.codigo);
  exception when foreign_key_violation then
    raise exception 'Não dá para mudar a disposição: há pneu ou histórico nas posições que sairiam.';
  end;

  insert into posicoes (implemento_id, codigo, nome, ordem, eixo, lado, montagem, estepe)
  select p_id, a.codigo, a.nome, a.ordem, a.eixo, a.lado, a.montagem, a.estepe
  from interno.posicoes_alvo(p_id) a
  on conflict (implemento_id, codigo) do update set ordem = excluded.ordem, nome = excluded.nome;
end $$;

create function public.salvar_implemento(p jsonb) returns bigint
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
    insert into implementos (tipo, placa, modelo, disposicao, eixos, estepes)
    values (p ->> 'tipo', v_placa, p ->> 'modelo', p ->> 'disposicao', v_eixos, v_est)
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
    km_atual = coalesce((p ->> 'km_atual')::int, 0),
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

create function public.excluir_implemento(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
begin
  delete from implementos where id = (p ->> 'id')::bigint;
exception when foreign_key_violation then
  raise exception 'Este implemento já tem pneus, engates ou histórico. Em vez de excluir, desative.';
end $$;

create function public.engatar(p jsonb) returns bigint
language plpgsql set search_path = public, pg_temp as $$
declare
  v_cavalo  bigint := (p ->> 'cavalo_id')::bigint;
  v_carreta bigint := (p ->> 'carreta_id')::bigint;
  v_data    date   := (p ->> 'data')::date;
  v_km      int    := (p ->> 'km_cavalo')::int;
  v_manter  boolean := coalesce((p ->> 'manter_atuais')::boolean, false);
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

  update engates set desengatado_em = v_data
  where desengatado_em is null
    and (carreta_id = v_carreta or (cavalo_id = v_cavalo and not v_manter));

  insert into engates (cavalo_id, carreta_id, engatado_em, km_cavalo)
  values (v_cavalo, v_carreta, v_data, v_km) returning id into v_id;

  update implementos set km_atual = greatest(km_atual, v_km) where id = v_cavalo;
  return v_id;
end $$;

create function public.desengatar(p jsonb) returns void
language plpgsql set search_path = public, pg_temp as $$
declare v_inicio date;
begin
  select engatado_em into v_inicio from engates
  where id = (p ->> 'engate_id')::bigint and desengatado_em is null for update;
  if not found then raise exception 'Este engate já foi encerrado.'; end if;
  if (p ->> 'data')::date < v_inicio then
    raise exception 'A data de desengate é anterior à do engate.';
  end if;
  if (p ->> 'data')::date > current_date + 1 then
    raise exception 'A data de desengate está no futuro.';
  end if;
  update engates set desengatado_em = (p ->> 'data')::date where id = (p ->> 'engate_id')::bigint;
end $$;

create view public.v_engates with (security_invoker = true) as
select e.*, c.placa as cavalo_placa, c.modelo as cavalo_modelo,
       r.placa as carreta_placa, r.modelo as carreta_modelo
from public.engates e
join public.implementos c on c.id = e.cavalo_id
join public.implementos r on r.id = e.carreta_id;
