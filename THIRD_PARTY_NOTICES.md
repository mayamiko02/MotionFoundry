# Third-Party Licences & Open-Source Attribution

MotionFoundry v2.1’s core platform, web studio, MCP server, CLI, Python creative worker, and **10 native executable skills** (`skills/native/mf-*`) are original works released under the **MIT License** (`LICENSE`).

In addition, `skills/library/` and `skills/registry/` incorporate the audited **952-entry Skills Library** with per-entry licence verification, author attribution, and strict source-redistribution boundaries:

- **856 entries (`skills/library/entries/<folderName>/`)**: Redistributed verbatim in isolated third-party skill directories under their verified upstream open licences (`MIT`, `Apache-2.0`, `CC-BY-SA-4.0`, `MPL-2.0`, `CC0-1.0`, `BSD-2-Clause`, `BSD-3-Clause`, `Unlicense`), with original `LICENSE`/`CREDITS.md` files preserved intact and executable bits stripped (`0644`) on helper scripts.
- **96 entries (`skills/library/external/<folderName>/`)**: Governed by proprietary, commercial/source-available, or strong-copyleft terms (`Anthropic-Proprietary-2025`, `Remotion-License`, `GSAP-Standard-No-Charge`, `GPL-3.0`, `GPL-2.0+`, `LGPL-2.1+`). **Zero restricted or strong-copyleft source files are redistributed**; only factual metadata, upstream URLs, and independent reverse-engineering analysis stubs (`REFERENCE_STUB.md` + `MIGRATION_ANALYSIS.json`) are included so MotionFoundry’s repository remains free of unauthorized redistribution or GPL copyleft obligations.

---

## 1. Runtime Dependencies (`package.json` & `requirements.txt`)

| Component | Licence | Usage in MotionFoundry |
| :--- | :--- | :--- |
| **Node.js Standard Library (`http`, `node:sqlite`, `crypto`)** | MIT | Core HTTP/SSE server, WAL database, SHA-256 token auth |
| **`@ffprobe-installer/linux-x64`** | MIT | Stream metadata & container probing |
| **`gsap`** | GSAP Standard "No Charge" License | Client/engine easing & timeline utilities |
| **`hyperframes`** | Apache-2.0 (`heygen-com/hyperframes`) | Optional HTML-to-video CLI integration (requires local Chromium) |
| **`remotion`** | Remotion License (Free for individuals & qualifying small teams; commercial licence otherwise) | Optional React video composition package (requires local Chromium) |
| **`imageio-ffmpeg` / FFmpeg** | BSD-2-Clause (wrapper) / LGPLv2.1+ or GPLv2+ (FFmpeg binary) | Subprocess video/audio encoding, `silencedetect`, `afftdn` denoise & EBU R128 loudness mastering |
| **`opencv-python-headless` (OpenCV)** | Apache-2.0 | Frame transformations, optical-flow motion estimation, k-means palette clustering & Canny edge layout analysis |
| **`PySceneDetect` (`scenedetect`)** | BSD-3-Clause | Content-aware shot boundary detection |
| **`OpenTimelineIO`** | Apache-2.0 | `.otio` NLE timeline interchange generation (Academy Software Foundation) |
| **`Pillow` (PIL Fork)** | MIT-CMU | Typography rendering, PNG/JPEG/PDF/GIF89a rasterization |
| **`NumPy`** | BSD-3-Clause | Audio synthesis, RMS/Peak dBFS telemetry, LUT color grading |
| **`pymediainfo` / MediaInfo** | MIT (wrapper) / BSD-2-Clause (`libmediainfo`) | Container & track technical inspection |
| **`srt`** | MIT | Subtitle timecode formatting |

---

## 2. Migrated Skills Library Attribution (`skills/library/` & `skills/registry/skills-catalog.json`)

| Upstream Source Repository | Verified Licence | Disposition in `skills/library/` | Entries |
| :--- | :--- | :--- | ---: |
| `flitzrrr/agent-skills` *(root + MIT submodules: `K-Dense-AI/claude-scientific-skills`, `SnailSploit/Claude-Red`, `coreyhaines31/marketingskills`, `addyosmani/agent-skills`, `expo/skills`, `MoizIbnYousaf/Ai-Agent-Skills`, `itsmostafa/aws-agent-skills`, `DasDigitaleMomentum/opencode-processing-skills`, `stripe/ai`, `callstackincubator/agent-skills`, `vercel-labs/agent-skills`, `supabase/agent-skills`, `Bhanunamikaze/Agentic-SEO-Skill`)* | `MIT` / `Unlicense` | `included_in_github` (`skills/library/entries/`) | 451 |
| `trailofbits/skills` *(via `flitzrrr/agent-skills`)* | `CC-BY-SA-4.0` | `included_in_github` (unmodified isolated skill docs with attribution) | 98 |
| `getsentry/skills`, `cloudflare/skills`, `anthropics/skills`, `google-labs-code/stitch-skills` *(via `flitzrrr/agent-skills`)* | `Apache-2.0` | `included_in_github` (`skills/library/entries/`) | 88 |
| `hashicorp/agent-skills` *(via `flitzrrr/agent-skills`)* | `MPL-2.0` | `included_in_github` (unmodified file-level MPL-2.0 notices preserved) | 20 |
| `JackyST0/awesome-agent-skills` *(via `flitzrrr/agent-skills`)* | `CC0-1.0` | `included_in_github` (`skills/library/entries/`) | 5 |
| `phuc-nt/my-translator` | `MIT` | `included_in_github` (`skills/library/entries/`) | 76 |
| `Castlebin/awesome-opencode-skills` *(44 Apache-2.0 entries)* | `Apache-2.0` | `included_in_github` (`skills/library/entries/`) | 44 |
| `Castlebin/awesome-opencode-skills` *(`opencode--docx`, `pdf`, `pptx`, `xlsx`)* | `Anthropic-Proprietary-2025` | `external_reference_restricted` (`skills/library/external/` — no source copied) | 4 |
| `penpot/penpot` | `MPL-2.0` | `included_in_github` (unmodified file-level MPL-2.0 notices preserved) | 28 |
| `heygen-com/hyperframes` *(including Pixabay Content License SFX per `CREDITS.md`)* | `Apache-2.0` | `included_in_github` (`skills/library/entries/`) | 23 |
| `nateherkai/herk-edit-kit` | `MIT` | `included_in_github` (`skills/library/entries/`) | 16 |
| `lisn0/reverse-engineer-any-video`, `openai/whisper`, Local Seed | `MIT` | `included_in_github` (`skills/library/entries/`) | 4 |
| `AcademySoftwareFoundation/OpenTimelineIO`, `opencv/opencv`, `GraphiteEditor/Graphite` | `Apache-2.0` / `MIT OR Apache-2.0` | `included_in_github` (`skills/library/entries/`) | 3 |
| `Breakthrough/PySceneDetect`, `MediaArea/MediaInfo` | `BSD-3-Clause` / `BSD-2-Clause` | `included_in_github` (`skills/library/entries/`) | 2 |
| `remotion-dev/remotion` *(parent repo + 83 skills)* | `Remotion-License` | `external_reference_restricted` (`skills/library/external/` — no source copied) | 84 |
| `greensock/GSAP` | `GSAP-Standard-No-Charge` | `external_reference_restricted` (`skills/library/external/` — no source copied) | 1 |
| `mltframework/shotcut`, `KDE/kdenlive`, `blender/blender`, `GNOME/gimp`, `inkscape/inkscape`, `FFmpeg/FFmpeg` | `GPL-3.0` / `GPL-2.0+` / `LGPL-2.1+` | `external_reference_copyleft` (`skills/library/external/` — no source copied) | 7 |
