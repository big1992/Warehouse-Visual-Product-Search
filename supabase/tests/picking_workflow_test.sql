begin;

create extension if not exists pgtap with schema extensions;
select plan(46);

select has_table('public', 'orders', 'orders table exists');
select has_table('public', 'order_items', 'order items table exists');
select has_table('public', 'picking_tasks', 'picking tasks table exists');
select has_table('public', 'picking_items', 'picking items table exists');
select has_table('public', 'audit_logs', 'audit log table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.orders'::regclass), 'orders have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.picking_tasks'::regclass), 'picking tasks have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.audit_logs'::regclass), 'audit logs have RLS enabled');
select has_index('public', 'picking_tasks', 'picking_tasks_assigned_status_created_idx', 'assigned queue index exists');
select has_index('public', 'picking_items', 'picking_items_task_completed_idx', 'task progress index exists');
select ok(not has_table_privilege('authenticated', 'public.picking_tasks', 'INSERT'), 'authenticated users cannot insert tasks directly');
select ok(not has_table_privilege('authenticated', 'public.audit_logs', 'INSERT'), 'authenticated users cannot insert audit directly');
select ok(not has_function_privilege('anon', 'public.create_picking_task(uuid,text,jsonb,uuid)', 'EXECUTE'), 'anonymous cannot create tasks');
select ok(not has_function_privilege('anon', 'public.confirm_pick_item(uuid,uuid,text,text,numeric)', 'EXECUTE'), 'anonymous cannot confirm picks');

insert into auth.users (id, email) values
  ('61000000-0000-4000-8000-000000000001', 'pick-manager@example.test'),
  ('61000000-0000-4000-8000-000000000002', 'picker-one@example.test'),
  ('61000000-0000-4000-8000-000000000003', 'picker-two@example.test'),
  ('61000000-0000-4000-8000-000000000004', 'pick-viewer@example.test'),
  ('61000000-0000-4000-8000-000000000005', 'pick-inactive@example.test');
update public.profiles set role = 'WAREHOUSE_MANAGER' where id = '61000000-0000-4000-8000-000000000001';
update public.profiles set role = 'PICKER' where id in ('61000000-0000-4000-8000-000000000002', '61000000-0000-4000-8000-000000000003', '61000000-0000-4000-8000-000000000005');
update public.profiles set is_active = false where id = '61000000-0000-4000-8000-000000000005';

insert into public.products (id, sku, barcode, name) values
  ('62000000-0000-4000-8000-000000000001', 'PICK-A', '8856000000001', 'Pick product A'),
  ('62000000-0000-4000-8000-000000000002', 'PICK-B', '8856000000002', 'Pick product B');
insert into public.warehouses (id, code, name) values ('63000000-0000-4000-8000-000000000001', 'PICK-WH', 'Picking warehouse');
insert into public.warehouse_locations (id, warehouse_id, location_code, zone, bin) values
  ('64000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000001', 'A-01-01', 'A', '01'),
  ('64000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000001', 'B-02-02', 'B', '02');
insert into public.inventory(product_id, location_id, quantity) values
  ('62000000-0000-4000-8000-000000000001', '64000000-0000-4000-8000-000000000001', 10),
  ('62000000-0000-4000-8000-000000000002', '64000000-0000-4000-8000-000000000002', 2);

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000001';
select results_eq(
  $$select status, created from public.create_picking_task(
    '65000000-0000-4000-8000-000000000001', 'ORDER-PICK-001',
    '[{"product_id":"62000000-0000-4000-8000-000000000001","location_id":"64000000-0000-4000-8000-000000000001","quantity":3},{"product_id":"62000000-0000-4000-8000-000000000002","location_id":"64000000-0000-4000-8000-000000000002","quantity":1}]'::jsonb,
    '61000000-0000-4000-8000-000000000002')$$,
  $$values ('ASSIGNED'::text, true)$$,
  'manager creates an assigned task and order atomically'
);
select results_eq(
  $$select status, created from public.create_picking_task(
    '65000000-0000-4000-8000-000000000001', 'ORDER-PICK-001',
    '[{"product_id":"62000000-0000-4000-8000-000000000001","location_id":"64000000-0000-4000-8000-000000000001","quantity":3}]'::jsonb,
    null)$$,
  $$values ('ASSIGNED'::text, false)$$,
  'task creation request is idempotent'
);
reset role;
select results_eq($$select count(*) from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'idempotent creation has one task');
select results_eq($$select count(*) from public.picking_items where picking_task_id = (select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000001')$$, array[2::bigint], 'task contains both requested items');
select results_eq($$select count(*) from public.audit_logs where action = 'CREATE_PICKING_TASK'$$, array[1::bigint], 'task creation is audited once');
do $$
begin
  perform set_config('test.pick_item_b', (
    select pi.id::text from public.picking_items pi
    join public.picking_tasks pt on pt.id = pi.picking_task_id
    where pt.creation_request_id = '65000000-0000-4000-8000-000000000001'
      and pi.product_id = '62000000-0000-4000-8000-000000000002'
  ), true);
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000001';
select results_eq(
  $$select status, created from public.create_picking_task(
    '65000000-0000-4000-8000-000000000002', 'ORDER-PICK-002',
    '[{"product_id":"62000000-0000-4000-8000-000000000001","location_id":"64000000-0000-4000-8000-000000000001","quantity":2}]'::jsonb,
    null)$$,
  $$values ('PENDING'::text, true)$$,
  'manager can create an unassigned queue task'
);
select results_eq($$select count(*) from public.get_picking_queue()$$, array[2::bigint], 'manager queue includes all tasks');
select throws_ok(
  $$select * from public.assign_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000002'), '61000000-0000-4000-8000-000000000005')$$,
  '22023', null, 'inactive picker cannot be assigned'
);
select results_eq(
  $$select status, assigned_to, changed from public.assign_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000002'), '61000000-0000-4000-8000-000000000003')$$,
  $$values ('ASSIGNED'::text, '61000000-0000-4000-8000-000000000003'::uuid, true)$$,
  'manager assigns a waiting task to an active picker'
);
select results_eq(
  $$select changed from public.assign_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000002'), '61000000-0000-4000-8000-000000000003')$$,
  $$values (false)$$,
  'repeating the same assignment is idempotent'
);

set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000002';
select results_eq($$select count(*) from public.get_picking_queue()$$, array[1::bigint], 'picker queue exposes only own assigned tasks and unassigned work');
select results_eq(
  $$select status, changed from public.accept_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000001'))$$,
  $$values ('IN_PROGRESS'::text, true)$$,
  'assigned picker accepts the task'
);
select results_eq(
  $$select status, changed from public.accept_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000001'))$$,
  $$values ('IN_PROGRESS'::text, false)$$,
  'accept retry is idempotent'
);
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'), 'B-02-02', 'PICK-A', 3)$$,
  '22023', 'wrong bin', 'wrong bin is rejected before stock mutation'
);
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'), 'A-01-01', 'PICK-B', 3)$$,
  '22023', 'wrong sku or barcode', 'wrong SKU is rejected before stock mutation'
);
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'), 'A-01-01', '8856000000001', 2)$$,
  '22023', 'quantity must equal the remaining required quantity', 'wrong quantity is rejected'
);
reset role;
select results_eq($$select quantity from public.inventory where product_id = '62000000-0000-4000-8000-000000000001' and location_id = '64000000-0000-4000-8000-000000000001'$$, $$values (10.000::numeric)$$, 'validation failures leave stock unchanged');

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000002';
select results_eq(
  $$select picked_quantity, inventory_quantity, task_status, applied from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'), 'A-01-01', '8856000000001', 3)$$,
  $$values (3.000::numeric, 7.000::numeric, 'IN_PROGRESS'::text, true)$$,
  'correct bin Barcode and quantity atomically confirm the item'
);
reset role;
select results_eq($$select quantity from public.inventory where product_id = '62000000-0000-4000-8000-000000000001' and location_id = '64000000-0000-4000-8000-000000000001'$$, $$values (7.000::numeric)$$, 'confirmed pick deducts inventory once');
select results_eq(
  $$select transaction_type, quantity, reference_type, reference_id from public.inventory_transactions where reference_type = 'PICKING_ITEM' and product_id = '62000000-0000-4000-8000-000000000001'$$,
  $$select 'PICK'::text, -3.000::numeric, 'PICKING_ITEM'::text, pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'$$,
  'pick ledger links directly to the picking item'
);
select results_eq($$select count(*) from public.audit_logs where action = 'PICK' and entity_id = (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001')$$, array[1::bigint], 'pick confirmation writes an audit record');

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000002';
select results_eq(
  $$select applied from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000001'), 'A-01-01', 'PICK-A', 3)$$,
  $$values (false)$$,
  'confirmation retry returns the stored result without another deduction'
);
reset role;
select results_eq($$select count(*) from public.inventory_transactions where reference_type = 'PICKING_ITEM' and product_id = '62000000-0000-4000-8000-000000000001'$$, array[1::bigint], 'confirmation retry does not duplicate ledger rows');

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000001', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000002'), 'B-02-02', 'PICK-B', 1)$$,
  '23505', 'request id was already used for another picking item', 'request UUID cannot be reused for another item'
);
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000002', current_setting('test.pick_item_b')::uuid, 'B-02-02', 'PICK-B', 1)$$,
  '42501', 'picking task is assigned to another picker', 'another picker cannot confirm the assigned task'
);
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000002';
select results_eq(
  $$select inventory_quantity, task_status, applied from public.confirm_pick_item('66000000-0000-4000-8000-000000000003', (select pi.id from public.picking_items pi join public.picking_tasks pt on pt.id = pi.picking_task_id where pt.creation_request_id = '65000000-0000-4000-8000-000000000001' and pi.product_id = '62000000-0000-4000-8000-000000000002'), 'B-02-02', 'PICK-B', 1)$$,
  $$values (1.000::numeric, 'COMPLETED'::text, true)$$,
  'final item completes the picking task'
);
reset role;
select results_eq($$select status from public.orders where order_no = 'ORDER-PICK-001'$$, $$values ('PICKED'::text)$$, 'final item advances the order to PICKED');
select results_eq($$select status, started_at is not null, completed_at is not null from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000001'$$, $$values ('COMPLETED'::text, true, true)$$, 'completed task has valid transition timestamps');

set local role authenticated;
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select * from public.create_picking_task('65000000-0000-4000-8000-000000000099', 'VIEWER-ORDER', '[]'::jsonb, null)$$,
  '42501', null, 'viewer cannot create picking tasks'
);
select throws_ok(
  $$select * from public.confirm_pick_item('66000000-0000-4000-8000-000000000099', (select id from public.picking_items limit 1), 'A-01-01', 'PICK-A', 1)$$,
  '42501', null, 'viewer cannot confirm stock picks'
);
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000005';
select throws_ok(
  $$select * from public.accept_picking_task((select id from public.picking_tasks where creation_request_id = '65000000-0000-4000-8000-000000000002'))$$,
  '42501', null, 'inactive picker cannot accept tasks'
);
set local request.jwt.claim.sub = '61000000-0000-4000-8000-000000000003';
select results_eq($$select count(*) from public.picking_tasks$$, array[1::bigint], 'picker direct reads are isolated to assigned tasks');

select * from finish();
rollback;
