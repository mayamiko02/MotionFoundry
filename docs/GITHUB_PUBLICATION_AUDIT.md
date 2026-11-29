# MotionFoundry v2.0 — Pre-Publication Security & File Inventory Audit

**Audit Date:** 2026-11-29  
**Source Workspace:** `/home/user/MotionFoundry`  
**Development Branch:** `arena/63c0f31d-motionfoundry` (Baseline Commit: `73ee569017c08d19a32547a90177a316b7abe6a5`)  
**Target Remote:** `https://github.com/mayamiko02/MotionFoundry.git` (`PRIVATE`, Primary Branch: `main`)

---

## 1. Executive Summary

Before publishing MotionFoundry v2.0 to GitHub, a full security, credential, licence, and binary-hygiene audit was performed across all tracked files, untracked files, Git commit history (`d2bfd87..73ee569`), environment files, SQLite databases, and runtime `storage/` directories.

- **Secrets / Tokens / Passwords / SSH Keys in Git Tree & History:** **0 found** (verified via regex scan across `git ls-files` and `git log`).
- **Private Client Media / Personal Camera Footage in Git:** **0 committed** (`storage/videos/uploads/DSC_*.MOV` and `storage/videos/generated/reels-rank-industries/*.mp4` remain safely preserved on local disk and strictly excluded via `.gitignore`).
- **Local SQLite Databases & Audit Logs in Git:** **0 committed** (`storage/.meta/motionfoundry.sqlite*` excluded via `storage/.*` and `*.sqlite*`).
- **Third-Party Copied Repos in Source Tree:** **0 vendored** (all 21 external repositories / 952 reference skills reside exclusively inside gitignored `storage/skills/` and `storage/downloads/vendor-repos/`).

---

## 2. Sensitive & Runtime Categories Inspected and Excluded

All local workspace files remain intact on `/home/user/MotionFoundry` (zero user data deleted), while `.gitignore` strictly prevents them from entering Git:

| Category | Workspace Path(s) Inspected | Status in Workspace | Publication Action |
| :--- | :--- | :--- | :--- |
| **Personal Camera Footage** | `storage/videos/uploads/DSC_4255.MOV`, `DSC_4257.MOV`, `DSC_4266.MOV`, `DSC_4269.MOV` (`237 MB`) | Preserved locally | **Excluded** (`storage/*`, `*.mov`) |
| **Client Deliverables & Renders** | `storage/videos/generated/reels-rank-industries/*.mp4` (`42.6 MB`), `storage/projects/otio-timelines/*.otio` | Preserved locally | **Excluded** (`storage/*`, `*.mp4`) |
| **Active Project Data & Recipes** | `storage/projects/rank-industries-9-16-social-reels/*` | Preserved locally | **Excluded** (`storage/*`) |
| **Local SQLite Databases** | `storage/.meta/motionfoundry.sqlite`, `-wal`, `-shm` (contains hashed token records & local job history) | Preserved locally | **Excluded** (`storage/.*`, `*.sqlite*`, `*.db`) |
| **Imported Third-Party Skill Trees** | `storage/skills/*` (`952` imported items), `storage/.meta/skills-registry.json` | Preserved locally | **Excluded** (`storage/*`, `storage/.*`) |
| **Local Dependency Trees** | `node_modules/`, `.venv/`, `desktop/node_modules/` | Preserved locally | **Excluded** (`node_modules/`, `.venv/`) |
| **Environment & Credentials** | `.env`, `config.local.json`, `*.pem`, `*.key`, `credentials.json`, `.netrc` | Checked (none tracked) | **Excluded** (only sanitized `.env.example` published) |
| **Archives, Backups & Temp** | `storage/backups/`, `storage/temp/`, `storage/.trash/`, `*.tar.gz`, `*.mfpkg.tar.gz`, `*.zip` | Checked | **Excluded** |

---

## 3. Code Portability & Hardcoded Path Audit

During inspection of tracked scripts, two portability improvements were identified and remediated prior to publication:

1. **Workspace Path Portability (`scripts/render_reels.py`):** Replaced the sandbox-specific constant `REPO_ROOT = "/home/user/MotionFoundry"` with dynamic path resolution `os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))`. Confirmed zero remaining `/home/user` references across the entire repository (`git grep "/home/user"` returns 0 matches).
2. **Cross-Platform Font Fallback (`scripts/py_creative_worker.py`):** Hardened `load_font()` so that fresh clones on Linux, macOS, or Windows without optional `storage/skills/` fonts or DejaVu TTFs gracefully fall back to OS fonts or Pillow’s built-in scalable font (`ImageFont.load_default(size=...)`) instead of raising `OSError`.

---

## 4. Approved File Inventory for Publication

Only clean, auditable source code, manifests, tests, adapter templates, documentation, and licence notices are tracked for publication:

- **Core Platform (`src/core/`):** `auth.js`, `bootstrap.js`, `db.js`, `exporter.js`, `jobs.js`, `openapi.js`, `projects.js`, `workflows.js`
- **HTTP Server & Storage (`src/`):** `server.js`, `config.js`, `storage.js`, `multipart.js`, `mime.js`, `skills.js`, `media-tools.js`, `backup.js`, `seed.js`
- **Creative Engines & Python Worker:** `src/engines/registry.js`, `scripts/py_creative_worker.py`, `scripts/media_tools.py`, `scripts/render_reels.py`
- **Native Original Skills (`MIT`):** `src/skills/native-registry.js` + 8 JSON manifests under `skills/native/mf-*/manifest.json`
- **Universal Agent Interfaces:** `src/mcp/mcp-server.js`, `bin/mf-mcp.js`, `bin/mf.js`, `adapters/opencode/`, `adapters/claude-code/`, `adapters/google-antigravity/`, `adapters/arena/`
- **Repository Manager:** `src/repos/repo-manager.js`
- **Web Studio & Desktop App:** `public/index.html`, `public/styles.css`, `public/app.js`, `public/studio-v2.js`, `desktop/main.js`, `desktop/preload.js`, `desktop/package.json`
- **Dependency, Setup & CI Configs:** `package.json`, `package-lock.json`, `requirements.txt`, `scripts/setup.sh`, `scripts/install-curated-skills.js`, `scripts/backup.js`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`
- **Tests, Docs & Licences:** `tests/server.test.js`, `tests/platform-e2e.test.js`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, `README.md`, `docs/PHASE_1_AUDIT_AND_ARCHITECTURE.md`, `docs/RESEARCHED_SKILLS_CATALOG.md`, `docs/GITHUB_PUBLICATION_AUDIT.md`, `docs/GITHUB_PUBLICATION_REPORT.md`
