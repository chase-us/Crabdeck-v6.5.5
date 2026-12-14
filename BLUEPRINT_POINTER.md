# Crabdeck Claw Cloud City v6.6.3 — Blueprint Pointer (<1,500 Tokens)

**Target Context:** Local `chase2x2` 3B/8B models (`num_ctx=4096`), `hermes3:3b`, `crabdeck-sec:3b`, `crabdeck-tsx:3b`.
**Copyright:** (c) 2026 Christopher Clark, Fast Chase LLC | **License:** MIT OR Apache-2.0.

## 1. Dual-Engine Split
- **Hermes (Brains):** Long-horizon planning, DAG decomposition, multi-clan synthesis, and intent markers (`[PLAN_APPROVED]`, `[EXECUTION_READY]`, `[ESCALATE_OPERATOR]`). Never performs unapproved mutations.
- **OpenClaw / Paperclip (Arms):** Sandboxed worker execution with `max_steps`, `timeout_seconds`, capped exponential backoff + jitter, and 2-of-3 Ed25519 approval gates (HTTP 202 pending, HTTP 501 unbuilt).
- **Octo-Engine Swarm Orchestrator:** Forms cross-clan sub-swarms, runs consensus lead election, draws District Council token budgets, and creates `city/swarm-pr-*` git commit pipelines.

## 2. Hard Invariants (Never Violate)
1. **No SaaS / Paywalls:** `CRABDECK_SAAS=0`, `CRABDECK_LEGACY_BILLING=0`. Zero Stripe/billing code.
2. **Model Policy:** Default cloud model `CRABDECK_LLM_MODEL=gemini-4-hydrogen`. Explicitly block `gemini-4-argon`.
3. **Rule 5 Cryptographic Provenance:** No bHive message may insert or render without a valid `job_receipt_id` matching `rcpt_*` (`length >= 12`) present in `job_receipts` (enforced by SQLite `BEFORE INSERT` trigger and Zustand store).
4. **Plane Isolation:** Control Redis (`:6379`) handles epoch leases, `SETNX` tick locks, and quorum gates; Telemetry Redis (`:6380`) handles 15s bHive heartbeats and RFC 6902 `jsonpatch` deltas (`<15 KB/s`, `100ms`/`500-frame` RxJS clamp, never dropping severity `0`/`1`).
5. **Gateway & Zero-Trust Edge:** Local bind `127.0.0.1:8080` / `:8081` / `:3001`; reject payloads `> 256 KB` (HTTP 413) or JSON depth `> 16`; require `(node_id, epoch, command_id)` idempotency (HTTP 409 stale epoch); wrap untrusted RAG/webhooks in `<untrusted_data>`; lock sessions on canary echoes; constant-time HMAC (`hmac.compare_digest`) on `/api/city/tick` and `/api/webhooks/cloudwatch-alarm`.

## 3. 9 City Districts (100 Active + 26 Frontier = 126 Crabs)
- **D1 Code Yard (13):** Systems & Rust/Go/C++ builders.
- **D2 TypeScript Row (13):** React/Vite/Zustand/OpenAPI contract parity.
- **D3 Workshop Py (13):** FastAPI/SQLite WAL/DuckDB/Arrow/LinUCB pipelines.
- **D4 Power Grid (12):** Speculative KV-handoff, Ollama/vLLM routing, hardware survival.
- **D5 Library & Court (12):** Council Budget Matrix, License Quarantine, Chroma/Neo4j vault.
- **D6 Zero-Trust Gates (13):** `bwrap` sandbox, `untrusted_data_fencer`, `canary_honey_detector`, automated continuous red-team harness.
- **D7 Signal Tower (12):** Golden dataset evals, Opik traces, blue/green rollbacks.
- **D8 Cloud Harbour (12):** AWS ECS/WAFv2/CloudFront TLS 1.3/EFS/KMS/PrivateLink/WireGuard split-horizon.
- **D9 Frontier Expansion (26 disabled):** Curated Waves 1–4 promoted via 2-of-3 Ed25519 quorum.

## 4. Mesh & Hardware Survival (`10.47.3.0/24`)
- `chase2x2` (`10.47.3.1`): Local 3B LoRA (`<85%` RAM / `<=11.5 GB`, `<83°C` APU). Burst to `cognitive.crabdeck.internal` (AWS ECS) on load or 1M-context tasks.
- `MacBook Air` (`10.47.3.2`): Operator hub + Key 1.
- `Galaxy A35 / Tab 9+ Muse` (`10.47.3.3`): Termux HUD (`>=40°C` / `<=20%` battery clamp) + Offline Ed25519 QR Signer.
