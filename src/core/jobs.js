const crypto = require('crypto');
const EventEmitter = require('events');
const { StorageError } = require('../storage');

/**
 * Persistent SQLite-backed Job Queue & Task Runner.
 * - Survives server restarts (marks interrupted `running` jobs as `queued` on recovery or records recovery event).
 * - Streams real-time progress events via EventEmitter (used by `/api/jobs/stream` SSE).
 * - Supports synchronous wait (`waitForJob`) for CLI / MCP tool calls that want immediate completion,
 *   as well as non-blocking async polling (`get_job_status`).
 */
class JobQueueService extends EventEmitter {
  constructor(coreDb, authService, { concurrency = 2, autoRecover = true } = {}) {
    super();
    this.db = coreDb.db;
    this.auth = authService;
    this.concurrency = concurrency;
    this.handlers = new Map(); // key `${engine}:${operation}` -> async fn(job, helpers)
    this.activeCount = 0;
    this.closed = false;

    if (autoRecover) {
      this.recoverInterruptedJobs();
    }
  }

  registerHandler(engine, operation, fn) {
    this.handlers.set(`${engine}:${operation}`, fn);
  }

  recoverInterruptedJobs() {
    const running = this.db.prepare(`SELECT id, title FROM jobs WHERE status = 'running'`).all();
    const now = new Date().toISOString();
    for (const r of running) {
      this.db
        .prepare(`UPDATE jobs SET status = 'queued', progress = 0, updated_at = ? WHERE id = ?`)
        .run(now, r.id);
      this.appendEvent(r.id, {
        level: 'warn',
        progress: 0,
        message: 'Server restarted while job was running — automatically re-queued for recovery.'
      });
    }
    if (running.length > 0) {
      setImmediate(() => this._pump());
    }
    return running.length;
  }

  enqueue({
    projectId = null,
    type = 'engine_task',
    engine,
    operation,
    title,
    input = {},
    requestedBy = 'local-studio'
  }) {
    const key = `${engine}:${operation}`;
    if (!this.handlers.has(key)) {
      throw new StorageError(`Unknown engine operation "${key}".`, 400, 'UNKNOWN_ENGINE_OPERATION');
    }

    let resolvedProjectId = null;
    if (projectId) {
      const pRow = this.db
        .prepare(`SELECT id FROM projects WHERE id = ? OR slug = ?`)
        .get(String(projectId), String(projectId));
      if (!pRow) {
        throw new StorageError(`Project "${projectId}" not found.`, 404, 'PROJECT_NOT_FOUND');
      }
      resolvedProjectId = pRow.id;
    }

    const id = `job_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const jobTitle = title || `${engine}.${operation}`;

    this.db
      .prepare(
        `INSERT INTO jobs (id, project_id, type, engine, operation, status, progress, title, input_json, requested_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?, ?)`
      )
      .run(id, resolvedProjectId, type, engine, operation, jobTitle, JSON.stringify(input || {}), requestedBy, now, now);

    this.appendEvent(id, {
      level: 'info',
      progress: 0,
      message: `Job queued: ${jobTitle}`
    });

    if (this.auth) {
      this.auth.logAudit({
        actor: requestedBy,
        scope: 'engines:execute',
        action: 'job.enqueue',
        target: id,
        details: { engine, operation, projectId }
      });
    }

    const job = this.getJob(id);
    this.emit('job_updated', job);
    setImmediate(() => this._pump());
    return job;
  }

  appendEvent(jobId, { level = 'info', progress = null, message, data = null }) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO job_events (job_id, level, progress, message, data_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(jobId, level, progress, String(message), data ? JSON.stringify(data) : null, now);

    if (progress !== null && Number.isFinite(Number(progress))) {
      const clamped = Math.max(0, Math.min(100, Number(progress)));
      this.db
        .prepare(`UPDATE jobs SET progress = ?, updated_at = ? WHERE id = ?`)
        .run(clamped, now, jobId);
    }

    const evt = {
      jobId,
      level,
      progress,
      message: String(message),
      data,
      createdAt: now
    };
    this.emit('job_event', evt);
    return evt;
  }

  getJob(jobId, { includeEvents = true } = {}) {
    const r = this.db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(String(jobId));
    if (!r) {
      throw new StorageError(`Job "${jobId}" not found.`, 404, 'JOB_NOT_FOUND');
    }
    const mapped = this._mapJob(r);
    if (includeEvents) {
      mapped.events = this.db
        .prepare(`SELECT * FROM job_events WHERE job_id = ? ORDER BY id ASC`)
        .all(r.id)
        .map((e) => ({
          id: e.id,
          level: e.level,
          progress: e.progress,
          message: e.message,
          data: e.data_json ? JSON.parse(e.data_json) : null,
          createdAt: e.created_at
        }));
    }
    return mapped;
  }

  listJobs({ projectId = null, status = null, limit = 50 } = {}) {
    const lim = Math.max(1, Math.min(200, Number(limit) || 50));
    let rows;
    if (projectId && status) {
      rows = this.db
        .prepare(`SELECT * FROM jobs WHERE project_id = ? AND status = ? ORDER BY created_at DESC LIMIT ?`)
        .all(projectId, status, lim);
    } else if (projectId) {
      rows = this.db
        .prepare(`SELECT * FROM jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?`)
        .all(projectId, lim);
    } else if (status) {
      rows = this.db
        .prepare(`SELECT * FROM jobs WHERE status = ? ORDER BY created_at DESC LIMIT ?`)
        .all(status, lim);
    } else {
      rows = this.db.prepare(`SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?`).all(lim);
    }
    return rows.map((r) => this._mapJob(r));
  }

  waitForJob(jobId, timeoutMs = 180000) {
    return new Promise((resolve, reject) => {
      const check = () => {
        try {
          const j = this.getJob(jobId);
          if (j.status === 'completed') {
            cleanup();
            return resolve(j);
          }
          if (j.status === 'failed' || j.status === 'cancelled') {
            cleanup();
            return reject(new StorageError(j.error || `Job ${j.status}`, 500, 'JOB_FAILED'));
          }
        } catch (err) {
          cleanup();
          return reject(err);
        }
      };

      const onUpdate = (j) => {
        if (j.id === jobId) check();
      };

      const timer = setTimeout(() => {
        cleanup();
        reject(new StorageError(`Timed out waiting for job "${jobId}".`, 504, 'JOB_TIMEOUT'));
      }, timeoutMs);

      const cleanup = () => {
        clearTimeout(timer);
        this.off('job_updated', onUpdate);
      };

      this.on('job_updated', onUpdate);
      check();
    });
  }

  async _pump() {
    if (this.closed || this.activeCount >= this.concurrency) return;

    const nextRow = this.db
      .prepare(`SELECT * FROM jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1`)
      .get();
    if (!nextRow) return;

    const key = `${nextRow.engine}:${nextRow.operation}`;
    const handler = this.handlers.get(key);
    const now = new Date().toISOString();

    if (!handler) {
      this.db
        .prepare(`UPDATE jobs SET status = 'failed', error_text = ?, completed_at = ?, updated_at = ? WHERE id = ?`)
        .run(`Missing handler for ${key}`, now, now, nextRow.id);
      this.emit('job_updated', this.getJob(nextRow.id));
      return;
    }

    this.activeCount += 1;
    this.db
      .prepare(`UPDATE jobs SET status = 'running', started_at = ?, progress = 5, updated_at = ? WHERE id = ?`)
      .run(now, now, nextRow.id);
    this.appendEvent(nextRow.id, { level: 'info', progress: 5, message: `Started ${key}` });
    this.emit('job_updated', this.getJob(nextRow.id, { includeEvents: false }));

    const jobObj = this._mapJob(this.db.prepare(`SELECT * FROM jobs WHERE id = ?`).get(nextRow.id));

    setImmediate(() => this._pump());

    try {
      const helpers = {
        reportProgress: (progress, message, data = null) => {
          this.appendEvent(jobObj.id, { level: 'info', progress, message, data });
          this.emit('job_updated', this.getJob(jobObj.id, { includeEvents: false }));
        }
      };

      const result = await handler(jobObj, helpers);
      const doneAt = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE jobs SET status = 'completed', progress = 100, result_json = ?, completed_at = ?, updated_at = ? WHERE id = ?`
        )
        .run(JSON.stringify(result || {}), doneAt, doneAt, jobObj.id);
      this.appendEvent(jobObj.id, { level: 'info', progress: 100, message: 'Completed successfully.' });
    } catch (err) {
      const failAt = new Date().toISOString();
      const msg = err && err.message ? err.message : String(err);
      this.db
        .prepare(
          `UPDATE jobs SET status = 'failed', error_text = ?, completed_at = ?, updated_at = ? WHERE id = ?`
        )
        .run(msg, failAt, failAt, jobObj.id);
      this.appendEvent(jobObj.id, { level: 'error', message: `Failed: ${msg}` });
    } finally {
      this.activeCount -= 1;
      try {
        if (!this.closed && this.db) {
          this.emit('job_updated', this.getJob(jobObj.id));
        }
      } catch {}
      setImmediate(() => this._pump());
    }
  }

  shutdown() {
    this.closed = true;
  }

  _mapJob(r) {
    return {
      id: r.id,
      projectId: r.project_id,
      type: r.type,
      engine: r.engine,
      operation: r.operation,
      status: r.status,
      progress: r.progress,
      title: r.title,
      input: JSON.parse(r.input_json || '{}'),
      result: r.result_json ? JSON.parse(r.result_json) : null,
      error: r.error_text || null,
      requestedBy: r.requested_by,
      createdAt: r.created_at,
      startedAt: r.started_at,
      completedAt: r.completed_at,
      updatedAt: r.updated_at
    };
  }
}

module.exports = { JobQueueService };
