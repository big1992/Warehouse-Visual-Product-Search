create index orders_created_at_idx on public.orders(created_at desc);
create index orders_packed_updated_at_idx on public.orders(updated_at desc) where status = 'PACKED';
create index picking_tasks_status_created_idx on public.picking_tasks(status, created_at desc);
create index packing_tasks_status_created_idx on public.packing_tasks(status, created_at desc);
create index audit_logs_created_id_idx on public.audit_logs(created_at desc, id desc);
create index audit_logs_action_created_id_idx on public.audit_logs(action, created_at desc, id desc);
create index audit_logs_entity_type_created_id_idx on public.audit_logs(entity_type, created_at desc, id desc);

create function public.get_dashboard_metrics(p_low_stock_threshold numeric default 5)
returns table(
  orders_today bigint,
  picking_waiting bigint,
  picking_active bigint,
  packing_waiting bigint,
  packing_active bigint,
  packed_today bigint,
  active_product_count bigint,
  total_stock numeric,
  low_stock_product_count bigint,
  out_of_stock_product_count bigint,
  visual_searches_today bigint,
  visual_confirmations_today bigint,
  visual_confirmation_rate numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to view dashboard metrics' using errcode = '42501';
  end if;
  if p_low_stock_threshold is null or p_low_stock_threshold <= 0 or p_low_stock_threshold > 1000000 then
    raise exception 'low stock threshold must be between 0 and 1000000' using errcode = '22023';
  end if;

  return query
  with boundaries as (
    select
      date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok' as start_at,
      (date_trunc('day', now() at time zone 'Asia/Bangkok') + interval '1 day') at time zone 'Asia/Bangkok' as end_at
  ),
  product_stock as (
    select p.id, coalesce(sum(i.quantity), 0)::numeric as quantity
    from public.products p
    left join public.inventory i on i.product_id = p.id
    where p.is_active
    group by p.id
  ),
  visual_today as (
    select
      count(*)::bigint as search_count,
      count(*) filter (where vsl.confirmed_at is not null and vsl.selected_product_id is not null)::bigint as confirmation_count
    from public.visual_search_logs vsl
    cross join boundaries b
    where vsl.search_mode = 'VISUAL'
      and vsl.created_at >= b.start_at
      and vsl.created_at < b.end_at
  )
  select
    (select count(*) from public.orders o cross join boundaries b where o.created_at >= b.start_at and o.created_at < b.end_at),
    (select count(*) from public.picking_tasks pt where pt.status in ('PENDING', 'ASSIGNED')),
    (select count(*) from public.picking_tasks pt where pt.status = 'IN_PROGRESS'),
    (select count(*) from public.packing_tasks pt where pt.status in ('PENDING', 'ASSIGNED')),
    (select count(*) from public.packing_tasks pt where pt.status = 'IN_PROGRESS'),
    (select count(*) from public.orders o cross join boundaries b where o.status = 'PACKED' and o.updated_at >= b.start_at and o.updated_at < b.end_at),
    (select count(*) from product_stock),
    (select coalesce(sum(ps.quantity), 0)::numeric from product_stock ps),
    (select count(*) from product_stock ps where ps.quantity > 0 and ps.quantity <= p_low_stock_threshold),
    (select count(*) from product_stock ps where ps.quantity = 0),
    vt.search_count,
    vt.confirmation_count,
    case when vt.search_count = 0 then 0::numeric
      else round((vt.confirmation_count::numeric / vt.search_count::numeric) * 100, 1)
    end
  from visual_today vt;
end;
$$;

create function public.get_audit_page(
  p_limit integer default 25,
  p_before_created_at timestamptz default null,
  p_before_id uuid default null,
  p_action text default null,
  p_entity_type text default null
)
returns table(
  id uuid,
  user_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  old_value jsonb,
  new_value jsonb,
  metadata jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to view audit logs' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'audit page limit must be between 1 and 100' using errcode = '22023';
  end if;
  if (p_before_created_at is null) <> (p_before_id is null) then
    raise exception 'audit cursor requires both timestamp and id' using errcode = '22023';
  end if;
  if char_length(coalesce(p_action, '')) > 100 or char_length(coalesce(p_entity_type, '')) > 100 then
    raise exception 'audit filters must contain at most 100 characters' using errcode = '22023';
  end if;

  return query
  select al.id, al.user_id, al.action, al.entity_type, al.entity_id,
    al.old_value, al.new_value, al.metadata, al.created_at
  from public.audit_logs al
  where (p_before_created_at is null or (al.created_at, al.id) < (p_before_created_at, p_before_id))
    and (nullif(btrim(p_action), '') is null or al.action = btrim(p_action))
    and (nullif(btrim(p_entity_type), '') is null or al.entity_type = btrim(p_entity_type))
  order by al.created_at desc, al.id desc
  limit p_limit;
end;
$$;

revoke all on function public.get_dashboard_metrics(numeric) from public, anon, authenticated;
revoke all on function public.get_audit_page(integer, timestamptz, uuid, text, text) from public, anon, authenticated;
grant execute on function public.get_dashboard_metrics(numeric) to authenticated;
grant execute on function public.get_audit_page(integer, timestamptz, uuid, text, text) to authenticated;

comment on function public.get_dashboard_metrics(numeric) is 'Manager-only Phase 8 warehouse metrics using Asia/Bangkok day boundaries and product-level stock aggregation.';
comment on function public.get_audit_page(integer, timestamptz, uuid, text, text) is 'Manager-only immutable audit viewer with exact filters and keyset pagination.';
