create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint warehouses_code_not_blank check (btrim(code) <> ''),
  constraint warehouses_name_not_blank check (btrim(name) <> '')
);

create table public.warehouse_locations (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id),
  zone text,
  rack text,
  shelf text,
  bin text,
  location_code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint warehouse_locations_code_not_blank check (btrim(location_code) <> ''),
  constraint warehouse_locations_warehouse_code_key unique (warehouse_id, location_code)
);

create index warehouse_locations_warehouse_id_idx on public.warehouse_locations(warehouse_id);

create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  location_id uuid not null references public.warehouse_locations(id),
  quantity numeric(18,3) not null default 0,
  updated_at timestamptz not null default now(),
  constraint inventory_product_location_key unique (product_id, location_id),
  constraint inventory_non_negative check (quantity >= 0)
);

create index inventory_location_id_idx on public.inventory(location_id);

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  location_id uuid references public.warehouse_locations(id),
  transaction_type text not null,
  quantity numeric(18,3) not null,
  reference_type text,
  reference_id uuid,
  created_by uuid references auth.users(id),
  metadata jsonb,
  created_at timestamptz not null default now(),
  constraint inventory_transactions_type_check check (
    transaction_type in ('RECEIVE', 'PICK', 'PACK', 'RETURN', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUST_IN', 'ADJUST_OUT', 'DAMAGED')
  ),
  constraint inventory_transactions_quantity_not_zero check (quantity <> 0),
  constraint inventory_transactions_sign_check check (
    (transaction_type in ('RECEIVE', 'RETURN', 'TRANSFER_IN', 'ADJUST_IN') and quantity > 0)
    or (transaction_type in ('PICK', 'PACK', 'TRANSFER_OUT', 'ADJUST_OUT', 'DAMAGED') and quantity < 0)
  )
);

create index inventory_tx_product_created_idx
on public.inventory_transactions(product_id, created_at desc);

create index inventory_tx_location_created_idx
on public.inventory_transactions(location_id, created_at desc);

create index inventory_tx_reference_idx
on public.inventory_transactions(reference_type, reference_id);

create unique index inventory_tx_idempotency_idx
on public.inventory_transactions(reference_type, reference_id, transaction_type, location_id)
where reference_id is not null;

create function private.prevent_inventory_ledger_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'inventory ledger is immutable' using errcode = '55000';
end;
$$;

revoke all on function private.prevent_inventory_ledger_mutation() from public, anon, authenticated;

create trigger inventory_transactions_immutable
before update or delete on public.inventory_transactions
for each row execute function private.prevent_inventory_ledger_mutation();

alter table public.warehouses enable row level security;
alter table public.warehouse_locations enable row level security;
alter table public.inventory enable row level security;
alter table public.inventory_transactions enable row level security;

revoke all on table public.warehouses from anon, authenticated;
revoke all on table public.warehouse_locations from anon, authenticated;
revoke all on table public.inventory from anon, authenticated;
revoke all on table public.inventory_transactions from anon, authenticated;

grant select on table public.warehouses, public.warehouse_locations, public.inventory, public.inventory_transactions to authenticated;
grant insert (id, code, name, is_active), update (code, name, is_active) on table public.warehouses to authenticated;
grant insert (id, warehouse_id, zone, rack, shelf, bin, location_code, is_active),
  update (zone, rack, shelf, bin, location_code, is_active)
  on table public.warehouse_locations to authenticated;

create policy "Active users can read warehouses"
on public.warehouses for select to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER'])));

create policy "Managers can create warehouses"
on public.warehouses for insert to authenticated
with check ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])));

create policy "Managers can update warehouses"
on public.warehouses for update to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])))
with check ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])));

create policy "Active users can read warehouse locations"
on public.warehouse_locations for select to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER'])));

create policy "Managers can create warehouse locations"
on public.warehouse_locations for insert to authenticated
with check ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])));

create policy "Managers can update warehouse locations"
on public.warehouse_locations for update to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])))
with check ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])));

create policy "Active users can read inventory"
on public.inventory for select to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER'])));

create policy "Active users can read inventory ledger"
on public.inventory_transactions for select to authenticated
using ((select private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER'])));

create function public.receive_stock(
  p_product_id uuid,
  p_location_id uuid,
  p_quantity numeric,
  p_request_id uuid,
  p_note text default null
)
returns table(product_id uuid, location_id uuid, quantity numeric, applied boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_quantity numeric(18,3);
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY']) then
    raise exception 'not authorized to receive stock' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'quantity must be greater than zero' using errcode = '22023';
  end if;
  if p_request_id is null then
    raise exception 'request id is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.inventory_transactions
    where reference_type = 'RECEIVE' and reference_id = p_request_id
  ) then
    select i.quantity into v_quantity from public.inventory i
    where i.product_id = p_product_id and i.location_id = p_location_id;
    return query select p_product_id, p_location_id, coalesce(v_quantity, 0), false;
    return;
  end if;

  if not exists (select 1 from public.products where id = p_product_id and is_active) then
    raise exception 'active product not found' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.warehouse_locations l
    join public.warehouses w on w.id = l.warehouse_id
    where l.id = p_location_id and l.is_active and w.is_active
  ) then
    raise exception 'active warehouse location not found' using errcode = '22023';
  end if;

  insert into public.inventory(product_id, location_id, quantity)
  values (p_product_id, p_location_id, p_quantity)
  on conflict on constraint inventory_product_location_key do update
  set quantity = public.inventory.quantity + excluded.quantity,
      updated_at = now()
  returning public.inventory.quantity into v_quantity;

  insert into public.inventory_transactions(
    product_id, location_id, transaction_type, quantity, reference_type, reference_id, created_by, metadata
  ) values (
    p_product_id, p_location_id, 'RECEIVE', p_quantity, 'RECEIVE', p_request_id, v_user_id,
    jsonb_build_object('note', nullif(btrim(p_note), ''))
  );

  return query select p_product_id, p_location_id, v_quantity, true;
end;
$$;

create function public.adjust_stock(
  p_product_id uuid,
  p_location_id uuid,
  p_quantity_delta numeric,
  p_request_id uuid,
  p_note text
)
returns table(product_id uuid, location_id uuid, quantity numeric, applied boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_quantity numeric(18,3);
  v_transaction_type text;
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY']) then
    raise exception 'not authorized to adjust stock' using errcode = '42501';
  end if;
  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'adjustment must not be zero' using errcode = '22023';
  end if;
  if p_request_id is null then
    raise exception 'request id is required' using errcode = '22023';
  end if;
  if nullif(btrim(p_note), '') is null then
    raise exception 'adjustment note is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.inventory_transactions
    where reference_type = 'ADJUSTMENT' and reference_id = p_request_id
  ) then
    select i.quantity into v_quantity from public.inventory i
    where i.product_id = p_product_id and i.location_id = p_location_id;
    return query select p_product_id, p_location_id, coalesce(v_quantity, 0), false;
    return;
  end if;

  if not exists (select 1 from public.products where id = p_product_id and is_active) then
    raise exception 'active product not found' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.warehouse_locations l
    join public.warehouses w on w.id = l.warehouse_id
    where l.id = p_location_id and l.is_active and w.is_active
  ) then
    raise exception 'active warehouse location not found' using errcode = '22023';
  end if;

  insert into public.inventory(product_id, location_id, quantity)
  values (p_product_id, p_location_id, 0)
  on conflict on constraint inventory_product_location_key do nothing;

  select i.quantity into v_quantity
  from public.inventory i
  where i.product_id = p_product_id and i.location_id = p_location_id
  for update;

  if v_quantity + p_quantity_delta < 0 then
    raise exception 'insufficient stock' using errcode = '23514';
  end if;

  update public.inventory
  set quantity = public.inventory.quantity + p_quantity_delta, updated_at = now()
  where public.inventory.product_id = p_product_id and public.inventory.location_id = p_location_id
  returning public.inventory.quantity into v_quantity;

  v_transaction_type := case when p_quantity_delta > 0 then 'ADJUST_IN' else 'ADJUST_OUT' end;
  insert into public.inventory_transactions(
    product_id, location_id, transaction_type, quantity, reference_type, reference_id, created_by, metadata
  ) values (
    p_product_id, p_location_id, v_transaction_type, p_quantity_delta, 'ADJUSTMENT', p_request_id, v_user_id,
    jsonb_build_object('note', btrim(p_note))
  );

  return query select p_product_id, p_location_id, v_quantity, true;
end;
$$;

create function public.transfer_stock(
  p_product_id uuid,
  p_source_location_id uuid,
  p_destination_location_id uuid,
  p_quantity numeric,
  p_request_id uuid,
  p_note text default null
)
returns table(
  product_id uuid,
  source_location_id uuid,
  destination_location_id uuid,
  source_quantity numeric,
  destination_quantity numeric,
  applied boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_source_quantity numeric(18,3);
  v_destination_quantity numeric(18,3);
begin
  if v_user_id is null or not private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY']) then
    raise exception 'not authorized to transfer stock' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'quantity must be greater than zero' using errcode = '22023';
  end if;
  if p_request_id is null then
    raise exception 'request id is required' using errcode = '22023';
  end if;
  if p_source_location_id = p_destination_location_id then
    raise exception 'source and destination must differ' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  if exists (
    select 1 from public.inventory_transactions
    where reference_type = 'TRANSFER' and reference_id = p_request_id
  ) then
    select i.quantity into v_source_quantity from public.inventory i
    where i.product_id = p_product_id and i.location_id = p_source_location_id;
    select i.quantity into v_destination_quantity from public.inventory i
    where i.product_id = p_product_id and i.location_id = p_destination_location_id;
    return query select p_product_id, p_source_location_id, p_destination_location_id,
      coalesce(v_source_quantity, 0), coalesce(v_destination_quantity, 0), false;
    return;
  end if;

  if not exists (select 1 from public.products where id = p_product_id and is_active) then
    raise exception 'active product not found' using errcode = '22023';
  end if;
  if 2 <> (
    select count(*) from public.warehouse_locations l
    join public.warehouses w on w.id = l.warehouse_id
    where l.id in (p_source_location_id, p_destination_location_id) and l.is_active and w.is_active
  ) then
    raise exception 'active warehouse location not found' using errcode = '22023';
  end if;

  insert into public.inventory(product_id, location_id, quantity)
  select p_product_id, location_id, 0
  from unnest(array[p_source_location_id, p_destination_location_id]) as location_id
  order by location_id
  on conflict on constraint inventory_product_location_key do nothing;

  perform 1
  from public.inventory i
  where i.product_id = p_product_id
    and i.location_id in (p_source_location_id, p_destination_location_id)
  order by i.location_id
  for update;

  select i.quantity into v_source_quantity from public.inventory i
  where i.product_id = p_product_id and i.location_id = p_source_location_id;
  if v_source_quantity < p_quantity then
    raise exception 'insufficient stock' using errcode = '23514';
  end if;

  update public.inventory
  set quantity = public.inventory.quantity - p_quantity, updated_at = now()
  where public.inventory.product_id = p_product_id and public.inventory.location_id = p_source_location_id
  returning public.inventory.quantity into v_source_quantity;

  update public.inventory
  set quantity = public.inventory.quantity + p_quantity, updated_at = now()
  where public.inventory.product_id = p_product_id and public.inventory.location_id = p_destination_location_id
  returning public.inventory.quantity into v_destination_quantity;

  insert into public.inventory_transactions(
    product_id, location_id, transaction_type, quantity, reference_type, reference_id, created_by, metadata
  ) values
    (p_product_id, p_source_location_id, 'TRANSFER_OUT', -p_quantity, 'TRANSFER', p_request_id, v_user_id,
      jsonb_build_object('counterpart_location_id', p_destination_location_id, 'note', nullif(btrim(p_note), ''))),
    (p_product_id, p_destination_location_id, 'TRANSFER_IN', p_quantity, 'TRANSFER', p_request_id, v_user_id,
      jsonb_build_object('counterpart_location_id', p_source_location_id, 'note', nullif(btrim(p_note), '')));

  return query select p_product_id, p_source_location_id, p_destination_location_id,
    v_source_quantity, v_destination_quantity, true;
end;
$$;

revoke all on function public.receive_stock(uuid, uuid, numeric, uuid, text) from public, anon, authenticated;
revoke all on function public.adjust_stock(uuid, uuid, numeric, uuid, text) from public, anon, authenticated;
revoke all on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text) from public, anon, authenticated;

grant execute on function public.receive_stock(uuid, uuid, numeric, uuid, text) to authenticated;
grant execute on function public.adjust_stock(uuid, uuid, numeric, uuid, text) to authenticated;
grant execute on function public.transfer_stock(uuid, uuid, uuid, numeric, uuid, text) to authenticated;

comment on table public.inventory is 'Current stock balance. Client writes are prohibited; mutations use controlled RPCs.';
comment on table public.inventory_transactions is 'Immutable signed stock ledger written only by controlled RPCs.';
