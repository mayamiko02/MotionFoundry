const fs = require('fs');
const path = require('path');
const { StorageError } = require('../storage');

const NATIVE_SKILLS_SPEC = [
  {
    id: 'mf-video-reel-composer',
    name: 'Vertical & Widescreen Multi-Clip Video Composer',
    category: 'video-production',
    description:
      'Composes multi-clip 9:16, 16:9, or 1:1 videos with smooth sub-pixel zoom motion, safe-zone typography overlays, spectral voiceover denoising, ducked backing beat, -14 LUFS loudness normalization, and editable OpenTimelineIO (.otio) + MLT (.mlt) interchange timelines.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'video:compose_reel',
    requiredEngines: ['video'],
    dependencies: ['python3>=3.11', 'opencv-python-headless', 'pillow', 'opentimelineio', 'imageio-ffmpeg'],
    inputSchema: {
      type: 'object',
      required: ['clips'],
      properties: {
        projectId: { type: 'string', description: 'Optional Project ID or slug to bind outputs.' },
        outputName: { type: 'string' },
        width: { type: 'integer', default: 1080 },
        height: { type: 'integer', default: 1920 },
        fps: { type: 'integer', default: 30 },
        style: { type: 'string', enum: ['dynamic_hook', 'editorial_showcase'], default: 'dynamic_hook' },
        brandName: { type: 'string', default: 'MOTIONFOUNDRY' },
        accentColor: { type: 'string', default: '#EC268A' },
        clips: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            required: ['path'],
            properties: {
              path: { type: 'string' },
              startSec: { type: 'number' },
              endSec: { type: 'number' },
              rotate: { type: 'string', enum: ['none', 'ccw90', 'cw90'] },
              headline: { type: 'string' },
              subline: { type: 'string' }
            }
          }
        }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['outputRelPath', 'otioRelPath', 'durationSec'],
      properties: {
        outputRelPath: { type: 'string' },
        otioRelPath: { type: 'string' },
        mltRelPath: { type: 'string' },
        durationSec: { type: 'number' },
        frames: { type: 'integer' }
      }
    },
    instructions:
      'Inspect raw clips first via `mf-reverse-video-recipe` or `video.inspect_media` to find speech/action start & end timestamps and rotation metadata, then invoke `video.compose_reel`.',
    qualityCriteria: [
      'Output H.264 MP4 has yuv420p pixel format and +faststart moov atom for instant browser/mobile playback.',
      'Audio stream is normalized to -14 LUFS EBU R128 without clipping (True Peak <= -1.0 dBTP).',
      'Captions remain inside 9:16 Instagram/TikTok UI safe zones.',
      'OpenTimelineIO (.otio) and MLT (.mlt) interchange files are generated alongside rendered MP4.'
    ],
    testCases: [
      { name: 'Single or multi-clip 9:16 composition', assertion: 'Produces playable MP4 + valid .otio timeline' }
    ],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-reverse-video-recipe',
    name: 'Reference Video Deconstructor & Editing Recipe Builder',
    category: 'reverse-engineering',
    description:
      'Analyzes any reference video for shot cut boundaries, pacing rhythm (cuts/min & average shot length), optical-flow camera motion, rule-of-thirds composition, and k-means HSV/RGB colour palette, producing a structured JSON + Markdown Editing Recipe.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'reverse_lab:analyze_video',
    requiredEngines: ['reverse_lab'],
    dependencies: ['opencv-python-headless', 'scenedetect', 'pymediainfo'],
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        projectId: { type: 'string' },
        path: { type: 'string', description: 'Workspace-relative path to reference video.' },
        threshold: { type: 'number', default: 26.0 }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['summary', 'shots', 'reproducibleWorkflow', 'recipeJsonRelPath', 'recipeMarkdownRelPath'],
      properties: {
        summary: { type: 'object' },
        shots: { type: 'array' },
        reproducibleWorkflow: { type: 'object' },
        recipeJsonRelPath: { type: 'string' },
        recipeMarkdownRelPath: { type: 'string' }
      }
    },
    instructions:
      'Pass a reference video path. Use the returned `reproducibleWorkflow.suggestedSettings` and shot durations to parameterize new edits without claiming access to original proprietary source files.',
    qualityCriteria: [
      'Includes explicit non-recovery disclaimer regarding proprietary source layer trees.',
      'Produces accurate shot boundary timestamps and hex colour palette.',
      'Saves both machine-readable JSON and human-readable Markdown recipes.'
    ],
    testCases: [{ name: 'Analyze reference reel', assertion: 'Returns shotCount >= 1 and dominantPalette hex array' }],
    provenance: {
      author: 'MotionFoundry Core Engineering',
      origin: 'Original implementation inspired by open shot-detection practices (MIT)'
    },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-reverse-design-spec',
    name: 'Graphic Design Layout, Contrast & Palette Analyzer',
    category: 'reverse-engineering',
    description:
      'Extracts dominant colour palette shares, WCAG relative-luminance contrast ratio, negative-space percentage, and horizontal alignment symmetry from a reference graphic or poster.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'reverse_lab:analyze_image',
    requiredEngines: ['reverse_lab'],
    dependencies: ['opencv-python-headless', 'numpy'],
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        projectId: { type: 'string' },
        path: { type: 'string' }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['dimensions', 'palette', 'contrastRatio', 'reproducibleDesignSpec'],
      properties: {
        dimensions: { type: 'object' },
        palette: { type: 'array' },
        contrastRatio: { type: 'number' },
        wcagAA: { type: 'boolean' },
        reproducibleDesignSpec: { type: 'object' }
      }
    },
    instructions: 'Inspect reference imagery to derive accessible colour palettes and layout alignment specs.',
    qualityCriteria: ['Reports WCAG AA contrast compliance accurately.', 'Outputs 5-cluster hex palette with share percentages.'],
    testCases: [{ name: 'Poster contrast & palette extraction', assertion: 'Returns palette length 5 and contrastRatio >= 1' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-vector-poster-designer',
    name: 'Editable SVG Vector & Multi-Format Graphic Designer',
    category: 'graphic-design',
    description:
      'Generates original brand logos, social media cards, posters, and editorial covers as genuinely editable layered W3C SVG 1.1 files alongside JSON design specs and high-DPI PNG, JPEG, and PDF renders.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'design:create_graphic',
    requiredEngines: ['design'],
    dependencies: ['pillow'],
    inputSchema: {
      type: 'object',
      required: ['headline'],
      properties: {
        projectId: { type: 'string' },
        template: { type: 'string', enum: ['social_poster', 'logo_mark'], default: 'social_poster' },
        width: { type: 'integer', default: 1080 },
        height: { type: 'integer', default: 1350 },
        headline: { type: 'string' },
        subheadline: { type: 'string' },
        brandName: { type: 'string' },
        badgeText: { type: 'string' },
        backgroundColor: { type: 'string', default: '#0A0A0C' },
        foregroundColor: { type: 'string', default: '#FFFFFF' },
        accentColor: { type: 'string', default: '#EC268A' }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['editableSvgRelPath', 'pngRelPath', 'pdfRelPath'],
      properties: {
        editableSvgRelPath: { type: 'string' },
        designSpecRelPath: { type: 'string' },
        pngRelPath: { type: 'string' },
        jpgRelPath: { type: 'string' },
        pdfRelPath: { type: 'string' }
      }
    },
    instructions:
      'Creates a layered SVG (`layer-background`, `layer-accents`, `layer-header`, `layer-typography`) editable in Inkscape, Penpot, Graphite, or any vector tool, plus raster/PDF deliverables.',
    qualityCriteria: [
      'SVG parses cleanly as valid XML with named `<g id="layer-*">` groups and editable `<text>` nodes.',
      'Simultaneously exports PNG, JPEG, and PDF renders.'
    ],
    testCases: [{ name: 'Generate editable SVG + PNG + PDF poster', assertion: 'All 4 files exist and SVG contains editable text layers' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Built-in Node SVG generator + Python Pillow rasterizer.'
  },
  {
    id: 'mf-kinetic-typography-animator',
    name: 'Procedural 2D Kinetic Typography & 3D Scene Builder',
    category: 'animation-motion',
    description:
      'Renders procedural 2D kinetic typography & orbital motion graphics to H.264 MP4 with synchronized sound design, preserving an editable motion JSON spec and a Blender Python (`bpy`) 3D scene generator script.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'animation:render_kinetic_typography',
    requiredEngines: ['animation'],
    dependencies: ['pillow', 'numpy', 'imageio-ffmpeg'],
    inputSchema: {
      type: 'object',
      required: ['headline'],
      properties: {
        projectId: { type: 'string' },
        headline: { type: 'string' },
        subheadline: { type: 'string' },
        brandName: { type: 'string' },
        width: { type: 'integer', default: 1080 },
        height: { type: 'integer', default: 1080 },
        fps: { type: 'integer', default: 30 },
        durationSec: { type: 'number', default: 4.0 },
        accentColor: { type: 'string', default: '#EC268A' }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['outputRelPath', 'motionSpecRelPath', 'blenderScriptRelPath'],
      properties: {
        outputRelPath: { type: 'string' },
        motionSpecRelPath: { type: 'string' },
        blenderScriptRelPath: { type: 'string' },
        durationSec: { type: 'number' },
        frames: { type: 'integer' }
      }
    },
    instructions: 'Invoke to produce animated title cards, kinetic social bumpers, and companion Blender 3D scripts.',
    qualityCriteria: [
      'MP4 frame count matches `fps * durationSec`.',
      'Preserves editable `.motion.json` and `.blender.py` scripts inside the project.'
    ],
    testCases: [{ name: '2-second kinetic bumper', assertion: 'Renders valid H.264 MP4 + motion JSON + bpy script' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-voiceover-mastering-chain',
    name: 'Voiceover Spectral Denoise & -14 LUFS Mastering Chain',
    category: 'audio-engineering',
    description:
      'Cleans raw camera/microphone dialogue or voiceover using high/low-pass filtering, FFT noise reduction (`afftdn`), dynamic compression, and EBU R128 `-14 LUFS` loudness normalization, exporting WAV + MP3 + 64-bin waveform telemetry.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'audio:master_audio',
    requiredEngines: ['audio'],
    dependencies: ['imageio-ffmpeg', 'numpy'],
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        projectId: { type: 'string' },
        path: { type: 'string' },
        targetLufs: { type: 'number', default: -14.0 },
        denoise: { type: 'boolean', default: true }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['wavRelPath', 'mp3RelPath', 'rmsDb', 'peakDb', 'waveformPeaks'],
      properties: {
        wavRelPath: { type: 'string' },
        mp3RelPath: { type: 'string' },
        rmsDb: { type: 'number' },
        peakDb: { type: 'number' },
        waveformPeaks: { type: 'array' }
      }
    },
    instructions: 'Run on any raw MOV/MP4/WAV recording to extract broadcast-ready dialogue stems.',
    qualityCriteria: ['Outputs 48kHz PCM WAV and 192kbps MP3.', 'Returns 64-bin waveform peak array for UI display.'],
    testCases: [{ name: 'Master dialogue stem', assertion: 'Produces WAV + MP3 with peakDb <= 0' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-scene-otio-extractor',
    name: 'Automated Scene Cut Detector & OpenTimelineIO Exporter',
    category: 'video-production',
    description:
      'Detects exact frame/timecode shot boundaries using PySceneDetect + OpenCV and writes an OpenTimelineIO (`.otio`) interchange file.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'video:detect_scenes',
    requiredEngines: ['video'],
    dependencies: ['scenedetect', 'opencv-python-headless', 'opentimelineio'],
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        projectId: { type: 'string' },
        path: { type: 'string' },
        exportOtio: { type: 'boolean', default: true }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['scene_count', 'scenes'],
      properties: {
        scene_count: { type: 'integer' },
        fps: { type: 'number' },
        otioRelPath: { type: 'string' },
        scenes: { type: 'array' }
      }
    },
    instructions: 'Use to split multi-cut edits or generate NLE timelines automatically.',
    qualityCriteria: ['Valid `.otio` JSON schema readable by OpenTimelineIO adapters.'],
    testCases: [{ name: 'Detect cuts on synthetic 2-shot video', assertion: 'scene_count >= 2 and .otio file written' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'Included in MotionFoundry local Python `.venv`.'
  },
  {
    id: 'mf-project-packager',
    name: 'Portable Project Archive & Manifest Exporter',
    category: 'project-portability',
    description:
      'Packages a project’s editable source files, interchange timelines, rendered outputs, and version history into a self-describing `.mfpkg.tar.gz` bundle.',
    version: '1.0.0',
    executionMode: 'executable',
    handlerKey: 'exporter:package_project',
    requiredEngines: [],
    dependencies: ['tar'],
    inputSchema: {
      type: 'object',
      required: ['projectId'],
      properties: {
        projectId: { type: 'string' },
        includeLargeSources: { type: 'boolean', default: true }
      }
    },
    outputSchema: {
      type: 'object',
      required: ['packageRelPath', 'manifest'],
      properties: {
        packageRelPath: { type: 'string' },
        sizeBytes: { type: 'integer' },
        includedCount: { type: 'integer' },
        manifest: { type: 'object' }
      }
    },
    instructions: 'Run at milestone completion to generate a portable handoff package.',
    qualityCriteria: ['Includes `manifest.mfpkg.json` distinguishing `native_editable`, `interchange`, and `rendered_output` assets.'],
    testCases: [{ name: 'Export project bundle', assertion: 'Creates valid .mfpkg.tar.gz containing manifest.mfpkg.json' }],
    provenance: { author: 'MotionFoundry Core Engineering', origin: 'Original implementation (MIT)' },
    license: 'MIT',
    installRequirements: 'POSIX `tar` utility.'
  }
];

function classifyLicense(licStr) {
  const s = String(licStr || '').toLowerCase();
  if (s.includes('gpl') && !s.includes('lgpl')) return 'strong-copyleft';
  if (s.includes('mpl') || s.includes('lgpl')) return 'weak-copyleft';
  if (s.includes('remotion') || s.includes('gsap') || s.includes('standard')) return 'custom-commercial-terms';
  if (s.includes('mit') || s.includes('apache') || s.includes('bsd') || s.includes('isc')) return 'permissive';
  return 'unspecified-review-required';
}

class NativeSkillRegistry {
  constructor(coreDb, config, legacySkillsService, jobQueue) {
    this.db = coreDb.db;
    this.config = config;
    this.legacySkills = legacySkillsService;
    this.jobs = jobQueue;
    this.seedNativeSkills();
  }

  seedNativeSkills() {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO native_skills (
        id, name, category, description, version, enabled, execution_mode,
        required_engines_json, dependencies_json, input_schema_json, output_schema_json,
        instructions, quality_criteria_json, test_cases_json, provenance_json,
        license, install_requirements, handler_key, updated_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        description = excluded.description,
        version = excluded.version,
        execution_mode = excluded.execution_mode,
        required_engines_json = excluded.required_engines_json,
        dependencies_json = excluded.dependencies_json,
        input_schema_json = excluded.input_schema_json,
        output_schema_json = excluded.output_schema_json,
        instructions = excluded.instructions,
        quality_criteria_json = excluded.quality_criteria_json,
        test_cases_json = excluded.test_cases_json,
        provenance_json = excluded.provenance_json,
        license = excluded.license,
        install_requirements = excluded.install_requirements,
        handler_key = excluded.handler_key,
        updated_at = excluded.updated_at
    `);

    for (const sk of NATIVE_SKILLS_SPEC) {
      stmt.run(
        sk.id,
        sk.name,
        sk.category,
        sk.description,
        sk.version,
        sk.executionMode,
        JSON.stringify(sk.requiredEngines),
        JSON.stringify(sk.dependencies),
        JSON.stringify(sk.inputSchema),
        JSON.stringify(sk.outputSchema),
        sk.instructions,
        JSON.stringify(sk.qualityCriteria),
        JSON.stringify(sk.testCases),
        JSON.stringify(sk.provenance),
        sk.license,
        sk.installRequirements,
        sk.handlerKey,
        now
      );

      // Persist self-contained manifest on disk under skills/native/<id>/manifest.json
      const nativeDir = path.join(this.config.repoRoot, 'skills', 'native', sk.id);
      try {
        fs.mkdirSync(nativeDir, { recursive: true });
        fs.writeFileSync(path.join(nativeDir, 'manifest.json'), JSON.stringify(sk, null, 2), 'utf8');
      } catch {}
    }
  }

  listNativeSkills({ onlyEnabled = false, category = null, query = null } = {}) {
    let rows = this.db.prepare(`SELECT * FROM native_skills ORDER BY id ASC`).all();
    if (onlyEnabled) rows = rows.filter((r) => Boolean(r.enabled));
    if (category) rows = rows.filter((r) => r.category === category);
    if (query) {
      const q = String(query).toLowerCase();
      rows = rows.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
      );
    }
    return rows.map((r) => this._mapNative(r));
  }

  getNativeSkill(id) {
    const r = this.db.prepare(`SELECT * FROM native_skills WHERE id = ?`).get(String(id));
    if (!r) throw new StorageError(`Native skill "${id}" not found.`, 404, 'SKILL_NOT_FOUND');
    return this._mapNative(r);
  }

  setSkillEnabled(id, enabled) {
    const existing = this.getNativeSkill(id);
    this.db
      .prepare(`UPDATE native_skills SET enabled = ?, updated_at = ? WHERE id = ?`)
      .run(enabled ? 1 : 0, new Date().toISOString(), existing.id);
    return this.getNativeSkill(existing.id);
  }

  executeNativeSkill(id, input = {}, requestedBy = 'local-studio') {
    const sk = this.getNativeSkill(id);
    if (!sk.enabled) {
      throw new StorageError(`Skill "${id}" is currently deactivated.`, 400, 'SKILL_DISABLED');
    }
    if (!sk.handlerKey || !sk.handlerKey.includes(':')) {
      throw new StorageError(`Skill "${id}" is instructional and has no executable engine handler.`, 400, 'NOT_EXECUTABLE');
    }
    // Validate required top-level schema fields
    const reqFields = sk.inputSchema?.required || [];
    for (const f of reqFields) {
      if (input[f] === undefined || input[f] === null || input[f] === '') {
        throw new StorageError(`Skill "${id}" missing required input parameter "${f}".`, 400, 'SCHEMA_VALIDATION_FAILED');
      }
    }
    const [engine, operation] = sk.handlerKey.split(':');
    return this.jobs.enqueue({
      projectId: input.projectId || null,
      type: 'skill_execution',
      engine,
      operation,
      title: `Skill: ${sk.name}`,
      input,
      requestedBy
    });
  }

  /**
   * Structured engineering audit across all 952+ imported entries in `storage/.meta/skills-registry.json`.
   * Classifies every single entry by actual implementation type, license permissions, overlap/duplication,
   * security risk, and disposition (`retain_reference` | `deduplicate_alias` | `superseded_by_native` | `isolated_copyleft`).
   */
  auditImportedCatalogue({ query = '', limit = 100, offset = 0 } = {}) {
    const rawList = this.legacySkills.listSkills();
    const baseGroups = new Map();
    for (const s of rawList) {
      const base = s.folderName.includes('--') ? s.folderName.split('--').slice(1).join('--') : s.folderName;
      if (!baseGroups.has(base)) baseGroups.set(base, []);
      baseGroups.get(base).push(s.folderName);
    }

    const audited = rawList.map((s) => {
      const base = s.folderName.includes('--') ? s.folderName.split('--').slice(1).join('--') : s.folderName;
      const peers = baseGroups.get(base) || [];
      const isDuplicate = peers.length > 1;
      const licClass = classifyLicense(s.license);
      const absDir = path.join(this.config.paths.skills, s.folderName);

      let hasScripts = false;
      let isCompactedRepo = false;
      if (fs.existsSync(absDir)) {
        if (fs.existsSync(path.join(absDir, 'REPOSITORY_STRUCTURE_INDEX.md'))) {
          isCompactedRepo = true;
        }
        try {
          const topFiles = fs.readdirSync(absDir);
          hasScripts = topFiles.some((f) => /\.(py|js|ts|sh|mjs)$/i.test(f)) || topFiles.includes('scripts');
        } catch {}
      }

      let implementationType = 'instructional_prompt';
      if (s.category === 'github-repo') {
        implementationType = isCompactedRepo ? 'repository_index_reference' : 'repository_source_reference';
      } else if (hasScripts) {
        implementationType = 'unverified_script_bundle';
      }

      let securityRisk = 'low';
      if (hasScripts) securityRisk = 'medium_untrusted_scripts_do_not_auto_exec';
      if (licClass === 'strong-copyleft') securityRisk = 'copyleft_isolation_required';

      let decision = 'retain_as_reference_prompt';
      if (s.category === 'github-repo') decision = 'retain_as_upstream_repo_reference';
      else if (licClass === 'strong-copyleft') decision = 'isolate_copyleft_reference_only';
      else if (isDuplicate && peers[0] !== s.folderName) decision = `deduplicate_overlap_with_${peers[0]}`;
      else if (['remotion-render', 'hyperframes', 'reverse-engineer-any-video', 'canvas-design'].includes(base)) {
        decision = 'independently_implemented_in_native_mf_skills';
      }

      return {
        id: s.id,
        name: s.name,
        folderName: s.folderName,
        baseSlug: base,
        category: s.category,
        sourceRepo: s.githubRepo || 'local',
        license: s.license || 'Unspecified',
        licenseClass: licClass,
        implementationType,
        executableInCore: false,
        overlappingPeers: isDuplicate ? peers.filter((p) => p !== s.folderName) : [],
        securityRisk,
        dispositionDecision: decision
      };
    });

    const summary = {
      totalInspected: audited.length,
      byImplementationType: {},
      byLicenseClass: {},
      byDisposition: {},
      duplicateCount: audited.filter((a) => a.overlappingPeers.length > 0).length
    };

    for (const item of audited) {
      summary.byImplementationType[item.implementationType] =
        (summary.byImplementationType[item.implementationType] || 0) + 1;
      summary.byLicenseClass[item.licenseClass] = (summary.byLicenseClass[item.licenseClass] || 0) + 1;
      const dispKey = item.dispositionDecision.startsWith('deduplicate_')
        ? 'deduplicate_overlap'
        : item.dispositionDecision;
      summary.byDisposition[dispKey] = (summary.byDisposition[dispKey] || 0) + 1;
    }

    let filtered = audited;
    if (query) {
      const q = String(query).toLowerCase();
      filtered = audited.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.folderName.toLowerCase().includes(q) ||
          a.sourceRepo.toLowerCase().includes(q) ||
          a.implementationType.toLowerCase().includes(q)
      );
    }

    return {
      summary,
      totalFiltered: filtered.length,
      items: filtered.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 100))
    };
  }

  _mapNative(r) {
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      description: r.description,
      version: r.version,
      enabled: Boolean(r.enabled),
      executionMode: r.execution_mode,
      requiredEngines: JSON.parse(r.required_engines_json || '[]'),
      dependencies: JSON.parse(r.dependencies_json || '[]'),
      inputSchema: JSON.parse(r.input_schema_json || '{}'),
      outputSchema: JSON.parse(r.output_schema_json || '{}'),
      instructions: r.instructions,
      qualityCriteria: JSON.parse(r.quality_criteria_json || '[]'),
      testCases: JSON.parse(r.test_cases_json || '[]'),
      provenance: JSON.parse(r.provenance_json || '{}'),
      license: r.license,
      installRequirements: r.install_requirements,
      handlerKey: r.handler_key,
      updatedAt: r.updated_at
    };
  }
}

module.exports = { NativeSkillRegistry, NATIVE_SKILLS_SPEC };
