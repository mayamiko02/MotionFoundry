# MotionFoundry v2.0 — Independent AI-Powered Creative Production Platform

MotionFoundry is an agent-independent, local-first creative production studio and universal **Model Context Protocol (MCP)** platform. It unifies **Video Editing**, **Graphic & Vector Design**, **2D/3D Procedural Animation**, **Audio Mastering**, **Creative Reverse Engineering**, **Original Schema-Validated Skills**, and **Portable Project Packaging** behind a minimal monochrome studio UI and open agent APIs.

MotionFoundry works seamlessly offline for all installed creative engines and connects without vendor lock-in to **OpenCode**, **Claude Code**, **Google Antigravity**, **Arena Agent Mode**, **Electron Desktop**, or any HTTP / OpenAPI 3.1 / MCP client.

---

## Architecture Overview

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  HUMAN & EXTERNAL AGENT CLIENTS                                            │
│  • Web Studio UI (http://0.0.0.0:3000)   • Desktop Shell (desktop/main.js) │
│  • OpenCode / Claude Code / Antigravity  • Arena Agent Mode / CLI (mf)     │
└───────────────┬───────────────────────────────┬────────────────────────────┘
                │ REST + SSE + OpenAPI 3.1      │ MCP (STDIO + Streamable HTTP)
┌───────────────▼───────────────────────────────▼────────────────────────────┐
│  MOTIONFOUNDRY CORE PLATFORM (Node.js 22 + SQLite WAL `node:sqlite`)       │
│  • AuthAndAuditService: SHA-256 `mf_*` scoped tokens, approval gates, log  │
│  • ProjectService: Projects, versions, editable/interchange/render ledger  │
│  • JobQueueService: Persistent async job runner + crash recovery + SSE     │
│  • WorkflowService: Multi-step template-interpolated production pipelines  │
│  • NativeSkillRegistry: 8 original MIT executable skills + 952 skill audit │
│  • RepositoryManagerService: Approval-gated repo installs + rollback snaps │
│  • ProjectExporterService: Portable `.mfpkg.tar.gz` + `manifest.mfpkg.json`│
└───────────────┬────────────────────────────────────────────────────────────┘
                │ Streaming Subprocess RPC (`scripts/py_creative_worker.py`)
┌───────────────▼────────────────────────────────────────────────────────────┐
│  MULTI-DOMAIN CREATIVE ENGINES (Offline-Capable)                           │
│  1. Video Engine: FFmpeg 9.0 + OpenCV 5.1 + PySceneDetect + OTIO + MLT     │
│  2. Design Engine: Layered Editable W3C SVG 1.1 + Pillow PNG / JPEG / PDF  │
│  3. Animation Engine: 2D Kinetic Typography MP4 + Motion JSON + Blender py │
│  4. Audio Engine: Spectral Denoise (`afftdn`) + EQ + `-14 LUFS` Mastering  │
│  5. Reverse Engineering Lab: Cuts, Optical Flow, Palette, WCAG & Recipes   │
└────────────────────────────────────────────────────────────────────────────┘
```

For the full Phase 1 baseline audit, capability matrix, 952-skill licence breakdown, and storage quota root-cause analysis, see [`docs/PHASE_1_AUDIT_AND_ARCHITECTURE.md`](docs/PHASE_1_AUDIT_AND_ARCHITECTURE.md).

---

## Quick Start

### 1. Start the Platform Server
```bash
npm start
# Listening on http://0.0.0.0:3000 (REST, Web Studio UI, SSE, and POST /mcp)
```

### 2. Command-Line Interface (`bin/mf.js`)
```bash
node bin/mf.js health
node bin/mf.js capabilities
node bin/mf.js projects list
node bin/mf.js skills list
node bin/mf.js skills audit --q remotion
node bin/mf.js analyze videos/generated/reels-rank-industries/Reel-Variation-1-Dynamic-Hook-Cut.mp4 --project rank-industries-9-16-social-reels
```

### 3. Connect External AI Coding Agents (MCP)
Ready-to-use adapter templates are included in `adapters/`:
- **Claude Code:** `claude mcp add motionfoundry -- node /path/to/MotionFoundry/bin/mf-mcp.js` (or copy `adapters/claude-code/.mcp.json`)
- **OpenCode:** Copy `adapters/opencode/opencode.json`
- **Google Antigravity:** Copy `adapters/google-antigravity/antigravity.mcp.json`
- **Remote Streamable HTTP MCP:** `POST http://127.0.0.1:3000/mcp` with `Authorization: Bearer <mf_token>`

### 4. Desktop Studio Shell (Optional)
```bash
cd desktop
npm install
npm start
```

---

## Editability Honesty & Interchange Classification

MotionFoundry explicitly classifies every project asset so users and AI agents never confuse flat renders with editable source files:
- **`native_editable`**: Directly editable source documents (`.svg` with semantic Inkscape/Penpot layers, `.design.json`, `.motion.json`, `.blender.py`, `.md` recipes).
- **`interchange`**: Open NLE timeline interchange files (`.otio` OpenTimelineIO for DaVinci Resolve / Kdenlive; `.mlt` XML for Shotcut / Kdenlive).
- **`rendered_output`**: Encoded distribution masters (`.mp4`, `.wav`, `.mp3`, `.png`, `.jpg`, `.pdf`).

---

## Separated Storage & Git Hygiene

All runtime databases (`storage/.meta/motionfoundry.sqlite`), uploaded camera footage (`storage/videos/uploads/`), generated renders, imported repositories, and backups reside inside `STORAGE_ROOT` (`./storage` by default, configurable via `.env` or `config.local.json` to any external SSD/NAS volume) and are strictly excluded from Git commits.

---

## Automated Verification Suite

Run the full unit and end-to-end multi-engine integration suite (zero mocked engines, zero skipped tests):
```bash
npm test
```
