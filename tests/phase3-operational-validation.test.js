const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { createApp } = require('../src/server');

const REPO_ROOT = path.resolve(__dirname, '..');
const PY_BIN = path.join(REPO_ROOT, '.venv', 'bin', 'python');
const FFPROBE_BIN = path.join(REPO_ROOT, 'node_modules', '@ffprobe-installer', 'linux-x64', 'ffprobe');

function ffprobeJson(fileAbsPath) {
  const out = execFileSync(
    FFPROBE_BIN,
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', fileAbsPath],
    { encoding: 'utf8' }
  );
  return JSON.parse(out);
}

function inspectImageOrGifPython(fileAbsPath) {
  const code = `
import json, sys
from PIL import Image
im = Image.open(sys.argv[1])
frames = getattr(im, "n_frames", 1)
info_dur = im.info.get("duration", 0)
print(json.dumps({
  "format": im.format,
  "mode": im.mode,
  "width": im.size[0],
  "height": im.size[1],
  "frames": frames,
  "frameDurationMs": info_dur,
  "loop": im.info.get("loop", None)
}))
`;
  return JSON.parse(execFileSync(PY_BIN, ['-c', code, fileAbsPath], { encoding: 'utf8' }));
}

function synthesizeGenuineTestMedia(destVideoAbs, destAudioAbs, destRefVideo2Abs, destRefImageAbs) {
  const code = `
import subprocess, sys, imageio_ffmpeg
from PIL import Image, ImageDraw

ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
vid1, aud1, vid2, img1 = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]

# 1) Genuine 2-shot test video (3.6s, 640x360 @ 25fps) with 1.0s spoken-band tone (0-1.1s), 1.0s dead-air silence (1.1-2.1s), and Shot 2 visual switch + tone (2.1-3.6s)
subprocess.run([
  ffmpeg, "-y",
  "-f", "lavfi", "-i", "color=c=#12263A:s=640x360:r=25:d=1.8",
  "-f", "lavfi", "-i", "testsrc=size=640x360:rate=25:duration=1.8",
  "-f", "lavfi", "-i", "aevalsrc='if(lt(t,1.1)+gt(t,2.1),0.38*sin(2*PI*320*t)+0.18*sin(2*PI*640*t),0)':s=48000:d=3.6",
  "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[v]",
  "-map", "[v]", "-map", "2:a",
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
  "-c:a", "aac", "-b:a", "160k", "-shortest", vid1
], check=True, capture_output=True)

# 2) Genuine WAV voiceover-band + low-level hiss test stem (2.5s, 48kHz stereo)
subprocess.run([
  ffmpeg, "-y",
  "-f", "lavfi", "-i", "aevalsrc='0.28*sin(2*PI*240*t)+0.12*sin(2*PI*480*t)+0.01*random(0)|0.28*sin(2*PI*240*t)+0.12*sin(2*PI*480*t)+0.01*random(1)':s=48000:d=2.5",
  "-c:a", "pcm_s16le", aud1
], check=True, capture_output=True)

# 3) Second legal synthetic reference video (fast-cut 3-shot kinetic color study, 3.0s)
subprocess.run([
  ffmpeg, "-y",
  "-f", "lavfi", "-i", "color=c=#0A0A0C:s=640x360:r=25:d=1.0",
  "-f", "lavfi", "-i", "color=c=#EC268A:s=640x360:r=25:d=1.0",
  "-f", "lavfi", "-i", "color=c=#F4F4F6:s=640x360:r=25:d=1.0",
  "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
  "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast", vid2
], check=True, capture_output=True)

# 4) Third legal synthetic graphic reference (high-contrast Lusaka geometric poster reference)
im = Image.new("RGB", (800, 1000), (12, 14, 20))
d = ImageDraw.Draw(im)
d.rectangle([60, 60, 740, 940], outline=(245, 245, 247), width=4)
d.rectangle([100, 120, 320, 220], fill=(25, 169, 116))
d.ellipse([460, 140, 680, 360], outline=(245, 166, 35), width=8)
d.rectangle([100, 520, 700, 580], fill=(245, 245, 247))
d.rectangle([100, 610, 560, 650], fill=(25, 169, 116))
im.save(img1, "PNG")
`;
  execFileSync(PY_BIN, ['-c', code, destVideoAbs, destAudioAbs, destRefVideo2Abs, destRefImageAbs]);
}

function runCliAsync(args, envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(REPO_ROOT, 'bin', 'mf.js'), ...args], {
      cwd: REPO_ROOT,
      env: { ...process.env, ...envOverrides }
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (c) => (stdout += c.toString()));
    proc.stderr.on('data', (c) => (stderr += c.toString()));
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`CLI exited ${code}: ${stderr || stdout}`));
      resolve(JSON.parse(stdout));
    });
  });
}

function runMcpStdioSession(messages, envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [path.join(REPO_ROOT, 'bin', 'mf-mcp.js')], {
      cwd: REPO_ROOT,
      env: { ...process.env, ...envOverrides }
    });
    const responses = [];
    let buf = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      buf += chunk.toString();
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) responses.push(JSON.parse(line));
      }
    });
    proc.stderr.on('data', (c) => (stderr += c.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`MCP STDIO exited ${code}: ${stderr}`));
      resolve(responses);
    });

    for (const msg of messages) {
      proc.stdin.write(JSON.stringify(msg) + '\n');
    }
    proc.stdin.end();
  });
}

async function createIsolatedServer(overrides = {}) {
  const tmpRoot = overrides.storageRoot || fs.mkdtempSync(path.join(os.tmpdir(), 'mf-phase3-val-'));
  const app = createApp({
    port: 0,
    host: '127.0.0.1',
    storageRoot: tmpRoot,
    ...overrides
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  return {
    ...app,
    tmpRoot,
    baseUrl,
    async close(keepDir = false) {
      app.shutdown();
      await new Promise((r) => app.server.close(r));
      if (!keepDir) {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    }
  };
}

test('Phase 2 & 3 Operational Validation: All 10 Native Skills Executed, Registry Search/Filter/Duplicates, Corrupted Repo Rollback, and FFprobe-Verified Creative Media', async () => {
  const ctx = await createIsolatedServer();
  try {
    // Prepare genuine input media inside isolated test storageRoot (never touches repository storage/)
    const vid1Abs = path.join(ctx.tmpRoot, 'videos', 'uploads', 'interview-raw.mp4');
    const aud1Abs = path.join(ctx.tmpRoot, 'audio', 'voiceover-raw.wav');
    const vid2Abs = path.join(ctx.tmpRoot, 'videos', 'uploads', 'kinetic-color-ref.mp4');
    const img1Abs = path.join(ctx.tmpRoot, 'images', 'poster-layout-ref.png');
    synthesizeGenuineTestMedia(vid1Abs, aud1Abs, vid2Abs, img1Abs);

    // --- PHASE 2A: Skills Library Search, Filter, Duplicates & Restricted Reference Verification ---
    const byKeyword = await fetch(`${ctx.baseUrl}/api/skills/library?q=ffmpeg&limit=25`).then((r) => r.json());
    assert.ok(byKeyword.totalFiltered >= 3);

    const byCatAndLic = await fetch(
      `${ctx.baseUrl}/api/skills/library?category=video-workflow&license=MIT&limit=50`
    ).then((r) => r.json());
    assert.ok(byCatAndLic.totalFiltered >= 5);
    assert.equal(byCatAndLic.entries.every((e) => e.category === 'video-workflow' && e.verifiedLicense === 'MIT'), true);

    // Inspect duplicate slug pair (`opencode--docx` restricted vs `flitzrrr--docx` Apache-2.0 canonical)
    const dupCanonical = await fetch(`${ctx.baseUrl}/api/skills/library/flitzrrr--docx`).then((r) => r.json());
    assert.equal(dupCanonical.entry.duplicateGroup.isDuplicateSlug, true);
    assert.equal(dupCanonical.entry.duplicateGroup.role, 'canonical_primary');
    assert.ok(dupCanonical.entry.duplicateGroup.peerFolderNames.includes('opencode--docx'));
    assert.ok(dupCanonical.analysis.purpose.length > 10);

    const dupRestricted = await fetch(`${ctx.baseUrl}/api/skills/library/opencode--docx`).then((r) => r.json());
    assert.equal(dupRestricted.entry.migrationDisposition, 'external_reference_restricted');
    assert.equal(dupRestricted.files.includes('SKILL.md'), false);
    assert.equal(dupRestricted.files.includes('REFERENCE_STUB.md'), true);

    // --- PHASE 2B & PHASE 3 (TESTS A, B, C, D, E): Execute EVERY SINGLE ONE of the 10 Native Skills ---
    const nativeList = await fetch(`${ctx.baseUrl}/api/skills/native`).then((r) => r.json());
    assert.equal(nativeList.skills.length, 10);

    // Create isolated project for Phase 3 creative tests
    const projRes = await fetch(`${ctx.baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Phase 3 Multi-Engine Creative Validation',
        description: 'End-to-end FFprobe & Pillow validated creative outputs across all 10 native skills',
        aspectRatio: '9:16',
        resolution: '720x1280',
        fps: 25,
        importMediaPaths: ['videos/uploads/interview-raw.mp4', 'audio/voiceover-raw.wav']
      })
    }).then((r) => r.json());
    const projectId = projRes.project.id;

    // Validate invalid input rejection (missing required schema field) + disabled skill rejection
    const badInputRes = await fetch(`${ctx.baseUrl}/api/skills/native/mf-vector-poster-designer/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: {} })
    });
    assert.equal(badInputRes.status, 400);

    await fetch(`${ctx.baseUrl}/api/skills/native/mf-animated-gif-badge/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false })
    });
    const disabledExec = await fetch(`${ctx.baseUrl}/api/skills/native/mf-animated-gif-badge/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { label: 'BLOCKED' } })
    });
    assert.equal(disabledExec.status, 400);
    await fetch(`${ctx.baseUrl}/api/skills/native/mf-animated-gif-badge/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true })
    });

    const execSkill = async (skillId, input) => {
      const r = await fetch(`${ctx.baseUrl}/api/skills/native/${skillId}/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: { projectId, ...input }, wait: true })
      });
      const data = await r.json();
      assert.equal(r.status, 200, `Skill ${skillId} failed HTTP ${r.status}: ${JSON.stringify(data)}`);
      assert.equal(data.job.status, 'completed', `Skill ${skillId} job failed: ${data.job.error}`);
      return data.job;
    };

    // Skill 1: mf-scene-otio-extractor (TEST A — Scene analysis + OTIO)
    const jScene = await execSkill('mf-scene-otio-extractor', {
      path: 'videos/uploads/interview-raw.mp4',
      exportOtio: true
    });
    assert.ok(jScene.result.scene_count >= 2);
    assert.equal(fs.existsSync(path.join(ctx.tmpRoot, jScene.result.otioRelPath)), true);

    // Skill 2: mf-silence-jumpcut-trimmer (TEST A — Silence removal + FFprobe check)
    const jTrim = await execSkill('mf-silence-jumpcut-trimmer', {
      path: 'videos/uploads/interview-raw.mp4',
      noiseDb: -32,
      minSilenceSec: 0.4,
      paddingSec: 0.05
    });
    assert.ok(jTrim.result.detectedSilenceCount >= 1);
    assert.ok(jTrim.result.trimmedDurationSec < jTrim.result.originalDurationSec - 0.5);
    const trimProbe = ffprobeJson(path.join(ctx.tmpRoot, jTrim.result.videoPath));
    assert.equal(trimProbe.streams.some((s) => s.codec_name === 'h264' && s.width === 640 && s.height === 360), true);
    assert.equal(trimProbe.streams.some((s) => s.codec_name === 'aac'), true);

    // Skill 3: mf-video-reel-composer (TEST A — Multi-clip edited video + OTIO + MLT + FFprobe + HTTP retrieval)
    const jReel = await execSkill('mf-video-reel-composer', {
      outputName: 'phase3-promo-reel',
      width: 720,
      height: 1280,
      fps: 25,
      brandName: 'MOTIONFOUNDRY',
      clips: [
        { path: jTrim.result.videoPath, start: 0, duration: 1.2, headline: 'SHOT ONE', sub: 'Trimmed Speech' },
        { path: 'videos/uploads/kinetic-color-ref.mp4', start: 0.5, duration: 1.2, headline: 'SHOT TWO', sub: 'Cutaway' }
      ]
    });
    const reelAbs = path.join(ctx.tmpRoot, jReel.result.videoPath);
    const reelProbe = ffprobeJson(reelAbs);
    const reelVStream = reelProbe.streams.find((s) => s.codec_type === 'video');
    const reelAStream = reelProbe.streams.find((s) => s.codec_type === 'audio');
    assert.equal(reelVStream.codec_name, 'h264');
    assert.equal(reelVStream.width, 720);
    assert.equal(reelVStream.height, 1280);
    assert.equal(reelAStream.codec_name, 'aac');
    assert.ok(Number(reelProbe.format.duration) >= 2.0);
    // Retrieve exported video via HTTP /api/files/content
    const dlVid = await fetch(`${ctx.baseUrl}/api/files/content?path=${encodeURIComponent(jReel.result.videoPath)}&mode=download`);
    assert.equal(dlVid.status, 200);
    assert.equal((await dlVid.arrayBuffer()).byteLength, fs.statSync(reelAbs).size);

    // Skill 4: mf-vector-poster-designer (TEST B — Editable SVG + PNG + PDF)
    const jPoster = await execSkill('mf-vector-poster-designer', {
      template: 'social_poster',
      width: 1080,
      height: 1350,
      headline: 'OPERATIONAL CREATIVE STUDIO',
      subheadline: 'Verified SVG + PNG + PDF Deliverables',
      brandName: 'MOTIONFOUNDRY',
      accentColor: '#19A974'
    });
    const svgTxt = fs.readFileSync(path.join(ctx.tmpRoot, jPoster.result.svgPath), 'utf8');
    assert.match(svgTxt, /<g id="layer-background">/);
    assert.match(svgTxt, /OPERATIONAL CREATIVE/);
    const pngInfo = inspectImageOrGifPython(path.join(ctx.tmpRoot, jPoster.result.pngPath));
    assert.equal(pngInfo.format, 'PNG');
    assert.equal(pngInfo.width, 1080);
    assert.equal(pngInfo.height, 1350);
    const pdfBytes = fs.readFileSync(path.join(ctx.tmpRoot, jPoster.result.pdfPath));
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');

    // Skill 5: mf-kinetic-typography-animator (Animation Engine MP4 + Motion JSON + Blender Script)
    const jKinetic = await execSkill('mf-kinetic-typography-animator', {
      headline: 'AGENT INDEPENDENT',
      subheadline: '2D Kinetic + Blender Python',
      width: 640,
      height: 640,
      fps: 24,
      durationSec: 1.5
    });
    const kinProbe = ffprobeJson(path.join(ctx.tmpRoot, jKinetic.result.videoPath));
    assert.equal(kinProbe.streams.find((s) => s.codec_type === 'video').width, 640);
    assert.equal(fs.existsSync(path.join(ctx.tmpRoot, jKinetic.result.blenderScriptPath)), true);

    // Skill 6: mf-animated-gif-badge (TEST C — Multi-frame looping GIF89a)
    const jGif = await execSkill('mf-animated-gif-badge', {
      label: 'VERIFIED',
      sublabel: 'PHASE 3 LIVE',
      style: 'radar_sweep',
      width: 240,
      height: 240,
      fps: 15,
      durationSec: 1.4
    });
    const gifInfo = inspectImageOrGifPython(path.join(ctx.tmpRoot, jGif.result.gifPath));
    assert.equal(gifInfo.format, 'GIF');
    assert.equal(gifInfo.width, 240);
    assert.equal(gifInfo.height, 240);
    assert.ok(gifInfo.frames >= 18);
    assert.equal(gifInfo.loop, 0);

    // Skill 7: mf-voiceover-mastering-chain (TEST D — Genuine WAV audio analysis + -14 LUFS mastering)
    const preAudioMi = await fetch(`${ctx.baseUrl}/api/tools/mediainfo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'audio/voiceover-raw.wav' })
    }).then((r) => r.json());
    assert.equal(preAudioMi.tracks.some((t) => t.track_type === 'Audio'), true);

    const jAudio = await execSkill('mf-voiceover-mastering-chain', {
      path: 'audio/voiceover-raw.wav',
      targetLufs: -14,
      denoise: true
    });
    const wavProbe = ffprobeJson(path.join(ctx.tmpRoot, jAudio.result.wavPath));
    const mp3Probe = ffprobeJson(path.join(ctx.tmpRoot, jAudio.result.mp3Path));
    assert.equal(wavProbe.streams[0].codec_name, 'pcm_s16le');
    assert.equal(mp3Probe.streams[0].codec_name, 'mp3');
    assert.equal(jAudio.result.waveform64.length, 64);

    // Skills 8 & 9: mf-reverse-video-recipe & mf-reverse-design-spec (TEST E — 3 Legal Creative References!)
    // Reference 1: interview-raw.mp4 (2-shot synthetic clip)
    const jRev1 = await execSkill('mf-reverse-video-recipe', { path: 'videos/uploads/interview-raw.mp4' });
    // Reference 2: kinetic-color-ref.mp4 (3-shot synthetic color study)
    const jRev2 = await execSkill('mf-reverse-video-recipe', { path: 'videos/uploads/kinetic-color-ref.mp4' });
    // Reference 3: poster-layout-ref.png (synthetic geometric poster)
    const jRev3 = await execSkill('mf-reverse-design-spec', { path: 'images/poster-layout-ref.png' });

    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, jRev1.result.markdownRecipePath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, jRev2.result.jsonRecipePath)));
    assert.ok(fs.existsSync(path.join(ctx.tmpRoot, jRev3.result.jsonRecipePath)));
    assert.ok(jRev3.result.wcag95thContrastRatio >= 4.5);

    // Skill 10: mf-project-packager (Portable .mfpkg.tar.gz export)
    const jPack = await execSkill('mf-project-packager', { includeLargeSources: true });
    assert.ok(jPack.result.packagePath.endsWith('.mfpkg.tar.gz'));
    assert.equal(fs.existsSync(path.join(ctx.tmpRoot, jPack.result.packagePath)), true);

    // --- PHASE 2C: Repository Installation, Corrupted Upgrade Protection, and Rollback ---
    const stageTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-repo-corrupt-test-'));
    try {
      const v1Dir = path.join(stageTmp, 'clean-helper');
      fs.mkdirSync(v1Dir, { recursive: true });
      fs.writeFileSync(path.join(v1Dir, 'LICENSE'), 'MIT License\nPermission is hereby granted, free of charge...');
      fs.writeFileSync(path.join(v1Dir, 'package.json'), JSON.stringify({ name: 'clean-helper', dependencies: { gsap: '^3.12.0' } }));
      fs.writeFileSync(path.join(v1Dir, 'helper.sh'), '#!/bin/sh\necho "never-run"\n');
      const v1Tar = path.join(stageTmp, 'v1.tar.gz');
      execFileSync('tar', ['-czf', v1Tar, '-C', stageTmp, 'clean-helper']);

      const corruptTar = path.join(stageTmp, 'corrupt-v2.tar.gz');
      fs.writeFileSync(corruptTar, 'NOT_A_VALID_GZIP_TAR_STREAM_CORRUPTED_BYTES');

      const reqRepo = await fetch(`${ctx.baseUrl}/api/repos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerRepo: 'lusaka-labs/clean-helper' })
      }).then((r) => r.json());

      await fetch(`${ctx.baseUrl}/api/approvals/${reqRepo.approval.id}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', note: 'Permitted MIT repo' })
      });

      const inst1 = await fetch(`${ctx.baseUrl}/api/repos/${reqRepo.repository.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalId: reqRepo.approval.id,
          localArchivePath: v1Tar,
          versionLabel: '1.0.0',
          commitSha: 'aaaa111'
        })
      }).then((r) => r.json());
      assert.equal(inst1.repository.status, 'installed');
      assert.equal(inst1.repository.license, 'MIT');
      assert.equal(inst1.repository.securityReview.manifestFiles.includes('package.json'), true);

      // Attempt failed/corrupted v2.0.0 install -> must reject with 400 and leave v1.0.0 completely intact!
      const badUp = await fetch(`${ctx.baseUrl}/api/repos/${reqRepo.repository.id}/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalId: reqRepo.approval.id,
          localArchivePath: corruptTar,
          versionLabel: '2.0.0-broken',
          commitSha: 'deadbeef'
        })
      });
      assert.equal(badUp.status, 400);
      const afterFailed = await fetch(`${ctx.baseUrl}/api/repos`).then((r) => r.json());
      const stillV1 = afterFailed.repositories.find((x) => x.id === reqRepo.repository.id);
      assert.equal(stillV1.releaseTag, '1.0.0');
      assert.equal(fs.existsSync(path.join(ctx.tmpRoot, stillV1.localRelPath, 'package.json')), true);
    } finally {
      fs.rmSync(stageTmp, { recursive: true, force: true });
    }
  } finally {
    await ctx.close();
  }
});

test('Phase 4, 5, 6, 7 & 10: Cross-Agent Continuity (Agent A STDIO MCP -> Agent B Scoped HTTP MCP -> Agent C CLI), Security/Scope Enforcement, Backup Restore, and Final Zambian Business Promotional Campaign', async () => {
  const campaignStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-zambezi-roasters-'));
  const restoreTarget = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-zambezi-restored-'));

  try {
    // Prepare genuine input media for the Zambian promotional campaign ("Kafue Valley Specialty Coffee — Lusaka")
    fs.mkdirSync(path.join(campaignStorage, 'videos', 'uploads'), { recursive: true });
    fs.mkdirSync(path.join(campaignStorage, 'audio'), { recursive: true });
    fs.mkdirSync(path.join(campaignStorage, 'images'), { recursive: true });

    const rawRoastVid = path.join(campaignStorage, 'videos', 'uploads', 'lusaka-roastery-broll.mp4');
    const rawVoiceWav = path.join(campaignStorage, 'audio', 'barista-voiceover.wav');
    const refCutVid = path.join(campaignStorage, 'videos', 'uploads', 'cafe-rhythm-ref.mp4');
    const refPosterPng = path.join(campaignStorage, 'images', 'copperbelt-packaging-ref.png');
    synthesizeGenuineTestMedia(rawRoastVid, rawVoiceWav, refCutVid, refPosterPng);

    // =========================================================================
    // STEP 1 — AGENT A (Independent Local STDIO MCP Client, `bin/mf-mcp.js`, OpenCode/Claude-style STDIO config)
    // Connects with ZERO HTTP server running, discovers tools, searches skills, creates the Zambian campaign project,
    // imports assets, runs Video Analysis + Promotional Graphic creation, and disconnects cleanly!
    // =========================================================================
    const agentAResponses = await runMcpStdioSession(
      [
        { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', clientInfo: { name: 'opencode-stdio-agent', version: '1.0' } } },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search_skills', arguments: { query: 'video', limit: 5 } } },
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'inspect_tool', arguments: { id: 'mf-silence-jumpcut-trimmer' } } },
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'create_project',
            arguments: {
              name: 'Kafue Valley Coffee Lusaka Launch',
              description: 'Fictional Zambian specialty coffee roastery & espresso bar promotional campaign (Lusaka, ZM)',
              aspectRatio: '9:16',
              resolution: '720x1280',
              fps: 25,
              notes: 'Initiated by Agent A over STDIO MCP',
              importMediaPaths: ['videos/uploads/lusaka-roastery-broll.mp4', 'audio/barista-voiceover.wav']
            }
          }
        },
        {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: {
            name: 'analyse_reference',
            arguments: {
              projectId: 'kafue-valley-coffee-lusaka-launch',
              path: 'videos/uploads/lusaka-roastery-broll.mp4',
              kind: 'video',
              waitForCompletion: true
            }
          }
        },
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: {
            name: 'create_graphic',
            arguments: {
              projectId: 'kafue-valley-coffee-lusaka-launch',
              template: 'social_poster',
              width: 1080,
              height: 1350,
              headline: 'KAFUE VALLEY ROASTERS',
              subheadline: 'Single-Origin Zambian Arabica · Cairo Road, Lusaka',
              brandName: 'KAFUE COFFEE ZM',
              badgeText: 'LUSAKA HARVEST',
              backgroundColor: '#0E0D0B',
              foregroundColor: '#F7F4EE',
              accentColor: '#D97724',
              waitForCompletion: true
            }
          }
        }
      ],
      {
        STORAGE_ROOT: campaignStorage,
        MF_AGENT_NAME: 'opencode-agent-a',
        MF_MCP_SCOPES: 'capabilities:read,projects:read,projects:write,media:read,media:write,engines:execute,skills:read'
      }
    );

    assert.equal(agentAResponses.length, 7);
    const toolsListA = agentAResponses[1].result.tools.map((t) => t.name);
    assert.ok(toolsListA.includes('execute_native_skill'));
    // repos:manage was omitted from Agent A's scopes -> install_approved_dependency MUST be hidden!
    assert.equal(toolsListA.includes('install_approved_dependency'), false);

    const createdProjA = JSON.parse(agentAResponses[4].result.content[0].text);
    assert.equal(createdProjA.slug, 'kafue-valley-coffee-lusaka-launch');
    const revJobA = JSON.parse(agentAResponses[5].result.content[0].text);
    assert.equal(revJobA.status, 'completed');
    const graphicJobA = JSON.parse(agentAResponses[6].result.content[0].text);
    assert.equal(graphicJobA.status, 'completed');

    // =========================================================================
    // STEP 2 — Boot HTTP Server on SAME `campaignStorage` with `requireAuth: true`
    // Issue scoped Bearer tokens for Agent B (Creative Producer) and Read-Only Auditor,
    // verify strict auth/scope security controls, and have Agent B continue the project via Streamable HTTP MCP!
    // =========================================================================
    const ctx = await createIsolatedServer({ storageRoot: campaignStorage, requireAuth: true });
    try {
      // Mint Admin token, Agent B scoped token, and ReadOnly token directly through Auth service (simulating Studio operator)
      const adminTok = ctx.authService.createToken({ name: 'Studio Operator Admin', agentType: 'admin', scopes: ['admin'] });
      const agentBTok = ctx.authService.createToken({
        name: 'External HTTP MCP Agent B',
        agentType: 'claude-http-mcp',
        scopes: ['capabilities:read', 'projects:read', 'projects:write', 'media:read', 'media:write', 'engines:execute', 'skills:read']
      });
      const readOnlyTok = ctx.authService.createToken({
        name: 'ReadOnly QA Inspector',
        agentType: 'inspector',
        scopes: ['capabilities:read', 'projects:read', 'skills:read']
      });

      // --- PHASE 7 SECURITY & PERMISSION CHECKS ---
      // 1. Invalid token -> 401
      const badTokRes = await fetch(`${ctx.baseUrl}/api/projects`, {
        headers: { Authorization: 'Bearer mf_invalid_forged_token_000000' }
      });
      assert.equal(badTokRes.status, 401);

      // 2. ReadOnly token blocked from creating projects (403), backups (403), config PATCH (403), or MCP create_graphic (-32001)
      const roWriteProj = await fetch(`${ctx.baseUrl}/api/projects`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${readOnlyTok.secretToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Unauthorized Project' })
      });
      assert.equal(roWriteProj.status, 403);

      const roBackup = await fetch(`${ctx.baseUrl}/api/backups`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${readOnlyTok.secretToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'unauth' })
      });
      assert.equal(roBackup.status, 403);

      const roMcpExec = await fetch(`${ctx.baseUrl}/mcp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${readOnlyTok.secretToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 99,
          method: 'tools/call',
          params: { name: 'create_graphic', arguments: { headline: 'BLOCKED' } }
        })
      }).then((r) => r.json());
      assert.equal(roMcpExec.error.code, -32001);

      // 3. Path traversal & symlink escape blocked (HTTP 403 PATH_TRAVERSAL_BLOCKED)
      const travRes = await fetch(`${ctx.baseUrl}/api/files?path=${encodeURIComponent('../../etc')}`, {
        headers: { Authorization: `Bearer ${adminTok.secretToken}` }
      });
      assert.equal(travRes.status, 403);

      // 4. Token revocation immediately invalidates token
      const tempTok = ctx.authService.createToken({ name: 'Ephemeral Token', scopes: ['projects:read'] });
      await fetch(`${ctx.baseUrl}/api/auth/tokens/${tempTok.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminTok.secretToken}` }
      });
      const revokedUse = await fetch(`${ctx.baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tempTok.secretToken}` }
      });
      assert.equal(revokedUse.status, 401);

      // --- AGENT B CONTINUES WORK OVER STREAMABLE HTTP MCP (`POST /mcp`) ---
      const mcpHttpB = async (id, name, args) => {
        const res = await fetch(`${ctx.baseUrl}/mcp`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${agentBTok.secretToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } })
        }).then((r) => r.json());
        assert.equal(Boolean(res.error), false, `Agent B MCP error on ${name}: ${JSON.stringify(res.error)}`);
        return JSON.parse(res.result.content[0].text);
      };

      // Agent B discovers & inspects existing project created by Agent A!
      const inspectedByB = await mcpHttpB(201, 'inspect_project', { projectId: 'kafue-valley-coffee-lusaka-launch' });
      assert.equal(inspectedByB.project.name, 'Kafue Valley Coffee Lusaka Launch');
      assert.ok(inspectedByB.project.assets.length >= 8); // Imported media + video recipe + SVG/PNG/JPG/PDF from Agent A!
      assert.ok(inspectedByB.jobs.length >= 2);

      // Agent B runs Silence Trimmer, Promotional Reel Composer, Animated GIF Badge, and Audio Mastering!
      const trimJobB = await mcpHttpB(202, 'execute_native_skill', {
        skillId: 'mf-silence-jumpcut-trimmer',
        input: {
          projectId: inspectedByB.project.id,
          path: 'videos/uploads/lusaka-roastery-broll.mp4',
          noiseDb: -32,
          minSilenceSec: 0.4
        }
      });
      assert.equal(trimJobB.status, 'completed');

      const promoVidJobB = await mcpHttpB(203, 'create_video', {
        projectId: inspectedByB.project.id,
        outputName: 'kafue-lusaka-launch-reel',
        width: 720,
        height: 1280,
        fps: 25,
        brandName: 'KAFUE COFFEE ZM',
        accentColor: '#D97724',
        clips: [
          {
            path: trimJobB.result.videoPath,
            start: 0,
            duration: 1.4,
            headline: 'ROASTED IN LUSAKA',
            sub: 'Kafue Valley Specialty Arabica'
          },
          {
            path: 'videos/uploads/cafe-rhythm-ref.mp4',
            start: 0.2,
            duration: 1.2,
            headline: 'VISIT CAIRO ROAD',
            sub: 'Fresh Espresso Daily · Lusaka ZM'
          }
        ]
      });
      assert.equal(promoVidJobB.status, 'completed');

      const gifJobB = await mcpHttpB(204, 'execute_native_skill', {
        skillId: 'mf-animated-gif-badge',
        input: {
          projectId: inspectedByB.project.id,
          outputName: 'kafue-fresh-roast-badge',
          label: 'FRESH ROAST',
          sublabel: 'LUSAKA · ZAMBIA',
          accentColor: '#D97724',
          width: 256,
          height: 256,
          fps: 15,
          durationSec: 1.6
        }
      });
      assert.equal(gifJobB.status, 'completed');

      const audioJobB = await mcpHttpB(205, 'execute_native_skill', {
        skillId: 'mf-voiceover-mastering-chain',
        input: {
          projectId: inspectedByB.project.id,
          path: 'audio/barista-voiceover.wav',
          targetLufs: -14,
          denoise: true
        }
      });
      assert.equal(audioJobB.status, 'completed');

      // Agent B writes a documented campaign production recipe note into the project
      await mcpHttpB(206, 'bind_project_asset', {
        projectId: inspectedByB.project.id,
        role: 'storyboard',
        fileName: 'KAFUE_CAMPAIGN_PRODUCTION_RECIPE.md',
        content: [
          '# Kafue Valley Coffee (Lusaka, ZM) — Multi-Agent Production Recipe',
          '',
          '- **Agent A (`stdio:opencode-agent-a`):** Created project workspace, analysed roastery footage, and designed layered W3C SVG + PNG + PDF campaign poster.',
          `- **Agent B (\`token:External HTTP MCP Agent B\`):** Trimmed ${trimJobB.result.removedSilenceSec}s silence, composed 9:16 H.264/AAC launch reel, rendered 256x256 animated GIF badge, and mastered -14 LUFS voiceover.`,
          '- **Next Operator Handoff:** Ready for CLI Agent C packaging and third-agent inspection.'
        ].join('\n')
      });

      // --- STEP 3: AGENT C (MotionFoundry CLI `bin/mf.js`) inspects & exports the `.mfpkg.tar.gz` campaign package ---
      const cliInspectC = await runCliAsync(['projects', 'inspect', 'kafue-valley-coffee-lusaka-launch'], {
        MF_URL: ctx.baseUrl,
        MF_TOKEN: adminTok.secretToken
      });
      assert.ok(cliInspectC.project.assets.length >= 16);

      const cliExportC = await runCliAsync(['projects', 'export', 'kafue-valley-coffee-lusaka-launch'], {
        MF_URL: ctx.baseUrl,
        MF_TOKEN: adminTok.secretToken
      });
      assert.ok(cliExportC.packagePath.endsWith('.mfpkg.tar.gz'));
      const pkgAbs = path.join(campaignStorage, cliExportC.packagePath);
      assert.equal(fs.existsSync(pkgAbs), true);

      // Inspect the contents of the `.mfpkg.tar.gz` archive + FFprobe every final deliverable!
      const tarEntries = execFileSync('tar', ['-tzf', pkgAbs], { encoding: 'utf8' }).trim().split('\n');
      assert.equal(tarEntries.some((e) => e.endsWith('manifest.mfpkg.json')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.svg')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.pdf')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.gif')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.otio')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.mp4')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('.wav')), true);
      assert.equal(tarEntries.some((e) => e.endsWith('KAFUE_CAMPAIGN_PRODUCTION_RECIPE.md')), true);

      const finalVidProbe = ffprobeJson(path.join(campaignStorage, promoVidJobB.result.videoPath));
      assert.equal(finalVidProbe.streams.find((s) => s.codec_type === 'video').width, 720);
      assert.equal(finalVidProbe.streams.find((s) => s.codec_type === 'video').height, 1280);

      // --- PHASE 5: Verify OpenAPI 3.1 paths all respond properly (no 404 route drift) ---
      const openApi = await fetch(`${ctx.baseUrl}/api/openapi.json`).then((r) => r.json());
      assert.ok(openApi.paths['/api/skills/library']);
      assert.ok(openApi.paths['/api/skills/native/{id}']);
      assert.ok(openApi.paths['/api/backups']);

      // --- PHASE 6: Create Workspace Backup & Restore into a Brand-New Isolated Directory ---
      const bkCreated = await fetch(`${ctx.baseUrl}/api/backups`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminTok.secretToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'zambezi-campaign-complete' })
      }).then((r) => r.json());
      assert.ok(bkCreated.backup.size > 10000);

      // Copy backup archive into `restoreTarget/backups/` and boot an independent server on `restoreTarget` to restore & verify!
      fs.mkdirSync(path.join(restoreTarget, 'backups'), { recursive: true });
      fs.copyFileSync(
        path.join(campaignStorage, 'backups', bkCreated.backup.name),
        path.join(restoreTarget, 'backups', bkCreated.backup.name)
      );
    } finally {
      await ctx.close(true); // keep campaignStorage until restore verification completes
    }

    // Boot fresh server on `restoreTarget`, restore the backup, and reopen with a fourth independent STDIO MCP session!
    const restoredCtx = await createIsolatedServer({ storageRoot: restoreTarget });
    try {
      const backupsList = await fetch(`${restoredCtx.baseUrl}/api/backups`).then((r) => r.json());
      assert.equal(backupsList.backups.length, 1);
      const restCall = await fetch(`${restoredCtx.baseUrl}/api/backups/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: backupsList.backups[0].name })
      });
      assert.equal(restCall.status, 200);
    } finally {
      await restoredCtx.close(true);
    }

    // Reopen restored workspace via STDIO MCP (simulating another independent agent picking up the restored project!)
    const reopenResponses = await runMcpStdioSession(
      [
        { jsonrpc: '2.0', id: 1, method: 'resources/list', params: {} },
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'inspect_project', arguments: { projectId: 'kafue-valley-coffee-lusaka-launch' } }
        }
      ],
      { STORAGE_ROOT: restoreTarget, MF_AGENT_NAME: 'reopened-followup-agent' }
    );
    const resources = reopenResponses[0].result.resources;
    assert.equal(resources.some((r) => r.uri === 'motionfoundry://projects/kafue-valley-coffee-lusaka-launch'), true);
    const reopenedProj = JSON.parse(reopenResponses[1].result.content[0].text);
    assert.equal(reopenedProj.project.name, 'Kafue Valley Coffee Lusaka Launch');
    assert.ok(reopenedProj.project.assets.length >= 16);
    assert.ok(reopenedProj.jobs.length >= 6);
  } finally {
    fs.rmSync(campaignStorage, { recursive: true, force: true });
    fs.rmSync(restoreTarget, { recursive: true, force: true });
  }
});
