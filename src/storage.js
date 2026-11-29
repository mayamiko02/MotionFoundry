const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getFileTypeInfo } = require('./mime');

class StorageError extends Error {
  constructor(message, statusCode = 400, code = 'STORAGE_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function sanitizeSegment(name) {
  if (typeof name !== 'string') {
    throw new StorageError('Invalid name.', 400, 'INVALID_NAME');
  }
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    throw new StorageError('Name cannot be empty or relative.', 400, 'INVALID_NAME');
  }
  if (/[/\\:\0]/.test(trimmed)) {
    throw new StorageError('Name contains forbidden path characters.', 400, 'INVALID_NAME');
  }
  if (trimmed.length > 240) {
    throw new StorageError('Name exceeds maximum length (240 characters).', 400, 'INVALID_NAME');
  }
  return trimmed;
}

function normalizeRelPath(relPath) {
  if (!relPath || typeof relPath !== 'string') return '';
  // Reject null bytes and backslashes disguised as traversal
  if (relPath.includes('\0')) {
    throw new StorageError('Null bytes are not allowed in paths.', 400, 'INVALID_PATH');
  }
  const unified = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!unified) return '';
  const parts = unified.split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..') {
      throw new StorageError('Directory traversal segments are not allowed.', 403, 'PATH_TRAVERSAL');
    }
  }
  return parts.join('/');
}

class StorageService {
  constructor(config) {
    this.config = config;
    this.protectedAbsPaths = new Set([
      config.paths.storageRoot,
      config.paths.videos,
      config.paths.videosUploads,
      config.paths.videosGenerated,
      config.paths.audio,
      config.paths.images,
      config.paths.documents,
      config.paths.assets,
      config.paths.assetsCharacters,
      config.paths.assetsTemplates,
      config.paths.assetsUploads,
      config.paths.projects,
      config.paths.downloads,
      config.paths.downloadsTools,
      config.paths.skills,
      config.paths.temp,
      config.paths.trash,
      config.paths.backups,
      config.paths.meta
    ]);
    this.hiddenTopDirs = new Set(['.trash', '.meta', 'temp', 'backups']);
  }

  ensureStructure() {
    for (const dir of Object.values(this.config.paths)) {
      // Skip json files in paths
      if (dir.endsWith('.json')) continue;
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.config.paths.skillsRegistry)) {
      fs.writeFileSync(this.config.paths.skillsRegistry, JSON.stringify({ skills: [] }, null, 2));
    }
    if (!fs.existsSync(this.config.paths.trashRegistry)) {
      fs.writeFileSync(this.config.paths.trashRegistry, JSON.stringify({ items: [] }, null, 2));
    }
  }

  resolveSafePath(relPath = '', { allowHidden = false } = {}) {
    const normalized = normalizeRelPath(relPath);
    if (!allowHidden && normalized) {
      const top = normalized.split('/')[0];
      if (this.hiddenTopDirs.has(top)) {
        throw new StorageError('Access to internal system directory is denied.', 403, 'FORBIDDEN_DIRECTORY');
      }
    }
    const target = path.resolve(this.config.paths.storageRoot, normalized);
    const rootWithSep = this.config.paths.storageRoot.endsWith(path.sep)
      ? this.config.paths.storageRoot
      : this.config.paths.storageRoot + path.sep;

    if (target !== this.config.paths.storageRoot && !target.startsWith(rootWithSep)) {
      throw new StorageError('Resolved path escapes storage root.', 403, 'PATH_TRAVERSAL');
    }

    // If path or an ancestor exists, verify realpath doesn't escape via symlink
    let checkPath = target;
    while (!fs.existsSync(checkPath)) {
      const parent = path.dirname(checkPath);
      if (parent === checkPath) break;
      checkPath = parent;
    }
    if (fs.existsSync(checkPath)) {
      const realRoot = fs.realpathSync(this.config.paths.storageRoot);
      const realCheck = fs.realpathSync(checkPath);
      const realRootSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
      if (realCheck !== realRoot && !realCheck.startsWith(realRootSep)) {
        throw new StorageError('Symlink escapes storage root.', 403, 'SYMLINK_ESCAPE');
      }
    }

    return { absPath: target, relPath: normalized, normalizedRel: normalized };
  }

  toRelPath(absPath) {
    const rel = path.relative(this.config.paths.storageRoot, absPath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new StorageError('Path outside storage root.', 403, 'PATH_TRAVERSAL');
    }
    return rel ? rel.split(path.sep).join('/') : '';
  }

  statEntry(absPath) {
    const stat = fs.lstatSync(absPath);
    const name = path.basename(absPath);
    const relPath = this.toRelPath(absPath);
    const isDirectory = stat.isDirectory();
    const isProtected = this.protectedAbsPaths.has(absPath);

    if (isDirectory) {
      let childCount = 0;
      try {
        childCount = fs.readdirSync(absPath).filter((n) => !n.startsWith('.gitkeep')).length;
      } catch {
        childCount = 0;
      }
      return {
        name,
        path: relPath,
        isDirectory: true,
        kind: 'folder',
        mime: 'inode/directory',
        ext: '',
        size: 0,
        childCount,
        previewable: false,
        protected: isProtected,
        modifiedAt: stat.mtime.toISOString(),
        createdAt: (stat.birthtime || stat.ctime).toISOString()
      };
    }

    const typeInfo = getFileTypeInfo(name);
    return {
      name,
      path: relPath,
      isDirectory: false,
      kind: typeInfo.kind,
      mime: typeInfo.mime,
      ext: typeInfo.ext,
      size: stat.size,
      previewable: typeInfo.previewable,
      protected: isProtected,
      modifiedAt: stat.mtime.toISOString(),
      createdAt: (stat.birthtime || stat.ctime).toISOString()
    };
  }

  listDirectory(relPath = '') {
    const { absPath, relPath: normalized } = this.resolveSafePath(relPath);
    if (!fs.existsSync(absPath)) {
      throw new StorageError(`Folder not found: /${normalized}`, 404, 'NOT_FOUND');
    }
    const stat = fs.statSync(absPath);
    if (!stat.isDirectory()) {
      throw new StorageError('Target path is not a folder.', 400, 'NOT_A_DIRECTORY');
    }

    const rawEntries = fs.readdirSync(absPath);
    const items = [];
    for (const entryName of rawEntries) {
      if (entryName === '.gitkeep') continue;
      if (normalized === '' && this.hiddenTopDirs.has(entryName)) continue;
      const entryAbs = path.join(absPath, entryName);
      try {
        const lstat = fs.lstatSync(entryAbs);
        if (lstat.isSymbolicLink()) continue; // Do not expose symlinks
        items.push(this.statEntry(entryAbs));
      } catch {
        // Skip unreadable race-condition files
      }
    }

    const breadcrumbs = this.buildBreadcrumbs(normalized);
    return {
      path: normalized,
      breadcrumbs,
      items
    };
  }

  buildBreadcrumbs(relPath) {
    const crumbs = [{ name: 'Workspace', path: '' }];
    if (!relPath) return crumbs;
    const parts = relPath.split('/');
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ name: part, path: acc });
    }
    return crumbs;
  }

  createFolder(parentRelPath, folderName) {
    const cleanName = sanitizeSegment(folderName);
    if (parentRelPath === '' && this.hiddenTopDirs.has(cleanName)) {
      throw new StorageError('Reserved system directory name.', 400, 'RESERVED_NAME');
    }
    const { absPath: parentAbs } = this.resolveSafePath(parentRelPath);
    if (!fs.existsSync(parentAbs) || !fs.statSync(parentAbs).isDirectory()) {
      throw new StorageError('Parent folder does not exist.', 404, 'PARENT_NOT_FOUND');
    }
    const targetAbs = path.join(parentAbs, cleanName);
    // Double-check resolved path
    this.resolveSafePath(this.toRelPath(targetAbs));
    if (fs.existsSync(targetAbs)) {
      throw new StorageError(`"${cleanName}" already exists in this folder.`, 409, 'ALREADY_EXISTS');
    }
    fs.mkdirSync(targetAbs);
    return this.statEntry(targetAbs);
  }

  renameEntry(relPath, newName) {
    if (!relPath) {
      throw new StorageError('Cannot rename workspace root.', 403, 'PROTECTED_PATH');
    }
    const cleanNewName = sanitizeSegment(newName);
    const { absPath } = this.resolveSafePath(relPath);
    if (!fs.existsSync(absPath)) {
      throw new StorageError('Item not found.', 404, 'NOT_FOUND');
    }
    if (this.protectedAbsPaths.has(absPath)) {
      throw new StorageError('System workspace folders cannot be renamed.', 403, 'PROTECTED_PATH');
    }
    const parentAbs = path.dirname(absPath);
    const destAbs = path.join(parentAbs, cleanNewName);
    this.resolveSafePath(this.toRelPath(destAbs));

    if (destAbs === absPath) {
      return this.statEntry(absPath);
    }
    if (fs.existsSync(destAbs)) {
      throw new StorageError(`An item named "${cleanNewName}" already exists here.`, 409, 'ALREADY_EXISTS');
    }
    fs.renameSync(absPath, destAbs);
    return this.statEntry(destAbs);
  }

  // Accidental deletion protection: moves to .trash by default, with full recovery registry
  deleteEntry(relPath, { permanent = false } = {}) {
    if (!relPath) {
      throw new StorageError('Cannot delete workspace root.', 403, 'PROTECTED_PATH');
    }
    const { absPath, relPath: normalized } = this.resolveSafePath(relPath);
    if (!fs.existsSync(absPath)) {
      throw new StorageError('Item not found.', 404, 'NOT_FOUND');
    }
    if (this.protectedAbsPaths.has(absPath)) {
      throw new StorageError(
        'Protected workspace directories cannot be deleted. Delete individual files or subfolders inside them instead.',
        403,
        'PROTECTED_PATH'
      );
    }

    if (permanent) {
      fs.rmSync(absPath, { recursive: true, force: false });
      return { deleted: normalized, mode: 'permanent' };
    }

    const id = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const entryMeta = this.statEntry(absPath);
    const trashFileName = `${id}__${path.basename(absPath)}`;
    const trashAbs = path.join(this.config.paths.trash, trashFileName);

    fs.renameSync(absPath, trashAbs);

    const registry = this.readTrashRegistry();
    const record = {
      id,
      name: entryMeta.name,
      originalPath: normalized,
      trashFileName,
      isDirectory: entryMeta.isDirectory,
      kind: entryMeta.kind,
      size: entryMeta.size,
      deletedAt: new Date().toISOString()
    };
    registry.items.unshift(record);
    this.writeTrashRegistry(registry);

    return { deleted: normalized, mode: 'trash', trashItem: record };
  }

  readTrashRegistry() {
    try {
      const raw = fs.readFileSync(this.config.paths.trashRegistry, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.items) ? parsed : { items: [] };
    } catch {
      return { items: [] };
    }
  }

  writeTrashRegistry(data) {
    fs.writeFileSync(this.config.paths.trashRegistry, JSON.stringify(data, null, 2));
  }

  listTrash() {
    const reg = this.readTrashRegistry();
    const valid = reg.items.filter((item) =>
      fs.existsSync(path.join(this.config.paths.trash, item.trashFileName))
    );
    if (valid.length !== reg.items.length) {
      this.writeTrashRegistry({ items: valid });
    }
    return valid;
  }

  restoreTrashItem(id) {
    const reg = this.readTrashRegistry();
    const idx = reg.items.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new StorageError('Trash item not found.', 404, 'NOT_FOUND');
    }
    const item = reg.items[idx];
    const trashAbs = path.join(this.config.paths.trash, item.trashFileName);
    if (!fs.existsSync(trashAbs)) {
      reg.items.splice(idx, 1);
      this.writeTrashRegistry(reg);
      throw new StorageError('Trash payload no longer exists on disk.', 404, 'NOT_FOUND');
    }

    const { absPath: originalAbs } = this.resolveSafePath(item.originalPath);
    fs.mkdirSync(path.dirname(originalAbs), { recursive: true });

    let finalDestAbs = originalAbs;
    if (fs.existsSync(finalDestAbs)) {
      const ext = path.extname(item.name);
      const base = path.basename(item.name, ext);
      finalDestAbs = path.join(path.dirname(originalAbs), `${base}_restored_${Date.now()}${ext}`);
    }

    fs.renameSync(trashAbs, finalDestAbs);
    reg.items.splice(idx, 1);
    this.writeTrashRegistry(reg);
    return this.statEntry(finalDestAbs);
  }

  emptyTrashItem(id) {
    const reg = this.readTrashRegistry();
    const idx = reg.items.findIndex((i) => i.id === id);
    if (idx === -1) {
      throw new StorageError('Trash item not found.', 404, 'NOT_FOUND');
    }
    const item = reg.items[idx];
    const trashAbs = path.join(this.config.paths.trash, item.trashFileName);
    if (fs.existsSync(trashAbs)) {
      fs.rmSync(trashAbs, { recursive: true, force: true });
    }
    reg.items.splice(idx, 1);
    this.writeTrashRegistry(reg);
    return { purged: id };
  }

  resolveUniqueDestination(dirAbs, originalFilename) {
    const clean = sanitizeSegment(originalFilename);
    let candidate = path.join(dirAbs, clean);
    if (!fs.existsSync(candidate)) return candidate;

    const ext = path.extname(clean);
    const base = path.basename(clean, ext);
    let counter = 1;
    while (fs.existsSync(candidate)) {
      candidate = path.join(dirAbs, `${base} (${counter})${ext}`);
      counter += 1;
    }
    return candidate;
  }

  routeDefaultUploadFolder(filename) {
    const info = getFileTypeInfo(filename);
    switch (info.kind) {
      case 'video':
        return 'videos/uploads';
      case 'audio':
        return 'audio';
      case 'image':
        return 'images';
      case 'pdf':
      case 'text':
      case 'code':
        return 'documents';
      case 'project':
        return 'projects';
      case 'asset':
        return 'assets/uploads';
      case 'archive':
        return 'downloads';
      default:
        return 'assets/uploads';
    }
  }

  scanWorkspace({ query = '', kindFilter = '', limitRecent = 12 } = {}) {
    const recentHeap = []; // Keep top `limitRecent` newest files (excluding bulk skills/ source trees)
    const fallbackSkillRecent = [];
    const matchedItems = [];
    const categoryTotals = {};
    for (const root of this.config.browsableRoots) {
      categoryTotals[root.key] = { bytes: 0, count: 0, label: root.label };
    }

    let totalFiles = 0;
    let totalBytes = 0;
    const q = query.trim().toLowerCase();
    const isSearching = Boolean(q || kindFilter);

    const pushTopRecent = (arr, itemObj) => {
      arr.push(itemObj);
      arr.sort((a, b) => b._mtimeMs - a._mtimeMs);
      if (arr.length > limitRecent) arr.pop();
    };

    const walk = (dirAbs, rootKey, relPrefix = '', depth = 0) => {
      if (depth > 14) return;
      let entries;
      try {
        entries = fs.readdirSync(dirAbs, { withFileTypes: true });
      } catch {
        return;
      }
      for (const dirent of entries) {
        const name = dirent.name;
        if (name === '.gitkeep' || name === '.git' || name === 'node_modules' || name === '__pycache__') continue;
        if (dirent.isSymbolicLink()) continue;

        const full = path.join(dirAbs, name);
        const rel = relPrefix ? `${relPrefix}/${name}` : `${rootKey}/${name}`;

        if (dirent.isDirectory()) {
          if (isSearching && matchedItems.length < 250) {
            if ((!q || name.toLowerCase().includes(q) || rel.toLowerCase().includes(q)) && (!kindFilter || kindFilter === 'folder')) {
              try {
                matchedItems.push(this.statEntry(full));
              } catch {}
            }
          }
          walk(full, rootKey, rel, depth + 1);
        } else if (dirent.isFile()) {
          let st;
          try {
            st = fs.statSync(full);
          } catch {
            continue;
          }
          totalFiles += 1;
          totalBytes += st.size;
          if (categoryTotals[rootKey]) {
            categoryTotals[rootKey].bytes += st.size;
            categoryTotals[rootKey].count += 1;
          }

          if (rootKey !== 'skills') {
            if (recentHeap.length < limitRecent || st.mtimeMs > recentHeap[recentHeap.length - 1]._mtimeMs) {
              pushTopRecent(recentHeap, { full, _mtimeMs: st.mtimeMs });
            }
          } else if (recentHeap.length === 0) {
            if (fallbackSkillRecent.length < limitRecent || st.mtimeMs > fallbackSkillRecent[fallbackSkillRecent.length - 1]._mtimeMs) {
              pushTopRecent(fallbackSkillRecent, { full, _mtimeMs: st.mtimeMs });
            }
          }

          if (isSearching && matchedItems.length < 250) {
            const typeInfo = getFileTypeInfo(name);
            const matchesQuery = !q || name.toLowerCase().includes(q) || rel.toLowerCase().includes(q);
            const matchesKind = !kindFilter || typeInfo.kind === kindFilter;
            if (matchesQuery && matchesKind) {
              matchedItems.push({
                name,
                path: rel,
                isDirectory: false,
                kind: typeInfo.kind,
                mime: typeInfo.mime,
                ext: typeInfo.ext,
                size: st.size,
                previewable: typeInfo.previewable,
                protected: false,
                modifiedAt: st.mtime.toISOString(),
                createdAt: (st.birthtime || st.ctime).toISOString()
              });
            }
          }
        }
      }
    };

    for (const root of this.config.browsableRoots) {
      if (fs.existsSync(root.dir)) {
        walk(root.dir, root.key, '', 0);
      }
    }

    const chosenRecent = recentHeap.length > 0 ? recentHeap : fallbackSkillRecent;
    const recentFiles = chosenRecent.map((r) => this.statEntry(r.full));

    let filesystemTotalBytes = null;
    let filesystemFreeBytes = null;
    try {
      if (typeof fs.statfsSync === 'function') {
        const sfs = fs.statfsSync(this.config.paths.storageRoot);
        filesystemTotalBytes = Number(sfs.blocks) * Number(sfs.bsize);
        filesystemFreeBytes = Number(sfs.bavail) * Number(sfs.bsize);
      }
    } catch {}

    return {
      totalBytes,
      quotaBytes: this.config.storageQuotaBytes,
      quotaMode: 'soft_display_budget',
      filesystemTotalBytes,
      filesystemFreeBytes,
      storageRoot: this.config.paths.storageRoot,
      totalFiles,
      categories: categoryTotals,
      recentFiles,
      searchResults: matchedItems
    };
  }
}

module.exports = {
  StorageService,
  StorageError,
  sanitizeSegment,
  normalizeRelPath
};
