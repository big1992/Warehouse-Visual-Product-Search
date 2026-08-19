create extension if not exists vector with schema extensions;

create table public.embedding_models (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  model_version text not null,
  vector_dimension integer not null,
  preprocessing_version text not null,
  quantization text not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint embedding_models_name_not_blank check (btrim(model_name) <> ''),
  constraint embedding_models_version_not_blank check (btrim(model_version) <> ''),
  constraint embedding_models_preprocessing_not_blank check (btrim(preprocessing_version) <> ''),
  constraint embedding_models_dimension_is_512 check (vector_dimension = 512),
  constraint embedding_models_quantization_check check (quantization in ('q8')),
  unique (model_name, model_version, preprocessing_version, quantization)
);

create unique index one_active_embedding_model
on public.embedding_models ((is_active))
where is_active;

alter table public.product_images
add constraint product_images_product_id_id_key unique (product_id, id);

create table public.product_image_embeddings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_id uuid not null,
  embedding_model_id uuid not null references public.embedding_models(id),
  embedding extensions.vector(512) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_image_embeddings_image_product_fk
    foreign key (product_id, image_id)
    references public.product_images(product_id, id)
    on delete cascade,
  unique (image_id, embedding_model_id)
);

create index product_image_embeddings_product_id_idx
on public.product_image_embeddings(product_id);

create index product_image_embeddings_model_id_idx
on public.product_image_embeddings(embedding_model_id);

create index product_image_embeddings_hnsw_cosine_idx
on public.product_image_embeddings
using hnsw (embedding extensions.vector_cosine_ops);

create trigger product_image_embeddings_set_updated_at
before update on public.product_image_embeddings
for each row execute function private.set_updated_at();

alter table public.embedding_models enable row level security;
alter table public.product_image_embeddings enable row level security;

revoke all on table public.embedding_models from anon, authenticated;
revoke all on table public.product_image_embeddings from anon, authenticated;

create function public.get_active_embedding_model()
returns table (
  id uuid,
  model_name text,
  model_version text,
  vector_dimension integer,
  preprocessing_version text,
  quantization text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  return query
  select
    em.id,
    em.model_name,
    em.model_version,
    em.vector_dimension,
    em.preprocessing_version,
    em.quantization
  from public.embedding_models em
  where em.is_active
  limit 1;
end;
$$;

create function public.upsert_product_image_embedding(
  p_product_id uuid,
  p_image_id uuid,
  p_embedding_model_id uuid,
  p_embedding extensions.vector(512)
)
returns table (image_id uuid, indexed_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
begin
  if (select auth.uid()) is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.embedding_models em
    where em.id = p_embedding_model_id
      and em.is_active
      and em.vector_dimension = 512
  ) then
    raise exception 'Embedding model is not active or dimension does not match'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.product_images pi
    join public.products p on p.id = pi.product_id
    where pi.id = p_image_id
      and pi.product_id = p_product_id
      and p.is_active
  ) then
    raise exception 'Product image is missing, mismatched, or inactive'
      using errcode = '22023';
  end if;

  if extensions.vector_norm(p_embedding) < 0.999
    or extensions.vector_norm(p_embedding) > 1.001 then
    raise exception 'Embedding must be L2-normalized'
      using errcode = '22023';
  end if;

  insert into public.product_image_embeddings (
    product_id,
    image_id,
    embedding_model_id,
    embedding,
    created_at,
    updated_at
  ) values (
    p_product_id,
    p_image_id,
    p_embedding_model_id,
    p_embedding,
    v_now,
    v_now
  )
  on conflict on constraint product_image_embeddings_image_id_embedding_model_id_key do update
  set product_id = excluded.product_id,
      embedding = excluded.embedding,
      updated_at = excluded.updated_at;

  return query select p_image_id, v_now;
end;
$$;

create function public.match_product_images(
  p_query_embedding extensions.vector(512),
  p_embedding_model_id uuid,
  p_match_threshold double precision default 0,
  p_match_count integer default 5
)
returns table (
  product_id uuid,
  sku text,
  name text,
  primary_image_id uuid,
  matched_image_id uuid,
  similarity double precision
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_match_threshold < -1 or p_match_threshold > 1 then
    raise exception 'Match threshold must be between -1 and 1' using errcode = '22023';
  end if;

  if p_match_count < 1 or p_match_count > 20 then
    raise exception 'Match count must be between 1 and 20' using errcode = '22023';
  end if;

  if extensions.vector_norm(p_query_embedding) < 0.999
    or extensions.vector_norm(p_query_embedding) > 1.001 then
    raise exception 'Query embedding must be L2-normalized' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.embedding_models em
    where em.id = p_embedding_model_id
      and em.is_active
      and em.vector_dimension = 512
  ) then
    raise exception 'Embedding model is not active or dimension does not match'
      using errcode = '22023';
  end if;

  return query
  with ranked_images as (
    select
      pie.product_id,
      pie.image_id,
      1 - (pie.embedding OPERATOR(extensions.<=>) p_query_embedding) as image_similarity,
      row_number() over (
        partition by pie.product_id
        order by pie.embedding OPERATOR(extensions.<=>) p_query_embedding, pie.image_id
      ) as product_rank
    from public.product_image_embeddings pie
    join public.products product_filter on product_filter.id = pie.product_id
    where pie.embedding_model_id = p_embedding_model_id
      and product_filter.is_active
  )
  select
    p.id,
    p.sku,
    p.name,
    primary_image.id,
    ri.image_id,
    ri.image_similarity
  from ranked_images ri
  join public.products p on p.id = ri.product_id
  left join lateral (
    select pi.id
    from public.product_images pi
    where pi.product_id = p.id
    order by pi.is_primary desc, pi.created_at, pi.id
    limit 1
  ) primary_image on true
  where ri.product_rank = 1
    and ri.image_similarity >= p_match_threshold
  order by ri.image_similarity desc, p.id
  limit p_match_count;
end;
$$;

revoke all on function public.get_active_embedding_model() from public, anon, authenticated;
revoke all on function public.upsert_product_image_embedding(uuid, uuid, uuid, extensions.vector) from public, anon, authenticated;
revoke all on function public.match_product_images(extensions.vector, uuid, double precision, integer) from public, anon, authenticated;

grant execute on function public.get_active_embedding_model() to authenticated;
grant execute on function public.upsert_product_image_embedding(uuid, uuid, uuid, extensions.vector) to authenticated;
grant execute on function public.match_product_images(extensions.vector, uuid, double precision, integer) to authenticated;

insert into public.embedding_models (
  model_name,
  model_version,
  vector_dimension,
  preprocessing_version,
  quantization,
  is_active
) values (
  'Xenova/clip-vit-base-patch32',
  'd15189d7028b43f1d3e65039190477f6af591c2a',
  512,
  'product-image-webp-v1+clip-processor-v1',
  'q8',
  true
);

comment on table public.embedding_models is
  'Pinned browser embedding model metadata. Only one model may be active at a time.';
comment on table public.product_image_embeddings is
  'L2-normalized CLIP image embeddings. Direct Data API access is intentionally denied.';
comment on function public.match_product_images(extensions.vector, uuid, double precision, integer) is
  'Returns the best image hit per active product ordered by cosine similarity.';
