const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { StorageError } = require('../storage');
const { getFileTypeInfo } = require('../mime');

function slugify(input) {
  return (
    String(input || 'project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'project'
  );
}

const VALID_ROLES = new Set([
  'source_media',
  'generated_asset',
  'script',
  'storyboard',
  'design',
  'timeline',
  'render',
  'export_package'
]);

const ROLE_SUBDIRS = {
  source_media: 'sources',
  generated_asset: 'assets',
  script: 'scripts',
  storyboard: 'storyboards',
  design: 'designs',
  timeline: 'timelines',
  render: 'renders',
  export_package: 'exports'
};

class ProjectService {
  constructor(coreDb, config, storage, authService) {
    this.db = coreDb.db;
    this.config = config;
    this.storage = storage;
    this.auth = authService;
    this.bootstrapExistingWorkspaceProjects();
  }

  bootstrapExistingWorkspaceProjects() {
    // Non-destructively register existing Rank Industries Reels work if not yet tracked
    const existingCount = this.db.prepare(`SELECT COUNT(*) AS c FROM projects`).get().c;
    if (existingCount > 0) return;

    const uploadMoves = ['DSC_4255.MOV', 'DSC_4257.MOV', 'DSC_4266.MOV', 'DSC_4269.MOV'].filter((fn) =>
      fs.existsSync(path.join(this.config.paths.videosUploads, fn))
    );
    const renderedReels = [
      'Reel-Variation-1-Dynamic-Hook-Cut.mp4',
      'Reel-Variation-2-Clean-Brand-Showcase.mp4'
    ].filter((fn) =>
      fs.existsSync(path.join(this.config.paths.videosGenerated, 'reels-rank-industries', fn))
    );

    if (uploadMoves.length > 0 || renderedReels.length > 0) {
      const proj = this.createProject({
        name: 'Rank Industries — 9:16 Social Reels',
        description:
          'Instagram Reels & TikTok vertical 9:16 product edits (Dynamic Hook Cut + Clean Brand Showcase) built from 4 studio presenter takes.',
        aspectRatio: '9:16',
        resolution: '1080x1920',
        fps: 50,
        notes:
          'Auto-preserved during Phase 2 upgrade. Source footage rotated 90° CCW to upright 1080x1920, voice denoised & normalized to -14 LUFS, with OpenTimelineIO (.otio) timelines.',
        actor: 'system-bootstrap'
      });

      for (const fn of uploadMoves) {
        this.registerExistingFile(proj.id, {
          relPath: `videos/uploads/${fn}`,
          role: 'source_media',
          editableType: 'source_raw'
        });
      }
      for (const fn of renderedReels) {
        this.registerExistingFile(proj.id, {
          relPath: `videos/generated/reels-rank-industries/${fn}`,
          role: 'render',
          editableType: 'rendered_output'
        });
      }
      for (const otioName of [
        'reel-variation-1-dynamic-hook.otio',
        'reel-variation-2-brand-showcase.otio'
      ]) {
        const otioRel = `projects/otio-timelines/${otioName}`;
        if (fs.existsSync(path.join(this.config.paths.storageRoot, otioRel))) {
          this.registerExistingFile(proj.id, {
            relPath: otioRel,
            role: 'timeline',
            editableType: 'interchange'
          });
        }
      }
    }
  }

  createProject({
    name,
    description = '',
    aspectRatio = '9:16',
    resolution = '1080x1920',
    fps = 30,
    notes = '',
    metadata = {},
    actor = 'local-studio'
  }) {
    if (!name || !String(name).trim()) {
      throw new StorageError('Project name is required.', 400, 'INVALID_PROJECT_NAME');
    }

    const baseSlug = slugify(name);
    let slug = baseSlug;
    let suffix = 2;
    while (this.db.prepare(`SELECT 1 FROM projects WHERE slug = ?`).get(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const id = `proj_${crypto.randomBytes(6).toString('hex')}`;
    const rootRelPath = `projects/${slug}`;
    const absRoot = path.join(this.config.paths.storageRoot, rootRelPath);

    fs.mkdirSync(absRoot, { recursive: true });
    for (const sub of Object.values(ROLE_SUBDIRS)) {
      fs.mkdirSync(path.join(absRoot, sub), { recursive: true });
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO projects (id, slug, name, description, status, aspect_ratio, resolution, fps, root_rel_path, notes, metadata_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        slug,
        String(name).trim(),
        String(description),
        String(aspectRatio),
        String(resolution),
        Number(fps) || 30,
        rootRelPath,
        String(notes),
        JSON.stringify(metadata || {}),
        now,
        now
      );

    const project = this.getProject(id);
    this._writeProjectManifest(project);
    this.createVersionSnapshot(id, 'Initial project creation');

    if (this.auth) {
      this.auth.logAudit({
        actor,
        scope: 'projects:write',
        action: 'project.create',
        target: id,
        details: { slug, name: project.name }
      });
    }
    return project;
  }

  listProjects() {
    const rows = this.db.prepare(`SELECT * FROM projects ORDER BY updated_at DESC`).all();
    return rows.map((r) => {
      const counts = this.db
        .prepare(`SELECT role, COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS sz FROM project_assets WHERE project_id = ? GROUP BY role`)
        .all(r.id);
      const byRole = {};
      let totalAssets = 0;
      let totalBytes = 0;
      for (const c of counts) {
        byRole[c.role] = c.cnt;
        totalAssets += c.cnt;
        totalBytes += Number(c.sz || 0);
      }
      return {
        ...this._mapProject(r),
        assetCounts: byRole,
        totalAssets,
        assetCount: totalAssets,
        totalBytes
      };
    });
  }

  getProject(idOrSlug) {
    const r = this.db
      .prepare(`SELECT * FROM projects WHERE id = ? OR slug = ?`)
      .get(String(idOrSlug), String(idOrSlug));
    if (!r) {
      throw new StorageError(`Project "${idOrSlug}" not found.`, 404, 'PROJECT_NOT_FOUND');
    }
    const assets = this.listProjectAssets(r.id);
    const versions = this.db
      .prepare(`SELECT id, version_num, label, created_at FROM project_versions WHERE project_id = ? ORDER BY version_num DESC`)
      .all(r.id)
      .map((v) => ({
        id: v.id,
        version: v.version_num,
        label: v.label,
        createdAt: v.created_at
      }));

    return {
      ...this._mapProject(r),
      assets,
      versions
    };
  }

  updateProject(idOrSlug, patch = {}, actor = 'local-studio') {
    const proj = this.getProject(idOrSlug);
    const nextName = patch.name !== undefined ? String(patch.name).trim() : proj.name;
    const nextDesc = patch.description !== undefined ? String(patch.description) : proj.description;
    const nextStatus = patch.status !== undefined ? String(patch.status) : proj.status;
    const nextAspect = patch.aspectRatio !== undefined ? String(patch.aspectRatio) : proj.aspectRatio;
    const nextRes = patch.resolution !== undefined ? String(patch.resolution) : proj.resolution;
    const nextFps = patch.fps !== undefined ? Number(patch.fps) || proj.fps : proj.fps;
    const nextNotes = patch.notes !== undefined ? String(patch.notes) : proj.notes;
    const nextMeta = patch.metadata !== undefined ? { ...proj.metadata, ...patch.metadata } : proj.metadata;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE projects
         SET name = ?, description = ?, status = ?, aspect_ratio = ?, resolution = ?, fps = ?, notes = ?, metadata_json = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        nextName,
        nextDesc,
        nextStatus,
        nextAspect,
        nextRes,
        nextFps,
        nextNotes,
        JSON.stringify(nextMeta),
        now,
        proj.id
      );

    const updated = this.getProject(proj.id);
    this._writeProjectManifest(updated);
    if (patch.createVersionLabel) {
      this.createVersionSnapshot(proj.id, String(patch.createVersionLabel));
    }
    if (this.auth) {
      this.auth.logAudit({ actor, scope: 'projects:write', action: 'project.update', target: proj.id });
    }
    return this.getProject(proj.id);
  }

  registerExistingFile(
    projectIdOrSlug,
    { relPath, role = 'source_media', editableType = null, copyIntoProject = false, metadata = {} }
  ) {
    if (!VALID_ROLES.has(role)) {
      throw new StorageError(`Invalid asset role "${role}".`, 400, 'INVALID_ASSET_ROLE');
    }
    const proj = this.getProject(projectIdOrSlug);
    const { absPath: srcAbs, normalizedRel: srcRel } = this.storage.resolveSafePath(relPath);
    if (!fs.existsSync(srcAbs) || fs.statSync(srcAbs).isDirectory()) {
      throw new StorageError(`Asset file "${relPath}" does not exist.`, 404, 'ASSET_NOT_FOUND');
    }

    let finalRel = srcRel;
    let finalAbs = srcAbs;

    if (copyIntoProject) {
      const targetSub = ROLE_SUBDIRS[role] || 'assets';
      const destDir = path.join(this.config.paths.storageRoot, proj.rootRelPath, targetSub);
      fs.mkdirSync(destDir, { recursive: true });
      finalAbs = this.storage.resolveUniqueDestination(destDir, path.basename(srcAbs));
      fs.copyFileSync(srcAbs, finalAbs);
      finalRel = this.storage.toRelPath(finalAbs);
    }

    const existing = this.db
      .prepare(`SELECT * FROM project_assets WHERE project_id = ? AND rel_path = ? AND role = ?`)
      .get(proj.id, finalRel, role);
    if (existing) {
      return this._mapAsset(existing);
    }

    const stat = fs.statSync(finalAbs);
    const ftype = getFileTypeInfo(finalAbs);
    const inferredEditable = editableType || this._inferEditableType(finalAbs, role);
    const id = `ast_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO project_assets (id, project_id, role, name, rel_path, mime, kind, size_bytes, editable_type, version, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        id,
        proj.id,
        role,
        path.basename(finalAbs),
        finalRel,
        ftype.mime,
        ftype.kind,
        stat.size,
        inferredEditable,
        JSON.stringify(metadata || {}),
        now
      );

    this.db.prepare(`UPDATE projects SET updated_at = ? WHERE id = ?`).run(now, proj.id);
    this._writeProjectManifest(this.getProject(proj.id));

    return this._mapAsset(this.db.prepare(`SELECT * FROM project_assets WHERE id = ?`).get(id));
  }

  writeProjectFile(
    projectIdOrSlug,
    { role = 'script', filename, fileName, content, editableType = 'native_editable', metadata = {} }
  ) {
    if (!VALID_ROLES.has(role)) {
      throw new StorageError(`Invalid asset role "${role}".`, 400, 'INVALID_ASSET_ROLE');
    }
    const proj = this.getProject(projectIdOrSlug);
    const sub = ROLE_SUBDIRS[role] || 'assets';
    const destDir = path.join(this.config.paths.storageRoot, proj.rootRelPath, sub);
    fs.mkdirSync(destDir, { recursive: true });
    const safeName = path.basename(String(filename || fileName || 'artifact.txt')).replace(/[^A-Za-z0-9._-]/g, '-');
    const fullPath = path.join(destDir, safeName);
    if (Buffer.isBuffer(content)) {
      fs.writeFileSync(fullPath, content);
    } else {
      fs.writeFileSync(fullPath, String(content), 'utf8');
    }
    const relPath = this.storage.toRelPath(fullPath);

    // Update existing asset entry if overwriting same path, otherwise insert
    const existing = this.db
      .prepare(`SELECT * FROM project_assets WHERE project_id = ? AND rel_path = ?`)
      .get(proj.id, relPath);
    const stat = fs.statSync(fullPath);
    const ftype = getFileTypeInfo(fullPath);
    const now = new Date().toISOString();

    if (existing) {
      const nextVer = (existing.version || 1) + 1;
      this.db
        .prepare(
          `UPDATE project_assets SET size_bytes = ?, version = ?, metadata_json = ?, editable_type = ? WHERE id = ?`
        )
        .run(stat.size, nextVer, JSON.stringify(metadata || {}), editableType, existing.id);
      this.db.prepare(`UPDATE projects SET updated_at = ? WHERE id = ?`).run(now, proj.id);
      this._writeProjectManifest(this.getProject(proj.id));
      return this._mapAsset(this.db.prepare(`SELECT * FROM project_assets WHERE id = ?`).get(existing.id));
    }

    return this.registerExistingFile(proj.id, { relPath, role, editableType, metadata });
  }

  listProjectAssets(projectIdOrSlug, role = null) {
    const r = this.db
      .prepare(`SELECT id FROM projects WHERE id = ? OR slug = ?`)
      .get(String(projectIdOrSlug), String(projectIdOrSlug));
    if (!r) throw new StorageError(`Project "${projectIdOrSlug}" not found.`, 404, 'PROJECT_NOT_FOUND');

    const rows = role
      ? this.db
          .prepare(`SELECT * FROM project_assets WHERE project_id = ? AND role = ? ORDER BY created_at DESC`)
          .all(r.id, role)
      : this.db
          .prepare(`SELECT * FROM project_assets WHERE project_id = ? ORDER BY created_at DESC`)
          .all(r.id);

    return rows.map((a) => this._mapAsset(a));
  }

  createVersionSnapshot(projectId, label = 'Checkpoint') {
    const proj = this.getProject(projectId);
    const last = this.db
      .prepare(`SELECT COALESCE(MAX(version_num), 0) AS m FROM project_versions WHERE project_id = ?`)
      .get(proj.id);
    const nextNum = (last ? last.m : 0) + 1;
    const id = `ver_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const snapshot = {
      project: {
        id: proj.id,
        slug: proj.slug,
        name: proj.name,
        aspectRatio: proj.aspectRatio,
        resolution: proj.resolution,
        fps: proj.fps,
        notes: proj.notes
      },
      assets: proj.assets
    };
    this.db
      .prepare(
        `INSERT INTO project_versions (id, project_id, version_num, label, snapshot_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, proj.id, nextNum, label, JSON.stringify(snapshot), now);
    return { id, version: nextNum, label, createdAt: now };
  }

  _inferEditableType(absPath, role) {
    const ext = path.extname(absPath).toLowerCase();
    if (['.svg', '.json', '.md', '.txt', '.py', '.html', '.css'].includes(ext)) return 'native_editable';
    if (['.otio', '.mlt', '.kdenlive'].includes(ext)) return 'interchange';
    if (['.blend', '.xcf', '.penpot', '.graphite'].includes(ext)) return 'native_editable';
    if (role === 'render') return 'rendered_output';
    if (role === 'source_media') return 'source_raw';
    return 'binary';
  }

  _writeProjectManifest(project) {
    try {
      const absRoot = path.join(this.config.paths.storageRoot, project.rootRelPath);
      fs.mkdirSync(absRoot, { recursive: true });
      fs.writeFileSync(
        path.join(absRoot, 'project.mf.json'),
        JSON.stringify(project, null, 2),
        'utf8'
      );
    } catch {
      // Non-fatal if read-only test dir
    }
  }

  _mapProject(r) {
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      status: r.status,
      aspectRatio: r.aspect_ratio,
      resolution: r.resolution,
      fps: r.fps,
      rootRelPath: r.root_rel_path,
      notes: r.notes,
      metadata: JSON.parse(r.metadata_json || '{}'),
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  _mapAsset(a) {
    return {
      id: a.id,
      projectId: a.project_id,
      role: a.role,
      name: a.name,
      relPath: a.rel_path,
      mime: a.mime,
      kind: a.kind,
      sizeBytes: a.size_bytes,
      editableType: a.editable_type,
      version: a.version,
      metadata: JSON.parse(a.metadata_json || '{}'),
      createdAt: a.created_at
    };
  }
}

module.exports = { ProjectService, VALID_ROLES, ROLE_SUBDIRS };
