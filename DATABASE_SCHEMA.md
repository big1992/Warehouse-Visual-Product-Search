# Warehouse & Visual Product Search --- Database Schema

> เอกสารนี้เป็น source of truth สำหรับโครงสร้างข้อมูล, constraints, transaction
> boundaries, vector search และ RLS intent เท่านั้น

## 1. Conventions

-   Primary key: UUID (`gen_random_uuid()`)
-   Timestamps: `timestamptz`
-   Quantity: `numeric(18,3)`
-   ใช้ `created_at`, `updated_at` เมื่อเหมาะสม
-   Business tables เปิด RLS
-   Stock mutation ต้องทำผ่าน transaction/RPC ที่ atomic
-   `service_role` ห้ามอยู่ client
-   Vector dimension ต้องกำหนดหลังเลือก embedding model จริง

## 2. Extensions

``` sql
create extension if not exists vector;
```

## 3. Enums / Controlled Values

แนะนำใช้ PostgreSQL enum หรือ check constraint ตาม migration strategy
ของโปรเจกต์

### user_role

-   ADMIN
-   WAREHOUSE_MANAGER
-   INVENTORY
-   PICKER
-   PACKER
-   VIEWER

### image_type

-   FRONT
-   BACK
-   SIDE
-   TOP
-   PACKAGING
-   OTHER

### inventory_transaction_type

-   RECEIVE
-   PICK
-   PACK
-   RETURN
-   TRANSFER_IN
-   TRANSFER_OUT
-   ADJUST_IN
-   ADJUST_OUT
-   DAMAGED

### task_status

-   PENDING
-   ASSIGNED
-   IN_PROGRESS
-   COMPLETED
-   CANCELLED

## 4. Identity

### profiles

``` sql
create table profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text,
    role text not null default 'VIEWER',
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
```

Constraints: - role ต้องอยู่ใน controlled role values

## 5. Product Domain

### products

``` sql
create table products (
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
    updated_at timestamptz not null default now()
);
```

Recommended indexes:

``` sql
create index products_name_idx on products (name);
create index products_model_idx on products (model);
```

สำหรับ fuzzy text search ให้เพิ่ม extension/index ภายหลังเมื่อมี requirement จริง

### product_images

``` sql
create table product_images (
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null references products(id) on delete cascade,
    storage_path text not null,
    image_type text not null default 'OTHER',
    is_primary boolean not null default false,
    created_at timestamptz not null default now()
);
```

Business rule: - Product มีหลายรูปได้ - ควรมี primary image ไม่เกิน 1 รูปต่อ
product โดย enforce ด้วย partial unique index

``` sql
create unique index one_primary_image_per_product
on product_images(product_id)
where is_primary = true;
```

### embedding_models

เก็บ metadata เพื่อป้องกันการเทียบ vector ข้าม model/version

``` sql
create table embedding_models (
    id uuid primary key default gen_random_uuid(),
    model_name text not null,
    model_version text not null,
    vector_dimension integer not null check (vector_dimension > 0),
    preprocessing_version text not null,
    is_active boolean not null default false,
    created_at timestamptz not null default now(),
    unique(model_name, model_version, preprocessing_version)
);
```

Business rule: - production search ใช้ active model ที่กำหนด - เมื่อเปลี่ยน
model/version/preprocessing ต้อง re-embed reference images

### product_image_embeddings

> `VECTOR_DIMENSION` ต้องถูกแทนด้วย dimension จริงก่อน migration นี้ถูกใช้งาน

``` sql
create table product_image_embeddings (
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null references products(id) on delete cascade,
    image_id uuid not null references product_images(id) on delete cascade,
    embedding_model_id uuid not null references embedding_models(id),
    embedding vector(VECTOR_DIMENSION) not null,
    created_at timestamptz not null default now(),
    unique(image_id, embedding_model_id)
);
```

Recommended indexes หลังเลือก metric/model:

``` sql
-- ตัวอย่างสำหรับ cosine distance
create index product_image_embeddings_hnsw_idx
on product_image_embeddings
using hnsw (embedding vector_cosine_ops);
```

อย่าสร้าง index จนกว่าจะยืนยัน dimension และ distance metric

## 6. Warehouse Domain

### warehouses

``` sql
create table warehouses (
    id uuid primary key default gen_random_uuid(),
    code text not null unique,
    name text not null,
    is_active boolean not null default true,
    created_at timestamptz not null default now()
);
```

### warehouse_locations

``` sql
create table warehouse_locations (
    id uuid primary key default gen_random_uuid(),
    warehouse_id uuid not null references warehouses(id),
    zone text,
    rack text,
    shelf text,
    bin text,
    location_code text not null,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    unique(warehouse_id, location_code)
);
```

## 7. Inventory Domain

### inventory

Current balance cache / materialized business state

``` sql
create table inventory (
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null references products(id),
    location_id uuid not null references warehouse_locations(id),
    quantity numeric(18,3) not null default 0,
    updated_at timestamptz not null default now(),
    unique(product_id, location_id)
);
```

Recommended constraint ถ้า business ไม่อนุญาต negative stock:

``` sql
alter table inventory
add constraint inventory_non_negative check (quantity >= 0);
```

### inventory_transactions

Immutable ledger

``` sql
create table inventory_transactions (
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null references products(id),
    location_id uuid references warehouse_locations(id),
    transaction_type text not null,
    quantity numeric(18,3) not null,
    reference_type text,
    reference_id uuid,
    created_by uuid references auth.users(id),
    metadata jsonb,
    created_at timestamptz not null default now()
);
```

Recommended indexes:

``` sql
create index inventory_tx_product_created_idx
on inventory_transactions(product_id, created_at desc);

create index inventory_tx_reference_idx
on inventory_transactions(reference_type, reference_id);
```

Rules: - Ledger row ห้าม update/delete ผ่าน client - Receive/Adjust In เป็น
positive quantity - Pick/Adjust Out/Damaged เป็น negative quantity
หรือกำหนด convention เดียวใน service layer - Transfer ต้องสร้าง OUT และ IN
ภายใต้ transaction เดียวกัน - Balance update + ledger insert ต้อง atomic

## 8. Order Domain

### orders

``` sql
create table orders (
    id uuid primary key default gen_random_uuid(),
    order_no text not null unique,
    status text not null default 'PENDING',
    external_source text,
    external_reference text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
```

### order_items

``` sql
create table order_items (
    id uuid primary key default gen_random_uuid(),
    order_id uuid not null references orders(id) on delete cascade,
    product_id uuid not null references products(id),
    quantity numeric(18,3) not null check (quantity > 0),
    created_at timestamptz not null default now()
);
```

## 9. Picking Domain

### picking_tasks

``` sql
create table picking_tasks (
    id uuid primary key default gen_random_uuid(),
    order_id uuid references orders(id),
    status text not null default 'PENDING',
    assigned_to uuid references auth.users(id),
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz not null default now()
);
```

### picking_items

``` sql
create table picking_items (
    id uuid primary key default gen_random_uuid(),
    picking_task_id uuid not null references picking_tasks(id) on delete cascade,
    order_item_id uuid references order_items(id),
    product_id uuid not null references products(id),
    location_id uuid references warehouse_locations(id),
    required_quantity numeric(18,3) not null check (required_quantity > 0),
    picked_quantity numeric(18,3) not null default 0 check (picked_quantity >= 0),
    completed_at timestamptz
);
```

Rules: - `picked_quantity <= required_quantity` เว้นแต่มี explicit
over-pick rule - Complete item ต้องผูก stock movement/reference เพื่อ trace
ได้ - Picking completion และ stock deduction ต้อง atomic/idempotent

## 10. Packing Domain

### packing_tasks

``` sql
create table packing_tasks (
    id uuid primary key default gen_random_uuid(),
    order_id uuid not null references orders(id),
    status text not null default 'PENDING',
    assigned_to uuid references auth.users(id),
    started_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz not null default now()
);
```

### packing_items

``` sql
create table packing_items (
    id uuid primary key default gen_random_uuid(),
    packing_task_id uuid not null references packing_tasks(id) on delete cascade,
    order_item_id uuid references order_items(id),
    product_id uuid not null references products(id),
    required_quantity numeric(18,3) not null check (required_quantity > 0),
    packed_quantity numeric(18,3) not null default 0 check (packed_quantity >= 0),
    completed_at timestamptz
);
```

## 11. Visual Search Telemetry

### visual_search_logs

``` sql
create table visual_search_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id),
    embedding_model_id uuid references embedding_models(id),
    query_image_path text,
    top_result_product_id uuid references products(id),
    selected_product_id uuid references products(id),
    top_similarity double precision,
    result_snapshot jsonb,
    created_at timestamptz not null default now()
);
```

Purpose: - วัด Top-1/Top-5 - วิเคราะห์ false match - ปรับ threshold - ตรวจ
performance/model version

`result_snapshot` ควรเก็บ candidate IDs + similarity ที่จำเป็น
ไม่ควรเก็บข้อมูลส่วนเกิน

## 12. Audit

### audit_logs

``` sql
create table audit_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id),
    action text not null,
    entity_type text not null,
    entity_id uuid,
    old_value jsonb,
    new_value jsonb,
    metadata jsonb,
    created_at timestamptz not null default now()
);
```

Client ไม่ควรมีสิทธิ์แก้หรือลบ audit records

## 13. Vector Search RPC Contract

Function: `match_product_images`

Input: - `query_embedding` - `embedding_model_id` - `match_threshold` -
`match_count`

Output ต่อ product: - product_id - sku - name - primary/storage image -
similarity - optional location summary

Behavior: 1. ค้นเฉพาะ embeddings ของ model/version เดียวกับ query 2.
ค้นเฉพาะ active products 3. คำนวณ cosine similarity 4. รวมหลาย image
matches เป็น product เดียว 5. ใช้ `MAX(similarity)` ต่อ product ใน MVP 6.
filter threshold 7. order descending 8. limit Top N

Conceptual SQL:

``` sql
with image_matches as (
    select
        pie.product_id,
        pie.image_id,
        1 - (pie.embedding <=> query_embedding) as similarity
    from product_image_embeddings pie
    join products p on p.id = pie.product_id
    where pie.embedding_model_id = match_product_images.embedding_model_id
      and p.is_active = true
)
select
    product_id,
    max(similarity) as similarity
from image_matches
where similarity >= match_threshold
group by product_id
order by similarity desc
limit match_count;
```

Codex ต้องปรับ syntax/parameter naming ให้ valid PostgreSQL และหลีกเลี่ยงชื่อ
parameter ชน column

## 14. Atomic Stock RPCs

แนะนำไม่ให้ browser ทำ: 1. select balance 2. update inventory 3. insert
ledger

เป็น 3 calls แยกกัน

ให้สร้าง database RPC เช่น: - `receive_stock` - `adjust_stock` -
`transfer_stock` - `confirm_pick`

แต่ละ function ต้อง: - ตรวจ auth/permission - lock row ที่เกี่ยวข้อง - validate
quantity - update balance - insert ledger - insert audit/reference
เมื่อจำเป็น - commit/rollback ทั้งชุด - รองรับ idempotency สำหรับ workflow ที่
retry ได้

## 15. RLS Intent Matrix

### products / product_images

-   Authenticated: read ตาม role
-   ADMIN / WAREHOUSE_MANAGER: create/update
-   Delete จำกัด ADMIN หรือใช้ soft-delete

### inventory / warehouse locations

-   Warehouse roles: read
-   Mutation ผ่าน RPC ที่กำหนด
-   VIEWER: read only

### inventory_transactions

-   Warehouse roles: read
-   direct insert/update/delete จาก client: deny
-   insert ผ่าน controlled RPC

### picking

-   PICKER: ดู task ที่ assign ให้ตนและแก้เฉพาะ workflow ที่อนุญาต
-   MANAGER/ADMIN: ดู/จัดการทั้งหมด

### packing

-   PACKER: ดู task ที่ assign ให้ตนและแก้เฉพาะ workflow ที่อนุญาต
-   MANAGER/ADMIN: ดู/จัดการทั้งหมด

### embeddings

-   authenticated users ที่ใช้ Visual Search: read ผ่าน RPC
-   direct vector table access ควรจำกัด
-   create/update embeddings: ADMIN/authorized workflow

### audit_logs

-   ADMIN/MANAGER: read
-   client direct mutation: deny

## 16. Storage Policies

Bucket: `product-images`

Recommended: - authenticated read ตาม requirement - upload/update/delete
เฉพาะ role ที่จัดการ Product - path ต้องผูก product ID - validate
MIME/type/size ฝั่ง application และ storage policy เท่าที่ทำได้

Query images สำหรับ Visual Search: - ค่าเริ่มต้นไม่ต้อง upload หาก embedding
ทำใน browser - upload เฉพาะเมื่อเปิด telemetry/debug feature และมี retention
policy ชัดเจน

## 17. Migration Order

1.  extensions
2.  enums/check helpers
3.  profiles
4.  products
5.  product_images
6.  embedding_models
7.  product_image_embeddings หลังล็อก dimension
8.  warehouses / locations
9.  inventory / ledger
10. orders / items
11. picking
12. packing
13. visual_search_logs
14. audit_logs
15. indexes
16. RPCs
17. RLS policies
18. storage policies
19. seed data

## 18. Schema Acceptance Checks

ก่อนถือว่า schema พร้อม: - duplicate SKU ถูก reject - duplicate non-null
Barcode ถูก reject - Product cascade ลบ image/embedding ตาม policy
ที่เลือก - stock ติดลบถูกป้องกันถ้า business rule ไม่อนุญาต - transfer ไม่สามารถ
commit แค่ฝั่งเดียว - ledger direct mutation จาก client ถูก block - vector
search ไม่ mix คนละ model - RLS test อย่างน้อย ADMIN/PICKER/PACKER/VIEWER -
service role key ไม่ปรากฏใน client bundle
