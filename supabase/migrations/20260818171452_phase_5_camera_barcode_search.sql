create table public.visual_search_logs (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  parent_search_id uuid references public.visual_search_logs(id),
  embedding_model_id uuid references public.embedding_models(id),
  search_mode text not null,
  outcome text not null,
  barcode_value text,
  query_image_path text,
  top_result_product_id uuid references public.products(id),
  selected_product_id uuid references public.products(id),
  top_similarity double precision,
  result_snapshot jsonb not null default '[]'::jsonb,
  preprocessing_ms integer,
  embedding_ms integer,
  vector_search_ms integer,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint visual_search_logs_mode_check check (search_mode in ('BARCODE', 'VISUAL')),
  constraint visual_search_logs_outcome_check check (outcome in ('EXACT_MATCH', 'CANDIDATES', 'NO_MATCH')),
  constraint visual_search_logs_barcode_shape check (
    (search_mode = 'BARCODE' and barcode_value is not null and btrim(barcode_value) <> '')
    or (search_mode = 'VISUAL' and barcode_value is null)
  ),
  constraint visual_search_logs_model_shape check (
    (search_mode = 'VISUAL' and embedding_model_id is not null)
    or (search_mode = 'BARCODE' and embedding_model_id is null)
  ),
  constraint visual_search_logs_query_not_stored check (query_image_path is null),
  constraint visual_search_logs_similarity_range check (top_similarity is null or top_similarity between -1 and 1),
  constraint visual_search_logs_snapshot_array check (jsonb_typeof(result_snapshot) = 'array'),
  constraint visual_search_logs_confirmation_shape check (
    (selected_product_id is null and confirmed_at is null)
    or (selected_product_id is not null and confirmed_at is not null)
  ),
  constraint visual_search_logs_preprocessing_ms_check check (preprocessing_ms is null or preprocessing_ms between 0 and 3600000),
  constraint visual_search_logs_embedding_ms_check check (embedding_ms is null or embedding_ms between 0 and 3600000),
  constraint visual_search_logs_vector_search_ms_check check (vector_search_ms is null or vector_search_ms between 0 and 3600000),
  constraint visual_search_logs_parent_not_self check (parent_search_id is null or parent_search_id <> id)
);

create index visual_search_logs_user_created_idx
on public.visual_search_logs(user_id, created_at desc);

create index visual_search_logs_mode_created_idx
on public.visual_search_logs(search_mode, created_at desc);

create index visual_search_logs_parent_search_id_idx
on public.visual_search_logs(parent_search_id)
where parent_search_id is not null;

create index visual_search_logs_embedding_model_id_idx
on public.visual_search_logs(embedding_model_id)
where embedding_model_id is not null;

create index visual_search_logs_top_result_idx
on public.visual_search_logs(top_result_product_id)
where top_result_product_id is not null;

create index visual_search_logs_selected_product_idx
on public.visual_search_logs(selected_product_id)
where selected_product_id is not null;

alter table public.visual_search_logs enable row level security;

revoke all on table public.visual_search_logs from anon, authenticated;

create function public.lookup_product_by_barcode(
  p_search_id uuid,
  p_barcode text
)
returns table (
  search_id uuid,
  product_id uuid,
  sku text,
  barcode text,
  name text,
  primary_image_id uuid,
  found boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_barcode text := btrim(p_barcode);
  v_product_id uuid;
  v_sku text;
  v_name text;
  v_primary_image_id uuid;
  v_existing public.visual_search_logs%rowtype;
begin
  if v_user_id is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_search_id is null then
    raise exception 'Search ID is required' using errcode = '22023';
  end if;

  if v_barcode is null or v_barcode = '' or char_length(v_barcode) > 100 then
    raise exception 'Barcode must contain 1 to 100 characters' using errcode = '22023';
  end if;

  select p.id, p.sku, p.name,
    (
      select pi.id
      from public.product_images pi
      where pi.product_id = p.id
      order by pi.is_primary desc, pi.created_at, pi.id
      limit 1
    )
  into v_product_id, v_sku, v_name, v_primary_image_id
  from public.products p
  where p.barcode = v_barcode
    and p.is_active
  limit 1;

  insert into public.visual_search_logs (
    id,
    user_id,
    search_mode,
    outcome,
    barcode_value,
    top_result_product_id,
    result_snapshot
  ) values (
    p_search_id,
    v_user_id,
    'BARCODE',
    case when v_product_id is null then 'NO_MATCH' else 'EXACT_MATCH' end,
    v_barcode,
    v_product_id,
    case
      when v_product_id is null then '[]'::jsonb
      else jsonb_build_array(jsonb_build_object('product_id', v_product_id, 'source', 'barcode'))
    end
  )
  on conflict (id) do nothing;

  if not found then
    select * into v_existing
    from public.visual_search_logs vsl
    where vsl.id = p_search_id;

    if v_existing.user_id <> v_user_id
      or v_existing.search_mode <> 'BARCODE'
      or v_existing.barcode_value <> v_barcode then
      raise exception 'Search ID was already used for a different request' using errcode = '23505';
    end if;

    v_product_id := v_existing.top_result_product_id;
    if v_product_id is not null then
      select p.sku, p.name,
        (
          select pi.id from public.product_images pi
          where pi.product_id = p.id
          order by pi.is_primary desc, pi.created_at, pi.id
          limit 1
        )
      into v_sku, v_name, v_primary_image_id
      from public.products p
      where p.id = v_product_id;
    end if;
  end if;

  return query
  select p_search_id, v_product_id, v_sku, v_barcode, v_name, v_primary_image_id, v_product_id is not null;
end;
$$;

create function public.search_and_log_product_images(
  p_search_id uuid,
  p_query_embedding extensions.vector(512),
  p_embedding_model_id uuid,
  p_preprocessing_ms integer,
  p_embedding_ms integer,
  p_parent_search_id uuid default null,
  p_match_threshold double precision default 0,
  p_match_count integer default 5
)
returns table (
  search_id uuid,
  product_id uuid,
  sku text,
  name text,
  primary_image_id uuid,
  matched_image_id uuid,
  similarity double precision
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_snapshot jsonb := '[]'::jsonb;
  v_existing public.visual_search_logs%rowtype;
  v_top_product_id uuid;
  v_top_similarity double precision;
  v_search_started timestamptz;
  v_vector_search_ms integer;
begin
  if v_user_id is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_search_id is null then
    raise exception 'Search ID is required' using errcode = '22023';
  end if;

  if p_preprocessing_ms is null or p_embedding_ms is null
    or p_preprocessing_ms < 0 or p_preprocessing_ms > 3600000
    or p_embedding_ms < 0 or p_embedding_ms > 3600000 then
    raise exception 'Client timing is outside the accepted range' using errcode = '22023';
  end if;

  if p_parent_search_id is not null and not exists (
    select 1 from public.visual_search_logs parent
    where parent.id = p_parent_search_id
      and parent.user_id = v_user_id
      and parent.search_mode = 'BARCODE'
      and parent.outcome = 'NO_MATCH'
  ) then
    raise exception 'Visual fallback parent must be the caller''s unmatched barcode search' using errcode = '22023';
  end if;

  v_search_started := clock_timestamp();

  with matches as (
    select *
    from public.match_product_images(
      p_query_embedding,
      p_embedding_model_id,
      p_match_threshold,
      p_match_count
    )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_id', matches.product_id,
        'matched_image_id', matches.matched_image_id,
        'similarity', matches.similarity
      )
      order by matches.similarity desc, matches.product_id
    ),
    '[]'::jsonb
  )
  into v_snapshot
  from matches;

  v_vector_search_ms := least(
    3600000,
    greatest(0, round(extract(epoch from (clock_timestamp() - v_search_started)) * 1000)::integer)
  );

  select
    (candidate->>'product_id')::uuid,
    (candidate->>'similarity')::double precision
  into v_top_product_id, v_top_similarity
  from jsonb_array_elements(v_snapshot) with ordinality ranked(candidate, position)
  order by position
  limit 1;

  insert into public.visual_search_logs (
    id,
    user_id,
    parent_search_id,
    embedding_model_id,
    search_mode,
    outcome,
    top_result_product_id,
    top_similarity,
    result_snapshot,
    preprocessing_ms,
    embedding_ms,
    vector_search_ms
  ) values (
    p_search_id,
    v_user_id,
    p_parent_search_id,
    p_embedding_model_id,
    'VISUAL',
    case when jsonb_array_length(v_snapshot) = 0 then 'NO_MATCH' else 'CANDIDATES' end,
    v_top_product_id,
    v_top_similarity,
    v_snapshot,
    p_preprocessing_ms,
    p_embedding_ms,
    v_vector_search_ms
  )
  on conflict (id) do nothing;

  if not found then
    select * into v_existing
    from public.visual_search_logs vsl
    where vsl.id = p_search_id;

    if v_existing.user_id <> v_user_id
      or v_existing.search_mode <> 'VISUAL'
      or v_existing.embedding_model_id <> p_embedding_model_id
      or v_existing.parent_search_id is distinct from p_parent_search_id then
      raise exception 'Search ID was already used for a different request' using errcode = '23505';
    end if;

    v_snapshot := v_existing.result_snapshot;
  end if;

  return query
  select
    p_search_id,
    p.id,
    p.sku,
    p.name,
    (
      select pi.id
      from public.product_images pi
      where pi.product_id = p.id
      order by pi.is_primary desc, pi.created_at, pi.id
      limit 1
    ),
    (ranked.candidate->>'matched_image_id')::uuid,
    (ranked.candidate->>'similarity')::double precision
  from jsonb_array_elements(v_snapshot) with ordinality ranked(candidate, position)
  join public.products p on p.id = (ranked.candidate->>'product_id')::uuid
  order by ranked.position;
end;
$$;

create function public.confirm_search_result(
  p_search_id uuid,
  p_product_id uuid
)
returns table (
  search_id uuid,
  selected_product_id uuid,
  confirmed_at timestamptz,
  already_confirmed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_log public.visual_search_logs%rowtype;
  v_confirmed_at timestamptz := now();
begin
  if v_user_id is null
    or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_log
  from public.visual_search_logs vsl
  where vsl.id = p_search_id
    and vsl.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Search log was not found for the caller' using errcode = '22023';
  end if;

  if not exists (select 1 from public.products p where p.id = p_product_id and p.is_active) then
    raise exception 'Selected product is missing or inactive' using errcode = '22023';
  end if;

  if not v_log.result_snapshot @> jsonb_build_array(jsonb_build_object('product_id', p_product_id)) then
    raise exception 'Selected product was not part of this search result' using errcode = '22023';
  end if;

  if v_log.selected_product_id is not null then
    if v_log.selected_product_id <> p_product_id then
      raise exception 'Search result was already confirmed with another product' using errcode = '23505';
    end if;

    return query select p_search_id, v_log.selected_product_id, v_log.confirmed_at, true;
    return;
  end if;

  update public.visual_search_logs
  set selected_product_id = p_product_id,
      confirmed_at = v_confirmed_at
  where id = p_search_id;

  return query select p_search_id, p_product_id, v_confirmed_at, false;
end;
$$;

revoke all on function public.lookup_product_by_barcode(uuid, text) from public, anon, authenticated;
revoke all on function public.search_and_log_product_images(uuid, extensions.vector, uuid, integer, integer, uuid, double precision, integer) from public, anon, authenticated;
revoke all on function public.confirm_search_result(uuid, uuid) from public, anon, authenticated;

grant execute on function public.lookup_product_by_barcode(uuid, text) to authenticated;
grant execute on function public.search_and_log_product_images(uuid, extensions.vector, uuid, integer, integer, uuid, double precision, integer) to authenticated;
grant execute on function public.confirm_search_result(uuid, uuid) to authenticated;

comment on table public.visual_search_logs is
  'Barcode and visual-search telemetry. Query images are never stored; direct client access is denied.';
comment on function public.confirm_search_result(uuid, uuid) is
  'Records explicit user confirmation only when the product belongs to the immutable result snapshot.';
