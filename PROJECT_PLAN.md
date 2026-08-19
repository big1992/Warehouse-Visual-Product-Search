# Warehouse & Visual Product Search --- Project Plan

## 1. เป้าหมายโครงการ

สร้าง Web Application แบบ Mobile-first สำหรับงานคลังสินค้า โดยครอบคลุม:

-   Product Master และรูปสินค้า
-   Warehouse Location
-   Inventory และ Stock Ledger
-   Barcode Search
-   Visual Product Search จากรูปโดยไม่พึ่ง OCR หรือ LLM
-   Picking
-   Packing
-   Dashboard และ Audit Trail

Visual Search มีหน้าที่ช่วยค้นหา Candidate SKU เท่านั้น ระบบต้องไม่ยืนยัน SKU
อัตโนมัติจากความคล้ายของรูป

## 2. Technology Stack

### Frontend

-   Next.js
-   TypeScript strict mode
-   Tailwind CSS
-   shadcn/ui
-   PWA / Responsive Mobile

### Hosting

-   Vercel

### Backend / Data

-   Supabase PostgreSQL
-   Supabase Auth
-   Supabase Storage
-   Supabase RPC
-   pgvector

### Visual Search

-   Transformers.js
-   CLIP/SigLIP-compatible image embedding model
-   Browser-side inference เป็นค่าเริ่มต้น
-   pgvector cosine similarity search

### Barcode

-   BarcodeDetector API เมื่อ browser รองรับ
-   ZXing fallback

## 3. Architecture Principles

1.  Barcode exact match มี priority สูงกว่า Visual Search
2.  OCR ไม่อยู่ใน MVP
3.  LLM ไม่อยู่ใน Visual Search pipeline
4.  Image embedding ควรสร้างใน browser เมื่ออุปกรณ์รองรับ
5.  ห้ามโหลด vision model หนักใหม่ใน Vercel Function ทุก request
6.  Product registration และ Search ต้องใช้ image preprocessing ชุดเดียวกัน
7.  Visual Search คืน Top 5 candidates
8.  Similarity score ไม่ใช่ probability และห้ามแสดงเป็น "accuracy"
9.  ทุก Stock mutation ต้องมี Inventory Transaction
10. Permission ต้อง enforce ด้วย Supabase RLS ไม่ใช่ UI อย่างเดียว
11. Vision integration ต้องอยู่หลัง `ImageEmbeddingService` abstraction
12. Model name/version/dimension ต้องถูกบันทึกเพื่อรองรับ re-embedding

## 4. User Roles

-   `ADMIN` --- จัดการระบบ ผู้ใช้ สินค้า คลัง และข้อมูลทั้งหมด
-   `WAREHOUSE_MANAGER` --- จัดการคลัง Stock Picking Packing และดู
    Dashboard
-   `INVENTORY` --- Receive / Transfer / Adjustment / Stock Count
-   `PICKER` --- รับและดำเนิน Picking Task
-   `PACKER` --- รับและดำเนิน Packing Task
-   `VIEWER` --- ดูข้อมูลตามสิทธิ์โดยไม่แก้ไข

## 5. Main Modules

### 5.1 Authentication & Authorization

-   Email/password login ด้วย Supabase Auth
-   Profile + Role
-   Protected routes
-   RLS ทุก business table
-   Server-side elevated operations เฉพาะที่จำเป็น

### 5.2 Product Master

Routes: - `/products` - `/products/new` - `/products/[id]` -
`/products/[id]/edit`

ข้อมูลหลัก: - SKU - Barcode - Name / Description - Brand / Category /
Model - Color / Size - Unit / Weight - Active status - Product images

SKU ต้อง unique และ Barcode ต้อง unique เมื่อไม่เป็น null

### 5.3 Product Images

สินค้า 1 SKU มีหลายรูป เช่น Front, Back, Side, Top, Packaging, Other

Storage convention: `product-images/{product_id}/{image_id}.webp`

ก่อนบันทึก: - Fix orientation - Resize สูงสุดประมาณ 1024px - Convert WebP -
ใช้ preprocessing เดียวกับ Search ก่อนสร้าง embedding

### 5.4 Warehouse & Inventory

Hierarchy: `Warehouse → Zone → Rack → Shelf → Bin`

ตัวอย่าง Location Code: `A-03-02-08`

รองรับ: - Receive - Transfer - Adjustment - Stock lookup - Transaction
history

ห้ามแก้ยอด stock โดยไม่มี ledger entry

### 5.5 Barcode Search

Flow:

`Camera → Detect barcode → Exact lookup → Product`

ถ้าอ่าน Barcode ไม่ได้หรือไม่พบ: `→ Visual Search`

### 5.6 Visual Product Search

#### Registration

`Product Image → Preprocess → Embedding → Store vector`

สินค้า 1 SKU เก็บ embedding ได้หลายตัวตามจำนวนรูป

#### Search

`Camera/Upload → Preprocess → Embedding → Supabase RPC → Top 5 Products`

ผลจากหลายรูปของ SKU เดียวกันต้อง group เป็น Product แล้วใช้ similarity ที่ดีที่สุดใน
MVP

Confidence label เบื้องต้น: - `>= 0.90` High similarity - `0.75–0.89`
Medium similarity - `< 0.75` Low similarity

ค่าเหล่านี้เป็น UI threshold เริ่มต้น ต้องปรับจาก benchmark จริง

ถ้าคะแนนต่ำ ระบบต้องบอกว่าไม่พบผลที่มั่นใจ และยังสามารถแสดง Possible Results ได้

### 5.7 Picking

Routes: - `/picking` - `/picking/[taskId]`

Flow:
`Queue → Accept → Location → Scan Bin → Scan Product → Qty → Confirm → Next`

Stock deduction ต้อง atomic และป้องกัน negative stock ตาม business rule

### 5.8 Packing

Routes: - `/packing` - `/packing/[taskId]`

Flow:
`Scan Order → Required Items → Scan Product → Validate SKU/Qty → Complete`

Visual Search ใช้เป็น fallback เมื่อ barcode อ่านไม่ได้ ไม่ใช่การยืนยันสินค้าอัตโนมัติ

### 5.9 Dashboard

Route: `/dashboard`

MVP metrics: - Orders Today - Waiting / Active Picking - Waiting /
Active Packing - Packed - Product count - Total stock - Low / Out of
stock - Visual Searches Today - Visual Search confirmation metrics

### 5.10 Audit

เก็บกิจกรรมสำคัญ เช่น: - CREATE/UPDATE PRODUCT - STOCK
RECEIVE/TRANSFER/ADJUST - PICK - PACK - VISUAL_SEARCH_CONFIRM

## 6. Suggested Project Structure

``` text
warehouse-visual-search/
├── app/
│   ├── login/
│   ├── dashboard/
│   ├── products/
│   ├── inventory/
│   ├── picking/
│   ├── packing/
│   └── search/image/
├── components/
│   ├── camera/
│   ├── product/
│   ├── inventory/
│   ├── picking/
│   └── packing/
├── lib/
│   ├── supabase/
│   ├── vision/
│   ├── barcode/
│   └── warehouse/
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed.sql
├── tests/
└── README.md
```

Vision layer ควรมี interface ประมาณ:

``` ts
export interface ImageEmbeddingService {
  loadModel(): Promise<void>;
  generateEmbedding(image: Blob): Promise<number[]>;
}
```

## 7. Delivery Phases

### Phase 1 --- Foundation

-   Next.js / TypeScript / Tailwind / shadcn
-   Supabase client/server setup
-   Auth
-   Profiles / Roles
-   RLS baseline
-   Protected routes
-   Layout / navigation
-   Vercel deployment

Definition of Done: - Login/logout ทำงาน - Role และ protected route
ทำงาน - RLS ถูกทดสอบ - build/lint/tests ผ่าน - deploy ได้

### Phase 2 --- Product Master

-   Product CRUD
-   Image upload
-   Storage policies
-   SKU / Barcode validation
-   Product search

Definition of Done: - เพิ่ม/แก้ไข/ดูสินค้าได้ - หลายรูปต่อสินค้า - ค้น
SKU/Barcode/Name ได้

### Phase 3 --- Warehouse Inventory

-   Warehouse / Location
-   Inventory balance
-   Receive
-   Transfer
-   Adjustment
-   Ledger

Definition of Done: - รู้ SKU อยู่ Bin ใดและจำนวนเท่าไร - Stock mutation
ทุกครั้งมี ledger - concurrent mutation ไม่ทำให้ข้อมูลเสีย

### Phase 4 --- Visual Search Prototype

-   เลือก model และล็อก dimension
-   Browser model loading
-   Shared preprocessing
-   Generate/store embeddings
-   Vector RPC
-   Top 5
-   Group results by Product
-   Benchmark harness

Definition of Done: - Reference image สร้าง vector ได้ - Query image คืน
Top 5 ได้ - model metadata ถูกเก็บ - มี benchmark report

### Phase 5 --- Camera & Barcode Search

-   Mobile camera
-   Upload fallback
-   Barcode first
-   Visual fallback
-   Result cards
-   Product confirmation
-   Search logs

### Phase 6 --- Picking

-   Queue / assignment
-   Bin validation
-   SKU validation
-   Quantity
-   Atomic stock movement
-   History

### Phase 7 --- Packing

-   Queue
-   Order/item validation
-   Wrong SKU warning
-   Completion
-   Audit

### Phase 8 --- Dashboard & Hardening

-   Metrics
-   Audit viewer
-   Error/empty/loading states
-   Security review
-   Performance review
-   Production deployment checklist

## 8. Visual Search Benchmark

เริ่มด้วยอย่างน้อย 100 SKU

ต่อ SKU: - Reference 3--5 รูป - Test 5--10 รูปที่ไม่ซ้ำกับ Reference

ทดสอบ: - สีใกล้กัน - รุ่นเหมือนกันต่าง size - ต่าง brand แต่ทรงคล้าย -
front/back/angle - แสงน้อย - blur - พื้นหลังรก - ถูกบังบางส่วน -
หลายสินค้าในภาพ - unknown product

Metrics: - Top-1 Accuracy - Top-3 Accuracy - Top-5 Accuracy - Search
latency - Model load time - Embedding time - Unknown-product behavior

เป้าหมาย MVP เบื้องต้น: - Top-5 \>= 95% - Top-1 \>= 80% - Vector search \<
1s - Embedding หลัง model loaded \< 3s บนอุปกรณ์เป้าหมาย

ตัวเลขเป็น target สำหรับ benchmark ไม่ใช่ guarantee

## 9. Seed Data

Development seed: - 1 Warehouse - 3 Zones - 10 Locations - 20 Products -
3 Images/Product - Inventory samples - Users/roles สำหรับ ADMIN, PICKER,
PACKER

## 10. MVP Scope

### Include

-   Authentication / Roles
-   Product / Images
-   Warehouse Location
-   Inventory / Ledger
-   Barcode Search
-   Visual Search
-   Picking
-   Packing
-   Basic Dashboard
-   Audit

### Exclude

-   OCR
-   LLM / Chatbot
-   Auto SKU confirmation
-   Object detection
-   Face recognition
-   Demand forecasting
-   Auto replenishment
-   Route optimization
-   Marketplace integrations
-   TikTok/Shopee integrations

## 11. Final Definition of Done

ระบบ MVP ต้องทำ flow นี้ได้ครบ:

`Admin Login → Create Product → Upload Reference Images → Generate Embeddings → Receive Stock → Assign Bin → Employee Login → Barcode or Camera Search → Top 5 Visual Candidates when needed → User Confirms SKU → View Stock/Bin → Pick → Pack → Inventory Updated → Audit Available`
