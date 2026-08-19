# Warehouse Visual Product Search

Mobile-first warehouse application built with Next.js, TypeScript, Tailwind CSS, shadcn/ui, Transformers.js, ZXing, and Supabase. Phase 8 completes the MVP with live operational metrics, immutable Audit trail viewing, and production hardening guidance.

## Included through Phase 8

- Email/password login and logout with Supabase Auth
- Browser/server Supabase client separation with SSR cookie refresh
- Protected routes using Next.js `proxy.ts` and a server layout check
- Database-backed profiles and controlled warehouse roles
- RLS baseline that allows authenticated users to read only their own profile
- Client updates limited to `display_name`; roles and active state stay server-managed
- Responsive desktop/mobile application shell
- Loading, error, empty-access, and not-found states
- PWA manifest baseline
- Product list, exact SKU/Barcode lookup, and name search
- Product create, view, edit, active/inactive status, and role enforcement
- Multiple typed product images in a private Supabase Storage bucket
- Shared browser preprocessing: orientation-aware decode, 1024px maximum dimension, and WebP output
- Product and image RLS for active users, with writes limited to `ADMIN` and `WAREHOUSE_MANAGER`
- Warehouse and bin-level Location management
- Stock lookup by SKU, Barcode, product name, warehouse, or Location
- Atomic Receive, Transfer, and Adjustment RPCs
- Non-negative inventory balances and an immutable signed ledger
- Request UUID idempotency and stable row-lock ordering for concurrent mutations
- Inventory writes limited to `ADMIN`, `WAREHOUSE_MANAGER`, and `INVENTORY`
- Pinned `Xenova/clip-vit-base-patch32` q8 browser model with a verified 512-dimensional output
- Lazy model loading and browser/runtime caching through Transformers.js
- L2-normalized reference/query embeddings with a shared preprocessing contract
- Restricted embedding upsert RPC for `ADMIN` and `WAREHOUSE_MANAGER`
- Cosine HNSW index and authenticated Top 5 RPC grouped by best image per active product
- Visual Search UI with High/Medium/Low similarity labels and explicit unknown handling
- Benchmark harness for Top-1/Top-3/Top-5 hit rate, embedding/search latency, and JSON export
- Mobile rear-camera scanner with upload/capture and manual scanner-keyboard fallbacks
- Native `BarcodeDetector` first, with lazy-loaded local ZXing decoding when the browser API is unavailable
- Exact active-product Barcode lookup before any visual inference
- Automatic Visual Search fallback when a Barcode is unreadable or unknown
- RLS-isolated search telemetry through authenticated RPCs; clients cannot directly read or mutate logs
- Idempotent request UUIDs and linked Barcode-to-Visual fallback traces
- Explicit product confirmation restricted to products in the immutable result snapshot
- Query images remain on the device and are never uploaded to Supabase Storage
- Order and Picking task records with constrained lifecycle states
- Manager task creation and assignment to active `PICKER` users
- Atomic queue acceptance that prevents two Pickers from claiming the same task
- Mobile Picking flow: Location → scan Bin → scan SKU/Barcode → quantity → explicit confirmation
- Immediate wrong Bin, wrong SKU/Barcode, and quantity mismatch rejection
- Atomic stock deduction, immutable `PICK` ledger row, and audit linkage to each Picking item
- Request UUID idempotency so retries never deduct stock or write ledger rows twice
- Picking history with item/task/order completion transitions

- Packing task creation from `PICKED` orders, assignment, Order scan, SKU/Barcode and exact-quantity validation
- Idempotent Packing confirmation, immutable `PACK` audit linkage, task history, and `PACKED` order transition
- Visual Search fallback for unreadable barcodes remains candidate-only and never auto-confirms a product
- Packing intentionally does not deduct inventory again because the Pick confirmation already performs the stock movement

- Manager-only live metrics for orders, Picking/Packing, products, stock alerts, and Visual Search confirmation
- Immutable Audit trail viewer with exact filters, mobile cards, and keyset pagination
- Dashboard/Audit loading, error, empty, and role-restricted states
- Performance indexes, database advisors gate, and a production deployment/rollback checklist

## Requirements

- Node.js 22 or newer
- Docker Desktop (only when running the local Supabase stack)
- A Supabase project or the Supabase CLI local stack

## Setup

1. Install dependencies:

   ```powershell
   npm.cmd install
   ```

2. Copy `.env.example` to `.env.local` and enter the project URL and public anon key:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-key
   SUPABASE_SERVICE_ROLE_KEY=
   ```

   `SUPABASE_SERVICE_ROLE_KEY` is reserved for future server-only administrative workflows. The application does not read it through Phase 8. Never expose it through a `NEXT_PUBLIC_` variable.

3. Apply the database migration. For a local stack:

   ```powershell
   npx.cmd supabase start
   npx.cmd supabase db reset
   ```

   For a linked hosted project, review the target first, then run `npx.cmd supabase db push`.

4. Create a user in Supabase Auth. The migration trigger creates a `VIEWER` profile automatically. Assign a role only from trusted SQL or the Supabase dashboard:

   ```sql
   update public.profiles
   set role = 'ADMIN'
   where id = '<auth-user-uuid>';
   ```

5. Start the app:

   ```powershell
   npm.cmd run dev
   ```

   Open `http://localhost:3000`.

6. Open a product detail page as `ADMIN` or `WAREHOUSE_MANAGER` and select **สร้าง Visual embedding** for each reference image. Then open `/search/image` to scan with the rear camera, take a photo, or upload an image.

   On first use, the browser downloads the pinned CLIP model revision from Hugging Face. Later uses reuse the browser/runtime cache where supported. A network or device failure is shown to the user; the application does not silently switch to a cloud inference provider.

   Camera access requires a secure context (`https://` or localhost) and user permission. If permission is denied or no camera is available, the upload path remains available. Uploaded and captured images are decoded locally: Barcode first, then browser-side CLIP only when needed.

## Verification

Run the complete application gate:

```powershell
npm.cmd run verify
```

With Docker and the local Supabase stack running, execute the pgTAP database suite:

```powershell
npx.cmd supabase test db
```

The database suite verifies:

- Auth user creation produces a default `VIEWER` profile
- a signed-in user can read and update only their own profile
- `anon` cannot read profiles
- the client cannot update `role` or `is_active`
- unknown role values are rejected
- SKU and non-null Barcode uniqueness while allowing multiple null Barcodes
- `VIEWER` read-only and manager/admin product writes
- one primary image per product and row-bound image paths
- private WebP-only Storage bucket and Storage RLS policies
- direct client balance/ledger writes are denied
- Receive, Transfer, and Adjustment update balance and ledger atomically
- insufficient stock rolls back the complete operation
- retrying the same request UUID does not duplicate stock or ledger rows
- transfer rows are locked in stable Location UUID order
- embedding tables are RLS-protected and unavailable for direct authenticated access
- model revision, preprocessing version, quantization, and 512 dimensions must match
- embedding upsert rejects unauthorized roles, mismatched images/models, and non-normalized vectors
- visual search groups multiple image hits by product, orders by best cosine similarity, applies thresholds, and limits Top N
- `anon` and inactive users cannot call Visual Search RPCs
- authenticated users cannot directly select, insert, or update search telemetry
- exact Barcode hits and unknown Barcode outcomes are logged idempotently
- an unknown Barcode may parent a Visual fallback, while a matched Barcode may not
- query images cannot be persisted in telemetry
- confirmation is allowed only for the caller and a product contained in the result snapshot
- Picking tables deny direct client mutation and expose only manager-wide or Picker-assigned rows
- Packing tables deny direct client mutation and expose only manager-wide or Packer-assigned rows
- Dashboard metrics and Audit RPCs deny anonymous, Viewer, inactive, Picker, Packer, and Inventory callers
- Audit pagination uses a stable `(created_at, id)` cursor and remains read-only
- waiting tasks can be assigned only to active `PICKER` profiles
- wrong Bin/SKU/quantity and insufficient stock roll back the complete Pick confirmation
- successful Pick confirmation updates balance, ledger, audit, item, task, and order atomically
- duplicate task/confirmation request UUIDs do not create or deduct twice
- Pick ledger `reference_id` points to the exact Picking item for traceability

Browser verification should additionally confirm login, camera-denial/upload fallback, Barcode-first routing, explicit confirmation, mobile Picking and Packing queue/scan flows, wrong Bin/Order/SKU messaging, completed history, lazy model loading, role-based controls, and logout session clearing.

### Visual Search contract

- Model: `Xenova/clip-vit-base-patch32`
- Revision: `d15189d7028b43f1d3e65039190477f6af591c2a`
- Runtime: `@huggingface/transformers` 3.8.1, q8 vision model
- Output: 512 dimensions, L2-normalized before storage/search
- Preprocessing: `product-image-webp-v1+clip-processor-v1`
- Distance: cosine; UI calls the returned value **Similarity**, never probability or accuracy
- Result policy: Top 5 candidate products, grouped by their best reference-image hit; no automatic SKU confirmation

### Camera and Barcode Search contract

- Input priority: rear camera, with capture, image-upload, and manual/scanner-keyboard fallbacks
- Decode priority: native `BarcodeDetector`, then lazy-loaded `@zxing/browser` 0.1.5 / `@zxing/library` 0.21.3
- Routing: decoded Barcode → exact lookup; unreadable or unknown Barcode → Visual Search
- Privacy: query image bytes and paths are never stored by search telemetry
- Telemetry: request UUID, mode, outcome, minimal result IDs/similarity, latency, and explicit selection only
- Confirmation: never automatic; the selected active product must exist in the immutable search snapshot

Use `/search/image/benchmark` with test images that are separate from reference images. The initial smoke report is documented in `docs/visual-search-benchmark.md`; production thresholds require the planned real warehouse dataset.

### Inventory RPC contract

The browser and Server Actions must never perform read-modify-write against `inventory`. Use the authenticated Supabase RPCs:

- `receive_stock(product, location, quantity, request_id, note)`
- `transfer_stock(product, source, destination, quantity, request_id, note)`
- `adjust_stock(product, location, quantity_delta, request_id, note)`

Each request must use a stable UUID while it is being retried. Positive adjustments add stock; negative adjustments remove stock and are rejected if they would make the balance negative.

### Picking RPC contract

The browser never updates Picking tables, inventory, ledger, or audit directly. Server Actions validate input and call controlled authenticated RPCs:

- `create_picking_task(request_id, order_no, items, assigned_to)` — manager-only Order/task creation
- `assign_picking_task(task_id, picker_id)` — manager-only assignment to an active Picker
- `accept_picking_task(task_id)` — atomic self-claim/start for a Picker
- `confirm_pick_item(request_id, item_id, location_code, product_code, quantity)` — validates the assigned task, exact Bin, SKU/Barcode and full remaining quantity, then deducts stock and advances workflow state atomically

Pick confirmation writes a negative `PICK` ledger entry with `reference_type = 'PICKING_ITEM'`. The reference ID is the Picking item ID; request UUID and task ID are retained in minimal metadata for retry and audit traceability.

### Packing RPC contract

The browser cannot mutate Packing or audit tables directly. Server Actions validate input and call authenticated RPCs:

- `create_packing_task(request_id, order_id, assigned_to)` — manager-only creation from an existing `PICKED` order
- `assign_packing_task(task_id, packer_id)` — manager-only assignment to an active Packer
- `accept_packing_task(task_id, order_no)` — validates the scanned Order before self-claim/start
- `confirm_pack_item(request_id, item_id, product_code, quantity)` — validates assigned task, SKU/Barcode, and full remaining quantity, audits the item, then advances the task/order

Packing completion writes one immutable `PACK` audit per item and intentionally does not mutate inventory or create a second stock ledger entry. Stock left the bin during the atomic Pick confirmation.

## Deployment

Deploy to Vercel and configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the target environment. Add the production origin to Supabase Auth URL configuration. Keep the service-role key absent unless a later, reviewed server-only workflow requires it.

Before promotion, complete [the production deployment checklist](docs/production-deployment-checklist.md). Phase 8 does not deploy or mutate a hosted project automatically.
