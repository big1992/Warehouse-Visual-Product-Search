create table public.packing_tasks (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  creation_request_id uuid not null unique,
  status text not null default 'PENDING',
  assigned_to uuid references auth.users(id),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint packing_tasks_order_key unique (order_id),
  constraint packing_tasks_status_check check (status in ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  constraint packing_tasks_time_shape check (
    (status in ('PENDING', 'ASSIGNED') and started_at is null and completed_at is null)
    or (status = 'IN_PROGRESS' and started_at is not null and completed_at is null)
    or (status = 'COMPLETED' and started_at is not null and completed_at is not null)
    or status = 'CANCELLED'
  ),
  constraint packing_tasks_assignment_shape check (status = 'PENDING' or assigned_to is not null)
);

create index packing_tasks_assigned_status_created_idx
on public.packing_tasks(assigned_to, status, created_at desc)
where assigned_to is not null;
create index packing_tasks_pending_created_idx
on public.packing_tasks(created_at)
where status = 'PENDING';

create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  packing_task_id uuid not null references public.packing_tasks(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id),
  product_id uuid not null references public.products(id),
  required_quantity numeric(18,3) not null,
  packed_quantity numeric(18,3) not null default 0,
  completion_request_id uuid unique,
  completed_at timestamptz,
  constraint packing_items_required_positive check (required_quantity > 0),
  constraint packing_items_packed_range check (packed_quantity between 0 and required_quantity),
  constraint packing_items_completion_shape check (
    (packed_quantity < required_quantity and completed_at is null and completion_request_id is null)
    or (packed_quantity = required_quantity and completed_at is not null and completion_request_id is not null)
  ),
  constraint packing_items_task_order_item_key unique (packing_task_id, order_item_id)
);

create index packing_items_task_completed_idx
on public.packing_items(packing_task_id, completed_at, id);
create index packing_items_order_item_id_idx on public.packing_items(order_item_id);
create index packing_items_product_id_idx on public.packing_items(product_id);

alter table public.packing_tasks enable row level security;
alter table public.packing_items enable row level security;

revoke all on table public.packing_tasks, public.packing_items from anon, authenticated;
grant select on table public.packing_tasks, public.packing_items to authenticated;

drop policy "Authorized users can read relevant orders" on public.orders;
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
  or (
    (select private.has_active_role(array['PACKER']))
    and exists (
      select 1 from public.packing_tasks pt
      where pt.order_id = orders.id and pt.assigned_to = (select auth.uid())
    )
  )
);

drop policy "Authorized users can read relevant order items" on public.order_items;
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
  or (
    (select private.has_active_role(array['PACKER']))
    and exists (
      select 1 from public.packing_tasks pt
      where pt.order_id = order_items.order_id and pt.assigned_to = (select auth.uid())
    )
  )
);

create policy "Authorized users can read relevant packing tasks"
on public.packing_tasks for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PACKER']))
    and assigned_to = (select auth.uid())
  )
);

create policy "Authorized users can read relevant packing items"
on public.packing_items for select to authenticated
using (
  (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
  or (
    (select private.has_active_role(array['PACKER']))
    and exists (
      select 1 from public.packing_tasks pt
      where pt.id = packing_items.packing_task_id and pt.assigned_to = (select auth.uid())
    )
  )
);

drop policy "Users can read own profile or managers can read pickers" on public.profiles;
create policy "Users can read own profile or managers can read operators"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (
    (select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
    and role in ('PICKER', 'PACKER')
    and is_active
  )
);

create function public.create_packing_task(
  p_request_id uuid,
  p_order_id uuid,
  p_assigned_to uuid default null
)
returns table(task_id uuid, order_id uuid, status text, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_task_id uuid;
  v_order_id uuid;
  v_status text;
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to create packing tasks' using errcode = '42501';
  end if;
  if p_request_id is null or p_order_id is null then
    raise exception 'request and order ids are required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select pt.id, pt.order_id, pt.status into v_task_id, v_order_id, v_status
  from public.packing_tasks pt where pt.creation_request_id = p_request_id;
  if found then
    if v_order_id <> p_order_id then
      raise exception 'request id was already used for another order' using errcode = '23505';
    end if;
    return query select v_task_id, v_order_id, v_status, false;
    return;
  end if;

  perform 1 from public.orders o where o.id = p_order_id and o.status = 'PICKED' for update;
  if not found then
    raise exception 'only PICKED orders can enter packing' using errcode = '22023';
  end if;
  if not exists (select 1 from public.order_items oi where oi.order_id = p_order_id) then
    raise exception 'order has no items' using errcode = '22023';
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.profiles p where p.id = p_assigned_to and p.is_active and p.role = 'PACKER'
  ) then
    raise exception 'assigned user must be an active packer' using errcode = '22023';
  end if;

  v_status := case when p_assigned_to is null then 'PENDING' else 'ASSIGNED' end;
  insert into public.packing_tasks(order_id, creation_request_id, status, assigned_to)
  values (p_order_id, p_request_id, v_status, p_assigned_to)
  returning id into v_task_id;

  insert into public.packing_items(packing_task_id, order_item_id, product_id, required_quantity)
  select v_task_id, oi.id, oi.product_id, oi.quantity
  from public.order_items oi
  where oi.order_id = p_order_id;

  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value)
  values (v_user_id, 'CREATE_PACKING_TASK', 'PACKING_TASK', v_task_id,
    jsonb_build_object('order_id', p_order_id, 'assigned_to', p_assigned_to));

  return query select v_task_id, p_order_id, v_status, true;
end;
$$;

create function public.assign_packing_task(p_task_id uuid, p_packer_id uuid)
returns table(task_id uuid, status text, assigned_to uuid, changed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_task public.packing_tasks%rowtype;
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']) then
    raise exception 'not authorized to assign packing tasks' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_packer_id and p.is_active and p.role = 'PACKER') then
    raise exception 'assigned user must be an active packer' using errcode = '22023';
  end if;
  select * into v_task from public.packing_tasks pt where pt.id = p_task_id for update;
  if not found then raise exception 'packing task not found' using errcode = '22023'; end if;
  if v_task.status not in ('PENDING', 'ASSIGNED') then
    raise exception 'only waiting tasks can be assigned' using errcode = '22023';
  end if;
  if v_task.status = 'ASSIGNED' and v_task.assigned_to = p_packer_id then
    return query select p_task_id, v_task.status, v_task.assigned_to, false;
    return;
  end if;
  update public.packing_tasks set status = 'ASSIGNED', assigned_to = p_packer_id where id = p_task_id;
  insert into public.audit_logs(user_id, action, entity_type, entity_id, old_value, new_value)
  values (v_user_id, 'ASSIGN_PACKING_TASK', 'PACKING_TASK', p_task_id,
    jsonb_build_object('assigned_to', v_task.assigned_to), jsonb_build_object('assigned_to', p_packer_id));
  return query select p_task_id, 'ASSIGNED'::text, p_packer_id, true;
end;
$$;

create function public.accept_packing_task(p_task_id uuid, p_order_no text)
returns table(task_id uuid, status text, assigned_to uuid, started_at timestamptz, changed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_task public.packing_tasks%rowtype;
  v_order_no text;
  v_started_at timestamptz := now();
begin
  if v_user_id is null or not private.has_active_role(array['PACKER']) then
    raise exception 'not authorized to accept packing tasks' using errcode = '42501';
  end if;
  if nullif(btrim(p_order_no), '') is null then
    raise exception 'order number is required' using errcode = '22023';
  end if;
  select * into v_task from public.packing_tasks pt where pt.id = p_task_id for update;
  if not found then raise exception 'packing task not found' using errcode = '22023'; end if;
  select o.order_no into v_order_no from public.orders o where o.id = v_task.order_id;
  if btrim(p_order_no) <> v_order_no then raise exception 'wrong order number' using errcode = '22023'; end if;
  if v_task.status = 'IN_PROGRESS' and v_task.assigned_to = v_user_id then
    return query select p_task_id, v_task.status, v_task.assigned_to, v_task.started_at, false;
    return;
  end if;
  if v_task.status not in ('PENDING', 'ASSIGNED') or (v_task.assigned_to is not null and v_task.assigned_to <> v_user_id) then
    raise exception 'task is not available to this packer' using errcode = '42501';
  end if;
  update public.packing_tasks
  set status = 'IN_PROGRESS', assigned_to = v_user_id, started_at = v_started_at
  where id = p_task_id;
  update public.orders set status = 'PACKING' where id = v_task.order_id;
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value)
  values (v_user_id, 'ACCEPT_PACKING_TASK', 'PACKING_TASK', p_task_id,
    jsonb_build_object('status', 'IN_PROGRESS', 'assigned_to', v_user_id));
  return query select p_task_id, 'IN_PROGRESS'::text, v_user_id, v_started_at, true;
end;
$$;

create function public.confirm_pack_item(
  p_request_id uuid,
  p_item_id uuid,
  p_product_code text,
  p_quantity numeric
)
returns table(item_id uuid, task_id uuid, packed_quantity numeric, task_status text, applied boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_item public.packing_items%rowtype;
  v_task public.packing_tasks%rowtype;
  v_sku text;
  v_barcode text;
  v_task_status text;
  v_now timestamptz := now();
begin
  select p.role into v_role from public.profiles p where p.id = v_user_id and p.is_active;
  if v_user_id is null or v_role is null or v_role not in ('ADMIN', 'WAREHOUSE_MANAGER', 'PACKER') then
    raise exception 'not authorized to confirm packing' using errcode = '42501';
  end if;
  if p_request_id is null or p_item_id is null then raise exception 'request and item ids are required' using errcode = '22023'; end if;
  if nullif(btrim(p_product_code), '') is null then raise exception 'product code is required' using errcode = '22023'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'quantity must be greater than zero' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.packing_items pi
    where pi.completion_request_id = p_request_id and pi.id <> p_item_id
  ) then
    raise exception 'request id was already used for another packing item' using errcode = '23505';
  end if;
  select pi.* into v_item from public.packing_items pi where pi.id = p_item_id for update;
  if not found then raise exception 'packing item not found' using errcode = '22023'; end if;
  select * into v_task from public.packing_tasks pt where pt.id = v_item.packing_task_id for update;

  if v_item.completion_request_id = p_request_id then
    return query select v_item.id, v_item.packing_task_id, v_item.packed_quantity, v_task.status, false;
    return;
  end if;
  if v_item.completed_at is not null then raise exception 'packing item is already completed' using errcode = '23505'; end if;
  if v_task.status <> 'IN_PROGRESS' then raise exception 'packing task is not in progress' using errcode = '22023'; end if;
  if v_role = 'PACKER' and v_task.assigned_to <> v_user_id then
    raise exception 'packing task is assigned to another packer' using errcode = '42501';
  end if;

  select p.sku, p.barcode into v_sku, v_barcode from public.products p where p.id = v_item.product_id and p.is_active;
  if not found or (btrim(p_product_code) <> v_sku and (v_barcode is null or btrim(p_product_code) <> v_barcode)) then
    raise exception 'wrong sku or barcode' using errcode = '22023';
  end if;
  if p_quantity <> v_item.required_quantity - v_item.packed_quantity then
    raise exception 'quantity must equal the remaining required quantity' using errcode = '22023';
  end if;

  update public.packing_items
  set packed_quantity = required_quantity, completion_request_id = p_request_id, completed_at = v_now
  where id = v_item.id;
  insert into public.audit_logs(user_id, action, entity_type, entity_id, new_value, metadata)
  values (v_user_id, 'PACK', 'PACKING_ITEM', v_item.id,
    jsonb_build_object('packed_quantity', p_quantity, 'product_id', v_item.product_id),
    jsonb_build_object('packing_task_id', v_item.packing_task_id, 'request_id', p_request_id));

  if not exists (
    select 1 from public.packing_items pi
    where pi.packing_task_id = v_item.packing_task_id and pi.completed_at is null
  ) then
    update public.packing_tasks set status = 'COMPLETED', completed_at = v_now where id = v_item.packing_task_id;
    update public.orders set status = 'PACKED' where id = v_task.order_id;
    v_task_status := 'COMPLETED';
  else
    v_task_status := 'IN_PROGRESS';
  end if;

  return query select v_item.id, v_item.packing_task_id, v_item.required_quantity, v_task_status, true;
end;
$$;

create function public.get_packing_queue()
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
  from public.packing_tasks pt
  join public.orders o on o.id = pt.order_id
  join public.packing_items pi on pi.packing_task_id = pt.id
  where (select auth.uid()) is not null
    and (
      private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
      or (
        private.has_active_role(array['PACKER'])
        and (pt.status = 'PENDING' or pt.assigned_to = (select auth.uid()))
      )
    )
  group by pt.id, o.id
  order by
    case pt.status when 'IN_PROGRESS' then 1 when 'ASSIGNED' then 2 when 'PENDING' then 3 when 'COMPLETED' then 4 else 5 end,
    pt.created_at;
$$;

revoke all on function public.create_packing_task(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.assign_packing_task(uuid, uuid) from public, anon, authenticated;
revoke all on function public.accept_packing_task(uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_pack_item(uuid, uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.get_packing_queue() from public, anon, authenticated;

grant execute on function public.create_packing_task(uuid, uuid, uuid) to authenticated;
grant execute on function public.assign_packing_task(uuid, uuid) to authenticated;
grant execute on function public.accept_packing_task(uuid, text) to authenticated;
grant execute on function public.confirm_pack_item(uuid, uuid, text, numeric) to authenticated;
grant execute on function public.get_packing_queue() to authenticated;

comment on table public.packing_tasks is 'Packing workflow state. Client mutations are prohibited; controlled RPCs enforce order scan, assignment, and transitions.';
comment on function public.confirm_pack_item(uuid, uuid, text, numeric) is 'Validates SKU and exact remaining quantity, writes immutable audit, and advances packing without a second inventory deduction.';
