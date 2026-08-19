create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  status text not null default 'PENDING',
  external_source text,
  external_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_no_not_blank check (btrim(order_no) <> ''),
  constraint orders_status_check check (status in ('PENDING', 'PICKING', 'PICKED', 'PACKING', 'PACKED', 'CANCELLED'))
);

create trigger orders_set_updated_at
before update on public.orders
for each row execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(18,3) not null,
  created_at timestamptz not null default now(),
  constraint order_items_quantity_positive check (quantity > 0),
  constraint order_items_order_product_key unique (order_id, product_id)
);

create index order_items_product_id_idx on public.order_items(product_id);

create table public.picking_tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  creation_request_id uuid not null unique,
  status text not null default 'PENDING',
  assigned_to uuid references auth.users(id),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint picking_tasks_order_key unique (order_id),
  constraint picking_tasks_status_check check (status in ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  constraint picking_tasks_time_shape check (
    (status in ('PENDING', 'ASSIGNED') and started_at is null and completed_at is null)
    or (status = 'IN_PROGRESS' and started_at is not null and completed_at is null)
    or (status = 'COMPLETED' and started_at is not null and completed_at is not null)
    or status = 'CANCELLED'
  ),
  constraint picking_tasks_assignment_shape check (status = 'PENDING' or assigned_to is not null)
);

create index picking_tasks_assigned_status_created_idx
on public.picking_tasks(assigned_to, status, created_at desc)
where assigned_to is not null;

create index picking_tasks_pending_created_idx
on public.picking_tasks(created_at)
where status = 'PENDING';

create table public.picking_items (
  id uuid primary key default gen_random_uuid(),
  picking_task_id uuid not null references public.picking_tasks(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id),
  product_id uuid not null references public.products(id),
  location_id uuid not null references public.warehouse_locations(id),
  required_quantity numeric(18,3) not null,
  picked_quantity numeric(18,3) not null default 0,
  completion_request_id uuid unique,
  completed_at timestamptz,
  constraint picking_items_required_positive check (required_quantity > 0),
  constraint picking_items_picked_range check (picked_quantity between 0 and required_quantity),
  constraint picking_items_completion_shape check (
    (picked_quantity < required_quantity and completed_at is null and completion_request_id is null)
    or (picked_quantity = required_quantity and completed_at is not null and completion_request_id is not null)
  ),
  constraint picking_items_task_order_item_key unique (picking_task_id, order_item_id)
);

create index picking_items_task_completed_idx
on public.picking_items(picking_task_id, completed_at, id);
create index picking_items_product_id_idx on public.picking_items(product_id);
create index picking_items_location_id_idx on public.picking_items(location_id);
create index picking_items_order_item_id_idx on public.picking_items(order_item_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_value jsonb,
  new_value jsonb,
  metadata jsonb,
  created_at timestamptz not null default now(),
  constraint audit_logs_action_not_blank check (btrim(action) <> ''),
  constraint audit_logs_entity_not_blank check (btrim(entity_type) <> '')
);

create index audit_logs_user_created_idx on public.audit_logs(user_id, created_at desc);
create index audit_logs_entity_created_idx on public.audit_logs(entity_type, entity_id, created_at desc);

create function private.prevent_audit_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'audit log is immutable' using errcode = '55000';
end;
$$;

revoke all on function private.prevent_audit_mutation() from public, anon, authenticated;

create trigger audit_logs_immutable
before update or delete on public.audit_logs
for each row execute function private.prevent_audit_mutation();

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.picking_tasks enable row level security;
alter table public.picking_items enable row level security;
alter table public.audit_logs enable row level security;

revoke all on table public.orders, public.order_items, public.picking_tasks, public.picking_items, public.audit_logs from anon, authenticated;
grant select on table public.orders, public.order_items, public.picking_tasks, public.picking_items to authenticated;
grant select on table public.audit_logs to authenticated;

create policy "Authorized users can read relevant orders"
on public.orders for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PICKER']))
    and exists (
      select 1 from public.picking_tasks pt
      where pt.order_id = orders.id and pt.assigned_to = (select auth.uid())
    )
  )
);

create policy "Authorized users can read relevant order items"
on public.order_items for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PICKER']))
    and exists (
      select 1 from public.picking_tasks pt
      where pt.order_id = order_items.order_id and pt.assigned_to = (select auth.uid())
    )
  )
);

create policy "Authorized users can read relevant picking tasks"
on public.picking_tasks for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PICKER']))
    and assigned_to = (select auth.uid())
  )
);

create policy "Authorized users can read relevant picking items"
on public.picking_items for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PICKER']))
    and exists (
      select 1 from public.picking_tasks pt
      where pt.id = picking_items.picking_task_id and pt.assigned_to = (select auth.uid())
    )
  )
);

create policy "Managers can read audit logs"
on public.audit_logs for select to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])));

drop policy "Users can read their own profile" on public.profiles;
create policy "Users can read own profile or managers can read pickers"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (
    (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
    and role = 'PICKER'
    and is_active
  )
);

create function public.create_picking_task(
  p_request_id uuid,
  p_order_no text,
  p_items jsonb,
  p_assigned_to uuid default null
)
returns table(task_id uuid, order_id uuid, status text, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_order_no text := btrim(p_order_no);
  v_order_id uuid;
  v_task_id uuid;
  v_status text;
  v_item record;
  v_order_item_id uuid;
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to create picking tasks' using errcode = '42501';
  end if;
  if p_request_id is null then
    raise exception 'request id is required' using errcode = '22023';
  end if;
  if v_order_no is null or v_order_no = '' or char_length(v_order_no) > 100 then
    raise exception 'order number must contain 1 to 100 characters' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception 'items must be an array containing 1 to 100 rows' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select pt.id, pt.order_id, pt.status into v_task_id, v_order_id, v_status
  from public.picking_tasks pt where pt.creation_request_id = p_request_id;
  if found then
    if not exists (select 1 from public.orders o where o.id = v_order_id and o.order_no = v_order_no) then
      raise exception 'request id was already used for another order' using errcode = '23505';
    end if;
    return query select v_task_id, v_order_id, v_status, false;
    return;
  end if;

  if p_assigned_to is not null and not exists (
    select 1 from public.profiles p where p.id = p_assigned_to and p.is_active and p.role = 'PICKER'
  ) then
    raise exception 'assigned user must be an active picker' using errcode = '22023';
  end if;

  for v_item in
    select x.product_id, x.location_id, x.quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, location_id uuid, quantity numeric)
  loop
    if v_item.product_id is null or v_item.location_id is null or v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'each item requires product, location, and positive quantity' using errcode = '22023';
    end if;
    if not exists (select 1 from public.products p where p.id = v_item.product_id and p.is_active) then
      raise exception 'active product not found' using errcode = '22023';
    end if;
    if not exists (
      select 1 from public.warehouse_locations l join public.warehouses w on w.id = l.warehouse_id
      where l.id = v_item.location_id and l.is_active and w.is_active
    ) then
      raise exception 'active warehouse location not found' using errcode = '22023';
    end if;
  end loop;

  if (select count(*) from jsonb_to_recordset(p_items) as x(product_id uuid, location_id uuid, quantity numeric))
    <> (select count(*) from (select distinct x.product_id from jsonb_to_recordset(p_items) as x(product_id uuid, location_id uuid, quantity numeric)) d) then
    raise exception 'an order cannot contain duplicate products' using errcode = '22023';
  end if;

  insert into public.orders(order_no, status) values (v_order_no, 'PENDING') returning id into v_order_id;
  v_status := case when p_assigned_to is null then 'PENDING' else 'ASSIGNED' end;
  insert into public.picking_tasks(order_id, creation_request_id, status, assigned_to)
  values (v_order_id, p_request_id, v_status, p_assigned_to) returning id into v_task_id;

  for v_item in
    select x.product_id, x.location_id, x.quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, location_id uuid, quantity numeric)
  loop
    insert into public.order_items(order_id, product_id, quantity)
    values (v_order_id, v_item.product_id, v_item.quantity) returning id into v_order_item_id;
    insert into public.picking_items(picking_task_id, order_item_id, product_id, location_id, required_quantity)
    values (v_task_id, v_order_item_id, v_item.product_id, v_item.location_id, v_item.quantity);
  end loop;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value)
  values (v_user_id, 'CREATE_PICKING_TASK', 'PICKING_TASK', v_task_id,
    jsonb_build_object('order_id', v_order_id, 'order_no', v_order_no, 'assigned_to', p_assigned_to));

  return query select v_task_id, v_order_id, v_status, true;
end;
$$;

create function public.assign_picking_task(p_task_id uuid, p_picker_id uuid)
returns table(task_id uuid, status text, assigned_to uuid, changed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_task public.picking_tasks%rowtype;
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to assign picking tasks' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_picker_id and p.is_active and p.role = 'PICKER') then
    raise exception 'assigned user must be an active picker' using errcode = '22023';
  end if;
  select * into v_task from public.picking_tasks pt where pt.id = p_task_id for update;
  if not found then raise exception 'picking task not found' using errcode = '22023'; end if;
  if v_task.status not in ('PENDING', 'ASSIGNED') then
    raise exception 'only waiting tasks can be assigned' using errcode = '22023';
  end if;
  if v_task.status = 'ASSIGNED' and v_task.assigned_to = p_picker_id then
    return query select p_task_id, v_task.status, v_task.assigned_to, false;
    return;
  end if;
  update public.picking_tasks set status = 'ASSIGNED', assigned_to = p_picker_id where id = p_task_id;
  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_value, new_value)
  values (v_user_id, 'ASSIGN_PICKING_TASK', 'PICKING_TASK', p_task_id,
    jsonb_build_object('assigned_to', v_task.assigned_to), jsonb_build_object('assigned_to', p_picker_id));
  return query select p_task_id, 'ASSIGNED'::text, p_picker_id, true;
end;
$$;

create function public.accept_picking_task(p_task_id uuid)
returns table(task_id uuid, status text, assigned_to uuid, started_at timestamptz, changed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_task public.picking_tasks%rowtype;
  v_started_at timestamptz := now();
begin
  if v_user_id is null or not private.has_active_role(array['PICKER']) then
    raise exception 'not authorized to accept picking tasks' using errcode = '42501';
  end if;
  select * into v_task from public.picking_tasks pt where pt.id = p_task_id for update;
  if not found then raise exception 'picking task not found' using errcode = '22023'; end if;
  if v_task.status = 'IN_PROGRESS' and v_task.assigned_to = v_user_id then
    return query select p_task_id, v_task.status, v_task.assigned_to, v_task.started_at, false;
    return;
  end if;
  if v_task.status not in ('PENDING', 'ASSIGNED') or (v_task.assigned_to is not null and v_task.assigned_to <> v_user_id) then
    raise exception 'task is not available to this picker' using errcode = '42501';
  end if;
  update public.picking_tasks
  set status = 'IN_PROGRESS', assigned_to = v_user_id, started_at = v_started_at
  where id = p_task_id;
  update public.orders set status = 'PICKING' where id = v_task.order_id;
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value)
  values (v_user_id, 'ACCEPT_PICKING_TASK', 'PICKING_TASK', p_task_id,
    jsonb_build_object('status', 'IN_PROGRESS', 'assigned_to', v_user_id));
  return query select p_task_id, 'IN_PROGRESS'::text, v_user_id, v_started_at, true;
end;
$$;

create function public.confirm_pick_item(
  p_request_id uuid,
  p_item_id uuid,
  p_location_code text,
  p_product_code text,
  p_quantity numeric
)
returns table(
  item_id uuid,
  task_id uuid,
  picked_quantity numeric,
  inventory_quantity numeric,
  task_status text,
  applied boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_item public.picking_items%rowtype;
  v_task public.picking_tasks%rowtype;
  v_location_code text;
  v_sku text;
  v_barcode text;
  v_inventory_quantity numeric(18,3);
  v_task_status text;
  v_now timestamptz := now();
begin
  select p.role into v_role from public.profiles p where p.id = v_user_id and p.is_active;
  if v_user_id is null or v_role is null or v_role not in ('ADMIN', 'WAREHOUSE_MANAGER', 'PICKER') then
    raise exception 'not authorized to confirm picking' using errcode = '42501';
  end if;
  if p_request_id is null or p_item_id is null then raise exception 'request and item ids are required' using errcode = '22023'; end if;
  if nullif(btrim(p_location_code), '') is null then raise exception 'location code is required' using errcode = '22023'; end if;
  if nullif(btrim(p_product_code), '') is null then raise exception 'product code is required' using errcode = '22023'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'quantity must be greater than zero' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.picking_items pi
    where pi.completion_request_id = p_request_id and pi.id <> p_item_id
  ) then
    raise exception 'request id was already used for another picking item' using errcode = '23505';
  end if;
  select pi.* into v_item from public.picking_items pi where pi.id = p_item_id for update;
  if not found then raise exception 'picking item not found' using errcode = '22023'; end if;
  select * into v_task from public.picking_tasks pt where pt.id = v_item.picking_task_id for update;

  if v_item.completion_request_id = p_request_id then
    select i.quantity into v_inventory_quantity from public.inventory i
    where i.product_id = v_item.product_id and i.location_id = v_item.location_id;
    return query select v_item.id, v_item.picking_task_id, v_item.picked_quantity,
      coalesce(v_inventory_quantity, 0), v_task.status, false;
    return;
  end if;
  if v_item.completed_at is not null then raise exception 'picking item is already completed' using errcode = '23505'; end if;
  if v_task.status <> 'IN_PROGRESS' then raise exception 'picking task is not in progress' using errcode = '22023'; end if;
  if v_role = 'PICKER' and v_task.assigned_to <> v_user_id then
    raise exception 'picking task is assigned to another picker' using errcode = '42501';
  end if;

  select l.location_code into v_location_code from public.warehouse_locations l where l.id = v_item.location_id;
  if btrim(p_location_code) <> v_location_code then raise exception 'wrong bin' using errcode = '22023'; end if;
  select p.sku, p.barcode into v_sku, v_barcode from public.products p where p.id = v_item.product_id and p.is_active;
  if not found or (btrim(p_product_code) <> v_sku and (v_barcode is null or btrim(p_product_code) <> v_barcode)) then
    raise exception 'wrong sku or barcode' using errcode = '22023';
  end if;
  if p_quantity <> v_item.required_quantity - v_item.picked_quantity then
    raise exception 'quantity must equal the remaining required quantity' using errcode = '22023';
  end if;

  select i.quantity into v_inventory_quantity from public.inventory i
  where i.product_id = v_item.product_id and i.location_id = v_item.location_id
  for update;
  if not found or v_inventory_quantity < p_quantity then raise exception 'insufficient stock' using errcode = '23514'; end if;

  update public.inventory set quantity = quantity - p_quantity, updated_at = v_now
  where product_id = v_item.product_id and location_id = v_item.location_id
  returning quantity into v_inventory_quantity;
  update public.picking_items
  set picked_quantity = required_quantity, completion_request_id = p_request_id, completed_at = v_now
  where id = v_item.id;
  insert into public.inventory_transactions(
    product_id, location_id, transaction_type, quantity, reference_type, reference_id, created_by, metadata
  ) values (
    v_item.product_id, v_item.location_id, 'PICK', -p_quantity, 'PICKING_ITEM', v_item.id, v_user_id,
    jsonb_build_object('picking_task_id', v_item.picking_task_id, 'request_id', p_request_id)
  );
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value, metadata)
  values (v_user_id, 'PICK', 'PICKING_ITEM', v_item.id,
    jsonb_build_object('picked_quantity', p_quantity, 'location_id', v_item.location_id),
    jsonb_build_object('picking_task_id', v_item.picking_task_id, 'request_id', p_request_id));

  if not exists (
    select 1 from public.picking_items pi
    where pi.picking_task_id = v_item.picking_task_id and pi.completed_at is null
  ) then
    update public.picking_tasks set status = 'COMPLETED', completed_at = v_now where id = v_item.picking_task_id;
    update public.orders set status = 'PICKED' where id = v_task.order_id;
    v_task_status := 'COMPLETED';
  else
    v_task_status := 'IN_PROGRESS';
  end if;

  return query select v_item.id, v_item.picking_task_id, v_item.required_quantity,
    v_inventory_quantity, v_task_status, true;
end;
$$;

create function public.get_picking_queue()
returns table(
  task_id uuid,
  order_id uuid,
  order_no text,
  status text,
  assigned_to uuid,
  created_at timestamptz,
  item_count bigint,
  completed_item_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select pt.id, pt.order_id, o.order_no, pt.status, pt.assigned_to, pt.created_at,
    count(pi.id), count(pi.completed_at)
  from public.picking_tasks pt
  join public.orders o on o.id = pt.order_id
  join public.picking_items pi on pi.picking_task_id = pt.id
  where (select auth.uid()) is not null
    and (
      private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
      or (
        private.has_active_role(array['PICKER'])
        and (pt.status = 'PENDING' or pt.assigned_to = (select auth.uid()))
      )
    )
  group by pt.id, o.id
  order by
    case pt.status when 'IN_PROGRESS' then 1 when 'ASSIGNED' then 2 when 'PENDING' then 3 when 'COMPLETED' then 4 else 5 end,
    pt.created_at;
$$;

revoke all on function public.create_picking_task(uuid, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.assign_picking_task(uuid, uuid) from public, anon, authenticated;
revoke all on function public.accept_picking_task(uuid) from public, anon, authenticated;
revoke all on function public.confirm_pick_item(uuid, uuid, text, text, numeric) from public, anon, authenticated;
revoke all on function public.get_picking_queue() from public, anon, authenticated;

grant execute on function public.create_picking_task(uuid, text, jsonb, uuid) to authenticated;
grant execute on function public.assign_picking_task(uuid, uuid) to authenticated;
grant execute on function public.accept_picking_task(uuid) to authenticated;
grant execute on function public.confirm_pick_item(uuid, uuid, text, text, numeric) to authenticated;
grant execute on function public.get_picking_queue() to authenticated;

comment on table public.picking_tasks is 'Picking workflow state. Client mutations are prohibited; controlled RPCs enforce assignment and transitions.';
comment on function public.confirm_pick_item(uuid, uuid, text, text, numeric) is 'Atomically validates bin/SKU/quantity, deducts stock, writes immutable ledger and audit, and advances task status.';
