const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Persistent SQLite (WAL) database backing MotionFoundry Core:
 * - projects, project_assets, project_versions
 * - jobs, job_events (with crash/restart recovery)
 * - workflows
 * - native_skills, legacy_skill_audit
 * - repositories, approvals
 * - api_tokens, audit_logs
 */
class CoreDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.migrate();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        aspect_ratio TEXT NOT NULL DEFAULT '9:16',
        resolution TEXT NOT NULL DEFAULT '1080x1920',
        fps REAL NOT NULL DEFAULT 30,
        root_rel_path TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS project_assets (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        role TEXT NOT NULL, -- source_media | generated_asset | script | storyboard | design | timeline | render | export_package
        name TEXT NOT NULL,
        rel_path TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT 'application/octet-stream',
        kind TEXT NOT NULL DEFAULT 'file',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        editable_type TEXT NOT NULL DEFAULT 'binary', -- native_editable | interchange | rendered_output | source_raw
        version INTEGER NOT NULL DEFAULT 1,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_assets_proj ON project_assets(project_id, role);

      CREATE TABLE IF NOT EXISTS project_versions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        version_num INTEGER NOT NULL,
        label TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
        type TEXT NOT NULL,
        engine TEXT NOT NULL,
        operation TEXT NOT NULL,
        status TEXT NOT NULL, -- queued | running | completed | failed | cancelled | awaiting_approval
        progress REAL NOT NULL DEFAULT 0,
        title TEXT NOT NULL,
        input_json TEXT NOT NULL DEFAULT '{}',
        result_json TEXT,
        error_text TEXT,
        requested_by TEXT NOT NULL DEFAULT 'local-studio',
        created_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, created_at);
      CREATE INDEX IF NOT EXISTS idx_jobs_project ON jobs(project_id);

      CREATE TABLE IF NOT EXISTS job_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        level TEXT NOT NULL DEFAULT 'info',
        progress REAL,
        message TEXT NOT NULL,
        data_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_job_events_job ON job_events(job_id, id);

      CREATE TABLE IF NOT EXISTS workflows (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        steps_json TEXT NOT NULL DEFAULT '[]',
        version TEXT NOT NULL DEFAULT '1.0.0',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS native_skills (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        version TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        execution_mode TEXT NOT NULL, -- executable | workflow | instructional
        required_engines_json TEXT NOT NULL DEFAULT '[]',
        dependencies_json TEXT NOT NULL DEFAULT '[]',
        input_schema_json TEXT NOT NULL DEFAULT '{}',
        output_schema_json TEXT NOT NULL DEFAULT '{}',
        instructions TEXT NOT NULL DEFAULT '',
        quality_criteria_json TEXT NOT NULL DEFAULT '[]',
        test_cases_json TEXT NOT NULL DEFAULT '[]',
        provenance_json TEXT NOT NULL DEFAULT '{}',
        license TEXT NOT NULL DEFAULT 'MIT',
        install_requirements TEXT NOT NULL DEFAULT '',
        handler_key TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS repositories (
        id TEXT PRIMARY KEY,
        owner_repo TEXT NOT NULL UNIQUE,
        repo_url TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        languages_json TEXT NOT NULL DEFAULT '[]',
        license TEXT NOT NULL DEFAULT 'Unspecified',
        license_class TEXT NOT NULL DEFAULT 'unknown',
        commit_sha TEXT,
        release_tag TEXT,
        status TEXT NOT NULL, -- discovered | pending_approval | approved | installed | rolled_back | rejected
        local_rel_path TEXT,
        backup_rel_path TEXT,
        provenance_json TEXT NOT NULL DEFAULT '{}',
        security_review_json TEXT NOT NULL DEFAULT '{}',
        installed_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        action_type TEXT NOT NULL, -- install_repo | install_dependency | destructive_delete | external_network
        target_ref TEXT NOT NULL,
        summary TEXT NOT NULL,
        payload_json TEXT NOT NULL DEFAULT '{}',
        risk_level TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
        requested_by TEXT NOT NULL DEFAULT 'agent',
        decided_by TEXT,
        decision_note TEXT,
        created_at TEXT NOT NULL,
        decided_at TEXT
      );

      CREATE TABLE IF NOT EXISTS api_tokens (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        agent_type TEXT NOT NULL DEFAULT 'generic',
        token_prefix TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL DEFAULT '[]',
        active INTEGER NOT NULL DEFAULT 1,
        last_used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor TEXT NOT NULL,
        scope TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'ok',
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
    `);
  }

  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

module.exports = { CoreDatabase };
