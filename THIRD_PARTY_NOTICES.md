# Third-Party Licences & Open-Source Attribution

MotionFoundry v2.0’s core platform, web studio, MCP server, CLI, Python creative worker, and 8 native executable skills (`skills/native/mf-*`) are original works released under the **MIT License** (`LICENSE`).

MotionFoundry integrates with open-source runtime libraries (installed via `package.json` and `requirements.txt`, not vendored into Git) and optionally inspects external GitHub skill/tool repositories inside gitignored runtime storage (`storage/skills/` and `storage/downloads/vendor-repos/`).

---

## 1. Runtime Dependencies (`package.json` & `requirements.txt`)

| Component | Licence | Usage in MotionFoundry |
| :--- | :--- | :--- |
| **Node.js Standard Library (`http`, `node:sqlite`, `crypto`)** | MIT | Core HTTP/SSE server, WAL database, SHA-256 token auth |
| **`@ffprobe-installer/linux-x64`** | MIT | Stream metadata & container probing |
| **`gsap`** | GSAP Standard "No Charge" License | Client/engine easing & timeline utilities |
| **`hyperframes`** | Fair-code / Source-available (HeyGen) | Optional HTML-to-video CLI integration (requires local Chromium) |
| **`remotion`** | Remotion License (Free for individuals & qualifying small teams; commercial licence otherwise) | Optional React video composition package (requires local Chromium) |
| **`imageio-ffmpeg` / FFmpeg** | BSD-2-Clause (wrapper) / LGPLv2.1+ or GPLv2+ (FFmpeg binary) | Subprocess video/audio encoding, `afftdn` denoise & EBU R128 loudness mastering |
| **`opencv-python-headless` (OpenCV)** | Apache-2.0 | Frame transformations, optical-flow motion estimation, k-means palette clustering & Canny edge layout analysis |
| **`PySceneDetect` (`scenedetect`)** | BSD-3-Clause | Content-aware shot boundary detection |
| **`OpenTimelineIO`** | Apache-2.0 | `.otio` NLE timeline interchange generation (Academy Software Foundation) |
| **`Pillow` (PIL Fork)** | MIT-CMU | Typography rendering, PNG/JPEG/PDF rasterization |
| **`NumPy`** | BSD-3-Clause | Audio synthesis, RMS/Peak dBFS telemetry, LUT color grading |
| **`pymediainfo` / MediaInfo** | MIT (wrapper) / BSD-2-Clause (`libmediainfo`) | Container & track technical inspection |
| **`srt`** | MIT | Subtitle timecode formatting |

---

## 2. Optional Curated Reference Repositories (`scripts/install-curated-skills.js`)

None of the third-party repositories listed in `scripts/install-curated-skills.js` are copied into MotionFoundry’s Git repository. When a user explicitly runs `npm run install-curated-skills` or approves a repository via the Repository Manager (`/api/repos`), archives are downloaded into gitignored local storage (`storage/skills/` or `storage/downloads/vendor-repos/`), stripped of symlinks, passively scanned without script auto-execution, and tagged with their SPDX licence (`MIT`, `Apache-2.0`, `MPL-2.0`, `GPL-3.0`, or `Remotion License`) in `PROVENANCE.mf.json` and `REQUIREMENTS_INSPECTION.md`.
