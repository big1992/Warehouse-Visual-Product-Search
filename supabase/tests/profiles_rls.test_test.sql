begin;

create extension if not exists pgtap with schema extensions;
select plan(12);

select has_table('public', 'profiles', 'profiles table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has RLS enabled'
);

insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'user-one@example.test', '{"display_name":"User One"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'user-two@example.test', '{"display_name":"User Two"}'::jsonb);

select results_eq(
  $$select count(*) from public.profiles where role = 'VIEWER' and display_name in ('User One', 'User Two')$$,
  array[2::bigint],
  'auth user trigger creates VIEWER profiles without trusting role metadata'
);

select throws_ok(
  $$update public.profiles set role = 'OWNER' where id = '11111111-1111-4111-8111-111111111111'$$,
  '23514',
  null,
  'role constraint rejects unknown roles'
);

set local role anon;

select throws_ok(
  $$select count(*) from public.profiles$$,
  '42501',
  null,
  'anonymous users cannot read profiles'
);

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';

select results_eq(
  $$select count(*) from public.profiles$$,
  array[1::bigint],
  'authenticated users can read only their own profile'
);

select lives_ok(
  $$update public.profiles set display_name = 'Compromised' where id = '22222222-2222-4222-8222-222222222222'$$,
  'cross-user profile update is safely filtered to zero rows'
);

select lives_ok(
  $$update public.profiles set display_name = 'Updated User One' where id = '11111111-1111-4111-8111-111111111111'$$,
  'active user can update their own display name'
);

select throws_ok(
  $$update public.profiles set role = 'ADMIN' where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  null,
  'authenticated client cannot update the role column'
);

select results_eq(
  $$select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'$$,
  array['Updated User One'::text],
  'owner display-name update is persisted'
);

reset role;

select is(
  (select display_name from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  'User Two',
  'cross-user display-name update changed no data'
);

set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';

select results_eq(
  $$select count(*) from public.profiles$$,
  array[1::bigint],
  'second user also sees only their own profile'
);

select * from finish();
rollback;
