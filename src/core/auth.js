const crypto = require('crypto');
const { StorageError } = require('../storage');

const ALL_SCOPES = [
  'capabilities:read',
  'projects:read',
  'projects:write',
  'media:read',
  'media:write',
  'engines:execute',
  'skills:read',
  'skills:write',
  'repos:read',
  'repos:manage',
  'approvals:manage',
  'admin'
];

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

class AuthAndAuditService {
  constructor(coreDb, config) {
    this.db = coreDb.db;
    this.config = config;
    // Allow explicit strict remote auth mode via MF_REQUIRE_AUTH=1;
    // by default, same-origin browser Studio UI & loopback work seamlessly while Bearer tokens enforce exact scopes.
    this.requireRemoteAuth = process.env.MF_REQUIRE_AUTH === '1' || Boolean(config.requireAuth);
  }

  logAudit({ actor = 'local-studio', scope = 'system', action, target = '', status = 'ok', details = {} }) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO audit_logs (actor, scope, action, target, status, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(actor, scope, action, target, status, JSON.stringify(details || {}), now);
  }

  listAuditLogs(limit = 100) {
    const rows = this.db
      .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?`)
      .all(Math.max(1, Math.min(500, Number(limit) || 100)));
    return rows.map((r) => ({
      id: r.id,
      actor: r.actor,
      scope: r.scope,
      action: r.action,
      target: r.target,
      status: r.status,
      details: JSON.parse(r.details_json || '{}'),
      createdAt: r.created_at
    }));
  }

  createToken({ name, agentType = 'generic', scopes = null }) {
    if (!name || !String(name).trim()) {
      throw new StorageError('Token name is required.', 400, 'INVALID_TOKEN_NAME');
    }
    const effectiveScopes = Array.isArray(scopes) && scopes.length > 0
      ? scopes.filter((s) => ALL_SCOPES.includes(s))
      : [
          'capabilities:read',
          'projects:read',
          'projects:write',
          'media:read',
          'media:write',
          'engines:execute',
          'skills:read'
        ];

    const id = `tok_${crypto.randomBytes(6).toString('hex')}`;
    const secret = `mf_${crypto.randomBytes(24).toString('hex')}`;
    const prefix = secret.slice(0, 10);
    const hash = hashToken(secret);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO api_tokens (id, name, agent_type, token_prefix, token_hash, scopes_json, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(id, String(name).trim(), String(agentType), prefix, hash, JSON.stringify(effectiveScopes), now);

    this.logAudit({
      actor: 'admin',
      scope: 'admin',
      action: 'token.create',
      target: id,
      details: { name, agentType, scopes: effectiveScopes }
    });

    return {
      id,
      name: String(name).trim(),
      agentType: String(agentType),
      tokenPrefix: prefix,
      token: secret, // Returned ONCE at creation time
      secretToken: secret,
      scopes: effectiveScopes,
      active: true,
      createdAt: now
    };
  }

  listTokens() {
    const rows = this.db.prepare(`SELECT * FROM api_tokens ORDER BY created_at DESC`).all();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      agentType: r.agent_type,
      tokenPrefix: r.token_prefix,
      scopes: JSON.parse(r.scopes_json || '[]'),
      active: Boolean(r.active),
      lastUsedAt: r.last_used_at,
      createdAt: r.created_at
    }));
  }

  revokeToken(id) {
    const res = this.db.prepare(`UPDATE api_tokens SET active = 0 WHERE id = ?`).run(id);
    if (res.changes === 0) {
      throw new StorageError('API token not found.', 404, 'TOKEN_NOT_FOUND');
    }
    this.logAudit({ actor: 'admin', scope: 'admin', action: 'token.revoke', target: id });
    return { revoked: true, id };
  }

  authenticateRequest(req, requiredScope = null) {
    const authHeader = req.headers && (req.headers.authorization || req.headers['x-mf-token']);
    if (authHeader) {
      const raw = String(authHeader).replace(/^Bearer\s+/i, '').trim();
      const hash = hashToken(raw);
      const row = this.db.prepare(`SELECT * FROM api_tokens WHERE token_hash = ? AND active = 1`).get(hash);
      if (!row) {
        throw new StorageError('Invalid or revoked MotionFoundry API token.', 401, 'UNAUTHORIZED');
      }
      const scopes = JSON.parse(row.scopes_json || '[]');
      if (requiredScope && !scopes.includes('admin') && !scopes.includes(requiredScope)) {
        throw new StorageError(
          `Insufficient token scope: requires "${requiredScope}".`,
          403,
          'FORBIDDEN_SCOPE'
        );
      }
      this.db
        .prepare(`UPDATE api_tokens SET last_used_at = ? WHERE id = ?`)
        .run(new Date().toISOString(), row.id);
      return {
        authenticated: true,
        actor: `token:${row.name} (${row.agent_type})`,
        agentType: row.agent_type,
        scopes
      };
    }

    // No Bearer token supplied:
    if (this.requireRemoteAuth) {
      const remote = (req.socket && req.socket.remoteAddress) || '';
      const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      if (!isLoopback) {
        throw new StorageError('Authentication token required for remote requests.', 401, 'AUTH_REQUIRED');
      }
    }

    return {
      authenticated: false,
      actor: 'local-studio',
      agentType: 'studio-ui',
      scopes: ALL_SCOPES
    };
  }

  // --- APPROVAL GATES ---
  createApproval({ actionType, targetRef, summary, payload = {}, riskLevel = 'medium', requestedBy = 'agent' }) {
    const id = `appr_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO approvals (id, action_type, target_ref, summary, payload_json, risk_level, status, requested_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(id, actionType, targetRef, summary, JSON.stringify(payload), riskLevel, requestedBy, now);

    this.logAudit({
      actor: requestedBy,
      scope: 'approvals:manage',
      action: 'approval.request',
      target: id,
      details: { actionType, targetRef, riskLevel }
    });
    return this.getApproval(id);
  }

  getApproval(id) {
    const r = this.db.prepare(`SELECT * FROM approvals WHERE id = ?`).get(id);
    if (!r) throw new StorageError(`Approval "${id}" not found.`, 404, 'APPROVAL_NOT_FOUND');
    return this._mapApproval(r);
  }

  listApprovals(status = null) {
    const rows = status
      ? this.db.prepare(`SELECT * FROM approvals WHERE status = ? ORDER BY created_at DESC`).all(status)
      : this.db.prepare(`SELECT * FROM approvals ORDER BY created_at DESC`).all();
    return rows.map((r) => this._mapApproval(r));
  }

  decideApproval(id, { decision, decidedBy = 'studio-operator', note = '' }) {
    if (!['approved', 'rejected'].includes(decision)) {
      throw new StorageError('Decision must be "approved" or "rejected".', 400, 'INVALID_DECISION');
    }
    const existing = this.getApproval(id);
    if (existing.status !== 'pending') {
      throw new StorageError(`Approval "${id}" is already ${existing.status}.`, 400, 'ALREADY_DECIDED');
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE approvals SET status = ?, decided_by = ?, decision_note = ?, decided_at = ? WHERE id = ?`
      )
      .run(decision, decidedBy, note, now, id);

    this.logAudit({
      actor: decidedBy,
      scope: 'approvals:manage',
      action: `approval.${decision}`,
      target: id,
      details: { actionType: existing.actionType, targetRef: existing.targetRef, note }
    });
    return this.getApproval(id);
  }

  _mapApproval(r) {
    return {
      id: r.id,
      actionType: r.action_type,
      targetRef: r.target_ref,
      summary: r.summary,
      payload: JSON.parse(r.payload_json || '{}'),
      riskLevel: r.risk_level,
      status: r.status,
      requestedBy: r.requested_by,
      decidedBy: r.decided_by,
      decisionNote: r.decision_note,
      createdAt: r.created_at,
      decidedAt: r.decided_at
    };
  }
}

module.exports = { AuthAndAuditService, ALL_SCOPES, hashToken };
