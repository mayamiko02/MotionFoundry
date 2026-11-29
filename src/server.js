const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { createConfig } = require('./config');
const { StorageService, StorageError } = require('./storage');
const { parseMultipartUpload } = require('./multipart');
const { SkillsService } = require('./skills');
const { BackupService } = require('./backup');
const { MediaToolsService } = require('./media-tools');
const { seedInitialWorkspace } = require('./seed');
const { getFileTypeInfo } = require('./mime');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' blob:; object-src 'none'; base-uri 'self';"
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new StorageError('JSON request body too large.', 413, 'PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new StorageError('Invalid JSON payload.', 400, 'INVALID_JSON'));
      }
    });
    req.on('error', (err) => reject(new StorageError(err.message, 400, 'REQUEST_ERROR')));
  });
}

function streamFileWithRanges(req, res, absPath, { mime, downloadName = null, inlineSafe = true }) {
  const stat = fs.statSync(absPath);
  const total = stat.size;
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': mime || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Last-Modified': stat.mtime.toUTCString()
  };

  if (downloadName) {
    const encoded = encodeURIComponent(downloadName);
    headers['Content-Disposition'] = `attachment; filename="${downloadName.replace(/"/g, '_')}"; filename*=UTF-8''${encoded}`;
  } else if (!inlineSafe) {
    // Prevent stored XSS if user previews raw HTML or SVG directly in a top-level tab
    const base = path.basename(absPath).replace(/"/g, '_');
    headers['Content-Disposition'] = `attachment; filename="${base}"`;
  } else {
    headers['Content-Disposition'] = 'inline';
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const parts = rangeHeader.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end >= total || start > end) {
      res.writeHead(416, {
        ...SECURITY_HEADERS,
        'Content-Range': `bytes */${total}`
      });
      res.end();
      return;
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': chunkSize
    });
    fs.createReadStream(absPath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    ...headers,
    'Content-Length': total
  });
  fs.createReadStream(absPath).pipe(res);
}

function createApp(configOverrides = {}) {
  const config = createConfig(configOverrides);
  const storage = new StorageService(config);
  storage.ensureStructure();
  const skillsService = new SkillsService(config, storage);
  const backupService = new BackupService(config);
  const mediaToolsService = new MediaToolsService(config, storage);

  if (configOverrides.seed !== false) {
    seedInitialWorkspace(config, storage, skillsService);
  }

  let runtimeMaxUploadBytes = config.maxUploadBytes;

  const serveStaticAsset = (req, res, pathname) => {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (rel.includes('..') || rel.includes('\0')) {
      return sendJson(res, 403, { error: 'Forbidden path.' });
    }
    const full = path.resolve(config.publicDir, rel);
    const pubPrefix = config.publicDir.endsWith(path.sep) ? config.publicDir : config.publicDir + path.sep;
    if (full !== config.publicDir && !full.startsWith(pubPrefix)) {
      return sendJson(res, 403, { error: 'Forbidden path.' });
    }
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
      // SPA fallback to index.html for unknown non-API GET routes
      const indexHtml = path.join(config.publicDir, 'index.html');
      if (!pathname.startsWith('/api/') && fs.existsSync(indexHtml)) {
        const html = fs.readFileSync(indexHtml);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': html.length,
          'Cache-Control': 'no-cache'
        });
        res.end(html);
        return;
      }
      return sendJson(res, 404, { error: 'Not found.' });
    }

    const ext = path.extname(full).toLowerCase();
    const staticMimes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon',
      '.json': 'application/json; charset=utf-8'
    };
    const content = fs.readFileSync(full);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': staticMimes[ext] || 'application/octet-stream',
      'Content-Length': content.length,
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  };

  const server = http.createServer(async (req, res) => {
    try {
      const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(parsedUrl.pathname);
      const method = req.method.toUpperCase();

      // --- API ROUTES ---
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'MotionFoundry',
          timestamp: new Date().toISOString()
        });
      }

      if (pathname === '/api/config' && method === 'GET') {
        return sendJson(res, 200, {
          maxUploadBytes: runtimeMaxUploadBytes,
          storageQuotaBytes: config.storageQuotaBytes,
          storageRoot: config.paths.storageRoot,
          sections: config.browsableRoots.map((r) => ({
            key: r.key,
            label: r.label,
            description: r.description,
            path: r.key
          }))
        });
      }

      if (pathname === '/api/config' && method === 'PATCH') {
        const body = await readJsonBody(req);
        if (body.maxUploadBytes !== undefined) {
          const val = Number(body.maxUploadBytes);
          if (!Number.isFinite(val) || val < 1024 || val > 20 * 1024 * 1024 * 1024) {
            throw new StorageError('maxUploadBytes must be between 1 KB and 20 GB.', 400, 'INVALID_LIMIT');
          }
          runtimeMaxUploadBytes = Math.floor(val);
        }
        return sendJson(res, 200, { maxUploadBytes: runtimeMaxUploadBytes });
      }

      if (pathname === '/api/overview' && method === 'GET') {
        const query = parsedUrl.searchParams.get('q') || '';
        const kind = parsedUrl.searchParams.get('kind') || '';
        const summary = storage.scanWorkspace({ query, kindFilter: kind, limitRecent: 14 });
        const skills = skillsService.listSkills();
        const trash = storage.listTrash();
        return sendJson(res, 200, {
          ...summary,
          skillsCount: skills.length,
          trashCount: trash.length,
          maxUploadBytes: runtimeMaxUploadBytes
        });
      }

      if (pathname === '/api/files' && method === 'GET') {
        const relPath = parsedUrl.searchParams.get('path') || '';
        const listing = storage.listDirectory(relPath);
        return sendJson(res, 200, listing);
      }

      if (pathname === '/api/folders' && method === 'POST') {
        const body = await readJsonBody(req);
        const created = storage.createFolder(body.parentPath || '', body.name || '');
        return sendJson(res, 201, { item: created });
      }

      if (pathname === '/api/files/rename' && method === 'POST') {
        const body = await readJsonBody(req);
        const updated = storage.renameEntry(body.path || '', body.newName || '');
        return sendJson(res, 200, { item: updated });
      }

      if (pathname === '/api/files/delete' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = storage.deleteEntry(body.path || '', { permanent: Boolean(body.permanent) });
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/upload' && method === 'POST') {
        const queryTarget = parsedUrl.searchParams.get('path');
        const { fields, tempFiles, cleanupTemp } = await parseMultipartUpload(req, {
          tempDir: config.paths.temp,
          maxBytes: runtimeMaxUploadBytes
        });

        try {
          if (tempFiles.length === 0) {
            throw new StorageError('No files were included in the upload.', 400, 'NO_FILES');
          }
          const requestedPath = queryTarget !== null ? queryTarget : fields.path || '';
          const savedItems = [];

          for (const tf of tempFiles) {
            const targetRel = requestedPath
              ? requestedPath
              : storage.routeDefaultUploadFolder(tf.originalName);
            const { absPath: targetDirAbs } = storage.resolveSafePath(targetRel);
            if (!fs.existsSync(targetDirAbs) || !fs.statSync(targetDirAbs).isDirectory()) {
              throw new StorageError(`Destination folder "/${targetRel}" does not exist.`, 404, 'DEST_NOT_FOUND');
            }
            const finalAbs = storage.resolveUniqueDestination(targetDirAbs, tf.originalName);
            fs.renameSync(tf.tempPath, finalAbs);
            savedItems.push(storage.statEntry(finalAbs));
          }

          return sendJson(res, 201, { uploaded: savedItems });
        } finally {
          cleanupTemp();
        }
      }

      if (pathname === '/api/files/content' && method === 'GET') {
        const relPath = parsedUrl.searchParams.get('path') || '';
        const mode = parsedUrl.searchParams.get('mode') || 'inline'; // inline | download | text
        if (!relPath) {
          throw new StorageError('File path is required.', 400, 'MISSING_PATH');
        }
        const { absPath } = storage.resolveSafePath(relPath);
        if (!fs.existsSync(absPath)) {
          throw new StorageError('File not found.', 404, 'NOT_FOUND');
        }
        const stat = fs.statSync(absPath);
        if (stat.isDirectory()) {
          throw new StorageError('Cannot stream a directory directly.', 400, 'IS_DIRECTORY');
        }

        const typeInfo = getFileTypeInfo(absPath);

        if (mode === 'text') {
          const maxPreviewBytes = 256 * 1024;
          const fd = fs.openSync(absPath, 'r');
          const readLen = Math.min(stat.size, maxPreviewBytes);
          const buf = Buffer.alloc(readLen);
          fs.readSync(fd, buf, 0, readLen, 0);
          fs.closeSync(fd);
          return sendJson(res, 200, {
            text: buf.toString('utf8'),
            truncated: stat.size > maxPreviewBytes,
            size: stat.size,
            mime: typeInfo.mime
          });
        }

        const isDownload = mode === 'download';
        // Never render untrusted HTML inline as executable document
        const unsafeInline = typeInfo.ext === '.html';
        const effectiveMime = unsafeInline && !isDownload ? 'text/plain; charset=utf-8' : typeInfo.mime;

        return streamFileWithRanges(req, res, absPath, {
          mime: effectiveMime,
          downloadName: isDownload ? path.basename(absPath) : null,
          inlineSafe: true
        });
      }

      // --- TRASH / RECOVERY ROUTES ---
      if (pathname === '/api/trash' && method === 'GET') {
        return sendJson(res, 200, { items: storage.listTrash() });
      }

      if (pathname === '/api/trash/restore' && method === 'POST') {
        const body = await readJsonBody(req);
        const restored = storage.restoreTrashItem(body.id);
        return sendJson(res, 200, { item: restored });
      }

      if (pathname === '/api/trash/purge' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = storage.emptyTrashItem(body.id);
        return sendJson(res, 200, result);
      }

      // --- SKILLS LIBRARY ROUTES ---
      if (pathname === '/api/skills' && method === 'GET') {
        return sendJson(res, 200, { skills: skillsService.listSkills() });
      }

      if (pathname === '/api/skills/manual' && method === 'POST') {
        const body = await readJsonBody(req);
        const skill = skillsService.createManualSkill(body);
        return sendJson(res, 201, { skill });
      }

      if (pathname === '/api/skills/github' && method === 'POST') {
        const body = await readJsonBody(req);
        const skill = await skillsService.importFromGitHub(body);
        return sendJson(res, 201, { skill });
      }

      if (pathname === '/api/skills/upload' && method === 'POST') {
        const { fields, tempFiles, cleanupTemp } = await parseMultipartUpload(req, {
          tempDir: config.paths.temp,
          maxBytes: runtimeMaxUploadBytes
        });
        try {
          if (tempFiles.length === 0) {
            throw new StorageError('Archive file (.zip or .tar.gz) is required.', 400, 'NO_ARCHIVE');
          }
          const tf = tempFiles[0];
          const skill = await skillsService.importFromArchiveFile(tf.tempPath, tf.originalName, fields);
          return sendJson(res, 201, { skill });
        } finally {
          cleanupTemp();
        }
      }

      const skillMatch = pathname.match(/^\/api\/skills\/([A-Za-z0-9_.-]+)(?:\/(inspect|extract-nested))?$/);
      if (skillMatch) {
        const skillId = skillMatch[1];
        const subAction = skillMatch[2];

        if (subAction === 'inspect' && method === 'POST') {
          const skill = skillsService.reinspectSkill(skillId);
          return sendJson(res, 200, { skill });
        }
        if (subAction === 'extract-nested' && method === 'POST') {
          const body = await readJsonBody(req);
          const extracted = skillsService.extractChildSkillsFromRepo(skillId, {
            folderPrefix: body.folderPrefix || ''
          });
          return sendJson(res, 201, { count: extracted.length, extracted });
        }
        if (!subAction && method === 'GET') {
          return sendJson(res, 200, { skill: skillsService.getSkill(skillId) });
        }
        if (!subAction && method === 'PATCH') {
          const body = await readJsonBody(req);
          const skill = skillsService.updateSkill(skillId, body);
          return sendJson(res, 200, { skill });
        }
        if (!subAction && method === 'DELETE') {
          const result = skillsService.deleteSkill(skillId);
          return sendJson(res, 200, result);
        }
      }

      // --- BACKUP & RECOVERY ROUTES ---
      if (pathname === '/api/backups' && method === 'GET') {
        return sendJson(res, 200, { backups: backupService.listBackups() });
      }

      if (pathname === '/api/backups' && method === 'POST') {
        const body = await readJsonBody(req);
        const backup = await backupService.createBackup(body.label || '');
        return sendJson(res, 201, { backup });
      }

      if (pathname === '/api/backups/restore' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await backupService.restoreBackup(body.name || '');
        storage.ensureStructure();
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/backups/download' && method === 'GET') {
        const name = parsedUrl.searchParams.get('name') || '';
        const full = backupService.getBackupFilePath(name);
        return streamFileWithRanges(req, res, full, {
          mime: 'application/gzip',
          downloadName: path.basename(full)
        });
      }

      if (pathname === '/api/backups/delete' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = backupService.deleteBackup(body.name || '');
        return sendJson(res, 200, result);
      }

      // --- CREATIVE MEDIA TOOLCHAIN ROUTES (MediaInfo / PySceneDetect / OpenTimelineIO / FFmpeg / GSAP / HyperFrames / Remotion) ---
      if (pathname === '/api/toolchain' && method === 'GET') {
        const status = await mediaToolsService.getStatus();
        return sendJson(res, 200, status);
      }

      if (pathname === '/api/tools/mediainfo' && method === 'POST') {
        const body = await readJsonBody(req);
        const report = await mediaToolsService.inspectMediaInfo(body.path || '');
        return sendJson(res, 200, report);
      }

      if (pathname === '/api/tools/scenes' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await mediaToolsService.detectVideoScenes(body.path || '', {
          exportOtio: body.exportOtio !== false
        });
        return sendJson(res, 200, result);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: `API endpoint not found: ${method} ${pathname}` });
      }

      // --- FRONTEND STATIC ASSETS ---
      if (method === 'GET' || method === 'HEAD') {
        return serveStaticAsset(req, res, pathname);
      }

      return sendJson(res, 405, { error: 'Method not allowed.' });
    } catch (err) {
      if (err instanceof StorageError) {
        return sendJson(res, err.statusCode || 400, {
          error: err.message,
          code: err.code
        });
      }
      console.error('[MotionFoundry Server Error]', err);
      return sendJson(res, 500, {
        error: 'An unexpected server error occurred.',
        code: 'INTERNAL_ERROR'
      });
    }
  });

  return { server, config, storage, skillsService, backupService };
}

if (require.main === module) {
  const { server, config } = createApp();
  server.listen(config.port, config.host, () => {
    console.log(`MotionFoundry server listening on http://${config.host}:${config.port}`);
    console.log(`Storage root: ${config.paths.storageRoot}`);
    console.log(`Max upload size: ${config.maxUploadBytes} bytes`);
  });

  const shutdown = (sig) => {
    console.log(`\nReceived ${sig}, shutting down MotionFoundry cleanly...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = { createApp };
