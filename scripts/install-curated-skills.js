#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { createConfig } = require('../src/config');
const { StorageService } = require('../src/storage');
const { SkillsService } = require('../src/skills');

const CURATED_REPOS = [
  // Batch 1: Core Creative Video, OpenCode & Speech Translation Suites
  {
    repoUrl: 'https://github.com/nateherkai/herk-edit-kit.git',
    githubRepo: 'nateherkai/herk-edit-kit',
    name: 'Herk Edit Kit (Full Repository)',
    category: 'github-repo',
    license: 'MIT',
    skillPrefix: 'herk'
  },
  {
    repoUrl: 'https://github.com/Castlebin/awesome-opencode-skills.git',
    githubRepo: 'Castlebin/awesome-opencode-skills',
    name: 'Awesome OpenCode Skills (Full Repository)',
    category: 'github-repo',
    license: 'Apache-2.0 (see CREDITS.md for per-skill MIT / Apache-2.0 attribution)',
    skillPrefix: 'opencode'
  },
  {
    repoUrl: 'https://github.com/phuc-nt/my-translator.git',
    githubRepo: 'phuc-nt/my-translator',
    name: 'My Translator + ClaudeKit/OpenCode Suite (Full Repository)',
    category: 'github-repo',
    license: 'MIT',
    skillPrefix: 'translator'
  },

  // Batch 2: Design, Vector, 2D/3D, Programmatic Video, CV, Audio & Editorial Suites
  {
    repoUrl: 'https://github.com/penpot/penpot.git',
    githubRepo: 'penpot/penpot',
    name: 'Penpot — Open-Source Design & Prototyping Platform',
    category: 'github-repo',
    license: 'MPL-2.0',
    skillPrefix: 'penpot'
  },
  {
    repoUrl: 'https://github.com/GraphiteEditor/Graphite.git',
    githubRepo: 'GraphiteEditor/Graphite',
    name: 'Graphite — Procedural 2D Vector & Raster Node Editor',
    category: 'github-repo',
    license: 'Apache-2.0',
    skillPrefix: 'graphite'
  },
  {
    repoUrl: 'https://github.com/inkscape/inkscape.git',
    githubRepo: 'inkscape/inkscape',
    name: 'Inkscape — Open-Source SVG Vector Graphics (GitHub Mirror)',
    category: 'github-repo',
    license: 'GPL-2.0+',
    skillPrefix: 'inkscape'
  },
  {
    repoUrl: 'https://github.com/GNOME/gimp.git',
    githubRepo: 'GNOME/gimp',
    name: 'GIMP — GNU Image Manipulation Program',
    category: 'github-repo',
    license: 'GPL-3.0+',
    skillPrefix: 'gimp'
  },
  {
    repoUrl: 'https://github.com/blender/blender.git',
    githubRepo: 'blender/blender',
    name: 'Blender — 3D Creation, Animation, VFX & Video Editing Suite',
    category: 'github-repo',
    license: 'GPL-3.0',
    skillPrefix: 'blender'
  },
  {
    repoUrl: 'https://github.com/heygen-com/hyperframes.git',
    githubRepo: 'heygen-com/hyperframes',
    name: 'HyperFrames — Open-Source HTML/GSAP AI Video Editor',
    category: 'github-repo',
    license: 'Apache-2.0',
    skillPrefix: 'hyperframes'
  },
  {
    repoUrl: 'https://github.com/remotion-dev/remotion.git',
    githubRepo: 'remotion-dev/remotion',
    name: 'Remotion — Programmatic Video Creation in React',
    category: 'github-repo',
    license: 'Remotion License / MIT (packages/skills)',
    skillPrefix: 'remotion'
  },
  {
    repoUrl: 'https://github.com/greensock/GSAP.git',
    githubRepo: 'greensock/GSAP',
    name: 'GSAP — GreenSock JavaScript Animation Platform',
    category: 'github-repo',
    license: 'GSAP Standard License',
    skillPrefix: 'gsap'
  },
  {
    repoUrl: 'https://github.com/FFmpeg/FFmpeg.git',
    githubRepo: 'FFmpeg/FFmpeg',
    name: 'FFmpeg — Complete Cross-Platform Audio & Video Framework',
    category: 'github-repo',
    license: 'LGPL-2.1+ / GPL-2.0+',
    skillPrefix: 'ffmpeg'
  },
  {
    repoUrl: 'https://github.com/lisn0/reverse-engineer-any-video.git',
    githubRepo: 'lisn0/reverse-engineer-any-video',
    name: 'Reverse Engineer Any Video — Cut, Motion & Audio Analysis CLI + Skill',
    category: 'github-repo',
    license: 'MIT',
    skillPrefix: 'revvideo'
  },
  {
    repoUrl: 'https://github.com/opencv/opencv.git',
    githubRepo: 'opencv/opencv',
    name: 'OpenCV — Open Source Computer Vision Library',
    category: 'github-repo',
    license: 'Apache-2.0',
    skillPrefix: 'opencv'
  },
  {
    repoUrl: 'https://github.com/Breakthrough/PySceneDetect.git',
    githubRepo: 'Breakthrough/PySceneDetect',
    name: 'PySceneDetect — Python & OpenCV Scene Cut Detection',
    category: 'github-repo',
    license: 'BSD-3-Clause',
    skillPrefix: 'scenedetect'
  },
  {
    repoUrl: 'https://github.com/openai/whisper.git',
    githubRepo: 'openai/whisper',
    name: 'OpenAI Whisper — Speech Recognition & Word-Level Transcription',
    category: 'github-repo',
    license: 'MIT',
    skillPrefix: 'whisper'
  },
  {
    repoUrl: 'https://github.com/MediaArea/MediaInfo.git',
    githubRepo: 'MediaArea/MediaInfo',
    name: 'MediaInfo — Technical & Tag Metadata Inspector for Audio/Video',
    category: 'github-repo',
    license: 'BSD-2-Clause',
    skillPrefix: 'mediainfo'
  },
  {
    repoUrl: 'https://github.com/AcademySoftwareFoundation/OpenTimelineIO.git',
    githubRepo: 'AcademySoftwareFoundation/OpenTimelineIO',
    name: 'OpenTimelineIO (OTIO) — Editorial Timeline Interchange Format & API',
    category: 'github-repo',
    license: 'Apache-2.0',
    skillPrefix: 'otio'
  },
  {
    repoUrl: 'https://github.com/KDE/kdenlive.git',
    githubRepo: 'KDE/kdenlive',
    name: 'Kdenlive — Open-Source Non-Linear Video Editor (MLT / KDE)',
    category: 'github-repo',
    license: 'GPL-3.0',
    skillPrefix: 'kdenlive'
  },
  {
    repoUrl: 'https://github.com/mltframework/shotcut.git',
    githubRepo: 'mltframework/shotcut',
    name: 'Shotcut — Cross-Platform Open-Source Video Editor',
    category: 'github-repo',
    license: 'GPL-3.0',
    skillPrefix: 'shotcut'
  },
  {
    repoUrl: 'https://github.com/flitzrrr/agent-skills.git',
    githubRepo: 'flitzrrr/agent-skills',
    name: 'Agent Skills Hub (@flitzrrr/agent-skills) — Multi-Agent Catalog & Skills',
    category: 'github-repo',
    license: 'MIT',
    skillPrefix: 'flitzrrr'
  }
];

function copyIfExists(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}

async function main() {
  const config = createConfig();
  const storage = new StorageService(config);
  storage.ensureStructure();
  const skillsService = new SkillsService(config, storage);

  for (const repo of CURATED_REPOS) {
    const existing = skillsService
      .listSkills()
      .find((s) => s.githubRepo === repo.githubRepo && s.category === 'github-repo');

    let parentSkill;
    if (existing) {
      console.log(`[skip] ${repo.githubRepo} already installed at /${existing.folderPath}`);
      parentSkill = existing;
      const absParent = path.join(config.paths.skills, existing.folderName);
      await skillsService.populateGitHubSubmodules(absParent);
      const added = skillsService.extractChildSkillsFromRepo(existing.id, { folderPrefix: repo.skillPrefix });
      if (added.length > 0) {
        console.log(`  -> Unpacked ${added.length} newly discovered nested skills.`);
      }
    } else {
      console.log(`[import] Downloading & passively inspecting ${repo.repoUrl} ...`);
      parentSkill = await skillsService.importFromGitHub({
        repoUrl: repo.repoUrl,
        name: repo.name,
        category: repo.category,
        license: repo.license,
        extractNestedSkills: true,
        hydrateSubmodules: true,
        skillPrefix: repo.skillPrefix
      });
      console.log(
        `  -> Installed /${parentSkill.folderPath} (+${parentSkill.extractedCount || 0} nested skills unpacked)`
      );
    }

    const repoDir = path.join(config.paths.skills, parentSkill.folderName);
    if (repo.githubRepo === 'nateherkai/herk-edit-kit') {
      copyIfExists(path.join(repoDir, 'style-library'), path.join(config.paths.assetsTemplates, 'herk-style-library'));
      copyIfExists(
        path.join(repoDir, 'style-templates'),
        path.join(config.paths.assetsTemplates, 'herk-scene-templates')
      );
      copyIfExists(
        path.join(repoDir, 'examples', 'showcase'),
        path.join(config.paths.videosGenerated, 'herk-showcase')
      );
      copyIfExists(
        path.join(repoDir, 'examples', 'starter'),
        path.join(config.paths.projects, 'herk-starter-composition')
      );
      copyIfExists(
        path.join(repoDir, 'examples', 'editing'),
        path.join(config.paths.projects, 'herk-editing-fixture')
      );
    }

    if (repo.githubRepo === 'Castlebin/awesome-opencode-skills') {
      copyIfExists(
        path.join(repoDir, 'opencode-skills-mcp-server'),
        path.join(config.paths.downloadsTools, 'opencode-skills-mcp-server-py')
      );
      copyIfExists(
        path.join(repoDir, 'opencode-skills-mcp-server-ts'),
        path.join(config.paths.downloadsTools, 'opencode-skills-mcp-server-ts')
      );
    }

    if (repo.githubRepo === 'heygen-com/hyperframes') {
      copyIfExists(
        path.join(repoDir, 'registry', 'blocks'),
        path.join(config.paths.assetsTemplates, 'hyperframes-registry-blocks')
      );
    }

    if (repo.githubRepo === 'lisn0/reverse-engineer-any-video') {
      copyIfExists(repoDir, path.join(config.paths.downloadsTools, 'reverse-engineer-any-video'));
    }
  }

  const catalogSrc = path.join(config.repoRoot, 'docs', 'RESEARCHED_SKILLS_CATALOG.md');
  if (fs.existsSync(catalogSrc)) {
    fs.copyFileSync(catalogSrc, path.join(config.paths.documents, 'Deep-Research-Skills-Catalog.md'));
  }

  const total = skillsService.listSkills().length;
  console.log(`\nMotionFoundry Skills Library ready — ${total} registered skills.`);
}

main().catch((err) => {
  console.error('Skill installation failed:', err.message);
  process.exit(1);
});
