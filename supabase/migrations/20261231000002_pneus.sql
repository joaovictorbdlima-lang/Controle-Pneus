-- Etapa 2: pneus e o mapa.

create table public.pneus (
  id          bigint generated always as identity primary key,
  marca       text not null check (trim(marca) <> ''),
  modelo      text,
  vida        int not null default 1 check (vida between 1 and 10),  -- 1 = novo, 2 = 1ª recapagem...
  sulco_atual numeric(4, 1) not null check (sulco_atual between 0 and 40),
  dot         text,
  fogo        text,
  banda       text,
  serie       text,
  situacao    text not null default 'estoque'
                check (situacao in ('montado', 'estoque', 'recapagem', 'descartado')),
  posicao_id  bigint references public.posicoes (id),
  criado_em   timestamptz not null default now(),
  check ((situacao = 'montado') = (posicao_id is not null))
);
create unique index pneus_posicao_unica on public.pneus (posicao_id);
create unique index pneus_fogo_unico on public.pneus (fogo);

create table public.configuracoes (
  id            boolean primary key default true check (id),
  sulco_alerta  numeric(4, 1) not null default 5,
  sulco_critico numeric(4, 1) not null default 3,
  check (sulco_critico >= 0 and sulco_alerta >= sulco_critico and sulco_alerta <= 40)
);
insert into public.configuracoes default values;
