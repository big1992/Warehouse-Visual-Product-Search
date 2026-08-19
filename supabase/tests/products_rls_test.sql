begin;

create extension if not exists pgtap with schema extensions;
select plan(23);

select has_table('public', 'products', 'products table exists');
select has_table('public', 'product_images', 'product_images table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.products'::regclass), 'products has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.product_images'::regclass), 'product_images has RLS enabled');

select results_eq(
  $$select public::text || ':' || file_size_limit::text || ':' || allowed_mime_types[1] from storage.buckets where id = 'product-images'$$,
  array['false:5242880:image/webp'::text],
  'product image bucket is private and restricted to 5 MB WebP files'
);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin@example.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'viewer@example.test'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'manager@example.test');

update public.profiles set role = 'ADMIN' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.profiles set role = 'WAREHOUSE_MANAGER' where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select lives_ok(
  $$insert into public.products (id, sku, barcode, name) values ('10000000-0000-4000-8000-000000000001', 'SKU-001', null, 'Admin product')$$,
  'ADMIN can create a product with null barcode'
);

set local request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select results_eq($$select count(*) from public.products$$, array[1::bigint], 'active VIEWER can read products');
select throws_ok(
  $$insert into public.products (sku, name) values ('VIEWER-001', 'Blocked')$$,
  '42501', null, 'VIEWER cannot create products'
);
select lives_ok(
  $$update public.products set name = 'Compromised' where id = '10000000-0000-4000-8000-000000000001'$$,
  'VIEWER update is safely filtered to zero rows'
);
select results_eq(
  $$select name from public.products where id = '10000000-0000-4000-8000-000000000001'$$,
  array['Admin product'::text], 'VIEWER cannot change product data'
);

set local request.jwt.claim.sub = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select lives_ok(
  $$insert into public.products (id, sku, barcode, name) values ('10000000-0000-4000-8000-000000000002', 'SKU-002', null, 'Manager product')$$,
  'WAREHOUSE_MANAGER can create products'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('product-images', '10000000-0000-4000-8000-000000000002/20000000-0000-4000-8000-000000000010.webp', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,
  'WAREHOUSE_MANAGER can insert an object under an existing product UUID'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('product-images', 'not-a-product/unsafe.webp', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,
  '42501', null, 'Storage RLS rejects arbitrary object paths'
);

reset role;

select throws_ok(
  $$insert into public.products (sku, name) values ('SKU-001', 'Duplicate SKU')$$,
  '23505', null, 'duplicate SKU is rejected'
);
select lives_ok(
  $$insert into public.products (id, sku, barcode, name) values ('10000000-0000-4000-8000-000000000003', 'SKU-003', null, 'Second null barcode')$$,
  'multiple null barcodes are allowed'
);
insert into public.products (id, sku, barcode, name)
values ('10000000-0000-4000-8000-000000000004', 'SKU-004', '885000000001', 'Barcode product');
select throws_ok(
  $$insert into public.products (sku, barcode, name) values ('SKU-005', '885000000001', 'Duplicate barcode')$$,
  '23505', null, 'duplicate non-null barcode is rejected'
);
select throws_ok(
  $$insert into public.product_images (id, product_id, storage_path, image_type) values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000001.webp', 'BOTTOM')$$,
  '23514', null, 'unknown image type is rejected'
);
select lives_ok(
  $$insert into public.product_images (id, product_id, storage_path, image_type, is_primary) values ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000002.webp', 'FRONT', true)$$,
  'first primary image is accepted'
);
select throws_ok(
  $$insert into public.product_images (id, product_id, storage_path, image_type, is_primary) values ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001/20000000-0000-4000-8000-000000000003.webp', 'BACK', true)$$,
  '23505', null, 'only one primary image per product is allowed'
);
select throws_ok(
  $$insert into public.product_images (id, product_id, storage_path) values ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'another-product/arbitrary.webp')$$,
  '23514', null, 'image metadata path must match its product and image IDs'
);

select is(
  (select count(*)::integer from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like '%product image objects%'),
  4, 'storage objects have read, insert, update, and delete policies'
);
select has_function('private', 'has_active_role', array['text[]'], 'role helper exists in the private schema');
select ok(not has_schema_privilege('anon', 'private', 'USAGE'), 'anonymous role cannot access private helpers');

select * from finish();
rollback;
