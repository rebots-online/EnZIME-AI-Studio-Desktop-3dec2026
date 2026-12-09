# Deep Research Workspace — Optimal Offline Models, Inference Engines & Mobile NPU/GPU Acceleration

> **Copyright © 2026 Robin L. M. Cheung, MBA. All Rights Reserved.**  
> **Document Role:** Living Deep-Research & Benchmarking Specification (`DOCS/RESEARCH_INFERENCE_AND_MODELS.md`)  
> **Target Integration:** EnZIME Post-v1.0 On-Device AI Add-On (`pro_plus_local_ai` entitlement) & EnZIME Hardware Appliance (`DOCS/RESEARCH_ENZIME_APPLIANCE.md`)  
> **Zero-Subsidy Rule:** All on-device inference runs 100% locally on user hardware (zero cloud COGS). Hosted synthesis stays strictly prepaid cost-plus (`1.35×`) and disabled by default (`VITE_ENABLE_SYNTHESIS_CHATBOT="false"`).

---

## 1. Mission Requirements for EnZIME Local Inference

EnZIME's AI workload is **not** open-ended chit-chat. It is **strictly grounded, citation-verified synthesis over local ZIM passages and user personal notes** under severe hardware, memory, battery, and thermal constraints (phones with 6–12 GB RAM, laptops with 8–16 GB RAM, or a 10W field appliance):

1. **Citation Fidelity Over Creativity:** Every claim must map to retrieved ZIM semantic anchors (`[1]`, `[2]`) and personal notes without hallucinating clinical dosages, aviation limits, or electrical ratings.
2. **Fast Time-to-First-Token (TTFT) on Long RAG Prompts:** Typical EnZIME RAG context = `2,048–8,192` tokens (4–8 retrieved ZIM passages + personal notes + strict JSON/citation prompt). Prefill speed on mobile SoCs often dominates perceived latency more than decode speed.
3. **Tiny Memory Footprint (Weights + KV Cache):** On an 8 GB Android phone where OS + browser/Tauri shell + ZIM cluster cache take ~3.5–4.5 GB, the entire LLM runtime (weights + KV cache + scratchpad) must fit comfortably within **2.0–3.5 GB RSS** without triggering Android's Low Memory Killer (LMK).
4. **Thermal Sustainability:** Must run cleanly for 10+ minutes off-grid on battery without throttling to `< 2 tok/s` or draining >5% battery per 10 queries.

---

## 2. Candidate Model Families & Architectures to Benchmark

### 2.1 Primary Target Model Tiers

| Tier | RAM Budget (RSS) | Candidate Models to Benchmark | Primary EnZIME Role |
| :--- | :--- | :--- | :--- |
| **Ultra-Edge (Phone 6–8 GB RAM)** | `1.2 – 2.2 GB` | Qwen4-1.5B/2B/3B (dense), Qwen3-1.7B / Qwen3-4B, Gemma-3/4-1B–4B, Llama-3.2-3B-Instruct, SmolLM3-3B | Fast offline field Q&A, citation extraction, DynDon topic summaries on mid-range Android phones |
| **Mid-Edge (Flagship Phone 12–16 GB / Laptop / Appliance)** | `3.5 – 6.5 GB` | **Qwen4-4B / Qwen4-8B / Qwen4-MoE (active 1.5B–3B)**, Gemma-3/4-9B–12B, Phi-4-mini / Phi-4-14B (UD-Q4), Llama-3.1-8B | Multi-book cross-archive synthesis (medical + water + power), structured emergency checklists |
| **Dedicated Appliance / Desktop (16–32 GB Unified RAM)** | `8 – 18 GB` | Qwen4-14B / Qwen4-30B-A3B MoE, Gemma-4-27B, Llama-4-Scout (quantized) | Neighborhood ZIM Appliance shared LAN synthesis server |
| **Companion Local Retrieval (Always-On)** | `< 250 MB` | `bge-small-en-v1.5` / `nomic-embed-text-v1.5` (Matryoshka 256d), `Qwen3-Embedding-0.6B`, `bge-reranker-v2-m3` (INT8) + BM25/FTS5 hybrid | Sub-50ms offline retrieval over ZIM titles/passages + user notes before LLM synthesis |

### 2.2 Architectural Features Specifically Worth Deep Investigation

#### A. N-Gram Lookup Tables in Qwen4 (and Engram / Prompt Lookup)
- **Research Focus:** Investigate how **Qwen4's N-gram lookup table / tokenized n-gram embedding layers** (plus inference-time Prompt Lookup Decoding / n-gram speculative matching) behave on EnZIME's RAG workloads.
- **Why It Matters for EnZIME:**
  - Static factual lookup tables shift dense knowledge recall out of expensive MLP layers into O(1) memory lookups — potentially letting a smaller active parameter count match much larger dense models on medical/technical terminology.
  - Because EnZIME's answers heavily quote exact terminology, drug names, and procedural steps already present in the retrieved ZIM prompt, **n-gram prompt lookup decoding** (`--lookup-ngram` in `llama.cpp` + native Qwen4 n-gram tables) can match multi-token spans straight from the retrieved context at nearly zero compute cost.
- **Open Questions to Test:**
  1. Does keeping Qwen4's n-gram table memory-mapped (`mmap`) on UFS 4.0 / NVMe flash allow high accuracy with low Resident Set Size (RSS) on 8 GB phones?
  2. What is the exact cache-miss / I/O latency penalty if n-gram tables live on flash vs pinned RAM on Android?

#### B. Multi-Token Prediction (MTP)
- **Research Focus:** Models trained with native **MTP heads** (predicting `t+1, t+2, t+3` simultaneously via lightweight projection heads) enable **self-speculative decoding without loading a second draft model**.
- **Why It Matters for EnZIME:**
  - Loading a separate draft model wastes 400 MB–1 GB of scarce mobile RAM. Native MTP heads add negligible weight overhead (`< 5%`) while yielding **1.5×–2.4× decode speedups** on memory-bandwidth-starved mobile LPDDR5/LPDDR5X.
  - Evaluate MTP acceptance rates specifically on **structured JSON citation outputs** (`{"answer": ..., "citations": [...]}`) where syntax tokens are highly predictable.

#### C. TurboQuant & Ultra-Low-Bit KV-Cache Compression
- **Research Focus:** Evaluate **TurboQuant** (data-oblivious polar/rotation + optimal scalar/vector quantization of KV cache down to **3-bit / 2.5-bit / 4-bit** with near-zero perplexity degradation) vs standard `llama.cpp` `q8_0` / `q4_0` KV quantization and `KIVI` / `GEAR`.
- **Why It Matters for EnZIME:**
  - Long ZIM articles + multi-document RAG quickly push context lengths to `8k–32k` tokens. In FP16, KV cache balloons to multiple gigabytes and crashes mobile browsers/apps.
  - TurboQuant's 3–4× KV compression allows a `16k–32k` context window (multiple full emergency medical chapters + all attached field notes) to fit in a few hundred MB of RAM while keeping attention accuracy sharp enough that exact citation IDs (`cite-2`, dosage units) are not corrupted.
- **Open Questions to Test:**
  1. Needle-in-a-haystack & exact dosage recall accuracy at `8k` and `16k` context under TurboQuant 3-bit vs `q4_0` vs `q8_0` vs `f16` KV cache.
  2. Kernel overhead on ARM NEON / Vulkan / Hexagon HTP — does dequantization compute bottleneck prefill or stay strictly memory-bandwidth-bound (net win)?

---

## 3. Inference Engine & Runner Comparative Matrix

| Engine / Runner | Strengths & Architecture | Mobile NPU / GPU Support | Quantization / Features | Fit for EnZIME (PWA vs Tauri Android/Desktop vs Appliance) |
| :--- | :--- | :--- | :--- | :--- |
| **`llama.cpp` (Upstream + `wllama3` Rust bindings)** | Industry baseline; battle-tested GGUF ecosystem; `mmap` zero-copy; minimal C++ deps; already vendored in `EnZIME-v4` via `VENDOR/wllama3` (`3.5.1`). | CPU (NEON/i8mm/SME), Vulkan GPU (Adreno/Mali/Desktop), Metal (Apple), CUDA, OpenCL (Adreno), experimental Hexagon QNN backend. | `Q4_K_M`, `IQ4_XS`, Unsloth `UD-Q4_K_XL`, KV `q8_0`/`q4_0`, prompt lookup, speculative/MTP support (actively landing). | **Primary Baseline** for Tauri Native (Android/Desktop/Linux Appliance) and WASM fallback. |
| **Unsloth (Dynamic 2.0 GGUF / QAT Pipeline)** | Not a runtime itself, but a critical **quantization & fine-tuning toolchain**. Dynamic 2.0 selectively preserves sensitive layers (attention/router/embeddings) at higher precision while compressing bulk MLP weights. | Outputs standard GGUF consumed by `llama.cpp`, `atomic-chat`, `Strata`, etc. | `UD-Q2_K_XL`, `UD-Q3_K_XL`, `UD-Q4_K_XL`, QAT (Quantization-Aware Training). | **Critical Model Packaging Pipeline** — enables shipping smaller EnZIME-tuned GGUFs with minimal medical/citation accuracy loss. |
| **`atomic-chat` (and Local-First Rust/Mobile Runners)** | Local-first chat runner architecture focused on fast startup, tight native UX, clean model lifecycle management, and embedded RAG/tool pipelines. | Inherits underlying backend (Metal / Vulkan / llama.cpp / MLX depending on target). | GGUF / MLX / quantized KV caching; evaluate memory lifecycle & background suspension handling on mobile. | **Reference / Candidate Architecture** for EnZIME's embedded inference daemon & UX latency benchmarks. |
| **`Strata` (Layered / Heterogeneous Inference Runner)** | Investigate `Strata` engine design: tiered/stratified weight & KV placement across NPU / GPU / CPU / Flash, smart layer offloading, and structured execution graphs. | Designed to exploit heterogeneous edge silicon (GPU + NPU + CPU concurrency rather than single-device bottleneck). | Evaluate compatibility with GGUF / TurboQuant / MTP / Qwen4 MoE & n-gram tables. | **High-Interest Research Target** for running larger 8B–30B MoE models on constrained Android & MediaTek appliance hardware. |
| **LiteRT-LM / ExecuTorch / QNN / NeuroPilot Native** | Vendor-first NPU compilers (Google LiteRT-LM for MediaTek/Qualcomm, Meta ExecuTorch, Qualcomm QNN HTP, MediaTek NeuroPilot). | **Best-in-class NPU perf/watt** (2×–5× lower power & cooler thermals during long prefill vs CPU/GPU). | INT4 weight-only / W4A16 / W4A8; stricter model graph conversion pipeline (less flexible than GGUF). | **Best Candidate for Battery-Critical Android & MediaTek EnZIME Appliance** once target model is frozen. |
| **WebGPU (`@mlc-ai/web-llm` / `transformers.js` ONNX WebGPU)** | Runs directly inside the EnZIME PWA browser tab with zero native install (matching how EnZIME already runs Kokoro-82M via `@huggingface/transformers`). | Browser WebGPU (desktop Chrome/Edge, newer Android Chrome). | `q4f16_1`, ONNX Q4; limited by browser 2–4 GB WASM/GPU buffer caps. | **Optional Zero-Install PWA Path** for small 1B–3B models on desktop/modern mobile browsers. |

---

## 4. Mobile NPU & GPU Deep-Dive Matrix

| Hardware Target | Execution Backend | Key Bottlenecks & Power Considerations | Research Priority |
| :--- | :--- | :--- | :--- |
| **Qualcomm Snapdragon (8 Gen 3 / 8 Elite / 7+ Gen 3)** | Hexagon HTP (QNN) for prefill + Adreno OpenCL/Vulkan for decode | Huge US Android install base; verify hybrid NPU prefill + GPU/CPU decode handoff without double-copying KV cache. | **P0** |
| **MediaTek Dimensity & Genio (Appliance / Mid-Range Phones)** | MediaTek NeuroPilot APU + Mali/Immortalis Vulkan GPU | Directly powers potential **EnZIME Appliance** (MediaTek Genio/Dimensity) and huge global/emerging-market Android base. | **P0** |
| **ARM CPU Fallback (`i8mm`, `dotprod`, `SVE2`, `SME`)** | `llama.cpp` KleidiAI / ARM NEON kernels | Universal compatibility across every older prepper phone ($80 used Android) with zero GPU/NPU driver breakage. | **P0 (Baseline)** |
| **Apple Silicon (M-series / A17–A19 Pro)** | Metal / MLX / CoreML ANE | Unified memory bandwidth makes Qwen4 + TurboQuant + MTP fly; secondary to Android/PWA for initial release. | **P1** |

---

## 5. Standardized EnZIME Benchmark Harness (For Agents & Contributors)

Every model + engine + quantization test logged into this research space should record the exact same EnZIME field test suite so results are apples-to-apples:

### 5.1 Standard Test Prompts (From Bundled EnZIME Field Starter + Earthquake Kit)
1. **Clinical Precision Test:** *"Compare field wound irrigation pressure/volume against oral rehydration ratios and list every explicit clinical caution verbatim with citations."* (Tests exact numeric fidelity: `150–500 mL/cm`, `5–8 psi`, `6 tsp sugar / 25 g`, `0.5 tsp salt / 2.9 g`).
2. **Cross-Archive + Personal Note Synthesis:** Combine a ZIM passage (`biosand-water-filtration`) with a user personal note (*"My bucket filter in Pasadena cracked after a 5.8 aftershock — chlorine bleach is 6% unscented"*). Must cite BOTH `[ZIM]` and `[NOTE]`.
3. **Long-Context Retrieval Stress Test (`8,192` tokens):** Full emergency medical + solar LiFePO4 + aviation chapter stuffed into prompt; test TurboQuant vs `q8_0` KV cache for hallucination rate.
4. **Abstention Test:** Ask a question whose answer was pruned away by DynDon — model **must** state the passage is not in the mounted offline library rather than hallucinating.

### 5.2 Benchmark Results Log *(Append New Runs Below)*

| Date | Device / SoC | Model & Quant | Engine / Runner | Accelerators (KV / MTP / N-gram / NPU) | Prompt (tok) | Prefill (tok/s) | Decode (tok/s) | Peak RSS (GB) | Citation Accuracy (/10) | Notes / Links |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| *TBD* | *Pixel / Snapdragon 8 Gen 3* | *Qwen4-3B UD-Q4_K_XL* | *llama.cpp / wllama3* | *Baseline Q8 KV, CPU NEON* | *4096* | *—* | *—* | *—* | *—* | *Baseline run pending* |
| *TBD* | *Snapdragon 8 Gen 3* | *Qwen4-3B + MTP* | *llama.cpp / Strata* | *TurboQuant 3b + MTP + Vulkan/QNN* | *4096* | *—* | *—* | *—* | *—* | *Compare speed & accuracy* |
| *TBD* | *MediaTek Dimensity / Genio* | *Qwen4-4B / Gemma-4* | *NeuroPilot / llama.cpp* | *NPU Prefill + TurboQuant* | *4096* | *—* | *—* | *—* | *—* | *Appliance viability run* |
| *TBD* | *Mid-range 6 GB Android* | *Llama-3.2-3B Q4_K_M* | *wllama3 (v4 baseline)* | *mmap, CPU i8mm* | *2048* | *—* | *—* | *—* | *—* | *Legacy $100 phone floor* |

---

## 6. Open Research Tracks & Next Deep-Dive Experiments

- [ ] **Track 1 — TurboQuant Integration Path:** Audit open-source TurboQuant CUDA/CPU/ARM NEON kernels and measure effort to integrate into `llama.cpp` / `wllama3` vs `Strata`.
- [ ] **Track 2 — Qwen4 N-Gram Table + MTP Memory Profiling:** Measure `mmap` page fault latency of Qwen4 n-gram lookup tables on Android internal UFS storage vs microSD card.
- [ ] **Track 3 — Unsloth Dynamic 2.0 Calibration on EnZIME Corpus:** Calibrate an imatrix / Dynamic 2.0 quantization using EnZIME's medical, water, seismic, aviation, and electrical field corpus to prevent rare dosage/unit degradation.
- [ ] **Track 4 — Engine Shootout (`llama.cpp` vs `atomic-chat` vs `Strata` vs LiteRT-LM):** Compare cold-start time, peak RSS, Android background kill resilience, and JNI/Tauri IPC integration complexity.
- [ ] **Track 5 — Thermal Envelope Test (30-Min Continuous Off-Grid Run):** Measure SoC temperature, battery mAh consumed per 10 queries, and decode tok/s decay at minute 1 vs minute 30.
