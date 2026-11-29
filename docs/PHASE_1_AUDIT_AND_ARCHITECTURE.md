# MotionFoundry — Phase 1 Baseline Audit & Platform Architecture Report

> **Audit Date:** 2026-11-29
> **Repository:** `mayamiko02/MotionFoundry` (branch `arena/63c0f31d-motionfoundry`)
> **Scope:** Unvarnished technical audit of the existing 8,548-line MotionFoundry codebase, runtime environment, 952-entry skill catalogue, 21 imported repositories, storage boundaries, security posture, and architectural blueprint for Phases 2–11.

---

## 1. Baseline Architecture Diagram (As-Built Before Phase 2)

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                       BROWSER CLIENT (public/index.html)                     │
│  Vanilla JS SPA (public/app.js · 2,044 LOC) + Dark Charcoal CSS (1,420 LOC)  │
│  Views: Home (w/ Reel Players), File Explorer, Skills Library, Modals        │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │ Unauthenticated HTTP / JSON / Range
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                     MONOLITHIC HTTP SERVER (src/server.js)                   │
│  Node.js v22.22.3 built-in `http` · Bound to 0.0.0.0:3000 · No Auth/RBAC     │
├──────────────────┬──────────────────┬───────────────────┬────────────────────┤
│ StorageService   │ SkillsService    │ BackupService     │ MediaToolsService  │
│ (src/storage.js) │ (src/skills.js)  │ (src/backup.js)   │(src/media-tools.js)│
│ - Safe path/real │ - GitHub tarball │ - Full storage    │ - Spawns Python    │
│ - Multipart      │ - Submodule pull │   .tar.gz archive │   CLI blocking per │
│ - Soft Trash     │ - Passive scan   │   & restore       │   HTTP request     │
└────────┬─────────┴────────┬─────────┴─────────┬─────────┴─────────┬──────────┘
         │                  │                   │                   │
         ▼                  ▼                   ▼                   ▼
┌────────────────────────────────────────────────────────┐ ┌───────────────────┐
│               FLAT FILESYSTEM (storage/)               │ │ PYTHON .venv CLI  │
│ - videos/uploads/ (4 user MOVs: 236.9 MB)              │ │ - OpenCV 5.1.0    │
│ - videos/generated/ (Showreel + 2 Edited 9:16 Reels)   │ │ - PySceneDetect   │
│ - skills/ (952 folders: 21 repos + 931 SKILL.md dirs)  │ │ - OpenTimelineIO  │
│ - projects/ (First-class project model MISSING;        │ │ - PyMediaInfo     │
│   currently just loose folders + .otio files)          │ │ - Pillow 13.0.0   │
│ - .meta/skills-registry.json & trash-registry.json     │ │ - FFmpeg n9.0.2   │
└────────────────────────────────────────────────────────┘ └───────────────────┘
         ▲
         │ Ad-hoc standalone CLI execution (NOT wired into API or Job Queue)
┌────────┴─────────────────────────────────────────────────────────────────────┐
│ STANDALONE REEL RENDERER (scripts/render_reels.py · 701 LOC)                 │
│ - Streaming 9:16 rotation, LUT color grade, zoom, Pillow typography,         │
│   FFT voice denoise, synthetic beat bed, -14 LUFS normalize, .otio export    │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Storage Limit Investigation (Actual Source Identified)

Per Requirement 10 ("Investigate the existing storage limits and identify their actual source. Do not assume the 10 GB limit is a hardware or hosting limitation"):

1. **The `10 GB` UI Quota (`10,737,418,240` bytes) is purely a hardcoded UI constant** in `src/config.js:52` (`STORAGE_QUOTA_BYTES` in `.env.example:15`), used only to draw the percentage bar in the left sidebar. It does not enforce or reflect disk capacity.
2. **The `500 MB` Upload Limit (`524,288,000` bytes)** is an application-level guard in `src/config.js:48` (`MAX_UPLOAD_BYTES`) enforced by `src/multipart.js` (and adjustable at runtime up to `20 GB` via `PATCH /api/config`).
3. **Actual Container Disk Hardware:** `df -h` confirms `/dev/root` is a **21 GB ext4 volume** with **18 GB free** (`2.4 GB` used, `12%` utilization), and **3.8 GB RAM** (`3.5 GB` available, `0 B` swap — which caused an OOM kill when an early non-streaming video script buffered 570 uncompressed 1080p frames in RAM; solved by streaming frames).
4. **Arena Sandbox Snapshot Constraint:** In this cloud environment, `.venv/` and `node_modules/` are excluded from container snapshots, and cumulative turn-end workspace artifacts have a best-effort ~128 MB / 10,000-file persistence ceiling. Separating `app code`, `project metadata (SQLite)`, `skills`, `third-party vendor cache`, `source media`, `renders`, and `temp/cache` into distinct configurable mount paths directly solves portability across both local drives and external SSDs/NAS volumes.

---

## 3. Honest Capability Matrix: What Actually Works vs. Partial vs. Reference-Only

| Subsystem / Tool | Current Status | Evidence & Technical Reality |
| :--- | :--- | :--- |
| **HTTP Media Explorer & Range Streaming** | **OPERATIONAL** | `src/server.js`, `src/storage.js`, `src/multipart.js` tested (`7/7` integration tests pass). Supports multi-file drag-and-drop upload, `206 Partial Content` video seeking, safe path traversal blocking, soft-delete Trash, and `.tar.gz` workspace backups. |
| **FFmpeg (`n9.0.2`) & FFprobe (`5.2.0`)** | **OPERATIONAL** | Static binaries installed (`imageio-ffmpeg` + `@ffprobe-installer/linux-x64`). Actively used for transcoding, audio denoising (`afftdn`), `loudnorm`, and muxing. Not yet wrapped in a reusable asynchronous Job Engine. |
| **MediaInfo (`pymediainfo 7.0.1`)** | **OPERATIONAL** | Wired to `POST /api/tools/mediainfo` and Explorer Inspector UI. |
| **PySceneDetect (`0.7.3`) + OpenCV (`5.1.0` headless)** | **OPERATIONAL** | Wired to `POST /api/tools/scenes` and Explorer Inspector UI; detects cuts and frame boundaries accurately. |
| **OpenTimelineIO (`0.18.1`)** | **OPERATIONAL** | Generates valid `.otio` timeline interchange files (`storage/projects/otio-timelines/*.otio`). Note: `.otio` is an **editorial interchange format**, not a native proprietary project binary. |
| **9:16 Vertical Reel Editing Pipeline** | **PARTIAL (Script-Only)** | `scripts/render_reels.py` produced two broadcast-clean 1080×1920 50fps MP4 reels + `.otio` timelines from the user's 4 uploaded `.MOV` files, with streaming low-RAM frame processing (`<120 MB`), Pillow typography, and audio mastering. **Gap:** Hardcoded as a standalone script rather than a parameterized, job-queued `VideoEngine` operation accessible via API/MCP/UI. |
| **Graphic Design (Pillow + Fonts + SVG)** | **PARTIAL** | Pillow `13.0.0` + bundled TTF font families (`BigShoulders`, `BricolageGrotesque`, `CrimsonPro`, `Geist`, `DejaVu`) work for raster overlays, but there is **no Graphic Design Engine** yet for parameterized SVG generation/editing, posters, social cards, brand kits, or editable SVG/JSON design documents. |
| **HyperFrames (`0.9.106`), Remotion (`4.0.547`), GSAP (`3.15.1`)** | **INSTALLED / PARTIAL** | NPM packages are installed (`./node_modules/.bin/hyperframes` outputs `0.9.106`), **but** headless Chromium/Playwright is **not installed** in system `PATH`, so browser-captured HTML/React video rendering cannot execute until either headless Chromium is installed or frames are rendered via deterministic canvas/SVG/Python/Node pipelines. Motion Canvas is **not installed**. |
| **Audio Processing & Speech Recognition** | **PARTIAL** | FFmpeg `afftdn`/`acompressor`/`loudnorm` + Python `wave`/`numpy` synthesis and `pocketsphinx 5.1.1` / `vosk 0.3.45` are installed, **but** Vosk lacks a downloaded acoustic language model (GitHub release redirect to `objects.githubusercontent.com` is blocked by network allowlist) and `openai/whisper` has no PyTorch/weights installed in this CPU sandbox. PocketSphinx default US-English model works for rough timing but has low accuracy on accented speech. |
| **Desktop Suites: Blender, GIMP, Inkscape, Kdenlive, Shotcut, Penpot, Graphite** | **REPO REFERENCE / FORMAT INTERCHANGE ONLY** | Zero native GUI binaries exist in this headless Linux container (`apt` lists are empty; no X11/Wayland display). Moreover, **14 of the 21 imported parent repos in `storage/skills/` were compacted** down to `README`, `LICENSE`, `REQUIREMENTS_INSPECTION.md`, and `REPOSITORY_STRUCTURE_INDEX.md` to fit disk/snapshot limits. MotionFoundry can generate compatible **interchange/script artifacts** (`.svg` for Inkscape/Penpot, `.otio`/`.mlt` XML for Shotcut/Kdenlive, `.py` `bpy` generator scripts for Blender), and must clearly label them as **interchange or generator scripts** rather than claiming live binary execution when the host binary is absent. |
| **Registered Skills Catalogue (`952` entries)** | **CATALOGUE ONLY (NOT EXECUTABLE)** | Audit of `storage/.meta/skills-registry.json` reveals: **21** parent repo entries, **711** pure Markdown prompt/instruction files (`SKILL.md` for Claude/OpenCode), and **220** folders containing helper `.py`/`.js`/`.sh` files that are **untested and unwired** to any MotionFoundry execution engine. None have JSON input/output schemas, quality criteria, or automated test cases. **30 skill base names (62 entries)** are duplicated across `flitzrrr--*`, `opencode--*`, and `herk--*`. |
| **Projects, Job Queue, Workflow Orchestrator** | **MISSING** | No first-class Project entity (`project.json`/SQLite), no async Job Queue, no task state machine (`queued` → `running` → `completed`/`failed`), no WebSocket/SSE progress stream, no persistent task logs. |
| **Universal Agent Layer (MCP, CLI, OpenAPI, Adapters)** | **MISSING** | No MCP server (STDIO or Streamable HTTP), no `mf` CLI, no OpenAPI 3.1 spec, and no connection adapters/configs for OpenCode, Claude Code, Google Antigravity, or Arena. |
| **Reverse Engineering Lab** | **MISSING** | `lisn0/reverse-engineer-any-video` is staged in `downloads/tools`, and basic cut detection exists, but there is no unified Reverse Engineering Lab module producing structured JSON/Markdown Production Briefs, Editing Recipes, Color/Typography/Layout Specs, and reusable workflow templates from reference videos or images. |
| **Security, Auth, Tokens, Scopes & Approval Gates** | **MISSING / VULNERABLE** | Server binds to `0.0.0.0:3000` with **zero authentication**, no API tokens, no capability scopes, no approval queue for repo installs or destructive actions, and no structured audit log. (Note: In Arena Preview, port 3000 must bind `0.0.0.0` for the live browser preview iframe to connect, so we must pair localhost/same-origin session bootstrap or scoped API token enforcement with explicit local-first defaults `127.0.0.1` outside container preview mode.) |

---

## 4. Network & Environment Dependency Boundary

| Operation | Works Offline (Zero Internet)? | Requires Outbound Network? | Sandbox Network Constraint Note |
| :--- | :---: | :---: | :--- |
| Core Server, SQLite State, Job Queue, Projects, Exports | **Yes** | No | 100% local Node.js `v22.22.3` (`node:sqlite`, `node:http`, `node:crypto`). |
| Video Editing, Scene Analysis, Audio Mastering, SVG/Raster Design, Procedural 2D Animation, OTIO Export | **Yes** | No | 100% local via `.venv` (`OpenCV`, `PySceneDetect`, `OTIO`, `MediaInfo`, `Pillow`, `NumPy`, `FFmpeg`) + local fonts. |
| MCP STDIO & Streamable HTTP, REST API, SSE Progress, CLI | **Yes** | No | 100% local loopback / LAN / container transport. |
| GitHub Repo Search, Metadata/License Inspection, Tarball Clone | No | **Yes (`api.github.com`, `codeload.github.com`)** | Allowed and verified in this environment. |
| NPM / PyPI Approved Package Installation | No | **Yes (`registry.npmjs.org`, `pypi.org`, `files.pythonhosted.org`)** | Allowed and verified in this environment. |
| External Cloud AI APIs / GitHub S3 Release Binaries (`objects.githubusercontent.com`) | No | **Yes (Blocked in current sandbox)** | Sandbox outbound allowlist permits only GitHub API/codeload, npm, and PyPI. Platform must gracefully degrade and never depend on external AI APIs. |

---

## 5. Technical Debt & Risk Report

1. **Conflation of Third-Party Prompt Files with Platform Capabilities:** Storing 952 third-party `SKILL.md` files alongside compacted monorepo directories under a single flat `storage/skills/` registry misleads users and agents into believing 952 executable tools exist.
   - *Fix:* Separate **Native MotionFoundry Verified Skills** (`skills/mf-*`, schema-validated, versioned, tested, backed by real engines) from **Imported Reference Skill Packs / Repositories** (`vendor/` & `reference-packs/`, clearly tagged `instructional` or `reference-only` with license & provenance).
2. **Duplicate Skill Entries & License Mixing:** 30 skill slugs appear twice or three times (`opencode--docx` vs `flitzrrr--docx`, `herk--hyperframes` vs `hyperframes--hyperframes`), and GPL-3.0/GPL-2.0+ repos (`blender`, `gimp`, `inkscape`, `kdenlive`, `shotcut`) sit next to MIT/Apache-2.0 skills.
   - *Fix:* Enforce license classification (`permissive`, `weak-copyleft`, `strong-copyleft`, `proprietary/custom`) in the Repository & Skill Registry; never copy copyleft code into MotionFoundry core.
3. **Synchronous Child-Process Blocking in HTTP Handlers:** `MediaToolsService` runs `execFile` directly inside HTTP request handlers with no concurrency limit, job ID, cancellation, or crash recovery.
   - *Fix:* Route all heavy media/design/analysis tasks through a persistent **SQLite-backed Job Queue** with worker concurrency limits, progress events, and restart recovery (Acceptance Test J).
4. **Hardcoded Reel Script:** `scripts/render_reels.py` proved the creative quality of the video pipeline, but its clip list and overlay theme are hardcoded in Python.
   - *Fix:* Refactor into a parameterized Python engine (`engines/video_composer.py`) invoked by `MotionFoundry Core` from JSON job specs so any project, agent, CLI call, or Studio UI can compose videos and reels dynamically.
5. **User Data Protection in Git:** User's 4 `.MOV` files (`DSC_4255.MOV`..`DSC_4269.MOV`, 237 MB) and rendered reels (`42.6 MB`) reside in `storage/videos/`. `.gitignore` currently excludes `storage/*`, which properly kept user footage out of Git — this protection must be strictly maintained across all future storage migrations.

---

## 6. Retention, Rewrite, and New-Build Decisions

- **RETAIN (Proven & Tested):**
  - Path-safe filesystem resolution, symlink-stripping archive extraction, multipart upload parser (`src/multipart.js`), HTTP byte-range media streaming, Trash soft-delete, `.tar.gz` snapshot logic, custom TLS CA bundle agent for GitHub API/tarball downloads, `scripts/media_tools.py`, and the streaming 9:16 video composition/audio mastering algorithms from `scripts/render_reels.py` (plus all existing user footage and rendered reels in `storage/`).
- **REFACTOR / REWRITE:**
  - Replace flat JSON registries with a transactional **SQLite Core Database (`node:sqlite`)** storing `projects`, `project_assets`, `jobs`, `job_events`, `workflows`, `native_skills`, `imported_repos`, `api_tokens`, `approvals`, and `audit_logs` while keeping automatic import/migration of existing `storage/` files and skills.
  - Upgrade the Vanilla JS Web UI from a simple 3-tab File Explorer into the clean black-and-white studio **MotionFoundry Production Dashboard** (Dashboard, Projects, Video Studio, Graphic Design Studio, Animation Studio, Audio Studio, Reverse Engineering Lab, Skills Library, Tool Library, Repository Manager, Agent Connections, Job Queue, Media Library, Exports, Settings) backed 100% by real system state.
- **BUILD NEW:**
  1. **Core Platform (`src/core/`):** SQLite store, Project service, persistent Job Queue + Worker Runner + SSE live progress stream, Workflow DAG/step orchestrator, Auth/Scoped API Tokens, Approval Gate service, Audit Logger.
  2. **Creative Engines (`src/engines/` + `scripts/engines/`):**
     - `video`: FFmpeg/FFprobe ops, parameterized Reel & Multi-Scene Video Composer, PySceneDetect, OpenTimelineIO, Shotcut/Kdenlive MLT XML & Blender VSE script generators.
     - `design`: Editable **SVG Vector Studio Engine** (logos, social cards, posters, labels, slide decks) + **Pillow Raster & Typography Engine** + SVG/PNG/JPEG/PDF export.
     - `animation`: Procedural 2D Kinetic Typography & Motion Graphics Renderer (MP4/MOV + editable JSON motion spec + GSAP/HTML preview + Blender `bpy` 3D scene script generator).
     - `audio`: Voiceover cleanup (`afftdn` + EQ + compression + `-14 LUFS` mastering), waveform/spectrum/BPM/silence analyzer, procedural SFX/bed generator, WAV/MP3 stem exporter.
     - `intelligence` & `reverse-engineering-lab`: Automated Reference Video & Graphic Design Analyzer producing structured **Editing Recipes**, **Color Palettes**, **Layout/Typography Specs**, **Storyboards**, and **Executable Workflow Templates**.
  3. **Original MotionFoundry Skills Library (`skills/catalog/`):** Independently engineered, MIT-licensed MotionFoundry skills with full JSON Input/Output Schemas, required engine bindings, quality criteria, version, provenance, and executable test cases — alongside a structured Audit & Classification Index of the 952 imported third-party entries.
  4. **Universal Agent Connection Layer (`src/mcp/`, `bin/mf.js`, `adapters/`):**
     - Full **MCP Server** supporting both **STDIO** (`bin/mf-mcp.js`) and **Streamable HTTP** (`POST/GET /mcp`) with capability filtering & approval gates.
     - **OpenAPI 3.1** specification (`GET /api/openapi.json`).
     - **`mf` CLI** (`bin/mf.js`) for projects, capabilities, workflows, jobs, analysis, repo management, and server lifecycle.
     - Ready-to-use adapter configs for **OpenCode**, **Claude Code**, **Google Antigravity**, and **Arena Agent Mode**.
  5. **Desktop Application (`desktop/`):** Cross-platform Electron / Tauri-compatible lightweight desktop wrapper (`desktop/main.js` + `desktop/package.json` + local/remote instance switcher & health manager) sharing the unified studio interface.

---

## 7. Proposed Repository Structure

```text
MotionFoundry/
├── bin/
│   ├── mf.js                       # MotionFoundry CLI (projects, jobs, skills, engines, server)
│   └── mf-mcp.js                   # STDIO MCP Server entrypoint for Claude Code / OpenCode / Antigravity
├── src/
│   ├── config.js                   # Multi-root storage & security/auth configuration
│   ├── server.js                   # HTTP + SSE + Streamable HTTP MCP + OpenAPI router
│   ├── core/
│   │   ├── db.js                   # node:sqlite persistent database & schema migrations
│   │   ├── auth.js                 # API tokens, capability scopes, localhost-first & preview guards
│   │   ├── audit.js                # Immutable audit trail & approval gate manager
│   │   ├── projects.js             # First-class Project lifecycle, versioning & asset binding
│   │   ├── jobs.js                 # Persistent Job Queue, worker pool, SSE events & crash recovery
│   │   ├── workflows.js            # Multi-step composable skill/engine workflow orchestrator
│   │   └── exporter.js             # Portable project packaging (.mfpkg.tar.gz) & multi-format exporter
│   ├── engines/
│   │   ├── registry.js             # Live runtime probing (truthful status: operational / interchange / missing)
│   │   ├── video-engine.js         # FFmpeg/FFprobe, Reel/Video Composer, SceneDetect, MediaInfo, OTIO
│   │   ├── design-engine.js        # Editable SVG generator/editor, Pillow layout/raster/PDF engine
│   │   ├── animation-engine.js     # Kinetic typography, procedural 2D motion renderer & Blender bpy builder
│   │   ├── audio-engine.js         # Denoise, voiceover chain, loudness mastering, waveform/rhythm analysis
│   │   └── reverse-lab.js          # Reference video & graphic design reverse-engineering -> recipes & briefs
│   ├── skills/
│   │   ├── native-registry.js      # Schema-validated original MotionFoundry skills + dependency resolver
│   │   └── legacy-auditor.js       # Classifier, deduplicator & license auditor for the 952 imported entries
│   ├── repos/
│   │   └── repo-manager.js         # GitHub search, metadata/license inspection, approval gate, version/rollback
│   ├── mcp/
│   │   └── mcp-server.js           # JSON-RPC 2.0 MCP protocol (STDIO + Streamable HTTP) w/ scoped tools
│   ├── storage.js                  # Hardened path-safe multi-root media & file service
│   ├── multipart.js                # Streaming multipart upload parser
│   ├── backup.js                   # Workspace & project snapshot/restore service
│   └── mime.js                     # Media & project format registry
├── scripts/
│   ├── media_tools.py              # MediaInfo / PySceneDetect / OTIO CLI worker
│   ├── render_reels.py             # Preserved Rank Industries 9:16 reel builder
│   └── py_creative_worker.py       # Parameterized Python worker (video compose, design, animation, audio, reverse-lab)
├── skills/
│   └── native/                     # Original MotionFoundry executable skills (manifest.json + tests)
├── adapters/
│   ├── opencode/                   # opencode.json MCP + tool configuration
│   ├── claude-code/                # .mcp.json + Claude Code integration guide
│   ├── google-antigravity/         # Antigravity MCP server & HTTP connector config
│   └── arena/                      # Arena Agent Mode CLI / HTTP / preview integration guide
├── desktop/
│   ├── package.json                # Standalone Desktop App shell (Electron) managing local/remote servers
│   ├── main.js                     # Server process supervisor, tray/menu, instance switcher
│   └── preload.js                  # Context-isolated bridge
├── public/                         # Black & white futuristic studio Web Dashboard (zero build step)
├── docs/
│   ├── PHASE_1_AUDIT_AND_ARCHITECTURE.md
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── ATTRIBUTIONS_AND_LICENSES.md
├── tests/                          # Phase-by-phase unit, integration & Acceptance Tests (A through J)
└── storage/                        # Gitignored separated runtime roots (db, projects, media, renders, vendor, cache)
```

---

## 8. Technology Stack & Rationale

1. **Backend Core — Node.js `v22.22.3` Standard Library (`node:http`, `node:sqlite`, `node:crypto`, `node:child_process`):**
   - Zero fragile framework churn, instant startup (`<300ms`), native synchronous/WAL SQLite (`DatabaseSync`) built right into Node 22 without C++ `node-gyp` build failures, and 100% portable offline execution.
2. **Creative Compute Worker — Python `3.11` (`.venv` with `OpenCV 5.1`, `PySceneDetect 0.7.3`, `OpenTimelineIO 0.18.1`, `PyMediaInfo 7.0.1`, `Pillow 13.0`, `NumPy 2.4`, `imageio-ffmpeg n9.0.2`):**
   - Already installed, verified, and proven on 1080×1920 50fps broadcast video rendering, audio FFT denoising, raster/vector typography, and `.otio` interchange.
3. **Agent Interoperability — Native JSON-RPC 2.0 MCP (STDIO + Streamable HTTP) + REST + SSE + OpenAPI 3.1:**
   - Implementing the exact Model Context Protocol specification (`initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read`) directly over STDIO and Streamable HTTP (`POST /mcp`) guarantees compatibility with Claude Code, OpenCode, Google Antigravity, and custom agents with zero SDK version lock-in.
4. **Frontend Studio & Desktop Shell — Modular Vanilla ES2022 + CSS Custom Properties + Electron Desktop Supervisor:**
   - Loads instantaneously with zero bundler build step required offline, renders clean high-contrast monochrome studio panels, streams real SSE job events, and wraps cleanly in Electron (`desktop/`) to supervise local or remote MotionFoundry servers.

---

## 9. Controlled Implementation Roadmap & First Concrete Milestone

- **Milestone 1 (Phase 2 + Phase 3 — STARTING NOW):**
  - Implement `src/core/db.js` (SQLite WAL store with automatic non-destructive migration of existing `storage/` media, skills, and the Rank Industries Reels project).
  - Implement `src/core/auth.js` & `src/core/audit.js` (API token & scope system, approval gates, immutable audit log, safe local/preview defaults).
  - Implement `src/core/projects.js` (First-class Projects with source media, generated assets, scripts, storyboards, timelines, renders, versions, notes) and auto-register the user's existing **Rank Industries Reels** work as Project #1 so zero user work is lost.
  - Implement `src/core/jobs.js` & `src/core/workflows.js` (Persistent Job Queue with restart recovery, worker execution, SSE live progress `/api/jobs/stream`, and parameterized preservation of the working Video/Reel Editor in `src/engines/video-engine.js`).
  - Verify with automated integration tests (including crash/restart recovery for Acceptance Test J) and commit cleanly before advancing to Phase 4 (MCP + CLI + OpenAPI), Phase 5 (Native Skills & 952-Skill Auditor), Phase 6–7 (Design/Animation/Audio Engines + Reverse Engineering Lab), Phase 8–9 (Agent Adapters + Repo Manager), and Phase 10–11 (Full Black-and-White Studio Dashboard, Desktop App, Exporter, and Acceptance Tests A–J).
