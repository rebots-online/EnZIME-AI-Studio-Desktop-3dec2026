# Deep Research Workspace — Dedicated EnZIME Off-Grid Knowledge & Mesh Appliance

> **Copyright © 2026 Robin L. M. Cheung, MBA. All Rights Reserved.**  
> **Document Role:** Hardware & Appliance Deep-Research Specification (`DOCS/RESEARCH_ENZIME_APPLIANCE.md`)  
> **Vision:** A rugged, low-power, pocket-to-lunchbox offline appliance that combines a **multi-TB ZIM Library Server**, **Local Wi-Fi Captive-Portal Router**, **DynDon Peer Sync Hub**, **LoRa Mesh (Meshtastic/MeshCore) & Helium IoT Bridge**, and **Optional Local AI NPU Server** — usable by 20–50 people in an earthquake shelter, neighborhood block, clinic, or off-grid homestead with zero internet and zero cellular towers.

---

## 1. Core Appliance Roles & User Scenarios

Imagine a major California/Los Angeles earthquake knocks out cellular towers and fiber internet across a neighborhood for 72+ hours. One household turns on an **EnZIME Appliance** (powered by an internal LiFePO4 pack or 20W folding solar panel):

1. **Instant Zero-Install Local Wi-Fi ZIM Server (`EnZIME-Vault` AP):**
   - Broadcasts an open or passphrase-protected local Wi-Fi network (`http://enzime.local` + captive portal splash redirect).
   - Anyone nearby with a standard phone, tablet, or laptop connects and immediately browses **full English Wikipedia, WikiMed, earthquake trauma/triage manuals, water purification guides, local street maps, and family emergency bulletins** — no app store download required, or full sync into the native EnZIME PWA/Android app.
2. **On-the-Fly DynDon Peer Sync Station:**
   - The appliance holds full uncompressed archives on internal NVMe/microSD storage (e.g., 512 GB – 2 TB).
   - Neighbors whose phones only have 200 MB free can pull a **DynDon cluster-remapped custom ZIM** straight over local Wi-Fi at 50+ MB/s, taking a personalized offline survival library back to their own device.
3. **LoRa Mesh (Meshtastic / MeshCore) + Wi-Fi Messenger Router:**
   - Integrated SX1262 LoRa radio (915 MHz US / 868 MHz EU) lets every Wi-Fi-connected user send/receive neighborhood mesh check-ins, shelter status, medical supply requests, and micro-ZIM emergency alerts directly from the EnZIME browser UI — even if the user's phone has no LoRa hardware of its own.
4. **Opportunistic Helium IoT / Starlink / Cellular SMS Gateway:**
   - When the appliance detects *any* surviving backhaul (a distant solar Helium IoT hotspot via LoRaWAN, a neighbor's Starlink Mini, or intermittent cellular/Helium Mobile), it automatically relays queued outbound "I'm Safe" SMS/email check-ins and pulls verified USGS / municipal emergency bulletins into a live local ZIM feed.
5. **Shared Local AI Triage & Research Node (Optional Pro Tier):**
   - Runs a quantized local LLM on its NPU/GPU (see `DOCS/RESEARCH_INFERENCE_AND_MODELS.md`) to answer multi-book queries over LAN for connected shelter coordinators without draining individual smartphones.

---

## 2. Hardware Platforms, SoC Candidates & OS Alternatives

### 2.1 Manufacturing & Go-To-Market Path (Bootstrapped / Zero-VC)

| Manufacturing / Sourcing Path | Strengths | Risks & Watchouts | Capital Fit (Bootstrapped) |
| :--- | :--- | :--- | :--- |
| **Pietra (Turnkey ODM / Hardware Supply Chain & Fulfillment)** | Connects founders directly to vetted ODM factories, custom enclosures, packaging, kitting, and 3PL fulfillment without building a hardware ops team from scratch. Ideal for small-batch ruggedized kits (enclosure + pre-flashed SBC + LoRa module + solar cable). | Higher per-unit fee on very small runs (`< 250` units); FCC/CE RF certification (unintentional radiator vs pre-certified Wi-Fi/LoRa modules) MUST use pre-certified RF modules to avoid $15k–$40k lab costs. | **Strong Fit for Pre-Order / Batch-Funded SKU** (zero upfront warehouse burn; pair with pre-orders or kickstarter/community batching). |
| **Pre-Certified Reference Hardware + Custom EnZIME Firmware Image ("Bring Your Own Box" → Branded Bundle)** | Zero upfront tooling or FCC re-certification cost. Start by releasing a free/paid **EnZIME Appliance OS Image** for off-the-shelf certified hardware (e.g., GL.iNet router + USB NVMe, Raspberry Pi 5 + LoRa HAT, MediaTek Genio EVK, used Android phone in Appliance Mode), then graduate to a Pietra-assembled turnkey unit once demand proves out. | Slightly more fragmented hardware matrix initially; pick **1 reference SKU** first to keep support sane. | **Highest Velocity / Lowest Risk Path** (can ship firmware MVP in weeks with ~$0 hardware capex). |

### 2.2 SoC & Board Candidates (MediaTek, AOSP, Linux & Alternatives)

| Platform / SoC Family | Compute & NPU | Networking & Storage | OS Options | Pros / Cons for EnZIME Appliance |
| :--- | :--- | :--- | :--- | :--- |
| **MediaTek Genio 510 / 700 / 1200** | ARM Cortex-A78/A55 + **MediaTek APU NPU (3.2–4.8 TOPS)** | Wi-Fi 6 / BT 5.2, PCIe/NVMe or UFS, USB 3.0, UART/SPI for SX1262 LoRa | **Yocto Linux**, Ubuntu IoT, **AOSP** (official long-term BSPs) | Purpose-built industrial IoT SoC; excellent power efficiency (5–10W), native NeuroPilot NPU, long supply-chain lifecycle, clean ODM availability in Taiwan/Shenzhen. |
| **MediaTek Dimensity (Repurposed/OEM Phone Boards / Rugged Tablets)** | Cortex-A78/X + strong NeuroPilot APU + Mali/Immortalis GPU | Built-in Wi-Fi 6/6E, cellular modem (bonus!), battery charger, touchscreen | **AOSP / LineageOS / PostmarketOS** | Ultra-low BOM because smartphone volume subsidizes silicon, battery, PMIC, and Wi-Fi; a $70–$120 MediaTek AOSP device can run EnZIME natively as both reader AND local Wi-Fi ZIM server! |
| **MediaTek Filogic 820 / 830 / 880 (Router SoC — e.g., GL.iNet / Banana Pi BPI-R3/R4)** | Dual/Quad Cortex-A53/A73 (no NPU) | Best-in-class **Wi-Fi 6/6E AP (50+ simultaneous clients)**, 2.5GbE, M.2 NVMe, M.2/SPI for LoRa | **OpenWrt** (native upstream support) | Unbeatable as a pure **ZIM Server + Wi-Fi Router + LoRa Mesh Gateway** at ~4–7W draw; runs Rust `AnZimmermanLib` HTTP server natively on OpenWrt/musl with tiny RAM (`512 MB–4 GB`). |
| **Rockchip RK3588 / RK3576 (Radxa / Orange Pi / FriendlyElec)** | 8-core Cortex-A76/A55 + 6 TOPS NPU + Mali-G610 | PCIe Gen3 NVMe (fast ZIM random-access!), Gigabit/2.5GbE, GPIO/SPI for LoRa | **Armbian / Debian / OpenWrt / AOSP** | Best dollar-per-performance for local LLM + multi-TB NVMe ZIM serving; slightly higher power draw (8–15W under load) and noisier mainline kernel story than MediaTek Genio/Filogic. |
| **Qualcomm QCS6490 / Dragonwing / Repurposed Snapdragon Android** | Kryo + Hexagon HTP NPU (~12 TOPS) | Wi-Fi 6E, UFS/NVMe, strong `llama.cpp` QNN/OpenCL ecosystem | **AOSP / LineageOS / Ubuntu Core** | Strongest NPU LLM inference ecosystem, but higher industrial BOM cost than MediaTek unless using OEM/refurbished Android hardware. |
| **Raspberry Pi 5 / CM5 + NVMe + SX1262 HAT** | Quad Cortex-A76 (no NPU unless Hailo/coral HAT) | PCIe NVMe HAT, Wi-Fi 5 (needs USB Wi-Fi AP dongle for 30+ clients), GPIO LoRa | **Raspberry Pi OS / Alpine / OpenWrt** | Easiest DIY community prototype and rapid dev kit; higher BOM and weaker built-in Wi-Fi AP than MediaTek Filogic. |

### 2.3 AOSP / Android Alternatives vs Embedded Linux OS Decision

| Architecture Option | How It Works | Best Use Case |
| :--- | :--- | :--- |
| **Option A — Hardened Embedded Linux (`OpenWrt` / `Debian-Armbian` / `Yocto`)** | Headless Rust binary (`enzime-appliance-d`) bundling `AnZimmermanLib`, Pre-Download DynDon cluster remapper, captive-portal Wi-Fi (`hostapd` + `dnsmasq`), Meshtastic/MeshCore daemon (`meshtasticd`), and optional `llama-server`. | Dedicated headless **Wi-Fi + LoRa ZIM Router Box** (highest reliability, lowest idle power, zero UI bloat, 5-year unattended uptime). |
| **Option B — De-Googled AOSP / LineageOS Kiosk Appliance** | Runs the exact same **EnZIME Tauri/Android APK** in kiosk/server mode with local Wi-Fi Hotspot enabled + built-in touchscreen + USB-C LoRa dongle (Heltec/RAK). | **All-in-one Pocket Handheld Appliance** (built-in screen, battery, camera, mic, speaker, zero enclosure engineering needed for v1). |
| **Option C — Hybrid Dual-Mode Software** | Same Rust core (`AnZimmermanLib` + HTTP ZIM server + DynDon + LoRa bridge) compiles to **both** Linux ARM64 (for Filogic/Genio/RK3588 routers) **and** Android NDK (for AOSP devices). | **Recommended Architecture** — write the core daemon once in Rust, ship first as an Android "Appliance Mode" toggle + Linux router image, then package into a Pietra turnkey hardware SKU. |

---

## 3. Target System Topology (EnZIME Field Appliance v1)

```text
                        ┌──────────────────────────────────────────────┐
                        │        EnZIME Field Appliance (5W–12W)       │
                        │   MediaTek Genio/Filogic OR RK3576 / AOSP    │
                        ├──────────────────────────────────────────────┤
 [20W Solar / 12V] ────►│ Power: USB-C PD + LiFePO4 BMS (0°C cutoff)   │
                        │ Storage: 512 GB – 2 TB NVMe / Industrial SD  │
                        │   ├─ /vault/zims/*.zim (Wiki, Med, Seismic)  │
                        │   ├─ /vault/creator-packs/*.zim (Licensed)   │
                        │   └─ /vault/bulletins/ (Live Mesh -> ZIM)    │
                        ├──────────────────────────────────────────────┤
 [Wi-Fi 6 AP 2.4/5G]◄──►│ Captive Portal + HTTP ZIM Server (:80/:3000) │◄── 20–50 Phones/Laptops
  SSID: EnZIME-Vault    │   ├─ Browser Reader (zero app install)       │    (Earthquake Shelter /
                        │   ├─ Local DynDon Stream (/dyndon-stream)    │     Neighborhood Block)
                        │   └─ Local Mesh Chat & Check-In Web UI       │
                        ├──────────────────────────────────────────────┤
 [915 MHz LoRa Ant] ◄──►│ SX1262 LoRa Radio (SPI/USB)                  │◄── Meshtastic / MeshCore
                        │   ├─ Encrypted Block/Neighborhood Messenger  │    Nodes (3–25 km range)
                        │   ├─ Micro-ZIM Alert/Triage Chunk Broadcast  │
                        │   └─ Helium IoT LoRaWAN SOS/SMS Uplink       │◄── Surviving Helium Hotspots
                        ├──────────────────────────────────────────────┤
 [Optional Backhaul]◄──►│ Opportunistic WAN (Starlink / Eth / LTE)     │
                        │   ├─ SMS / Email Family Check-In Relay       │
                        │   └─ Delta ZIM & USGS Bulletin Sync          │
                        └──────────────────────────────────────────────┘
```

---

## 4. Target BOM & Unit Economics Research Space (Pre-Order / Pietra Viability)

*(Fill in live quotes from Pietra, LCSC/Seeed/Radxa/MediaTek ODMs as sourcing progresses)*

| Component | Tier 1: "Mesh Router" SKU (No NPU, Filogic/Linux) | Tier 2: "AI Vault" SKU (MediaTek Genio / RK3576) | Notes |
| :--- | :---: | :---: | :--- |
| Pre-certified SoC Board + Wi-Fi 6 | ~$28–$42 | ~$55–$85 | Must carry FCC/CE modular certification |
| Storage (256 GB – 1 TB NVMe / Endurance microSD) | ~$18–$45 | ~$45–$75 | Pre-loaded with clean CC-licensed Wikipedia + WikiMed + Seismic pack |
| SX1262 LoRa Module + External SMA Antenna | ~$9–$14 | ~$9–$14 | 915 MHz (US) / 868 MHz (EU) |
| Rugged IP65 Enclosure + Thermal Pad + Packaging (Pietra) | ~$12–$20 | ~$15–$25 | Passive aluminum fin heatsink; zero fans |
| Optional Internal LiFePO4 UPS Pack (or BYO Powerbank) | Optional (+$18) | Optional (+$25) | Shipping without Li-ion avoids hazmat air-freight fees initially! |
| **Estimated Landed BOM** | **~$67–$121** | **~$124–$199** | Target retail: **$179–$249** (Tier 1) / **$349–$449** (Tier 2) + bundled Lifetime Field Pass |

> **Critical Bootstrapped Insight:** Shipping v1 **USB-C PD powered (BYO powerbank / 12V car / solar panel)** eliminates UN38.3 lithium battery shipping compliance, hazmat air freight surcharges, and battery shelf-life risk while letting customers plug into any existing Anker/EcoFlow/Jackery power station.

---

## 5. Deep-Research Questions & Next Hardware Milestones

- [ ] **RF Certification Strategy:** Confirm exact FCC Part 15 modular certification requirements when combining a pre-certified MediaTek Filogic/Genio Wi-Fi module with a pre-certified RAK/Heltec SX1262 LoRa module inside a Pietra-sourced aluminum/polycarbonate enclosure.
- [ ] **Captive Portal UX Testing (iOS + Android):** Verify instant automatic popup on iOS CNA (`captive.apple.com`) and Android `connectivitycheck.gstatic.com` so panicked users in an outage immediately land on EnZIME's offline search & earthquake triage screen without typing an IP address.
- [ ] **Concurrent Client Load Benchmark:** Stress-test `AnZimmermanLib` HTTP server + Zstd cluster cache on a 1 GB RAM MediaTek Filogic board with 40 simultaneous phones browsing WikiMed + requesting 10 MiB DynDon remaps.
- [ ] **Helium IoT + Meshtastic Dual-Mode Duty Cycle:** Test whether a single SX1262 radio can cleanly time-slice Meshtastic local mesh and emergency Helium LoRaWAN uplinks, or if a dedicated second SX1262 ($7) is required for zero dropped packets.
- [ ] **Pietra Quote Package:** Prepare a 1-page RFQ spec (enclosure CAD, pre-certified board dimensions, thermal cutout, SMA antenna bulkhead, USB-C PD + microSD/NVMe slot, custom silkscreen) for Pietra ODM vetting.
- [ ] **Zero-Capex Software Prototype (Ship First):** Build an `EnZIME Appliance Mode` script (Docker/systemd + OpenWrt ipk) that turns any existing Raspberry Pi / GL.iNet router / old Android phone into an instant EnZIME Wi-Fi ZIM Server to validate demand before ordering hardware.
