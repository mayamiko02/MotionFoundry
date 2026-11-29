const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { createApp } = require('../src/server');

function createIsolatedStudio(overrides = {}) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-platform-e2e-'));
  const app = createApp({
    port: 0,
    host: '127.0.0.1',
    storageRoot: tmpRoot,
    maxUploadBytes: 50 * 1024 * 1024,
    ...overrides
  });

  return new Promise((resolve) => {
    app.server.listen(0, '127.0.0.1', () => {
      const addr = app.server.address();
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve({
        ...app,
        tmpRoot,
        baseUrl,
        async close() {
          await new Promise((r) => app.server.close(r));
          fs.rmSync(tmpRoot, { recursive: true, force: true });
        }
      });
    });
  });
}

function generateTestVideoClip(destAbs) {
  const pyBin = path.resolve(__dirname, '..', '.venv', 'bin', 'python');
  const script = `
import subprocess, imageio_ffmpeg
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([
  ffmpeg, "-y",
  "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=2.4",
  "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=2.4",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
  "-c:a", "aac", "-shortest",
  ${JSON.stringify(destAbs)}
], check=True, capture_output=True)
`;
  execFileSync(pyBin, ['-c', script]);
}

test('Test A & J: Core Platform — SQLite persistence, job crash recovery across restart, OpenAPI & SSE', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-restart-test-'));
  try {
    // Boot instance 1, create a project, and simulate an interrupted running job in SQLite
    const app1 = createApp({ port: 0, host: '127.0.0.1', storageRoot: tmpRoot });
    const proj = app1.projectService.createProject({
      name: 'Persistence Verification Project',
      description: 'Must survive full server shutdown and restart',
      aspectRatio: '16:9',
      resolution: '1920x1080',
      fps: 30
    });

    // Insert a simulated mid-flight job ("running" when power/process dropped)
    app1.coreDb.db
      .prepare(
        `INSERT INTO jobs (id, project_id, type, engine, operation, status, progress, title, input_json, created_at, updated_at)
         VALUES ('job_crash_sim', ?, 'engine_task', 'design', 'create_graphic', 'running', 45, 'Interrupted Design Job', ?, ?, ?)`
      )
      .run(
        proj.id,
        JSON.stringify({ projectId: proj.id, headline: 'RECOVERED AFTER CRASH' }),
        new Date().toISOString(),
        new Date().toISOString()
      );

    app1.shutdown();

    // Boot instance 2 against the SAME storageRoot -> must preserve project AND auto-recover interrupted job!
    const app2 = createApp({ port: 0, host: '127.0.0.1', storageRoot: tmpRoot });
    await new Promise((r) => app2.server.listen(0, '127.0.0.1', r));
    const baseUrl = `http://127.0.0.1:${app2.server.address().port}`;

    try {
      const recoveredJob = await app2.jobQueue.waitForJob('job_crash_sim', 30000);
      assert.equal(recoveredJob.status, 'completed');
      assert.ok(recoveredJob.result.svgPath.endsWith('.svg'));

      const projCheck = await fetch(`${baseUrl}/api/projects/${proj.id}`).then((r) => r.json());
      assert.equal(projCheck.project.name, 'Persistence Verification Project');
      assert.ok(projCheck.project.assets.length >= 4);

      const openApi = await fetch(`${baseUrl}/api/openapi.json`).then((r) => r.json());
      assert.equal(openApi.openapi, '3.1.0');
      assert.ok(openApi.paths['/mcp']);
    } finally {
      await new Promise((r) => app2.server.close(r));
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Test B, D, E, F & I: Creative Engines — Video (MP4+OTIO+MLT), Graphic Design (Editable SVG+PNG+PDF), Animation (MP4+MotionJSON+BlenderPy), Audio (-14 LUFS WAV+MP3), and Reverse Engineering Lab', async () => {
  const ctx = await createIsolatedStudio();
  try {
    // 1. Capabilities endpoint truthfully distinguishes operational vs interchange
    const caps = await fetch(`${ctx.baseUrl}/api/capabilities`).then((r) => r.json());
    assert.equal(caps.engines.length, 5);
    assert.ok(caps.engines.every((e) => e.status === 'operational'));

    // 2. Create project + synthetic camera clip
    const { project } = await fetch(`${ctx.baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Multi-Engine Acceptance Suite', aspectRatio: '9:16', resolution: '540x960', fps: 25 })
    }).then((r) => r.json());

    const rawClipAbs = path.join(ctx.tmpRoot, 'videos', 'uploads', 'test-camera.mp4');
    generateTestVideoClip(rawClipAbs);

    // 3. Test D: Graphic Design Engine -> Editable layered SVG + PNG + JPEG + PDF
    const designRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'design',
        operation: 'create_graphic',
        input: {
          projectId: project.id,
          template: 'social_poster',
          width: 800,
          height: 1000,
          headline: 'EDITABLE VECTOR POSTER',
          subheadline: 'W3C SVG 1.1 Semantic Layers',
          brandName: 'MOTIONFOUNDRY'
        },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(designRes.job.status, 'completed');
    const svgAbs = path.join(ctx.tmpRoot, designRes.job.result.svgPath);
    const pngAbs = path.join(ctx.tmpRoot, designRes.job.result.pngPath);
    const pdfAbs = path.join(ctx.tmpRoot, designRes.job.result.pdfPath);
    assert.ok(fs.existsSync(svgAbs));
    assert.ok(fs.existsSync(pngAbs) && fs.statSync(pngAbs).size > 2000);
    assert.ok(fs.existsSync(pdfAbs) && fs.statSync(pdfAbs).size > 2000);
    const svgContent = fs.readFileSync(svgAbs, 'utf8');
    assert.match(svgContent, /id="layer-typography"/);
    assert.match(svgContent, /EDITABLE VECTOR POSTER/);

    // 4. Test E: Animation Engine -> Kinetic Typography MP4 + .motion.json + .blender.py
    const animRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'animation',
        operation: 'render_kinetic_typography',
        input: {
          projectId: project.id,
          width: 480,
          height: 480,
          fps: 24,
          durationSec: 1.5,
          headline: 'MOTION SPEC',
          subheadline: 'Eased Keyframes'
        },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(animRes.job.status, 'completed');
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, animRes.job.result.videoPath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, animRes.job.result.motionSpecPath)));
    const blenderPy = fs.readFileSync(path.join(ctx.tmpRoot, animRes.job.result.blenderScriptPath), 'utf8');
    assert.match(blenderPy, /import bpy/);

    // 5. Test B: Video Engine -> Edited MP4 + OTIO + MLT
    const videoRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'video',
        operation: 'compose_reel',
        input: {
          projectId: project.id,
          outputName: 'test-composed-reel',
          width: 360,
          height: 640,
          fps: 25,
          brandName: 'MOTIONFOUNDRY',
          clips: [
            { path: 'videos/uploads/test-camera.mp4', start: 0, duration: 1.2, headline: 'HOOK ONE', sub: 'Cut 1' },
            { path: 'videos/uploads/test-camera.mp4', start: 0.8, duration: 1.2, headline: 'PAYOFF TWO', sub: 'Cut 2' }
          ]
        },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(videoRes.job.status, 'completed');
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, videoRes.job.result.videoPath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, videoRes.job.result.otioPath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, videoRes.job.result.mltPath)));

    // 6. Audio Engine -> -14 LUFS Mastered WAV + MP3 + 64-bin Waveform
    const audioRes = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'audio',
        operation: 'master_audio',
        input: { projectId: project.id, path: 'videos/uploads/test-camera.mp4' },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(audioRes.job.status, 'completed');
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, audioRes.job.result.wavPath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, audioRes.job.result.mp3Path)));
    assert.equal(audioRes.job.result.waveform64.length, 64);

    // 7. Test F: Reverse Engineering Lab (Video + Image)
    const revVid = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'reverse_lab',
        operation: 'analyze_video',
        input: { projectId: project.id, path: videoRes.job.result.videoPath },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(revVid.job.status, 'completed');
    assert.ok(Array.isArray(revVid.job.result.colorPalette));
    assert.match(revVid.job.result.editingRecipe.ethicalBoundaryNote, /cannot recover proprietary original project/i);
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, revVid.job.result.markdownRecipePath)));

    const revImg = await fetch(`${ctx.baseUrl}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: project.id,
        engine: 'reverse_lab',
        operation: 'analyze_image',
        input: { projectId: project.id, path: designRes.job.result.pngPath },
        wait: true
      })
    }).then((r) => r.json());

    assert.equal(revImg.job.status, 'completed');
    assert.ok(revImg.job.result.wcag95thContrastRatio >= 1);

    // 8. Test I: Portable Project Export (.mfpkg.tar.gz) & Editability Verification
    const exported = await fetch(`${ctx.baseUrl}/api/projects/${project.id}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ includeLargeSources: true })
    }).then((r) => r.json());

    assert.ok(exported.packagePath.endsWith('.mfpkg.tar.gz'));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, exported.packagePath)));
    assert.ok(exported.manifest.editabilitySummary.native_editable >= 3);
    assert.ok(exported.manifest.editabilitySummary.interchange >= 2);
    assert.ok(exported.manifest.editabilitySummary.rendered_output >= 4);
  } finally {
    await ctx.close();
  }
});

test('Test G, H & C: Universal MCP (Streamable HTTP + STDIO), Scoped Tokens, Approval Gates, Repo Install & Rollback, and CLI', async () => {
  const ctx = await createIsolatedStudio();
  try {
    // 1. Issue a restricted read-only token vs full agent token
    const readOnlyTokRes = await fetch(`${ctx.baseUrl}/api/auth/tokens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ReadOnly Inspector Agent',
        agentType: 'claude-code',
        scopes: ['capabilities:read', 'projects:read', 'skills:read']
      })
    }).then((r) => r.json());
    const roSecret = readOnlyTokRes.token.secretToken;

    // 2. Test G: Streamable HTTP MCP initialize & tools/list filtered by token scope!
    const initRpc = await fetch(`${ctx.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${roSecret}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    }).then((r) => r.json());
    assert.equal(initRpc.result.serverInfo.name, 'MotionFoundry Universal Creative MCP Server');

    const toolsRpc = await fetch(`${ctx.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${roSecret}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    }).then((r) => r.json());

    const visibleNames = toolsRpc.result.tools.map((t) => t.name);
    assert.ok(visibleNames.includes('list_capabilities'));
    assert.ok(visibleNames.includes('list_skills'));
    // Write/execute tools MUST be hidden from read-only token
    assert.ok(!visibleNames.includes('create_project'));
    assert.ok(!visibleNames.includes('install_approved_dependency'));

    // Calling a forbidden tool with read-only token returns JSON-RPC permission error
    const deniedRpc = await fetch(`${ctx.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${roSecret}` },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'create_project', arguments: { name: 'Blocked' } }
      })
    }).then((r) => r.json());
    assert.equal(deniedRpc.error.code, -32001);

    // 3. Test G (STDIO MCP): Verify bin/mf-mcp.js speaks newline-delimited JSON-RPC 2.0 cleanly
    const stdioOut = await new Promise((resolve, reject) => {
      const proc = spawn(process.execPath, [path.resolve(__dirname, '..', 'bin', 'mf-mcp.js')], {
        env: { ...process.env, STORAGE_ROOT: ctx.tmpRoot, MF_MCP_SCOPES: 'capabilities:read,skills:read' },
        stdio: ['pipe', 'pipe', 'pipe']
      });
      let stdout = '';
      proc.stdout.on('data', (d) => {
        stdout += d.toString();
        if (stdout.includes('"id":99')) {
          proc.kill('SIGTERM');
          resolve(stdout);
        }
      });
      proc.on('close', () => resolve(stdout));
      proc.on('error', reject);
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 99, method: 'tools/list' }) + '\n');
    });
    const parsedStdio = JSON.parse(stdioOut.trim().split('\n')[0]);
    assert.equal(parsedStdio.id, 99);
    assert.ok(parsedStdio.result.tools.some((t) => t.name === 'list_capabilities'));

    // 4. Test C: CLI (`bin/mf.js`) parity against live server (async spawn so parent event loop keeps serving!)
    const cliOut = await new Promise((resolve, reject) => {
      const cliProc = spawn(process.execPath, [path.resolve(__dirname, '..', 'bin', 'mf.js'), 'skills', 'list'], {
        env: { ...process.env, MF_URL: ctx.baseUrl },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let out = '';
      let err = '';
      cliProc.stdout.on('data', (d) => (out += d.toString()));
      cliProc.stderr.on('data', (d) => (err += d.toString()));
      cliProc.on('close', (code) => {
        if (code !== 0) return reject(new Error(`CLI failed (${code}): ${err}`));
        resolve(out);
      });
    });
    const cliParsed = JSON.parse(cliOut);
    assert.equal(cliParsed.skills.length, 8);

    // 5. Test H: Repository Approval Gate, Versioned Install (v1 -> v2), Passive Scan, and Instant Rollback!
    const mkTarRepo = (versionStr, pyBody) => {
      const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-mock-repo-'));
      const pkgDir = path.join(srcDir, 'sample-tool');
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'LICENSE'), 'MIT License\nCopyright (c) 2026 Studio', 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ name: 'sample-tool', version: versionStr }), 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'helper.py'), pyBody, 'utf8');
      const tarPath = path.join(srcDir, `repo-${versionStr}.tar.gz`);
      execFileSync('tar', ['-czf', tarPath, '-C', srcDir, 'sample-tool']);
      return { srcDir, tarPath };
    };

    const v1Archive = mkTarRepo('1.0.0', '# v1 safe helper\n');
    const v2Archive = mkTarRepo('2.0.0', '# v2 updated helper\n');

    try {
      // Request installation -> creates PENDING approval gate
      const reqInstall = await fetch(`${ctx.baseUrl}/api/repos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerRepo: 'studio-org/sample-tool' })
      }).then((r) => r.json());

      assert.equal(reqInstall.repository.status, 'pending_approval');
      assert.equal(reqInstall.approval.status, 'pending');

      // Attempting to install BEFORE approval MUST fail with 403 APPROVAL_REQUIRED
      const premature = await fetch(`${ctx.baseUrl}/api/repos/${reqInstall.repository.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalId: reqInstall.approval.id,
          localArchivePath: v1Archive.tarPath,
          versionLabel: '1.0.0',
          commitSha: '1111111'
        })
      });
      assert.equal(premature.status, 403);

      // Approve the gate
      await fetch(`${ctx.baseUrl}/api/approvals/${reqInstall.approval.id}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', note: 'Reviewed MIT licence' })
      });

      // Install v1.0.0
      const instV1 = await fetch(`${ctx.baseUrl}/api/repos/${reqInstall.repository.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalId: reqInstall.approval.id,
          localArchivePath: v1Archive.tarPath,
          versionLabel: '1.0.0',
          commitSha: '1111111'
        })
      }).then((r) => r.json());

      assert.equal(instV1.repository.status, 'installed');
      assert.equal(instV1.repository.license, 'MIT');
      assert.equal(instV1.repository.releaseTag, '1.0.0');
      assert.equal(instV1.repository.securityReview.autoExecuteBlocked, true);

      // Upgrade to v2.0.0 (automatically creates rollback snapshot of v1.0.0)
      const instV2 = await fetch(`${ctx.baseUrl}/api/repos/${reqInstall.repository.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalId: reqInstall.approval.id,
          localArchivePath: v2Archive.tarPath,
          versionLabel: '2.0.0',
          commitSha: '2222222'
        })
      }).then((r) => r.json());

      assert.equal(instV2.repository.releaseTag, '2.0.0');
      assert.ok(instV2.repository.backupRelPath);

      // Roll back to v1.0.0!
      const rolled = await fetch(`${ctx.baseUrl}/api/repos/${reqInstall.repository.id}/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      }).then((r) => r.json());

      assert.equal(rolled.repository.status, 'rolled_back');
      assert.equal(rolled.repository.commitSha, '1111111');
      assert.equal(rolled.repository.releaseTag, '1.0.0');
    } finally {
      fs.rmSync(v1Archive.srcDir, { recursive: true, force: true });
      fs.rmSync(v2Archive.srcDir, { recursive: true, force: true });
    }
  } finally {
    await ctx.close();
  }
});
