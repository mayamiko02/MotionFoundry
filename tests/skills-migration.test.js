const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { createApp } = require('../src/server');

const REPO_ROOT = path.resolve(__dirname, '..');
const REG_DIR = path.join(REPO_ROOT, 'skills', 'registry');

function runCliAsync(args, envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(REPO_ROOT, 'bin', 'mf.js'), ...args], {
      cwd: REPO_ROOT,
      env: { ...process.env, ...envOverrides }
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (c) => {
      stdout += c.toString();
    });
    proc.stderr.on('data', (c) => {
      stderr += c.toString();
    });
    proc.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`CLI exited ${code}: ${stderr || stdout}`));
      }
      resolve(JSON.parse(stdout));
    });
  });
}

test('Phase 2 Migration Integrity: all 952 registry entries, 8 native skills, licences, duplicates, parent repos, and security audit match on-disk files', () => {
  const catalogPath = path.join(REG_DIR, 'skills-catalog.json');
  const parentReposPath = path.join(REG_DIR, 'parent-repositories.json');
  const dupsPath = path.join(REG_DIR, 'duplicates-reconciliation.json');
  const revEngPath = path.join(REG_DIR, 'reverse-engineering-index.json');
  const secAuditPath = path.join(REG_DIR, 'security-audit-report.json');

  assert.equal(fs.existsSync(catalogPath), true);
  assert.equal(fs.existsSync(parentReposPath), true);
  assert.equal(fs.existsSync(dupsPath), true);
  assert.equal(fs.existsSync(revEngPath), true);
  assert.equal(fs.existsSync(secAuditPath), true);

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const parentRepos = JSON.parse(fs.readFileSync(parentReposPath, 'utf8'));
  const dups = JSON.parse(fs.readFileSync(dupsPath, 'utf8'));
  const revEng = JSON.parse(fs.readFileSync(revEngPath, 'utf8'));
  const secAudit = JSON.parse(fs.readFileSync(secAuditPath, 'utf8'));

  // 1. Exact reconciled totals (8 original native skills + 2 Phase 2 reverse-engineered native skills = 10)
  assert.equal(catalog.nativeExecutableSkills.length, 10);
  assert.equal(catalog.entries.length, 952);
  assert.equal(parentRepos.count, 21);
  assert.equal(dups.duplicateBaseSlugsCount, 30);
  assert.equal(dups.totalEntriesInvolved, 62);
  assert.equal(revEng.totalAnalyzed, 952);
  assert.equal(secAudit.scannedEntries, 952);
  assert.equal(secAudit.scannedScriptFiles, 914);
  assert.equal(secAudit.scriptsExecutedDuringMigration, 0);
  assert.equal(secAudit.maliciousPayloadsDetected, 0);

  // 2. Verify disposition partition sums exactly to 952
  const incCount = catalog.entries.filter((e) => e.migrationDisposition === 'included_in_github').length;
  const extRestrCount = catalog.entries.filter((e) => e.migrationDisposition === 'external_reference_restricted').length;
  const extCopyCount = catalog.entries.filter((e) => e.migrationDisposition === 'external_reference_copyleft').length;
  assert.equal(incCount, 856);
  assert.equal(extRestrCount, 89);
  assert.equal(extCopyCount, 7);
  assert.equal(incCount + extRestrCount + extCopyCount, 952);

  // 3. Verify unique stable IDs and verify every single libraryRelPath exists on disk with required artifacts
  const seenStableIds = new Set();
  for (const entry of catalog.entries) {
    assert.equal(seenStableIds.has(entry.stableId), false, `Duplicate stableId: ${entry.stableId}`);
    seenStableIds.add(entry.stableId);
    assert.ok(entry.verifiedLicense && entry.verifiedLicense.length > 0, `Missing licence on ${entry.folderName}`);
    assert.ok(entry.author && entry.author.length > 0, `Missing author on ${entry.folderName}`);

    const absDir = path.join(REPO_ROOT, entry.libraryRelPath);
    assert.equal(fs.existsSync(absDir), true, `Missing library folder: ${entry.libraryRelPath}`);
    assert.equal(
      fs.existsSync(path.join(absDir, 'MIGRATION_ANALYSIS.json')),
      true,
      `Missing MIGRATION_ANALYSIS.json in ${entry.libraryRelPath}`
    );

    if (entry.migrationDisposition === 'included_in_github') {
      if (entry.category !== 'github-repo') {
        const hasSkillMd =
          fs.existsSync(path.join(absDir, 'SKILL.md')) || fs.existsSync(path.join(absDir, 'skill.md'));
        assert.equal(hasSkillMd, true, `Included non-repo skill missing SKILL.md: ${entry.libraryRelPath}`);
      }
    } else {
      // Restricted / copyleft entries must NOT contain copied SKILL.md or proprietary LICENSE.txt; must have REFERENCE_STUB.md
      assert.equal(
        fs.existsSync(path.join(absDir, 'REFERENCE_STUB.md')),
        true,
        `External reference missing REFERENCE_STUB.md: ${entry.libraryRelPath}`
      );
      assert.equal(
        fs.existsSync(path.join(absDir, 'SKILL.md')),
        false,
        `Restricted/copyleft entry must not redistribute SKILL.md: ${entry.libraryRelPath}`
      );
    }
  }

  // 4. Verify all 8 native skills remain intact on disk
  for (const n of catalog.nativeExecutableSkills) {
    assert.equal(fs.existsSync(path.join(REPO_ROOT, n.manifestRelPath)), true);
  }
});

test('Phase 2 Live Interfaces: REST (/api/skills/library, /api/skills/audit), MCP (search_skills, inspect_library_skill), and CLI work on a clean empty storageRoot', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-phase2-interfaces-'));
  const app = createApp({ port: 0, host: '127.0.0.1', storageRoot: tmpRoot });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;

  try {
    // 1. Even with a completely empty runtime storageRoot, /api/skills/library exposes all 952 migrated entries + 10 native skills!
    const libAll = await fetch(`${baseUrl}/api/skills/library?limit=5`).then((r) => r.json());
    assert.equal(libAll.summary.migratedCatalogueEntriesCount, 952);
    assert.equal(libAll.summary.nativeExecutableSkillsCount, 10);
    assert.equal(libAll.totalFiltered, 952);
    assert.equal(libAll.entries.length, 5);

    // Filter by disposition
    const libRestricted = await fetch(`${baseUrl}/api/skills/library?disposition=external_reference_restricted&limit=10`).then((r) =>
      r.json()
    );
    assert.equal(libRestricted.totalFiltered, 89);

    // Inspect an included entry (flitzrrr--docx -> Apache-2.0) and an external restricted entry (opencode--docx -> Anthropic-Proprietary-2025)
    const incDetail = await fetch(`${baseUrl}/api/skills/library/flitzrrr--docx`).then((r) => r.json());
    assert.equal(incDetail.entry.verifiedLicense, 'Apache-2.0');
    assert.equal(incDetail.entry.migrationDisposition, 'included_in_github');
    assert.ok(incDetail.files.includes('SKILL.md'));
    assert.ok(incDetail.analysis.inputs.length >= 1);

    const extDetail = await fetch(`${baseUrl}/api/skills/library/opencode--docx`).then((r) => r.json());
    assert.equal(extDetail.entry.verifiedLicense, 'Anthropic-Proprietary-2025');
    assert.equal(extDetail.entry.migrationDisposition, 'external_reference_restricted');
    assert.ok(extDetail.files.includes('REFERENCE_STUB.md'));
    assert.equal(extDetail.files.includes('SKILL.md'), false);

    // 2. /api/skills/audit seamlessly falls back to the 952-entry Git catalog on a fresh clone
    const auditRes = await fetch(`${baseUrl}/api/skills/audit?limit=10`).then((r) => r.json());
    assert.equal(auditRes.summary.totalInspected, 952);

    // 3. MCP JSON-RPC `search_skills` and `inspect_library_skill`
    const mcpSearch = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 101,
        method: 'tools/call',
        params: {
          name: 'search_skills',
          arguments: { query: 'canvas-design', limit: 10 }
        }
      })
    }).then((r) => r.json());
    const searchPayload = JSON.parse(mcpSearch.result.content[0].text);
    assert.ok(searchPayload.referenceMatches.totalFiltered >= 2);

    const mcpInspect = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: 'application/json' ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 102,
        method: 'tools/call',
        params: {
          name: 'inspect_library_skill',
          arguments: { id: 'mf-ref-0001' }
        }
      })
    }).then((r) => r.json());
    const inspectPayload = JSON.parse(mcpInspect.result.content[0].text);
    assert.equal(inspectPayload.entry.stableId, 'mf-ref-0001');
    assert.ok(inspectPayload.analysis.purpose.length > 0);

    // 4. CLI `mf skills library` and `mf skills inspect-library`
    const cliLib = await runCliAsync(['skills', 'library', '--license', 'MPL-2.0', '--limit', '5'], { MF_URL: baseUrl });
    assert.equal(cliLib.totalFiltered, 48);

    const cliInsp = await runCliAsync(['skills', 'inspect-library', 'herk--edit-video'], { MF_URL: baseUrl });
    assert.equal(cliInsp.entry.mappedNativeSkillId, 'mf-video-reel-composer');
    assert.equal(cliInsp.entry.verifiedLicense, 'MIT');

    // 5. Execute the 2 new Phase 2 clean-room reverse-engineered native skills end-to-end!
    // 5a. `mf-animated-gif-badge` (inspired by `slack-gif-creator`) -> generates looping GIF89a + .gif-spec.json
    const gifRes = await fetch(`${baseUrl}/api/skills/native/mf-animated-gif-badge/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { label: 'PHASE 2', sublabel: '952 SKILLS', width: 180, height: 180, fps: 12, durationSec: 1.0 },
        wait: true
      })
    }).then((r) => r.json());
    assert.equal(gifRes.job.status, 'completed');
    const gifAbs = path.join(tmpRoot, gifRes.job.result.gifPath);
    assert.equal(fs.existsSync(gifAbs), true);
    assert.equal(fs.readFileSync(gifAbs).subarray(0, 6).toString('ascii'), 'GIF89a');
    assert.equal(fs.existsSync(path.join(tmpRoot, gifRes.job.result.specPath)), true);

    // 5b. `mf-silence-jumpcut-trimmer` (inspired by `herk--cut-silences`) -> trims a 1.0s silent gap from a 2.8s clip + writes .otio
    const pyBin = path.join(REPO_ROOT, '.venv', 'bin', 'python');
    const rawClipAbs = path.join(tmpRoot, 'videos', 'uploads', 'speech-silence-speech.mp4');
    execFileSync(pyBin, [
      '-c',
      `import subprocess, imageio_ffmpeg
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([
  ffmpeg, "-y",
  "-f", "lavfi", "-i", "color=c=navy:s=320x180:r=25:d=2.8",
  "-f", "lavfi", "-i", "aevalsrc='if(lt(t,0.9)+gt(t,1.9),0.45*sin(2*PI*440*t),0)':s=48000:d=2.8",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
  "-c:a", "aac", "-shortest", ${JSON.stringify(rawClipAbs)}
], check=True, capture_output=True)`
    ]);

    const trimRes = await fetch(`${baseUrl}/api/skills/native/mf-silence-jumpcut-trimmer/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { path: 'videos/uploads/speech-silence-speech.mp4', noiseDb: -30, minSilenceSec: 0.4, paddingSec: 0.05 },
        wait: true
      })
    }).then((r) => r.json());
    assert.equal(trimRes.job.status, 'completed');
    assert.ok(trimRes.job.result.detectedSilenceCount >= 1);
    assert.ok(trimRes.job.result.trimmedDurationSec < trimRes.job.result.originalDurationSec - 0.5);
    assert.equal(fs.existsSync(path.join(tmpRoot, trimRes.job.result.videoPath)), true);
    assert.equal(fs.existsSync(path.join(tmpRoot, trimRes.job.result.otioPath)), true);
  } finally {
    app.shutdown();
    await new Promise((r) => app.server.close(r));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
