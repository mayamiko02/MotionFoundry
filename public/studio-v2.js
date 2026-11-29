(() => {
  'use strict';

  const v2State = {
    capabilities: null,
    projects: [],
    selectedProjectId: null,
    activeStudioTab: 'design',
    jobs: [],
    workflows: [],
    nativeSkills: [],
    skillAudit: null,
    repos: [],
    approvals: [],
    tokens: [],
    auditLogs: [],
    adapters: null,
    sse: null,
    lastReverseResult: null
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtBytes(bytes) {
    if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const val = bytes / Math.pow(1024, i);
    return `${val < 10 && i > 0 ? val.toFixed(1) : Math.round(val)} ${units[i]}`;
  }

  function toast(msg, type = 'info') {
    const stack = document.getElementById('toast-Stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  async function apiJson(url, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, { ...opts, headers });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  function setBreadcrumbs(title) {
    const nav = document.getElementById('breadcrumbs');
    if (!nav) return;
    nav.innerHTML = `<span class="crumb-btn">Command Center</span><span class="crumb-sep">/</span><span class="crumb-btn current">${esc(
      title
    )}</span>`;
  }

  async function refreshPlatformBadgesAndKpis() {
    try {
      const [caps, projsRes, jobsRes, overview] = await Promise.all([
        apiJson('/api/capabilities'),
        apiJson('/api/projects'),
        apiJson('/api/jobs?limit=30'),
        apiJson('/api/overview')
      ]);
      v2State.capabilities = caps;
      v2State.projects = projsRes.projects || [];
      v2State.jobs = jobsRes.jobs || [];

      const pBadge = document.getElementById('projects-count-badge');
      if (pBadge) pBadge.textContent = String(v2State.projects.length);

      const runningCount = v2State.jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;
      const jBadge = document.getElementById('active-jobs-badge');
      if (jBadge) jBadge.textContent = String(runningCount);

      const kpiEl = document.getElementById('live-platform-kpis');
      if (kpiEl) {
        const opEngines = (caps.engines || []).filter((e) => e.status === 'operational').length;
        const diskFree = overview.filesystemFreeBytes ? `${fmtBytes(overview.filesystemFreeBytes)} free` : 'Local FS';
        kpiEl.innerHTML = `
          <div class="studio-kpi-card">
            <span class="studio-kpi-label">Operational Engines</span>
            <span class="studio-kpi-value">${opEngines} / ${(caps.engines || []).length}</span>
            <span class="studio-kpi-sub">Video · Design · Animation · Audio · Reverse Lab</span>
          </div>
          <div class="studio-kpi-card">
            <span class="studio-kpi-label">Native Executable Skills</span>
            <span class="studio-kpi-value">${caps.nativeSkillsCount || 0}</span>
            <span class="studio-kpi-sub">Original MIT · Schema-validated (+952 audited)</span>
          </div>
          <div class="studio-kpi-card">
            <span class="studio-kpi-label">Active Projects</span>
            <span class="studio-kpi-value">${v2State.projects.length}</span>
            <span class="studio-kpi-sub">Portable .mfpkg + OTIO + Editable SVG</span>
          </div>
          <div class="studio-kpi-card">
            <span class="studio-kpi-label">Job Queue &amp; Workflows</span>
            <span class="studio-kpi-value">${v2State.jobs.length}</span>
            <span class="studio-kpi-sub">${runningCount} active · ${caps.workflowsCount || 0} workflows</span>
          </div>
          <div class="studio-kpi-card">
            <span class="studio-kpi-label">Host Disk Telemetry</span>
            <span class="studio-kpi-value">${fmtBytes(overview.totalBytes)}</span>
            <span class="studio-kpi-sub">${diskFree} of ${fmtBytes(overview.filesystemTotalBytes)} OS disk</span>
          </div>
        `;
      }
    } catch (err) {
      console.warn('[StudioV2 KPI refresh]', err);
    }
  }

  function connectJobStream() {
    if (v2State.sse) return;
    try {
      const es = new EventSource('/api/jobs/stream');
      es.addEventListener('job_updated', (ev) => {
        try {
          const job = JSON.parse(ev.data);
          const idx = v2State.jobs.findIndex((j) => j.id === job.id);
          if (idx >= 0) v2State.jobs[idx] = job;
          else v2State.jobs.unshift(job);

          const runningCount = v2State.jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;
          const jBadge = document.getElementById('active-jobs-badge');
          if (jBadge) jBadge.textContent = String(runningCount);

          const jwView = document.getElementById('jobs-workflows-view');
          if (jwView && !jwView.classList.contains('hidden')) {
            renderJobsListInDom();
          }
        } catch {}
      });
      v2State.sse = es;
    } catch {}
  }

  // =========================================================================
  // 1. PROJECTS & PORTABLE EXPORTS VIEW
  // =========================================================================
  async function renderStudioProjectsView() {
    setBreadcrumbs('Projects & Portable Exports');
    const container = document.getElementById('studio-projects-view');
    const { projects } = await apiJson('/api/projects');
    v2State.projects = projects || [];
    if (!v2State.selectedProjectId && v2State.projects[0]) {
      v2State.selectedProjectId = v2State.projects[0].id;
    }

    let detail = null;
    if (v2State.selectedProjectId) {
      try {
        detail = await apiJson(`/api/projects/${encodeURIComponent(v2State.selectedProjectId)}`);
      } catch {}
    }

    const projCards = v2State.projects
      .map(
        (p) => `
        <div class="studio-panel" style="padding:14px;cursor:pointer;border-color:${
          p.id === v2State.selectedProjectId ? 'var(--text-primary)' : 'var(--border-subtle)'
        }" data-select-proj="${esc(p.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <strong>${esc(p.name)}</strong>
            <span class="mono-tag">${esc(p.aspectRatio)} · ${esc(p.resolution)} · ${p.fps}fps</span>
          </div>
          <div style="color:var(--text-secondary);font-size:12px;margin-top:4px">${esc(p.description || 'Structured creative project')}</div>
          <div style="display:flex;gap:10px;margin-top:8px;font-size:11.5px;color:var(--text-muted)">
            <span>${p.assetCount} assets (${fmtBytes(p.totalBytes)})</span>
            <span>Slug: <code>${esc(p.slug)}</code></span>
          </div>
        </div>
      `
      )
      .join('');

    const assetsRows = (detail?.project?.assets || [])
      .map((a) => {
        const badgeCls =
          a.editability === 'native_editable'
            ? 'editable'
            : a.editability === 'interchange'
            ? 'interchange'
            : '';
        return `
          <tr>
            <td style="font-weight:500;color:var(--text-primary)">${esc(a.name)}</td>
            <td><span class="mono-tag">${esc(a.role)}</span></td>
            <td><span class="mono-tag ${badgeCls}">${esc(a.editability)}</span></td>
            <td>${fmtBytes(a.sizeBytes)}</td>
            <td>
              <a class="btn btn-secondary" style="height:26px;padding:0 8px;font-size:11.5px;text-decoration:none" href="/api/files/content?path=${encodeURIComponent(
                a.relPath
              )}&mode=download">Download</a>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h2 class="studio-panel-title">First-Class Creative Projects</h2>
            <div style="color:var(--text-secondary);font-size:12.5px">
              Every project tracks genuinely editable source files (<code>native_editable</code>), timeline interchange files (<code>.otio</code> / <code>.mlt</code>), and rendered deliverables (<code>.mp4</code> / <code>.png</code> / <code>.wav</code>).
            </div>
          </div>
          <button id="btn-new-studio-project" class="btn btn-primary" type="button">+ New Project</button>
        </div>

        <div id="new-proj-inline-form" class="hidden" style="border-top:1px solid var(--border-subtle);padding-top:14px;margin-top:10px">
          <div class="form-grid-2">
            <label class="form-field"><span>Project Name</span><input id="np-name" class="input-text" placeholder="Q4 Product Launch Reels" /></label>
            <label class="form-field"><span>Aspect &amp; Resolution</span>
              <select id="np-preset" class="input-text">
                <option value="9:16|1080x1920|30">9:16 Vertical Reel (1080x1920 · 30fps)</option>
                <option value="16:9|1920x1080|30">16:9 Widescreen (1920x1080 · 30fps)</option>
                <option value="1:1|1080x1080|30">1:1 Square Post (1080x1080 · 30fps)</option>
              </select>
            </label>
          </div>
          <label class="form-field" style="margin-top:10px"><span>Creative Brief / Notes</span><input id="np-desc" class="input-text" placeholder="Brand tone, pacing, deliverables..." /></label>
          <div style="margin-top:10px;display:flex;gap:8px">
            <button id="np-submit" class="btn btn-primary" type="button">Create Project</button>
            <button id="np-cancel" class="btn btn-secondary" type="button">Cancel</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px;margin-top:12px">
          ${projCards}
        </div>
      </div>

      ${
        detail?.project
          ? `
        <div class="studio-panel">
          <div class="studio-panel-header">
            <div>
              <h3 class="studio-panel-title">${esc(detail.project.name)} — Asset &amp; Editability Ledger</h3>
              <div style="color:var(--text-secondary);font-size:12px">Root: <code>storage/${esc(
                detail.project.rootRelPath
              )}</code> · ${(detail.project.versions || []).length} version snapshots</div>
            </div>
            <div style="display:flex;gap:8px">
              <button id="btn-export-mfpkg" class="btn btn-primary" type="button">Export Portable .mfpkg.tar.gz</button>
            </div>
          </div>
          <div class="items-table-wrap">
            <table class="items-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Role</th>
                  <th>Editability Classification</th>
                  <th>Size</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>${assetsRows || '<tr><td colspan="5">No assets registered yet.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `
          : ''
      }
    `;

    container.querySelectorAll('[data-select-proj]').forEach((card) => {
      card.addEventListener('click', () => {
        v2State.selectedProjectId = card.dataset.selectProj;
        renderStudioProjectsView();
      });
    });

    const newBtn = document.getElementById('btn-new-studio-project');
    const formBox = document.getElementById('new-proj-inline-form');
    if (newBtn && formBox) {
      newBtn.addEventListener('click', () => formBox.classList.toggle('hidden'));
      document.getElementById('np-cancel').addEventListener('click', () => formBox.classList.add('hidden'));
      document.getElementById('np-submit').addEventListener('click', async () => {
        const name = document.getElementById('np-name').value.trim();
        if (!name) return toast('Enter a project name.', 'error');
        const [aspectRatio, resolution, fps] = document.getElementById('np-preset').value.split('|');
        const description = document.getElementById('np-desc').value.trim();
        try {
          const created = await apiJson('/api/projects', {
            method: 'POST',
            body: { name, description, aspectRatio, resolution, fps: Number(fps) }
          });
          v2State.selectedProjectId = created.project.id;
          toast(`Created project "${created.project.name}"`, 'success');
          await refreshPlatformBadgesAndKpis();
          renderStudioProjectsView();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    const expBtn = document.getElementById('btn-export-mfpkg');
    if (expBtn && detail?.project) {
      expBtn.addEventListener('click', async () => {
        expBtn.disabled = true;
        expBtn.textContent = 'Packaging .mfpkg.tar.gz...';
        try {
          const res = await apiJson(`/api/projects/${encodeURIComponent(detail.project.id)}/export`, {
            method: 'POST',
            body: { includeLargeSources: false }
          });
          toast(`Exported ${res.packagePath} (${fmtBytes(res.sizeBytes)})`, 'success');
          renderStudioProjectsView();
        } catch (err) {
          toast(err.message, 'error');
        } finally {
          expBtn.disabled = false;
          expBtn.textContent = 'Export Portable .mfpkg.tar.gz';
        }
      });
    }
  }

  // =========================================================================
  // 2. CREATIVE STUDIOS VIEW (Design, Animation, Video, Audio)
  // =========================================================================
  async function renderCreativeStudiosView() {
    setBreadcrumbs('Creative Studios');
    const container = document.getElementById('creative-studios-view');
    const [caps, projsRes, overview] = await Promise.all([
      apiJson('/api/capabilities'),
      apiJson('/api/projects'),
      apiJson('/api/overview?limit=20')
    ]);
    v2State.capabilities = caps;
    v2State.projects = projsRes.projects || [];

    const projOptions = v2State.projects
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
      .join('');

    const engineStrip = (caps.engines || [])
      .map(
        (e) => `
        <div class="studio-kpi-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="studio-kpi-label">${esc(e.id)}</span>
            <span class="mono-tag operational">${esc(e.status)}</span>
          </div>
          <div style="font-weight:600;margin-top:4px">${esc(e.name)}</div>
          <div class="studio-kpi-sub">${(e.operations || []).length} live operations</div>
        </div>
      `
      )
      .join('');

    const tab = v2State.activeStudioTab;

    let studioFormHtml = '';
    if (tab === 'design') {
      studioFormHtml = `
        <h3 class="studio-panel-title" style="margin-bottom:8px">Graphic Design &amp; Vector Studio (Editable Layered SVG + PNG/JPEG/PDF)</h3>
        <p style="color:var(--text-secondary);margin-top:0">Generates a genuinely editable W3C SVG 1.1 vector document with semantic layer groups (<code>layer-background</code>, <code>layer-grid</code>, <code>layer-typography</code>) alongside raster &amp; print exports.</p>
        <div class="form-grid-2">
          <label class="form-field"><span>Target Project</span><select id="cs-proj" class="input-text">${projOptions}</select></label>
          <label class="form-field"><span>Template</span>
            <select id="dg-template" class="input-text">
              <option value="social_poster">Editorial Social Poster (1080x1350)</option>
              <option value="logo_mark">Geometric Monogram / Brand Mark (1024x1024)</option>
            </select>
          </label>
          <label class="form-field"><span>Headline</span><input id="dg-headline" class="input-text" value="PRECISION MOTION SYSTEM" /></label>
          <label class="form-field"><span>Subheadline</span><input id="dg-sub" class="input-text" value="Editable Vector Architecture · Print &amp; Digital Ready" /></label>
          <label class="form-field"><span>Brand Name</span><input id="dg-brand" class="input-text" value="MOTIONFOUNDRY" /></label>
          <label class="form-field"><span>Accent Colour (Hex)</span><input id="dg-accent" class="input-text" value="#ffffff" /></label>
        </div>
        <div style="margin-top:14px">
          <button id="btn-run-design" class="btn btn-primary" type="button">Generate Editable SVG + PNG/JPG/PDF</button>
        </div>
        <div id="studio-live-output" style="margin-top:16px"></div>
      `;
    } else if (tab === 'animation') {
      studioFormHtml = `
        <h3 class="studio-panel-title" style="margin-bottom:8px">2D Kinetic Typography &amp; Blender 3D Script Studio</h3>
        <p style="color:var(--text-secondary);margin-top:0">Renders eased 2D kinetic typography with synthesized audio cues to H.264 MP4, plus an editable <code>.motion.json</code> specification and parametric Blender <code>.blender.py</code> scene generator.</p>
        <div class="form-grid-2">
          <label class="form-field"><span>Target Project</span><select id="cs-proj" class="input-text">${projOptions}</select></label>
          <label class="form-field"><span>Headline</span><input id="an-headline" class="input-text" value="KINETIC STUDIO ENGINE" /></label>
          <label class="form-field"><span>Subheadline</span><input id="an-sub" class="input-text" value="Procedural Easing · Synchronised Audio · 30 FPS" /></label>
          <label class="form-field"><span>Duration (Seconds)</span><input id="an-dur" type="number" step="0.5" min="1.5" max="10" class="input-text" value="3.0" /></label>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
          <button id="btn-run-anim" class="btn btn-primary" type="button">Render Animation MP4 + Motion Spec + Blender Script</button>
          <button id="btn-run-gif-badge" class="btn btn-secondary" type="button">Render Animated GIF Badge (.gif + .gif-spec.json)</button>
        </div>
        <div id="studio-live-output" style="margin-top:16px"></div>
      `;
    } else if (tab === 'video') {
      studioFormHtml = `
        <h3 class="studio-panel-title" style="margin-bottom:8px">Video Reel &amp; OpenTimelineIO Studio</h3>
        <p style="color:var(--text-secondary);margin-top:0">Composes multi-clip social reels with streaming low-RAM frame rendering, lower-third overlays, EBU R128 <code>-14 LUFS</code> loudness normalization, and simultaneous <code>.otio</code> + <code>.mlt</code> timeline interchange exports.</p>
        <div class="form-grid-2">
          <label class="form-field"><span>Target Project</span><select id="cs-proj" class="input-text">${projOptions}</select></label>
          <label class="form-field"><span>Source Clip Path (Workspace Relative)</span><input id="vd-clip" class="input-text" value="videos/uploads/DSC_4255.MOV" /></label>
          <label class="form-field"><span>Hook / Headline Overlay</span><input id="vd-hook" class="input-text" value="ENGINEERED FOR PRODUCTION" /></label>
          <label class="form-field"><span>Clip Trim Duration (s)</span><input id="vd-dur" type="number" min="1.5" max="15" step="0.5" class="input-text" value="3.0" /></label>
        </div>
        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
          <button id="btn-run-video" class="btn btn-primary" type="button">Render Edited MP4 + OTIO + MLT</button>
          <button id="btn-run-trim-silence" class="btn btn-secondary" type="button">Auto-Trim Silences &amp; Export OTIO</button>
        </div>
        <div id="studio-live-output" style="margin-top:16px"></div>
      `;
    } else if (tab === 'audio') {
      studioFormHtml = `
        <h3 class="studio-panel-title" style="margin-bottom:8px">Audio Mastering &amp; Loudness Studio</h3>
        <p style="color:var(--text-secondary);margin-top:0">Extracts and masters dialogue/music tracks with 80 Hz rumble filtering, FFT spectral denoise, presence EQ, and broadcast <code>-14 LUFS</code> normalization to WAV + MP3 + 64-bin waveform JSON.</p>
        <div class="form-grid-2">
          <label class="form-field"><span>Target Project</span><select id="cs-proj" class="input-text">${projOptions}</select></label>
          <label class="form-field"><span>Source Video or Audio Path</span><input id="au-src" class="input-text" value="videos/uploads/DSC_4255.MOV" /></label>
        </div>
        <div style="margin-top:14px">
          <button id="btn-run-audio" class="btn btn-primary" type="button">Master Audio (-14 LUFS WAV + MP3)</button>
        </div>
        <div id="studio-live-output" style="margin-top:16px"></div>
      `;
    }

    container.innerHTML = `
      <div class="studio-kpi-grid">${engineStrip}</div>
      <div class="studio-panel">
        <div class="studio-tabs">
          <button class="studio-tab ${tab === 'design' ? 'active' : ''}" data-st-tab="design" type="button">Graphic Design &amp; SVG</button>
          <button class="studio-tab ${tab === 'animation' ? 'active' : ''}" data-st-tab="animation" type="button">2D &amp; 3D Animation</button>
          <button class="studio-tab ${tab === 'video' ? 'active' : ''}" data-st-tab="video" type="button">Video &amp; OTIO NLE</button>
          <button class="studio-tab ${tab === 'audio' ? 'active' : ''}" data-st-tab="audio" type="button">Audio Mastering</button>
        </div>
        ${studioFormHtml}
      </div>
    `;

    container.querySelectorAll('[data-st-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        v2State.activeStudioTab = btn.dataset.stTab;
        renderCreativeStudiosView();
      });
    });

    const outBox = document.getElementById('studio-live-output');

    const runEngineJob = async (btnEl, payload) => {
      btnEl.disabled = true;
      const orig = btnEl.textContent;
      btnEl.textContent = 'Running Creative Engine Job...';
      outBox.innerHTML = `<div class="muted-meta">Executing on asynchronous Job Queue...</div>`;
      try {
        const { job } = await apiJson('/api/jobs', { method: 'POST', body: { ...payload, wait: true } });
        toast(`Completed: ${job.title}`, 'success');
        await refreshPlatformBadgesAndKpis();
        const r = job.result || {};
        let previewMedia = '';
        if (r.pngPath || r.gifPath) {
          const imgRel = r.pngPath || r.gifPath;
          previewMedia = `<img src="/api/files/content?path=${encodeURIComponent(
            imgRel
          )}&mode=inline&t=${Date.now()}" style="max-height:320px;border:1px solid var(--border-strong);border-radius:6px;margin-bottom:10px" />`;
        } else if (r.videoPath) {
          previewMedia = `<video controls src="/api/files/content?path=${encodeURIComponent(
            r.videoPath
          )}&mode=inline&t=${Date.now()}" style="max-height:340px;border:1px solid var(--border-strong);border-radius:6px;margin-bottom:10px"></video>`;
        } else if (r.mp3Path) {
          previewMedia = `<audio controls src="/api/files/content?path=${encodeURIComponent(
            r.mp3Path
          )}&mode=inline&t=${Date.now()}" style="width:100%;margin-bottom:10px"></audio>`;
        }
        outBox.innerHTML = `
          ${previewMedia}
          <div class="studio-code-block">${esc(JSON.stringify(r, null, 2))}</div>
        `;
      } catch (err) {
        outBox.innerHTML = `<div style="color:var(--danger)">Error: ${esc(err.message)}</div>`;
        toast(err.message, 'error');
      } finally {
        btnEl.disabled = false;
        btnEl.textContent = orig;
      }
    };

    const btnDesign = document.getElementById('btn-run-design');
    if (btnDesign) {
      btnDesign.addEventListener('click', () =>
        runEngineJob(btnDesign, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'design',
          operation: 'create_graphic',
          input: {
            projectId: document.getElementById('cs-proj').value,
            template: document.getElementById('dg-template').value,
            headline: document.getElementById('dg-headline').value,
            subheadline: document.getElementById('dg-sub').value,
            brandName: document.getElementById('dg-brand').value,
            accentColor: document.getElementById('dg-accent').value
          }
        })
      );
    }

    const btnAnim = document.getElementById('btn-run-anim');
    if (btnAnim) {
      btnAnim.addEventListener('click', () =>
        runEngineJob(btnAnim, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'animation',
          operation: 'render_kinetic_typography',
          input: {
            projectId: document.getElementById('cs-proj').value,
            headline: document.getElementById('an-headline').value,
            subheadline: document.getElementById('an-sub').value,
            durationSec: Number(document.getElementById('an-dur').value || 3)
          }
        })
      );
    }

    const btnGifBadge = document.getElementById('btn-run-gif-badge');
    if (btnGifBadge) {
      btnGifBadge.addEventListener('click', () =>
        runEngineJob(btnGifBadge, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'animation',
          operation: 'render_gif_badge',
          input: {
            projectId: document.getElementById('cs-proj').value,
            label: document.getElementById('an-headline').value,
            sublabel: document.getElementById('an-sub').value.slice(0, 24),
            durationSec: Math.min(6, Math.max(1, Number(document.getElementById('an-dur').value || 1.6)))
          }
        })
      );
    }

    const btnVideo = document.getElementById('btn-run-video');
    if (btnVideo) {
      btnVideo.addEventListener('click', () =>
        runEngineJob(btnVideo, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'video',
          operation: 'compose_reel',
          input: {
            projectId: document.getElementById('cs-proj').value,
            width: 720,
            height: 1280,
            fps: 25,
            brandName: 'MOTIONFOUNDRY',
            clips: [
              {
                path: document.getElementById('vd-clip').value.trim(),
                start: 0,
                duration: Number(document.getElementById('vd-dur').value || 3),
                headline: document.getElementById('vd-hook').value.trim(),
                sub: 'Rendered via MotionFoundry Video Engine'
              }
            ]
          }
        })
      );
    }

    const btnTrimSilence = document.getElementById('btn-run-trim-silence');
    if (btnTrimSilence) {
      btnTrimSilence.addEventListener('click', () =>
        runEngineJob(btnTrimSilence, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'video',
          operation: 'trim_silences',
          input: {
            projectId: document.getElementById('cs-proj').value,
            path: document.getElementById('vd-clip').value.trim()
          }
        })
      );
    }

    const btnAudio = document.getElementById('btn-run-audio');
    if (btnAudio) {
      btnAudio.addEventListener('click', () =>
        runEngineJob(btnAudio, {
          projectId: document.getElementById('cs-proj').value,
          engine: 'audio',
          operation: 'master_audio',
          input: {
            projectId: document.getElementById('cs-proj').value,
            path: document.getElementById('au-src').value.trim()
          }
        })
      );
    }
  }

  // =========================================================================
  // 3. REVERSE ENGINEERING LAB VIEW
  // =========================================================================
  async function renderReverseLabView() {
    setBreadcrumbs('Reverse Engineering Lab');
    const container = document.getElementById('reverse-lab-view');
    const { projects } = await apiJson('/api/projects');
    const projOpts = (projects || [])
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
      .join('');

    container.innerHTML = `
      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h2 class="studio-panel-title">Creative Reverse Engineering Lab</h2>
            <div style="color:var(--text-secondary);font-size:12.5px">
              Inspects any local video or graphic asset to extract observable shot boundaries, pacing rhythm, optical-flow camera motion, luminance/WCAG contrast, dominant hex palette, and an actionable <strong>Editing Recipe / Design Specification</strong>. Never claims to recover unrecoverable original proprietary source projects.
            </div>
          </div>
        </div>

        <div class="form-grid-2">
          <label class="form-field"><span>Media Type</span>
            <select id="rl-kind" class="input-text">
              <option value="video">Video Reference (Editing Recipe)</option>
              <option value="image">Graphic / Poster Reference (Design Spec)</option>
            </select>
          </label>
          <label class="form-field"><span>Save Recipe Into Project</span>
            <select id="rl-proj" class="input-text">${projOpts}</select>
          </label>
        </div>
        <label class="form-field" style="margin-top:10px">
          <span>Workspace-Relative Media Path</span>
          <input id="rl-path" class="input-text" value="videos/generated/reels-rank-industries/Reel-Variation-1-Dynamic-Hook-Cut.mp4" />
        </label>
        <div style="margin-top:12px">
          <button id="btn-run-reverse" class="btn btn-primary" type="button">Analyse Reference &amp; Generate Recipe</button>
        </div>
      </div>

      <div id="reverse-lab-results"></div>
    `;

    const runBtn = document.getElementById('btn-run-reverse');
    const resDiv = document.getElementById('reverse-lab-results');

    runBtn.addEventListener('click', async () => {
      const kind = document.getElementById('rl-kind').value;
      const projectId = document.getElementById('rl-proj').value;
      const targetPath = document.getElementById('rl-path').value.trim();
      if (!targetPath) return toast('Provide a workspace media path.', 'error');

      runBtn.disabled = true;
      runBtn.textContent = 'Extracting Cuts, Motion, Loudness & Palette...';
      resDiv.innerHTML = `<div class="studio-panel">Analysing <code>${esc(targetPath)}</code>...</div>`;
      try {
        const { job } = await apiJson('/api/jobs', {
          method: 'POST',
          body: {
            projectId,
            engine: 'reverse_lab',
            operation: kind === 'image' ? 'analyze_image' : 'analyze_video',
            input: { path: targetPath, projectId },
            wait: true
          }
        });
        const r = job.result || {};
        const swatches = (r.colorPalette || [])
          .map(
            (c) => `
            <div style="display:flex;align-items:center;gap:8px;background:var(--bg-elevated);padding:6px 10px;border-radius:5px;border:1px solid var(--border-subtle)">
              <span style="width:18px;height:18px;border-radius:3px;background:${esc(c.hex)};border:1px solid #fff3"></span>
              <span style="font-family:var(--font-mono);font-size:12px">${esc(c.hex)}</span>
              <span style="color:var(--text-muted);font-size:11px">${c.sharePct}%</span>
            </div>
          `
          )
          .join('');

        resDiv.innerHTML = `
          <div class="studio-panel">
            <div class="studio-panel-header">
              <h3 class="studio-panel-title">Extracted Creative Recipe &amp; Observable Telemetry</h3>
              <span class="mono-tag operational">Saved: ${esc(r.markdownRecipePath || r.jsonRecipePath || '')}</span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">${swatches}</div>
            <div class="studio-code-block">${esc(JSON.stringify(r, null, 2))}</div>
          </div>
        `;
        toast('Reverse Engineering Recipe generated.', 'success');
      } catch (err) {
        resDiv.innerHTML = `<div class="studio-panel" style="color:var(--danger)">${esc(err.message)}</div>`;
        toast(err.message, 'error');
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Analyse Reference & Generate Recipe';
      }
    });
  }

  // =========================================================================
  // 4. JOBS, WORKFLOWS & NATIVE SKILLS VIEW
  // =========================================================================
  function renderJobsListInDom() {
    const tbody = document.getElementById('live-jobs-tbody');
    if (!tbody) return;
    tbody.innerHTML =
      v2State.jobs
        .map(
          (j) => `
          <tr>
            <td style="font-family:var(--font-mono);font-size:11.5px">${esc(j.id)}</td>
            <td style="font-weight:500;color:var(--text-primary)">${esc(j.title)}</td>
            <td><span class="mono-tag">${esc(j.engine)}:${esc(j.operation)}</span></td>
            <td>
              <span class="mono-tag ${j.status === 'completed' ? 'operational' : j.status === 'running' ? 'interchange' : ''}">${esc(
                j.status
              )} (${j.progress}%)</span>
              <div class="job-progress-track"><div class="job-progress-fill" style="width:${j.progress}%"></div></div>
            </td>
            <td style="font-size:11.5px;color:var(--text-secondary)">${esc(j.progressMessage || '')}</td>
          </tr>
        `
        )
        .join('') || '<tr><td colspan="5">No jobs queued yet.</td></tr>';
  }

  async function renderJobsWorkflowsView() {
    setBreadcrumbs('Jobs, Workflows & Native Skills');
    const container = document.getElementById('jobs-workflows-view');
    const [jobsRes, wfRes, nativeRes, auditRes] = await Promise.all([
      apiJson('/api/jobs?limit=30'),
      apiJson('/api/workflows'),
      apiJson('/api/skills/native'),
      apiJson('/api/skills/audit?limit=15')
    ]);
    v2State.jobs = jobsRes.jobs || [];
    v2State.workflows = wfRes.workflows || [];
    v2State.nativeSkills = nativeRes.skills || [];
    v2State.skillAudit = auditRes;

    const wfCards = v2State.workflows
      .map(
        (w) => `
        <div class="studio-kpi-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>${esc(w.name)}</strong>
            <span class="mono-tag">${(w.steps || []).length} steps</span>
          </div>
          <div style="color:var(--text-secondary);font-size:12px;margin:4px 0">${esc(w.description)}</div>
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">Slug: ${esc(w.slug)}</div>
        </div>
      `
      )
      .join('');

    const nativeRows = v2State.nativeSkills
      .map(
        (s) => `
        <tr>
          <td style="font-family:var(--font-mono);color:var(--text-primary)">${esc(s.id)}</td>
          <td>${esc(s.name)}</td>
          <td><span class="mono-tag operational">${esc(s.handlerKey || 'declarative')}</span></td>
          <td><span class="mono-tag">${esc(s.license)} · v${esc(s.version)}</span></td>
        </tr>
      `
      )
      .join('');

    const sum = auditRes.summary || {};
    container.innerHTML = `
      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h2 class="studio-panel-title">Live Asynchronous Production Job Queue (SSE Streamed)</h2>
            <div style="color:var(--text-secondary);font-size:12.5px">SQLite WAL backed with automatic crash/restart recovery.</div>
          </div>
        </div>
        <div class="items-table-wrap">
          <table class="items-table">
            <thead>
              <tr><th>Job ID</th><th>Title</th><th>Engine</th><th>Progress</th><th>Latest Telemetry</th></tr>
            </thead>
            <tbody id="live-jobs-tbody"></tbody>
          </table>
        </div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <h3 class="studio-panel-title">Original MotionFoundry Executable Skills (${v2State.nativeSkills.length})</h3>
          <span class="mono-tag operational">Schema-Validated · Independently Implemented</span>
        </div>
        <div class="items-table-wrap">
          <table class="items-table">
            <thead><tr><th>Skill ID</th><th>Name</th><th>Engine Target</th><th>Licence &amp; Version</th></tr></thead>
            <tbody>${nativeRows}</tbody>
          </table>
        </div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <h3 class="studio-panel-title">Composable Multi-Step Workflows</h3>
        </div>
        <div class="form-grid-2">${wfCards}</div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h3 class="studio-panel-title">952 Imported Catalogue Engineering &amp; Licence Audit</h3>
            <div style="color:var(--text-secondary);font-size:12px">
              Truthful separation between executable native skills and passive instructional/reference imports.
            </div>
          </div>
        </div>
        <div class="studio-code-block">${esc(JSON.stringify(sum, null, 2))}</div>
      </div>
    `;

    renderJobsListInDom();
  }

  // =========================================================================
  // 5. AGENTS (MCP), REPOSITORIES, APPROVAL GATES & SECURITY HUB
  // =========================================================================
  async function renderAgentHubView() {
    setBreadcrumbs('Agents, Repositories & Security');
    const container = document.getElementById('agent-hub-view');
    const [adapRes, reposRes, apprRes, tokRes, audRes] = await Promise.all([
      apiJson('/api/agents/adapters'),
      apiJson('/api/repos'),
      apiJson('/api/approvals'),
      apiJson('/api/auth/tokens'),
      apiJson('/api/audit?limit=25')
    ]);

    const pendingRows = (apprRes.approvals || [])
      .map(
        (a) => `
        <tr>
          <td style="font-family:var(--font-mono)">${esc(a.id)}</td>
          <td>${esc(a.summary)}</td>
          <td><span class="mono-tag ${a.status === 'approved' ? 'operational' : a.status === 'pending' ? 'interchange' : ''}">${esc(
            a.status
          )}</span></td>
          <td>
            ${
              a.status === 'pending'
                ? `<button class="btn btn-primary" style="height:26px;padding:0 8px;font-size:11.5px" data-approve-id="${esc(
                    a.id
                  )}">Approve</button>
                   <button class="btn btn-secondary" style="height:26px;padding:0 8px;font-size:11.5px" data-reject-id="${esc(
                     a.id
                   )}">Reject</button>`
                : esc(a.decidedBy || '—')
            }
          </td>
        </tr>
      `
      )
      .join('');

    const tokRows = (tokRes.tokens || [])
      .map(
        (t) => `
        <tr>
          <td><strong>${esc(t.name)}</strong></td>
          <td><span class="mono-tag">${esc(t.agentType)}</span></td>
          <td style="font-family:var(--font-mono)">${esc(t.tokenPrefix)}...</td>
          <td style="font-size:11.5px">${esc((t.scopes || []).join(', '))}</td>
          <td>${t.active === false || t.revokedAt ? '<span class="mono-tag">revoked</span>' : '<span class="mono-tag operational">active</span>'}</td>
        </tr>
      `
      )
      .join('');

    container.innerHTML = `
      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h2 class="studio-panel-title">Universal Agent Connectivity (MCP STDIO + Streamable HTTP + CLI + OpenAPI 3.1)</h2>
            <div style="color:var(--text-secondary);font-size:12.5px">
              Zero vendor lock-in: connect OpenCode, Claude Code, Google Antigravity, Arena Agent Mode, or custom HTTP/MCP clients simultaneously.
            </div>
          </div>
          <a href="/api/openapi.json" target="_blank" class="btn btn-secondary" style="text-decoration:none">OpenAPI 3.1 JSON</a>
        </div>
        <div class="form-grid-2">
          <div>
            <div style="font-weight:600;margin-bottom:6px">OpenCode (<code>adapters/opencode/opencode.json</code>)</div>
            <div class="studio-code-block">${esc(JSON.stringify(adapRes.adapters.opencode.stdioConfig, null, 2))}</div>
          </div>
          <div>
            <div style="font-weight:600;margin-bottom:6px">Claude Code &amp; Google Antigravity (<code>.mcp.json</code>)</div>
            <div class="studio-code-block">${esc(JSON.stringify(adapRes.adapters.claude_code.mcpJson, null, 2))}</div>
          </div>
        </div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h3 class="studio-panel-title">Scoped Agent API Tokens</h3>
            <div style="color:var(--text-secondary);font-size:12px">Issue least-privilege Bearer tokens per external coding agent.</div>
          </div>
          <button id="btn-issue-token" class="btn btn-primary" type="button">+ Issue Agent Token</button>
        </div>
        <div id="new-token-banner" class="hidden" style="margin-bottom:12px"></div>
        <div class="items-table-wrap">
          <table class="items-table">
            <thead><tr><th>Name</th><th>Agent Type</th><th>Prefix</th><th>Scopes</th><th>Status</th></tr></thead>
            <tbody>${tokRows || '<tr><td colspan="5">No tokens issued yet (loopback local studio access enabled).</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <div>
            <h3 class="studio-panel-title">Security Approval Gates &amp; Managed Repositories (${(reposRes.repositories || []).length})</h3>
            <div style="color:var(--text-secondary);font-size:12px">External repositories require explicit approval before installation and never auto-execute untrusted scripts.</div>
          </div>
          <button id="btn-req-repo" class="btn btn-secondary" type="button">+ Request Repo Approval</button>
        </div>
        <div class="items-table-wrap">
          <table class="items-table">
            <thead><tr><th>Approval ID</th><th>Request Summary</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>${pendingRows || '<tr><td colspan="4">No pending approval requests.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="studio-panel">
        <div class="studio-panel-header">
          <h3 class="studio-panel-title">Recent Security &amp; Agent Audit Log</h3>
          <button id="btn-purge-temp" class="btn btn-secondary" type="button">Purge Temp Cache</button>
        </div>
        <div class="studio-code-block">${esc(JSON.stringify((audRes.logs || []).slice(0, 12), null, 2))}</div>
      </div>
    `;

    document.getElementById('btn-issue-token').addEventListener('click', async () => {
      try {
        const res = await apiJson('/api/auth/tokens', {
          method: 'POST',
          body: {
            name: `Studio Agent Token ${new Date().toISOString().slice(11, 16)}`,
            agentType: 'mcp-agent'
          }
        });
        const banner = document.getElementById('new-token-banner');
        banner.classList.remove('hidden');
        banner.innerHTML = `<div class="studio-code-block" style="border-color:var(--text-primary)"><strong>Copy Secret Token Now (shown once):</strong>\n${esc(
          res.token.secretToken
        )}</div>`;
        toast('Scoped agent token issued.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('btn-req-repo').addEventListener('click', async () => {
      const ownerRepo = window.prompt('Enter GitHub owner/repo to queue for security approval (e.g. AcademySoftwareFoundation/OpenTimelineIO):');
      if (!ownerRepo) return;
      try {
        await apiJson('/api/repos', { method: 'POST', body: { ownerRepo } });
        toast(`Queued "${ownerRepo}" for approval.`, 'success');
        renderAgentHubView();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-approve-id]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiJson(`/api/approvals/${encodeURIComponent(b.dataset.approveId)}/decide`, {
          method: 'POST',
          body: { decision: 'approved', note: 'Approved in Studio Dashboard' }
        });
        toast('Approval granted.', 'success');
        renderAgentHubView();
      });
    });

    container.querySelectorAll('[data-reject-id]').forEach((b) => {
      b.addEventListener('click', async () => {
        await apiJson(`/api/approvals/${encodeURIComponent(b.dataset.rejectId)}/decide`, {
          method: 'POST',
          body: { decision: 'rejected', note: 'Rejected in Studio Dashboard' }
        });
        toast('Request rejected.', 'info');
        renderAgentHubView();
      });
    });

    document.getElementById('btn-purge-temp').addEventListener('click', async () => {
      const r = await apiJson('/api/storage/purge-temp', { method: 'POST', body: {} });
      toast(`Purged ${r.removedCount} temp items (${fmtBytes(r.freedBytes)}).`, 'success');
    });
  }

  async function openSection(sectionKey) {
    if (sectionKey === 'studio-projects') return renderStudioProjectsView();
    if (sectionKey === 'creative-studios') return renderCreativeStudiosView();
    if (sectionKey === 'reverse-lab') return renderReverseLabView();
    if (sectionKey === 'jobs-workflows') return renderJobsWorkflowsView();
    if (sectionKey === 'agent-hub') return renderAgentHubView();
  }

  window.MotionFoundryStudioV2 = {
    openSection,
    refreshPlatformBadgesAndKpis
  };

  document.addEventListener('DOMContentLoaded', () => {
    refreshPlatformBadgesAndKpis();
    connectJobStream();
  });
})();
