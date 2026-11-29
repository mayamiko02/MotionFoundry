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
const { createPlatformServices } = require('./core/bootstrap');
const { buildOpenApiSpec } = require('./core/openapi');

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
  const services = createPlatformServices(configOverrides);
  const {
    config,
    storage,
    skillsService,
    backupService,
    mediaToolsService,
    authService,
    projectService,
    jobQueue,
    engineRegistry,
    exporterService,
    workflowService,
    nativeSkills,
    repoManager,
    mcpServer,
    adapterConfigs
  } = services;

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
        authService.authenticateRequest(req, 'capabilities:read');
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
        authService.authenticateRequest(req, 'admin');
        const body = await readJsonBody(req);
        if (body.maxUploadBytes !== undefined) {
          const val = Number(body.maxUploadBytes);
          if (!Number.isFinite(val) || val < 1024 || val > 20 * 1024 * 1024 * 1024) {
            throw new StorageError('maxUploadBytes must be between 1 KB and 20 GB.', 400, 'INVALID_LIMIT');
          }
          runtimeMaxUploadBytes = Math.floor(val);
        }
        if (body.storageQuotaBytes !== undefined) {
          const qVal = Number(body.storageQuotaBytes);
          if (!Number.isFinite(qVal) || qVal < 10 * 1024 * 1024 || qVal > 500 * 1024 * 1024 * 1024 * 1024) {
            throw new StorageError('storageQuotaBytes must be between 10 MB and 500 TB.', 400, 'INVALID_QUOTA');
          }
          config.storageQuotaBytes = Math.floor(qVal);
        }
        return sendJson(res, 200, {
          maxUploadBytes: runtimeMaxUploadBytes,
          storageQuotaBytes: config.storageQuotaBytes
        });
      }

      if (pathname === '/api/storage/purge-temp' && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'admin');
        let freedBytes = 0;
        let removedCount = 0;
        if (fs.existsSync(config.paths.temp)) {
          for (const entry of fs.readdirSync(config.paths.temp)) {
            if (entry === '.gitkeep') continue;
            const fp = path.join(config.paths.temp, entry);
            try {
              const st = fs.statSync(fp);
              freedBytes += st.isFile() ? st.size : 0;
              fs.rmSync(fp, { recursive: true, force: true });
              removedCount += 1;
            } catch {}
          }
        }
        authService.logAudit({
          actor: ctx.actor,
          scope: 'admin',
          action: 'storage.purge_temp',
          details: { removedCount, freedBytes }
        });
        return sendJson(res, 200, { purged: true, removedCount, freedBytes });
      }

      if (pathname === '/api/overview' && method === 'GET') {
        authService.authenticateRequest(req, 'capabilities:read');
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
        authService.authenticateRequest(req, 'media:read');
        const relPath = parsedUrl.searchParams.get('path') || '';
        const listing = storage.listDirectory(relPath);
        return sendJson(res, 200, listing);
      }

      if (pathname === '/api/folders' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
        const body = await readJsonBody(req);
        const created = storage.createFolder(body.parentPath || '', body.name || '');
        return sendJson(res, 201, { item: created });
      }

      if (pathname === '/api/files/rename' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
        const body = await readJsonBody(req);
        const updated = storage.renameEntry(body.path || '', body.newName || '');
        return sendJson(res, 200, { item: updated });
      }

      if (pathname === '/api/files/delete' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
        const body = await readJsonBody(req);
        const result = storage.deleteEntry(body.path || '', { permanent: Boolean(body.permanent) });
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/upload' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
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
        authService.authenticateRequest(req, 'media:read');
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
        authService.authenticateRequest(req, 'media:read');
        return sendJson(res, 200, { items: storage.listTrash() });
      }

      if (pathname === '/api/trash/restore' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
        const body = await readJsonBody(req);
        const restored = storage.restoreTrashItem(body.id);
        return sendJson(res, 200, { item: restored });
      }

      if (pathname === '/api/trash/purge' && method === 'POST') {
        authService.authenticateRequest(req, 'media:write');
        const body = await readJsonBody(req);
        const result = storage.emptyTrashItem(body.id);
        return sendJson(res, 200, result);
      }

      // --- SKILLS LIBRARY ROUTES ---
      if (pathname === '/api/skills' && method === 'GET') {
        authService.authenticateRequest(req, 'skills:read');
        return sendJson(res, 200, { skills: skillsService.listSkills() });
      }

      if (pathname === '/api/skills/manual' && method === 'POST') {
        authService.authenticateRequest(req, 'skills:write');
        const body = await readJsonBody(req);
        const skill = skillsService.createManualSkill(body);
        return sendJson(res, 201, { skill });
      }

      if (pathname === '/api/skills/github' && method === 'POST') {
        authService.authenticateRequest(req, 'skills:write');
        const body = await readJsonBody(req);
        const skill = await skillsService.importFromGitHub(body);
        return sendJson(res, 201, { skill });
      }

      if (pathname === '/api/skills/upload' && method === 'POST') {
        authService.authenticateRequest(req, 'skills:write');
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

      const skillMatch =
        !pathname.startsWith('/api/skills/native') &&
        !pathname.startsWith('/api/skills/audit') &&
        !pathname.startsWith('/api/skills/library') &&
        pathname.match(/^\/api\/skills\/([A-Za-z0-9_.-]+)(?:\/(inspect|extract-nested))?$/);
      if (skillMatch) {
        const skillId = skillMatch[1];
        const subAction = skillMatch[2];

        if (subAction === 'inspect' && method === 'POST') {
          authService.authenticateRequest(req, 'skills:write');
          const skill = skillsService.reinspectSkill(skillId);
          return sendJson(res, 200, { skill });
        }
        if (subAction === 'extract-nested' && method === 'POST') {
          authService.authenticateRequest(req, 'skills:write');
          const body = await readJsonBody(req);
          const extracted = skillsService.extractChildSkillsFromRepo(skillId, {
            folderPrefix: body.folderPrefix || ''
          });
          return sendJson(res, 201, { count: extracted.length, extracted });
        }
        if (!subAction && method === 'GET') {
          authService.authenticateRequest(req, 'skills:read');
          return sendJson(res, 200, { skill: skillsService.getSkill(skillId) });
        }
        if (!subAction && method === 'PATCH') {
          authService.authenticateRequest(req, 'skills:write');
          const body = await readJsonBody(req);
          const skill = skillsService.updateSkill(skillId, body);
          return sendJson(res, 200, { skill });
        }
        if (!subAction && method === 'DELETE') {
          authService.authenticateRequest(req, 'skills:write');
          const result = skillsService.deleteSkill(skillId);
          return sendJson(res, 200, result);
        }
      }

      // --- BACKUP & RECOVERY ROUTES ---
      if (pathname === '/api/backups' && method === 'GET') {
        authService.authenticateRequest(req, 'admin');
        return sendJson(res, 200, { backups: backupService.listBackups() });
      }

      if (pathname === '/api/backups' && method === 'POST') {
        authService.authenticateRequest(req, 'admin');
        const body = await readJsonBody(req);
        const backup = await backupService.createBackup(body.label || '');
        return sendJson(res, 201, { backup });
      }

      if (pathname === '/api/backups/restore' && method === 'POST') {
        authService.authenticateRequest(req, 'admin');
        const body = await readJsonBody(req);
        const result = await backupService.restoreBackup(body.name || '');
        storage.ensureStructure();
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/backups/download' && method === 'GET') {
        authService.authenticateRequest(req, 'admin');
        const name = parsedUrl.searchParams.get('name') || '';
        const full = backupService.getBackupFilePath(name);
        return streamFileWithRanges(req, res, full, {
          mime: 'application/gzip',
          downloadName: path.basename(full)
        });
      }

      if (pathname === '/api/backups/delete' && method === 'POST') {
        authService.authenticateRequest(req, 'admin');
        const body = await readJsonBody(req);
        const result = backupService.deleteBackup(body.name || '');
        return sendJson(res, 200, result);
      }

      // --- STREAMABLE HTTP MCP ENDPOINT (POST JSON-RPC 2.0 + GET SSE) ---
      if (pathname === '/mcp') {
        const authCtx = authService.authenticateRequest(req);
        if (method === 'POST') {
          const rpcBody = await readJsonBody(req, 4 * 1024 * 1024);
          const rpcRes = await mcpServer.handleJsonRpc(rpcBody, authCtx);
          if (rpcRes === null) {
            res.writeHead(202, SECURITY_HEADERS);
            return res.end();
          }
          return sendJson(res, 200, rpcRes);
        }
        if (method === 'GET') {
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive'
          });
          res.write(`event: endpoint\ndata: /mcp\n\n`);
          const hb = setInterval(() => res.write(`: heartbeat\n\n`), 20000);
          req.on('close', () => clearInterval(hb));
          return;
        }
      }

      // --- OPENAPI 3.1 & CAPABILITIES DISCOVERY ---
      if (pathname === '/api/openapi.json' && method === 'GET') {
        const base = `http://${req.headers.host || `127.0.0.1:${config.port}`}`;
        return sendJson(res, 200, buildOpenApiSpec(base));
      }

      if (pathname === '/api/capabilities' && method === 'GET') {
        authService.authenticateRequest(req, 'capabilities:read');
        const force = parsedUrl.searchParams.get('refresh') === '1';
        const caps = await engineRegistry.inspectCapabilities({ forceRefresh: force });
        return sendJson(res, 200, {
          ...caps,
          nativeSkillsCount: nativeSkills.listNativeSkills({ onlyEnabled: true }).length,
          workflowsCount: workflowService.listWorkflows().length,
          projectsCount: projectService.listProjects().length
        });
      }

      if (pathname === '/api/agents/adapters' && method === 'GET') {
        authService.authenticateRequest(req, 'capabilities:read');
        return sendJson(res, 200, { adapters: adapterConfigs });
      }

      // --- PROJECTS & EXPORT PACKAGING ---
      if (pathname === '/api/projects' && method === 'GET') {
        authService.authenticateRequest(req, 'projects:read');
        return sendJson(res, 200, { projects: projectService.listProjects() });
      }

      if (pathname === '/api/projects' && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'projects:write');
        const body = await readJsonBody(req);
        const project = projectService.createProject({ ...body, actor: ctx.actor });
        if (Array.isArray(body.importMediaPaths)) {
          for (const rel of body.importMediaPaths) {
            projectService.registerExistingFile(project.id, {
              relPath: rel,
              role: 'source_media',
              copyIntoProject: Boolean(body.copyIntoProject)
            });
          }
        }
        return sendJson(res, 201, { project: projectService.getProject(project.id) });
      }

      const projMatch = pathname.match(/^\/api\/projects\/([A-Za-z0-9_.-]+)(?:\/(assets|export|versions))?$/);
      if (projMatch) {
        const projId = projMatch[1];
        const sub = projMatch[2];
        if (!sub && method === 'GET') {
          authService.authenticateRequest(req, 'projects:read');
          const project = projectService.getProject(projId);
          const jobs = jobQueue.listJobs({ projectId: project.id, limit: 25 });
          return sendJson(res, 200, { project, jobs });
        }
        if (!sub && method === 'PATCH') {
          const ctx = authService.authenticateRequest(req, 'projects:write');
          const body = await readJsonBody(req);
          const project = projectService.updateProject(projId, body, ctx.actor);
          return sendJson(res, 200, { project });
        }
        if (sub === 'assets' && method === 'GET') {
          authService.authenticateRequest(req, 'projects:read');
          const role = parsedUrl.searchParams.get('role') || null;
          return sendJson(res, 200, { assets: projectService.listProjectAssets(projId, role) });
        }
        if (sub === 'assets' && method === 'POST') {
          authService.authenticateRequest(req, 'projects:write');
          const body = await readJsonBody(req, 10 * 1024 * 1024);
          const asset =
            body.content !== undefined
              ? projectService.writeProjectFile(projId, body)
              : projectService.registerExistingFile(projId, body);
          return sendJson(res, 201, { asset });
        }
        if (sub === 'export' && method === 'POST') {
          const ctx = authService.authenticateRequest(req, 'projects:write');
          const body = await readJsonBody(req);
          const exported = exporterService.exportProjectPackage(projId, {
            includeLargeSources: body.includeLargeSources !== false,
            actor: ctx.actor
          });
          return sendJson(res, 201, exported);
        }
      }

      // --- JOB QUEUE & REAL-TIME SSE STREAM ---
      if (pathname === '/api/jobs/stream' && method === 'GET') {
        authService.authenticateRequest(req, 'projects:read');
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive'
        });
        const onJobUpdated = (job) => res.write(`event: job_updated\ndata: ${JSON.stringify(job)}\n\n`);
        const onJobEvent = (evt) => res.write(`event: job_event\ndata: ${JSON.stringify(evt)}\n\n`);
        jobQueue.on('job_updated', onJobUpdated);
        jobQueue.on('job_event', onJobEvent);
        res.write(`event: connected\ndata: ${JSON.stringify({ status: 'listening' })}\n\n`);
        const hb = setInterval(() => res.write(`: keepalive\n\n`), 15000);
        req.on('close', () => {
          clearInterval(hb);
          jobQueue.off('job_updated', onJobUpdated);
          jobQueue.off('job_event', onJobEvent);
        });
        return;
      }

      if (pathname === '/api/jobs' && method === 'GET') {
        authService.authenticateRequest(req, 'projects:read');
        const projectId = parsedUrl.searchParams.get('projectId') || null;
        const status = parsedUrl.searchParams.get('status') || null;
        const limit = Number(parsedUrl.searchParams.get('limit') || 50);
        return sendJson(res, 200, { jobs: jobQueue.listJobs({ projectId, status, limit }) });
      }

      if (pathname === '/api/jobs' && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'engines:execute');
        const body = await readJsonBody(req);
        const enqueued = jobQueue.enqueue({
          projectId: body.projectId || null,
          type: body.type || 'engine_task',
          engine: body.engine,
          operation: body.operation,
          title: body.title,
          input: body.input || {},
          requestedBy: ctx.actor
        });
        if (body.wait) {
          const finished = await jobQueue.waitForJob(enqueued.id, Number(body.timeoutMs) || 300000);
          return sendJson(res, 200, { job: finished });
        }
        return sendJson(res, 202, { job: enqueued });
      }

      const jobMatch = pathname.match(/^\/api\/jobs\/([A-Za-z0-9_.-]+)$/);
      if (jobMatch && method === 'GET') {
        authService.authenticateRequest(req, 'projects:read');
        return sendJson(res, 200, { job: jobQueue.getJob(jobMatch[1]) });
      }

      // --- COMPOSABLE WORKFLOWS ---
      if (pathname === '/api/workflows' && method === 'GET') {
        authService.authenticateRequest(req, 'projects:read');
        return sendJson(res, 200, { workflows: workflowService.listWorkflows() });
      }

      if (pathname === '/api/workflows' && method === 'POST') {
        authService.authenticateRequest(req, 'projects:write');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { workflow: workflowService.createWorkflow(body) });
      }

      const wfExecMatch = pathname.match(/^\/api\/workflows\/([A-Za-z0-9_.-]+)\/execute$/);
      if (wfExecMatch && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'engines:execute');
        const body = await readJsonBody(req);
        const job = workflowService.enqueueWorkflow(wfExecMatch[1], body.params || body.input || {}, ctx.actor);
        if (body.wait) {
          const done = await jobQueue.waitForJob(job.id, 300000);
          return sendJson(res, 200, { job: done });
        }
        return sendJson(res, 202, { job });
      }

      // --- NATIVE MOTIONFOUNDRY SKILLS & 952-SKILL ENGINEERING AUDITOR ---
      if (pathname === '/api/skills/native' && method === 'GET') {
        authService.authenticateRequest(req, 'skills:read');
        const q = parsedUrl.searchParams.get('q') || null;
        const category = parsedUrl.searchParams.get('category') || null;
        const onlyEnabled = parsedUrl.searchParams.get('onlyEnabled') === '1';
        return sendJson(res, 200, { skills: nativeSkills.listNativeSkills({ query: q, category, onlyEnabled }) });
      }

      const nativeSkillMatch = pathname.match(/^\/api\/skills\/native\/([A-Za-z0-9_.-]+)(?:\/(execute|toggle))?$/);
      if (nativeSkillMatch) {
        const nId = nativeSkillMatch[1];
        const nAct = nativeSkillMatch[2];
        if (!nAct && method === 'GET') {
          authService.authenticateRequest(req, 'skills:read');
          return sendJson(res, 200, { skill: nativeSkills.getNativeSkill(nId) });
        }
        if (nAct === 'toggle' && method === 'POST') {
          authService.authenticateRequest(req, 'skills:write');
          const body = await readJsonBody(req);
          return sendJson(res, 200, { skill: nativeSkills.setSkillEnabled(nId, Boolean(body.enabled)) });
        }
        if (nAct === 'execute' && method === 'POST') {
          const ctx = authService.authenticateRequest(req, 'engines:execute');
          const body = await readJsonBody(req);
          const job = nativeSkills.executeNativeSkill(nId, body.input || {}, ctx.actor);
          if (body.wait) {
            const done = await jobQueue.waitForJob(job.id, 300000);
            return sendJson(res, 200, { job: done });
          }
          return sendJson(res, 202, { job });
        }
      }

      if (pathname === '/api/skills/audit' && method === 'GET') {
        authService.authenticateRequest(req, 'skills:read');
        const q = parsedUrl.searchParams.get('q') || '';
        const limit = Number(parsedUrl.searchParams.get('limit') || 60);
        const offset = Number(parsedUrl.searchParams.get('offset') || 0);
        return sendJson(res, 200, nativeSkills.auditImportedCatalogue({ query: q, limit, offset }));
      }

      if (pathname === '/api/skills/library' && method === 'GET') {
        authService.authenticateRequest(req, 'skills:read');
        return sendJson(
          res,
          200,
          nativeSkills.queryMigratedLibrary({
            query: parsedUrl.searchParams.get('q') || '',
            category: parsedUrl.searchParams.get('category') || '',
            disposition: parsedUrl.searchParams.get('disposition') || '',
            license: parsedUrl.searchParams.get('license') || '',
            candidacy: parsedUrl.searchParams.get('candidacy') || '',
            limit: Number(parsedUrl.searchParams.get('limit') || 100),
            offset: Number(parsedUrl.searchParams.get('offset') || 0)
          })
        );
      }

      const libEntryMatch = pathname.match(/^\/api\/skills\/library\/([A-Za-z0-9_.-]+)$/);
      if (libEntryMatch && method === 'GET') {
        authService.authenticateRequest(req, 'skills:read');
        return sendJson(res, 200, nativeSkills.getMigratedLibraryEntry(decodeURIComponent(libEntryMatch[1])));
      }

      // --- REPOSITORY & DEPENDENCY MANAGER + APPROVAL GATES ---
      if (pathname === '/api/repos' && method === 'GET') {
        authService.authenticateRequest(req, 'repos:read');
        return sendJson(res, 200, { repositories: repoManager.listRepositories() });
      }

      if (pathname === '/api/repos/search' && method === 'GET') {
        authService.authenticateRequest(req, 'repos:read');
        const q = parsedUrl.searchParams.get('q') || '';
        const items = await repoManager.searchGitHub(q);
        return sendJson(res, 200, { items });
      }

      if (pathname === '/api/repos' && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'repos:manage');
        const body = await readJsonBody(req);
        const reqRes = repoManager.requestRepositoryInstall({
          ownerRepo: body.ownerRepo,
          repoUrl: body.repoUrl || null,
          requestedBy: ctx.actor
        });
        return sendJson(res, 202, reqRes);
      }

      const repoActMatch = pathname.match(/^\/api\/repos\/([A-Za-z0-9_.-]+)\/(install|rollback)$/);
      if (repoActMatch && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'repos:manage');
        const rId = repoActMatch[1];
        const rAct = repoActMatch[2];
        const body = await readJsonBody(req);
        if (rAct === 'install') {
          const installed = await repoManager.installApprovedRepository(rId, {
            approvalId: body.approvalId || null,
            localArchivePath: body.localArchivePath || null,
            versionLabel: body.versionLabel || null,
            commitSha: body.commitSha || null,
            actor: ctx.actor
          });
          return sendJson(res, 200, { repository: installed });
        }
        if (rAct === 'rollback') {
          const rolled = repoManager.rollbackRepository(rId, ctx.actor);
          return sendJson(res, 200, { repository: rolled });
        }
      }

      if (pathname === '/api/approvals' && method === 'GET') {
        authService.authenticateRequest(req, 'approvals:manage');
        const status = parsedUrl.searchParams.get('status') || null;
        return sendJson(res, 200, { approvals: authService.listApprovals(status) });
      }

      const apprDecideMatch = pathname.match(/^\/api\/approvals\/([A-Za-z0-9_.-]+)\/decide$/);
      if (apprDecideMatch && method === 'POST') {
        const ctx = authService.authenticateRequest(req, 'approvals:manage');
        const body = await readJsonBody(req);
        const updated = authService.decideApproval(apprDecideMatch[1], {
          decision: body.decision,
          decidedBy: ctx.actor,
          note: body.note || ''
        });
        return sendJson(res, 200, { approval: updated });
      }

      // --- AUTH TOKENS & AUDIT LOGS ---
      if (pathname === '/api/auth/tokens' && method === 'GET') {
        authService.authenticateRequest(req, 'admin');
        return sendJson(res, 200, { tokens: authService.listTokens() });
      }

      if (pathname === '/api/auth/tokens' && method === 'POST') {
        authService.authenticateRequest(req, 'admin');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { token: authService.createToken(body) });
      }

      const tokRevokeMatch = pathname.match(/^\/api\/auth\/tokens\/([A-Za-z0-9_.-]+)$/);
      if (tokRevokeMatch && method === 'DELETE') {
        authService.authenticateRequest(req, 'admin');
        return sendJson(res, 200, authService.revokeToken(tokRevokeMatch[1]));
      }

      if (pathname === '/api/audit' && method === 'GET') {
        authService.authenticateRequest(req, 'admin');
        const limit = Number(parsedUrl.searchParams.get('limit') || 80);
        return sendJson(res, 200, { logs: authService.listAuditLogs(limit) });
      }

      // --- CREATIVE MEDIA TOOLCHAIN ROUTES (MediaInfo / PySceneDetect / OpenTimelineIO / FFmpeg / GSAP / HyperFrames / Remotion) ---
      if (pathname === '/api/toolchain' && method === 'GET') {
        authService.authenticateRequest(req, 'capabilities:read');
        const status = await mediaToolsService.getStatus();
        return sendJson(res, 200, status);
      }

      if (pathname === '/api/tools/mediainfo' && method === 'POST') {
        authService.authenticateRequest(req, 'media:read');
        const body = await readJsonBody(req);
        const report = await mediaToolsService.inspectMediaInfo(body.path || '');
        return sendJson(res, 200, report);
      }

      if (pathname === '/api/tools/scenes' && method === 'POST') {
        authService.authenticateRequest(req, 'engines:execute');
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

  const origClose = server.close.bind(server);
  server.close = (cb) => {
    services.shutdown();
    return origClose(cb);
  };

  return { server, ...services };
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
