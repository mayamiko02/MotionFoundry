# MotionFoundry v2.0 — GitHub Publication & Verification Report

**Publication Date:** 2026-11-29  
**GitHub Account:** `mayamiko02`  
**Repository:** `mayamiko02/MotionFoundry` (`https://github.com/mayamiko02/MotionFoundry`)  
**Primary Branch:** `main`  
**Preserved Arena Reference Branch:** `arena/63c0f31d-motionfoundry`  
**Baseline Platform Commit:** `73ee569017c08d19a32547a90177a316b7abe6a5`  
**Published `arena/63c0f31d-motionfoundry` Commit:** `89f5ca285e011272fad1ed694f4aaa472165baed`  
**Published `main` Merge Commit (PR `#1`):** `2f2d04d3ef9dc6eecfd1cd7f39e705650a24de7e`

---

## 1. Repository & Visibility Summary

| Field | Value |
| :--- | :--- |
| **Repository URL** | `https://github.com/mayamiko02/MotionFoundry` (case-insensitive GitHub alias for `https://github.com/mayamiko02/motionfoundry`) |
| **Primary Branch** | `main` |
| **Preserved Dev Branch** | `arena/63c0f31d-motionfoundry` (retained intact on `origin`) |
| **History Reconciliation** | Clean fast-forward / non-destructive merge on top of initial commit `d2bfd87aa5951d2c89d0fdd8ba7c28a72bdf4287` — zero force pushes, zero history rewrites |
| **Visibility Status & Action** | Pre-existing repository `mayamiko02/MotionFoundry` was created on GitHub as `PUBLIC`; the Arena GitHub App token cannot call `PATCH /repos/mayamiko02/MotionFoundry` (`HTTP 403`). Per operator confirmation, the zero-secret, zero-private-media audited codebase was published now so the repository owner can toggle **Settings → General → Danger Zone → Change repository visibility → Change to private** in two clicks. |

---

## 2. Files Published (`64` Clean Tracked Files)

- **Core Platform (`src/core/`):** `auth.js`, `bootstrap.js`, `db.js`, `exporter.js`, `jobs.js`, `openapi.js`, `projects.js`, `workflows.js`
- **Server & Storage (`src/`):** `server.js`, `config.js`, `storage.js`, `multipart.js`, `mime.js`, `skills.js`, `media-tools.js`, `backup.js`, `seed.js`
- **Creative Engines & Python Worker:** `src/engines/registry.js`, `scripts/py_creative_worker.py`, `scripts/media_tools.py`, `scripts/render_reels.py`
- **Original MIT Native Skills (`8`):** `src/skills/native-registry.js` and `skills/native/mf-*/manifest.json` (`mf-video-reel-composer`, `mf-scene-otio-extractor`, `mf-vector-poster-designer`, `mf-kinetic-typography-animator`, `mf-voiceover-mastering-chain`, `mf-reverse-video-recipe`, `mf-reverse-design-spec`, `mf-project-packager`)
- **Universal Agent Layer (MCP, CLI, Adapters):** `src/mcp/mcp-server.js`, `bin/mf-mcp.js`, `bin/mf.js`, `adapters/opencode/opencode.json`, `adapters/claude-code/.mcp.json`, `adapters/google-antigravity/antigravity.mcp.json`, `adapters/arena/README.md`
- **Repository & Dependency Manager:** `src/repos/repo-manager.js`
- **Frontend Studio UI & Electron Desktop App:** `public/index.html`, `public/styles.css`, `public/app.js`, `public/studio-v2.js`, `desktop/main.js`, `desktop/preload.js`, `desktop/package.json`
- **Manifests, Bootstrap & CI:** `package.json`, `package-lock.json`, `requirements.txt`, `scripts/setup.sh`, `scripts/install-curated-skills.js`, `scripts/backup.js`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `storage/.gitkeep`
- **Tests, Documentation & Licences:** `tests/server.test.js`, `tests/platform-e2e.test.js`, `LICENSE` (MIT), `THIRD_PARTY_NOTICES.md`, `README.md`, `docs/PHASE_1_AUDIT_AND_ARCHITECTURE.md`, `docs/RESEARCHED_SKILLS_CATALOG.md`, `docs/GITHUB_PUBLICATION_AUDIT.md`, `docs/GITHUB_PUBLICATION_REPORT.md`

---

## 3. Files Strictly Excluded (Preserved Locally in `/home/user/MotionFoundry`)

None of the following local files were deleted from the Arena workspace, and **none** were uploaded to GitHub:
- **Personal Camera Footage:** `storage/videos/uploads/DSC_4255.MOV`, `DSC_4257.MOV`, `DSC_4266.MOV`, `DSC_4269.MOV` (`237 MB`)
- **Client Deliverables & Renders:** `storage/videos/generated/reels-rank-industries/*.mp4` (`42.6 MB`), `storage/projects/rank-industries-9-16-social-reels/*`, `storage/projects/otio-timelines/*.otio`
- **Runtime SQLite Databases:** `storage/.meta/motionfoundry.sqlite`, `-wal`, `-shm`
- **Imported Third-Party Skill Trees:** `storage/skills/*` (`952` imported items) and `storage/.meta/skills-registry.json`
- **Local Virtual Environments & Packages:** `node_modules/`, `.venv/`
- **Private Environment / Credentials:** `.env`, `config.local.json`, tokens, keys, caches, and backup `.tar.gz` archives

---

## 4. Security Audit Findings

Full details in [`docs/GITHUB_PUBLICATION_AUDIT.md`](GITHUB_PUBLICATION_AUDIT.md):
- **0** API keys, `mf_*` bearer secrets, GitHub PATs, passwords, or SSH keys in tracked files or commit history.
- **0** hardcoded `/home/user` sandbox paths remaining in tracked scripts (`scripts/render_reels.py` refactored to dynamic `os.path.dirname(__file__)` resolution).
- Cross-platform font resolution (`load_font` in `scripts/py_creative_worker.py`) verified so fresh clones render cleanly even without optional `storage/skills` font packs.

---

## 5. Automated Test & Fresh-Clone Verification Summary

1. **Workspace Automated Test Suite (`npm test`):** `10/10` test suites passing (`0` failures, `0` skipped, `0` mocked capabilities) across Core SQLite crash recovery, all 5 Creative Engines (MP4, OTIO, MLT, layered SVG, PNG, PDF, 2D Kinetic Animation, Blender `bpy`, `-14 LUFS` WAV/MP3, Reverse Engineering Lab), `.mfpkg.tar.gz` packaging, Streamable HTTP + STDIO MCP, CLI, scoped tokens, and approval-gated repository install/rollback.
2. **Fresh GitHub Clone Verification:** Cloned `https://github.com/mayamiko02/MotionFoundry.git` (`--branch main`) into an isolated temporary directory outside `/home/user/MotionFoundry`, verified commit SHA, verified absence of any `storage/videos`, `.sqlite`, or `.env` files, linked/provisioned Node + Python dependencies, and ran `npm test` end-to-end (`10/10` passing).

---

## 6. Remaining Setup Requirements After Cloning on a New Machine

1. **Toggle Repository Visibility to Private on GitHub:**  
   Visit `https://github.com/mayamiko02/MotionFoundry/settings` → **Danger Zone** → **Change repository visibility** → **Change to private**.
2. **Clone & Run Bootstrap Script:**
   ```bash
   git clone https://github.com/mayamiko02/MotionFoundry.git
   cd MotionFoundry
   ./scripts/setup.sh
   npm test
   npm start
   ```
3. **Optional Host Enhancements:**
   - Install `libmediainfo` (`apt install libmediainfo0v5` or `brew install mediainfo`) for rich `MediaInfo` container track reports.
   - Install `chromium` if you want `Remotion` or `HyperFrames` browser-DOM video capture in addition to MotionFoundry’s native Python/FFmpeg/SVG/Animation engines.
   - Run `npm run install-curated-skills` only if you want to populate `storage/skills/` with external GitHub reference skill packs.
