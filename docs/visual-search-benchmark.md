# Visual Search Benchmark Report

Date: 2026-08-19

Phase: 4 prototype

Status: Runtime and harness smoke verification complete; production accuracy benchmark pending dataset collection.

## Locked model contract

- Model: `Xenova/clip-vit-base-patch32`
- Revision: `d15189d7028b43f1d3e65039190477f6af591c2a`
- Transformers.js: `3.8.1`
- Quantization: `q8`
- Preprocessing: `product-image-webp-v1+clip-processor-v1`
- Distance: cosine over L2-normalized vectors
- Output observed from the pinned implementation: `[1, 512]`

The output dimension was measured by executing the pinned model before the `vector(512)` migration was written. The observed unnormalized output norm was approximately `11.977`; the application normalizes every vector and the database RPC accepts norms only within `0.999–1.001`.

## Browser smoke run

Environment: local Next.js development server, local Supabase stack, in-app Chromium browser.

Two disposable products were indexed with distinct public test images. An exact reference-image query returned:

| Rank | Candidate | Similarity |
| --- | --- | ---: |
| 1 | `VIS-CAT` | 100.00% |
| 2 | `VIS-SPORT` | 34.32% |

Warm-run timing for that query:

- Shared preprocessing: 47 ms
- Model plus embedding: 687 ms
- Vector RPC: 30 ms
- Total: 763 ms

A solid-color unknown query returned only low-similarity possible results (51.42% and 40.08%) and displayed the required “not confident” warning without selecting or confirming a product. Warm-run timing was 246 ms total, including 201 ms for model plus embedding and 23 ms for vector search.

The benchmark UI also completed a two-case harness smoke run, rendered Top-1/Top-3/Top-5 metrics, and exposed JSON report download. Those two disposable cases are not an accuracy dataset and their hit rate must not be used as a product-quality claim.

## Required production benchmark

Collect at least 100 representative SKUs, 3–5 reference images per SKU, and 5–10 non-reference test images per SKU. Include similar colors/models, size variants, different angles, low light, blur, clutter, occlusion, multiple products, and unknown products. Report Top-1/Top-3/Top-5 hit rate, cold model-load time, warm embedding time, vector-search latency, and unknown-product behavior by device class.

The initial UI thresholds (High at 0.90, Medium at 0.75, Low below 0.75) remain provisional until that dataset is measured.
