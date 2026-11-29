const fs = require('fs');
const path = require('path');
const https = require('https');
const tls = require('tls');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { StorageError, sanitizeSegment } = require('./storage');

/**
 * Build a TLS agent that trusts both Node's bundled root CAs and the OS system CA bundle
 * (/etc/ssl/certs/ca-certificates.crt) so enterprise/container TLS proxies verify cleanly
 * without ever disabling certificate verification.
 */
function createSystemCaAgent() {
  const caList = [...tls.rootCertificates];
  const sysBundle = '/etc/ssl/certs/ca-certificates.crt';
  if (fs.existsSync(sysBundle)) {
    try {
      const pem = fs.readFileSync(sysBundle, 'utf8');
      const certs = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g);
      if (certs && certs.length > 0) {
        caList.push(...certs);
      }
    } catch {
      // Fallback to default Node root CAs
    }
  }
  return new https.Agent({ ca: caList, keepAlive: false });
}

const HTTPS_AGENT = createSystemCaAgent();

const VALID_SKILL_TYPES = new Set([
  'github-repo',
  'agent-skill',
  'video-workflow',
  'motion-template',
  'animation-tool',
  'documentation',
  'production-instructions'
]);

const VALID_STATUSES = new Set([
  'inspected',
  'ready',
  'manual-setup-required',
  'archived',
  'error'
]);

function slugify(input) {
  const slug = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (!slug || slug === '.' || slug === '..') {
    throw new StorageError('Unable to derive a valid folder name from skill name.', 400, 'INVALID_SKILL_NAME');
  }
  return sanitizeSegment(slug);
}

function parseGitHubSource(rawInput) {
  const input = String(rawInput || '').trim();
  if (!input) {
    throw new StorageError('GitHub repository URL or owner/repo is required.', 400, 'INVALID_GITHUB_URL');
  }

  let owner = '';
  let repo = '';
  let ref = '';

  // Match owner/repo shorthand
  const shortMatch = input.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:#([A-Za-z0-9_./-]+))?$/);
  if (shortMatch && !input.includes('://')) {
    owner = shortMatch[1];
    repo = shortMatch[2];
    ref = shortMatch[3] || '';
  } else {
    let parsed;
    try {
      parsed = new URL(input);
    } catch {
      throw new StorageError('Invalid URL format. Expected https://github.com/owner/repo.', 400, 'INVALID_GITHUB_URL');
    }
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
      throw new StorageError('Only https://github.com repositories are allowed.', 400, 'UNSUPPORTED_GIT_HOST');
    }
    const parts = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length < 2) {
      throw new StorageError('GitHub URL must include owner and repository name.', 400, 'INVALID_GITHUB_URL');
    }
    owner = parts[0];
    repo = parts[1].replace(/\.git$/i, '');
    if (parts[2] === 'tree' && parts[3]) {
      ref = parts.slice(3).join('/');
    }
  }

  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new StorageError('Invalid GitHub owner or repository characters.', 400, 'INVALID_GITHUB_URL');
  }

  return {
    owner,
    repo,
    ref,
    fullName: `${owner}/${repo}`,
    repoUrl: `https://github.com/${owner}/${repo}`
  };
}

function httpsDownloadToFile(url, destFile, maxBytes = 900 * 1024 * 1024, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return reject(new StorageError('Invalid download URL.', 400, 'INVALID_URL'));
    }

    const allowedHosts = new Set(['github.com', 'codeload.github.com', 'api.github.com']);
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
      return reject(
        new StorageError(`Outbound download blocked for host: ${parsed.hostname}`, 403, 'HOST_NOT_ALLOWED')
      );
    }

    const req = https.get(
      url,
      {
        agent: HTTPS_AGENT,
        headers: {
          'User-Agent': 'MotionFoundry/1.0 (Local Creative Workspace)',
          Accept: 'application/vnd.github+json, application/octet-stream, */*'
        },
        timeout: 90000
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            return reject(new StorageError('Too many redirects while downloading repository.', 502, 'REDIRECT_LOOP'));
          }
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(httpsDownloadToFile(nextUrl, destFile, maxBytes, redirectsLeft - 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(
            new StorageError(
              `GitHub returned HTTP ${res.statusCode}. Check that the repository exists and is public.`,
              res.statusCode === 404 ? 404 : 502,
              'GITHUB_FETCH_FAILED'
            )
          );
        }

        const out = fs.createWriteStream(destFile);
        let received = 0;
        let failed = false;

        res.on('data', (chunk) => {
          received += chunk.length;
          if (received > maxBytes && !failed) {
            failed = true;
            req.destroy();
            out.destroy();
            try {
              if (fs.existsSync(destFile)) fs.unlinkSync(destFile);
            } catch {}
            reject(new StorageError('Repository archive exceeds maximum allowed size.', 413, 'ARCHIVE_TOO_LARGE'));
          }
        });

        res.pipe(out);

        out.on('finish', () => {
          if (!failed) resolve({ bytes: received });
        });
        out.on('error', (err) => {
          if (!failed) {
            failed = true;
            reject(new StorageError(`Disk error saving archive: ${err.message}`, 500, 'DISK_ERROR'));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new StorageError('Timed out connecting to GitHub.', 504, 'GITHUB_TIMEOUT'));
    });

    req.on('error', (err) => {
      reject(new StorageError(`Network error reaching GitHub: ${err.message}`, 502, 'NETWORK_ERROR'));
    });
  });
}

function httpsGetJson(url) {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        agent: HTTPS_AGENT,
        headers: {
          'User-Agent': 'MotionFoundry/1.0',
          Accept: 'application/vnd.github+json'
        },
        timeout: 10000
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return resolve(null);
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

function execFilePromise(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 50 * 1024 * 1024, timeout: 180000, ...opts }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr || err.message));
      }
      resolve({ stdout, stderr });
    });
  });
}

/**
 * Safely inspect archive paths before extracting so zip-slip / tar-slip is impossible.
 */
async function safeExtractArchive(archivePath, destDir) {
  const lower = archivePath.toLowerCase();
  fs.mkdirSync(destDir, { recursive: true });

  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
    const { stdout } = await execFilePromise('tar', ['-tzf', archivePath]);
    const entries = stdout.split(/\r?\n/).filter(Boolean);
    for (const entry of entries) {
      if (entry.startsWith('/') || entry.split('/').includes('..')) {
        throw new StorageError('Archive contains unsafe path traversal entries.', 400, 'UNSAFE_ARCHIVE');
      }
    }
    // Extract into temp staging directory first, strip single top-level folder if GitHub tarball
    const stageDir = `${destDir}__stage_${crypto.randomBytes(4).toString('hex')}`;
    fs.mkdirSync(stageDir, { recursive: true });
    try {
      await execFilePromise('tar', ['-xzf', archivePath, '--no-same-owner', '--no-same-permissions', '-C', stageDir]);
      flattenOrMoveStaged(stageDir, destDir);
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true });
    }
    return;
  }

  if (lower.endsWith('.zip')) {
    const { stdout } = await execFilePromise('unzip', ['-Z1', archivePath]);
    const entries = stdout.split(/\r?\n/).filter(Boolean);
    for (const entry of entries) {
      if (entry.startsWith('/') || entry.replace(/\\/g, '/').split('/').includes('..')) {
        throw new StorageError('ZIP archive contains unsafe path traversal entries.', 400, 'UNSAFE_ARCHIVE');
      }
    }
    const stageDir = `${destDir}__stage_${crypto.randomBytes(4).toString('hex')}`;
    fs.mkdirSync(stageDir, { recursive: true });
    try {
      await execFilePromise('unzip', ['-q', archivePath, '-d', stageDir]);
      flattenOrMoveStaged(stageDir, destDir);
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true });
    }
    return;
  }

  throw new StorageError('Unsupported archive format. Supported: .zip, .tar.gz, .tgz', 400, 'UNSUPPORTED_ARCHIVE');
}

function flattenOrMoveStaged(stageDir, destDir) {
  // Remove any symlinks extracted from untrusted archives
  stripSymlinksRecursive(stageDir);

  const topEntries = fs.readdirSync(stageDir);
  let sourceRoot = stageDir;
  if (topEntries.length === 1) {
    const single = path.join(stageDir, topEntries[0]);
    if (fs.statSync(single).isDirectory()) {
      sourceRoot = single;
    }
  }
  for (const item of fs.readdirSync(sourceRoot)) {
    const src = path.join(sourceRoot, item);
    const dst = path.join(destDir, item);
    fs.cpSync(src, dst, { recursive: true });
  }
}

function stripSymlinksRecursive(dir) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const lstat = fs.lstatSync(full);
    if (lstat.isSymbolicLink()) {
      fs.unlinkSync(full);
    } else if (lstat.isDirectory()) {
      stripSymlinksRecursive(full);
    }
  }
}

/**
 * Passively inspect an imported skill folder without ever executing scripts.
 * Detects manifest files, dependencies, license, documentation, and executable scripts.
 */
function inspectSkillDirectory(skillDirAbs) {
  const report = {
    detectedDescription: '',
    license: 'Not specified',
    dependencies: [],
    runtimes: [],
    scriptsFound: [],
    documentationFiles: [],
    entryFiles: [],
    fileCount: 0,
    totalBytes: 0,
    notes: []
  };

  const depSet = new Set();
  const runtimeSet = new Set();

  const walk = (dir, relPrefix = '', depth = 0) => {
    if (depth > 6) return;
    let items;
    try {
      items = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of items) {
      if (name === '.git' || name === 'node_modules' || name === '__pycache__') continue;
      const full = path.join(dir, name);
      const rel = relPrefix ? `${relPrefix}/${name}` : name;
      let st;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;

      if (st.isDirectory()) {
        walk(full, rel, depth + 1);
        continue;
      }

      report.fileCount += 1;
      report.totalBytes += st.size;
      const lower = name.toLowerCase();

      if (/\.(sh|bash|bat|ps1|command|mjs|cjs)$/i.test(lower) || lower === 'makefile' || lower === 'dockerfile') {
        report.scriptsFound.push(rel);
      } else if (/\.(py|js|ts)$/i.test(lower) && /(?:^|\/)scripts\//i.test(rel)) {
        report.scriptsFound.push(rel);
      }
      if (/\.(mjs|cjs)$/i.test(lower)) {
        runtimeSet.add('Node.js');
      }
      if (lower.endsWith('.py')) {
        runtimeSet.add('Python');
      }
      if (/\.(md|txt|rst)$/i.test(lower)) {
        report.documentationFiles.push(rel);
      }
      if (['skill.md', 'agent.md', 'agents.md', 'workflow.json', 'template.json'].includes(lower)) {
        report.entryFiles.push(rel);
      }
      if (/\.(aep|prproj|blend|lottie|ffpreset)$/i.test(lower)) {
        runtimeSet.add(`Creative Host (${path.extname(lower).slice(1).toUpperCase()})`);
      }

      // Metadata inspection (passive text/JSON/TOML parsing only)
      if (depth <= 2 && st.size < 512 * 1024) {
        if (lower === 'package.json') {
          runtimeSet.add('Node.js');
          try {
            const pkg = JSON.parse(fs.readFileSync(full, 'utf8'));
            if (pkg.description && !report.detectedDescription && depth === 0) {
              report.detectedDescription = String(pkg.description).trim();
            }
            if (pkg.license && report.license === 'Not specified') {
              report.license = typeof pkg.license === 'string' ? pkg.license : JSON.stringify(pkg.license);
            }
            if (pkg.engines && pkg.engines.node) {
              runtimeSet.add(`Node ${pkg.engines.node}`);
            }
            const allDeps = {
              ...(pkg.dependencies || {}),
              ...(pkg.devDependencies || {}),
              ...(pkg.peerDependencies || {})
            };
            for (const [depName, ver] of Object.entries(allDeps)) {
              depSet.add(`npm:${depName}@${ver}`);
            }
            if (pkg.scripts && Object.keys(pkg.scripts).length > 0) {
              report.notes.push(
                `Contains npm scripts in ${rel} (${Object.keys(pkg.scripts).join(', ')}) — not executed automatically.`
              );
            }
          } catch {}
        } else if (lower === 'cargo.toml') {
          runtimeSet.add('Rust / Cargo');
          try {
            const cargoTxt = fs.readFileSync(full, 'utf8');
            const licMatch = cargoTxt.match(/^\s*license\s*=\s*"([^"]+)"/m);
            if (licMatch && report.license === 'Not specified') report.license = licMatch[1];
            const depsSection = cargoTxt.split(/\[dependencies\]/i)[1];
            if (depsSection) {
              const sectionBody = depsSection.split(/\n\[/)[0];
              for (const line of sectionBody.split(/\r?\n/)) {
                const m = line.match(/^\s*([A-Za-z0-9_-]+)\s*=/);
                if (m) depSet.add(`crate:${m[1]}`);
              }
            }
          } catch {}
        } else if (lower === 'requirements.txt') {
          runtimeSet.add('Python');
          try {
            const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
            for (const line of lines) {
              const cleaned = line.split('#')[0].trim();
              if (cleaned && !cleaned.startsWith('-')) {
                depSet.add(`pip:${cleaned}`);
              }
            }
          } catch {}
        } else if (lower === 'pyproject.toml') {
          runtimeSet.add('Python');
          try {
            const txt = fs.readFileSync(full, 'utf8');
            const descMatch = txt.match(/description\s*=\s*"([^"]+)"/);
            if (descMatch && !report.detectedDescription) report.detectedDescription = descMatch[1];
            const licMatch = txt.match(/license\s*=\s*(?:\{\s*text\s*=\s*)?"([^"]+)"/);
            if (licMatch && report.license === 'Not specified') report.license = licMatch[1];
            const reqPy = txt.match(/requires-python\s*=\s*"([^"]+)"/);
            if (reqPy) runtimeSet.add(`Python ${reqPy[1]}`);
          } catch {}
        } else if (/^(license|licence|copying)(\.[a-z0-9]+)?$/i.test(lower) && depth === 0) {
          try {
            const head = fs.readFileSync(full, 'utf8').slice(0, 2000);
            const detected = detectLicenseName(head);
            if (report.license === 'Not specified') {
              report.license = detected || `See ${rel}`;
            }
          } catch {}
        } else if (lower === 'readme.md' || lower === 'skill.md') {
          try {
            const md = fs.readFileSync(full, 'utf8');
            if (!report.detectedDescription && depth <= 1) {
              report.detectedDescription = extractMarkdownSummary(md);
            }
            if (depth === 0 && report.license === 'Not specified') {
              const readmeLic = detectLicenseName(md);
              if (readmeLic) report.license = readmeLic;
            }
          } catch {}
        }
      }
    }
  };

  walk(skillDirAbs);

  report.dependencies = Array.from(depSet).slice(0, 60);
  report.runtimes = Array.from(runtimeSet);

  if (report.scriptsFound.length > 0) {
    report.notes.push(
      `Detected ${report.scriptsFound.length} script/build file(s). Automatic execution is disabled by safety policy.`
    );
  }
  if (report.dependencies.length > 0) {
    report.notes.push(
      `External dependencies listed (${report.dependencies.length}). Review before manual environment setup.`
    );
  }
  if (report.notes.length === 0) {
    report.notes.push('Static skill/documentation bundle — no executable setup scripts detected.');
  }

  return report;
}

function detectLicenseName(text) {
  if (/MIT License|Permission is hereby granted, free of charge/i.test(text)) return 'MIT';
  if (/Apache License[\s\S]{0,120}2\.0|licensed under the Apache License 2\.0/i.test(text)) return 'Apache-2.0';
  if (/GNU GENERAL PUBLIC LICENSE[\s\S]*Version 3/i.test(text)) return 'GPL-3.0';
  if (/GNU GENERAL PUBLIC LICENSE[\s\S]*Version 2/i.test(text)) return 'GPL-2.0';
  if (/BSD 3-Clause|Redistribution and use in source and binary forms/i.test(text)) return 'BSD';
  if (/Mozilla Public License Version 2\.0/i.test(text)) return 'MPL-2.0';
  if (/Creative Commons/i.test(text)) return 'Creative Commons';
  if (/The Unlicense/i.test(text)) return 'Unlicense';
  return '';
}

function extractMarkdownSummary(md) {
  // Strip YAML frontmatter if present (common in SKILL.md)
  let body = md;
  if (body.startsWith('---')) {
    const endIdx = body.indexOf('\n---', 3);
    if (endIdx !== -1) {
      const frontmatter = body.slice(3, endIdx);
      const blockMatch = frontmatter.match(/^description:\s*[>|][-+]?\s*\r?\n((?:[ \t]+[^\r\n]+\r?\n?)+)/im);
      if (blockMatch) {
        const joined = blockMatch[1]
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .join(' ');
        if (joined) return joined.slice(0, 260);
      }
      const inlineMatch = frontmatter.match(/^description:\s*["']?([^\r\n|>][^"'\r\n]*)["']?/im);
      if (inlineMatch) return inlineMatch[1].trim().slice(0, 260);
      body = body.slice(endIdx + 4);
    }
  }
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (
      !t ||
      t.startsWith('#') ||
      t.startsWith('<') ||
      t.startsWith('![') ||
      t.startsWith('[!') ||
      t.startsWith('```') ||
      t.startsWith('>')
    ) {
      continue;
    }
    return t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 260);
  }
  return '';
}

function extractSkillFrontmatterName(md) {
  if (!md || !md.startsWith('---')) return '';
  const endIdx = md.indexOf('\n---', 3);
  if (endIdx === -1) return '';
  const fm = md.slice(3, endIdx);
  const m = fm.match(/^name:\s*["']?([^\r\n"']+)["']?/im);
  return m ? m[1].trim() : '';
}

function inferSkillCategory(skillFolderName, descriptionText) {
  const hay = `${skillFolderName} ${descriptionText}`.toLowerCase();
  if (
    /edit-video|cut-silence|cut-mistake|short-form|video-storytelling|video-downloader|youtube-transcript|remotion|make-a-video|website-to-hyperframes|media-processing|video workflow/.test(
      hay
    )
  ) {
    return 'video-workflow';
  }
  if (/style-library|motion-showreel|hyperframes-video-beats|canvas-design|theme-factory|brand-guidelines|ui-styling|design|slides/.test(hay)) {
    return 'motion-template';
  }
  if (/gsap|hyperframes|shader|threejs|slack-gif-creator|image-enhancer|ai-artist|ai-multimodal/.test(hay)) {
    return 'animation-tool';
  }
  if (/docs|docx|pdf|pptx|xlsx|mintlify|changelog|article-extractor|llms|markdown-novel/.test(hay)) {
    return 'documentation';
  }
  if (/playbook|guidelines|best-practices|review|security|test-driven/.test(hay)) {
    return 'production-instructions';
  }
  return 'agent-skill';
}

function findSkillMdFile(dirAbs) {
  for (const fname of ['SKILL.md', 'skill.md']) {
    const p = path.join(dirAbs, fname);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function findNestedSkillDirectories(rootDirAbs) {
  const discovered = [];
  const candidateRoots = [
    { dir: path.join(rootDirAbs, '.claude', 'skills'), depth: 2 },
    { dir: path.join(rootDirAbs, '.opencode', 'skills'), depth: 2 },
    { dir: path.join(rootDirAbs, '.agents', 'skills'), depth: 2 },
    { dir: path.join(rootDirAbs, 'skills'), depth: 2 },
    { dir: path.join(rootDirAbs, 'packages', 'skills', 'skills'), depth: 2 },
    { dir: path.join(rootDirAbs, 'plugins'), depth: 3 },
    { dir: path.join(rootDirAbs, 'registry', 'blocks'), depth: 2 },
    { dir: path.join(rootDirAbs, 'vendor'), depth: 4 },
    { dir: rootDirAbs, depth: 2 }
  ];

  const seenReal = new Set();
  const seenSkillSlug = new Set();
  const skipDirs = new Set([
    'node_modules',
    'video-projects',
    'src-tauri',
    'fixtures',
    'test',
    'tests',
    '__tests__'
  ]);

  const scanContainer = (containerDir, maxDepth = 2, depth = 0) => {
    if (!fs.existsSync(containerDir) || depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(containerDir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.startsWith('.') || skipDirs.has(entry)) {
        continue;
      }
      const full = path.join(containerDir, entry);
      let st;
      try {
        st = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (!st.isDirectory() || st.isSymbolicLink()) continue;

      const skillMdPath = findSkillMdFile(full);
      if (skillMdPath && full !== rootDirAbs) {
        const real = fs.realpathSync(full);
        const relFromRoot = path.relative(rootDirAbs, full).split(path.sep).join('/');
        const dedupKey = path.basename(full).toLowerCase();
        if (!seenReal.has(real) && !seenSkillSlug.has(dedupKey)) {
          seenReal.add(real);
          seenSkillSlug.add(dedupKey);
          discovered.push({ absPath: full, relPath: relFromRoot, slug: path.basename(full), skillMdPath });
        }
      } else if (depth < maxDepth) {
        scanContainer(full, maxDepth, depth + 1);
      }
    }
  };

  for (const c of candidateRoots) {
    if (fs.existsSync(c.dir)) {
      scanContainer(c.dir, c.depth, 0);
    }
  }

  return discovered;
}

class SkillsService {
  constructor(config, storage) {
    this.config = config;
    this.storage = storage;
  }

  readRegistry() {
    try {
      const raw = fs.readFileSync(this.config.paths.skillsRegistry, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.skills) ? parsed : { skills: [] };
    } catch {
      return { skills: [] };
    }
  }

  writeRegistry(registry) {
    fs.writeFileSync(this.config.paths.skillsRegistry, JSON.stringify(registry, null, 2));
  }

  listSkills() {
    const reg = this.readRegistry();
    // Enrich with folder existence check
    return reg.skills.map((skill) => {
      const absFolder = path.join(this.config.paths.skills, skill.folderName);
      const exists = fs.existsSync(absFolder);
      return {
        ...skill,
        folderPath: `skills/${skill.folderName}`,
        folderExists: exists,
        installationStatus: exists ? skill.installationStatus : 'missing-folder'
      };
    });
  }

  getSkill(id) {
    const skill = this.listSkills().find((s) => s.id === id);
    if (!skill) {
      throw new StorageError('Skill record not found.', 404, 'SKILL_NOT_FOUND');
    }
    const absFolder = path.join(this.config.paths.skills, skill.folderName);
    let files = [];
    if (fs.existsSync(absFolder)) {
      files = this.storage.listDirectory(`skills/${skill.folderName}`).items;
    }
    let requirementsDoc = '';
    const reqDocPath = path.join(absFolder, 'REQUIREMENTS_INSPECTION.md');
    if (fs.existsSync(reqDocPath)) {
      requirementsDoc = fs.readFileSync(reqDocPath, 'utf8');
    }
    return { ...skill, files, requirementsDoc };
  }

  allocateSkillFolder(preferredSlug) {
    const base = slugify(preferredSlug);
    let folderName = base;
    let counter = 2;
    while (fs.existsSync(path.join(this.config.paths.skills, folderName))) {
      folderName = `${base}-${counter}`;
      counter += 1;
    }
    const absDir = path.join(this.config.paths.skills, folderName);
    fs.mkdirSync(absDir, { recursive: true });
    return { folderName, absDir };
  }

  writeInspectionMarkdown(absDir, record, inspection) {
    const lines = [
      `# Skill Inspection Report: ${record.name}`,
      '',
      `> **Safety Notice:** MotionFoundry never executes downloaded or imported scripts automatically. Review all files and dependencies below before running any external code.`,
      '',
      '## Registry Metadata',
      `- **Skill Name:** ${record.name}`,
      `- **Category:** ${record.category}`,
      `- **Original GitHub Repository:** ${record.githubRepo || 'N/A (Local / Custom Skill)'}`,
      `- **Source URL:** ${record.sourceUrl || 'Local Workspace'}`,
      `- **Installation Date:** ${record.installedAt}`,
      `- **Licence:** ${record.license}`,
      `- **Installation Status:** ${record.installationStatus}`,
      '',
      '## Detected Requirements & Environment',
      `- **Detected Runtimes / Hosts:** ${inspection.runtimes.length ? inspection.runtimes.join(', ') : 'None required (static/declarative)'}`,
      `- **Total Inspected Files:** ${inspection.fileCount}`,
      '',
      '### Dependencies',
      ...(inspection.dependencies.length
        ? inspection.dependencies.map((d) => `- \`${d}\``)
        : ['- No external package manifests (`package.json`, `requirements.txt`, `pyproject.toml`) detected.']),
      '',
      '### Unexecuted Scripts & Build Files',
      ...(inspection.scriptsFound.length
        ? inspection.scriptsFound.map((s) => `- \`${s}\` *(not executed)*`)
        : ['- No shell or build scripts found.']),
      '',
      '### Inspection Notes',
      ...inspection.notes.map((n) => `- ${n}`),
      ''
    ];
    fs.writeFileSync(path.join(absDir, 'REQUIREMENTS_INSPECTION.md'), lines.join('\n'));
  }

  createManualSkill(payload) {
    const name = String(payload.name || '').trim();
    if (!name) {
      throw new StorageError('Skill name is required.', 400, 'INVALID_SKILL_NAME');
    }
    const category = VALID_SKILL_TYPES.has(payload.category) ? payload.category : 'agent-skill';
    const { folderName, absDir } = this.allocateSkillFolder(name);

    const instructionsContent = String(payload.instructions || '').trim();
    const skillMd = [
      `# ${name}`,
      '',
      payload.description ? `${String(payload.description).trim()}\n` : '',
      '## Category',
      category,
      '',
      '## Instructions & Workflow',
      instructionsContent || 'Add prompts, step-by-step workflows, templates, or asset references inside this skill folder.',
      ''
    ].join('\n');

    fs.writeFileSync(path.join(absDir, 'SKILL.md'), skillMd);

    const inspection = inspectSkillDirectory(absDir);
    const manualDeps = Array.isArray(payload.dependencies)
      ? payload.dependencies.map((d) => String(d).trim()).filter(Boolean)
      : String(payload.dependencies || '')
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean);

    const mergedDeps = Array.from(new Set([...manualDeps, ...inspection.dependencies]));
    const status = mergedDeps.length > 0 ? 'manual-setup-required' : 'ready';

    const record = {
      id: `skill-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      folderName,
      category,
      description: String(payload.description || inspection.detectedDescription || 'Custom creative skill').trim(),
      githubRepo: String(payload.githubRepo || '').trim(),
      sourceUrl: String(payload.sourceUrl || '').trim(),
      installedAt: new Date().toISOString(),
      license: String(payload.license || inspection.license || 'Custom / Internal').trim(),
      dependencies: mergedDeps,
      runtimes: inspection.runtimes,
      scriptsFound: inspection.scriptsFound,
      notes: inspection.notes,
      installationStatus: VALID_STATUSES.has(payload.installationStatus) ? payload.installationStatus : status
    };

    this.writeInspectionMarkdown(absDir, record, { ...inspection, dependencies: mergedDeps });

    const reg = this.readRegistry();
    reg.skills.unshift(record);
    this.writeRegistry(reg);
    return this.getSkill(record.id);
  }

  async populateGitHubSubmodules(absDir) {
    const gitmodulesPath = path.join(absDir, '.gitmodules');
    if (!fs.existsSync(gitmodulesPath)) return 0;
    const text = fs.readFileSync(gitmodulesPath, 'utf8');
    const blocks = text.split(/\[submodule\s+"[^"]+"\]/i).slice(1);
    let hydrated = 0;

    for (const block of blocks) {
      const pathMatch = block.match(/^\s*path\s*=\s*([^\r\n]+)/m);
      const urlMatch = block.match(/^\s*url\s*=\s*([^\r\n]+)/m);
      if (!pathMatch || !urlMatch) continue;

      const subRel = pathMatch[1].trim().replace(/^\/+|\/+$/g, '');
      const subUrl = urlMatch[1].trim();
      if (subRel.includes('..') || path.isAbsolute(subRel)) continue;

      let parsedSub;
      try {
        parsedSub = parseGitHubSource(subUrl);
      } catch {
        continue; // Skip non-GitHub submodules cleanly
      }

      const subDest = path.resolve(absDir, subRel);
      if (!subDest.startsWith(absDir + path.sep)) continue;

      // Skip if already populated with files
      if (fs.existsSync(subDest) && fs.readdirSync(subDest).length > 0) continue;

      const tempSubTar = path.join(
        this.config.paths.temp,
        `sub-${parsedSub.owner}-${parsedSub.repo}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.tar.gz`
      );
      try {
        await httpsDownloadToFile(
          `https://codeload.github.com/${parsedSub.owner}/${parsedSub.repo}/legacy.tar.gz/HEAD`,
          tempSubTar
        );
        await safeExtractArchive(tempSubTar, subDest);
        hydrated += 1;
      } catch {
        // Best-effort per submodule
      } finally {
        try {
          if (fs.existsSync(tempSubTar)) fs.unlinkSync(tempSubTar);
        } catch {}
      }
    }
    return hydrated;
  }

  async importFromGitHub(payload) {
    const parsed = parseGitHubSource(payload.repoUrl || payload.githubRepo || '');
    const category = VALID_SKILL_TYPES.has(payload.category) ? payload.category : 'github-repo';
    const preferredName = String(payload.name || parsed.repo).trim();

    // Query GitHub API metadata passively (best-effort)
    const metaJson = await httpsGetJson(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`);
    const refToDownload = String(payload.branch || parsed.ref || (metaJson && metaJson.default_branch) || 'HEAD').trim();

    const tempTar = path.join(
      this.config.paths.temp,
      `gh-${parsed.owner}-${parsed.repo}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.tar.gz`
    );

    const tarballUrl =
      refToDownload === 'HEAD'
        ? `https://codeload.github.com/${parsed.owner}/${parsed.repo}/legacy.tar.gz/HEAD`
        : `https://codeload.github.com/${parsed.owner}/${parsed.repo}/tar.gz/${encodeURIComponent(refToDownload)}`;

    const { folderName, absDir } = this.allocateSkillFolder(preferredName);

    try {
      await httpsDownloadToFile(tarballUrl, tempTar);
      await safeExtractArchive(tempTar, absDir);
      if (payload.hydrateSubmodules !== false) {
        await this.populateGitHubSubmodules(absDir);
      }
    } catch (err) {
      fs.rmSync(absDir, { recursive: true, force: true });
      throw err;
    } finally {
      try {
        if (fs.existsSync(tempTar)) fs.unlinkSync(tempTar);
      } catch {}
    }

    const inspection = inspectSkillDirectory(absDir);
    const apiLicense =
      metaJson && metaJson.license && metaJson.license.spdx_id && metaJson.license.spdx_id !== 'NOASSERTION'
        ? metaJson.license.spdx_id
        : '';

    const status =
      inspection.dependencies.length > 0 || inspection.scriptsFound.length > 0 ? 'inspected' : 'ready';

    const record = {
      id: `skill-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: preferredName,
      folderName,
      category,
      description: String(
        payload.description ||
          (metaJson && metaJson.description) ||
          inspection.detectedDescription ||
          `Imported from GitHub (${parsed.fullName})`
      ).trim(),
      githubRepo: parsed.fullName,
      sourceUrl: parsed.repoUrl,
      installedAt: new Date().toISOString(),
      license: String(payload.license || apiLicense || inspection.license || 'Not specified').trim(),
      dependencies: inspection.dependencies,
      runtimes: inspection.runtimes,
      scriptsFound: inspection.scriptsFound,
      notes: inspection.notes,
      installationStatus: status
    };

    this.writeInspectionMarkdown(absDir, record, inspection);

    const reg = this.readRegistry();
    reg.skills.unshift(record);
    this.writeRegistry(reg);

    let extractedSkills = [];
    if (payload.extractNestedSkills) {
      extractedSkills = this.extractChildSkillsFromRepo(record.id, {
        folderPrefix: payload.skillPrefix || parsed.repo
      });
    }

    const fullSkill = this.getSkill(record.id);
    return extractedSkills.length > 0 ? { ...fullSkill, extractedCount: extractedSkills.length } : fullSkill;
  }

  /**
   * Unpacks every nested SKILL.md skill inside an imported repository folder into its own
   * standalone folder in `storage/skills/<prefix>--<skill-slug>/` and registers each in the
   * Skills Registry without executing any scripts.
   */
  extractChildSkillsFromRepo(parentSkillId, { folderPrefix = '' } = {}) {
    const reg = this.readRegistry();
    const parent = reg.skills.find((s) => s.id === parentSkillId);
    if (!parent) {
      throw new StorageError('Parent repository skill not found.', 404, 'SKILL_NOT_FOUND');
    }

    const parentAbs = path.join(this.config.paths.skills, parent.folderName);
    if (!fs.existsSync(parentAbs)) {
      throw new StorageError('Parent repository folder does not exist on disk.', 404, 'SKILL_FOLDER_MISSING');
    }

    const nested = findNestedSkillDirectories(parentAbs);
    const prefix = slugify(folderPrefix || parent.folderName);
    const createdRecords = [];

    for (const item of nested) {
      const targetFolderSlug = slugify(`${prefix}--${item.slug}`);
      const existing = reg.skills.find(
        (s) => s.folderName === targetFolderSlug || (s.githubRepo === parent.githubRepo && s.sourceSubpath === item.relPath)
      );
      if (existing) {
        continue;
      }

      const { folderName, absDir } = this.allocateSkillFolder(targetFolderSlug);
      fs.cpSync(item.absPath, absDir, { recursive: true });
      stripSymlinksRecursive(absDir);

      let frontmatterName = '';
      let mdSummary = '';
      const skillMdPath = findSkillMdFile(absDir);
      if (skillMdPath) {
        try {
          const mdText = fs.readFileSync(skillMdPath, 'utf8');
          frontmatterName = extractSkillFrontmatterName(mdText);
          mdSummary = extractMarkdownSummary(mdText);
        } catch {}
      }

      const inspection = inspectSkillDirectory(absDir);
      const displayName = frontmatterName || item.slug;
      const description =
        mdSummary ||
        inspection.detectedDescription ||
        `Skill extracted from ${parent.githubRepo || parent.name} (${item.relPath})`;

      const category = inferSkillCategory(item.slug, `${displayName} ${description}`);
      const license =
        inspection.license && inspection.license !== 'Not specified'
          ? inspection.license
          : parent.license || 'Not specified';

      const status =
        inspection.dependencies.length > 0 || inspection.scriptsFound.length > 0 ? 'inspected' : 'ready';

      const sourceUrl = parent.sourceUrl
        ? `${parent.sourceUrl.replace(/\/+$/, '')}/tree/HEAD/${item.relPath}`
        : `skills/${parent.folderName}/${item.relPath}`;

      const childRecord = {
        id: `skill-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        name: displayName,
        folderName,
        category,
        description,
        githubRepo: parent.githubRepo || '',
        sourceUrl,
        sourceSubpath: item.relPath,
        parentRepoSkillId: parent.id,
        installedAt: new Date().toISOString(),
        license,
        dependencies: inspection.dependencies,
        runtimes: inspection.runtimes,
        scriptsFound: inspection.scriptsFound,
        notes: inspection.notes,
        installationStatus: status
      };

      this.writeInspectionMarkdown(absDir, childRecord, inspection);
      createdRecords.push(childRecord);
    }

    if (createdRecords.length > 0) {
      reg.skills.push(...createdRecords);
      this.writeRegistry(reg);
    }

    return createdRecords;
  }

  async importFromArchiveFile(tempArchivePath, originalFilename, fields = {}) {
    const baseName = originalFilename.replace(/\.(tar\.gz|tgz|zip)$/i, '');
    const name = String(fields.name || baseName || 'Imported Skill').trim();
    const category = VALID_SKILL_TYPES.has(fields.category) ? fields.category : 'agent-skill';
    const { folderName, absDir } = this.allocateSkillFolder(name);

    // Ensure tempArchivePath has proper extension so safeExtractArchive knows how to unpack
    const lowerOrig = originalFilename.toLowerCase();
    let ext = '';
    if (lowerOrig.endsWith('.tar.gz')) ext = '.tar.gz';
    else if (lowerOrig.endsWith('.tgz')) ext = '.tgz';
    else if (lowerOrig.endsWith('.zip')) ext = '.zip';
    else {
      fs.rmSync(absDir, { recursive: true, force: true });
      throw new StorageError('Skill archive must be .zip, .tar.gz, or .tgz.', 400, 'UNSUPPORTED_ARCHIVE');
    }

    const stagedArchive = `${tempArchivePath}${ext}`;
    fs.renameSync(tempArchivePath, stagedArchive);

    try {
      await safeExtractArchive(stagedArchive, absDir);
    } catch (err) {
      fs.rmSync(absDir, { recursive: true, force: true });
      throw err;
    } finally {
      try {
        if (fs.existsSync(stagedArchive)) fs.unlinkSync(stagedArchive);
      } catch {}
    }

    const inspection = inspectSkillDirectory(absDir);
    const status =
      inspection.dependencies.length > 0 || inspection.scriptsFound.length > 0 ? 'inspected' : 'ready';

    const record = {
      id: `skill-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      folderName,
      category,
      description: String(
        fields.description || inspection.detectedDescription || `Imported from archive ${originalFilename}`
      ).trim(),
      githubRepo: String(fields.githubRepo || '').trim(),
      sourceUrl: String(fields.sourceUrl || `upload:${originalFilename}`).trim(),
      installedAt: new Date().toISOString(),
      license: String(fields.license || inspection.license || 'Not specified').trim(),
      dependencies: inspection.dependencies,
      runtimes: inspection.runtimes,
      scriptsFound: inspection.scriptsFound,
      notes: inspection.notes,
      installationStatus: status
    };

    this.writeInspectionMarkdown(absDir, record, inspection);

    const reg = this.readRegistry();
    reg.skills.unshift(record);
    this.writeRegistry(reg);
    return this.getSkill(record.id);
  }

  reinspectSkill(id) {
    const reg = this.readRegistry();
    const idx = reg.skills.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new StorageError('Skill record not found.', 404, 'SKILL_NOT_FOUND');
    }
    const record = reg.skills[idx];
    const absDir = path.join(this.config.paths.skills, record.folderName);
    if (!fs.existsSync(absDir)) {
      throw new StorageError('Skill folder is missing on disk.', 404, 'SKILL_FOLDER_MISSING');
    }
    const inspection = inspectSkillDirectory(absDir);
    record.dependencies = inspection.dependencies;
    record.runtimes = inspection.runtimes;
    record.scriptsFound = inspection.scriptsFound;
    record.notes = inspection.notes;
    if (record.license === 'Not specified' && inspection.license !== 'Not specified') {
      record.license = inspection.license;
    }
    this.writeInspectionMarkdown(absDir, record, inspection);
    this.writeRegistry(reg);
    return this.getSkill(id);
  }

  updateSkill(id, patch) {
    const reg = this.readRegistry();
    const idx = reg.skills.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new StorageError('Skill record not found.', 404, 'SKILL_NOT_FOUND');
    }
    const record = reg.skills[idx];
    if (patch.name !== undefined && String(patch.name).trim()) {
      record.name = String(patch.name).trim();
    }
    if (patch.description !== undefined) {
      record.description = String(patch.description).trim();
    }
    if (patch.category !== undefined && VALID_SKILL_TYPES.has(patch.category)) {
      record.category = patch.category;
    }
    if (patch.license !== undefined) {
      record.license = String(patch.license).trim();
    }
    if (patch.githubRepo !== undefined) {
      record.githubRepo = String(patch.githubRepo).trim();
    }
    if (patch.sourceUrl !== undefined) {
      record.sourceUrl = String(patch.sourceUrl).trim();
    }
    if (patch.installationStatus !== undefined && VALID_STATUSES.has(patch.installationStatus)) {
      record.installationStatus = patch.installationStatus;
    }
    if (patch.dependencies !== undefined) {
      record.dependencies = Array.isArray(patch.dependencies)
        ? patch.dependencies.map((d) => String(d).trim()).filter(Boolean)
        : String(patch.dependencies)
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean);
    }
    this.writeRegistry(reg);
    return this.getSkill(id);
  }

  deleteSkill(id) {
    const reg = this.readRegistry();
    const idx = reg.skills.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new StorageError('Skill record not found.', 404, 'SKILL_NOT_FOUND');
    }
    const record = reg.skills[idx];
    const relFolder = `skills/${record.folderName}`;
    let trashInfo = null;
    const absDir = path.join(this.config.paths.skills, record.folderName);
    if (fs.existsSync(absDir)) {
      trashInfo = this.storage.deleteEntry(relFolder);
    }
    reg.skills.splice(idx, 1);
    this.writeRegistry(reg);
    return { removed: record.id, trash: trashInfo };
  }
}

module.exports = {
  SkillsService,
  parseGitHubSource,
  inspectSkillDirectory
};
