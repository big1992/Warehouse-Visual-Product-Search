begin;

create extension if not exists pgtap with schema extensions;
select plan(31);

select has_function('public', 'get_dashboard_metrics', array['numeric'], 'dashboard metrics function exists');
select has_function('public', 'get_audit_page', array['integer', 'timestamp with time zone', 'uuid', 'text', 'text'], 'audit page function exists');
select has_index('public', 'orders', 'orders_created_at_idx', 'orders today index exists');
select has_index('public', 'orders', 'orders_packed_updated_at_idx', 'packed today partial index exists');
select has_index('public', 'picking_tasks', 'picking_tasks_status_created_idx', 'picking status index exists');
select has_index('public', 'packing_tasks', 'packing_tasks_status_created_idx', 'packing status index exists');
select has_index('public', 'visual_search_logs', 'visual_search_logs_mode_created_idx', 'visual search daily index exists');
select has_index('public', 'audit_logs', 'audit_logs_created_id_idx', 'audit keyset index exists');
select has_index('public', 'audit_logs', 'audit_logs_action_created_id_idx', 'audit action index exists');
select has_index('public', 'audit_logs', 'audit_logs_entity_type_created_id_idx', 'audit entity type index exists');
select ok(not has_function_privilege('anon', 'public.get_dashboard_metrics(numeric)', 'EXECUTE'), 'anonymous cannot execute dashboard metrics');
select ok(not has_function_privilege('anon', 'public.get_audit_page(integer,timestamptz,uuid,text,text)', 'EXECUTE'), 'anonymous cannot execute audit viewer');
select ok(has_function_privilege('authenticated', 'public.get_dashboard_metrics(numeric)', 'EXECUTE'), 'authenticated role may reach guarded metrics RPC');
select ok(has_function_privilege('authenticated', 'public.get_audit_page(integer,timestamptz,uuid,text,text)', 'EXECUTE'), 'authenticated role may reach guarded audit RPC');
select ok(not has_table_privilege('authenticated', 'public.audit_logs', 'UPDATE'), 'audit logs remain immutable to authenticated users');

insert into auth.users(id, email) values
  ('91000000-0000-4000-8000-000000000001', 'dashboard-manager@example.test'),
  ('91000000-0000-4000-8000-000000000002', 'dashboard-viewer@example.test'),
  ('91000000-0000-4000-8000-000000000003', 'dashboard-inactive@example.test');
update public.profiles set role = 'WAREHOUSE_MANAGER' where id = '91000000-0000-4000-8000-000000000001';
update public.profiles set role = 'WAREHOUSE_MANAGER', is_active = false where id = '91000000-0000-4000-8000-000000000003';

insert into public.products(id, sku, name, is_active) values
  ('92000000-0000-4000-8000-000000000001', 'DASH-HIGH', 'Dashboard high stock', true),
  ('92000000-0000-4000-8000-000000000002', 'DASH-LOW', 'Dashboard low stock', true),
  ('92000000-0000-4000-8000-000000000003', 'DASH-OUT', 'Dashboard out of stock', true),
  ('92000000-0000-4000-8000-000000000004', 'DASH-INACTIVE', 'Dashboard inactive', false);
insert into public.warehouses(id, code, name) values ('93000000-0000-4000-8000-000000000001', 'DASH-WH', 'Dashboard warehouse');
insert into public.warehouse_locations(id, warehouse_id, location_code) values
  ('94000000-0000-4000-8000-000000000001', '93000000-0000-4000-8000-000000000001', 'DASH-01');
insert into public.inventory(product_id, location_id, quantity) values
  ('92000000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001', 10),
  ('92000000-0000-4000-8000-000000000002', '94000000-0000-4000-8000-000000000001', 3),
  ('92000000-0000-4000-8000-000000000004', '94000000-0000-4000-8000-000000000001', 100);

insert into public.orders(id, order_no, status, created_at, updated_at) values
  ('95000000-0000-4000-8000-000000000001', 'DASH-ORDER-1', 'PENDING', now(), now()),
  ('95000000-0000-4000-8000-000000000002', 'DASH-ORDER-2', 'PICKING', now(), now()),
  ('95000000-0000-4000-8000-000000000003', 'DASH-ORDER-3', 'PICKED', now(), now()),
  ('95000000-0000-4000-8000-000000000004', 'DASH-ORDER-4', 'PACKING', now(), now()),
  ('95000000-0000-4000-8000-000000000005', 'DASH-ORDER-5', 'PACKED', now(), now()),
  ('95000000-0000-4000-8000-000000000006', 'DASH-ORDER-OLD', 'PACKED', now() - interval '2 days', now() - interval '2 days'),
  ('95000000-0000-4000-8000-000000000007', 'DASH-ORDER-7', 'PENDING', now(), now()),
  ('95000000-0000-4000-8000-000000000008', 'DASH-ORDER-8', 'PENDING', now(), now());

insert into public.picking_tasks(id, order_id, creation_request_id, status, assigned_to, started_at, completed_at) values
  ('96000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000001', '96100000-0000-4000-8000-000000000001', 'PENDING', null, null, null),
  ('96000000-0000-4000-8000-000000000002', '95000000-0000-4000-8000-000000000002', '96100000-0000-4000-8000-000000000002', 'ASSIGNED', '91000000-0000-4000-8000-000000000001', null, null),
  ('96000000-0000-4000-8000-000000000003', '95000000-0000-4000-8000-000000000003', '96100000-0000-4000-8000-000000000003', 'IN_PROGRESS', '91000000-0000-4000-8000-000000000001', now(), null),
  ('96000000-0000-4000-8000-000000000004', '95000000-0000-4000-8000-000000000004', '96100000-0000-4000-8000-000000000004', 'COMPLETED', '91000000-0000-4000-8000-000000000001', now() - interval '1 hour', now());

insert into public.packing_tasks(id, order_id, creation_request_id, status, assigned_to, started_at, completed_at) values
  ('97000000-0000-4000-8000-000000000001', '95000000-0000-4000-8000-000000000005', '97100000-0000-4000-8000-000000000001', 'PENDING', null, null, null),
  ('97000000-0000-4000-8000-000000000002', '95000000-0000-4000-8000-000000000006', '97100000-0000-4000-8000-000000000002', 'ASSIGNED', '91000000-0000-4000-8000-000000000001', null, null),
  ('97000000-0000-4000-8000-000000000003', '95000000-0000-4000-8000-000000000007', '97100000-0000-4000-8000-000000000003', 'IN_PROGRESS', '91000000-0000-4000-8000-000000000001', now(), null),
  ('97000000-0000-4000-8000-000000000004', '95000000-0000-4000-8000-000000000008', '97100000-0000-4000-8000-000000000004', 'COMPLETED', '91000000-0000-4000-8000-000000000001', now() - interval '1 hour', now());

insert into public.visual_search_logs(
  id, user_id, embedding_model_id, search_mode, outcome, barcode_value, selected_product_id, confirmed_at, result_snapshot, created_at
) values
  ('98000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', (select id from public.embedding_models limit 1), 'VISUAL', 'CANDIDATES', null, '92000000-0000-4000-8000-000000000001', now(), '[]', now()),
  ('98000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000001', (select id from public.embedding_models limit 1), 'VISUAL', 'NO_MATCH', null, null, null, '[]', now()),
  ('98000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000001', (select id from public.embedding_models limit 1), 'VISUAL', 'NO_MATCH', null, null, null, '[]', now() - interval '2 days'),
  ('98000000-0000-4000-8000-000000000004', '91000000-0000-4000-8000-000000000001', null, 'BARCODE', 'NO_MATCH', 'DASH-UNKNOWN', null, null, '[]', now());

insert into public.audit_logs(id, user_id, action, entity_type, entity_id, new_value, created_at) values
  ('99000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'RECEIVE', 'INVENTORY', '92000000-0000-4000-8000-000000000001', '{"quantity":10}', now() - interval '3 minutes'),
  ('99000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000001', 'PICK', 'PICKING_ITEM', '96000000-0000-4000-8000-000000000003', '{"quantity":1}', now() - interval '2 minutes'),
  ('99000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000001', 'PACK', 'PACKING_ITEM', '97000000-0000-4000-8000-000000000003', '{"quantity":1}', now() - interval '1 minute');

set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
select results_eq(
  $$select orders_today, picking_waiting, picking_active, packing_waiting, packing_active, packed_today,
    active_product_count, total_stock, low_stock_product_count, out_of_stock_product_count,
    visual_searches_today, visual_confirmations_today, visual_confirmation_rate
    from public.get_dashboard_metrics(5)$$,
  $$values (7::bigint, 2::bigint, 1::bigint, 2::bigint, 1::bigint, 1::bigint,
    3::bigint, 13::numeric, 1::bigint, 1::bigint, 2::bigint, 1::bigint, 50.0::numeric)$$,
  'manager receives complete daily and operational metrics'
);
select results_eq(
  $$select low_stock_product_count from public.get_dashboard_metrics(2)$$,
  $$values (0::bigint)$$,
  'low stock threshold is configurable'
);
select throws_ok($$select * from public.get_dashboard_metrics(0)$$, '22023', 'low stock threshold must be between 0 and 1000000', 'invalid low stock threshold is rejected');
select results_eq($$select count(*) from public.get_audit_page(25, null, null, null, null)$$, array[3::bigint], 'manager can read an audit page');
select results_eq(
  $$select action from public.get_audit_page(25, null, null, null, null)$$,
  $$values ('PACK'::text), ('PICK'::text), ('RECEIVE'::text)$$,
  'audit page is newest first'
);
select results_eq($$select count(*) from public.get_audit_page(25, null, null, 'PICK', null)$$, array[1::bigint], 'audit action filter is exact');
select results_eq($$select count(*) from public.get_audit_page(25, null, null, null, 'PACKING_ITEM')$$, array[1::bigint], 'audit entity type filter is exact');
select results_eq($$select count(*) from public.get_audit_page(2, null, null, null, null)$$, array[2::bigint], 'audit first page respects limit');
select results_eq(
  $$select action from public.get_audit_page(2,
    (select created_at from public.audit_logs where id = '99000000-0000-4000-8000-000000000002'),
    '99000000-0000-4000-8000-000000000002', null, null)$$,
  $$values ('RECEIVE'::text)$$,
  'audit cursor returns the next keyset page without duplicates'
);
select throws_ok(
  $$select * from public.get_audit_page(25, now(), null, null, null)$$,
  '22023', 'audit cursor requires both timestamp and id', 'partial audit cursor is rejected'
);
select throws_ok(
  $$select * from public.get_audit_page(101, null, null, null, null)$$,
  '22023', 'audit page limit must be between 1 and 100', 'oversized audit page is rejected'
);
select results_eq($$select count(*) from public.audit_logs$$, array[3::bigint], 'manager RLS can read immutable audit rows');

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000002';
select throws_ok($$select * from public.get_dashboard_metrics(5)$$, '42501', null, 'viewer cannot read dashboard metrics');
select throws_ok($$select * from public.get_audit_page(25, null, null, null, null)$$, '42501', null, 'viewer cannot read audit logs through RPC');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
select throws_ok($$select * from public.get_dashboard_metrics(5)$$, '42501', null, 'inactive manager cannot read dashboard metrics');
select throws_ok($$select * from public.get_audit_page(25, null, null, null, null)$$, '42501', null, 'inactive manager cannot read audit logs');

select * from finish();
rollback;
