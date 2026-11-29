const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { StorageError, sanitizeSegment } = require('./storage');

function execFilePromise(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 10 * 1024 * 1024, timeout: 120000, ...opts }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve({ stdout, stderr });
    });
  });
}

class BackupService {
  constructor(config) {
    this.config = config;
  }

  listBackups() {
    const dir = this.config.paths.backups;
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.tar.gz'))
      .map((name) => {
        const full = path.join(dir, name);
        const st = fs.statSync(full);
        return {
          name,
          size: st.size,
          createdAt: st.mtime.toISOString()
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  async createBackup(label = '') {
    fs.mkdirSync(this.config.paths.backups, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const cleanLabel = label
      ? '-' +
        String(label)
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 32)
      : '';
    const filename = `motionfoundry-backup-${stamp}${cleanLabel}.tar.gz`;
    const destAbs = path.join(this.config.paths.backups, filename);

    // Archive storageRoot contents excluding backups/ and temp/
    await execFilePromise('tar', [
      '-czf',
      destAbs,
      '--exclude=./backups',
      '--exclude=./temp',
      '-C',
      this.config.paths.storageRoot,
      '.'
    ]);

    const st = fs.statSync(destAbs);
    return {
      name: filename,
      size: st.size,
      createdAt: st.mtime.toISOString()
    };
  }

  getBackupFilePath(filename) {
    const clean = sanitizeSegment(filename);
    if (!clean.endsWith('.tar.gz')) {
      throw new StorageError('Invalid backup archive name.', 400, 'INVALID_BACKUP');
    }
    const full = path.join(this.config.paths.backups, clean);
    if (!fs.existsSync(full)) {
      throw new StorageError('Backup archive not found.', 404, 'BACKUP_NOT_FOUND');
    }
    return full;
  }

  async restoreBackup(filename) {
    const full = this.getBackupFilePath(filename);
    // Verify archive has no traversal entries before extracting
    const { stdout } = await execFilePromise('tar', ['-tzf', full]);
    for (const entry of stdout.split(/\r?\n/).filter(Boolean)) {
      if (entry.startsWith('/') || entry.split('/').includes('..')) {
        throw new StorageError('Backup archive failed path safety validation.', 400, 'UNSAFE_ARCHIVE');
      }
    }
    await execFilePromise('tar', [
      '-xzf',
      full,
      '--no-same-owner',
      '--no-same-permissions',
      '-C',
      this.config.paths.storageRoot
    ]);
    return { restored: filename, restoredAt: new Date().toISOString() };
  }

  deleteBackup(filename) {
    const full = this.getBackupFilePath(filename);
    fs.unlinkSync(full);
    return { deleted: filename };
  }
}

module.exports = { BackupService };
