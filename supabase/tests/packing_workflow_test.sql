begin;

create extension if not exists pgtap with schema extensions;
select plan(45);

select has_table('public', 'packing_tasks', 'packing tasks table exists');
select has_table('public', 'packing_items', 'packing items table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.packing_tasks'::regclass), 'packing tasks have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.packing_items'::regclass), 'packing items have RLS enabled');
select has_index('public', 'packing_tasks', 'packing_tasks_assigned_status_created_idx', 'assigned packing queue index exists');
select has_index('public', 'packing_items', 'packing_items_task_completed_idx', 'packing progress index exists');
select ok(not has_table_privilege('authenticated', 'public.packing_tasks', 'INSERT'), 'authenticated cannot insert packing tasks directly');
select ok(not has_table_privilege('authenticated', 'public.audit_logs', 'INSERT'), 'authenticated cannot insert packing audit directly');
select ok(not has_function_privilege('anon', 'public.create_packing_task(uuid,uuid,uuid)', 'EXECUTE'), 'anonymous cannot create packing tasks');
select ok(not has_function_privilege('anon', 'public.confirm_pack_item(uuid,uuid,text,numeric)', 'EXECUTE'), 'anonymous cannot confirm packing');

insert into auth.users (id, email) values
  ('71000000-0000-4000-8000-000000000001', 'pack-manager@example.test'),
  ('71000000-0000-4000-8000-000000000002', 'packer-one@example.test'),
  ('71000000-0000-4000-8000-000000000003', 'packer-two@example.test'),
  ('71000000-0000-4000-8000-000000000004', 'pack-viewer@example.test'),
  ('71000000-0000-4000-8000-000000000005', 'pack-inactive@example.test');
update public.profiles set role = 'WAREHOUSE_MANAGER' where id = '71000000-0000-4000-8000-000000000001';
update public.profiles set role = 'PACKER' where id in ('71000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000003', '71000000-0000-4000-8000-000000000005');
update public.profiles set is_active = false where id = '71000000-0000-4000-8000-000000000005';

insert into public.products (id, sku, barcode, name) values
  ('72000000-0000-4000-8000-000000000001', 'PACK-A', '8857000000001', 'Pack product A'),
  ('72000000-0000-4000-8000-000000000002', 'PACK-B', '8857000000002', 'Pack product B');
insert into public.warehouses (id, code, name) values ('73000000-0000-4000-8000-000000000001', 'PACK-WH', 'Packing warehouse');
insert into public.warehouse_locations (id, warehouse_id, location_code) values
  ('74000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000001', 'PACK-01');
insert into public.inventory(product_id, location_id, quantity) values
  ('72000000-0000-4000-8000-000000000001', '74000000-0000-4000-8000-000000000001', 8);
insert into public.orders (id, order_no, status) values
  ('75000000-0000-4000-8000-000000000001', 'ORDER-NOT-PICKED', 'PENDING'),
  ('75000000-0000-4000-8000-000000000002', 'ORDER-PACK-001', 'PICKED'),
  ('75000000-0000-4000-8000-000000000003', 'ORDER-PACK-002', 'PICKED');
insert into public.order_items (id, order_id, product_id, quantity) values
  ('76000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000001', 1),
  ('76000000-0000-4000-8000-000000000002', '75000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000001', 3),
  ('76000000-0000-4000-8000-000000000003', '75000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000002', 1),
  ('76000000-0000-4000-8000-000000000004', '75000000-0000-4000-8000-000000000003', '72000000-0000-4000-8000-000000000001', 2);

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select * from public.create_packing_task('77000000-0000-4000-8000-000000000099', '75000000-0000-4000-8000-000000000001', null)$$,
  '22023', 'only PICKED orders can enter packing', 'non-picked orders cannot enter packing'
);
select results_eq(
  $$select status, created from public.create_packing_task('77000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000002')$$,
  $$values ('ASSIGNED'::text, true)$$,
  'manager creates an assigned packing task from a picked order'
);
select results_eq(
  $$select status, created from public.create_packing_task('77000000-0000-4000-8000-000000000001', '75000000-0000-4000-8000-000000000002', null)$$,
  $$values ('ASSIGNED'::text, false)$$,
  'packing creation retry is idempotent'
);
reset role;
select results_eq($$select count(*) from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'idempotent creation has one task');
select results_eq($$select count(*) from public.packing_items where packing_task_id = (select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001')$$, array[2::bigint], 'packing task copies all order items');
select results_eq($$select count(*) from public.audit_logs where action = 'CREATE_PACKING_TASK'$$, array[1::bigint], 'packing task creation is audited once');
do $$
begin
  perform set_config('test.pack_item_b', (select id::text from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000003'), true);
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000001';
select results_eq(
  $$select status, created from public.create_packing_task('77000000-0000-4000-8000-000000000002', '75000000-0000-4000-8000-000000000003', null)$$,
  $$values ('PENDING'::text, true)$$,
  'manager creates an unassigned packing task'
);
select results_eq($$select count(*) from public.get_packing_queue()$$, array[2::bigint], 'manager queue includes all packing tasks');
select throws_ok(
  $$select * from public.assign_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000002'), '71000000-0000-4000-8000-000000000005')$$,
  '22023', 'assigned user must be an active packer', 'inactive packer cannot be assigned'
);
select results_eq(
  $$select status, assigned_to, changed from public.assign_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000002'), '71000000-0000-4000-8000-000000000003')$$,
  $$values ('ASSIGNED'::text, '71000000-0000-4000-8000-000000000003'::uuid, true)$$,
  'manager assigns a waiting task to an active packer'
);
select results_eq(
  $$select changed from public.assign_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000002'), '71000000-0000-4000-8000-000000000003')$$,
  $$values (false)$$,
  'same packing assignment retry is idempotent'
);

set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000002';
select results_eq($$select count(*) from public.get_packing_queue()$$, array[1::bigint], 'packer queue includes only available own work');
select throws_ok(
  $$select * from public.accept_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001'), 'ORDER-WRONG')$$,
  '22023', 'wrong order number', 'wrong order scan is rejected'
);
select results_eq(
  $$select status, changed from public.accept_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001'), 'ORDER-PACK-001')$$,
  $$values ('IN_PROGRESS'::text, true)$$,
  'assigned packer scans and accepts the correct order'
);
select results_eq(
  $$select status, changed from public.accept_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001'), 'ORDER-PACK-001')$$,
  $$values ('IN_PROGRESS'::text, false)$$,
  'accept packing retry is idempotent'
);
select throws_ok(
  $$select * from public.confirm_pack_item('78000000-0000-4000-8000-000000000001', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000002'), 'PACK-B', 3)$$,
  '22023', 'wrong sku or barcode', 'wrong SKU is rejected'
);
select throws_ok(
  $$select * from public.confirm_pack_item('78000000-0000-4000-8000-000000000001', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000002'), 'PACK-A', 2)$$,
  '22023', 'quantity must equal the remaining required quantity', 'wrong packed quantity is rejected'
);
reset role;
select results_eq($$select count(*) from public.audit_logs where action = 'PACK'$$, array[0::bigint], 'validation failures do not create pack audit');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000002';
select results_eq(
  $$select packed_quantity, task_status, applied from public.confirm_pack_item('78000000-0000-4000-8000-000000000001', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000002'), '8857000000001', 3)$$,
  $$values (3.000::numeric, 'IN_PROGRESS'::text, true)$$,
  'correct Barcode and quantity confirm a packing item'
);
select results_eq(
  $$select applied from public.confirm_pack_item('78000000-0000-4000-8000-000000000001', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000002'), 'PACK-A', 3)$$,
  $$values (false)$$,
  'packing confirmation retry is idempotent'
);
reset role;
select results_eq($$select count(*) from public.audit_logs where action = 'PACK' and entity_id = (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000002')$$, array[1::bigint], 'pack confirmation is audited once');
select results_eq($$select count(*) from public.inventory_transactions where transaction_type = 'PACK' and reference_type = 'PACKING_ITEM'$$, array[0::bigint], 'packing does not double-deduct inventory with a PACK ledger');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select * from public.confirm_pack_item('78000000-0000-4000-8000-000000000001', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000003'), 'PACK-B', 1)$$,
  '23505', 'request id was already used for another packing item', 'request UUID cannot be reused for another item'
);
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.confirm_pack_item('78000000-0000-4000-8000-000000000002', current_setting('test.pack_item_b')::uuid, 'PACK-B', 1)$$,
  '42501', 'packing task is assigned to another packer', 'another packer cannot confirm the assigned task'
);
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000002';
select results_eq(
  $$select task_status, applied from public.confirm_pack_item('78000000-0000-4000-8000-000000000003', (select id from public.packing_items where order_item_id = '76000000-0000-4000-8000-000000000003'), 'PACK-B', 1)$$,
  $$values ('COMPLETED'::text, true)$$,
  'final item completes the packing task'
);
reset role;
select results_eq($$select status from public.orders where id = '75000000-0000-4000-8000-000000000002'$$, $$values ('PACKED'::text)$$, 'final item advances order to PACKED');
select results_eq($$select status, started_at is not null, completed_at is not null from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000001'$$, $$values ('COMPLETED'::text, true, true)$$, 'completed packing task has transition timestamps');
select results_eq($$select quantity from public.inventory where product_id = '72000000-0000-4000-8000-000000000001' and location_id = '74000000-0000-4000-8000-000000000001'$$, $$values (8.000::numeric)$$, 'packing leaves already-picked inventory unchanged');

set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select * from public.create_packing_task('77000000-0000-4000-8000-000000000098', '75000000-0000-4000-8000-000000000003', null)$$,
  '42501', null, 'viewer cannot create packing tasks'
);
select throws_ok(
  $$select * from public.confirm_pack_item('78000000-0000-4000-8000-000000000098', (select id from public.packing_items limit 1), 'PACK-A', 1)$$,
  '42501', null, 'viewer cannot confirm packing'
);
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000005';
select throws_ok(
  $$select * from public.accept_packing_task((select id from public.packing_tasks where creation_request_id = '77000000-0000-4000-8000-000000000002'), 'ORDER-PACK-002')$$,
  '42501', null, 'inactive packer cannot accept tasks'
);
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000003';
select results_eq($$select count(*) from public.packing_tasks$$, array[1::bigint], 'packer direct reads are isolated to assigned tasks');
set local request.jwt.claim.sub = '71000000-0000-4000-8000-000000000001';
select results_eq($$select count(*) from public.profiles where role = 'PACKER'$$, array[2::bigint], 'manager can read active packers only');
select ok(not has_table_privilege('authenticated', 'public.packing_tasks', 'UPDATE'), 'authenticated cannot update packing tasks directly');
reset role;
select results_eq($$select count(*) from public.audit_logs where action = 'PACK'$$, array[2::bigint], 'completed task has one PACK audit per item');

select * from finish();
rollback;
