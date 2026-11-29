const path = require('path');
const fs = require('fs');

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed .env
  }
}

function createConfig(overrides = {}) {
  const repoRoot = path.resolve(__dirname, '..');
  loadDotEnv(path.join(repoRoot, '.env'));

  let localConfig = {};
  const localConfigPath = path.join(repoRoot, 'config.local.json');
  if (fs.existsSync(localConfigPath)) {
    try {
      localConfig = JSON.parse(fs.readFileSync(localConfigPath, 'utf8'));
    } catch {
      // Ignore malformed config.local.json
    }
  }

  const port = Number(overrides.port ?? process.env.PORT ?? localConfig.port ?? 3000);
  const host = String(overrides.host ?? process.env.HOST ?? localConfig.host ?? '0.0.0.0');

  const rawStorageRoot = overrides.storageRoot ?? process.env.STORAGE_ROOT ?? localConfig.storageRoot ?? path.join(repoRoot, 'storage');
  const storageRoot = path.resolve(repoRoot, rawStorageRoot);

  const maxUploadBytes = Number(
    overrides.maxUploadBytes ?? process.env.MAX_UPLOAD_BYTES ?? localConfig.maxUploadBytes ?? 500 * 1024 * 1024
  );

  const storageQuotaBytes = Number(
    overrides.storageQuotaBytes ?? process.env.STORAGE_QUOTA_BYTES ?? localConfig.storageQuotaBytes ?? 10 * 1024 * 1024 * 1024
  );

  const paths = {
    storageRoot,
    videos: path.resolve(storageRoot, overrides.videosDir ?? process.env.VIDEOS_DIR ?? 'videos'),
    videosUploads: path.resolve(storageRoot, 'videos', 'uploads'),
    videosGenerated: path.resolve(storageRoot, 'videos', 'generated'),
    audio: path.resolve(storageRoot, overrides.audioDir ?? process.env.AUDIO_DIR ?? 'audio'),
    images: path.resolve(storageRoot, overrides.imagesDir ?? process.env.IMAGES_DIR ?? 'images'),
    documents: path.resolve(storageRoot, overrides.documentsDir ?? process.env.DOCUMENTS_DIR ?? 'documents'),
    assets: path.resolve(storageRoot, overrides.assetsDir ?? process.env.ASSETS_DIR ?? 'assets'),
    assetsCharacters: path.resolve(storageRoot, 'assets', 'characters'),
    assetsTemplates: path.resolve(storageRoot, 'assets', 'templates'),
    assetsUploads: path.resolve(storageRoot, 'assets', 'uploads'),
    projects: path.resolve(storageRoot, overrides.projectsDir ?? process.env.PROJECTS_DIR ?? 'projects'),
    downloads: path.resolve(storageRoot, overrides.downloadsDir ?? process.env.DOWNLOADS_DIR ?? 'downloads'),
    downloadsTools: path.resolve(storageRoot, 'downloads', 'tools'),
    skills: path.resolve(storageRoot, overrides.skillsDir ?? process.env.SKILLS_DIR ?? 'skills'),
    temp: path.resolve(storageRoot, overrides.tempDir ?? process.env.TEMP_DIR ?? 'temp'),
    trash: path.resolve(storageRoot, '.trash'),
    backups: path.resolve(storageRoot, 'backups'),
    meta: path.resolve(storageRoot, '.meta'),
    skillsRegistry: path.resolve(storageRoot, '.meta', 'skills-registry.json'),
    trashRegistry: path.resolve(storageRoot, '.meta', 'trash-registry.json')
  };

  // Top-level user-browsable workspace roots
  const browsableRoots = [
    { key: 'videos', label: 'Videos', description: 'Uploaded footage and AI-generated renders', dir: paths.videos },
    { key: 'audio', label: 'Audio', description: 'Voiceovers, stems, sound effects and music', dir: paths.audio },
    { key: 'images', label: 'Images', description: 'Reference frames, textures, storyboards and stills', dir: paths.images },
    { key: 'documents', label: 'Documents', description: 'Scripts, prompts, production notes and docs', dir: paths.documents },
    { key: 'assets', label: 'Assets', description: 'Character rigs, motion templates and reusable media', dir: paths.assets },
    { key: 'projects', label: 'Projects', description: 'Active production timelines, scenes and experiments', dir: paths.projects },
    { key: 'skills', label: 'Skills Library', description: 'Imported AI skills, workflows and repositories', dir: paths.skills },
    { key: 'downloads', label: 'Downloads', description: 'Downloaded tools, archives and external packages', dir: paths.downloads }
  ];

  return {
    repoRoot,
    port,
    host,
    maxUploadBytes,
    storageQuotaBytes,
    paths,
    browsableRoots,
    publicDir: path.join(repoRoot, 'public')
  };
}

module.exports = { createConfig };
