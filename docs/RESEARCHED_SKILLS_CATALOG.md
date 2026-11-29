# Deep Research & Installed Creative Ecosystem Catalog (21 Repositories · 953 Registered Skills)

> Generated & verified for **MotionFoundry** on 2026-11-29.
> **Safety Policy:** All **21 repositories** (plus all 22 upstream Git submodules inside `flitzrrr/agent-skills`) and all **931 unpacked `SKILL.md` packages** (**953 total entries** in the MotionFoundry Skills Library including the 21 full repositories and the MotionFoundry starter workflow) were downloaded over HTTPS, passively inspected, and stored in isolated directories under `storage/skills/`. **Zero untrusted repository scripts were executed automatically.**

---

## Re-Installing the Complete Ecosystem on Any Fresh Checkout

Because `storage/`, `node_modules/`, and `.venv/` are excluded from Git, you can reproduce all 21 repository imports and unpack all 931 nested skills with:

```bash
npm run install-curated-skills
```

---

## Complete Repository & Toolchain Matrix (All 21 Repositories)

| # | Repository | Licence | Full Repo + Unpacked Skills | Active Local Runtime / Toolchain Integration | Core Creative Role |
| :---: | :--- | :--- | :---: | :--- | :--- |
| 1 | **[`nateherkai/herk-edit-kit`](https://github.com/nateherkai/herk-edit-kit)** | MIT *(+ Apache-2.0 HyperFrames)* | **16** (1 repo + 15 skills) | 406 motion cards in `Assets`, 4 showcase MP4s in `Videos` | Long-form & short-form AI video editing, beat-synced showreels, style cards |
| 2 | **[`Castlebin/awesome-opencode-skills`](https://github.com/Castlebin/awesome-opencode-skills)** | Apache-2.0 / MIT | **48** (1 repo + 47 skills) | Python & TS MCP servers staged in `Downloads/tools` | DOCX/PDF/PPTX/XLSX, Canvas Design, GIF creator, Video Downloader, YouTube Transcript |
| 3 | **[`phuc-nt/my-translator`](https://github.com/phuc-nt/my-translator)** | MIT | **77** (1 repo + 76 skills) | Source reference + 76 ClaudeKit/OpenCode skills | Tauri v2 speech translation, 6 TTS modules, plus Remotion/GLSL/Three.js/FFmpeg skills |
| 4 | **[`penpot/penpot`](https://github.com/penpot/penpot)** | MPL-2.0 | **28** (1 repo + 27 skills) | `.penpot` project file support + 27 design-system/Clojure/SCSS agent skills | Open-source web-based UI/UX design & prototyping platform (Clojure/ClojureScript + SVG/WASM) |
| 5 | **[`GraphiteEditor/Graphite`](https://github.com/GraphiteEditor/Graphite)** | Apache-2.0 | **1** (full repo) | `.graphite` node-graph JSON file support & inline preview | Procedural 2D vector & raster node-graph compositor built in Rust + WebGPU/WASM |
| 6 | **[`inkscape/inkscape`](https://github.com/inkscape/inkscape)** | GPL-2.0+ | **1** (GitHub mirror) | Native `.svg` inline preview & vector asset management *(upstream C++ code lives at `gitlab.com/inkscape/inkscape`)* | Open-source W3C SVG vector illustration suite |
| 7 | **[`GNOME/gimp`](https://github.com/GNOME/gimp)** | GPL-3.0+ | **1** (full repo) | `.xcf` project tracking + full C/GEGL/Script-Fu/Python plug-in source reference | GNU Image Manipulation Program (raster retouching, compositing & plug-in API) |
| 8 | **[`blender/blender`](https://github.com/blender/blender)** | GPL-3.0 | **1** (full repo) | `.blend`, `.fbx`, `.glb`, `.gltf`, `.obj` asset management + `bpy` Python API source | 3D modeling, rigging, animation, Geometry Nodes, Grease Pencil, VFX & Video Sequencer |
| 9 | **[`heygen-com/hyperframes`](https://github.com/heygen-com/hyperframes)** | Apache-2.0 | **23** (1 repo + 22 skills/blocks) | **`hyperframes@0.9.106` CLI installed locally** (`npx hyperframes`) + 7 registry blocks in `Assets` | Open-source HTML/CSS/GSAP deterministic AI video composition engine & studio |
| 10 | **[`remotion-dev/remotion`](https://github.com/remotion-dev/remotion)** | Remotion License / MIT | **84** (1 repo + 83 skills) | **`remotion@4.0.547` installed locally** + 14 official `packages/skills` (`remotion-create`, `remotion-render`, `remotion-captions`, etc.) + 69 internal studio/renderer skills | Programmatic video creation in React & WebCodecs |
| 11 | **[`greensock/GSAP`](https://github.com/greensock/GSAP)** | GSAP Standard | **1** (full repo) | **`gsap@3.15.1` installed locally** in Node workspace | Industry-standard JavaScript timeline, tweening, ScrollTrigger, MorphSVG & Flip animation engine |
| 12 | **[`FFmpeg/FFmpeg`](https://github.com/FFmpeg/FFmpeg)** | LGPL-2.1+ / GPL-2.0+ | **1** (full repo) | **FFmpeg `n9.0.2` static binary** (`imageio-ffmpeg`) + **`ffprobe` static binary** (`@ffprobe-installer/linux-x64`) installed & wired to `/api/toolchain` | Complete audio/video demuxing, decoding, filtering, transcoding & muxing engine |
| 13 | **[`lisn0/reverse-engineer-any-video`](https://github.com/lisn0/reverse-engineer-any-video)** | MIT | **2** (1 repo + 1 skill) | CLI & plugin staged in `Downloads/tools/reverse-engineer-any-video` + `revvideo--reverse-engineer-any-video` skill | Local video analysis CLI & agent skill to detect cuts, inspect camera/object motion, and extract pacing |
| 14 | **[`opencv/opencv`](https://github.com/opencv/opencv)** | Apache-2.0 | **1** (full repo) | **`opencv-python-headless@5.1.0.95` installed** in `.venv` | Real-time computer vision, frame decoding, optical flow & image analysis |
| 15 | **[`Breakthrough/PySceneDetect`](https://github.com/Breakthrough/PySceneDetect)** | BSD-3-Clause | **1** (full repo) | **`scenedetect@0.7.3` installed** in `.venv` & wired to **Inspector → "Detect Scenes + OTIO"** (`/api/tools/scenes`) | Automated content-aware & adaptive video shot/cut boundary detection |
| 16 | **[`openai/whisper`](https://github.com/openai/whisper)** | MIT | **1** (full repo) | Full Python `whisper` model architecture, tokenizer, & timestamped decoding source in `skills/` *(PyTorch weights omitted by default to save multi-GB disk; installable on demand)* | Multilingual speech recognition, translation & word-level timestamp transcription |
| 17 | **[`MediaArea/MediaInfo`](https://github.com/MediaArea/MediaInfo)** | BSD-2-Clause | **1** (full repo) | **`pymediainfo@7.0.1` (libmediainfo) installed** in `.venv` & wired to **Inspector → "MediaInfo"** (`/api/tools/mediainfo`) | Deep container, codec profile, color space, bit-depth, frame-rate & audio stream inspector |
| 18 | **[`AcademySoftwareFoundation/OpenTimelineIO`](https://github.com/AcademySoftwareFoundation/OpenTimelineIO)** | Apache-2.0 | **1** (full repo) | **`opentimelineio@0.18.1` installed** in `.venv` — auto-exports `.otio` edit timelines into `Projects/otio-timelines/` | Editorial timeline interchange format & API bridging NLEs (Premiere, Resolve, Kdenlive, Shotcut) |
| 19 | **[`KDE/kdenlive`](https://github.com/KDE/kdenlive)** | GPL-3.0 | **1** (full repo) | `.kdenlive` XML project preview support + full MLT/Qt6 NLE effects/transitions source | Open-source non-linear video editor built on MLT & KDE Frameworks |
| 20 | **[`mltframework/shotcut`](https://github.com/mltframework/shotcut)** | GPL-3.0 | **2** (1 repo + `new-filter-ui` skill) | `.mlt` XML project preview support + Qt/QML filter UI skill (`shotcut--new-filter-ui`) | Cross-platform open-source MLT video editor |
| 21 | **[`flitzrrr/agent-skills`](https://github.com/flitzrrr/agent-skills)** | MIT *(+ 22 vendor licenses)* | **660** (1 hub repo + **659 skills** hydrated across 22 upstream GitHub submodules) | Full 662-entry `docs/catalog.json` + unpacked skills from Anthropic, Vercel, Cloudflare, Stripe, Expo, Google Stitch, Supabase, Trail of Bits, Sentry, HashiCorp, Callstack, Corey Haines, Addy Osmani, VoltAgent & more | Universal multi-agent skills hub for Claude Code, Codex, OpenCode, VS Code & Cursor |

---

## Interactive Media Toolchain Integrated into MotionFoundry UI

Beyond storing and indexing all 21 repositories and 953 skills, MotionFoundry's backend (`src/media-tools.js` + `scripts/media_tools.py`) now exposes live creative analysis right inside the **Explorer Inspector Pane**:

1. **Click any Video, Audio, or Image file → `MediaInfo` button:**
   - Runs `pymediainfo` (`libmediainfo`) on the file and displays every track's codec profile, resolution, exact frame count, FPS, color space, bit depth, bitrate, and audio sampling rate.
2. **Click any Video file → `Detect Scenes + OTIO` button:**
   - Runs **PySceneDetect** (`ContentDetector`) + **OpenCV Headless** across every frame of the video to find exact cut boundaries (`start_timecode`, `end_timecode`, frame numbers, duration) and automatically writes a standards-compliant **OpenTimelineIO (`.otio`)** timeline file into **`Projects → otio-timelines/<video>-cuts.otio`** ready for Kdenlive, Shotcut, Blender VSE, Resolve, or HyperFrames/Remotion pipelines.
3. **Click `Toolchain: Active` pill in the top sub-toolbar:**
   - Displays live runtime versions for OpenCV (`5.1.0`), PySceneDetect (`0.7.3`), OpenTimelineIO (`0.18.1`), PyMediaInfo (`7.0.1`), FFmpeg (`n9.0.2`), `ffprobe`, GSAP (`3.15.1`), HyperFrames (`0.9.106`), and Remotion (`4.0.547`).

---

## Environment Notes for Desktop GUI Applications

- **Desktop GUI Editors (`Blender`, `GIMP`, `Inkscape`, `Kdenlive`, `Shotcut`, `Graphite`, `Penpot`):**
  - Because this Arena sandbox is a headless Linux container without an X11/Wayland GPU display server (and Penpot's full web stack requires multi-container PostgreSQL + Redis + Clojure/Elixir services), their complete source trees, plug-in APIs (`bpy`, Script-Fu/GEGL, MLT filters, WebGPU shaders), and embedded agent skills (27 in Penpot, 1 in Shotcut) are installed in `storage/skills/` for code reference, skill authoring, and timeline/project file interchange (`.blend`, `.xcf`, `.svg`, `.kdenlive`, `.mlt`, `.graphite`, `.penpot`, `.otio`).
  - Meanwhile, the **headless programmatic & analytical engines** (`FFmpeg`, `ffprobe`, `OpenCV`, `PySceneDetect`, `MediaInfo`, `OpenTimelineIO`, `GSAP`, `HyperFrames`, `Remotion`, `reverse-engineer-any-video`) are installed as **live executable packages** inside the workspace.
