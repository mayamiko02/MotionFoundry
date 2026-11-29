const fs = require('fs');
const os = require('os');
const path = require('path');
const tls = require('tls');
const https = require('https');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { StorageError } = require('../storage');

function buildHttpsAgent() {
  const certs = [...tls.rootCertificates];
  const sysCert = '/etc/ssl/certs/ca-certificates.crt';
  if (fs.existsSync(sysCert)) {
    certs.push(fs.readFileSync(sysCert, 'utf8'));
  }
  return new https.Agent({ ca: certs });
}

const HTTPS_AGENT = buildHttpsAgent();

function httpsJsonGet(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        agent: HTTPS_AGENT,
        headers: {
          'User-Agent': 'MotionFoundry-RepoManager/1.0',
          Accept: 'application/vnd.github+json'
        }
      },
      (res) => {
        if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return resolve(httpsJsonGet(res.headers.location));
        }
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new StorageError(`GitHub API HTTP ${res.statusCode}: ${body.slice(0, 200)}`, 502, 'GITHUB_API_ERROR'));
          }
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
  });
}

function classifyLicense(spdx) {
  const s = String(spdx || '').toUpperCase();
  if (['MIT', 'APACHE-2.0', 'BSD-2-CLAUSE', 'BSD-3-CLAUSE', 'ISC', '0BSD', 'UNLICENSE'].includes(s)) {
    return 'permissive';
  }
  if (s.startsWith('MPL') || s.startsWith('LGPL')) return 'weak-copyleft';
  if (s.startsWith('GPL') || s.startsWith('AGPL')) return 'strong-copyleft';
  return 'review-required';
}

class RepositoryManagerService {
  constructor(coreDb, config, storage, authService, legacySkillsService) {
    this.db = coreDb.db;
    this.config = config;
    this.storage = storage;
    this.auth = authService;
    this.legacySkills = legacySkillsService;
    this.vendorRoot = path.join(config.paths.storageRoot, 'downloads', 'vendor-repos');
    this.rollbackRoot = path.join(config.paths.storageRoot, 'downloads', 'vendor-rollbacks');
    fs.mkdirSync(this.vendorRoot, { recursive: true });
    fs.mkdirSync(this.rollbackRoot, { recursive: true });
    this.syncExistingRepositories();
  }

  syncExistingRepositories() {
    const count = this.db.prepare(`SELECT COUNT(*) AS c FROM repositories`).get().c;
    if (count > 0) return;

    const existingRepos = this.legacySkills.listSkills().filter((s) => s.category === 'github-repo' && s.githubRepo);
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO repositories (
        id, owner_repo, repo_url, name, description, languages_json,
        license, license_class, commit_sha, status, local_rel_path,
        provenance_json, security_review_json, installed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'installed', ?, ?, ?, ?, ?)
    `);

    for (const r of existingRepos) {
      const id = `repo_${crypto.randomBytes(6).toString('hex')}`;
      stmt.run(
        id,
        r.githubRepo,
        r.sourceUrl || `https://github.com/${r.githubRepo}`,
        r.name,
        r.description || '',
        JSON.stringify(r.dependencies || []),
        r.license || 'Unspecified',
        classifyLicense(r.license),
        'HEAD',
        r.folderPath,
        JSON.stringify({ importedVia: 'curated-skills-bootstrap', installedAt: r.installedAt }),
        JSON.stringify({ autoExecuteBlocked: true, symlinksStripped: true }),
        r.installedAt || now,
        now
      );
    }
  }

  async searchGitHub(query, perPage = 8) {
    if (!query || !String(query).trim()) {
      throw new StorageError('Search query is required.', 400, 'MISSING_QUERY');
    }
    const q = encodeURIComponent(String(query).trim());
    const data = await httpsJsonGet(`https://api.github.com/search/repositories?q=${q}&per_page=${Math.min(20, Number(perPage) || 8)}`);
    return (data.items || []).map((item) => ({
      ownerRepo: item.full_name,
      repoUrl: item.html_url,
      description: item.description || '',
      stars: item.stargazers_count,
      language: item.language,
      license: item.license?.spdx_id || 'Unspecified',
      licenseClass: classifyLicense(item.license?.spdx_id),
      updatedAt: item.updated_at
    }));
  }

  async inspectRemoteGitHub(ownerRepo) {
    const clean = String(ownerRepo || '')
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
      throw new StorageError('Valid owner/repo is required.', 400, 'INVALID_REPO');
    }

    const meta = await httpsJsonGet(`https://api.github.com/repos/${clean}`);
    let languages = {};
    let latestCommit = null;
    try {
      languages = await httpsJsonGet(`https://api.github.com/repos/${clean}/languages`);
    } catch {}
    try {
      const commits = await httpsJsonGet(`https://api.github.com/repos/${clean}/commits?per_page=1`);
      if (Array.isArray(commits) && commits[0]) latestCommit = commits[0].sha;
    } catch {}

    const spdx = meta.license?.spdx_id || 'Unspecified';
    return {
      ownerRepo: meta.full_name,
      repoUrl: meta.html_url,
      defaultBranch: meta.default_branch,
      description: meta.description || '',
      stars: meta.stargazers_count,
      languages: Object.keys(languages),
      license: spdx,
      licenseClass: classifyLicense(spdx),
      latestCommitSha: latestCommit,
      sizeKb: meta.size
    };
  }

  requestRepositoryInstall({ ownerRepo, repoUrl = null, requestedBy = 'agent' }) {
    const clean = String(ownerRepo || '')
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    if (!clean.includes('/')) {
      throw new StorageError('Valid owner/repo or local archive reference is required.', 400, 'INVALID_REPO');
    }

    const url = repoUrl || `https://github.com/${clean}`;
    const existing = this.db.prepare(`SELECT * FROM repositories WHERE owner_repo = ?`).get(clean);
    const id = existing ? existing.id : `repo_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO repositories (id, owner_repo, repo_url, name, status, updated_at)
           VALUES (?, ?, ?, ?, 'pending_approval', ?)`
        )
        .run(id, clean, url, clean.split('/')[1], now);
    } else {
      this.db.prepare(`UPDATE repositories SET status = 'pending_approval', updated_at = ? WHERE id = ?`).run(now, id);
    }

    const approval = this.auth.createApproval({
      actionType: 'install_repo',
      targetRef: clean,
      summary: `Approve passive installation & security scan of repository "${clean}"`,
      payload: { repositoryId: id, ownerRepo: clean, repoUrl: url },
      riskLevel: 'medium',
      requestedBy
    });

    return {
      repository: this.getRepository(id),
      approval
    };
  }

  /**
   * Installs an approved repository from a local archive path (offline/deterministic testable)
   * or from GitHub HTTPS tarball (when online), maintaining commit/version metadata and rollback snapshot.
   */
  async installApprovedRepository(
    repoIdOrOwnerRepo,
    { approvalId = null, localArchivePath = null, versionLabel = null, commitSha = null, actor = 'studio-operator' } = {}
  ) {
    const repo = this.getRepository(repoIdOrOwnerRepo);

    if (approvalId) {
      const appr = this.auth.getApproval(approvalId);
      if (appr.status !== 'approved') {
        throw new StorageError(`Approval "${approvalId}" is "${appr.status}" — must be approved before installation.`, 403, 'APPROVAL_REQUIRED');
      }
    } else if (repo.status === 'pending_approval') {
      throw new StorageError(
        `Repository "${repo.ownerRepo}" is awaiting security approval. Approve its pending request first.`,
        403,
        'APPROVAL_REQUIRED'
      );
    }

    const slug = repo.ownerRepo.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const targetDir = path.join(this.vendorRoot, slug);
    let backupRelPath = repo.backupRelPath || null;

    // Validate localArchivePath BEFORE modifying or snapshotting existing installed directory!
    const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-repo-stage-'));
    let stagedSourceDir = null;
    let resolvedCommit = commitSha || 'HEAD';
    let detectedLicense = repo.license || 'Unspecified';

    try {
      if (localArchivePath) {
        if (!fs.existsSync(localArchivePath)) {
          throw new StorageError(`Local archive not found: ${localArchivePath}`, 404, 'ARCHIVE_NOT_FOUND');
        }
        try {
          execFileSync('tar', ['-xzf', localArchivePath, '-C', stage]);
        } catch (err) {
          throw new StorageError(`Corrupted or invalid repository archive: ${err.message}`, 400, 'INVALID_ARCHIVE');
        }
        const entries = fs.readdirSync(stage);
        stagedSourceDir =
          entries.length === 1 && fs.statSync(path.join(stage, entries[0])).isDirectory()
            ? path.join(stage, entries[0])
            : stage;
      } else {
        // Online GitHub import via inspected tarball
        const remoteMeta = await this.inspectRemoteGitHub(repo.ownerRepo);
        resolvedCommit = commitSha || remoteMeta.latestCommitSha || 'HEAD';
        detectedLicense = remoteMeta.license;
        const imported = await this.legacySkills.importFromGitHub({
          repoUrl: `https://github.com/${repo.ownerRepo}`,
          name: repo.name,
          category: 'github-repo',
          license: detectedLicense,
          extractNestedSkills: false
        });
        stagedSourceDir = path.join(this.config.paths.skills, imported.folderName);
      }

      // Now that staging succeeded, snapshot existing directory for instant rollback!
      if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length > 0) {
        const snapName = `${slug}-rollback-${Date.now()}.tar.gz`;
        const snapAbs = path.join(this.rollbackRoot, snapName);
        execFileSync('tar', ['-czf', snapAbs, '-C', this.vendorRoot, slug]);
        backupRelPath = this.storage.toRelPath(snapAbs);
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
      fs.mkdirSync(targetDir, { recursive: true });
      this._copySafeStripSymlinks(stagedSourceDir, targetDir);
    } finally {
      fs.rmSync(stage, { recursive: true, force: true });
    }

    // Passive security & dependency scan (NEVER execute scripts)
    const securityReport = this._passiveScanDir(targetDir);
    if (securityReport.detectedLicense && detectedLicense === 'Unspecified') {
      detectedLicense = securityReport.detectedLicense;
    }

    const provenance = {
      ownerRepo: repo.ownerRepo,
      versionLabel: versionLabel || '1.0.0',
      commitSha: resolvedCommit,
      installedAt: new Date().toISOString(),
      installedBy: actor,
      autoExecutedScripts: false
    };
    fs.writeFileSync(path.join(targetDir, 'PROVENANCE.mf.json'), JSON.stringify(provenance, null, 2), 'utf8');

    const localRel = this.storage.toRelPath(targetDir);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE repositories
         SET status = 'installed',
             license = ?,
             license_class = ?,
             commit_sha = ?,
             release_tag = ?,
             local_rel_path = ?,
             backup_rel_path = ?,
             provenance_json = ?,
             security_review_json = ?,
             installed_at = COALESCE(installed_at, ?),
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        detectedLicense,
        classifyLicense(detectedLicense),
        resolvedCommit,
        versionLabel || '1.0.0',
        localRel,
        backupRelPath,
        JSON.stringify(provenance),
        JSON.stringify(securityReport),
        now,
        now,
        repo.id
      );

    this.auth.logAudit({
      actor,
      scope: 'repos:manage',
      action: 'repo.install',
      target: repo.ownerRepo,
      details: { commitSha: resolvedCommit, versionLabel, localRel, backupRelPath }
    });

    return this.getRepository(repo.id);
  }

  rollbackRepository(repoIdOrOwnerRepo, actor = 'studio-operator') {
    const repo = this.getRepository(repoIdOrOwnerRepo);
    if (!repo.backupRelPath) {
      throw new StorageError(`No rollback snapshot exists for "${repo.ownerRepo}".`, 400, 'NO_ROLLBACK_SNAPSHOT');
    }
    const { absPath: snapAbs } = this.storage.resolveSafePath(repo.backupRelPath);
    if (!fs.existsSync(snapAbs)) {
      throw new StorageError(`Rollback archive missing on disk: ${repo.backupRelPath}`, 404, 'SNAPSHOT_MISSING');
    }

    const slug = repo.ownerRepo.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const targetDir = path.join(this.vendorRoot, slug);
    fs.rmSync(targetDir, { recursive: true, force: true });
    execFileSync('tar', ['-xzf', snapAbs, '-C', this.vendorRoot]);

    let restoredProv = {};
    const provFile = path.join(targetDir, 'PROVENANCE.mf.json');
    if (fs.existsSync(provFile)) {
      restoredProv = JSON.parse(fs.readFileSync(provFile, 'utf8'));
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE repositories
         SET status = 'rolled_back',
             commit_sha = ?,
             release_tag = ?,
             provenance_json = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        restoredProv.commitSha || 'ROLLED_BACK',
        restoredProv.versionLabel || 'rolled-back',
        JSON.stringify(restoredProv),
        now,
        repo.id
      );

    this.auth.logAudit({
      actor,
      scope: 'repos:manage',
      action: 'repo.rollback',
      target: repo.ownerRepo,
      details: { restoredVersion: restoredProv.versionLabel, restoredCommit: restoredProv.commitSha }
    });

    return this.getRepository(repo.id);
  }

  listRepositories() {
    return this.db
      .prepare(`SELECT * FROM repositories ORDER BY updated_at DESC`)
      .all()
      .map((r) => this._mapRepo(r));
  }

  getRepository(idOrOwnerRepo) {
    const r = this.db
      .prepare(`SELECT * FROM repositories WHERE id = ? OR owner_repo = ?`)
      .get(String(idOrOwnerRepo), String(idOrOwnerRepo));
    if (!r) throw new StorageError(`Repository "${idOrOwnerRepo}" not found.`, 404, 'REPO_NOT_FOUND');
    return this._mapRepo(r);
  }

  _copySafeStripSymlinks(srcDir, dstDir) {
    fs.mkdirSync(dstDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const s = path.join(srcDir, entry.name);
      const d = path.join(dstDir, entry.name);
      if (entry.isDirectory()) {
        this._copySafeStripSymlinks(s, d);
      } else if (entry.isFile()) {
        fs.copyFileSync(s, d);
      }
    }
  }

  _passiveScanDir(dir) {
    const scripts = [];
    const manifests = [];
    let detectedLicense = null;

    const walk = (d, depth = 0) => {
      if (depth > 3) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isSymbolicLink()) continue;
        const fp = path.join(d, e.name);
        if (e.isDirectory()) {
          if (!['.git', 'node_modules', '__pycache__'].includes(e.name)) walk(fp, depth + 1);
        } else {
          const low = e.name.toLowerCase();
          if (['package.json', 'pyproject.toml', 'requirements.txt', 'cargo.toml'].includes(low)) {
            manifests.push(path.relative(dir, fp));
          }
          if (/\.(sh|bat|ps1|py|js)$/.test(low)) {
            scripts.push(path.relative(dir, fp));
          }
          if (depth === 0 && low.startsWith('license')) {
            const txt = fs.readFileSync(fp, 'utf8').slice(0, 600);
            if (/MIT License/i.test(txt)) detectedLicense = 'MIT';
            else if (/Apache License/i.test(txt)) detectedLicense = 'Apache-2.0';
            else if (/GNU GENERAL PUBLIC LICENSE/i.test(txt)) detectedLicense = 'GPL-3.0';
          }
        }
      }
    };
    walk(dir);

    return {
      scannedAt: new Date().toISOString(),
      autoExecuteBlocked: true,
      symlinksStripped: true,
      manifestFiles: manifests,
      scriptCount: scripts.length,
      sampleScripts: scripts.slice(0, 10),
      detectedLicense
    };
  }

  _mapRepo(r) {
    return {
      id: r.id,
      ownerRepo: r.owner_repo,
      repoUrl: r.repo_url,
      name: r.name,
      description: r.description,
      languages: JSON.parse(r.languages_json || '[]'),
      license: r.license,
      licenseClass: r.license_class,
      commitSha: r.commit_sha,
      releaseTag: r.release_tag,
      status: r.status,
      localRelPath: r.local_rel_path,
      backupRelPath: r.backup_rel_path,
      provenance: JSON.parse(r.provenance_json || '{}'),
      securityReview: JSON.parse(r.security_review_json || '{}'),
      installedAt: r.installed_at,
      updatedAt: r.updated_at
    };
  }
}

module.exports = { RepositoryManagerService };
