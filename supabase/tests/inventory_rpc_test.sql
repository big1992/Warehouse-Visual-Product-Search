begin;

create extension if not exists pgtap with schema extensions;
select plan(38);

select has_table('public', 'warehouses', 'warehouses table exists');
select has_table('public', 'warehouse_locations', 'warehouse_locations table exists');
select has_table('public', 'inventory', 'inventory table exists');
select has_table('public', 'inventory_transactions', 'inventory ledger table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.warehouses'::regclass), 'warehouses has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.warehouse_locations'::regclass), 'locations have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory'::regclass), 'inventory has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_transactions'::regclass), 'ledger has RLS enabled');

insert into auth.users (id, email) values
  ('31000000-0000-4000-8000-000000000001', 'inventory-admin@example.test'),
  ('31000000-0000-4000-8000-000000000002', 'inventory-worker@example.test'),
  ('31000000-0000-4000-8000-000000000003', 'inventory-viewer@example.test');

update public.profiles set role = 'ADMIN' where id = '31000000-0000-4000-8000-000000000001';
update public.profiles set role = 'INVENTORY' where id = '31000000-0000-4000-8000-000000000002';

insert into public.products (id, sku, name)
values ('32000000-0000-4000-8000-000000000001', 'INV-001', 'Inventory test product');
insert into public.warehouses (id, code, name)
values ('33000000-0000-4000-8000-000000000001', 'MAIN', 'Main warehouse');
insert into public.warehouse_locations (id, warehouse_id, location_code, zone, rack, shelf, bin) values
  ('34000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', 'A-01-01-01', 'A', '01', '01', '01'),
  ('34000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000001', 'B-01-01-01', 'B', '01', '01', '01');

set local role authenticated;
set local request.jwt.claim.sub = '31000000-0000-4000-8000-000000000001';

select lives_ok(
  $$insert into public.warehouses (code, name) values ('SECONDARY', 'Secondary warehouse')$$,
  'ADMIN can create a warehouse'
);
select lives_ok(
  $$insert into public.warehouse_locations (warehouse_id, location_code) values ('33000000-0000-4000-8000-000000000001', 'C-01-01-01')$$,
  'ADMIN can create a location'
);

set local request.jwt.claim.sub = '31000000-0000-4000-8000-000000000003';
select results_eq($$select count(*) from public.warehouse_locations$$, array[3::bigint], 'active VIEWER can read locations');
select throws_ok(
  $$insert into public.warehouses (code, name) values ('BLOCKED', 'Blocked')$$,
  '42501', null, 'VIEWER cannot create warehouses'
);
select throws_ok(
  $$update public.inventory set quantity = 999$$,
  '42501', null, 'VIEWER cannot directly update inventory'
);
select throws_ok(
  $$insert into public.inventory_transactions (product_id, location_id, transaction_type, quantity) values ('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 'RECEIVE', 1)$$,
  '42501', null, 'VIEWER cannot directly insert ledger rows'
);
select throws_ok(
  $$select * from public.receive_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 10, '35000000-0000-4000-8000-000000000001', null)$$,
  '42501', null, 'VIEWER cannot invoke stock receive successfully'
);

set local request.jwt.claim.sub = '31000000-0000-4000-8000-000000000002';

select results_eq(
  $$select quantity, applied from public.receive_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 10, '35000000-0000-4000-8000-000000000001', 'opening stock')$$,
  $$values (10.000::numeric, true)$$,
  'INVENTORY role can atomically receive stock'
);
select results_eq(
  $$select quantity from public.inventory where product_id = '32000000-0000-4000-8000-000000000001' and location_id = '34000000-0000-4000-8000-000000000001'$$,
  array[10.000::numeric], 'receive updates the balance'
);
select results_eq(
  $$select transaction_type, quantity, created_by from public.inventory_transactions where reference_id = '35000000-0000-4000-8000-000000000001'$$,
  $$values ('RECEIVE'::text, 10.000::numeric, '31000000-0000-4000-8000-000000000002'::uuid)$$,
  'receive creates a signed ledger row with caller identity'
);
select results_eq(
  $$select applied from public.receive_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 10, '35000000-0000-4000-8000-000000000001', 'retry')$$,
  array[false], 'receive request ID is idempotent'
);
select results_eq(
  $$select i.quantity, count(t.id) from public.inventory i join public.inventory_transactions t on t.product_id = i.product_id and t.reference_id = '35000000-0000-4000-8000-000000000001' where i.product_id = '32000000-0000-4000-8000-000000000001' and i.location_id = '34000000-0000-4000-8000-000000000001' group by i.quantity$$,
  $$values (10.000::numeric, 1::bigint)$$,
  'retry does not duplicate balance or ledger'
);

select results_eq(
  $$select quantity, applied from public.adjust_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', -3, '35000000-0000-4000-8000-000000000002', 'cycle count')$$,
  $$values (7.000::numeric, true)$$,
  'negative adjustment updates stock atomically'
);
select results_eq(
  $$select transaction_type, quantity from public.inventory_transactions where reference_id = '35000000-0000-4000-8000-000000000002'$$,
  $$values ('ADJUST_OUT'::text, -3.000::numeric)$$,
  'negative adjustment creates an ADJUST_OUT ledger row'
);
select throws_ok(
  $$select * from public.adjust_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', -10, '35000000-0000-4000-8000-000000000003', 'too much')$$,
  '23514', null, 'adjustment rejects insufficient stock'
);
select results_eq(
  $$select i.quantity, count(t.id) from public.inventory i left join public.inventory_transactions t on t.reference_id = '35000000-0000-4000-8000-000000000003' where i.product_id = '32000000-0000-4000-8000-000000000001' and i.location_id = '34000000-0000-4000-8000-000000000001' group by i.quantity$$,
  $$values (7.000::numeric, 0::bigint)$$,
  'failed adjustment rolls back balance and ledger'
);

select results_eq(
  $$select source_quantity, destination_quantity, applied from public.transfer_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000002', 4, '35000000-0000-4000-8000-000000000004', 'replenish B')$$,
  $$values (3.000::numeric, 4.000::numeric, true)$$,
  'transfer updates both locations atomically'
);
select results_eq(
  $$select quantity from public.inventory where product_id = '32000000-0000-4000-8000-000000000001' and location_id = '34000000-0000-4000-8000-000000000001'$$,
  array[3.000::numeric], 'transfer debits source'
);
select results_eq(
  $$select quantity from public.inventory where product_id = '32000000-0000-4000-8000-000000000001' and location_id = '34000000-0000-4000-8000-000000000002'$$,
  array[4.000::numeric], 'transfer credits destination'
);
select results_eq(
  $$select transaction_type, quantity from public.inventory_transactions where reference_id = '35000000-0000-4000-8000-000000000004' order by transaction_type$$,
  $$values ('TRANSFER_IN'::text, 4.000::numeric), ('TRANSFER_OUT'::text, -4.000::numeric)$$,
  'transfer creates balanced IN and OUT ledger rows'
);
select throws_ok(
  $$select * from public.transfer_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000002', 10, '35000000-0000-4000-8000-000000000005', null)$$,
  '23514', null, 'transfer rejects insufficient stock'
);
select results_eq(
  $$select location_id, quantity from public.inventory where product_id = '32000000-0000-4000-8000-000000000001' order by location_id$$,
  $$values ('34000000-0000-4000-8000-000000000001'::uuid, 3.000::numeric), ('34000000-0000-4000-8000-000000000002'::uuid, 4.000::numeric)$$,
  'failed transfer rolls back both balances'
);
select results_eq(
  $$select count(*) from public.inventory_transactions where reference_id = '35000000-0000-4000-8000-000000000005'$$,
  array[0::bigint], 'failed transfer writes no ledger rows'
);
select throws_ok(
  $$select * from public.transfer_stock('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 1, '35000000-0000-4000-8000-000000000006', null)$$,
  '22023', null, 'transfer rejects identical source and destination'
);

reset role;

select throws_ok(
  $$update public.inventory_transactions set quantity = 999 where reference_id = '35000000-0000-4000-8000-000000000001'$$,
  '55000', null, 'ledger update is blocked even for table owner'
);
select throws_ok(
  $$delete from public.inventory_transactions where reference_id = '35000000-0000-4000-8000-000000000001'$$,
  '55000', null, 'ledger delete is blocked even for table owner'
);
select throws_ok(
  $$insert into public.inventory_transactions (product_id, location_id, transaction_type, quantity) values ('32000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 'ADJUST_OUT', 1)$$,
  '23514', null, 'ledger enforces transaction quantity sign'
);
select ok(not has_function_privilege('anon', 'public.receive_stock(uuid,uuid,numeric,uuid,text)', 'EXECUTE'), 'anonymous role cannot execute receive RPC');
select ok(not has_function_privilege('anon', 'public.adjust_stock(uuid,uuid,numeric,uuid,text)', 'EXECUTE'), 'anonymous role cannot execute adjust RPC');
select ok(not has_function_privilege('anon', 'public.transfer_stock(uuid,uuid,uuid,numeric,uuid,text)', 'EXECUTE'), 'anonymous role cannot execute transfer RPC');

select * from finish();
rollback;
