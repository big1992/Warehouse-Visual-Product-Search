begin;

create extension if not exists pgtap with schema extensions;
select plan(25);

select has_table('public', 'visual_search_logs', 'search telemetry table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.visual_search_logs'::regclass), 'search telemetry has RLS enabled');
select has_index('public', 'visual_search_logs', 'visual_search_logs_user_created_idx', 'user timeline index exists');
select has_index('public', 'visual_search_logs', 'visual_search_logs_parent_search_id_idx', 'fallback chain index exists');

select ok(not has_table_privilege('authenticated', 'public.visual_search_logs', 'SELECT'), 'authenticated users cannot read telemetry directly');
select ok(not has_table_privilege('authenticated', 'public.visual_search_logs', 'INSERT'), 'authenticated users cannot insert telemetry directly');
select ok(not has_function_privilege('anon', 'public.lookup_product_by_barcode(uuid,text)', 'EXECUTE'), 'anonymous users cannot run barcode lookup');
select ok(not has_function_privilege('anon', 'public.search_and_log_product_images(uuid,extensions.vector,uuid,integer,integer,uuid,double precision,integer)', 'EXECUTE'), 'anonymous users cannot run logged visual search');
select ok(not has_function_privilege('anon', 'public.confirm_search_result(uuid,uuid)', 'EXECUTE'), 'anonymous users cannot confirm a result');

insert into auth.users (id, email) values
  ('51000000-0000-4000-8000-000000000001', 'camera-viewer@example.test'),
  ('51000000-0000-4000-8000-000000000002', 'camera-other@example.test'),
  ('51000000-0000-4000-8000-000000000003', 'camera-inactive@example.test');
update public.profiles set is_active = false where id = '51000000-0000-4000-8000-000000000003';
update public.profiles set role = 'WAREHOUSE_MANAGER' where id = '51000000-0000-4000-8000-000000000001';

insert into public.products (id, sku, barcode, name) values
  ('52000000-0000-4000-8000-000000000001', 'CAM-A', '8850000000001', 'Camera product A'),
  ('52000000-0000-4000-8000-000000000002', 'CAM-B', '8850000000002', 'Camera product B');
insert into public.product_images (id, product_id, storage_path, image_type, is_primary) values
  ('53000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001/53000000-0000-4000-8000-000000000001.webp', 'FRONT', true),
  ('53000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000002/53000000-0000-4000-8000-000000000002.webp', 'FRONT', true);

set local role authenticated;
set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select * from public.upsert_product_image_embedding('52000000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  'warehouse manager can index the visual-search fixture'
);

select results_eq(
  $$select product_id, sku, barcode, name, primary_image_id, found from public.lookup_product_by_barcode('54000000-0000-4000-8000-000000000001', ' 8850000000001 ')$$,
  $$values ('52000000-0000-4000-8000-000000000001'::uuid, 'CAM-A'::text, '8850000000001'::text, 'Camera product A'::text, '53000000-0000-4000-8000-000000000001'::uuid, true)$$,
  'barcode lookup trims input and returns the exact active product'
);
reset role;

select results_eq(
  $$select search_mode, outcome, barcode_value, top_result_product_id, query_image_path, jsonb_array_length(result_snapshot) from public.visual_search_logs where id = '54000000-0000-4000-8000-000000000001'$$,
  $$values ('BARCODE'::text, 'EXACT_MATCH'::text, '8850000000001'::text, '52000000-0000-4000-8000-000000000001'::uuid, null::text, 1)$$,
  'exact barcode telemetry stores minimal identifiers and never stores the query image'
);

set local role authenticated;
set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000001';
select results_eq(
  $$select found, product_id from public.lookup_product_by_barcode('54000000-0000-4000-8000-000000000002', 'DOES-NOT-EXIST')$$,
  $$values (false, null::uuid)$$,
  'unknown barcode produces a controlled no-match response'
);
select lives_ok(
  $$select * from public.lookup_product_by_barcode('54000000-0000-4000-8000-000000000002', 'DOES-NOT-EXIST')$$,
  'repeating the same request ID and barcode is idempotent'
);
select throws_ok(
  $$select * from public.lookup_product_by_barcode('54000000-0000-4000-8000-000000000002', 'ANOTHER-BARCODE')$$,
  '23505', null, 'a request ID cannot be replayed with another barcode'
);
reset role;
select results_eq(
  $$select count(*) from public.visual_search_logs where id = '54000000-0000-4000-8000-000000000002'$$,
  array[1::bigint], 'idempotent barcode retries create only one telemetry row'
);

set local role authenticated;
set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000001';
select results_eq(
  $$select sku, round(similarity::numeric, 3) from public.search_and_log_product_images('54000000-0000-4000-8000-000000000003', ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 12, 34, '54000000-0000-4000-8000-000000000002', 0, 5)$$,
  $$values ('CAM-A'::text, 1.000::numeric)$$,
  'visual fallback returns ranked candidates after barcode no-match'
);
reset role;
select results_eq(
  $$select parent_search_id, search_mode, outcome, top_result_product_id, preprocessing_ms, embedding_ms, query_image_path from public.visual_search_logs where id = '54000000-0000-4000-8000-000000000003'$$,
  $$values ('54000000-0000-4000-8000-000000000002'::uuid, 'VISUAL'::text, 'CANDIDATES'::text, '52000000-0000-4000-8000-000000000001'::uuid, 12, 34, null::text)$$,
  'visual telemetry links the fallback and records timings without image content'
);

set local role authenticated;
set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select * from public.search_and_log_product_images('54000000-0000-4000-8000-000000000004', ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 1, 1, '54000000-0000-4000-8000-000000000001', 0, 5)$$,
  '22023', null, 'visual fallback rejects a parent barcode search that already matched'
);
select results_eq(
  $$select selected_product_id, already_confirmed from public.confirm_search_result('54000000-0000-4000-8000-000000000003', '52000000-0000-4000-8000-000000000001')$$,
  $$values ('52000000-0000-4000-8000-000000000001'::uuid, false)$$,
  'user can explicitly confirm a candidate from the immutable snapshot'
);
select results_eq(
  $$select selected_product_id, already_confirmed from public.confirm_search_result('54000000-0000-4000-8000-000000000003', '52000000-0000-4000-8000-000000000001')$$,
  $$values ('52000000-0000-4000-8000-000000000001'::uuid, true)$$,
  'repeating the same confirmation is idempotent'
);
select throws_ok(
  $$select * from public.confirm_search_result('54000000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000002')$$,
  '22023', null, 'a product outside the result snapshot cannot be confirmed'
);

set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select * from public.confirm_search_result('54000000-0000-4000-8000-000000000003', '52000000-0000-4000-8000-000000000001')$$,
  '22023', null, 'another user cannot confirm a search they do not own'
);
set local request.jwt.claim.sub = '51000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.lookup_product_by_barcode('54000000-0000-4000-8000-000000000005', '8850000000001')$$,
  '42501', null, 'inactive users cannot search by barcode'
);

reset role;
select results_eq(
  $$select selected_product_id is not null, confirmed_at is not null from public.visual_search_logs where id = '54000000-0000-4000-8000-000000000003'$$,
  $$values (true, true)$$,
  'confirmation atomically stores both product and timestamp'
);

select * from finish();
rollback;
