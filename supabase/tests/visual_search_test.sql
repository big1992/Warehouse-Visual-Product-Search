begin;

create extension if not exists pgtap with schema extensions;
select plan(29);

select has_extension('vector', 'pgvector extension exists');
select has_table('public', 'embedding_models', 'embedding model metadata table exists');
select has_table('public', 'product_image_embeddings', 'image embedding table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.embedding_models'::regclass), 'embedding models have RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.product_image_embeddings'::regclass), 'image embeddings have RLS enabled');
select has_index('public', 'product_image_embeddings', 'product_image_embeddings_hnsw_cosine_idx', 'cosine HNSW index exists');

select results_eq(
  $$select model_name, model_version, vector_dimension, preprocessing_version, quantization, is_active from public.embedding_models$$,
  $$values ('Xenova/clip-vit-base-patch32'::text, 'd15189d7028b43f1d3e65039190477f6af591c2a'::text, 512, 'product-image-webp-v1+clip-processor-v1'::text, 'q8'::text, true)$$,
  'active model metadata is pinned to the verified runtime contract'
);

insert into auth.users (id, email) values
  ('41000000-0000-4000-8000-000000000001', 'visual-manager@example.test'),
  ('41000000-0000-4000-8000-000000000002', 'visual-viewer@example.test'),
  ('41000000-0000-4000-8000-000000000003', 'visual-inactive@example.test');

update public.profiles set role = 'WAREHOUSE_MANAGER' where id = '41000000-0000-4000-8000-000000000001';
update public.profiles set is_active = false where id = '41000000-0000-4000-8000-000000000003';

insert into public.products (id, sku, name) values
  ('42000000-0000-4000-8000-000000000001', 'VIS-A', 'Visual product A'),
  ('42000000-0000-4000-8000-000000000002', 'VIS-B', 'Visual product B'),
  ('42000000-0000-4000-8000-000000000003', 'VIS-C', 'Visual product C');

insert into public.product_images (id, product_id, storage_path, image_type, is_primary) values
  ('43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001/43000000-0000-4000-8000-000000000001.webp', 'FRONT', true),
  ('43000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001/43000000-0000-4000-8000-000000000002.webp', 'BACK', false),
  ('43000000-0000-4000-8000-000000000003', '42000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000002/43000000-0000-4000-8000-000000000003.webp', 'FRONT', true),
  ('43000000-0000-4000-8000-000000000004', '42000000-0000-4000-8000-000000000003', '42000000-0000-4000-8000-000000000003/43000000-0000-4000-8000-000000000004.webp', 'FRONT', true);

insert into public.embedding_models (id, model_name, model_version, vector_dimension, preprocessing_version, quantization)
values ('44000000-0000-4000-8000-000000000002', 'test/inactive', 'v1', 512, 'test-v1', 'q8');

set local role authenticated;
set local request.jwt.claim.sub = '41000000-0000-4000-8000-000000000001';

select results_eq(
  $$select vector_dimension, quantization from public.get_active_embedding_model()$$,
  $$values (512, 'q8'::text)$$,
  'manager can read active model metadata through the controlled RPC'
);
select throws_ok(
  $$select count(*) from public.embedding_models$$,
  '42501', null, 'manager cannot directly read model metadata table'
);
select throws_ok(
  $$insert into public.product_image_embeddings (product_id, image_id, embedding_model_id, embedding) values ('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  '42501', null, 'manager cannot directly insert embeddings'
);
select throws_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000002', ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  '22023', null, 'upsert rejects a mismatched inactive model version'
);
select throws_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000002', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  '22023', null, 'upsert rejects an image that does not belong to the product'
);
select throws_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '2,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  '22023', null, 'upsert rejects an embedding that is not L2-normalized'
);

select lives_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  'manager can index the first reference image'
);
select lives_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000002', (select id from public.get_active_embedding_model()), ('[' || '0,1,' || repeat('0,', 509) || '0]')::extensions.vector(512))$$,
  'manager can index a second image for the same product'
);
select lives_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000002', '43000000-0000-4000-8000-000000000003', (select id from public.get_active_embedding_model()), ('[' || '0.8,0.6,' || repeat('0,', 509) || '0]')::extensions.vector(512))$$,
  'manager can index another product'
);
select lives_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000003', '43000000-0000-4000-8000-000000000004', (select id from public.get_active_embedding_model()), ('[' || '0,1,' || repeat('0,', 509) || '0]')::extensions.vector(512))$$,
  'manager can index a low-similarity product'
);
select lives_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  're-indexing the same image/model is idempotent'
);
reset role;
select results_eq(
  $$select count(*) from public.product_image_embeddings$$,
  array[4::bigint], 'idempotent upsert does not duplicate embedding rows'
);

set local role authenticated;
set local request.jwt.claim.sub = '41000000-0000-4000-8000-000000000002';
select results_eq(
  $$select sku, round(similarity::numeric, 3) from public.match_product_images(('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 0, 5)$$,
  $$values ('VIS-A'::text, 1.000::numeric), ('VIS-B'::text, 0.800::numeric), ('VIS-C'::text, 0.000::numeric)$$,
  'Top N results are grouped by product and ordered by best image similarity'
);
select results_eq(
  $$select count(*) from public.match_product_images(('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 0.9, 5)$$,
  array[1::bigint], 'threshold filters low-similarity candidates'
);
select results_eq(
  $$select count(*) from public.match_product_images(('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 0, 1)$$,
  array[1::bigint], 'match count limits returned products'
);
select throws_ok(
  $$select * from public.match_product_images(('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), '44000000-0000-4000-8000-000000000002', 0, 5)$$,
  '22023', null, 'search rejects a mismatched inactive model version'
);
select throws_ok(
  $$select * from public.match_product_images(('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512), (select id from public.get_active_embedding_model()), 0, 21)$$,
  '22023', null, 'search rejects an excessive match count'
);
select throws_ok(
  $$select * from public.upsert_product_image_embedding('42000000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', (select id from public.get_active_embedding_model()), ('[' || '1,' || repeat('0,', 510) || '0]')::extensions.vector(512))$$,
  '42501', null, 'VIEWER cannot index reference images'
);

set local request.jwt.claim.sub = '41000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.get_active_embedding_model()$$,
  '42501', null, 'inactive user cannot read model metadata'
);

reset role;
select ok(not has_function_privilege('anon', 'public.get_active_embedding_model()', 'EXECUTE'), 'anonymous role cannot read model metadata RPC');
select ok(not has_function_privilege('anon', 'public.upsert_product_image_embedding(uuid,uuid,uuid,extensions.vector)', 'EXECUTE'), 'anonymous role cannot execute embedding upsert RPC');
select ok(not has_function_privilege('anon', 'public.match_product_images(extensions.vector,uuid,double precision,integer)', 'EXECUTE'), 'anonymous role cannot execute visual search RPC');

select * from finish();
rollback;
