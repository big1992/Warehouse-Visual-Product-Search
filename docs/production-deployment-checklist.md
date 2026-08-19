# Production Deployment Checklist

Phase 8 prepares the MVP for deployment but does not deploy it. Complete this checklist against the intended Supabase and Vercel projects before promoting production traffic.

## 1. Release evidence

- [ ] `npm.cmd ci` completes from the committed lockfile on Node.js 22+
- [ ] `npm.cmd run verify` passes without warnings
- [ ] `npx.cmd supabase test db` passes against an isolated local database
- [ ] `npx.cmd supabase db advisors --linked --type all --level warn` reports no unresolved warnings
- [ ] Migration history contains Phase 1 through Phase 8 in order
- [ ] No `.env.local`, service-role/secret key, test credential, model cache, screenshot, or benchmark input is committed

## 2. Supabase production configuration

- [ ] Review the linked project ref before `supabase db push`; never infer the target from a local directory
- [ ] Take a restorable database backup or confirm Point-in-Time Recovery before applying migrations
- [ ] Apply migrations during an approved change window and record the migration versions
- [ ] Confirm RLS is enabled on every exposed `public` business table
- [ ] Confirm `anon` has no business-table access and privileged RPCs have explicit `EXECUTE` grants only
- [ ] Confirm immutable ledger/audit triggers are enabled
- [ ] Confirm `product-images` remains private and Storage policies restrict WebP paths to authorized product managers
- [ ] Create production users through Supabase Auth and assign roles only from a trusted administrative path
- [ ] Configure Site URL and redirect allow-list for the exact production and preview origins
- [ ] Configure SMTP and email templates if password recovery or invited-user delivery is enabled

## 3. Vercel configuration

- [ ] Set `NEXT_PUBLIC_SUPABASE_URL` and the publishable/anon key for Preview and Production separately
- [ ] Keep `SUPABASE_SERVICE_ROLE_KEY` unset; no Phase 1–8 runtime path requires it
- [ ] Pin Node.js to a supported 22+ release and install strictly from `package-lock.json`
- [ ] Confirm the production domain uses HTTPS; camera access requires a secure context
- [ ] Confirm the pinned Hugging Face model revision is reachable from target warehouse devices on first load
- [ ] Test browser model caching and available device memory on the supported mobile fleet

## 4. Security and privacy gate

- [ ] Test anonymous, `VIEWER`, inactive, `INVENTORY`, `PICKER`, `PACKER`, manager, and admin access
- [ ] Verify browser bundles and runtime logs contain no secret/service-role key or credentials
- [ ] Verify query photos remain device-local and are absent from Storage and telemetry
- [ ] Verify direct inventory, ledger, audit, embedding, picking, and packing mutations are denied
- [ ] Verify Receive/Transfer/Adjust/Pick retries are idempotent and never create negative stock
- [ ] Review audit retention, access, and incident-response ownership

## 5. Performance gate

- [ ] Capture `EXPLAIN (ANALYZE, BUFFERS)` for dashboard metrics and audit filters using production-like volume in a non-production clone
- [ ] Confirm task status, daily order/search, and audit keyset indexes are used at realistic cardinality
- [ ] Run the Visual Search benchmark with at least 100 representative SKUs and retain the report
- [ ] Test camera, Barcode-first lookup, visual fallback, Picking, and Packing on warehouse Wi-Fi and target phones
- [ ] Set latency/error alerts for Vercel functions, Supabase database/API, Auth, and Storage

## 6. Smoke test after promotion

- [ ] Admin login → product + WebP references → embeddings → receive stock
- [ ] Barcode exact lookup succeeds before visual inference
- [ ] Unknown Barcode falls back to Top-5 visual candidates without auto-confirmation
- [ ] Picker wrong Bin/SKU is blocked; correct Pick updates balance and immutable ledger once
- [ ] Packer wrong Order/SKU is blocked; correct Pack completes the order without a second stock deduction
- [ ] Dashboard totals match direct trusted SQL samples and Audit trail shows the workflow references
- [ ] Logout clears the session and protected routes redirect unauthenticated users

## 7. Rollback and incident readiness

- [ ] Record the last known-good Vercel deployment and Supabase migration version
- [ ] Prefer application rollback for UI/runtime issues; do not reverse a data migration until its data consequences are reviewed
- [ ] For a database incident, stop writes, preserve audit/ledger evidence, and restore using the approved backup/PITR procedure
- [ ] Re-run the smoke test after rollback and document any reconciled orders or inventory movements
