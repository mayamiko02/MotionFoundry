# MotionFoundry v2.0

**Independent AI-Powered Creative Production Platform, Multi-Domain Media Engine, and Universal Model Context Protocol (MCP) Server.**

---

## 1. What MotionFoundry Is

MotionFoundry is a local-first, agent-independent creative production platform built for human creators and AI coding/orchestration agents alike. Rather than locking workflows inside a single proprietary SaaS or single AI vendor, MotionFoundry runs locally on your workstation or private server and exposes **five operational creative domains**—**Video Editing**, **Graphic & Vector Design**, **2D/3D Procedural Animation**, **Audio Mastering**, and **Creative Reverse Engineering**—through:

- A minimal, futuristic **black-and-white Web Studio Dashboard** (`http://127.0.0.1:3000`).
- A **Model Context Protocol (MCP) Server** supporting both **STDIO** (`bin/mf-mcp.js`) and **Streamable HTTP** (`POST /mcp` + `GET /mcp`).
- A **Command-Line Interface** (`bin/mf.js`).
- A full **REST API + Server-Sent Events (SSE) Job Stream + OpenAPI 3.1 Specification** (`/api/openapi.json`).
- A standalone **Electron Desktop Studio supervisor** (`desktop/`).

MotionFoundry executes installed creative toolchains completely **offline**, preserves strict boundaries between editable source documents, NLE interchange timelines, and flat renders, and enforces scoped token authentication, approval gates, and audit logging.

---

## 2. Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│  HUMAN STUDIO & EXTERNAL AI AGENT CLIENTS                                    │
│  • Web Studio Dashboard (public/)          • Desktop Studio App (desktop/)   │
│  • OpenCode / Claude Code / Antigravity    • Arena Agent Mode / CLI (bin/mf) │
└────────────────┬─────────────────────────────────┬───────────────────────────┘
                 │ REST + SSE + OpenAPI 3.1        │ MCP (STDIO + Streamable HTTP)
┌────────────────▼─────────────────────────────────▼───────────────────────────┐
│  MOTIONFOUNDRY CORE PLATFORM (Node.js 22 + Built-in SQLite WAL `node:sqlite`)│
│  • AuthAndAuditService (`src/core/auth.js`): SHA-256 `mf_*` tokens & scopes  │
│  • ProjectService (`src/core/projects.js`): Projects, versions, asset ledger │
│  • JobQueueService (`src/core/jobs.js`): Persistent queue + crash recovery   │
│  • WorkflowService (`src/core/workflows.js`): Multi-step pipeline runner     │
│  • NativeSkillRegistry (`src/skills/native-registry.js`): Schema-checked     │
│  • RepositoryManagerService (`src/repos/repo-manager.js`): Approval + rollbk │
│  • ProjectExporterService (`src/core/exporter.js`): Portable `.mfpkg.tar.gz` │
└────────────────┬─────────────────────────────────────────────────────────────┘
                 │ Streaming Subprocess JSON/Progress (`scripts/py_creative_worker.py`)
┌────────────────▼─────────────────────────────────────────────────────────────┐
│  CREATIVE ENGINES (`src/engines/registry.js`)                                │
│  1. Video Engine        — FFmpeg + OpenCV + PySceneDetect + OTIO + MLT       │
│  2. Design Engine       — Layered Editable W3C SVG 1.1 + Pillow PNG/JPG/PDF  │
│  3. Animation Engine    — 2D Kinetic Typography MP4 + Motion JSON + bpy 3D   │
│  4. Audio Engine        — FFT Denoise (`afftdn`) + EQ + `-14 LUFS` Mastering │
│  5. Reverse Eng. Lab    — Shot Cuts, Optical Flow, Palette, WCAG & Recipes   │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Supported Creative Engines (Verified vs. Interchange Status)

MotionFoundry’s `/api/capabilities` endpoint probes the host environment at runtime and reports truthful operational states—never mocking missing binaries:

| Engine (`id`) | Verified Operational Offline Capabilities | Interchange / Optional Host Integrations |
| :--- | :--- | :--- |
| **Video (`video`)** | Streaming low-RAM (`<120 MB` RSS) multi-clip 9:16 / 16:9 / 1:1 composition, color LUTs, lower-thirds, EBU R128 `-14 LUFS` audio mastering, `MediaInfo` stream inspection, `PySceneDetect` shot detection, and MP4/MOV/WAV/MP3 transcoding. | Exports **OpenTimelineIO (`.otio`)** for DaVinci Resolve / Kdenlive and **MLT XML (`.mlt`)** for Shotcut / Kdenlive. `hyperframes` & `remotion` NPM packages are installed and activate browser-DOM capture when a local `chromium` binary is present. |
| **Graphic Design (`design`)** | Generates **genuinely editable W3C SVG 1.1 vector files** with semantic layer groups (`layer-background`, `layer-grid`, `layer-ornaments`, `layer-typography`) + `.design.json` spec + high-DPI **PNG**, **JPEG**, and print **PDF** via Pillow. | Editable `.svg` opens directly in **Inkscape**, **Penpot**, **Graphite**, Figma, or Illustrator. Native `.xcf` binary export requires a local GIMP installation. |
| **Animation (`animation`)** | Procedural 2D kinetic typography & geometric motion rendering with cubic-bezier easing and synthesized stereo audio cues to H.264 `.mp4`, plus editable `.motion.json` keyframe specs. | Generates parametric **Blender Python (`.blender.py` `bpy`)** 3D scene/camera/lighting scripts ready to run inside Blender (`blender --background --python scene.blender.py`). |
| **Audio (`audio`)** | 80 Hz high-pass rumble filter, FFT spectral noise reduction (`afftdn`), presence EQ, dynamic compression, broadcast `-14 LUFS` loudness normalization (`WAV` + `MP3`), RMS/True-Peak telemetry, and 64-bin waveform JSON. | External neural TTS/ASR weights are optional and not bundled in Git. |
| **Reverse Engineering Lab (`reverse_lab`)** | Deconstructs reference videos and graphics into observable shot boundaries, cuts/minute rhythm, Farnebäck optical-flow camera motion, rule-of-thirds salience, k-means hex palettes, WCAG contrast ratios, and reproducible **Editing Recipes / Design Specs** (`.json` + `.md`). | Explicitly documents ethical & technical boundaries: never claims to recover unrendered proprietary project files or source code from flat exports. |

---

## 4. Skills Architecture

MotionFoundry separates **executable platform skills** from **passive reference material**:

1. **Original MotionFoundry Native Skills (`skills/native/mf-*/manifest.json`, MIT Licensed):**  
   Ten independently implemented, JSON-Schema-validated skills wired directly to MotionFoundry’s Job Queue:
   - `mf-video-reel-composer` — Multi-clip social reel editor + `.otio`/`.mlt` exporter
   - `mf-scene-otio-extractor` — PySceneDetect cut detector + OpenTimelineIO builder
   - `mf-silence-jumpcut-trimmer` — Automated dead-air FFmpeg `silencedetect` jump-cut trimmer + `.otio` exporter
   - `mf-vector-poster-designer` — Layered editable SVG + PNG/JPG/PDF designer
   - `mf-kinetic-typography-animator` — Procedural 2D motion renderer + Blender `bpy` generator
   - `mf-animated-gif-badge` — 2x supersampled looping GIF89a micro-badge & reaction creator + `.gif-spec.json`
   - `mf-voiceover-mastering-chain` — Spectral denoise & `-14 LUFS` dialogue/audio mastering
   - `mf-reverse-video-recipe` — Reference video deconstructor & editing recipe generator
   - `mf-reverse-design-spec` — Reference graphic palette, WCAG contrast & layout analyzer
   - `mf-project-packager` — Portable `.mfpkg.tar.gz` project archiver
2. **Migrated 952-Entry Skills Library & Central Registry (`skills/library/`, `skills/registry/`, `/api/skills/library`, `/api/skills/audit`):**  
   All **952** audited registry entries (`21` parent GitHub repository records + `711` pure `SKILL.md` skills + `220` helper-script skill folders) are indexed in [`skills/registry/skills-catalog.json`](skills/registry/skills-catalog.json) with stable unique IDs (`mf-ref-0001`..`mf-ref-0952`), verified upstream SPDX licences, duplicate slug reconciliation (`30` duplicate base slugs across `62` entries), passive static security scan reports, and per-entry reverse-engineering analysis records (`MIGRATION_ANALYSIS.json`):
   - **856 openly redistributable entries** (`MIT`, `Apache-2.0`, `CC-BY-SA-4.0`, `MPL-2.0`, `CC0-1.0`, `BSD`, `Unlicense`) are preserved with full source trees and `770` non-executable (`0644`) helper scripts under `skills/library/entries/`.
   - **96 licence-restricted or strong-copyleft entries** (`Anthropic-Proprietary-2025`, `Remotion-License`, `GSAP-Standard-No-Charge`, `GPL-3.0`, `GPL-2.0+`, `LGPL-2.1+`) are preserved as clean external-reference & reverse-engineering records under `skills/library/external/` without redistributing restricted or GPL-contaminating source files.

---

## 5. MCP Integration

MotionFoundry implements the **Model Context Protocol (`2025-03-26`, JSON-RPC 2.0)** over two transports:

- **Local STDIO (`bin/mf-mcp.js`):** Zero-network-port subprocess mode for local desktop coding agents.
- **Streamable HTTP (`POST /mcp` & `GET /mcp`):** Networked JSON-RPC + SSE endpoint protected by Bearer API tokens (`Authorization: Bearer mf_...`).

**Exposed MCP Tools (automatically filtered by caller’s token scopes):**
`list_capabilities`, `list_skills`, `search_skills`, `inspect_library_skill`, `inspect_tool`, `create_project`, `inspect_project`, `list_project_assets`, `bind_project_asset`, `analyse_reference`, `create_video`, `create_graphic`, `create_animation`, `execute_native_skill`, `execute_workflow`, `get_job_status`, `review_output`, `export_project`, and `install_approved_dependency`.

---

## 6. Agent Compatibility

Ready-to-use configuration templates live under [`adapters/`](adapters/):

- **OpenCode:** [`adapters/opencode/opencode.json`](adapters/opencode/opencode.json) (local STDIO or remote HTTP MCP)
- **Claude Code:** [`adapters/claude-code/.mcp.json`](adapters/claude-code/.mcp.json) or CLI:
  ```bash
  claude mcp add motionfoundry -- node /absolute/path/to/MotionFoundry/bin/mf-mcp.js
  ```
- **Google Antigravity:** [`adapters/google-antigravity/antigravity.mcp.json`](adapters/google-antigravity/antigravity.mcp.json)
- **Arena Agent Mode:** [`adapters/arena/README.md`](adapters/arena/README.md) (direct `node bin/mf.js` CLI + `http://127.0.0.1:3000/mcp` + live preview)
- **Any Custom Agent:** Connect via OpenAPI 3.1 (`/api/openapi.json`) or JSON-RPC 2.0 (`/mcp`).

---

## 7. Installation

### Prerequisites
- **Node.js `>= 22.0.0`** (uses built-in `node:sqlite` WAL persistence and `node:test`)
- **Python `>= 3.10`** with `venv` and `pip`
- System `libmediainfo` shared library (e.g., `sudo apt-get install -y libmediainfo0v5 unzip` on Ubuntu/Debian or `brew install mediainfo` on macOS) for `pymediainfo` stream inspection

### Automated Setup
```bash
git clone https://github.com/mayamiko02/MotionFoundry.git
cd MotionFoundry
chmod +x scripts/setup.sh
./scripts/setup.sh
```

*(Manual equivalent: run `npm ci`, create `python3 -m venv .venv`, run `.venv/bin/pip install -r requirements.txt`, and run `.venv/bin/pip install --force-reinstall --no-deps opencv-python-headless`.)*

---

## 8. Configuration

Copy `.env.example` to `.env` (or create `config.local.json`) to customize ports, bind addresses, authentication, and storage paths:

```ini
PORT=3000
HOST=127.0.0.1
MF_REQUIRE_AUTH=0
STORAGE_ROOT=./storage
MAX_UPLOAD_BYTES=524288000
STORAGE_QUOTA_BYTES=10737418240
```

- Set `HOST=0.0.0.0` and `MF_REQUIRE_AUTH=1` whenever binding on a shared network interface so non-loopback requests require a valid `mf_*` Bearer token.
- Point `STORAGE_ROOT` to an external NVMe/NAS path (e.g., `/mnt/studio-raid/motionfoundry-storage`) to scale media capacity independently of the Git checkout.

---

## 9. Server Startup & Desktop App

```bash
# Production server
npm start

# Auto-reloading development mode
npm run dev
```

Open `http://127.0.0.1:3000` in your browser.  
To launch the optional **Electron Desktop Studio Shell**:
```bash
cd desktop
npm install
npm start
```

---

## 10. CLI Usage (`bin/mf.js`)

```bash
# Check server health & live engine readiness
node bin/mf.js health
node bin/mf.js capabilities

# Create, inspect, and package creative projects
node bin/mf.js projects list
node bin/mf.js projects create --name "Autumn Brand Launch" --aspect 9:16 --resolution 1080x1920 --fps 30
node bin/mf.js projects inspect autumn-brand-launch
node bin/mf.js projects export autumn-brand-launch

# List, inspect & execute schema-validated native skills
node bin/mf.js skills list
node bin/mf.js skills inspect mf-silence-jumpcut-trimmer
node bin/mf.js skills library --q ffmpeg --license MIT --limit 10
node bin/mf.js skills inspect-library flitzrrr--docx
node bin/mf.js skills run mf-vector-poster-designer --input '{"headline":"STUDIO LAUNCH","brandName":"MOTIONFOUNDRY"}'
node bin/mf.js skills run mf-animated-gif-badge --input '{"label":"SHIP IT","sublabel":"v2.1"}'

# Deconstruct a reference video or image via Reverse Engineering Lab
node bin/mf.js analyze videos/uploads/sample.mp4 --kind video --project autumn-brand-launch

# Issue a scoped API token for an external agent
node bin/mf.js tokens create --name "Claude Code" --agent claude-code
```

---

## 11. REST API, SSE & OpenAPI Usage

Full OpenAPI 3.1 schema: `GET /api/openapi.json`

```bash
# Enqueue a Graphic Design job and wait for completion
curl -s -X POST http://127.0.0.1:3000/api/jobs \
  -H "Content-Type: application/json" \
  -d '{
    "engine": "design",
    "operation": "create_graphic",
    "input": { "template": "social_poster", "headline": "MONOCHROME PRECISION" },
    "wait": true
  }'

# Subscribe to real-time job progress events (SSE)
curl -N http://127.0.0.1:3000/api/jobs/stream
```

Key endpoint groups:
- `/api/health`, `/api/capabilities`, `/api/openapi.json`, `/api/agents/adapters`
- `/api/projects`, `/api/projects/:id`, `/api/projects/:id/assets`, `/api/projects/:id/export`
- `/api/jobs`, `/api/jobs/:id`, `/api/jobs/stream`, `/api/workflows`, `/api/workflows/:id/execute`
- `/api/skills/native`, `/api/skills/native/:id`, `/api/skills/native/:id/toggle`, `/api/skills/native/:id/execute`, `/api/skills/library`, `/api/skills/library/:id`, `/api/skills/audit`
- `/api/repos`, `/api/repos/search`, `/api/repos/:id/install`, `/api/repos/:id/rollback`
- `/api/approvals`, `/api/approvals/:id/decide`, `/api/auth/tokens`, `/api/audit`
- `/api/files`, `/api/upload`, `/api/files/content` (HTTP `Range` byte-seeking), `/api/trash`, `/api/backups`

---

## 12. Project Structure

```text
MotionFoundry/
├── .github/workflows/ci.yml        # Automated GitHub Actions CI (Node 22 + Python 3.11)
├── adapters/                       # Ready-to-use MCP configs (OpenCode, Claude, Antigravity, Arena)
├── bin/
│   ├── mf.js                       # MotionFoundry CLI
│   └── mf-mcp.js                   # Local STDIO MCP Server
├── desktop/                        # Electron Desktop Studio shell (local/remote server supervisor)
├── docs/                           # Architecture, security audit & publication reports
├── public/                         # Black-and-white Studio Web UI (index.html, styles.css, app.js, studio-v2.js)
├── scripts/
│   ├── py_creative_worker.py       # Unified Python worker (Video, Design, Animation, Audio, Reverse Lab)
│   ├── media_tools.py              # MediaInfo & PySceneDetect helper
│   ├── setup.sh                    # Reproducible environment bootstrap script
│   ├── install-curated-skills.js   # Optional curated GitHub skill downloader
│   └── backup.js                   # CLI workspace snapshot tool
├── skills/
│   ├── native/                     # 10 original MIT MotionFoundry skill manifests (`manifest.json`)
│   ├── library/entries/            # 856 openly licensed redistributed skills (`SKILL.md` + `0644` scripts)
│   ├── library/external/           # 96 external reference stubs (`REFERENCE_STUB.md` + `MIGRATION_ANALYSIS.json`)
│   └── registry/                   # Central `skills-catalog.json`, duplicates, parent repos & security audit
├── src/
│   ├── core/                       # SQLite WAL DB, Auth/Audit, Projects, Jobs, Workflows, Exporter, OpenAPI
│   ├── engines/registry.js         # Truthful capability inspector + 5 creative engine handlers
│   ├── mcp/mcp-server.js           # Universal MCP JSON-RPC 2.0 server (17 scoped tools)
│   ├── repos/repo-manager.js       # Approval-gated repository installer + version rollback
│   ├── skills/native-registry.js   # Schema-validated skill runner + 952-entry library query engine
│   ├── server.js                   # HTTP/SSE/Range/MCP router with strict Bearer scope enforcement
│   └── storage.js                  # Traversal-safe filesystem manager + OS disk telemetry
├── storage/                        # Gitignored runtime root (.gitkeep only in Git)
├── tests/                          # 14 zero-mock E2E test suites (`server`, `platform-e2e`, `skills-migration`, `phase3-operational-validation`)
├── .env.example                    # Documented environment template
├── LICENSE                         # MIT License
├── THIRD_PARTY_NOTICES.md          # Open-source dependency attributions
├── package.json                    # Node 22 manifest
└── requirements.txt                # Python creative engine manifest
```

---

## 13. Automated Tests

MotionFoundry ships with a comprehensive zero-mock test suite using `node:test`:

```bash
npm test
```

What `npm test` verifies on every run:
- **Core Persistence & Crash Recovery (`Test A & J`):** Simulates an abrupt server shutdown mid-job (`status = 'running'`), restarts a fresh server against the SQLite DB, and verifies automatic job recovery and project preservation.
- **All 5 Creative Engines (`Test B, D, E, F`):** Generates real H.264 MP4 video + `.otio` + `.mlt`, editable layered `.svg` + `.png` + `.pdf`, eased 2D kinetic animation `.mp4` + `.motion.json` + `.blender.py`, `-14 LUFS` `.wav`/`.mp3` audio + 64-bin waveform, and Reverse Engineering Lab video/image recipes.
- **Portable Packaging (`Test I`):** Exports `.mfpkg.tar.gz` and verifies `native_editable`, `interchange`, and `rendered_output` counts in `manifest.mfpkg.json`.
- **MCP, CLI, Scoped Auth & Repo Rollback (`Test C, G, H`):** Verifies Streamable HTTP + STDIO MCP, scope-filtered tool visibility, CLI parity, `403` approval-gate blocking prior to approval, versioned archive installation, and instant `.tar.gz` rollback.
- **Storage & Security (`server.test.js`):** Verifies HTTP `Range` streaming, multipart limits, Trash soft-delete/restore, path-traversal blocking, and workspace backup/restore.

---

## 14. Export & Interchange Formats

Every generated or imported project file is classified honestly in `project_assets` and `manifest.mfpkg.json`:

- **`native_editable`**: `.svg` (semantic Inkscape/Penpot layers), `.design.json`, `.motion.json`, `.blender.py`, `.md` / `.json` creative briefs & recipes.
- **`interchange`**: `.otio` (OpenTimelineIO 0.18) and `.mlt` (Shotcut / Kdenlive XML).
- **`rendered_output`**: `.mp4` (H.264 + AAC `-14 LUFS`), `.wav` (PCM 48 kHz), `.mp3`, `.png`, `.jpg`, `.pdf`.
- **`export_package`**: Portable `.mfpkg.tar.gz` archive bundling project assets, editable sources, timelines, version history, and external-reference pointers for oversized raw camera files.

---

## 15. Storage Configuration

All mutable data lives under `STORAGE_ROOT` (`./storage` by default) in separated subdirectories (`videos/`, `audio/`, `images/`, `documents/`, `assets/`, `projects/`, `skills/`, `downloads/`, `temp/`, `backups/`, `.trash/`, `.meta/`).
- Live OS filesystem free/total capacity (`fs.statfsSync`) is reported alongside configurable soft UI budgets (`PATCH /api/config`).
- Temporary transcode/upload artifacts can be purged safely at any time via `POST /api/storage/purge-temp` or the Studio UI.

---

## 16. Security

- **Scoped API Tokens:** Tokens (`mf_<48-hex>`) are hashed with **SHA-256** at rest in SQLite (`api_tokens`). Twelve granular scopes (`capabilities:read`, `projects:read`, `projects:write`, `media:read`, `media:write`, `engines:execute`, `skills:read`, `skills:write`, `repos:read`, `repos:manage`, `approvals:manage`, `admin`) govern both REST endpoints and MCP tool visibility.
- **Approval Gates:** Installing external repositories or dependencies creates a `pending` approval record (`/api/approvals`) and returns `403 APPROVAL_REQUIRED` until explicitly approved by an operator.
- **Zero Untrusted Auto-Execution:** Imported repositories and skill archives have symlinks stripped and are scanned passively without executing `postinstall`, shell, or Python scripts.
- **Filesystem Sandboxing:** All file operations normalize paths, block null bytes and `..` segments, and validate `fs.realpathSync` containment inside `STORAGE_ROOT`.
- **Immutable Audit Trail:** Every token creation, job execution, MCP tool call, repository install/rollback, and approval decision is recorded in `audit_logs`.

---

## 17. Current Limitations

- **Browser-DOM Capture Engines (`hyperframes`, `remotion`):** NPM packages are installed, but rendering HTML/React compositions directly to MP4 requires a host `chromium` or `google-chrome` binary in `PATH`.
- **Desktop Creative Binaries (`blender`, `inkscape`, `gimp`, `kdenlive`, `shotcut`):** When running on a headless Linux server without X11/desktop packages, MotionFoundry generates native editable files (`.svg`, `.blender.py`) and NLE interchange timelines (`.otio`, `.mlt`) rather than invoking GUI binaries directly.
- **Offline Neural ASR/TTS Weights:** Large multi-gigabyte neural speech/vision model weights are intentionally excluded from Git; the Audio and Video engines operate deterministically offline using FFmpeg DSP (`afftdn`, `loudnorm`) and OpenCV/PySceneDetect signal analysis.

---

## 18. Roadmap

- **Headless Chromium Worker Pool:** Optional Playwright/Chromium container layer for native `Remotion` and `HyperFrames` DOM-to-MP4 rendering.
- **Headless Blender CLI Bridge:** Automatic invocation of `blender --background --python` when a host Blender 4.x binary is detected.
- **Pluggable Local Whisper / Piper Models:** Optional approval-gated model weight manager storing ONNX/GGUF voice & transcription weights under `STORAGE_ROOT/downloads/models/`.
- **Multi-User WebSocket Collaborative Timeline Preview:** Frame-accurate browser timeline scrubbing over `.otio` tracks.

---

## Licence

Released under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for open-source runtime library attributions.
