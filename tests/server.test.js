const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createApp } = require('../src/server');

function createTestServer(overrides = {}) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'motionfoundry-test-'));
  const app = createApp({
    port: 0,
    host: '127.0.0.1',
    storageRoot: tmpRoot,
    maxUploadBytes: 1024 * 1024, // 1 MB default for tests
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

test('Dashboard HTML, CSS, JS, and health endpoints load cleanly', async () => {
  const ctx = await createTestServer();
  try {
    const htmlRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /MotionFoundry/);
    assert.match(html, /Skills Library/);

    const cssRes = await fetch(`${ctx.baseUrl}/styles.css`);
    assert.equal(cssRes.status, 200);

    const jsRes = await fetch(`${ctx.baseUrl}/app.js`);
    assert.equal(jsRes.status, 200);

    const health = await fetch(`${ctx.baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');
  } finally {
    await ctx.close();
  }
});

test('Separated storage structure is created and seeded on boot', async () => {
  const ctx = await createTestServer();
  try {
    const expectedDirs = [
      'videos',
      'videos/uploads',
      'videos/generated',
      'audio',
      'images',
      'documents',
      'assets',
      'assets/characters',
      'assets/templates',
      'projects',
      'downloads',
      'downloads/tools',
      'skills',
      'temp',
      '.trash',
      'backups'
    ];
    for (const rel of expectedDirs) {
      assert.equal(fs.existsSync(path.join(ctx.tmpRoot, rel)), true, `Missing directory: ${rel}`);
    }
  } finally {
    await ctx.close();
  }
});

test('File upload, metadata listing, preview, range streaming, and download work across media types', async () => {
  const ctx = await createTestServer();
  try {
    // Upload an image, a markdown doc, and a binary video sample
    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const fakeMp4 = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(128, 7)]);

    const form = new FormData();
    form.append('path', ''); // test auto-routing by media type
    form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'storyboard-frame.png');
    form.append('file', new Blob(['# Scene 01 Script\nCamera dolly in.'], { type: 'text/markdown' }), 'scene-01.md');
    form.append('file', new Blob([fakeMp4], { type: 'video/mp4' }), 'rough-cut.mp4');

    const upRes = await fetch(`${ctx.baseUrl}/api/upload`, { method: 'POST', body: form });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    assert.equal(upJson.uploaded.length, 3);

    // Verify auto-routing into images/, documents/, videos/uploads/
    const imgList = await fetch(`${ctx.baseUrl}/api/files?path=images`).then((r) => r.json());
    assert.equal(imgList.items.some((i) => i.name === 'storyboard-frame.png' && i.kind === 'image'), true);

    const vidList = await fetch(`${ctx.baseUrl}/api/files?path=videos/uploads`).then((r) => r.json());
    assert.equal(vidList.items.some((i) => i.name === 'rough-cut.mp4' && i.kind === 'video'), true);

    // Test text preview mode
    const txtPreview = await fetch(
      `${ctx.baseUrl}/api/files/content?path=${encodeURIComponent('documents/scene-01.md')}&mode=text`
    ).then((r) => r.json());
    assert.match(txtPreview.text, /Camera dolly in/);

    // Test HTTP Range streaming for video preview
    const rangeRes = await fetch(
      `${ctx.baseUrl}/api/files/content?path=${encodeURIComponent('videos/uploads/rough-cut.mp4')}&mode=inline`,
      { headers: { Range: 'bytes=0-15' } }
    );
    assert.equal(rangeRes.status, 206);
    const slice = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(slice.length, 16);

    // Test attachment download
    const dlRes = await fetch(
      `${ctx.baseUrl}/api/files/content?path=${encodeURIComponent('images/storyboard-frame.png')}&mode=download`
    );
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.headers.get('content-disposition') || '', /attachment/);
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    assert.deepEqual(dlBuf, pngBytes);
  } finally {
    await ctx.close();
  }
});

test('Folder creation, navigation, renaming, soft-delete to Trash, and recovery work reliably', async () => {
  const ctx = await createTestServer();
  try {
    // Create subfolder inside projects
    const createRes = await fetch(`${ctx.baseUrl}/api/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentPath: 'projects', name: 'Episode-01' })
    });
    assert.equal(createRes.status, 201);

    // Upload project file inside projects/Episode-01
    const fd = new FormData();
    fd.append('file', new Blob(['{"fps":24}']), 'timeline.json');
    const upRes = await fetch(`${ctx.baseUrl}/api/upload?path=${encodeURIComponent('projects/Episode-01')}`, {
      method: 'POST',
      body: fd
    });
    assert.equal(upRes.status, 201);

    // Navigate folder
    const nav = await fetch(`${ctx.baseUrl}/api/files?path=${encodeURIComponent('projects/Episode-01')}`).then((r) =>
      r.json()
    );
    assert.equal(nav.breadcrumbs.length, 3);
    assert.equal(nav.items.length, 1);

    // Rename file
    const renRes = await fetch(`${ctx.baseUrl}/api/files/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'projects/Episode-01/timeline.json', newName: 'timeline-v2.json' })
    });
    assert.equal(renRes.status, 200);
    const renJson = await renRes.json();
    assert.equal(renJson.item.name, 'timeline-v2.json');

    // Delete file -> moves to Trash
    const delRes = await fetch(`${ctx.baseUrl}/api/files/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'projects/Episode-01/timeline-v2.json' })
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.mode, 'trash');

    // Verify gone from folder
    const afterDel = await fetch(`${ctx.baseUrl}/api/files?path=${encodeURIComponent('projects/Episode-01')}`).then(
      (r) => r.json()
    );
    assert.equal(afterDel.items.length, 0);

    // Restore from Trash
    const restoreRes = await fetch(`${ctx.baseUrl}/api/trash/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: delJson.trashItem.id })
    });
    assert.equal(restoreRes.status, 200);

    const afterRestore = await fetch(
      `${ctx.baseUrl}/api/files?path=${encodeURIComponent('projects/Episode-01')}`
    ).then((r) => r.json());
    assert.equal(afterRestore.items.length, 1);
    assert.equal(afterRestore.items[0].name, 'timeline-v2.json');
  } finally {
    await ctx.close();
  }
});

test('Security & error handling: blocks path traversal, protects system folders, enforces upload limits', async () => {
  const ctx = await createTestServer({ maxUploadBytes: 2048 });
  try {
    // Path traversal attempt on listing
    const trav1 = await fetch(`${ctx.baseUrl}/api/files?path=${encodeURIComponent('../../etc')}`);
    assert.equal(trav1.status, 403);

    // Path traversal attempt on content download
    const trav2 = await fetch(`${ctx.baseUrl}/api/files/content?path=${encodeURIComponent('../package.json')}`);
    assert.equal(trav2.status, 403);

    // Hidden internal directory access denied
    const hidden = await fetch(`${ctx.baseUrl}/api/files?path=${encodeURIComponent('.trash')}`);
    assert.equal(hidden.status, 403);

    // Protected workspace folder deletion blocked
    const protDel = await fetch(`${ctx.baseUrl}/api/files/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'videos' })
    });
    assert.equal(protDel.status, 403);

    // Protected workspace folder rename blocked
    const protRen = await fetch(`${ctx.baseUrl}/api/files/rename`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'audio', newName: 'sound' })
    });
    assert.equal(protRen.status, 403);

    // Upload exceeding limit returns 413 Payload Too Large
    const bigBuf = Buffer.alloc(8192, 0x41);
    const fd = new FormData();
    fd.append('file', new Blob([bigBuf]), 'oversized.bin');
    const upRes = await fetch(`${ctx.baseUrl}/api/upload?path=downloads`, { method: 'POST', body: fd });
    assert.equal(upRes.status, 413);

    // Configurable upload limit via PATCH /api/config allows subsequent upload
    const patchCfg = await fetch(`${ctx.baseUrl}/api/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maxUploadBytes: 64 * 1024 })
    });
    assert.equal(patchCfg.status, 200);

    const fd2 = new FormData();
    fd2.append('file', new Blob([bigBuf]), 'oversized.bin');
    const upRes2 = await fetch(`${ctx.baseUrl}/api/upload?path=downloads`, { method: 'POST', body: fd2 });
    assert.equal(upRes2.status, 201);
  } finally {
    await ctx.close();
  }
});

test('Skills Library: manual skill creation, archive import, passive inspection (no script execution), and backup/restore', async () => {
  const ctx = await createTestServer();
  const buildTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-skill-pkg-'));
  try {
    // 1. Create a fake skill archive containing a package.json, LICENSE, README.md, and a shell script
    // If the shell script were executed, it would create PWNED.txt in tmpRoot!
    const pkgDir = path.join(buildTmp, 'remotion-lut-helper');
    fs.mkdirSync(pkgDir, { recursive: true });
    const markerPath = path.join(ctx.tmpRoot, 'EXECUTED_MARKER.txt');
    fs.writeFileSync(
      path.join(pkgDir, 'install.sh'),
      `#!/bin/sh\necho "should-never-run" > "${markerPath}"\n`,
      { mode: 0o755 }
    );
    fs.writeFileSync(
      path.join(pkgDir, 'package.json'),
      JSON.stringify({
        name: 'remotion-lut-helper',
        description: 'LUT color grading helper templates for motion graphics.',
        license: 'Apache-2.0',
        dependencies: { colord: '^2.9.3' },
        scripts: { postinstall: 'sh install.sh' }
      })
    );
    fs.writeFileSync(path.join(pkgDir, 'README.md'), '# Remotion LUT Helper\nColor grading workflow.');

    const tarPath = path.join(buildTmp, 'remotion-lut-helper.tar.gz');
    execFileSync('tar', ['-czf', tarPath, '-C', buildTmp, 'remotion-lut-helper']);

    const tarBytes = fs.readFileSync(tarPath);
    const fd = new FormData();
    fd.append('category', 'motion-template');
    fd.append('githubRepo', 'example/remotion-lut-helper');
    fd.append('file', new Blob([tarBytes], { type: 'application/gzip' }), 'remotion-lut-helper.tar.gz');

    const impRes = await fetch(`${ctx.baseUrl}/api/skills/upload`, { method: 'POST', body: fd });
    assert.equal(impRes.status, 201);
    const { skill } = await impRes.json();

    // Verify script was NEVER executed
    assert.equal(fs.existsSync(markerPath), false, 'Imported script must NEVER execute automatically');

    // Verify passive inspection extracted metadata, dependencies, licence, and wrote REQUIREMENTS_INSPECTION.md
    assert.equal(skill.license, 'Apache-2.0');
    assert.equal(skill.dependencies.includes('npm:colord@^2.9.3'), true);
    assert.equal(skill.scriptsFound.includes('install.sh'), true);
    assert.equal(skill.installationStatus, 'inspected');
    assert.match(skill.requirementsDoc, /Safety Notice/);
    assert.match(skill.requirementsDoc, /install\.sh/);

    // 2. Test full workspace Backup & Restore
    const bkRes = await fetch(`${ctx.baseUrl}/api/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'pre-change' })
    });
    assert.equal(bkRes.status, 201);
    const { backup } = await bkRes.json();
    assert.ok(backup.size > 0);

    // Delete the skill, confirm skills count drops, then restore backup and confirm skill returns
    await fetch(`${ctx.baseUrl}/api/skills/${encodeURIComponent(skill.id)}`, { method: 'DELETE' });
    const skillsAfterDel = await fetch(`${ctx.baseUrl}/api/skills`).then((r) => r.json());
    assert.equal(skillsAfterDel.skills.some((s) => s.id === skill.id), false);

    const restRes = await fetch(`${ctx.baseUrl}/api/backups/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: backup.name })
    });
    assert.equal(restRes.status, 200);

    const skillsAfterRestore = await fetch(`${ctx.baseUrl}/api/skills`).then((r) => r.json());
    assert.equal(skillsAfterRestore.skills.some((s) => s.id === skill.id), true);

    // 3. Test multi-skill repository unpacking (/extract-nested)
    const multiDir = path.join(buildTmp, 'multi-skill-bundle');
    fs.mkdirSync(path.join(multiDir, '.claude/skills/alpha-edit'), { recursive: true });
    fs.mkdirSync(path.join(multiDir, '.opencode/skills/beta-shader'), { recursive: true });
    fs.writeFileSync(
      path.join(multiDir, '.claude/skills/alpha-edit/SKILL.md'),
      '---\nname: alpha-edit\ndescription: |\n  Multi-line video workflow skill.\n---\n# Alpha Edit\n'
    );
    fs.writeFileSync(
      path.join(multiDir, '.opencode/skills/beta-shader/SKILL.md'),
      '---\nname: beta-shader\ndescription: Procedural GLSL shader helper.\n---\n# Beta Shader\n'
    );
    const multiTar = path.join(buildTmp, 'multi-skill-bundle.tar.gz');
    execFileSync('tar', ['-czf', multiTar, '-C', buildTmp, 'multi-skill-bundle']);

    const fdMulti = new FormData();
    fdMulti.append('category', 'github-repo');
    fdMulti.append('githubRepo', 'example/multi-skill-bundle');
    fdMulti.append('file', new Blob([fs.readFileSync(multiTar)], { type: 'application/gzip' }), 'multi-skill-bundle.tar.gz');

    const upMulti = await fetch(`${ctx.baseUrl}/api/skills/upload`, { method: 'POST', body: fdMulti }).then((r) => r.json());
    const extRes = await fetch(`${ctx.baseUrl}/api/skills/${encodeURIComponent(upMulti.skill.id)}/extract-nested`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPrefix: 'multi' })
    });
    assert.equal(extRes.status, 201);
    const extJson = await extRes.json();
    assert.equal(extJson.count, 2);
    assert.equal(extJson.extracted.some((x) => x.folderName === 'multi--alpha-edit' && x.category === 'video-workflow'), true);
    assert.equal(extJson.extracted.some((x) => x.folderName === 'multi--beta-shader' && x.category === 'animation-tool'), true);
  } finally {
    fs.rmSync(buildTmp, { recursive: true, force: true });
    await ctx.close();
  }
});

test('Creative Media Toolchain: reports installed engines and inspects media / exports OTIO scenes', async () => {
  const ctx = await createTestServer();
  try {
    const tcRes = await fetch(`${ctx.baseUrl}/api/toolchain`);
    assert.equal(tcRes.status, 200);
    const tc = await tcRes.json();
    assert.equal(Boolean(tc.pythonTools && tc.pythonTools.opencv && tc.pythonTools.opencv.installed), true);
    assert.equal(Boolean(tc.pythonTools.scenedetect && tc.pythonTools.scenedetect.installed), true);
    assert.equal(Boolean(tc.pythonTools.opentimelineio && tc.pythonTools.opentimelineio.installed), true);
    assert.equal(Boolean(tc.pythonTools.pymediainfo && tc.pythonTools.pymediainfo.installed), true);
    assert.equal(Boolean(tc.nodePackages && tc.nodePackages.gsap && tc.nodePackages.gsap.installed), true);
    assert.equal(Boolean(tc.nodePackages.hyperframes && tc.nodePackages.hyperframes.installed), true);
    assert.equal(Boolean(tc.nodePackages.remotion && tc.nodePackages.remotion.installed), true);

    // Generate a 1-second synthetic test MP4 via installed FFmpeg and verify MediaInfo + PySceneDetect + OTIO export
    const sampleMp4 = path.join(ctx.tmpRoot, 'videos', 'uploads', 'test-clip.mp4');
    const ffmpegBin = tc.pythonTools.ffmpeg.binary;
    execFileSync(ffmpegBin, [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=320x180:r=24:d=0.5',
      '-f',
      'lavfi',
      '-i',
      'color=c=white:s=320x180:r=24:d=0.5',
      '-filter_complex',
      '[0:v][1:v]concat=n=2:v=1:a=0[v]',
      '-map',
      '[v]',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      sampleMp4
    ], { stdio: 'ignore' });

    const miRes = await fetch(`${ctx.baseUrl}/api/tools/mediainfo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'videos/uploads/test-clip.mp4' })
    });
    assert.equal(miRes.status, 200);
    const mi = await miRes.json();
    assert.equal(Array.isArray(mi.tracks), true);
    assert.equal(mi.tracks.some((t) => t.track_type === 'Video' && t.width === 320), true);

    const scRes = await fetch(`${ctx.baseUrl}/api/tools/scenes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'videos/uploads/test-clip.mp4', exportOtio: true })
    });
    assert.equal(scRes.status, 200);
    const sc = await scRes.json();
    assert.equal(sc.scene_count >= 1, true);
    assert.equal(sc.otioRelPath, 'projects/otio-timelines/test-clip-cuts.otio');
    assert.equal(fs.existsSync(path.join(ctx.tmpRoot, sc.otioRelPath)), true);
  } finally {
    await ctx.close();
  }
});

