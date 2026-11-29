/* MotionFoundry Frontend Controller (Zero external dependencies) */
(function () {
  'use strict';

  const ICONS = {
    home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z"/></svg>',
    video: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="15" height="14" rx="2"/><polygon points="22 7 17 12 22 17 22 7"/></svg>',
    audio: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    image: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
    document: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/></svg>',
    asset: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    project: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
    skills: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    folderPlus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>',
    upload: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    grid: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    list: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    shield: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    code: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    archive: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>',
    github: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>',
    plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    menu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>'
  };

  const state = {
    activeSection: 'home', // home | videos | audio | images | documents | assets | projects | skills | downloads | search
    currentPath: '',
    breadcrumbs: [{ name: 'Home', path: '' }],
    items: [],
    selectedItem: null,
    viewMode: localStorage.getItem('mf_viewMode') || 'grid',
    sortBy: localStorage.getItem('mf_sortBy') || 'name-asc',
    filterKind: '',
    searchQuery: '',
    skillCategoryFilter: '',
    skillRepoFilter: '',
    skillSearchQuery: '',
    skills: [],
    overview: null,
    config: {
      maxUploadBytes: 500 * 1024 * 1024,
      storageQuotaBytes: 10 * 1024 * 1024 * 1024,
      sections: []
    }
  };

  // --- HELPERS ---
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function iconForKind(kind) {
    switch (kind) {
      case 'folder':
        return ICONS.folder;
      case 'video':
        return ICONS.video;
      case 'audio':
        return ICONS.audio;
      case 'image':
        return ICONS.image;
      case 'text':
      case 'pdf':
        return ICONS.document;
      case 'code':
        return ICONS.code;
      case 'archive':
        return ICONS.archive;
      case 'project':
        return ICONS.project;
      case 'asset':
        return ICONS.asset;
      default:
        return ICONS.file;
    }
  }

  async function api(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    const res = await fetch(url, { ...options, headers });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(msg);
    }
    return data;
  }

  function showToast(message, type = 'info') {
    const stack = document.getElementById('toast-Stack');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 4200);
  }

  function hydrateStaticIcons() {
    document.querySelectorAll('[data-icon]').forEach((node) => {
      const key = node.getAttribute('data-icon');
      if (ICONS[key]) node.innerHTML = ICONS[key];
    });
  }

  // --- MODAL CONTROLLER ---
  function openModal(title, htmlContent, { wide = false, onMount } = {}) {
    const backdrop = document.getElementById('modal-backdrop');
    const card = document.getElementById('modal-card');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');

    card.classList.toggle('wide', Boolean(wide));
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.classList.remove('hidden');

    if (typeof onMount === 'function') {
      onMount(bodyEl, closeModal);
    }
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  }

  // --- OVERVIEW & SIDEBAR METRICS ---
  async function refreshOverview() {
    try {
      const data = await api('/api/overview');
      state.overview = data;
      state.config.maxUploadBytes = data.maxUploadBytes;

      const pct = data.quotaBytes > 0 ? Math.min(100, (data.totalBytes / data.quotaBytes) * 100) : 0;
      document.getElementById('storage-percent').textContent = `${pct < 1 && pct > 0 ? '<1' : Math.round(pct)}%`;
      document.getElementById('storage-bar-fill').style.width = `${Math.max(pct, data.totalBytes > 0 ? 2 : 0)}%`;
      document.getElementById('storage-detail').textContent = `${formatBytes(data.totalBytes)} of ${formatBytes(
        data.quotaBytes
      )} (${data.totalFiles} files)`;

      document.getElementById('skills-count-badge').textContent = String(data.skillsCount || 0);
      document.getElementById('trash-count-badge').textContent = String(data.trashCount || 0);
      document.getElementById('upload-limit-pill').textContent = `Max upload: ${formatBytes(data.maxUploadBytes)}`;

      if (state.activeSection === 'home' && !state.searchQuery) {
        renderHomeView();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- NAVIGATION ---
  async function navigateSection(sectionKey) {
    closeMobileSidebar();
    state.searchQuery = '';
    document.getElementById('global-search').value = '';
    document.getElementById('clear-search-btn').classList.add('hidden');

    state.activeSection = sectionKey;
    updateSidebarActive(sectionKey);

    if (sectionKey === 'home') {
      state.currentPath = '';
      closeInspector();
      await refreshOverview();
      renderStageVisibility();
      renderBreadcrumbs([{ name: 'Home', path: '' }]);
      renderHomeView();
      return;
    }

    if (sectionKey === 'skills') {
      state.currentPath = 'skills';
      closeInspector();
      renderStageVisibility();
      renderBreadcrumbs([
        { name: 'Home', path: '__home__' },
        { name: 'Skills Library', path: '__skills__' }
      ]);
      await loadSkills();
      return;
    }

    const v2Sections = new Set([
      'studio-projects',
      'creative-studios',
      'reverse-lab',
      'jobs-workflows',
      'agent-hub'
    ]);
    if (v2Sections.has(sectionKey)) {
      state.currentPath = '';
      closeInspector();
      renderStageVisibility();
      if (window.MotionFoundryStudioV2 && typeof window.MotionFoundryStudioV2.openSection === 'function') {
        await window.MotionFoundryStudioV2.openSection(sectionKey);
      }
      return;
    }

    await openDirectory(sectionKey);
  }

  async function openDirectory(relPath) {
    try {
      const listing = await api(`/api/files?path=${encodeURIComponent(relPath)}`);
      state.currentPath = listing.path;
      state.items = listing.items;

      // Determine sidebar section highlight from top folder
      const topSeg = listing.path.split('/')[0] || 'home';
      const validNavs = new Set([
        'videos',
        'audio',
        'images',
        'documents',
        'assets',
        'projects',
        'skills',
        'downloads'
      ]);
      state.activeSection = validNavs.has(topSeg) ? topSeg : 'explorer';
      if (state.activeSection === 'skills') {
        // User navigated into a specific skill's folder to inspect its files
        state.activeSection = 'explorer';
        updateSidebarActive('skills');
      } else {
        updateSidebarActive(topSeg);
      }

      renderStageVisibility();
      renderBreadcrumbs(listing.breadcrumbs);
      renderExplorerItems();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function updateSidebarActive(key) {
    document.querySelectorAll('#nav-list .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === key);
    });
  }

  function renderStageVisibility() {
    const homeEl = document.getElementById('home-view');
    const expEl = document.getElementById('explorer-view');
    const skillsEl = document.getElementById('skills-view');
    const toolbarEl = document.getElementById('explorer-toolbar');
    const newFolderBtn = document.getElementById('new-folder-btn');

    const v2Ids = [
      'studio-projects',
      'creative-studios',
      'reverse-lab',
      'jobs-workflows',
      'agent-hub'
    ];
    const isV2 = v2Ids.includes(state.activeSection) && !state.searchQuery;
    const isHome = state.activeSection === 'home' && !state.searchQuery;
    const isSkills = state.activeSection === 'skills' && !state.searchQuery;
    const isExplorer = !isHome && !isSkills && !isV2;

    homeEl.classList.toggle('hidden', !isHome);
    skillsEl.classList.toggle('hidden', !isSkills);
    expEl.classList.toggle('hidden', !isExplorer);
    v2Ids.forEach((vid) => {
      const el = document.getElementById(`${vid}-view`);
      if (el) el.classList.toggle('hidden', state.activeSection !== vid || Boolean(state.searchQuery));
    });

    toolbarEl.classList.toggle('hidden', isSkills || isV2);
    newFolderBtn.classList.toggle('hidden', isHome || isSkills || isV2 || Boolean(state.searchQuery));

    document.getElementById('view-grid-btn').classList.toggle('active', state.viewMode === 'grid');
    document.getElementById('view-list-btn').classList.toggle('active', state.viewMode === 'list');
  }

  function renderBreadcrumbs(crumbs) {
    const nav = document.getElementById('breadcrumbs');
    nav.innerHTML = '';
    crumbs.forEach((c, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'crumb-sep';
        sep.textContent = '/';
        nav.appendChild(sep);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      const isLast = idx === crumbs.length - 1;
      btn.className = `crumb-btn ${isLast ? 'current' : ''}`;
      btn.textContent = c.name;
      btn.addEventListener('click', () => {
        if (c.path === '__home__' || c.path === '') {
          navigateSection('home');
        } else if (c.path === '__skills__') {
          navigateSection('skills');
        } else {
          openDirectory(c.path);
        }
      });
      nav.appendChild(btn);
    });
  }

  // --- SORTING & FILTERING ---
  function sortAndFilterItems(rawItems) {
    let list = rawItems.slice();
    if (state.filterKind) {
      list = list.filter((item) => item.kind === state.filterKind);
    }

    list.sort((a, b) => {
      // Keep folders grouped at top when browsing directories
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      switch (state.sortBy) {
        case 'name-desc':
          return b.name.localeCompare(a.name, undefined, { numeric: true });
        case 'date-desc':
          return new Date(b.modifiedAt) - new Date(a.modifiedAt);
        case 'date-asc':
          return new Date(a.modifiedAt) - new Date(b.modifiedAt);
        case 'size-desc':
          return (b.size || 0) - (a.size || 0);
        case 'size-asc':
          return (a.size || 0) - (b.size || 0);
        case 'type-asc':
          return (a.kind || '').localeCompare(b.kind || '') || a.name.localeCompare(b.name);
        case 'name-asc':
        default:
          return a.name.localeCompare(b.name, undefined, { numeric: true });
      }
    });

    return list;
  }

  // --- RENDER HOME ---
  function renderHomeView() {
    if (!state.overview) return;

    const cardsContainer = document.getElementById('home-RootCards');
    const rootDefs = [
      { key: 'videos', label: 'Videos', icon: 'video', sub: 'Uploads & generated renders' },
      { key: 'audio', label: 'Audio', icon: 'audio', sub: 'Voice, stems & sound design' },
      { key: 'images', label: 'Images', icon: 'image', sub: 'Frames, stills & references' },
      { key: 'documents', label: 'Documents', icon: 'document', sub: 'Scripts, prompts & notes' },
      { key: 'assets', label: 'Assets', icon: 'asset', sub: 'Characters, rigs & templates' },
      { key: 'projects', label: 'Projects', icon: 'project', sub: 'Timelines & scene builds' },
      { key: 'skills', label: 'Skills Library', icon: 'skills', sub: `${state.overview.skillsCount || 0} registered skills` },
      { key: 'downloads', label: 'Downloads', icon: 'download', sub: 'Tools & external archives' }
    ];

    cardsContainer.innerHTML = rootDefs
      .map((r) => {
        const catStats = state.overview.categories && state.overview.categories[r.key];
        const metaLine =
          r.key === 'skills'
            ? r.sub
            : catStats
            ? `${catStats.count} file${catStats.count === 1 ? '' : 's'} · ${formatBytes(catStats.bytes)}`
            : r.sub;
        return `
          <button class="category-card" type="button" data-goto="${r.key}">
            <div class="category-card-icon">${ICONS[r.icon] || ICONS.folder}</div>
            <div>
              <div class="category-card-title">${escapeHtml(r.label)}</div>
              <div class="category-card-meta">${escapeHtml(metaLine)}</div>
            </div>
          </button>
        `;
      })
      .join('');

    cardsContainer.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => navigateSection(btn.dataset.goto));
    });

    // Populate side-by-side Edited Reel Variations player when rendered reels exist
    const reelsSec = document.getElementById('reels-showcase-section');
    const reelsGrid = document.getElementById('reels-showcase-grid');
    const reelRecent = (state.overview.recentFiles || []).filter(
      (f) => f.path && f.path.startsWith('videos/generated/reels-rank-industries/') && f.kind === 'video'
    );
    if (reelsSec && reelsGrid) {
      if (reelRecent.length > 0) {
        reelsSec.classList.remove('hidden');
        const ordered = [...reelRecent].sort((a, b) => a.name.localeCompare(b.name));
        reelsGrid.innerHTML = ordered
          .map((r, idx) => {
            const label =
              idx === 0
                ? 'Variation 1 — Dynamic Hook & Kinetic Cut'
                : `Variation ${idx + 1} — Clean Brand Showcase & Story Flow`;
            const streamUrl = `/api/files/content?path=${encodeURIComponent(r.path)}&mode=inline`;
            const dlUrl = `/api/files/content?path=${encodeURIComponent(r.path)}&mode=download`;
            return `
              <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:10px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                  <div style="font-weight:600;color:var(--text-primary);font-size:13.5px">${escapeHtml(label)}</div>
                  <span class="muted-meta">${formatBytes(r.size)}</span>
                </div>
                <video controls playsinline preload="metadata" style="width:100%;max-height:520px;background:#09090c;border-radius:8px;aspect-ratio:9/16;object-fit:contain" src="${streamUrl}"></video>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="muted-meta" style="font-size:12px">/${escapeHtml(r.path)}</span>
                  <a class="btn btn-secondary btn-sm" href="${dlUrl}" style="text-decoration:none">Download MP4</a>
                </div>
              </div>
            `;
          })
          .join('');
      } else {
        reelsSec.classList.add('hidden');
      }
    }

    const recentFiltered = sortAndFilterItems(state.overview.recentFiles || []);
    document.getElementById('recent-files-count').textContent = `${recentFiltered.length} recent`;
    document.getElementById('current-count-label').textContent = `${state.overview.totalFiles} workspace files`;

    const recentContainer = document.getElementById('recent-files-container');
    renderItemCollection(recentContainer, recentFiltered, {
      emptyTitle: 'No media files yet',
      emptySub: 'Upload videos, audio, images, documents, or project files using the Upload button or drag-and-drop.'
    });
  }

  // --- RENDER EXPLORER ---
  function renderExplorerItems() {
    const strip = document.getElementById('explorer-drop-strip');
    const stripFolder = document.getElementById('strip-folder-name');

    if (state.searchQuery) {
      strip.classList.add('hidden');
    } else {
      strip.classList.remove('hidden');
      stripFolder.textContent = `/${state.currentPath || ''}`;
    }

    const items = sortAndFilterItems(state.items);
    document.getElementById('current-count-label').textContent = `${items.length} item${items.length === 1 ? '' : 's'}`;

    const container = document.getElementById('explorer-items-container');
    renderItemCollection(container, items, {
      emptyTitle: state.searchQuery ? 'No matching files or folders' : 'This folder is empty',
      emptySub: state.searchQuery
        ? 'Try a broader search term or reset the type filter.'
        : 'Drag and drop files here, click Upload, or create a New Folder.'
    });
  }

  function renderItemCollection(container, items, { emptyTitle, emptySub }) {
    if (!items || items.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-title">${escapeHtml(emptyTitle)}</div>
          <div>${escapeHtml(emptySub)}</div>
        </div>
      `;
      return;
    }

    if (state.viewMode === 'grid') {
      container.innerHTML = `<div class="items-grid">${items.map(renderGridCardHtml).join('')}</div>`;
    } else {
      container.innerHTML = `
        <div class="items-table-wrap">
          <table class="items-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Size</th>
                <th>Date Modified</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(renderTableRowHtml).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    bindCollectionEvents(container, items);
  }

  function renderGridCardHtml(item) {
    const isSelected = state.selectedItem && state.selectedItem.path === item.path;
    let thumbInner = '';
    if (item.isDirectory) {
      thumbInner = `<span class="folder-glyph">${ICONS.folder}</span>`;
    } else if (item.kind === 'image' && item.ext !== '.svg') {
      const src = `/api/files/content?path=${encodeURIComponent(item.path)}&mode=inline`;
      thumbInner = `<img src="${src}" alt="${escapeHtml(item.name)}" loading="lazy" />`;
    } else {
      thumbInner = `<span class="kind-glyph">${iconForKind(item.kind)}</span>`;
    }

    const extBadge = !item.isDirectory && item.ext ? `<span class="ext-tag">${escapeHtml(item.ext.slice(1))}</span>` : '';
    const metaLeft = item.isDirectory
      ? `${item.childCount ?? 0} item${item.childCount === 1 ? '' : 's'}`
      : formatBytes(item.size);

    return `
      <div class="file-card ${isSelected ? 'selected' : ''}" data-item-path="${escapeHtml(item.path)}" tabindex="0">
        <div class="file-card-thumb">
          ${thumbInner}
          ${extBadge}
        </div>
        <div class="file-card-info">
          <div class="file-card-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
          <div class="file-card-sub">
            <span>${escapeHtml(metaLeft)}</span>
            <span>${escapeHtml(item.kind)}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderTableRowHtml(item) {
    const isSelected = state.selectedItem && state.selectedItem.path === item.path;
    const sizeText = item.isDirectory ? `${item.childCount ?? 0} items` : formatBytes(item.size);
    const downloadBtn = !item.isDirectory
      ? `<button class="icon-btn-sm" data-row-action="download" data-path="${escapeHtml(item.path)}" title="Download">${ICONS.download}</button>`
      : '';
    const renameBtn = !item.protected
      ? `<button class="icon-btn-sm" data-row-action="rename" data-path="${escapeHtml(item.path)}" title="Rename">${ICONS.edit}</button>`
      : '';
    const deleteBtn = !item.protected
      ? `<button class="icon-btn-sm" data-row-action="delete" data-path="${escapeHtml(item.path)}" title="Delete">${ICONS.trash}</button>`
      : '';

    return `
      <tr class="${isSelected ? 'selected' : ''}" data-item-path="${escapeHtml(item.path)}">
        <td>
          <div class="table-name-cell" title="${escapeHtml(item.path)}">
            <span class="nav-icon">${iconForKind(item.kind)}</span>
            <span>${escapeHtml(item.name)}</span>
          </div>
        </td>
        <td>${escapeHtml(item.kind)}</td>
        <td>${escapeHtml(sizeText)}</td>
        <td>${escapeHtml(formatDate(item.modifiedAt))}</td>
        <td>
          <div class="row-actions">
            ${downloadBtn}
            ${renameBtn}
            ${deleteBtn}
          </div>
        </td>
      </tr>
    `;
  }

  function bindCollectionEvents(container, items) {
    const byPath = new Map(items.map((i) => [i.path, i]));

    container.querySelectorAll('[data-row-action]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = byPath.get(btn.dataset.path);
        if (!item) return;
        const action = btn.dataset.rowAction;
        if (action === 'download') triggerDownload(item.path);
        if (action === 'rename') promptRenameItem(item);
        if (action === 'delete') promptDeleteItem(item);
      });
    });

    container.querySelectorAll('[data-item-path]').forEach((row) => {
      const item = byPath.get(row.dataset.itemPath);
      if (!item) return;

      row.addEventListener('click', () => {
        selectItem(item);
      });

      row.addEventListener('dblclick', () => {
        if (item.isDirectory) {
          openDirectory(item.path);
        } else {
          selectItem(item);
        }
      });

      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          if (item.isDirectory) openDirectory(item.path);
          else selectItem(item);
        }
      });
    });
  }

  // --- INSPECTOR & FILE PREVIEW ---
  async function selectItem(item) {
    state.selectedItem = item;
    document.querySelectorAll('[data-item-path]').forEach((el) => {
      el.classList.toggle('selected', el.dataset.itemPath === item.path);
    });

    const pane = document.getElementById('inspector-pane');
    const badge = document.getElementById('inspector-kind-badge');
    const body = document.getElementById('inspector-body');

    pane.classList.remove('hidden');
    badge.textContent = item.kind.toUpperCase();

    const inlineUrl = `/api/files/content?path=${encodeURIComponent(item.path)}&mode=inline`;
    let previewHtml = '';

    if (item.isDirectory) {
      previewHtml = `<div class="preview-box"><span class="folder-glyph">${ICONS.folder}</span></div>`;
    } else if (item.kind === 'image') {
      previewHtml = `<div class="preview-box"><img src="${inlineUrl}" alt="${escapeHtml(item.name)}" /></div>`;
    } else if (item.kind === 'video' && item.previewable) {
      previewHtml = `<div class="preview-box"><video controls preload="metadata" src="${inlineUrl}"></video></div>`;
    } else if (item.kind === 'audio' && item.previewable) {
      previewHtml = `<div class="preview-box"><audio controls preload="metadata" src="${inlineUrl}"></audio></div>`;
    } else if (item.kind === 'pdf') {
      previewHtml = `<div class="preview-box"><iframe src="${inlineUrl}" title="${escapeHtml(item.name)}"></iframe></div>`;
    } else if (item.kind === 'text' || item.kind === 'code') {
      previewHtml = `<div class="preview-box" id="text-preview-slot"><pre class="code-preview">Loading preview...</pre></div>`;
    } else {
      previewHtml = `
        <div class="preview-box" style="flex-direction:column;gap:6px;padding:16px;text-align:center;color:var(--text-muted)">
          <div>${iconForKind(item.kind)}</div>
          <div style="font-size:12px">No inline preview for ${escapeHtml(item.ext || 'binary')} file</div>
        </div>
      `;
    }

    const openBtn = item.isDirectory
      ? `<button class="btn btn-primary btn-sm" id="insp-open-folder" type="button">Open Folder</button>`
      : `<a class="btn btn-primary btn-sm" href="/api/files/content?path=${encodeURIComponent(
          item.path
        )}&mode=download" style="text-decoration:none">Download</a>`;

    const renameBtn = !item.protected
      ? `<button class="btn btn-secondary btn-sm" id="insp-rename" type="button">Rename</button>`
      : '';
    const deleteBtn = !item.protected
      ? `<button class="btn btn-danger btn-sm" id="insp-delete" type="button">Delete</button>`
      : '';
    const mediaInfoBtn =
      !item.isDirectory && ['video', 'audio', 'image'].includes(item.kind)
        ? `<button class="btn btn-secondary btn-sm" id="insp-mediainfo" type="button">MediaInfo</button>`
        : '';
    const sceneDetectBtn =
      !item.isDirectory && item.kind === 'video'
        ? `<button class="btn btn-secondary btn-sm" id="insp-scenes" type="button">Detect Scenes + OTIO</button>`
        : '';

    body.innerHTML = `
      ${previewHtml}
      <h4 class="inspector-title">${escapeHtml(item.name)}</h4>
      <div class="inspector-actions">
        ${openBtn}
        ${mediaInfoBtn}
        ${sceneDetectBtn}
        ${renameBtn}
        ${deleteBtn}
      </div>
      <div id="inspector-tool-output" class="hidden"></div>
      <div class="meta-list">
        <div class="meta-key">Path</div>
        <div class="meta-val">/${escapeHtml(item.path)}</div>
        <div class="meta-key">Type</div>
        <div class="meta-val">${escapeHtml(item.mime || item.kind)}</div>
        <div class="meta-key">Size</div>
        <div class="meta-val">${item.isDirectory ? `${item.childCount ?? 0} items` : formatBytes(item.size)}</div>
        <div class="meta-key">Modified</div>
        <div class="meta-val">${escapeHtml(formatDate(item.modifiedAt))}</div>
        <div class="meta-key">Protection</div>
        <div class="meta-val">${item.protected ? 'System workspace folder' : 'Standard (Trash-protected)'}</div>
      </div>
    `;

    const openFolderEl = document.getElementById('insp-open-folder');
    if (openFolderEl) openFolderEl.addEventListener('click', () => openDirectory(item.path));

    const renEl = document.getElementById('insp-rename');
    if (renEl) renEl.addEventListener('click', () => promptRenameItem(item));

    const delEl = document.getElementById('insp-delete');
    if (delEl) delEl.addEventListener('click', () => promptDeleteItem(item));

    const miEl = document.getElementById('insp-mediainfo');
    if (miEl) {
      miEl.addEventListener('click', async () => {
        const out = document.getElementById('inspector-tool-output');
        out.classList.remove('hidden');
        out.innerHTML = `<div class="preview-box"><pre class="code-preview">Running MediaInfo analysis...</pre></div>`;
        try {
          const rep = await api('/api/tools/mediainfo', { method: 'POST', body: { path: item.path } });
          out.innerHTML = `<div class="preview-box"><pre class="code-preview">${escapeHtml(
            JSON.stringify(rep.tracks, null, 2)
          )}</pre></div>`;
        } catch (err) {
          out.innerHTML = `<div class="preview-box"><pre class="code-preview">MediaInfo error: ${escapeHtml(
            err.message
          )}</pre></div>`;
        }
      });
    }

    const scEl = document.getElementById('insp-scenes');
    if (scEl) {
      scEl.addEventListener('click', async () => {
        const out = document.getElementById('inspector-tool-output');
        out.classList.remove('hidden');
        out.innerHTML = `<div class="preview-box"><pre class="code-preview">Detecting scene cuts (PySceneDetect + OpenCV) &amp; exporting OpenTimelineIO (.otio)...</pre></div>`;
        try {
          const res = await api('/api/tools/scenes', {
            method: 'POST',
            body: { path: item.path, exportOtio: true }
          });
          const lines = [
            `Detected ${res.scene_count} scene(s) @ ${res.fps} fps`,
            res.otioRelPath ? `Exported OTIO timeline: /${res.otioRelPath}` : '',
            '',
            ...res.scenes.map(
              (s) =>
                `#${String(s.index).padStart(2, '0')}: ${s.start_timecode} -> ${s.end_timecode} (${s.duration_seconds}s, frames ${s.start_frame}-${s.end_frame})`
            )
          ].filter((x) => x !== null);
          out.innerHTML = `<div class="preview-box"><pre class="code-preview">${escapeHtml(lines.join('\n'))}</pre></div>`;
          showToast(`Detected ${res.scene_count} scenes & saved .otio timeline in Projects!`, 'success');
          await refreshOverview();
        } catch (err) {
          out.innerHTML = `<div class="preview-box"><pre class="code-preview">Scene detection error: ${escapeHtml(
            err.message
          )}</pre></div>`;
        }
      });
    }

    if (!item.isDirectory && (item.kind === 'text' || item.kind === 'code')) {
      try {
        const res = await api(`/api/files/content?path=${encodeURIComponent(item.path)}&mode=text`);
        const slot = document.getElementById('text-preview-slot');
        if (slot && state.selectedItem && state.selectedItem.path === item.path) {
          const suffix = res.truncated ? '\n\n... [Preview truncated at 256 KB]' : '';
          slot.innerHTML = `<pre class="code-preview">${escapeHtml(res.text + suffix)}</pre>`;
        }
      } catch (err) {
        const slot = document.getElementById('text-preview-slot');
        if (slot) slot.innerHTML = `<pre class="code-preview">Preview unavailable: ${escapeHtml(err.message)}</pre>`;
      }
    }
  }

  function closeInspector() {
    state.selectedItem = null;
    document.getElementById('inspector-pane').classList.add('hidden');
    document.querySelectorAll('[data-item-path].selected').forEach((el) => el.classList.remove('selected'));
  }

  function triggerDownload(relPath) {
    const a = document.createElement('a');
    a.href = `/api/files/content?path=${encodeURIComponent(relPath)}&mode=download`;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // --- CREATE FOLDER / RENAME / DELETE WITH CONFIRMATION ---
  function promptCreateFolder() {
    const targetPath = state.currentPath;
    openModal(
      'Create New Folder',
      `
        <form id="create-folder-form">
          <div class="form-group">
            <label for="folder-name-input">Folder name</label>
            <input id="folder-name-input" class="form-control" type="text" placeholder="e.g. Scene-01-Renders" required />
            <div class="form-hint">Location: /${escapeHtml(targetPath)}</div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Create Folder</button>
          </div>
        </form>
      `,
      {
        onMount(root, close) {
          const input = root.querySelector('#folder-name-input');
          input.focus();
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#create-folder-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await api('/api/folders', {
                method: 'POST',
                body: { parentPath: targetPath, name: input.value.trim() }
              });
              close();
              showToast('Folder created.', 'success');
              await openDirectory(targetPath);
              await refreshOverview();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  function promptRenameItem(item) {
    openModal(
      `Rename ${item.isDirectory ? 'Folder' : 'File'}`,
      `
        <form id="rename-form">
          <div class="form-group">
            <label for="rename-input">New name</label>
            <input id="rename-input" class="form-control" type="text" value="${escapeHtml(item.name)}" required />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Rename</button>
          </div>
        </form>
      `,
      {
        onMount(root, close) {
          const input = root.querySelector('#rename-input');
          input.focus();
          const dotIdx = item.name.lastIndexOf('.');
          if (!item.isDirectory && dotIdx > 0) {
            input.setSelectionRange(0, dotIdx);
          } else {
            input.select();
          }
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#rename-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api('/api/files/rename', {
                method: 'POST',
                body: { path: item.path, newName: input.value.trim() }
              });
              close();
              showToast(`Renamed to "${res.item.name}".`, 'success');
              await reloadCurrentView();
              selectItem(res.item);
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  function promptDeleteItem(item) {
    openModal(
      `Confirm Delete`,
      `
        <div>
          <p style="margin-top:0">
            Move <strong>${escapeHtml(item.name)}</strong> ${
        item.isDirectory ? '(and its contents)' : ''
      } to the MotionFoundry Trash?
          </p>
          <p class="form-hint">
            You can restore deleted items anytime from the Trash button in the bottom-left sidebar.
          </p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-delete-btn">Move to Trash</button>
          </div>
        </div>
      `,
      {
        onMount(root, close) {
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#confirm-delete-btn').addEventListener('click', async () => {
            try {
              await api('/api/files/delete', {
                method: 'POST',
                body: { path: item.path }
              });
              close();
              if (state.selectedItem && state.selectedItem.path === item.path) {
                closeInspector();
              }
              showToast(`Moved "${item.name}" to Trash.`, 'success');
              await reloadCurrentView();
              await refreshOverview();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  async function reloadCurrentView() {
    if (state.searchQuery) {
      await runSearch(state.searchQuery);
    } else if (state.activeSection === 'home') {
      await refreshOverview();
    } else if (state.activeSection === 'skills') {
      await loadSkills();
    } else {
      await openDirectory(state.currentPath);
    }
  }

  // --- UPLOADS WITH REAL PROGRESS & ERROR DISPLAY ---
  function uploadFilesList(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const tray = document.getElementById('upload-tray');
    const listEl = document.getElementById('upload-tray-list');
    const titleEl = document.getElementById('upload-tray-title');
    tray.classList.remove('hidden');

    const destPath =
      state.activeSection === 'home' || state.activeSection === 'skills' || state.searchQuery
        ? ''
        : state.currentPath;

    titleEl.textContent = `Uploading ${files.length} file${files.length === 1 ? '' : 's'}...`;

    let completedCount = 0;

    files.forEach((file) => {
      const row = document.createElement('div');
      row.className = 'upload-row';
      row.innerHTML = `
        <div class="upload-row-top">
          <span>${escapeHtml(file.name)} (${formatBytes(file.size)})</span>
          <span class="upload-pct">0%</span>
        </div>
        <div class="upload-bar"><div class="upload-bar-fill" style="width:0%"></div></div>
        <div class="upload-error-msg hidden"></div>
      `;
      listEl.prepend(row);

      const pctEl = row.querySelector('.upload-pct');
      const fillEl = row.querySelector('.upload-bar-fill');
      const errEl = row.querySelector('.upload-error-msg');

      // Client-side pre-check against configured upload limit
      if (file.size > state.config.maxUploadBytes) {
        pctEl.textContent = 'Failed';
        fillEl.style.width = '100%';
        fillEl.classList.add('error');
        errEl.textContent = `File exceeds max upload limit (${formatBytes(state.config.maxUploadBytes)}).`;
        errEl.classList.remove('hidden');
        completedCount += 1;
        if (completedCount === files.length) titleEl.textContent = 'Upload finished';
        return;
      }

      const xhr = new XMLHttpRequest();
      const url = `/api/upload?path=${encodeURIComponent(destPath)}`;
      xhr.open('POST', url, true);

      xhr.upload.addEventListener('progress', (evt) => {
        if (evt.lengthComputable) {
          const pct = Math.round((evt.loaded / evt.total) * 100);
          pctEl.textContent = `${pct}%`;
          fillEl.style.width = `${pct}%`;
        }
      });

      xhr.addEventListener('load', async () => {
        completedCount += 1;
        if (xhr.status >= 200 && xhr.status < 300) {
          pctEl.textContent = 'Done';
          fillEl.style.width = '100%';
          fillEl.classList.add('done');
        } else {
          let errMsg = `Upload failed (HTTP ${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed.error) errMsg = parsed.error;
          } catch {}
          pctEl.textContent = 'Error';
          fillEl.style.width = '100%';
          fillEl.classList.add('error');
          errEl.textContent = errMsg;
          errEl.classList.remove('hidden');
        }

        if (completedCount === files.length) {
          titleEl.textContent = 'Upload complete';
          await reloadCurrentView();
          await refreshOverview();
        }
      });

      xhr.addEventListener('error', () => {
        completedCount += 1;
        pctEl.textContent = 'Error';
        fillEl.style.width = '100%';
        fillEl.classList.add('error');
        errEl.textContent = 'Network error while uploading file.';
        errEl.classList.remove('hidden');
      });

      const form = new FormData();
      form.append('path', destPath);
      form.append('file', file, file.name);
      xhr.send(form);
    });
  }

  // --- SEARCH ---
  async function runSearch(query) {
    const q = query.trim();
    state.searchQuery = q;
    document.getElementById('clear-search-btn').classList.toggle('hidden', !q);

    if (!q) {
      await navigateSection(state.activeSection === 'explorer' ? 'home' : state.activeSection);
      return;
    }

    try {
      const res = await api(`/api/overview?q=${encodeURIComponent(q)}&kind=${encodeURIComponent(state.filterKind)}`);
      state.items = res.searchResults || [];
      renderStageVisibility();
      renderBreadcrumbs([
        { name: 'Home', path: '__home__' },
        { name: `Search: "${q}"`, path: '' }
      ]);
      renderExplorerItems();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- SKILLS LIBRARY ---
  async function loadSkills() {
    try {
      const [localRes, libRes] = await Promise.all([api('/api/skills'), api('/api/skills/library?limit=1000')]);
      const localSkills = localRes.skills || [];
      const localByFolder = new Set(localSkills.map((s) => s.folderName));
      const migratedExtra = (libRes.entries || [])
        .filter((e) => !localByFolder.has(e.folderName))
        .map((e) => ({
          id: e.stableId,
          stableId: e.stableId,
          isMigratedCatalogEntry: true,
          name: e.name,
          folderName: e.folderName,
          folderPath: e.libraryRelPath,
          category: e.category,
          description: e.description,
          githubRepo: e.githubRepo || e.upstreamOriginRepo || 'Migrated Library',
          sourceUrl: e.sourceUrl,
          installedAt: e.installedAt || '2026-11-29T00:00:00Z',
          license: e.verifiedLicense,
          dependencies: e.dependencies || [],
          installationStatus: e.migrationDisposition === 'included_in_github' ? 'ready' : 'inspected'
        }));
      state.skills = [...localSkills, ...migratedExtra];
      document.getElementById('skills-count-badge').textContent = String(state.skills.length);
      populateSkillsRepoFilter();
      renderSkillsGrid();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function populateSkillsRepoFilter() {
    const sel = document.getElementById('skills-repo-filter');
    if (!sel) return;
    const repos = Array.from(new Set(state.skills.map((s) => s.githubRepo || 'Local / Custom'))).sort();
    const prev = state.skillRepoFilter;
    sel.innerHTML =
      `<option value="">All Sources (${state.skills.length})</option>` +
      repos
        .map((r) => {
          const count = state.skills.filter((s) => (s.githubRepo || 'Local / Custom') === r).length;
          return `<option value="${escapeHtml(r)}" ${prev === r ? 'selected' : ''}>${escapeHtml(r)} (${count})</option>`;
        })
        .join('');
  }

  function renderSkillsGrid() {
    const grid = document.getElementById('skills-grid');
    let list = state.skills.slice();
    if (state.skillCategoryFilter) {
      list = list.filter((s) => s.category === state.skillCategoryFilter);
    }
    if (state.skillRepoFilter) {
      list = list.filter((s) => (s.githubRepo || 'Local / Custom') === state.skillRepoFilter);
    }
    if (state.skillSearchQuery) {
      const q = state.skillSearchQuery.toLowerCase();
      list = list.filter(
        (s) =>
          (s.name || '').toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q) ||
          (s.folderName || '').toLowerCase().includes(q) ||
          (s.githubRepo || '').toLowerCase().includes(q)
      );
    }

    const countLabel = document.getElementById('skills-filtered-count');
    if (countLabel) {
      countLabel.textContent = `${list.length} of ${state.skills.length}`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <div class="empty-state-title">No skills in this category</div>
          <div>Import a GitHub repository, upload a skill archive (.zip / .tar.gz), or create a custom production skill.</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map((s) => {
        const depsSummary =
          s.dependencies && s.dependencies.length > 0
            ? `${s.dependencies.length} package${s.dependencies.length === 1 ? '' : 's'}`
            : 'None';
        const repoDisplay = s.githubRepo
          ? `<a href="${escapeHtml(s.sourceUrl || '#')}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">${escapeHtml(
              s.githubRepo
            )}</a>`
          : '<span class="muted-meta">Local / Custom</span>';

        return `
          <article class="skill-card">
            <div class="skill-card-top">
              <div>
                <div class="skill-card-name">${escapeHtml(s.name)}</div>
                <div class="muted-meta">${escapeHtml(s.category)}</div>
              </div>
              <span class="status-pill status-${escapeHtml(s.installationStatus)}">${escapeHtml(
          s.installationStatus
        )}</span>
            </div>

            <div class="skill-card-desc">${escapeHtml(s.description || 'No description provided.')}</div>

            <div class="skill-meta-grid">
              <span class="meta-key">Folder</span>
              <span class="meta-val">/${escapeHtml(s.folderPath)}</span>
              <span class="meta-key">Repository</span>
              <span class="meta-val">${repoDisplay}</span>
              <span class="meta-key">Installed</span>
              <span class="meta-val">${escapeHtml(formatDate(s.installedAt))}</span>
              <span class="meta-key">Licence</span>
              <span class="meta-val">${escapeHtml(s.license || 'Not specified')}</span>
              <span class="meta-key">Dependencies</span>
              <span class="meta-val">${escapeHtml(depsSummary)}</span>
            </div>

            <div class="skill-card-footer">
              <button class="btn btn-secondary btn-sm" data-skill-inspect="${escapeHtml(s.id)}" type="button">Inspect &amp; Details</button>
              ${
                s.isMigratedCatalogEntry
                  ? ''
                  : `<button class="btn btn-secondary btn-sm" data-skill-folder="${escapeHtml(s.folderPath)}" type="button">Open Folder</button>
                     <button class="btn btn-secondary btn-sm" data-skill-delete="${escapeHtml(s.id)}" type="button">Remove</button>`
              }
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-skill-folder]').forEach((btn) => {
      btn.addEventListener('click', () => openDirectory(btn.dataset.skillFolder));
    });

    grid.querySelectorAll('[data-skill-inspect]').forEach((btn) => {
      btn.addEventListener('click', () => openSkillDetailsModal(btn.dataset.skillInspect));
    });

    grid.querySelectorAll('[data-skill-delete]').forEach((btn) => {
      btn.addEventListener('click', () => promptDeleteSkill(btn.dataset.skillDelete));
    });
  }

  function promptImportGitHubSkill() {
    openModal(
      'Import GitHub Repository into Skills Library',
      `
        <form id="gh-import-form">
          <div class="form-group">
            <label for="gh-url">GitHub Repository URL or owner/repo</label>
            <input id="gh-url" class="form-control" type="text" placeholder="https://github.com/owner/repository" required />
            <div class="form-hint">Downloads the repository archive into its own isolated folder and passively inspects dependencies and licence without executing any scripts.</div>
          </div>
          <div class="form-group">
            <label for="gh-cat">Category</label>
            <select id="gh-cat" class="form-control">
              <option value="github-repo">Downloaded GitHub Repository</option>
              <option value="agent-skill">AI Agent Skill</option>
              <option value="video-workflow">Video Editing Workflow</option>
              <option value="motion-template">Motion Graphics Template</option>
              <option value="animation-tool">Animation Tool</option>
              <option value="documentation">Documentation</option>
              <option value="production-instructions">Custom Production Instructions</option>
            </select>
          </div>
          <div class="form-group">
            <label for="gh-name">Custom Display Name (optional)</label>
            <input id="gh-name" class="form-control" type="text" placeholder="Defaults to repository name" />
          </div>
          <div class="form-group" style="display:flex;align-items:center;gap:8px">
            <input id="gh-extract-nested" type="checkbox" checked />
            <label for="gh-extract-nested" style="margin:0">Automatically unpack nested SKILL.md packages into individual skill folders</label>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary" id="gh-submit-btn">Download &amp; Inspect</button>
          </div>
        </form>
      `,
      {
        onMount(root, close) {
          root.querySelector('#gh-url').focus();
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#gh-import-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = root.querySelector('#gh-submit-btn');
            btn.disabled = true;
            btn.textContent = 'Importing & Inspecting...';
            try {
              const res = await api('/api/skills/github', {
                method: 'POST',
                body: {
                  repoUrl: root.querySelector('#gh-url').value.trim(),
                  category: root.querySelector('#gh-cat').value,
                  name: root.querySelector('#gh-name').value.trim(),
                  extractNestedSkills: root.querySelector('#gh-extract-nested').checked
                }
              });
              close();
              const extra = res.skill.extractedCount ? ` (+${res.skill.extractedCount} nested skills unpacked)` : '';
              showToast(`Imported "${res.skill.name}"${extra}.`, 'success');
              await loadSkills();
              await refreshOverview();
            } catch (err) {
              btn.disabled = false;
              btn.textContent = 'Download & Inspect';
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  function promptUploadSkillArchive() {
    openModal(
      'Import Skill Archive (.zip / .tar.gz)',
      `
        <form id="archive-skill-form">
          <div class="form-group">
            <label for="skill-archive-file">Archive File</label>
            <input id="skill-archive-file" class="form-control" type="file" accept=".zip,.tar.gz,.tgz" required />
            <div class="form-hint">Archive entries are validated against path traversal, symlinks are stripped, and scripts are never executed automatically.</div>
          </div>
          <div class="form-group">
            <label for="arch-name">Skill Name (optional)</label>
            <input id="arch-name" class="form-control" type="text" placeholder="Defaults to archive filename" />
          </div>
          <div class="form-group">
            <label for="arch-cat">Category</label>
            <select id="arch-cat" class="form-control">
              <option value="agent-skill">AI Agent Skill</option>
              <option value="github-repo">Downloaded GitHub Repository</option>
              <option value="video-workflow">Video Editing Workflow</option>
              <option value="motion-template">Motion Graphics Template</option>
              <option value="animation-tool">Animation Tool</option>
              <option value="documentation">Documentation</option>
              <option value="production-instructions">Custom Production Instructions</option>
            </select>
          </div>
          <div class="form-group">
            <label for="arch-repo">Original GitHub Repo (optional)</label>
            <input id="arch-repo" class="form-control" type="text" placeholder="owner/repo" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary" id="arch-submit">Extract &amp; Register</button>
          </div>
        </form>
      `,
      {
        onMount(root, close) {
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#archive-skill-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fileInput = root.querySelector('#skill-archive-file');
            if (!fileInput.files.length) return;
            const btn = root.querySelector('#arch-submit');
            btn.disabled = true;
            btn.textContent = 'Extracting...';

            const fd = new FormData();
            fd.append('name', root.querySelector('#arch-name').value.trim());
            fd.append('category', root.querySelector('#arch-cat').value);
            fd.append('githubRepo', root.querySelector('#arch-repo').value.trim());
            fd.append('file', fileInput.files[0]);

            try {
              const res = await api('/api/skills/upload', { method: 'POST', body: fd });
              close();
              showToast(`Imported "${res.skill.name}" into Skills Library.`, 'success');
              await loadSkills();
              await refreshOverview();
            } catch (err) {
              btn.disabled = false;
              btn.textContent = 'Extract & Register';
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  function promptCreateManualSkill() {
    openModal(
      'Create Skill / Workflow Entry',
      `
        <form id="manual-skill-form">
          <div class="form-group">
            <label for="ms-name">Skill Name</label>
            <input id="ms-name" class="form-control" type="text" placeholder="e.g. Character Consistency Workflow" required />
          </div>
          <div class="form-group">
            <label for="ms-cat">Category</label>
            <select id="ms-cat" class="form-control">
              <option value="agent-skill">AI Agent Skill</option>
              <option value="video-workflow">Video Editing Workflow</option>
              <option value="motion-template">Motion Graphics Template</option>
              <option value="animation-tool">Animation Tool</option>
              <option value="documentation">Documentation</option>
              <option value="production-instructions">Custom Production Instructions</option>
              <option value="github-repo">Downloaded GitHub Repository</option>
            </select>
          </div>
          <div class="form-group">
            <label for="ms-desc">Short Description</label>
            <input id="ms-desc" class="form-control" type="text" placeholder="Purpose and output of this skill..." />
          </div>
          <div class="form-group">
            <label for="ms-deps">Dependencies (comma-separated, optional)</label>
            <input id="ms-deps" class="form-control" type="text" placeholder="e.g. ffmpeg, python>=3.11, remotion" />
          </div>
          <div class="form-group">
            <label for="ms-lic">Licence</label>
            <input id="ms-lic" class="form-control" type="text" value="MIT" />
          </div>
          <div class="form-group">
            <label for="ms-instructions">Instructions / Markdown (saved to SKILL.md)</label>
            <textarea id="ms-instructions" class="form-control" placeholder="Step-by-step instructions, prompt structure, or render parameters..."></textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="submit" class="btn btn-primary">Create Skill Folder</button>
          </div>
        </form>
      `,
      {
        wide: true,
        onMount(root, close) {
          root.querySelector('#ms-name').focus();
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#manual-skill-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              const res = await api('/api/skills/manual', {
                method: 'POST',
                body: {
                  name: root.querySelector('#ms-name').value.trim(),
                  category: root.querySelector('#ms-cat').value,
                  description: root.querySelector('#ms-desc').value.trim(),
                  dependencies: root.querySelector('#ms-deps').value,
                  license: root.querySelector('#ms-lic').value.trim(),
                  instructions: root.querySelector('#ms-instructions').value
                }
              });
              close();
              showToast(`Created skill "${res.skill.name}".`, 'success');
              await loadSkills();
              await refreshOverview();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  async function openSkillDetailsModal(skillId) {
    try {
      if (String(skillId).startsWith('mf-ref-')) {
        const { entry, analysis, markdownContent, files } = await api(`/api/skills/library/${encodeURIComponent(skillId)}`);
        openModal(
          `Migrated Library Skill: ${entry.name} (${entry.stableId})`,
          `
            <div style="display:flex;flex-direction:column;gap:14px">
              <div class="meta-list" style="border-top:none;padding-top:0">
                <div class="meta-key">Stable ID</div>
                <div class="meta-val"><code>${escapeHtml(entry.stableId)}</code></div>
                <div class="meta-key">Repository Path</div>
                <div class="meta-val"><code>${escapeHtml(entry.libraryRelPath)}</code></div>
                <div class="meta-key">Upstream Origin</div>
                <div class="meta-val">${escapeHtml(entry.upstreamOriginRepo || entry.githubRepo || 'Local')}</div>
                <div class="meta-key">Verified Licence</div>
                <div class="meta-val"><strong>${escapeHtml(entry.verifiedLicense)}</strong> (${escapeHtml(entry.migrationDisposition)})</div>
                <div class="meta-key">Native Mapping</div>
                <div class="meta-val">${escapeHtml(entry.mappedNativeSkillId || entry.nativeCandidacy || 'None')}</div>
                <div class="meta-key">Tracked Files</div>
                <div class="meta-val">${escapeHtml((files || []).join(', '))}</div>
              </div>
              <div>
                <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">
                  Reverse-Engineering Analysis (MIGRATION_ANALYSIS.json)
                </div>
                <div class="preview-box"><pre class="code-preview">${escapeHtml(JSON.stringify(analysis, null, 2))}</pre></div>
              </div>
              <div>
                <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">
                  Skill Content / Reference Stub
                </div>
                <div class="preview-box"><pre class="code-preview">${escapeHtml((markdownContent || '').slice(0, 6000))}</pre></div>
              </div>
              <div class="modal-actions">
                <button type="button" class="btn btn-primary" data-close-modal>Done</button>
              </div>
            </div>
          `,
          {
            wide: true,
            onMount(root, close) {
              root.querySelector('[data-close-modal]').addEventListener('click', close);
            }
          }
        );
        return;
      }
      const { skill } = await api(`/api/skills/${encodeURIComponent(skillId)}`);
      openModal(
        `Skill Registry: ${skill.name}`,
        `
          <div style="display:flex;flex-direction:column;gap:14px">
            <div class="meta-list" style="border-top:none;padding-top:0">
              <div class="meta-key">Skill Name</div>
              <div class="meta-val"><strong>${escapeHtml(skill.name)}</strong></div>
              <div class="meta-key">Folder</div>
              <div class="meta-val">/${escapeHtml(skill.folderPath)}</div>
              <div class="meta-key">GitHub Repo</div>
              <div class="meta-val">${escapeHtml(skill.githubRepo || 'N/A')}</div>
              <div class="meta-key">Source URL</div>
              <div class="meta-val">${escapeHtml(skill.sourceUrl || 'Local Workspace')}</div>
              <div class="meta-key">Installed</div>
              <div class="meta-val">${escapeHtml(formatDate(skill.installedAt))}</div>
              <div class="meta-key">Licence</div>
              <div class="meta-val">${escapeHtml(skill.license)}</div>
              <div class="meta-key">Status</div>
              <div class="meta-val">
                <select id="skill-status-select" class="select-compact">
                  ${['inspected', 'ready', 'manual-setup-required', 'archived']
                    .map(
                      (st) =>
                        `<option value="${st}" ${skill.installationStatus === st ? 'selected' : ''}>${st}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="meta-key">Dependencies</div>
              <div class="meta-val">${
                skill.dependencies && skill.dependencies.length
                  ? skill.dependencies.map((d) => `<code>${escapeHtml(d)}</code>`).join(', ')
                  : 'None detected'
              }</div>
            </div>

            <div>
              <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">
                Passive Requirements Inspection (REQUIREMENTS_INSPECTION.md)
              </div>
              <div class="preview-box">
                <pre class="code-preview">${escapeHtml(
                  skill.requirementsDoc || 'No inspection markdown available.'
                )}</pre>
              </div>
            </div>

            <div class="modal-actions">
              ${
                skill.category === 'github-repo'
                  ? `<button type="button" class="btn btn-secondary" id="extract-nested-skills-btn">Unpack Nested Skills</button>`
                  : ''
              }
              <button type="button" class="btn btn-secondary" id="reinspect-skill-btn">Re-scan Folder</button>
              <button type="button" class="btn btn-secondary" id="open-skill-files-btn">Browse Skill Files</button>
              <button type="button" class="btn btn-primary" data-close-modal>Done</button>
            </div>
          </div>
        `,
        {
          wide: true,
          onMount(root, close) {
            root.querySelector('[data-close-modal]').addEventListener('click', close);
            root.querySelector('#open-skill-files-btn').addEventListener('click', () => {
              close();
              openDirectory(skill.folderPath);
            });
            const extractBtn = root.querySelector('#extract-nested-skills-btn');
            if (extractBtn) {
              extractBtn.addEventListener('click', async () => {
                extractBtn.disabled = true;
                extractBtn.textContent = 'Unpacking...';
                try {
                  const r = await api(`/api/skills/${encodeURIComponent(skill.id)}/extract-nested`, {
                    method: 'POST',
                    body: {}
                  });
                  showToast(`Unpacked ${r.count} nested skill(s) into individual folders.`, 'success');
                  await loadSkills();
                  await refreshOverview();
                  extractBtn.disabled = false;
                  extractBtn.textContent = 'Unpack Nested Skills';
                } catch (err) {
                  extractBtn.disabled = false;
                  extractBtn.textContent = 'Unpack Nested Skills';
                  showToast(err.message, 'error');
                }
              });
            }
            root.querySelector('#reinspect-skill-btn').addEventListener('click', async () => {
              try {
                await api(`/api/skills/${encodeURIComponent(skill.id)}/inspect`, { method: 'POST' });
                showToast('Re-inspected skill folder.', 'success');
                await loadSkills();
                openSkillDetailsModal(skill.id);
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
            root.querySelector('#skill-status-select').addEventListener('change', async (e) => {
              try {
                await api(`/api/skills/${encodeURIComponent(skill.id)}`, {
                  method: 'PATCH',
                  body: { installationStatus: e.target.value }
                });
                showToast('Updated installation status.', 'success');
                await loadSkills();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          }
        }
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function promptDeleteSkill(skillId) {
    const skill = state.skills.find((s) => s.id === skillId);
    if (!skill) return;
    openModal(
      'Remove Skill from Library',
      `
        <div>
          <p style="margin-top:0">
            Remove <strong>${escapeHtml(skill.name)}</strong> from the Skills Registry and move its folder (<code>/${escapeHtml(
        skill.folderPath
      )}</code>) to Trash?
          </p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-skill-del">Remove Skill</button>
          </div>
        </div>
      `,
      {
        onMount(root, close) {
          root.querySelector('[data-close-modal]').addEventListener('click', close);
          root.querySelector('#confirm-skill-del').addEventListener('click', async () => {
            try {
              await api(`/api/skills/${encodeURIComponent(skillId)}`, { method: 'DELETE' });
              close();
              showToast(`Removed "${skill.name}" (folder moved to Trash).`, 'success');
              await loadSkills();
              await refreshOverview();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
        }
      }
    );
  }

  // --- TRASH MODAL (ACCIDENTAL DELETION RECOVERY) ---
  async function openTrashModal() {
    try {
      const { items } = await api('/api/trash');
      const rows =
        items.length === 0
          ? `<div class="empty-state"><div class="empty-state-title">Trash is empty</div><div>Deleted files and folders appear here so you can recover accidental deletions.</div></div>`
          : `
            <div class="items-table-wrap">
              <table class="items-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Original Path</th>
                    <th>Deleted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${items
                    .map(
                      (t) => `
                    <tr>
                      <td style="color:var(--text-primary)">${escapeHtml(t.name)}</td>
                      <td>/${escapeHtml(t.originalPath)}</td>
                      <td>${escapeHtml(formatDate(t.deletedAt))}</td>
                      <td>
                        <div class="row-actions">
                          <button class="btn btn-secondary btn-sm" data-restore-id="${escapeHtml(t.id)}" type="button">Restore</button>
                          <button class="btn btn-danger btn-sm" data-purge-id="${escapeHtml(t.id)}" type="button">Delete Forever</button>
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `;

      openModal('Workspace Trash & Recovery', rows, {
        wide: true,
        onMount(root) {
          root.querySelectorAll('[data-restore-id]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              try {
                const res = await api('/api/trash/restore', {
                  method: 'POST',
                  body: { id: btn.dataset.restoreId }
                });
                showToast(`Restored "${res.item.name}".`, 'success');
                await reloadCurrentView();
                await refreshOverview();
                openTrashModal();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          });

          root.querySelectorAll('[data-purge-id]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              if (!window.confirm('Permanently delete this item from disk? This cannot be undone.')) return;
              try {
                await api('/api/trash/purge', {
                  method: 'POST',
                  body: { id: btn.dataset.purgeId }
                });
                showToast('Permanently deleted item.', 'success');
                await refreshOverview();
                openTrashModal();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          });
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- BACKUPS & SETTINGS MODAL ---
  async function openBackupsModal() {
    try {
      const [{ backups }, cfg] = await Promise.all([api('/api/backups'), api('/api/config')]);
      const currentLimitMb = Math.round(cfg.maxUploadBytes / (1024 * 1024));

      const backupsListHtml =
        backups.length === 0
          ? `<div class="form-hint" style="padding:10px 0">No backup snapshots created yet.</div>`
          : `
            <div class="items-table-wrap" style="margin-top:8px">
              <table class="items-table">
                <thead>
                  <tr>
                    <th>Snapshot Archive</th>
                    <th>Size</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${backups
                    .map(
                      (b) => `
                    <tr>
                      <td style="color:var(--text-primary)">${escapeHtml(b.name)}</td>
                      <td>${formatBytes(b.size)}</td>
                      <td>${escapeHtml(formatDate(b.createdAt))}</td>
                      <td>
                        <div class="row-actions">
                          <a class="btn btn-secondary btn-sm" href="/api/backups/download?name=${encodeURIComponent(
                            b.name
                          )}" style="text-decoration:none">Download</a>
                          <button class="btn btn-secondary btn-sm" data-restore-backup="${escapeHtml(
                            b.name
                          )}" type="button">Restore</button>
                          <button class="btn btn-danger btn-sm" data-del-backup="${escapeHtml(
                            b.name
                          )}" type="button">&times;</button>
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `;

      openModal(
        'Storage Snapshots, Recovery & Upload Limit',
        `
          <div style="display:flex;flex-direction:column;gap:18px">
            <div>
              <div style="font-weight:600;margin-bottom:4px">Workspace Storage Root</div>
              <code style="font-size:12px;color:var(--text-secondary)">${escapeHtml(cfg.storageRoot)}</code>
            </div>

            <form id="limit-config-form" style="border-top:1px solid var(--border-subtle);padding-top:14px">
              <div class="form-group" style="margin-bottom:8px">
                <label for="max-upload-mb">Configurable Max Upload Size (MB)</label>
                <div style="display:flex;gap:8px">
                  <input id="max-upload-mb" class="form-control" type="number" min="1" max="20480" value="${currentLimitMb}" style="max-width:160px" />
                  <button class="btn btn-secondary" type="submit">Update Limit</button>
                </div>
              </div>
            </form>

            <div style="border-top:1px solid var(--border-subtle);padding-top:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <div>
                  <div style="font-weight:600">Backup Archives (.tar.gz)</div>
                  <div class="form-hint">Snapshots all media, projects, skills, and registries for disaster recovery.</div>
                </div>
                <button class="btn btn-primary btn-sm" id="create-snapshot-btn" type="button">Create Backup Snapshot</button>
              </div>
              ${backupsListHtml}
            </div>
          </div>
        `,
        {
          wide: true,
          onMount(root) {
            root.querySelector('#limit-config-form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const mb = Number(root.querySelector('#max-upload-mb').value);
              if (!mb || mb < 1) return;
              try {
                const updated = await api('/api/config', {
                  method: 'PATCH',
                  body: { maxUploadBytes: mb * 1024 * 1024 }
                });
                state.config.maxUploadBytes = updated.maxUploadBytes;
                document.getElementById('upload-limit-pill').textContent = `Max upload: ${formatBytes(
                  updated.maxUploadBytes
                )}`;
                showToast(`Max upload limit set to ${mb} MB.`, 'success');
              } catch (err) {
                showToast(err.message, 'error');
              }
            });

            root.querySelector('#create-snapshot-btn').addEventListener('click', async (e) => {
              e.target.disabled = true;
              e.target.textContent = 'Creating...';
              try {
                const res = await api('/api/backups', { method: 'POST', body: { label: 'dashboard' } });
                showToast(`Created snapshot ${res.backup.name}`, 'success');
                openBackupsModal();
              } catch (err) {
                e.target.disabled = false;
                e.target.textContent = 'Create Backup Snapshot';
                showToast(err.message, 'error');
              }
            });

            root.querySelectorAll('[data-restore-backup]').forEach((btn) => {
              btn.addEventListener('click', async () => {
                const name = btn.dataset.restoreBackup;
                if (!window.confirm(`Restore workspace files from "${name}"?`)) return;
                try {
                  await api('/api/backups/restore', { method: 'POST', body: { name } });
                  showToast(`Workspace restored from ${name}.`, 'success');
                  await reloadCurrentView();
                  await refreshOverview();
                } catch (err) {
                  showToast(err.message, 'error');
                }
              });
            });

            root.querySelectorAll('[data-del-backup]').forEach((btn) => {
              btn.addEventListener('click', async () => {
                const name = btn.dataset.delBackup;
                if (!window.confirm(`Delete backup archive "${name}"?`)) return;
                try {
                  await api('/api/backups/delete', { method: 'POST', body: { name } });
                  showToast('Deleted backup archive.', 'success');
                  openBackupsModal();
                } catch (err) {
                  showToast(err.message, 'error');
                }
              });
            });
          }
        }
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- MOBILE SIDEBAR ---
  function openMobileSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.remove('hidden');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
  }

  // --- GLOBAL EVENT BINDING ---
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('#nav-list .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => navigateSection(btn.dataset.section));
    });

    document.getElementById('mobile-menu-btn').addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    // Upload buttons
    const fileInput = document.getElementById('file-upload-input');
    document.getElementById('upload-btn').addEventListener('click', () => fileInput.click());
    document.getElementById('home-browse-trigger').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      uploadFilesList(fileInput.files);
      fileInput.value = '';
    });

    document.getElementById('close-upload-tray').addEventListener('click', () => {
      document.getElementById('upload-tray').classList.add('hidden');
      document.getElementById('upload-tray-list').innerHTML = '';
    });

    // New folder
    document.getElementById('new-folder-btn').addEventListener('click', promptCreateFolder);

    // View mode toggle
    document.getElementById('view-grid-btn').addEventListener('click', () => {
      state.viewMode = 'grid';
      localStorage.setItem('mf_viewMode', 'grid');
      renderStageVisibility();
      if (state.activeSection === 'home' && !state.searchQuery) renderHomeView();
      else renderExplorerItems();
    });

    document.getElementById('view-list-btn').addEventListener('click', () => {
      state.viewMode = 'list';
      localStorage.setItem('mf_viewMode', 'list');
      renderStageVisibility();
      if (state.activeSection === 'home' && !state.searchQuery) renderHomeView();
      else renderExplorerItems();
    });

    // Sort & Filter
    const sortSelect = document.getElementById('sort-by');
    sortSelect.value = state.sortBy;
    sortSelect.addEventListener('change', () => {
      state.sortBy = sortSelect.value;
      localStorage.setItem('mf_sortBy', state.sortBy);
      if (state.activeSection === 'home' && !state.searchQuery) renderHomeView();
      else renderExplorerItems();
    });

    const filterSelect = document.getElementById('filter-kind');
    filterSelect.addEventListener('change', () => {
      state.filterKind = filterSelect.value;
      if (state.searchQuery) runSearch(state.searchQuery);
      else if (state.activeSection === 'home') renderHomeView();
      else renderExplorerItems();
    });

    // Search input with debounce
    let searchTimer = null;
    const searchInput = document.getElementById('global-search');
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => runSearch(searchInput.value), 200);
    });

    document.getElementById('clear-search-btn').addEventListener('click', () => {
      searchInput.value = '';
      runSearch('');
    });

    // Drag & Drop across main stage
    const stage = document.getElementById('main-stage');
    const overlay = document.getElementById('drop-overlay');
    const dropLabel = document.getElementById('drop-target-label');
    let dragDepth = 0;

    stage.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
      dragDepth += 1;
      const dest =
        state.activeSection === 'home' || state.activeSection === 'skills' || state.searchQuery
          ? 'Auto-sorted workspace folders'
          : `/${state.currentPath}`;
      dropLabel.textContent = `Destination: ${dest}`;
      overlay.classList.remove('hidden');
    });

    stage.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
      e.preventDefault();
    });

    stage.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) overlay.classList.add('hidden');
    });

    stage.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      overlay.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        uploadFilesList(e.dataTransfer.files);
      }
    });

    // Inspector close
    document.getElementById('close-inspector-btn').addEventListener('click', closeInspector);

    // Modal close
    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    document.getElementById('modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    // Skills library controls
    document.getElementById('import-github-skill-btn').addEventListener('click', promptImportGitHubSkill);
    document.getElementById('upload-archive-skill-btn').addEventListener('click', promptUploadSkillArchive);
    document.getElementById('create-manual-skill-btn').addEventListener('click', promptCreateManualSkill);

    document.querySelectorAll('[data-skill-cat]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.skillCategoryFilter = chip.dataset.skillCat;
        document.querySelectorAll('[data-skill-cat]').forEach((c) => c.classList.toggle('active', c === chip));
        renderSkillsGrid();
      });
    });

    const skillsRepoFilter = document.getElementById('skills-repo-filter');
    if (skillsRepoFilter) {
      skillsRepoFilter.addEventListener('change', () => {
        state.skillRepoFilter = skillsRepoFilter.value;
        renderSkillsGrid();
      });
    }

    const skillsSearchInput = document.getElementById('skills-search-input');
    if (skillsSearchInput) {
      skillsSearchInput.addEventListener('input', () => {
        state.skillSearchQuery = skillsSearchInput.value.trim();
        renderSkillsGrid();
      });
    }

    // Trash & Backups & Toolchain
    document.getElementById('open-trash-btn').addEventListener('click', openTrashModal);
    document.getElementById('open-backups-btn').addEventListener('click', openBackupsModal);
    document.getElementById('upload-limit-pill').addEventListener('click', openBackupsModal);
    const tcPill = document.getElementById('toolchain-status-pill');
    if (tcPill) tcPill.addEventListener('click', openToolchainModal);
  }

  async function openToolchainModal() {
    try {
      const tc = await api('/api/toolchain');
      const pyRows = Object.entries(tc.pythonTools || {})
        .map(
          ([k, v]) => `
            <tr>
              <td style="color:var(--text-primary);font-weight:500">${escapeHtml(k)}</td>
              <td>Python (${escapeHtml(tc.python || '3.x')})</td>
              <td>${
                v.installed
                  ? `<span class="status-pill status-ready">installed (${escapeHtml(v.version || 'ok')})</span>`
                  : `<span class="status-pill status-error">not installed</span>`
              }</td>
            </tr>
          `
        )
        .join('');

      const nodeRows = Object.entries(tc.nodePackages || {})
        .map(
          ([k, v]) => `
            <tr>
              <td style="color:var(--text-primary);font-weight:500">${escapeHtml(k)}</td>
              <td>Node.js / Binary</td>
              <td>${
                v.installed
                  ? `<span class="status-pill status-ready">installed ${escapeHtml(v.version ? '(' + v.version + ')' : '')}</span>`
                  : `<span class="status-pill status-inspected">source repo only</span>`
              }</td>
            </tr>
          `
        )
        .join('');

      openModal(
        'Installed Creative Engines & Media Toolchain',
        `
          <div style="display:flex;flex-direction:column;gap:14px">
            <div class="form-hint">
              Select any video or media file in the Explorer to run <strong>MediaInfo</strong> track inspection or <strong>PySceneDetect + OpenTimelineIO (.otio)</strong> cut detection directly from the right-hand Inspector pane.
            </div>
            <div class="items-table-wrap">
              <table class="items-table">
                <thead>
                  <tr>
                    <th>Engine / Library</th>
                    <th>Runtime</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${pyRows}
                  ${nodeRows}
                </tbody>
              </table>
            </div>
          </div>
        `,
        { wide: true }
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // --- INITIALIZE ---
  async function init() {
    hydrateStaticIcons();
    bindEvents();
    try {
      const cfg = await api('/api/config');
      state.config = cfg;
    } catch {}
    await navigateSection('home');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
