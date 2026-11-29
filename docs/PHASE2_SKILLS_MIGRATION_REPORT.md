# Phase 2 Complete Skills Library Migration & Reverse-Engineering Report

- **Repository:** `https://github.com/mayamiko02/MotionFoundry`
- **Migration Date:** `2026-11-29`
- **Generator & Verifier:** `scripts/migrate_skills_library.py` & `tests/skills-migration.test.js`

---

## 1. Executive Summary & Reconciled Counts

Every single one of the **952** previously audited skill registry entries in `storage/.meta/skills-registry.json` (`storage/skills/`) was individually recovered, licence-verified against both local `LICENSE*` files and upstream GitHub submodule origins, statically scanned for security risks without executing a single script, documented with a structured `MIGRATION_ANALYSIS.json` reverse-engineering record, and integrated into `skills/library/` and `skills/registry/skills-catalog.json`.

| Metric | Exact Count | Notes |
| :--- | ---: | :--- |
| **Total Recovered Registry Entries** | **952** | `0` missing folders on disk (`storage/skills/`) |
| — Parent GitHub Repository Records (`category: github-repo`) | **21** | Indexed in `skills/registry/parent-repositories.json` |
| — Non-Repo Pure `SKILL.md` / Asset Entries | **711** | All `711` carry `SKILL.md` (`skill.md`) |
| — Non-Repo Helper-Script Skill Folders | **220** | All `220` carry `SKILL.md` + helper scripts |
| **Included with Full Source in GitHub (`skills/library/entries/`)** | **856** | `MIT`, `Apache-2.0`, `CC-BY-SA-4.0`, `MPL-2.0`, `CC0-1.0`, `BSD-2/3-Clause`, `Unlicense` |
| **Linked Externally (`skills/library/external/`)** | **96** | Metadata + `REFERENCE_STUB.md` + `MIGRATION_ANALYSIS.json` (zero restricted/GPL source copied) |
| — Restricted / Requiring Permission for Source Redistribution | **89** | `4` Anthropic Proprietary (`opencode--docx/pdf/pptx/xlsx`), `84` Remotion License, `1` GSAP Standard License |
| — Strong Copyleft Isolated Externally (`GPL-2.0+` / `GPL-3.0` / `LGPL-2.1+`) | **7** | `shotcut` (`2`), `kdenlive` (`1`), `blender` (`1`), `gimp` (`1`), `inkscape` (`1`), `FFmpeg` (`1`) |
| **Duplicate Base Slugs Reconciled** | **30 slugs (62 entries)** | `28` two-way + `2` three-way (`mcp-builder`, `skill-creator`) in `skills/registry/duplicates-reconciliation.json` |
| **Helper Scripts Passively Scanned** | **914** | `0` scripts executed during migration |
| **Helper Scripts Preserved in GitHub (`0644` non-executable)** | **770** | Across `216` included folders (`144` scripts in `9` Remotion skill folders + `5` restricted/GPL parent repos excluded) |
| **Skills Indexed in Central Registry (`skills-catalog.json`)** | **952 + 10 native** | Stable IDs `mf-ref-0001`..`mf-ref-0952` + `10` `mf-*` native skills |
| **Skills Reverse-Engineered & Documented (`MIGRATION_ANALYSIS.json`)** | **952** | Purpose, inputs, outputs, dependencies, capabilities, limitations & native candidacy |
| **Original Native MotionFoundry Skills (`skills/native/mf-*`)** | **10** | Original `8` preserved + `2` new Phase 2 clean-room reimplementations (`mf-silence-jumpcut-trimmer`, `mf-animated-gif-badge`), mapping `18` imported entries |

---

## 2. Verified Licence Distribution Across All 952 Entries

During Phase 2, we audited not only root repository licences (`flitzrrr/agent-skills`, `Castlebin/awesome-opencode-skills`) but also all **22 upstream submodules** inside `flitzrrr/agent-skills/vendor/*` and individual per-skill `LICENSE.txt` files:

| Verified SPDX / Licence Identifier | Entry Count | Disposition |
| :--- | ---: | :--- |
| `MIT` | 552 | `included_in_github` (`skills/library/entries/`) |
| `Apache-2.0` | 150 | `included_in_github` (`skills/library/entries/`) |
| `CC-BY-SA-4.0` (`trailofbits/skills`) | 98 | `included_in_github` (isolated unmodified skill docs with attribution) |
| `Remotion-License` (`83` + `1` referencing CC0 SFX) | 84 | `external_reference_restricted` (`skills/library/external/`) |
| `MPL-2.0` (`penpot/penpot` `28` + `hashicorp/agent-skills` `20`) | 48 | `included_in_github` (unmodified file-level MPL-2.0 notices preserved) |
| `CC0-1.0` (`JackyST0/awesome-agent-skills`) | 5 | `included_in_github` (`skills/library/entries/`) |
| `Anthropic-Proprietary-2025` (`opencode--docx`, `pdf`, `pptx`, `xlsx`) | 4 | `external_reference_restricted` (note: Apache-2.0 `flitzrrr--docx/pdf/pptx/xlsx` ARE included) |
| `GPL-3.0` (`shotcut` `2`, `kdenlive` `1`, `gimp` `1`) | 4 | `external_reference_copyleft` (`skills/library/external/`) |
| `GPL-3.0+` (`blender/blender`) | 1 | `external_reference_copyleft` (`skills/library/external/`) |
| `GPL-2.0+` (`inkscape/inkscape`) | 1 | `external_reference_copyleft` (`skills/library/external/`) |
| `LGPL-2.1+ / GPL-2.0+` (`FFmpeg/FFmpeg`) | 1 | `external_reference_copyleft` (`skills/library/external/`) |
| `GSAP-Standard-No-Charge` (`greensock/GSAP`) | 1 | `external_reference_restricted` (`skills/library/external/`) |
| `BSD-3-Clause` (`Breakthrough/PySceneDetect`) | 1 | `included_in_github` (`skills/library/entries/`) |
| `BSD-2-Clause` (`MediaArea/MediaInfo`) | 1 | `included_in_github` (`skills/library/entries/`) |
| `Unlicense` (`flitzrrr--offensive-lorawan-sub-ghz`) | 1 | `included_in_github` (`skills/library/entries/`) |
| **Total** | **952** | **856 Included + 96 External Reference** |

---

## 3. Passive Static Security Audit Summary (`skills/registry/security-audit-report.json`)

All **914** script files (`.py`, `.sh`, `.js`, `.ts`, `.mjs`, `.cjs`, `.ps1`, `.rb`, `.bat`) across all `952` entries were passively scanned without execution:

- **Malicious payloads (`curl|sh`, `Invoke-Expression`, `base64` exec, reverse shells, credential stealers):** **`0` detected**.
- **Executable file modes stripped:** Every helper script copied into `skills/library/entries/` had its POSIX mode normalized to `0644` (`rw-r--r--`) and remains blocked from automatic execution by MotionFoundry’s security policy.
- **Documented Static Advisories (`31` rule matches across `914` scripts):**
  - `destructive_home_rm` (`1` advisory): `flitzrrr--devcontainer-setup/resources/install.sh` contains `rm -rf ~/.devcontainer` inside an interactive uninstaller function (`uninstall_devc`) — stored passively at `0644`, never executed.
  - `subprocess_shell_true` (`2` advisories): `opencode--webapp-testing/scripts/with_server.py` and `flitzrrr--webapp-testing/scripts/with_server.py` pass user-supplied CLI server strings to `subprocess.Popen(..., shell=True)` — documented in security report, never auto-executed.
  - `outbound_http_client` (`28` informational matches): Legitimate API client helpers (`urllib.request`, `requests.get/post`, `fetch`) for NCBI/PubMed, BioRxiv, ChEMBL, UniProt, Kie.ai, MiniMax, and Stitch APIs.
  - **Dual-use cybersecurity documentation (`79` `flitzrrr--offensive-*` entries from `SnailSploit/Claude-Red`, MIT):** Pure Markdown penetration-testing/red-team reference guides with zero auto-executing payloads; tagged in `MIGRATION_ANALYSIS.json` as authorized defensive security reference material only.

---

## 4. Clean-Room Native MotionFoundry Reimplementations

Alongside the original **8** native skills (`mf-video-reel-composer`, `mf-reverse-video-recipe`, `mf-reverse-design-spec`, `mf-vector-poster-designer`, `mf-kinetic-typography-animator`, `mf-voiceover-mastering-chain`, `mf-scene-otio-extractor`, `mf-project-packager`), Phase 2 added **2 new MIT-licensed clean-room native skills** directly inspired by reverse-engineering high-value skills in the catalogue:

1. **`mf-silence-jumpcut-trimmer` (`video:trim_silences`)** — Informed by reverse-engineering `herk--cut-silences`: uses FFmpeg `silencedetect` to locate dead-air intervals below configurable dBFS thresholds, trims pauses while preserving natural speech breath padding, renders a seamless H.264/AAC `.mp4`, and writes an editable OpenTimelineIO (`.otio`) timeline.
2. **`mf-animated-gif-badge` (`animation:render_gif_badge`)** — Informed by reverse-engineering `flitzrrr--slack-gif-creator` & `opencode--slack-gif-creator`: renders 2x Lanczos-supersampled, 128-colour quantized looping `GIF89a` micro-animations and status badges (`< 2 MB`) plus an editable `.gif-spec.json` design manifest.
