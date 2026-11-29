#!/usr/bin/env node
const { createConfig } = require('../src/config');
const { StorageService } = require('../src/storage');
const { BackupService } = require('../src/backup');

async function main() {
  const [, , command, arg] = process.argv;
  const config = createConfig();
  const storage = new StorageService(config);
  storage.ensureStructure();
  const backup = new BackupService(config);

  if (!command || command === 'list') {
    const list = backup.listBackups();
    if (list.length === 0) {
      console.log('No workspace backups found.');
      return;
    }
    console.log('Available backups in', config.paths.backups);
    for (const item of list) {
      console.log(`  - ${item.name} (${item.size} bytes, ${item.createdAt})`);
    }
    return;
  }

  if (command === 'create') {
    const created = await backup.createBackup(arg || 'cli');
    console.log(`Backup created: ${created.name} (${created.size} bytes)`);
    console.log(`Location: ${config.paths.backups}/${created.name}`);
    return;
  }

  if (command === 'restore') {
    let targetName = arg;
    if (!targetName) {
      const list = backup.listBackups();
      if (list.length === 0) {
        console.error('No backups available to restore.');
        process.exit(1);
      }
      targetName = list[0].name;
    }
    const res = await backup.restoreBackup(targetName);
    storage.ensureStructure();
    console.log(`Restored workspace from: ${res.restored} at ${res.restoredAt}`);
    return;
  }

  console.error('Usage: node scripts/backup.js [list | create [label] | restore [filename.tar.gz]]');
  process.exit(1);
}

main().catch((err) => {
  console.error('Backup utility error:', err.message);
  process.exit(1);
});
