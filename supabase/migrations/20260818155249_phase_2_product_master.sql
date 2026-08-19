create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  barcode text unique,
  name text not null,
  description text,
  brand text,
  category text,
  model text,
  color text,
  size text,
  unit text not null default 'PCS',
  weight numeric(12,3),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_sku_not_blank check (btrim(sku) <> ''),
  constraint products_name_not_blank check (btrim(name) <> ''),
  constraint products_unit_not_blank check (btrim(unit) <> ''),
  constraint products_barcode_not_blank check (barcode is null or btrim(barcode) <> ''),
  constraint products_weight_non_negative check (weight is null or weight >= 0)
);

create index products_name_idx on public.products (name);
create index products_model_idx on public.products (model);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null unique,
  image_type text not null default 'OTHER',
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint product_images_type_check check (
    image_type in ('FRONT', 'BACK', 'SIDE', 'TOP', 'PACKAGING', 'OTHER')
  ),
  constraint product_images_path_matches_row check (
    storage_path = product_id::text || '/' || id::text || '.webp'
  )
);

create unique index one_primary_image_per_product
on public.product_images(product_id)
where is_primary = true;

create index product_images_product_id_idx on public.product_images(product_id);

create trigger products_set_updated_at
before update on public.products
for each row execute function private.set_updated_at();

alter table public.products enable row level security;
alter table public.product_images enable row level security;

create function private.has_active_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
      and role = any(allowed_roles)
  );
$$;

revoke all on function private.has_active_role(text[]) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.has_active_role(text[]) to authenticated;

revoke all on table public.products from anon, authenticated;
revoke all on table public.product_images from anon, authenticated;

grant select on table public.products to authenticated;
grant insert (id, sku, barcode, name, description, brand, category, model, color, size, unit, weight, is_active)
  on table public.products to authenticated;
grant update (sku, barcode, name, description, brand, category, model, color, size, unit, weight, is_active)
  on table public.products to authenticated;

grant select on table public.product_images to authenticated;
grant insert (id, product_id, storage_path, image_type, is_primary)
  on table public.product_images to authenticated;
grant update (image_type, is_primary)
  on table public.product_images to authenticated;
grant delete on table public.product_images to authenticated;

create policy "Active users can read products"
on public.products for select to authenticated
using (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']));

create policy "Managers can create products"
on public.products for insert to authenticated
with check (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']));

create policy "Managers can update products"
on public.products for update to authenticated
using (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
with check (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']));

create policy "Active users can read product images"
on public.product_images for select to authenticated
using (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER']));

create policy "Managers can create product images"
on public.product_images for insert to authenticated
with check (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']));

create policy "Managers can update product images"
on public.product_images for update to authenticated
using (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']))
with check (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']));

create policy "Managers can remove product images"
on public.product_images for delete to authenticated
using (private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER']));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', false, 5242880, array['image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Active users can read product image objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'product-images'
  and private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER', 'INVENTORY', 'PICKER', 'PACKER', 'VIEWER'])
);

create policy "Managers can upload product image objects"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
  and case
    when (storage.foldername(storage.objects.name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    then exists (
      select 1 from public.products
      where id = ((storage.foldername(storage.objects.name))[1])::uuid
    )
    else false
  end
);

create policy "Managers can update product image objects"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
)
with check (
  bucket_id = 'product-images'
  and private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
);

create policy "Managers can delete product image objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and private.has_active_role(array['ADMIN', 'WAREHOUSE_MANAGER'])
);

comment on table public.products is 'Product master. Products are retired through is_active rather than client hard-delete.';
comment on table public.product_images is 'Metadata for private WebP product images stored in the product-images bucket.';
