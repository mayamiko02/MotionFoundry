# MotionFoundry

AI-powered creative production studio, media asset manager, reusable agent skills library, and motion graphics experimentation workspace.

MotionFoundry provides a lightweight, zero-dependency **Node.js local server** paired with a dark charcoal, desktop-first **web media management dashboard** inspired by Windows File Explorer and professional creative production tools.

---

## Features

- **Media & File Management**
  - Browse, search, sort, and filter **Videos**, **Audio**, **Images**, **Documents**, **Assets**, **Projects**, **Skills Library**, and **Downloads**.
  - **Drag-and-drop** and multi-file uploads with real-time progress bars and clear error reporting.
  - Automatic media-type routing when files are dropped onto **Home**, or direct upload into any open folder.
  - **Inline Previews** for video (with HTTP `Range` byte-seeking), audio, images, PDFs, code, and Markdown/text documents.
  - **Grid and List view** toggle, breadcrumb folder navigation, folder creation, renaming, and confirmed deletion.
  - Configurable maximum upload size via environment variables or live from the dashboard.
- **Dedicated Skills Library**
  - Organise downloaded **GitHub repositories**, **AI agent skills**, **video editing workflows**, **motion graphics templates**, **animation tools**, **documentation**, and **custom production instructions**.
  - Each skill lives in its own isolated directory (`storage/skills/<skill-slug>/`).
  - Persistent registry (`storage/.meta/skills-registry.json`) tracking skill name, category, description, original GitHub repository, source URL, installation date, licence, dependencies, and installation status.
  - **Safety by design:** Imported repositories and archives are **never executed automatically**. MotionFoundry passively inspects `package.json`, `requirements.txt`, `pyproject.toml`, `LICENSE`, `README.md`/`SKILL.md`, and script files, generating a `REQUIREMENTS_INSPECTION.md` report inside each skill folder.
- **Separated & Protected Storage**
  - Application source code (`src/`, `public/`, `scripts/`) is strictly separated from persistent media and runtime data (`storage/`).
  - Path normalization, symlink stripping, and `realpath` boundary checks protect against directory traversal and archive slip attacks.
  - Core workspace directories cannot be accidentally deleted or renamed.
  - **Accidental Deletion Protection:** Deleted files and folders move to an internal **Trash** (`storage/.trash/`) with one-click restoration.
  - **Snapshots & Recovery:** Built-in `.tar.gz` workspace backup creation, download, and restoration via both the web UI and CLI.

---

## Quick Start

### Prerequisites
- **Node.js 20+** (uses built-in Node standard library modules; no `npm install` packages required)
- Standard POSIX `tar` and `unzip` utilities (for `.tar.gz` / `.zip` skill imports and workspace backups)

### Start the Server

```bash
npm start
```

For development with automatic reload on source file changes:

```bash
npm run dev
```

### Stop and Restart the Server

- **Foreground terminal:** Press `Ctrl+C` (`SIGINT`) to trigger a clean shutdown, then run `npm start` again.
- **Background process:** Send `SIGTERM` (`kill <pid>`) and start again with `npm start`.

### Access the Dashboard

- **Local workstation:** Open `http://localhost:3000` (or the configured `PORT`).
- **Arena Live Preview:** Open the live preview panel bound to port `3000` (`https://3000-<sandboxId>.e2b.app`).

---

## Storage Organisation

By default, all runtime files are stored under `./storage` (configurable via `STORAGE_ROOT` in `.env` or `config.local.json`) and excluded from Git via `.gitignore`:

```text
MotionFoundry/
├── src/                        # Backend HTTP server, storage, multipart, skills & backup services
├── public/                     # Web dashboard frontend (HTML, CSS, JS)
├── scripts/                    # CLI backup & restore utility
├── tests/                      # Automated integration & security test suite
└── storage/                    # Persistent runtime storage (gitignored)
    ├── videos/
    │   ├── uploads/            # User-uploaded raw footage & clips
    │   └── generated/          # AI-generated video renders & passes
    ├── audio/                  # Voiceovers, dialogue, SFX & music
    ├── images/                 # Storyboards, style frames & stills
    ├── documents/              # Scripts, prompts & production docs
    ├── assets/
    │   ├── characters/         # Character sheets, rigs & consistency assets
    │   ├── templates/          # Motion graphics templates & LUTs
    │   └── uploads/            # General reusable creative assets
    ├── projects/               # Scene builds, timelines & experiments
    ├── skills/                 # Isolated folders per imported skill / repo
    ├── downloads/
    │   └── tools/              # External tools & downloaded packages
    ├── temp/                   # Staging area for in-flight multipart uploads
    ├── backups/                # Timestamped .tar.gz workspace snapshots
    ├── .trash/                 # Soft-deleted items awaiting recovery or purge
    └── .meta/                  # JSON registries (skills-registry.json, trash-registry.json)
```

### Configuration

Copy `.env.example` to `.env` to customise paths or limits:

```bash
cp .env.example .env
```

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | TCP port for the HTTP server |
| `HOST` | `0.0.0.0` | Bind address (`127.0.0.1` for localhost-only, `0.0.0.0` for container preview) |
| `STORAGE_ROOT` | `./storage` | Root directory for all media, skills, temp, trash, and backups |
| `MAX_UPLOAD_BYTES` | `524288000` | Max upload payload size in bytes (default `500 MB`; also adjustable live in UI) |
| `STORAGE_QUOTA_BYTES` | `10737418240` | Soft capacity reference (`10 GB`) for the sidebar storage indicator |

---

## Importing & Managing Skills

Open **Skills Library** in the left sidebar:

1. **Import GitHub Repo:** Click **Import GitHub Repo**, enter `https://github.com/owner/repo` (or `owner/repo`), and select a category. MotionFoundry downloads the repository tarball over HTTPS, validates all archive paths, strips symlinks, extracts it into `storage/skills/<repo>/`, writes `REQUIREMENTS_INSPECTION.md`, and (when checked) automatically unpacks every nested `SKILL.md` package into its own isolated skill folder (`storage/skills/<prefix>--<skill>/`).
2. **Import Archive:** Click **Import Archive** to upload a `.zip`, `.tar.gz`, or `.tgz` skill package from your machine.
3. **New Skill:** Click **New Skill** to author custom AI agent prompts, video workflows, or production instructions (`SKILL.md`) directly in a dedicated skill folder.
4. **Curated 21-Repo Ecosystem Installer (`953` Skills):** Run `npm run install-curated-skills` to automatically download, inspect, hydrate submodules, and unpack all **21 curated creative & AI agent repositories** — including `nateherkai/herk-edit-kit`, `Castlebin/awesome-opencode-skills`, `phuc-nt/my-translator`, `penpot/penpot`, `GraphiteEditor/Graphite`, `inkscape/inkscape`, `GNOME/gimp`, `blender/blender`, `heygen-com/hyperframes`, `remotion-dev/remotion`, `greensock/GSAP`, `FFmpeg/FFmpeg`, `lisn0/reverse-engineer-any-video`, `opencv/opencv`, `Breakthrough/PySceneDetect`, `openai/whisper`, `MediaArea/MediaInfo`, `AcademySoftwareFoundation/OpenTimelineIO`, `KDE/kdenlive`, `mltframework/shotcut`, and `flitzrrr/agent-skills`. See [`docs/RESEARCHED_SKILLS_CATALOG.md`](docs/RESEARCHED_SKILLS_CATALOG.md) for the complete research breakdown.
5. **Integrated Creative Media Toolchain (`MediaInfo` + `PySceneDetect` + `OpenTimelineIO`):** Select any video or media file in the Explorer to inspect full codec/track metadata via **MediaInfo** or detect shot cuts via **PySceneDetect + OpenCV** and export an `.otio` timeline directly into `storage/projects/otio-timelines/`. Click **Toolchain: Active** in the sub-toolbar to verify installed Python (`.venv`) and Node (`gsap`, `hyperframes`, `remotion`, `ffprobe`, `ffmpeg`) engine versions.

> **Security Policy:** MotionFoundry never runs `npm install`, `pip install`, `postinstall` hooks, or shell scripts from imported skills. Review `REQUIREMENTS_INSPECTION.md` inside the skill card before running external tools manually.

---

## Backup & Recovery

### 1. Recovering Accidentally Deleted Files (Trash)
Every delete action in the Explorer or Skills Library moves the item into `storage/.trash/`. Click **Trash** at the bottom of the sidebar to **Restore** items to their original path or permanently purge them.

### 2. Full Workspace Snapshots (Web UI)
Click **Backups** at the bottom of the sidebar (or the `Max upload` pill in the toolbar) and click **Create Backup Snapshot**. You can download any `.tar.gz` archive to external storage or click **Restore** to roll back the workspace.

### 3. Command-Line Backup & Restore

```bash
# Create a timestamped backup archive in storage/backups/
npm run backup

# List available backups
node scripts/backup.js list

# Restore the most recent backup (or pass a specific filename)
npm run restore
node scripts/backup.js restore motionfoundry-backup-<timestamp>.tar.gz
```

---

## Running Automated Tests

```bash
npm test
```
