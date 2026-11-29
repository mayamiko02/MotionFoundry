const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { StorageError } = require('../storage');

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeSlug(input, fallback = 'artifact') {
  return (
    String(input || fallback)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || fallback
  );
}

/**
 * Generates a genuinely editable W3C SVG 1.1 vector document compatible with
 * Inkscape, Penpot, Graphite, Adobe Illustrator, Figma, and web browsers.
 */
function generateEditableSvgDocument(spec) {
  const W = Number(spec.width) || 1080;
  const H = Number(spec.height) || 1350;
  const bg = spec.backgroundColor || '#0A0A0C';
  const fg = spec.foregroundColor || '#FFFFFF';
  const acc = spec.accentColor || '#EC268A';
  const headline = String(spec.headline || 'MOTIONFOUNDRY STUDIO').toUpperCase();
  const subheadline = String(spec.subheadline || 'Precision Creative Production System');
  const brandName = String(spec.brandName || 'MOTIONFOUNDRY').toUpperCase();
  const badgeText = String(spec.badgeText || 'EDITION 01').toUpperCase();
  const template = String(spec.template || 'social_poster');

  const pad = Math.max(40, Math.round(Math.min(W, H) * 0.065));
  const words = headline.split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= 16 || !cur) {
      cur = (cur + ' ' + w).trim();
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);

  const fontSize = Math.round(W * 0.088);
  const lineStep = Math.round(W * 0.098);
  const startY = Math.round(H * (template === 'logo_mark' ? 0.66 : 0.48));

  const gridLines = [];
  const stepX = Math.max(80, Math.floor((W - 2 * pad) / 6));
  for (let gx = pad; gx <= W - pad; gx += stepX) {
    gridLines.push(
      `    <line x1="${gx}" y1="${pad}" x2="${gx}" y2="${H - pad}" stroke="${fg}" stroke-opacity="0.08" stroke-width="1"/>`
    );
  }

  const headlineTspans = lines
    .slice(0, 4)
    .map(
      (ln, idx) =>
        `    <text id="headline-line-${idx + 1}" x="${pad + 56}" y="${startY + idx * lineStep}" fill="${fg}" font-family="'Big Shoulders Display', 'DejaVu Sans', sans-serif" font-size="${fontSize}" font-weight="800" letter-spacing="1.5">${xmlEscape(ln)}</text>`
    )
    .join('\n');

  const afterTextY = startY + Math.min(lines.length, 4) * lineStep - Math.round(lineStep * 0.45);

  const markSvg =
    template === 'logo_mark'
      ? `  <g id="layer-brand-mark">
    <circle cx="${Math.round(W / 2)}" cy="${Math.round(H * 0.38)}" r="${Math.round(Math.min(W, H) * 0.17)}" fill="none" stroke="${fg}" stroke-width="6"/>
    <polygon points="${Math.round(W / 2 - Math.min(W, H) * 0.09)},${Math.round(H * 0.38 + Math.min(W, H) * 0.08)} ${Math.round(W / 2)},${Math.round(H * 0.38 - Math.min(W, H) * 0.09)} ${Math.round(W / 2 + Math.min(W, H) * 0.09)},${Math.round(H * 0.38 + Math.min(W, H) * 0.08)}" fill="none" stroke="${acc}" stroke-width="6"/>
  </g>`
      : `  <g id="layer-accents">
    <rect x="${pad + 36}" y="${pad + 36}" width="16" height="96" fill="${acc}"/>
    <circle cx="${W - pad - 82}" cy="${pad + 82}" r="46" fill="none" stroke="${acc}" stroke-width="4"/>
  </g>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-generator="MotionFoundry Graphic Design Engine" data-editable="true">
  <title>${xmlEscape(headline)}</title>
  <desc>${xmlEscape(subheadline)} — Editable layered vector graphic compatible with Inkscape, Penpot &amp; Graphite.</desc>
  <g id="layer-background">
    <rect x="0" y="0" width="${W}" height="${H}" fill="${bg}"/>
${gridLines.join('\n')}
    <rect x="${pad}" y="${pad}" width="${W - 2 * pad}" height="${H - 2 * pad}" fill="none" stroke="${fg}" stroke-opacity="0.22" stroke-width="2"/>
  </g>
${markSvg}
  <g id="layer-header">
    <text id="badge-label" x="${pad + 72}" y="${pad + 66}" fill="${acc}" font-family="'DejaVu Sans Mono', monospace" font-size="${Math.round(W * 0.022)}" font-weight="700" letter-spacing="2">${xmlEscape(badgeText)}</text>
    <text id="brand-name" x="${pad + 72}" y="${pad + 108}" fill="${fg}" font-family="'Bricolage Grotesque', 'DejaVu Sans', sans-serif" font-size="${Math.round(W * 0.026)}" font-weight="700" letter-spacing="1">${xmlEscape(brandName)}</text>
  </g>
  <g id="layer-typography">
${headlineTspans}
    <line x1="${pad + 56}" y1="${afterTextY}" x2="${pad + 220}" y2="${afterTextY}" stroke="${acc}" stroke-width="5"/>
    <text id="subheadline" x="${pad + 56}" y="${afterTextY + 48}" fill="${fg}" fill-opacity="0.82" font-family="'Bricolage Grotesque', 'DejaVu Sans', sans-serif" font-size="${Math.round(W * 0.031)}" font-weight="400">${xmlEscape(subheadline)}</text>
  </g>
</svg>
`;
}

/**
 * Generates an executable Blender Python (`bpy`) scene builder script so users with local Blender 3.6+/4.x
 * can generate native `.blend` 3D motion scenes (`blender -b -P scene.bpy.py`), clearly documented as a
 * generator script when the `blender` binary is not installed on the current host.
 */
function generateBlenderBpyScript({ headline = 'MOTIONFOUNDRY', accentColor = '#EC268A', fps = 30, durationSec = 4 }) {
  return `# MotionFoundry — Blender 3D Kinetic Scene Generator (bpy)
# Usage on a workstation with Blender 3.6+ / 4.x installed:
#   blender --background --python this_script.py -- --save-blend scene.blend
import bpy
import math

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = ${Number(fps) || 30}
scene.frame_start = 1
scene.frame_end = ${Math.max(24, Math.round((Number(durationSec) || 4) * (Number(fps) || 30)))}
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080

# Create 3D extruded headline text
bpy.ops.object.text_add(location=(0, 0, 0))
txt = bpy.context.active_object
txt.data.body = ${JSON.stringify(String(headline))}
txt.data.align_x = 'CENTER'
txt.data.align_y = 'CENTER'
txt.data.extrude = 0.12
txt.data.bevel_depth = 0.02

# Keyframe subtle 3D rotation
txt.rotation_euler = (math.radians(78), 0, math.radians(-12))
txt.keyframe_insert(data_path="rotation_euler", frame=1)
txt.rotation_euler = (math.radians(90), 0, math.radians(12))
txt.keyframe_insert(data_path="rotation_euler", frame=scene.frame_end)

# Camera & Studio Area Light
bpy.ops.object.camera_add(location=(0, -6.5, 0.4), rotation=(math.radians(88), 0, 0))
scene.camera = bpy.context.active_object
bpy.ops.object.light_add(type='AREA', location=(2.5, -3.5, 3.0))
bpy.context.active_object.data.energy = 650

print("MotionFoundry Blender 3D scene constructed (${accentColor}).")
`;
}

class CreativeEngineRegistry {
  constructor(config, storage, projectService, jobQueue, mediaToolsService) {
    this.config = config;
    this.storage = storage;
    this.projects = projectService;
    this.jobs = jobQueue;
    this.mediaTools = mediaToolsService;
    this.venvPython = path.join(config.repoRoot, '.venv', 'bin', 'python');
    this.workerScript = path.join(config.repoRoot, 'scripts', 'py_creative_worker.py');
    this._cachedStatus = null;

    this.registerAllJobHandlers();
  }

  getPythonExe() {
    return fs.existsSync(this.venvPython) ? this.venvPython : 'python3';
  }

  runPythonWorker(command, specObj, reportProgress = null) {
    return new Promise((resolve, reject) => {
      const tmpSpec = path.join(
        os.tmpdir(),
        `mf-worker-${Date.now()}-${Math.random().toString(36).slice(2)}.json`
      );
      fs.writeFileSync(tmpSpec, JSON.stringify(specObj), 'utf8');

      const child = spawn(this.getPythonExe(), [this.workerScript, command, tmpSpec], {
        cwd: this.config.repoRoot
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (chunk) => {
        stdout += chunk.toString('utf8');
      });

      child.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        stderr += text;
        for (const line of text.split(/\r?\n/)) {
          const m = line.match(/^PROGRESS:(\d+):(.*)$/);
          if (m && reportProgress) {
            reportProgress(Number(m[1]), m[2].trim());
          }
        }
      });

      child.on('error', (err) => {
        fs.rmSync(tmpSpec, { force: true });
        reject(err);
      });

      child.on('close', (code) => {
        fs.rmSync(tmpSpec, { force: true });
        if (code !== 0) {
          return reject(new StorageError(`Engine worker (${command}) failed: ${stderr.slice(-800)}`, 500, 'ENGINE_ERROR'));
        }
        try {
          const lastLine = stdout.trim().split(/\r?\n/).pop();
          resolve(JSON.parse(lastLine));
        } catch (err) {
          reject(new StorageError(`Malformed JSON output from engine worker (${command}): ${err.message}`, 500, 'ENGINE_PARSE_ERROR'));
        }
      });
    });
  }

  async inspectCapabilities({ forceRefresh = false } = {}) {
    if (this._cachedStatus && !forceRefresh) return this._cachedStatus;

    const tc = await this.mediaTools.getStatus();
    const checkBin = (bin) => {
      try {
        const out = execFileSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' }).trim();
        return out || null;
      } catch {
        return null;
      }
    };

    const chromiumBin = checkBin('chromium') || checkBin('google-chrome');
    const blenderBin = checkBin('blender');
    const inkscapeBin = checkBin('inkscape');
    const gimpBin = checkBin('gimp');

    const engines = [
      {
        id: 'video',
        domain: 'VIDEO',
        name: 'MotionFoundry Video & Editorial Engine',
        status: tc.pythonTools?.ffmpeg?.installed && tc.pythonTools?.opencv?.installed ? 'operational' : 'degraded',
        offlineReady: true,
        components: {
          ffmpeg: { status: tc.pythonTools?.ffmpeg?.installed ? 'operational' : 'missing', version: tc.pythonTools?.ffmpeg?.version || null },
          ffprobe: { status: tc.nodePackages?.ffprobe?.installed ? 'operational' : 'missing' },
          opencv: { status: tc.pythonTools?.opencv?.installed ? 'operational' : 'missing', version: tc.pythonTools?.opencv?.version || null },
          pyscenedetect: { status: tc.pythonTools?.scenedetect?.installed ? 'operational' : 'missing', version: tc.pythonTools?.scenedetect?.version || null },
          mediainfo: { status: tc.pythonTools?.pymediainfo?.installed ? 'operational' : 'missing', version: tc.pythonTools?.pymediainfo?.version || null },
          opentimelineio: { status: tc.pythonTools?.opentimelineio?.installed ? 'operational' : 'missing', version: tc.pythonTools?.opentimelineio?.version || null, note: 'Editorial interchange (.otio)' },
          shotcut_kdenlive: { status: 'interchange_only', note: 'Exports compatible .otio and .mlt XML timelines; native GUI binaries not installed on headless host.' },
          hyperframes: {
            status: tc.nodePackages?.hyperframes?.installed ? (chromiumBin ? 'operational' : 'package_installed_needs_browser') : 'missing',
            version: tc.nodePackages?.hyperframes?.version || null,
            note: chromiumBin ? 'Ready' : 'CLI v0.9.106 installed; headless Chromium required for browser-DOM video capture.'
          },
          remotion: {
            status: tc.nodePackages?.remotion?.installed ? (chromiumBin ? 'operational' : 'package_installed_needs_browser') : 'missing',
            version: tc.nodePackages?.remotion?.version || null,
            note: chromiumBin ? 'Ready' : 'Package v4.0.547 installed; headless Chromium required for React DOM capture.'
          },
          motion_canvas: { status: 'not_installed', note: 'Procedural 2D animations are executed natively by MotionFoundry Animation Engine.' },
          whisper: { status: 'source_reference_only', note: 'Source & tokenizers present; PyTorch model weights omitted in CPU-only container.' }
        },
        operations: [
          { op: 'compose_reel', description: 'Compose multi-clip 9:16 / 16:9 / 1:1 edited video with zoom, typography, denoised voiceover, beat bed, -14 LUFS audio, plus .otio & .mlt timelines.' },
          { op: 'trim_silences', description: 'Detect dead-air silence intervals via FFmpeg silencedetect, trim with breath padding, render jump-cut MP4, and export OpenTimelineIO (.otio).' },
          { op: 'inspect_media', description: 'Inspect container, video, and audio stream metadata via MediaInfo.' },
          { op: 'detect_scenes', description: 'Detect shot cuts via PySceneDetect + OpenCV and export an OpenTimelineIO (.otio) timeline.' },
          { op: 'transcode', description: 'Transcode media between MP4, MOV, WAV, and MP3.' }
        ]
      },
      {
        id: 'design',
        domain: 'GRAPHIC_DESIGN',
        name: 'MotionFoundry Vector (SVG) & Raster Graphic Studio',
        status: 'operational',
        offlineReady: true,
        components: {
          svg_engine: { status: 'operational', note: 'Generates layered, editable W3C SVG 1.1 source files compatible with Inkscape, Penpot & Graphite.' },
          pillow_raster_pdf: { status: 'operational', note: 'Renders high-DPI PNG, JPEG, and print-ready PDF.' },
          inkscape: { status: inkscapeBin ? 'operational' : 'interchange_only', note: inkscapeBin ? inkscapeBin : 'Editable .svg interchange supported natively.' },
          penpot: { status: 'interchange_only', note: 'Editable .svg interchange + 27 design-system skills.' },
          graphite: { status: 'interchange_only', note: 'Editable .svg & .graphite JSON preview.' },
          gimp: { status: gimpBin ? 'operational' : 'interchange_only', note: gimpBin ? gimpBin : 'PNG/JPEG raster export; .xcf binary requires GIMP desktop.' }
        },
        operations: [
          { op: 'create_graphic', description: 'Create an original graphic design (social poster, brand logo mark, editorial cover, packaging label, slide) and export editable SVG + JSON spec + PNG/JPEG/PDF.' }
        ]
      },
      {
        id: 'animation',
        domain: 'ANIMATION_AND_MOTION',
        name: 'MotionFoundry Procedural 2D Motion & Blender 3D Script Engine',
        status: 'operational',
        offlineReady: true,
        components: {
          procedural_2d_kinetic: { status: 'operational', note: 'Renders 2D kinetic typography & procedural motion graphics to H.264 MP4 + editable JSON motion spec.' },
          gsap: { status: tc.nodePackages?.gsap?.installed ? 'operational' : 'missing', version: tc.nodePackages?.gsap?.version || null },
          blender: {
            status: blenderBin ? 'operational' : 'script_generator_only',
            note: blenderBin ? blenderBin : 'Generates executable Blender Python (`bpy`) 3D scene builder scripts; native `blender` binary not installed in container.'
          }
        },
        operations: [
          { op: 'render_kinetic_typography', description: 'Render a procedural 2D kinetic typography & orbital motion animation (MP4) + synchronized audio + editable motion JSON + optional Blender bpy 3D script.' },
          { op: 'render_gif_badge', description: 'Render a 2x supersampled, 128-colour quantized looping GIF89a micro-animation badge + editable .gif-spec.json.' }
        ]
      },
      {
        id: 'audio',
        domain: 'AUDIO',
        name: 'MotionFoundry Voiceover, Denoise & Mastering Engine',
        status: 'operational',
        offlineReady: true,
        components: {
          ffmpeg_dsp: { status: 'operational', note: 'FFT noise reduction (afftdn), EQ, dynamic compression, EBU R128 loudnorm (-14 LUFS).' },
          waveform_analyzer: { status: 'operational', note: 'Computes RMS dBFS, True Peak dBFS, and 64-bin waveform envelopes.' }
        },
        operations: [
          { op: 'master_audio', description: 'Denoise, EQ, compress, and master voiceover or audio/video stem to -14 LUFS WAV + MP3 with acoustic telemetry.' }
        ]
      },
      {
        id: 'reverse_lab',
        domain: 'CREATIVE_INTELLIGENCE',
        name: 'Reverse Engineering Lab & Creative Intelligence',
        status: 'operational',
        offlineReady: true,
        components: {
          video_deconstructor: { status: 'operational', note: 'Shot cut timing, optical-flow camera movement, rule-of-thirds salience, HSV/RGB k-means color palette, and reproducible editing recipe.' },
          design_deconstructor: { status: 'operational', note: 'Color palette extraction, WCAG contrast ratio, negative-space density, and layout symmetry spec.' }
        },
        operations: [
          { op: 'analyze_video', description: 'Analyze a reference video and output a structured JSON + Markdown Editing Recipe, Storyboard Shot List & Production Brief.' },
          { op: 'analyze_image', description: 'Analyze a reference graphic/poster and output a structured Design Specification (palette, WCAG contrast, layout alignment).' }
        ]
      }
    ];

    this._cachedStatus = {
      checkedAt: new Date().toISOString(),
      pythonVersion: tc.python,
      engines
    };
    return this._cachedStatus;
  }

  registerAllJobHandlers() {
    // --- VIDEO ENGINE ---
    this.jobs.registerHandler('video', 'inspect_media', async (job) => {
      return this.mediaTools.inspectMediaInfo(job.input.path || '');
    });

    this.jobs.registerHandler('video', 'detect_scenes', async (job) => {
      const res = await this.mediaTools.detectVideoScenes(job.input.path || '', {
        exportOtio: job.input.exportOtio !== false
      });
      if (job.projectId && res.otioRelPath) {
        this.projects.registerExistingFile(job.projectId, {
          relPath: res.otioRelPath,
          role: 'timeline',
          editableType: 'interchange'
        });
      }
      return res;
    });

    this.jobs.registerHandler('video', 'compose_reel', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const baseSlug = safeSlug(inp.outputName || (proj ? `${proj.slug}-reel` : 'edited-reel'));

      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.videosGenerated, 'studio-renders');
      const tlDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'timelines')
        : path.join(this.config.paths.projects, 'otio-timelines');

      fs.mkdirSync(outDir, { recursive: true });
      fs.mkdirSync(tlDir, { recursive: true });

      const outMp4Abs = path.join(outDir, `${baseSlug}.mp4`);
      const outOtioAbs = path.join(tlDir, `${baseSlug}.otio`);
      const outMltAbs = path.join(tlDir, `${baseSlug}.mlt`);

      const rawClips = Array.isArray(inp.clips) ? inp.clips : [];
      if (rawClips.length === 0) {
        throw new StorageError('video.compose_reel requires a non-empty `clips` array.', 400, 'MISSING_CLIPS');
      }

      const resolvedClips = rawClips.map((c) => {
        const { absPath, normalizedRel } = this.storage.resolveSafePath(c.path || c.relPath || '');
        if (!fs.existsSync(absPath)) {
          throw new StorageError(`Source clip not found: ${c.path || c.relPath}`, 404, 'CLIP_NOT_FOUND');
        }
        return {
          ...c,
          absPath,
          relPath: normalizedRel
        };
      });

      const workerRes = await this.runPythonWorker(
        'video_compose_reel',
        {
          outputAbsPath: outMp4Abs,
          otioAbsPath: outOtioAbs,
          mltAbsPath: outMltAbs,
          width: inp.width || 1080,
          height: inp.height || 1920,
          fps: inp.fps || 30,
          style: inp.style || 'dynamic_hook',
          brandName: inp.brandName || (proj ? proj.name : 'MOTIONFOUNDRY'),
          accentColor: inp.accentColor || '#EC268A',
          xfadeFrames: inp.xfadeFrames || 6,
          clips: resolvedClips
        },
        reportProgress
      );

      const videoRel = this.storage.toRelPath(outMp4Abs);
      const otioRel = this.storage.toRelPath(outOtioAbs);
      const mltRel = this.storage.toRelPath(outMltAbs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: videoRel,
          role: 'render',
          editableType: 'rendered_output',
          metadata: { durationSec: workerRes.durationSec, resolution: `${workerRes.width}x${workerRes.height}`, fps: workerRes.fps }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: otioRel,
          role: 'timeline',
          editableType: 'interchange',
          metadata: { format: 'OpenTimelineIO' }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: mltRel,
          role: 'timeline',
          editableType: 'interchange',
          metadata: { format: 'MLT XML (Shotcut / Kdenlive)' }
        });
      }

      return {
        outputRelPath: videoRel,
        videoPath: videoRel,
        otioRelPath: otioRel,
        otioPath: otioRel,
        mltRelPath: mltRel,
        mltPath: mltRel,
        durationSec: workerRes.durationSec,
        frames: workerRes.frames,
        width: workerRes.width,
        height: workerRes.height,
        fps: workerRes.fps,
        sizeBytes: workerRes.sizeBytes
      };
    });

    this.jobs.registerHandler('video', 'transcode', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const { absPath: srcAbs } = this.storage.resolveSafePath(inp.path || '');
      const format = String(inp.format || 'mp4').toLowerCase().replace(/^\./, '');
      const base = safeSlug(inp.outputName || path.basename(srcAbs, path.extname(srcAbs)));
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.videosGenerated, 'transcoded');
      fs.mkdirSync(outDir, { recursive: true });
      const dstAbs = path.join(outDir, `${base}.${format}`);

      const res = await this.runPythonWorker(
        'video_transcode',
        { inputAbsPath: srcAbs, outputAbsPath: dstAbs },
        reportProgress
      );
      const rel = this.storage.toRelPath(dstAbs);
      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: rel,
          role: 'render',
          editableType: 'rendered_output'
        });
      }
      return { outputRelPath: rel, format: res.format, sizeBytes: res.sizeBytes };
    });

    this.jobs.registerHandler('video', 'trim_silences', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const { absPath: srcAbs } = this.storage.resolveSafePath(inp.path || '');
      if (!fs.existsSync(srcAbs)) {
        throw new StorageError(`Video input not found: ${inp.path}`, 404, 'VIDEO_NOT_FOUND');
      }
      const base = safeSlug(inp.outputName || `${path.basename(srcAbs, path.extname(srcAbs))}-jumpcuts`);
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.videosGenerated, 'jumpcuts');
      const tlDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'timelines')
        : path.join(this.config.paths.projects, 'otio-timelines');
      fs.mkdirSync(outDir, { recursive: true });
      fs.mkdirSync(tlDir, { recursive: true });

      const dstMp4Abs = path.join(outDir, `${base}.mp4`);
      const dstOtioAbs = path.join(tlDir, `${base}.otio`);

      const res = await this.runPythonWorker(
        'video_trim_silences',
        {
          inputAbsPath: srcAbs,
          outputAbsPath: dstMp4Abs,
          outputOtioAbsPath: dstOtioAbs,
          noiseDb: inp.noiseDb ?? -34.0,
          minSilenceSec: inp.minSilenceSec ?? 0.35,
          paddingSec: inp.paddingSec ?? 0.06
        },
        reportProgress
      );

      const mp4Rel = this.storage.toRelPath(dstMp4Abs);
      const otioRel = this.storage.toRelPath(dstOtioAbs);
      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: mp4Rel,
          role: 'render',
          editableType: 'rendered_output'
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: otioRel,
          role: 'timeline',
          editableType: 'interchange'
        });
      }
      return {
        videoPath: mp4Rel,
        outputRelPath: mp4Rel,
        otioPath: otioRel,
        otioRelPath: otioRel,
        originalDurationSec: res.originalDurationSec,
        trimmedDurationSec: res.trimmedDurationSec,
        removedSilenceSec: res.removedSilenceSec,
        detectedSilenceCount: res.detectedSilenceCount,
        keptSegmentCount: res.keptSegmentCount,
        keptSegments: res.keptSegments,
        sizeBytes: res.sizeBytes
      };
    });

    // --- GRAPHIC DESIGN ENGINE ---
    this.jobs.registerHandler('design', 'create_graphic', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const base = safeSlug(inp.outputName || inp.headline || 'graphic-design');
      const designDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'designs')
        : path.join(this.config.paths.images, 'designs');
      const renderDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.images, 'renders');
      fs.mkdirSync(designDir, { recursive: true });
      fs.mkdirSync(renderDir, { recursive: true });

      reportProgress(20, 'Generating editable layered W3C SVG vector source & design spec...');
      const svgContent = generateEditableSvgDocument(inp);
      const svgAbs = path.join(designDir, `${base}.svg`);
      const specJsonAbs = path.join(designDir, `${base}.design.json`);
      fs.writeFileSync(svgAbs, svgContent, 'utf8');
      fs.writeFileSync(
        specJsonAbs,
        JSON.stringify({ generator: 'MotionFoundry Design Studio', version: '1.0.0', spec: inp }, null, 2),
        'utf8'
      );

      const pngAbs = path.join(renderDir, `${base}.png`);
      const jpgAbs = path.join(renderDir, `${base}.jpg`);
      const pdfAbs = path.join(renderDir, `${base}.pdf`);

      reportProgress(55, 'Rasterizing high-DPI PNG, JPEG, and print PDF...');
      await this.runPythonWorker(
        'design_render_raster',
        {
          ...inp,
          pngAbsPath: pngAbs,
          jpgAbsPath: jpgAbs,
          pdfAbsPath: pdfAbs
        },
        reportProgress
      );

      const svgRel = this.storage.toRelPath(svgAbs);
      const specRel = this.storage.toRelPath(specJsonAbs);
      const pngRel = this.storage.toRelPath(pngAbs);
      const jpgRel = this.storage.toRelPath(jpgAbs);
      const pdfRel = this.storage.toRelPath(pdfAbs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: svgRel,
          role: 'design',
          editableType: 'native_editable',
          metadata: { format: 'SVG 1.1 Layered Vector (Inkscape / Penpot / Graphite compatible)' }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: specRel,
          role: 'design',
          editableType: 'native_editable',
          metadata: { format: 'MotionFoundry Design Spec JSON' }
        });
        for (const rPath of [pngRel, jpgRel, pdfRel]) {
          this.projects.registerExistingFile(proj.id, {
            relPath: rPath,
            role: 'render',
            editableType: 'rendered_output'
          });
        }
      }

      return {
        editableSvgRelPath: svgRel,
        svgPath: svgRel,
        designSpecRelPath: specRel,
        specPath: specRel,
        pngRelPath: pngRel,
        pngPath: pngRel,
        jpgRelPath: jpgRel,
        jpgPath: jpgRel,
        pdfRelPath: pdfRel,
        pdfPath: pdfRel
      };
    });

    // --- ANIMATION ENGINE ---
    this.jobs.registerHandler('animation', 'render_kinetic_typography', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const base = safeSlug(inp.outputName || inp.headline || 'kinetic-animation');
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.videosGenerated, 'animations');
      const srcDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'scripts')
        : path.join(this.config.paths.projects, 'animation-specs');
      fs.mkdirSync(outDir, { recursive: true });
      fs.mkdirSync(srcDir, { recursive: true });

      const mp4Abs = path.join(outDir, `${base}.mp4`);
      const motionSpecAbs = path.join(srcDir, `${base}.motion.json`);
      const bpyAbs = path.join(srcDir, `${base}.blender.py`);

      fs.writeFileSync(
        motionSpecAbs,
        JSON.stringify({ generator: 'MotionFoundry Animation Engine', version: '1.0.0', spec: inp }, null, 2),
        'utf8'
      );
      fs.writeFileSync(bpyAbs, generateBlenderBpyScript(inp), 'utf8');

      const res = await this.runPythonWorker(
        'animation_render_2d',
        {
          ...inp,
          outputAbsPath: mp4Abs
        },
        reportProgress
      );

      const mp4Rel = this.storage.toRelPath(mp4Abs);
      const specRel = this.storage.toRelPath(motionSpecAbs);
      const bpyRel = this.storage.toRelPath(bpyAbs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: mp4Rel,
          role: 'render',
          editableType: 'rendered_output',
          metadata: { durationSec: res.durationSec, fps: res.fps }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: specRel,
          role: 'script',
          editableType: 'native_editable',
          metadata: { format: 'Motion Spec JSON' }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: bpyRel,
          role: 'script',
          editableType: 'native_editable',
          metadata: { format: 'Blender bpy 3D Scene Generator Script' }
        });
      }

      return {
        outputRelPath: mp4Rel,
        videoPath: mp4Rel,
        motionSpecRelPath: specRel,
        motionSpecPath: specRel,
        blenderScriptRelPath: bpyRel,
        blenderScriptPath: bpyRel,
        durationSec: res.durationSec,
        frames: res.frames,
        width: res.width,
        height: res.height,
        fps: res.fps,
        sizeBytes: res.sizeBytes
      };
    });

    this.jobs.registerHandler('animation', 'render_gif_badge', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const base = safeSlug(inp.outputName || inp.label || 'animated-badge');
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : path.join(this.config.paths.images, 'renders');
      const srcDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'designs')
        : path.join(this.config.paths.images, 'designs');
      fs.mkdirSync(outDir, { recursive: true });
      fs.mkdirSync(srcDir, { recursive: true });

      const gifAbs = path.join(outDir, `${base}.gif`);
      const specAbs = path.join(srcDir, `${base}.gif-spec.json`);
      fs.writeFileSync(
        specAbs,
        JSON.stringify({ generator: 'MotionFoundry Animated GIF Micro-Badge Engine', version: '1.0.0', spec: inp }, null, 2),
        'utf8'
      );

      const res = await this.runPythonWorker(
        'animation_render_gif_badge',
        { ...inp, outputAbsPath: gifAbs },
        reportProgress
      );

      const gifRel = this.storage.toRelPath(gifAbs);
      const specRel = this.storage.toRelPath(specAbs);
      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: gifRel,
          role: 'render',
          editableType: 'rendered_output',
          metadata: { format: 'Animated GIF', width: res.width, height: res.height, frames: res.frames }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: specRel,
          role: 'design',
          editableType: 'native_editable'
        });
      }

      return {
        gifPath: gifRel,
        outputRelPath: gifRel,
        specPath: specRel,
        width: res.width,
        height: res.height,
        fps: res.fps,
        frames: res.frames,
        durationSec: res.durationSec,
        sizeBytes: res.sizeBytes
      };
    });

    // --- AUDIO ENGINE ---
    this.jobs.registerHandler('audio', 'master_audio', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const { absPath: srcAbs } = this.storage.resolveSafePath(inp.path || '');
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const base = safeSlug(inp.outputName || `${path.basename(srcAbs, path.extname(srcAbs))}-mastered`);
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'renders')
        : this.config.paths.audio;
      fs.mkdirSync(outDir, { recursive: true });

      const wavAbs = path.join(outDir, `${base}.wav`);
      const mp3Abs = path.join(outDir, `${base}.mp3`);

      const res = await this.runPythonWorker(
        'audio_process',
        {
          inputAbsPath: srcAbs,
          outputWavAbsPath: wavAbs,
          outputMp3AbsPath: mp3Abs,
          targetLufs: inp.targetLufs ?? -14.0,
          denoise: inp.denoise !== false
        },
        reportProgress
      );

      const wavRel = this.storage.toRelPath(wavAbs);
      const mp3Rel = this.storage.toRelPath(mp3Abs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: wavRel,
          role: 'render',
          editableType: 'rendered_output',
          metadata: { rmsDb: res.rmsDb, peakDb: res.peakDb }
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: mp3Rel,
          role: 'render',
          editableType: 'rendered_output'
        });
      }

      return {
        wavRelPath: wavRel,
        wavPath: wavRel,
        mp3RelPath: mp3Rel,
        mp3Path: mp3Rel,
        durationSec: res.durationSec,
        rmsDb: res.rmsDb,
        peakDb: res.peakDb,
        targetLufs: res.targetLufs,
        waveformPeaks: res.waveformPeaks,
        waveform64: res.waveformPeaks
      };
    });

    // --- REVERSE ENGINEERING LAB ---
    this.jobs.registerHandler('reverse_lab', 'analyze_video', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const { absPath: srcAbs, normalizedRel } = this.storage.resolveSafePath(inp.path || '');
      if (!fs.existsSync(srcAbs)) {
        throw new StorageError(`Reference video not found: ${inp.path}`, 404, 'REF_NOT_FOUND');
      }

      const recipe = await this.runPythonWorker(
        'reverse_analyze_video',
        { inputAbsPath: srcAbs, threshold: inp.threshold || 26.0 },
        reportProgress
      );

      const base = safeSlug(path.basename(srcAbs, path.extname(srcAbs)));
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'storyboards')
        : path.join(this.config.paths.documents, 'reverse-lab');
      fs.mkdirSync(outDir, { recursive: true });

      const jsonAbs = path.join(outDir, `${base}-editing-recipe.json`);
      const mdAbs = path.join(outDir, `${base}-editing-recipe.md`);

      const mdLines = [
        `# Reverse Engineering Lab — Video Editing Recipe`,
        ``,
        `- **Source Reference:** \`/${normalizedRel}\``,
        `- **Resolution / Format:** \`${recipe.summary.resolution}\` (${recipe.summary.aspectFormat}) @ \`${recipe.summary.fps} fps\``,
        `- **Total Duration:** \`${recipe.summary.durationSec}s\` across \`${recipe.summary.shotCount}\` detected shot(s)`,
        `- **Average Shot Length:** \`${recipe.summary.averageShotDurationSec}s\` (\`${recipe.summary.cutsPerMinute}\` cuts/min — ${recipe.summary.editingRhythm})`,
        `- **Camera Movement:** ${recipe.summary.cameraMovement}`,
        `- **Colour Grading Profile:** ${recipe.summary.colorGradingProfile}`,
        `- **Dominant Colour Palette:** ${recipe.summary.dominantPalette.map((c) => `\`${c}\``).join(', ')}`,
        ``,
        `> **Note:** ${recipe.disclaimer}`,
        ``,
        `## Shot-by-Shot Storyboard & Cut Timing`,
        ``,
        `| Shot | Start (s) | End (s) | Duration (s) |`,
        `| :---: | :---: | :---: | :---: |`,
        ...recipe.shots.map((s) => `| #${String(s.index).padStart(2, '0')} | ${s.startSec}s | ${s.endSec}s | ${s.durationSec}s |`),
        ``,
        `## Reproducible MotionFoundry Engine Settings`,
        ``,
        '```json',
        JSON.stringify(recipe.reproducibleWorkflow, null, 2),
        '```',
        ``
      ];

      fs.writeFileSync(jsonAbs, JSON.stringify(recipe, null, 2), 'utf8');
      fs.writeFileSync(mdAbs, mdLines.join('\n'), 'utf8');

      const jsonRel = this.storage.toRelPath(jsonAbs);
      const mdRel = this.storage.toRelPath(mdAbs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: jsonRel,
          role: 'storyboard',
          editableType: 'native_editable'
        });
        this.projects.registerExistingFile(proj.id, {
          relPath: mdRel,
          role: 'storyboard',
          editableType: 'native_editable'
        });
      }

      return {
        ...recipe,
        colorPalette: recipe.colorPalette || (recipe.summary?.dominantPalette || []).map((hex) => ({ hex, sharePct: '' })),
        editingRecipe: {
          ...recipe.reproducibleWorkflow,
          ethicalBoundaryNote: recipe.disclaimer
        },
        recipeJsonRelPath: jsonRel,
        jsonRecipePath: jsonRel,
        recipeMarkdownRelPath: mdRel,
        markdownRecipePath: mdRel
      };
    });

    this.jobs.registerHandler('reverse_lab', 'analyze_image', async (job, { reportProgress }) => {
      const inp = job.input || {};
      const { absPath: srcAbs, normalizedRel } = this.storage.resolveSafePath(inp.path || '');
      if (!fs.existsSync(srcAbs)) {
        throw new StorageError(`Reference graphic not found: ${inp.path}`, 404, 'REF_NOT_FOUND');
      }
      const spec = await this.runPythonWorker('reverse_analyze_image', { inputAbsPath: srcAbs }, reportProgress);
      const base = safeSlug(path.basename(srcAbs, path.extname(srcAbs)));
      const proj = job.projectId ? this.projects.getProject(job.projectId) : null;
      const outDir = proj
        ? path.join(this.config.paths.storageRoot, proj.rootRelPath, 'designs')
        : path.join(this.config.paths.documents, 'reverse-lab');
      fs.mkdirSync(outDir, { recursive: true });

      const jsonAbs = path.join(outDir, `${base}-design-analysis.json`);
      fs.writeFileSync(jsonAbs, JSON.stringify({ source: normalizedRel, ...spec }, null, 2), 'utf8');
      const jsonRel = this.storage.toRelPath(jsonAbs);

      if (proj) {
        this.projects.registerExistingFile(proj.id, {
          relPath: jsonRel,
          role: 'design',
          editableType: 'native_editable'
        });
      }
      return {
        ...spec,
        wcag95thContrastRatio: spec.wcag95thContrastRatio ?? spec.contrastRatio ?? 1,
        analysisJsonRelPath: jsonRel,
        jsonRecipePath: jsonRel
      };
    });
  }
}

module.exports = { CreativeEngineRegistry, generateEditableSvgDocument, generateBlenderBpyScript };
