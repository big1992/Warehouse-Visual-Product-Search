# Codex Execution Instructions --- Warehouse & Visual Product Search

คุณกำลัง implement repository สำหรับ Warehouse & Visual Product Search

เอกสาร source of truth: 1. `PROJECT_PLAN.md` --- product scope,
architecture, phases และ Definition of Done 2. `DATABASE_SCHEMA.md` ---
database contracts, constraints, RLS, RPC และ vector schema 3. ไฟล์นี้ ---
วิธีที่ Codex ต้องทำงานกับ repository

หากเอกสารขัดกัน: - Database/data integrity/security ให้
`DATABASE_SCHEMA.md` มี priority - Product scope/phase/UX behavior ให้
`PROJECT_PLAN.md` มี priority - ห้ามขยาย scope เอง

## Core Rules

-   Next.js + TypeScript strict mode
-   Tailwind CSS + shadcn/ui
-   Supabase PostgreSQL/Auth/Storage/pgvector
-   Deploy target: Vercel
-   Visual Search ห้ามใช้ LLM
-   MVP ห้ามใช้ OCR
-   Barcode exact match ต้องมาก่อน image similarity
-   Visual Search ต้องคืนหลาย candidate และห้าม auto-confirm SKU
-   Browser-side image embedding เป็น default architecture
-   ห้ามโหลด vision model ใหม่ใน Vercel Function ทุก request
-   Vision provider ต้องอยู่หลัง `ImageEmbeddingService`
-   Registration และ Search ต้องใช้ preprocessing implementation เดียวกัน
-   ห้าม hardcode vector dimension จนเลือก model และตรวจ output dimension
    แล้ว
-   ทุก stock mutation ต้อง atomic และมี immutable ledger
-   RLS ต้องเปิดทุก business table
-   ห้าม expose Supabase service-role key ฝั่ง browser
-   ห้ามใช้ `any` โดยไม่มีเหตุผลที่บันทึกไว้
-   Database change ทุกอย่างต้องเป็น migration
-   UI ต้อง mobile-first
-   ทุก async screen ต้องมี loading/error/empty state
-   ห้ามทำ feature นอก phase ที่กำลังได้รับคำสั่ง

## Required Environment Variables

เตรียม `.env.example` โดยไม่มี secret จริง:

``` env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

`SUPABASE_SERVICE_ROLE_KEY` ใช้ server-side เท่านั้น

## Work Protocol

เมื่อเริ่มแต่ละ Phase:

1.  อ่าน `PROJECT_PLAN.md`, `DATABASE_SCHEMA.md` และไฟล์นี้ทั้งหมด
2.  Inspect repository ก่อนแก้
3.  รายงานสั้น ๆ:
    -   current state
    -   files/components ที่เกี่ยวข้อง
    -   migration ที่ต้องเพิ่ม
    -   packages ที่ต้องเพิ่ม
    -   security/RLS impact
    -   test plan
4.  Implement เฉพาะ Phase ที่ร้องขอ
5.  รัน formatter/lint/typecheck/tests/build ตาม scripts ที่มี
6.  แก้ failure ที่เกิดจากงานของตน
7.  ตรวจ secret leakage
8.  สรุป:
    -   สิ่งที่เปลี่ยน
    -   migrations
    -   tests ที่รันและผล
    -   manual verification
    -   known limitations
9.  หยุด ไม่เริ่ม Phase ถัดไปเอง

อย่าลบหรือ rewrite งานเดิมที่ไม่เกี่ยวข้อง

## Git / Change Discipline

-   ทำ changes ขนาดเล็กและมีเหตุผล
-   อย่าแก้ generated files โดยไม่จำเป็น
-   อย่า commit secrets
-   อย่าเปลี่ยน dependency หลักโดยไม่จำเป็น
-   ถ้า repository มี convention อยู่แล้ว ให้ follow convention ก่อนสร้าง
    pattern ใหม่
-   ถ้าพบ ambiguity ที่มีผลต่อ data integrity/security ให้หยุดและรายงาน
    แทนการเดา

## Testing Requirements

ขั้นต่ำตาม feature:

### Auth/RLS

-   unauthenticated denied
-   VIEWER cannot mutate
-   role-specific access
-   service-only operation ไม่ถูกเรียกจาก browser

### Product

-   SKU uniqueness
-   nullable Barcode
-   non-null Barcode uniqueness
-   image upload validation

### Inventory

-   receive
-   transfer
-   adjustment
-   concurrent/atomic behavior
-   insufficient stock
-   ledger creation
-   idempotency เมื่อ workflow รองรับ retry

### Visual Search

-   deterministic preprocessing contract
-   embedding dimension validation
-   reject mismatched model/version
-   Top N result ordering
-   grouping multiple image hits by product
-   threshold behavior
-   unknown/low-confidence result
-   no auto-confirm

### Picking/Packing

-   wrong bin/SKU handling
-   quantity validation
-   duplicate submission/retry
-   task status transitions
-   audit/reference linkage

## Security Requirements

ก่อนจบ Phase ที่เกี่ยวข้อง ให้ตรวจ: - RLS enabled - policies least privilege -
no service-role key in client - server actions/routes validate input -
Storage policies restrict write access - client cannot directly mutate
ledger/audit - stock RPC validates caller and quantity - no arbitrary
storage path trust - no sensitive data in logs

## Visual Search Implementation Contract

เมื่อถึง Visual Search phase:

1.  เลือก model ที่ Transformers.js/browser รองรับจริง
2.  บันทึก model name/version
3.  ตรวจ output vector dimension จาก implementation จริง
4.  สร้าง migration embedding table ด้วย dimension นั้น
5.  สร้าง preprocessing module กลาง
6.  ทำ model lazy-loading เฉพาะหน้าที่ต้องใช้
7.  แสดง model loading state
8.  Cache model ตาม browser/runtime capability
9.  Normalize embedding ตาม requirement ของ model
10. Query เฉพาะ embeddings ของ model/version เดียวกัน
11. RPC group results ต่อ product
12. UI แสดง Top 5 โดย default
13. เรียกคะแนนว่า Similarity ไม่ใช่ Accuracy/Probability
14. Low similarity ต้องแสดง unknown/possible matches
15. บันทึก user confirmation สำหรับ benchmark

หาก browser/device ไม่รองรับ model อย่างเหมาะสม: - แสดง actionable
error/fallback - อย่า silently เปลี่ยนไปใช้ paid AI API - อย่าเพิ่ม cloud
inference provider โดยไม่ได้รับคำสั่ง

## Inventory Integrity Contract

ห้าม implement stock mutation ด้วย client-side read-modify-write

ใช้ PostgreSQL transaction/RPC สำหรับ: - Receive - Transfer - Adjustment -
Pick confirmation

RPC ต้อง: - validate permission - validate input - lock/update relevant
balance rows - prevent invalid negative balance ตาม rule - create
ledger - attach reference - rollback ทั้งหมดเมื่อส่วนหนึ่งล้มเหลว

## UX Requirements

Mobile warehouse screens: - touch targets ใหญ่ - scanner/camera action
เด่น - แสดง SKU + Product Name + รูป + Location ชัด - wrong SKU/bin
ต้องเห็นทันที - destructive/stock adjustment ต้อง confirm - ห้ามซ่อน error
ที่ทำให้ stock ไม่ถูก update - Visual Search result ต้องให้ user เลือก candidate
เอง

## Phase Gate

ห้ามไป Phase ต่อไปจนกว่า Phase ปัจจุบัน: - requirements ครบ - migration
ใช้งานได้ - lint ผ่าน - typecheck ผ่าน - tests ผ่าน - production build ผ่าน -
security checks ที่เกี่ยวข้องผ่าน - README/setup ได้รับการอัปเดตเมื่อจำเป็น

## Initial Command

เริ่มจาก Phase 1 เท่านั้น

ก่อนเขียน code: 1. Inspect repository 2. สรุป current architecture 3. เสนอ
exact files ที่จะสร้าง/แก้ 4. ระบุ packages 5. ระบุ environment variables 6.
เตรียม migration สำหรับ profiles/roles และ RLS baseline 7. ระบุ test cases

จากนั้น implement Phase 1 ตาม `PROJECT_PLAN.md`

Phase 1 ต้องจบด้วย: - Next.js application ทำงาน - Supabase client/server
separation ถูกต้อง - Login/logout - Profile/role - protected routes - RLS
baseline - responsive shell/navigation - `.env.example` - setup
instructions - lint/typecheck/tests/build ผ่าน

เมื่อเสร็จ ให้สรุปผลและ STOP เพื่อรอคำสั่ง Phase 2
