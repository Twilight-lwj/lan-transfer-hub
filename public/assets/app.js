(() => {
  'use strict';

  const TOKEN = (document.querySelector('meta[name="fl-token"]') || {}).content || '';
  const BASE = (document.querySelector('meta[name="fl-base"]') || {}).content || '';
  const $ = (id) => document.getElementById(id);

  // ---------- Inline SVG icons (static, safe) ----------
  const ICON = {
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.2A1.7 1.7 0 0 0 13.8 4.5H6.2A1.7 1.7 0 0 0 4.5 6.2v7.6a1.7 1.7 0 0 0 1.7 1.7h2.3"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 12.2A1.8 1.8 0 0 0 9.1 21h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7M10 11v6M14 11v6"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m-4-4 4 4 4-4M5 19.5h14"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v5c0 4.6 2.9 8.2 7 10 4.1-1.8 7-5.4 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.2"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v9M6.4 6.8a8 8 0 1 0 11.2 0"/></svg>',
    folder: '<svg viewBox="0 0 40 40" fill="none"><path d="M4 11.6A3.6 3.6 0 0 1 7.6 8h7c1 0 1.9.4 2.6 1.1L19 11h13.4A3.6 3.6 0 0 1 36 14.6v13.8A3.6 3.6 0 0 1 32.4 32H7.6A3.6 3.6 0 0 1 4 28.4V11.6Z" fill="#f7b731"/><path d="M4 15.6A3.6 3.6 0 0 1 7.6 12h24.8A3.6 3.6 0 0 1 36 15.6v12.8A3.6 3.6 0 0 1 32.4 32H7.6A3.6 3.6 0 0 1 4 28.4V15.6Z" fill="#ffd36b"/><path d="M9 20.5h8" stroke="#fff" stroke-opacity=".65" stroke-width="2" stroke-linecap="round"/></svg>',
    folderSmall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.5l2 2.2h7.1a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V7.2Z"/></svg>',
    emptyFolder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.5l2 2.2h7.1a2.2 2.2 0 0 1 2.2 2.2v7.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V7.2Z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    offline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5a15 15 0 0 1 4.2-2.6M9.5 5.2A15 15 0 0 1 21 8.5M6.2 12a10 10 0 0 1 2.6-1.7M12 10.9a10 10 0 0 1 5.8 1.1M9.5 15.2a5 5 0 0 1 5 0M12 19h.01M4 4l16 16"/></svg>',
    fileText: '<svg viewBox="0 0 24 24" fill="none"><path d="M6.8 3h6.8l4.2 4.2V20a1 1 0 0 1-1 1H6.8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" fill="currentColor" opacity=".2"/><path d="M13.4 3v4.4h4.4M8.4 11.2h6.6M8.4 14.6h6.6M8.4 18h3.6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fileImage: '<svg viewBox="0 0 24 24" fill="none"><rect x="3.4" y="5" width="17.2" height="14" rx="2.6" fill="currentColor" opacity=".2"/><circle cx="8.4" cy="9.4" r="1.5" fill="currentColor"/><path d="m4.8 16.8 4.3-4.2 3.2 3 2.6-2.4 4.5 4.1" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fileVideo: '<svg viewBox="0 0 24 24" fill="none"><rect x="3.4" y="5.3" width="17.2" height="13.4" rx="2.6" fill="currentColor" opacity=".2"/><path d="m10 9 5.2 3-5.2 3V9Z" fill="currentColor"/></svg>',
    fileAudio: '<svg viewBox="0 0 24 24" fill="none"><path d="M9.5 17.5V7l8-1.5v10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.3" cy="17.5" r="2.3" fill="currentColor"/><circle cx="15.3" cy="15.5" r="2.3" fill="currentColor"/></svg>',
    fileArchive: '<svg viewBox="0 0 24 24" fill="none"><rect x="4.6" y="3.6" width="14.8" height="16.8" rx="2.4" fill="currentColor" opacity=".2"/><path d="M10 3.6h4v2.8h-2.2v2.2H14v2.2h-2.2v2.2H14" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fileApp: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="16" rx="4.2" fill="currentColor" opacity=".2"/><path d="M12 7.6v8.8m-4.4-4.4h8.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    platformWindows: '<svg viewBox="0 0 24 24" fill="none"><rect x="3.5" y="4.8" width="17" height="11" rx="2" fill="currentColor"/><path d="M2.5 18.8h19" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M9.5 18.8h5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    platformAndroid: '<svg viewBox="0 0 24 24" fill="none"><rect x="6.4" y="2.8" width="11.2" height="18.4" rx="2.8" fill="currentColor"/><rect x="8.6" y="5.2" width="6.8" height="10.6" rx="1" fill="#fff" opacity=".9"/><circle cx="12" cy="18.4" r="1" fill="#fff"/></svg>',
    platformLinux: '<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4.5" width="18" height="12.5" rx="2.2" fill="currentColor"/><path d="m7 9 2.4 2L7 13M12.4 13h4.4M8 20h8" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    platformUnknown: '<svg viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="12" rx="2.4" fill="currentColor"/><rect x="8" y="8" width="8" height="12" rx="2" fill="currentColor" opacity=".65"/><circle cx="12" cy="17.3" r=".9" fill="#fff"/></svg>',
    transferEmpty: '<svg viewBox="0 0 64 64" fill="none"><rect x="10" y="16" width="32" height="24" rx="6" fill="#e8edff" stroke="#b9c7ff" stroke-width="2"/><rect x="36" y="24" width="18" height="28" rx="5" fill="#fff" stroke="#b9c7ff" stroke-width="2"/><path d="M30 24v10m-4-4 4 4 4-4" stroke="#3b5bfd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 24h9M17 30h6" stroke="#9fb2fb" stroke-width="2.4" stroke-linecap="round"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.8A2.8 2.8 0 0 1 7.3 4h9.4a2.8 2.8 0 0 1 2.8 2.8v6a2.8 2.8 0 0 1-2.8 2.8h-5.4l-4.3 3.4v-3.5a2.8 2.8 0 0 1-2.5-2.8V6.8Z"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.4" y="5" width="17.2" height="14" rx="2.8"/><circle cx="8.4" cy="9.6" r="1.5"/><path d="m4.8 16.8 4.3-4.2 3.2 3 2.6-2.4 4.5 4.1"/></svg>'
  };

  const FOLDER_SVG = ICON.folder;
  const FILE_TYPE_SVGS = {
    image: ICON.fileImage,
    video: ICON.fileVideo,
    audio: ICON.fileAudio,
    archive: ICON.fileArchive,
    doc: ICON.fileText,
    app: ICON.fileApp,
    other: ICON.fileText,
  };
  const EXT_TYPES = {
    image: new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'heif', 'svg', 'ico', 'tif', 'tiff', 'raw', 'avif']),
    video: new Set(['mp4', 'mkv', 'mov', 'avi', 'webm', 'm4v', 'flv', 'wmv', 'ts', '3gp', 'rmvb']),
    audio: new Set(['mp3', 'flac', 'wav', 'aac', 'm4a', 'ogg', 'opus', 'wma', 'ape']),
    archive: new Set(['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'tgz', 'zst']),
    doc: new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'rtf', 'csv', 'epub', 'mobi', 'log', 'json', 'xml', 'html', 'htm']),
    app: new Set(['apk', 'exe', 'msi', 'dmg', 'deb', 'rpm', 'ipa', 'bat', 'cmd', 'appimage']),
  };

  // ---------- App state ----------
  const state = {
    info: null,
    view: 'devices',
    selectedPeerId: null,
    path: '/',
    listing: null,
    listingPeerId: null,
    loadingList: false,
    listError: null,
    filter: '',
    jobs: [],
    drawerOpen: false,
    modal: null,
    stateLoading: false,
    stateQueued: false,
    stateTimer: null,
    transferTimer: null,
    requestSeq: 0,
    transferLoading: false,
    shutdown: false,
    lastErrorToastAt: 0,
    // 转发（文本 / 图片）
    threads: [],
    threadsBusy: false,
    unreadTotal: 0,
    activeThreadId: null,
    chatMessages: [],
    chatPeer: null,
    chatBusy: false,
    chatLastKey: '',
    chatLoadedFor: null,
    chatShouldStick: false,
    pendingImage: null,
    sendingMsg: false,
    imageUrls: new Map(),
    imageLoading: new Set(),
    imageFailed: new Set(),
    threadTimer: null,
    mobileList: false,
    theme: 'auto',
  };

  // ---------- Helpers ----------
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtSize(n) {
    if (n == null || Number.isNaN(Number(n)) || Number(n) < 0) return '—';
    n = Number(n);
    if (n < 1024) return Math.round(n) + ' B';
    const units = ['KB', 'MB', 'GB', 'TB'];
    let v = n;
    for (let i = 0; i < units.length; i++) {
      v /= 1024;
      if (v < 1024 || i === units.length - 1) {
        return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' ' + units[i];
      }
    }
    return n + ' B';
  }

  function fmtSpeed(bps) {
    if (!bps || bps <= 0) return '';
    return fmtSize(bps) + '/s';
  }

  function fmtTime(ms) {
    if (!ms) return '—';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '—';
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function fmtEta(job) {
    if (!job.speed || job.speed <= 0 || job.status !== 'running') return '';
    const rem = Math.max(0, (job.size || 0) - (job.done || 0));
    const sec = Math.ceil(rem / job.speed);
    if (sec <= 1) return '即将完成';
    if (sec < 60) return `剩余 ${sec} 秒`;
    if (sec < 3600) return `剩余 ${Math.ceil(sec / 60)} 分钟`;
    return `剩余 ${(sec / 3600).toFixed(1)} 小时`;
  }

  function platformLabel(p) {
    switch (p) {
      case 'windows': return 'Windows 电脑';
      case 'android': return 'Android 手机';
      case 'linux': return 'Linux 电脑';
      default: return '未知设备';
    }
  }

  function rootName() {
    return '共享目录';
  }

  function platformSvg(platform) {
    switch (platform) {
      case 'windows': return ICON.platformWindows;
      case 'android': return ICON.platformAndroid;
      case 'linux': return ICON.platformLinux;
      default: return ICON.platformUnknown;
    }
  }

  function extOf(name) {
    const s = String(name || '');
    const i = s.lastIndexOf('.');
    if (i <= 0 || i === s.length - 1) return '';
    return s.slice(i + 1).toLowerCase().slice(0, 8);
  }

  function fileIcon(entry) {
    if (entry.isDir) return `<span class="ficon folder" aria-hidden="true">${FOLDER_SVG}</span>`;
    const ext = extOf(entry.name);
    let type = 'other';
    for (const [k, set] of Object.entries(EXT_TYPES)) {
      if (set.has(ext)) { type = k; break; }
    }
    const label = (ext ? ext.slice(0, 4) : 'FILE').toUpperCase();
    return `<span class="ficon ${type}" aria-hidden="true">${FILE_TYPE_SVGS[type]}<em>${esc(label)}</em></span>`;
  }

  async function api(path, opts = {}) {
    const method = opts.method || (opts.body !== undefined ? 'POST' : 'GET');
    const headers = { 'X-Local-Token': TOKEN };
    let body;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    let res;
    try {
      res = await fetch(BASE + path, { method, headers, body, cache: 'no-store' });
    } catch (err) {
      const e = new Error('无法连接本机服务，请确认局域网传输仍在运行');
      e.code = 'NETWORK';
      throw e;
    }
    let data = null;
    try { data = await res.json(); } catch (err) { /* ignore */ }
    if (!res.ok) {
      const e = new Error((data && data.error) || `请求失败（${res.status}）`);
      e.code = (data && data.code) || 'HTTP';
      e.status = res.status;
      throw e;
    }
    return data;
  }

  let toastSeq = 0;
  function showToast(message, type = 'info', ms = 2600) {
    const root = $('toastRoot');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    const ic = type === 'success' ? ICON.check : (type === 'error' ? ICON.alert : ICON.info);
    el.innerHTML = `${ic}<span>${esc(message)}</span>`;
    el.dataset.toastId = String(++toastSeq);
    root.appendChild(el);
    while (root.children.length > 3) root.firstElementChild.remove();
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 240);
    }, ms);
  }

  async function copyText(text, label) {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (err) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
    }
    showToast(ok ? `${label}已复制` : '复制失败，请手动选择文本复制', ok ? 'success' : 'error', 1900);
  }

  // ---------- Inkline 实体导航栏：单下划线滑块（实测槽位坐标） ----------
  function updateNavPill() {
    const dock = $('dock');
    if (!dock) return;
    const item = dock.querySelector('.dock-tab[aria-selected="true"]');
    if (!item) { dock.setAttribute('data-sel', 'none'); return; }
    const dr = dock.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const bx = r.left - dr.left - dock.clientLeft + dock.scrollLeft;
    const by = r.top - dr.top - dock.clientTop + dock.scrollTop;
    dock.style.setProperty('--dock-pill-w', '18px');
    dock.style.setProperty('--dock-pill-h', '3px');
    dock.style.setProperty('--dock-x', `${bx + (r.width - 18) / 2}px`);
    dock.style.setProperty('--dock-y', `${by + r.height - 5}px`);
    if (!dock.classList.contains('is-pill-ready')) {
      // 首次定位前滑块透明；先强制回流再在下一帧淡入，避免从左上角飞入
      void dock.offsetWidth;
      requestAnimationFrame(() => dock.classList.add('is-pill-ready'));
    }
  }

  function bindNavKeyboard() {
    const dock = $('dock');
    if (!dock) return;
    dock.addEventListener('keydown', (e) => {
      const key = e.key;
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(key)) return;
      const tabs = Array.prototype.slice.call(dock.querySelectorAll('.dock-tab'));
      if (!tabs.length) return;
      const current = tabs.indexOf(document.activeElement);
      let next = current < 0 ? 0 : current;
      if (key === 'ArrowRight' || key === 'ArrowDown') next = (next + 1) % tabs.length;
      else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (next - 1 + tabs.length) % tabs.length;
      else if (key === 'Home') next = 0;
      else if (key === 'End') next = tabs.length - 1;
      e.preventDefault();
      const target = tabs[next];
      target.focus({ preventScroll: true });
      if (target.dataset.view !== state.view) switchView(target.dataset.view);
    });
  }

  function refreshNavPillLater() {
    updateNavPill();
    requestAnimationFrame(updateNavPill);
  }

  // ---------- View switching ----------
  const VIEW_TITLES = { devices: '设备', files: '文件', messages: '转发', info: '信息', settings: '设置' };
  function activateView(view) {
    state.view = view;
    if (view !== 'messages') {
      const ae = document.activeElement;
      if (ae && ae.id === 'msgInput') { try { ae.blur(); } catch (e) { /* ignore */ } }
    }
    document.querySelectorAll('.view').forEach((el) => el.classList.toggle('active', el.id === `view-${view}`));
    document.querySelectorAll('.tab').forEach((el) => {
      const on = el.dataset.view === view;
      el.classList.toggle('active', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const title = VIEW_TITLES[view] || '局域网传输';
    const titleEl = $('pageTitle');
    if (titleEl) titleEl.textContent = title;
    document.title = `${title} · 局域网传输`;
    const dock = $('dock');
    if (dock) {
      dock.setAttribute('data-sel', view);
      const tabs = Array.prototype.slice.call(dock.querySelectorAll('.dock-tab'));
      const idx = tabs.findIndex((el) => el.classList.contains('active'));
      dock.style.setProperty('--dock-index', String(idx < 0 ? 0 : idx));
      tabs.forEach((el) => { el.tabIndex = el.classList.contains('active') ? 0 : -1; });
      updateNavPill();
      requestAnimationFrame(updateNavPill);
    }
    // 信息模块（信息 / 设置）与导航协同：显隐 FAB、收起弹层、刷新列表
    if (typeof window.__ihOnView === 'function') window.__ihOnView(view);
  }

  function switchView(view) {
    activateView(view);
    if (view === 'files') {
      ensureSelectedPeer();
      renderPeerSwitch();
      renderFilesShell();
      if (state.selectedPeerId && (state.listingPeerId !== state.selectedPeerId || (!state.listing && !state.loadingList && !state.listError))) {
        loadListing(state.selectedPeerId, state.path || '/');
      }
    } else if (view === 'messages') {
      openMessagesView();
    } else {
      refreshState();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function ensureSelectedPeer() {
    const peers = (state.info && state.info.peers) || [];
    if (state.selectedPeerId && peers.some((p) => p.id === state.selectedPeerId)) return;
    const next = peers.find((p) => p.online) || peers[0] || null;
    state.selectedPeerId = next ? next.id : null;
    state.listing = null;
    state.listingPeerId = null;
    state.listError = null;
    state.loadingList = false;
    state.path = '/';
    state.filter = '';
  }

  // ---------- State polling & rendering (devices) ----------
  function renderDevicesSkeleton() {
    const sk = `<div class="device-skeleton"><span class="sk sk-avatar"></span><span class="sk-lines"><span class="sk sk-line w60"></span><span class="sk sk-line w35"></span></span></div>`;
    $('pairedList').innerHTML = sk + sk;
    $('nearbyList').innerHTML = sk + sk;
  }

  function updateStaticInfo() {
    const info = state.info;
    if (!info) return;
    const dev = info.device || {};
    $('myName').textContent = dev.name || '我的设备';
    $('myPlatform').textContent = platformLabel(dev.platform) + (dev.version ? ` · 局域网传输 ${dev.version}` : '');
    const av = $('myAvatar');
    av.className = 'platform-avatar ' + (dev.platform || 'unknown');
    av.innerHTML = platformSvg(dev.platform);

    const codeEl = $('pairCode');
    const code = String(info.pairingCode || '');
    codeEl.textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : (code || '— — —');
    codeEl.classList.remove('loading');

    const addrEl = $('myAddresses');
    const addrs = Array.isArray(info.addresses) ? info.addresses : [];
    if (!addrs.length) {
      addrEl.innerHTML = '<span class="addr-empty">未检测到局域网地址，请先连接 Wi‑Fi 或网线</span>';
    } else {
      addrEl.innerHTML = addrs.map((ip) => {
        const full = `${ip}:${info.port || 47890}`;
        return `<button type="button" class="addr-chip" data-copy="${esc(full)}" title="点击复制地址">${esc(full)}${ICON.copy}</button>`;
      }).join('');
    }
    const webEl = $('myWebLinks');
    const webLinks = Array.isArray(info.webLinks) ? info.webLinks : [];
    if (!webLinks.length) {
      webEl.innerHTML = '<span class="addr-empty">未检测到局域网地址，请先连接 Wi‑Fi 或网线</span>';
    } else {
      webEl.innerHTML = webLinks.map((url) => `<button type="button" class="addr-chip web-link-chip" data-copy="${esc(url)}" title="点击复制随机网址，局域网内任何设备浏览器打开即可访问">${esc(url)}${ICON.copy}</button>`).join('');
    }
    $('rotateWebBtn').classList.toggle('hidden', !webLinks.length);
    $('mySaveDir').textContent = info.downloadDir || '—';
    $('mySaveDir').title = info.downloadDir || '';
    const shareEl = $('myShareDir');
    if (shareEl) {
      shareEl.textContent = info.shareDir || '—';
      shareEl.title = info.shareDir || '';
    }
    $('saveDirInline').textContent = info.downloadDir || '—';
    $('openSaveBtn').classList.toggle('hidden', !info.canOpenFolder);
    $('shutdownBtn').classList.toggle('hidden', !info.canShutdown);
    const apkCard = $('apkExportCard');
    if (apkCard) apkCard.classList.toggle('hidden', info.canExportApk !== true);
  }

  function deviceCardHtml(p, paired) {
    const plat = p.platform || 'unknown';
    const online = !!p.online;
    const meta = `${platformLabel(plat)} · ${p.host || '—'}:${p.port || 47890}`;
    let actions = '';
    if (paired) {
      actions = `
        <button class="btn primary sm" type="button" data-action="browse" data-peer="${esc(p.id)}" ${online ? '' : 'disabled'}>${online ? '浏览文件' : '离线'}</button>
        <button class="icon-btn subtle" type="button" data-action="remove" data-peer="${esc(p.id)}" title="解除配对" aria-label="解除与 ${esc(p.name)} 的配对">${ICON.trash}</button>`;
    } else {
      actions = `<button class="btn primary sm" type="button" data-action="pair-nearby" data-peer="${esc(p.id)}">配对</button>`;
    }
    return `
      <article class="device-card ${online ? '' : 'offline'}" data-peer-card="${esc(p.id)}">
        <div class="dev-avatar ${esc(plat)}" aria-hidden="true">${platformSvg(plat)}</div>
        <div class="dev-main">
          <div class="dev-name"><span title="${esc(p.name)}">${esc(p.name)}</span><i class="status-dot ${online ? 'online' : ''}" title="${online ? '在线' : '离线'}"></i></div>
          <div class="dev-meta" title="${esc(meta)}">${esc(meta)}</div>
        </div>
        <div class="dev-actions">${actions}</div>
      </article>`;
  }

  function renderDevices() {
    const info = state.info;
    if (!info) return;
    const peers = info.peers || [];
    const nearby = info.discovered || [];
    if (!peers.length) {
      $('pairedList').innerHTML = `<div class="empty-inline"><strong>还没有配对的设备</strong><span>在下方“附近设备”里点“配对”，或者手动输入对方 IP 和配对码</span></div>`;
    } else {
      $('pairedList').innerHTML = peers.map((p) => deviceCardHtml(p, true)).join('');
    }
    if (!nearby.length) {
      $('nearbyList').innerHTML = `<div class="empty-inline"><strong>暂未发现附近设备</strong><span>请确认两台设备连接同一局域网且都已启动局域网传输；仍搜不到时可用下方“手动连接”</span></div>`;
    } else {
      $('nearbyList').innerHTML = nearby.map((p) => deviceCardHtml(p, false)).join('');
    }
  }

  async function refreshState() {
    if (state.shutdown) return;
    if (state.stateLoading) { state.stateQueued = true; return; }
    state.stateLoading = true;
    try {
      const data = await api('/api/state');
      state.info = data;
      updateStaticInfo();
      renderDevices();
      if (state.view === 'files') {
        const prev = state.selectedPeerId;
        ensureSelectedPeer();
        renderPeerSwitch();
        renderFilesShell();
        if (state.selectedPeerId && state.selectedPeerId !== prev) {
          loadListing(state.selectedPeerId, '/');
        }
      } else {
        ensureSelectedPeer();
        renderPeerSwitch();
        renderFilesShell();
      }
      if (state.drawerOpen) renderTransfers();
    } catch (err) {
      const now = Date.now();
      if (err.code === 'SESSION' || err.code === 'FORBIDDEN') {
        if (now - state.lastErrorToastAt > 8000) {
          state.lastErrorToastAt = now;
          showToast('本地会话已失效，请刷新页面重新打开局域网传输', 'error', 4000);
        }
      } else if (!state.info && now - state.lastErrorToastAt > 6000) {
        state.lastErrorToastAt = now;
        showToast(err.message || '读取状态失败', 'error', 3200);
      }
    } finally {
      state.stateLoading = false;
      if (state.stateQueued && !state.shutdown) {
        state.stateQueued = false;
        refreshState();
      }
    }
  }

  // ---------- Modal (pair & confirm) ----------
  function closeModal(result) {
    const modal = state.modal;
    if (!modal) return;
    if (modal.submitting) return;
    state.modal = null;
    $('modalRoot').classList.add('hidden');
    $('modalRoot').innerHTML = '';
    updateBodyLock();
    if (modal.type === 'confirm' && typeof modal.resolve === 'function') modal.resolve(!!result);
  }

  function updateBodyLock() {
    document.body.classList.toggle('no-scroll', !!state.modal || state.drawerOpen);
  }

  function openPairModal(target) {
    if (state.modal) return;
    state.modal = { type: 'pair', target, submitting: false };
    const root = $('modalRoot');
    root.innerHTML = `
      <div class="modal-card" role="document">
        <div class="modal-icon">${ICON.link}</div>
        <h3>与「<span id="pairTargetName">${esc(target.name || '设备')}</span>」配对</h3>
        <p>请在对方设备屏幕上查看 6 位配对码，然后输入到这里。${target.manual ? `<br><span class="muted small">${esc(target.host)}:${esc(target.port)}</span>` : ''}</p>
        <input class="code-input" id="pairCodeInput" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" spellcheck="false" placeholder="000000" aria-label="6 位配对码">
        <div class="modal-msg hidden" id="pairError" role="alert"></div>
        <div class="modal-actions">
          <button class="btn ghost" type="button" data-modal="cancel">取消</button>
          <button class="btn primary" type="button" data-modal="ok" id="pairOkBtn">连接</button>
        </div>
        <p class="modal-note">配对成功后，双方都可以浏览并下载对方的文件</p>
      </div>`;
    root.classList.remove('hidden');
    updateBodyLock();

    const input = $('pairCodeInput');
    const okBtn = $('pairOkBtn');
    const errEl = $('pairError');
    const clearError = () => {
      errEl.classList.add('hidden');
      errEl.textContent = '';
      input.classList.remove('invalid');
    };
    input.addEventListener('input', () => {
      const digits = input.value.replace(/\D/g, '').slice(0, 6);
      if (input.value !== digits) input.value = digits;
      clearError();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitPair(); }
    });
    root.querySelector('[data-modal="cancel"]').addEventListener('click', () => closeModal(false));
    okBtn.addEventListener('click', submitPair);

    async function submitPair() {
      const modal = state.modal;
      if (!modal || modal.type !== 'pair' || modal.submitting) return;
      const code = input.value.replace(/\D/g, '');
      if (code.length !== 6) {
        errEl.textContent = '请输入 6 位数字配对码';
        errEl.classList.remove('hidden');
        input.classList.add('invalid');
        input.focus();
        return;
      }
      modal.submitting = true;
      input.disabled = true;
      okBtn.disabled = true;
      okBtn.innerHTML = '<span class="spin"></span> 配对中…';
      clearError();
      try {
        const res = await api('/api/peers/pair', { body: { host: modal.target.host, port: modal.target.port, code } });
        modal.submitting = false;
        const peer = res && res.peer;
        state.modal = null;
        root.classList.add('hidden');
        root.innerHTML = '';
        updateBodyLock();
        showToast(`已与「${peer ? peer.name : modal.target.name}」配对成功`, 'success', 2800);
        if (peer) applyPairedPeer(peer);
        refreshState();
      } catch (err) {
        modal.submitting = false;
        input.disabled = false;
        input.value = '';
        input.classList.add('invalid');
        input.focus();
        okBtn.disabled = false;
        okBtn.textContent = '连接';
        errEl.textContent = err.message || '配对失败，请重试';
        errEl.classList.remove('hidden');
      }
    }

    window.setTimeout(() => { try { input.focus(); } catch (e) { /* ignore */ } }, 60);
  }

  function showConfirm(opts) {
    return new Promise((resolve) => {
      if (state.modal) { resolve(false); return; }
      state.modal = {
        type: 'confirm',
        submitting: false,
        title: opts.title || '确认操作',
        desc: opts.desc || '',
        confirmText: opts.confirmText || '确认',
        danger: !!opts.danger,
        icon: opts.icon || 'trash',
        resolve,
      };
      const root = $('modalRoot');
      root.innerHTML = `
        <div class="modal-card" role="document">
          <div class="modal-icon ${state.modal.danger ? 'danger' : ''}">${ICON[state.modal.icon] || ICON.alert}</div>
          <h3>${esc(state.modal.title)}</h3>
          <p>${esc(state.modal.desc)}</p>
          <div class="modal-actions">
            <button class="btn ghost" type="button" data-modal="cancel">取消</button>
            <button class="btn ${state.modal.danger ? 'danger' : 'primary'}" type="button" data-modal="ok">${esc(state.modal.confirmText)}</button>
          </div>
        </div>`;
      root.classList.remove('hidden');
      updateBodyLock();
      root.querySelector('[data-modal="cancel"]').addEventListener('click', () => closeModal(false));
      root.querySelector('[data-modal="ok"]').addEventListener('click', () => closeModal(true));
      window.setTimeout(() => {
        const btn = root.querySelector('[data-modal="cancel"]');
        if (btn) { try { btn.focus(); } catch (e) { /* ignore */ } }
      }, 50);
    });
  }

  function applyPairedPeer(peer) {
    if (!state.info) { refreshState(); return; }
    state.info.peers = [peer, ...(state.info.peers || []).filter((p) => p.id !== peer.id)];
    state.info.discovered = (state.info.discovered || []).filter((d) => d.id !== peer.id);
    state.selectedPeerId = peer.id;
    state.path = '/';
    state.listing = null;
    state.listingPeerId = null;
    state.listError = null;
    state.loadingList = false;
    state.filter = '';
    $('fileFilter').value = '';
    renderDevices();
    renderPeerSwitch();
    renderFilesShell();
    activateView('files');
    loadListing(peer.id, '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Files view ----------
  function renderPeerSwitch() {
    const info = state.info;
    if (!info) return;
    const peers = info.peers || [];
    const el = $('peerSwitch');
    el.innerHTML = peers.map((p) => {
      const on = p.id === state.selectedPeerId;
      return `<button type="button" class="peer-chip ${on ? 'active' : ''} ${p.online ? '' : 'offline'}" data-peer-switch="${esc(p.id)}" title="${esc(p.name)} · ${esc(platformLabel(p.platform))}${p.online ? '' : ' · 离线'}">
        ${platformSvg(p.platform)}<i class="chip-dot ${p.online ? 'online' : ''}"></i><span>${esc(p.name)}</span>
      </button>`;
    }).join('');
  }

  function renderFilesShell() {
    const info = state.info;
    if (!info) return;
    const hasPeers = (info.peers || []).length > 0;
    $('filesEmpty').classList.toggle('hidden', hasPeers);
    $('filesApp').classList.toggle('hidden', !hasPeers);
    if (!hasPeers) return;
    ensureSelectedPeer();
    renderPeerSwitch();
    renderCrumbs();
    renderFileList();
    updateBackBtn();
  }

  function currentPeer() {
    const peers = (state.info && state.info.peers) || [];
    return peers.find((p) => p.id === (state.listingPeerId || state.selectedPeerId)) || null;
  }

  function updateBackBtn() {
    const back = $('backBtn');
    const canBack = !!(state.listing && state.listing.parent != null && !state.loadingList);
    back.disabled = !canBack;
  }

  function renderCrumbs() {
    const el = $('crumbs');
    const peer = currentPeer();
    const path = state.path || '/';
    const rootLabel = rootName(peer ? peer.platform : '');
    const parts = path.split('/').filter(Boolean);
    const crumbBtns = [];
    if (!parts.length) {
      crumbBtns.push(`<button type="button" class="crumb current" data-crumb="/">${esc(rootLabel)}</button>`);
    } else {
      crumbBtns.push(`<button type="button" class="crumb" data-crumb="/">${esc(rootLabel)}</button>`);
      let acc = '';
      parts.forEach((seg, idx) => {
        acc += '/' + seg;
        const isLast = idx === parts.length - 1;
        crumbBtns.push(`<span class="crumb-sep">/</span>`);
        crumbBtns.push(`<button type="button" class="crumb ${isLast ? 'current' : ''}" data-crumb="${esc(acc)}" title="${esc(seg)}">${esc(seg)}</button>`);
      });
    }
    el.innerHTML = crumbBtns.join('');
    el.scrollLeft = el.scrollWidth;
  }

  function listStateHtml(icon, title, desc, actionsHtml = '') {
    return `<div class="list-state"><span class="state-icon">${icon}</span><strong>${esc(title)}</strong><p>${esc(desc)}</p>${actionsHtml}</div>`;
  }

  function renderFileList() {
    const listEl = $('fileList');
    const countEl = $('fileCount');
    if (!currentPeer()) {
      listEl.innerHTML = '';
      countEl.textContent = '';
      return;
    }
    if (state.loadingList) {
      let sk = '';
      for (let i = 0; i < 6; i++) {
        sk += `<div class="skeleton-row"><span class="sk-name"><span class="sk sk-icon"></span><span class="sk-flex"><span class="sk sk-line" style="width:${55 + ((i * 13) % 30)}%"></span><span class="sk sk-line w35"></span></span></span><span class="sk sk-line sk-col" style="width:54px"></span><span class="sk sk-line sk-col" style="width:104px"></span><span class="sk sk-line" style="width:56px;justify-self:end"></span></div>`;
      }
      listEl.innerHTML = sk;
      countEl.textContent = '读取中…';
      return;
    }
    if (state.listError) {
      const e = state.listError;
      const auth = e.code === 'AUTH' || e.code === 'NO_PEER';
      const desc = e.message || '无法读取该文件夹';
      const actions = auth
        ? `<button class="btn primary sm" type="button" data-action="go-devices">去“设备”页处理</button>`
        : `<button class="btn primary sm" type="button" data-action="retry-list">重试</button>`;
      listEl.innerHTML = listStateHtml(auth ? ICON.shield : ICON.offline, auth ? '需要重新配对' : '读取失败', desc, actions);
      countEl.textContent = '';
      return;
    }
    const listing = state.listing;
    if (!listing) {
      listEl.innerHTML = '';
      countEl.textContent = '';
      return;
    }
    const all = listing.entries || [];
    if (!all.length) {
      listEl.innerHTML = listStateHtml(ICON.emptyFolder, '这个文件夹是空的', '返回上一级，或到另一个文件夹看看。');
      countEl.textContent = '0 项';
      return;
    }
    const q = state.filter.trim().toLowerCase();
    const entries = q ? all.filter((e) => String(e.name || '').toLowerCase().includes(q)) : all;
    if (!entries.length) {
      listEl.innerHTML = listStateHtml(ICON.search, '没有找到匹配的文件', `当前文件夹里没有名称包含“${state.filter.trim()}”的项目。`);
      countEl.textContent = `0 / ${all.length} 项`;
      return;
    }
    listEl.innerHTML = entries.map((e) => {
      const dir = !!e.isDir;
      const sub = dir ? '文件夹' : `${fmtSize(e.size)}${e.modTime ? ` · ${fmtTime(e.modTime)}` : ''}`;
      const action = dir
        ? `<span class="open-hint">打开${ICON.chevronRight}</span>`
        : `<button class="download-btn" type="button" data-action="download" title="下载到本机">${ICON.download}下载</button>`;
      return `<div class="file-row ${dir ? 'dir' : 'file'}" ${dir ? 'role="button" tabindex="0"' : 'role="row"'} data-dir="${dir ? '1' : '0'}" data-path="${esc(e.path)}" data-name="${esc(e.name)}" data-size="${Number(e.size) || 0}">
        <div class="f-name">${fileIcon(e)}<div class="f-text"><div class="f-title" title="${esc(e.name)}">${esc(e.name)}</div><div class="f-sub">${esc(sub)}</div></div></div>
        <div class="f-size">${dir ? '—' : esc(fmtSize(e.size))}</div>
        <div class="f-time">${e.modTime ? esc(fmtTime(e.modTime)) : '—'}</div>
        <div class="f-action">${action}</div>
      </div>`;
    }).join('');
    countEl.textContent = q ? `${entries.length} / ${all.length} 项` : `${all.length} 项`;
  }

  async function loadListing(peerId, path) {
    if (!peerId) return;
    const seq = ++state.requestSeq;
    state.loadingList = true;
    state.listError = null;
    state.listingPeerId = peerId;
    state.selectedPeerId = peerId;
    state.path = path || '/';
    state.filter = '';
    $('fileFilter').value = '';
    state.listing = null;
    renderPeerSwitch();
    renderCrumbs();
    renderFileList();
    updateBackBtn();
    try {
      const data = await api('/api/remote/list', { body: { peerId, path: state.path } });
      if (seq !== state.requestSeq) return;
      if (data.entries == null) data.entries = [];
      state.listing = data;
      state.path = data.path || state.path;
      state.loadingList = false;
      renderCrumbs();
      renderFileList();
      updateBackBtn();
      $('fileList').scrollTop = 0;
    } catch (err) {
      if (seq !== state.requestSeq) return;
      state.loadingList = false;
      state.listing = null;
      state.listError = err;
      renderCrumbs();
      renderFileList();
      updateBackBtn();
      if (err.code === 'OFFLINE' || err.code === 'AUTH') refreshState();
    }
  }

  async function startDownload(peerId, remotePath, name, size, btn) {
    if (!peerId) return;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spin"></span>加入中';
    }
    try {
      await api('/api/pull', { body: { peerId, path: remotePath, name, size: Number(size) || 0 } });
      showToast(`已开始下载「${name}」`, 'success', 2200);
      openDrawer();
      loadTransfers(true);
      if (btn) {
        window.setTimeout(() => {
          if (btn.isConnected) { btn.disabled = false; btn.innerHTML = `${ICON.download}下载`; }
        }, 1300);
      }
    } catch (err) {
      showToast(err.message || '加入下载失败', 'error', 3200);
      if (btn) { btn.disabled = false; btn.innerHTML = `${ICON.download}下载`; }
    }
  }

  // ---------- Transfers ----------
  async function loadTransfers(force = false) {
    if (state.shutdown) return;
    if (state.transferLoading && !force) return;
    state.transferLoading = true;
    try {
      const data = await api('/api/transfers');
      state.jobs = Array.isArray(data.jobs) ? data.jobs : [];
      renderTransfers();
    } catch (err) {
      // Polling errors are intentionally silent; the next tick will retry.
    } finally {
      state.transferLoading = false;
    }
  }

  function jobPercent(j) {
    if (j.status === 'done') return 100;
    if (!j.size || j.size <= 0) return 0;
    return Math.max(0, Math.min(100, Math.floor((j.done || 0) / j.size * 100)));
  }

  function renderTransfers() {
    const jobs = state.jobs || [];
    const activeJobs = jobs.filter((j) => j.status === 'running' || j.status === 'queued');
    const activeCount = activeJobs.length;
    const badge = $('transferBadge');
    badge.textContent = String(activeCount);
    badge.classList.toggle('hidden', activeCount === 0);
    $('transfersBtn').classList.toggle('pulse', activeCount > 0);

    const totalSpeed = jobs.filter((j) => j.status === 'running').reduce((a, j) => a + (j.speed || 0), 0);
    let summary = '暂无任务';
    if (jobs.length) {
      if (activeCount > 0) {
        const runningCount = jobs.filter((j) => j.status === 'running').length;
        summary = `${activeCount} 个进行中${runningCount ? ` · ${runningCount} 个传输中` : ' · 等待开始'}${totalSpeed > 0 ? ` · 共 ${fmtSpeed(totalSpeed)}` : ''}`;
      } else {
        const doneCount = jobs.filter((j) => j.status === 'done').length;
        const failedCount = jobs.filter((j) => j.status === 'error').length;
        summary = `已完成 ${doneCount} 项${failedCount ? ` · ${failedCount} 项失败` : ''}`;
      }
    }
    $('transferSummary').textContent = summary;

    const hasFinished = jobs.some((j) => !['running', 'queued'].includes(j.status));
    $('clearDoneBtn').disabled = !hasFinished;

    const list = $('transferList');
    if (!jobs.length) {
      list.innerHTML = `<div class="transfer-empty">${ICON.transferEmpty}<strong>还没有传输任务</strong><span>到“文件”页选择对方的文件并点击“下载”</span></div>`;
      return;
    }

    const order = { running: 0, queued: 1, error: 2, cancelled: 3, done: 4 };
    const sorted = jobs.slice().sort((a, b) => {
      const oa = order[a.status] == null ? 9 : order[a.status];
      const ob = order[b.status] == null ? 9 : order[b.status];
      if (oa !== ob) return oa - ob;
      if (oa <= 1) return (a.createdAt || 0) - (b.createdAt || 0);
      return (b.finishedAt || 0) - (a.finishedAt || 0);
    });

    const canOpenFolder = state.info && state.info.canOpenFolder;
    list.innerHTML = sorted.map((j) => {
      const pct = jobPercent(j);
      const status = j.status;
      const size = j.size || 0;
      const done = Math.min(j.done || 0, size || (j.done || 0));
      let pctText = pct + '%';
      let stats = '';
      let cls = status;
      let actions = '';
      let statusLine = '';
      let showBar = true;

      if (status === 'queued') {
        pctText = '等待';
        stats = `${fmtSize(size)} · 排队中`;
      } else if (status === 'running') {
        pctText = pct + '%';
        const speed = fmtSpeed(j.speed);
        const eta = fmtEta(j);
        stats = `${fmtSize(done)} / ${fmtSize(size)}${speed ? ` · ${speed}` : ' · 连接中…'}${eta ? ` · ${eta}` : ''}`;
        actions = `<button type="button" class="t-link danger" data-t-action="cancel" data-id="${esc(j.id)}">取消</button>`;
      } else if (status === 'done') {
        pctText = '100%';
        stats = `${fmtSize(size)} · 已完成`;
        showBar = false;
        statusLine = `<div class="t-status-line">${ICON.check}<span>已保存：${esc(j.localPath || '')}</span>${canOpenFolder ? '<button type="button" class="t-link" data-t-action="open-folder">打开文件夹</button>' : ''}</div>`;
      } else if (status === 'error') {
        pctText = size > 0 ? pct + '%' : '失败';
        stats = size > 0 ? `${fmtSize(done)} / ${fmtSize(size)}` : '下载失败';
        statusLine = `<div class="t-status-line error-text">${ICON.alert}<span>${esc(j.error || '下载失败')}<button type="button" class="t-link" data-t-action="retry" data-id="${esc(j.id)}">重试</button></span></div>`;
        actions = '';
      } else if (status === 'cancelled') {
        pctText = '已取消';
        stats = `${fmtSize(done)} / ${fmtSize(size)}`;
      }

      return `<article class="transfer-item ${esc(cls)}" data-job="${esc(j.id)}">
        <div class="t-top"><span class="t-name">${esc(j.name || '未命名文件')}</span><span class="t-pct">${esc(pctText)}</span></div>
        <div class="t-meta"><span>来自 ${esc(j.peerName || '对方设备')}</span><span>·</span><span>${esc(fmtSize(size))}</span></div>
        ${showBar ? `<div class="t-progress"><i style="width:${pct}%"></i></div>` : ''}
        <div class="t-bottom"><span class="t-stats">${esc(stats)}</span><span class="t-actions">${actions}</span></div>
        ${statusLine}
      </article>`;
    }).join('');
  }

  function openDrawer() {
    state.drawerOpen = true;
    $('transferDrawer').classList.add('open');
    $('transferDrawer').setAttribute('aria-hidden', 'false');
    $('drawerMask').classList.add('open');
    updateBodyLock();
    renderTransfers();
    loadTransfers(true);
  }

  function closeDrawer() {
    state.drawerOpen = false;
    $('transferDrawer').classList.remove('open');
    $('transferDrawer').setAttribute('aria-hidden', 'true');
    $('drawerMask').classList.remove('open');
    updateBodyLock();
  }

  // ---------- Shutdown (desktop only) ----------
  async function shutdownDesktop() {
    const ok = await showConfirm({
      title: '停止局域网传输服务？',
      desc: '停止后其它设备将无法连接这台设备，正在进行的传输会中断。下次使用时需要重新启动局域网传输。',
      confirmText: '停止服务',
      danger: true,
      icon: 'power',
    });
    if (!ok) return;
    try { await api('/api/shutdown', { body: {} }); } catch (err) { /* server may close connection immediately */ }
    state.shutdown = true;
    closeDrawer();
    window.clearInterval(state.stateTimer);
    window.clearInterval(state.transferTimer);
    window.clearInterval(state.threadTimer);
    const root = $('modalRoot');
    state.modal = null;
    root.innerHTML = `<div class="modal-card"><div class="modal-icon">${ICON.check}</div><h3>局域网传输已停止</h3><p>服务已经停止，现在可以关闭这个页面。下次使用请重新启动局域网传输。</p></div>`;
    root.classList.remove('hidden');
    updateBodyLock();
  }

  // ---------- 转发：文本 / 图片消息 ----------
  const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp']);
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

  function fmtClock(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const p = (x) => String(x).padStart(2, '0');
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    return sameDay ? hm : `${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}`;
  }

  function threadInfo(peerId) {
    return (state.threads || []).find((t) => t.peerId === peerId) || null;
  }

  function applyUnreadBadge() {
    const n = state.unreadTotal || 0;
    const text = n > 99 ? '99+' : String(n);
    ['msgTabBadge', 'msgRailBadge'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.textContent = text;
      el.classList.toggle('hidden', n <= 0);
    });
  }

  // 主题（外观）已统一由信息模块的「设置 → 外观」管理（日间 / 夜间 / 跟随系统 / 日落日出），
  // 通过 data-theme=light|dark 同时驱动主界面与信息模块两套样式。

  async function apiBlob(path) {
    let res;
    try {
      res = await fetch(BASE + path, { headers: { 'X-Local-Token': TOKEN }, cache: 'no-store' });
    } catch (err) {
      throw new Error('网络异常，图片加载失败');
    }
    if (!res.ok) throw new Error('图片加载失败');
    return URL.createObjectURL(await res.blob());
  }

  function releaseImageUrl(imageId) {
    const url = state.imageUrls.get(imageId);
    if (url) {
      try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
      state.imageUrls.delete(imageId);
    }
    state.imageFailed.delete(imageId);
  }

  async function loadThreads(force = false) {
    if (state.shutdown) return;
    if (state.threadsBusy && !force) return;
    state.threadsBusy = true;
    try {
      const data = await api('/api/messages/threads');
      state.threads = Array.isArray(data.threads) ? data.threads : [];
      state.unreadTotal = Number(data.unread) || 0;
      applyUnreadBadge();
      renderThreadList();
      // 会话已被解除配对后，清空当前会话
      if (state.view === 'messages' && state.activeThreadId && !threadInfo(state.activeThreadId)) {
        state.activeThreadId = null;
        state.chatMessages = [];
        state.chatPeer = null;
        state.chatLastKey = '';
        state.chatLoadedFor = null;
        renderChatShell();
        renderChatBody();
      } else if (state.activeThreadId) {
        const t = threadInfo(state.activeThreadId);
        if (t && state.chatPeer) {
          const changed = state.chatPeer.online !== !!t.online || state.chatPeer.name !== t.peerName;
          state.chatPeer.online = !!t.online;
          state.chatPeer.name = t.peerName;
          state.chatPeer.platform = t.platform;
          state.chatPeer.host = t.host;
          state.chatPeer.port = t.port;
          if (changed) renderChatShell();
        }
      }
    } catch (err) {
      // 轮询失败静默，下一轮自动重试
    } finally {
      state.threadsBusy = false;
    }
  }

  function renderThreadList() {
    const el = $('threadList');
    if (!el) return;
    const list = state.threads || [];
    if (!list.length) {
      el.innerHTML = `<div class="thread-empty"><span class="thread-empty-icon">${ICON.chat}</span><strong>还没有可转发的设备</strong><span class="muted small">先到“设备”页配对，然后就能在这里发送文字和图片。</span><button class="btn primary sm" type="button" data-thread-go="1">去配对设备</button></div>`;
      return;
    }
    el.innerHTML = list.map((t) => {
      const on = t.peerId === state.activeThreadId;
      const plat = t.platform || 'unknown';
      let preview = t.online ? '在线 · 可开始转发' : '离线 · 可查看历史';
      if (t.lastMessage) {
        const prefix = t.lastMessage.direction === 'out' ? '我：' : '';
        preview = prefix + (t.lastMessage.summary || '');
      }
      let time = '';
      if (t.updatedAt) {
        const d = new Date(t.updatedAt);
        const now = new Date();
        const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
        const p = (x) => String(x).padStart(2, '0');
        time = sameDay ? `${p(d.getHours())}:${p(d.getMinutes())}` : `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      }
      const unread = Number(t.unread) || 0;
      return `<button type="button" class="thread-item ${on ? 'active' : ''}" data-thread="${esc(t.peerId)}" title="${esc(t.peerName)}">
        <span class="thread-avatar ${esc(plat)}" aria-hidden="true">${platformSvg(plat)}<i class="status-dot ${t.online ? 'online' : ''}"></i></span>
        <span class="thread-main">
          <span class="thread-top"><span class="thread-name">${esc(t.peerName)}</span><span class="thread-time">${esc(time)}</span></span>
          <span class="thread-bottom"><span class="thread-preview">${esc(preview)}</span>${unread ? `<span class="thread-unread">${unread > 99 ? '99+' : unread}</span>` : ''}</span>
        </span>
      </button>`;
    }).join('');
    const goBtn = el.querySelector('[data-thread-go]');
    if (goBtn) goBtn.addEventListener('click', () => switchView('devices'));
  }

  function ensureActiveThread() {
    const threads = state.threads || [];
    if (state.activeThreadId && threads.some((t) => t.peerId === state.activeThreadId)) return;
    const first = threads.find((t) => t.online) || threads[0] || null;
    state.activeThreadId = first ? first.peerId : null;
    state.chatMessages = [];
    state.chatPeer = null;
    state.chatLastKey = '';
    state.chatLoadedFor = null;
    state.chatShouldStick = true;
  }

  async function openMessagesView() {
    if (!$('threadList')) return;
    state.mobileList = false;
    await loadThreads(true);
    ensureActiveThread();
    if (!state.activeThreadId) {
      renderChatShell();
      renderThreadList();
      return;
    }
    if (state.chatLoadedFor !== state.activeThreadId) {
      await selectThread(state.activeThreadId);
    } else {
      renderThreadList();
      await loadMessages(false);
    }
  }

  async function selectThread(peerId) {
    if (!peerId) return;
    if (state.activeThreadId !== peerId) clearPendingImage();
    state.activeThreadId = peerId;
    state.mobileList = false;
    const t = threadInfo(peerId);
    state.chatPeer = t ? { id: t.peerId, name: t.peerName, platform: t.platform, host: t.host, port: t.port, online: t.online } : state.chatPeer;
    state.chatMessages = [];
    state.chatLastKey = '';
    state.chatLoadedFor = peerId;
    state.chatShouldStick = true;
    renderThreadList();
    renderChatShell();
    renderChatBody();
    api('/api/messages/read', { body: { peerId } }).then(() => loadThreads(true)).catch(() => {});
    await loadMessages(true);
  }

  function renderChatShell() {
    const peerId = state.activeThreadId;
    const has = !!peerId;
    $('chatEmpty').classList.toggle('hidden', has);
    $('chatMain').classList.toggle('hidden', !has);
    const shell = document.querySelector('.msg-shell');
    if (shell) shell.classList.toggle('show-chat', has && !state.mobileList);
    if (!has) return;
    const peer = state.chatPeer || {};
    const t = threadInfo(peerId) || {};
    const name = peer.name || t.peerName || '对方设备';
    const plat = peer.platform || t.platform || 'unknown';
    const host = peer.host || t.host || '';
    const port = peer.port || t.port || 47890;
    const online = peer.online != null ? !!peer.online : !!t.online;
    const av = $('chatPeerAvatar');
    av.className = 'chat-avatar ' + esc(plat);
    av.innerHTML = platformSvg(plat);
    $('chatPeerName').textContent = name;
    $('chatPeerMeta').textContent = `${platformLabel(plat)}${host ? ` · ${host}:${port}` : ''}`;
    const pr = $('chatPresence');
    pr.classList.toggle('offline', !online);
    const dot = pr.querySelector('i');
    if (dot) dot.classList.toggle('online', online);
    const label = pr.querySelector('span');
    if (label) label.textContent = online ? '在线' : '离线';
    $('chatClearBtn').disabled = !(state.chatMessages || []).length;
  }

  function messageHtml(m, peerName) {
    const out = m.direction === 'out';
    const time = fmtClock(m.createdAt);
    const status = m.status || '';
    let inner = '';
    if (m.kind === 'image') {
      const img = m.image || {};
      const url = state.imageUrls.get(img.id);
      const failed = state.imageFailed.has(img.id);
      inner = `
        <button type="button" class="msg-image-btn" data-msg-action="preview" data-id="${esc(m.id)}" title="点击查看大图">
          ${url ? `<img class="msg-image" src="${url}" alt="${esc(img.name || '图片')}">` : (failed ? '<span class="msg-image-loading failed">图片加载失败</span>' : '<span class="msg-image-loading"><span class="spin dark"></span>图片加载中…</span>')}
        </button>
        <div class="msg-image-meta"><span class="msg-file-name">${esc(img.name || '图片')}</span><span>${esc(fmtSize(img.size))}</span></div>`;
    } else {
      inner = `<div class="msg-text">${esc(m.text || '')}</div>`;
    }
    let foot = `<span class="msg-time">${esc(time)}</span>`;
    if (out) {
      if (status === 'sending') foot += '<span class="msg-status sending">发送中…</span>';
      else if (status === 'delivered') foot += `<span class="msg-status ok">${ICON.check}已送达</span>`;
      else if (status === 'failed') foot += '<span class="msg-status fail">发送失败</span>';
    } else if (!m.read) {
      foot += '<span class="msg-status new">未读</span>';
    }
    let actions = '';
    if (m.kind === 'text') {
      actions += `<button type="button" class="msg-act" data-msg-action="copy" data-id="${esc(m.id)}" title="复制文字" aria-label="复制文字">${ICON.copy}</button>`;
    } else {
      actions += `<button type="button" class="msg-act" data-msg-action="save" data-id="${esc(m.id)}" title="保存图片" aria-label="保存图片">${ICON.download}</button>`;
    }
    if (out && status === 'failed') {
      actions += `<button type="button" class="msg-act retry" data-msg-action="retry" data-id="${esc(m.id)}" title="重新发送" aria-label="重新发送">${ICON.refresh}</button>`;
    }
    actions += `<button type="button" class="msg-act danger" data-msg-action="delete" data-id="${esc(m.id)}" title="删除" aria-label="删除">${ICON.trash}</button>`;
    return `<div class="msg-row ${out ? 'out' : 'in'}" data-msg="${esc(m.id)}">
      <div class="msg-bubble ${m.kind === 'image' ? 'image' : 'text'} ${out ? 'out' : 'in'} ${esc(status)}">
        ${!out ? `<div class="msg-sender">${esc(peerName)}</div>` : ''}
        ${inner}
        <div class="msg-foot">${foot}<span class="msg-acts">${actions}</span></div>
        ${out && status === 'failed' && m.error ? `<div class="msg-error">${esc(m.error)}</div>` : ''}
      </div>
    </div>`;
  }

  function renderChatBody() {
    const body = $('chatBody');
    if (!body) return;
    const peerId = state.activeThreadId;
    if (!peerId) { body.innerHTML = ''; return; }
    const msgs = state.chatMessages || [];
    if (!msgs.length) {
      body.innerHTML = `<div class="chat-blank"><span class="chat-blank-icon">${ICON.chat}</span><strong>还没有消息</strong><p class="muted small">发送一段文字或一张图片，对方会立即收到。</p></div>`;
      renderChatShell();
      return;
    }
    const peerName = (state.chatPeer && state.chatPeer.name) || (threadInfo(peerId) || {}).peerName || '对方设备';
    body.innerHTML = msgs.map((m) => messageHtml(m, peerName)).join('');
    ensureImageLoads();
    renderChatShell();
  }

  function scrollChatToBottom() {
    const el = $('chatBody');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function chatHasImage(imageId) {
    return (state.chatMessages || []).some((m) => m.kind === 'image' && m.image && m.image.id === imageId);
  }

  function ensureImageLoads() {
    for (const m of (state.chatMessages || [])) {
      if (m.kind !== 'image' || !m.image || !m.image.id) continue;
      const id = m.image.id;
      if (state.imageUrls.has(id) || state.imageLoading.has(id) || state.imageFailed.has(id)) continue;
      state.imageLoading.add(id);
      apiBlob('/api/messages/image/' + id).then((url) => {
        state.imageLoading.delete(id);
        if (!chatHasImage(id)) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } return; }
        state.imageUrls.set(id, url);
        // 控制缓存数量，避免长时间浏览占用内存
        while (state.imageUrls.size > 80) {
          const oldest = state.imageUrls.keys().next().value;
          const oldUrl = state.imageUrls.get(oldest);
          state.imageUrls.delete(oldest);
          try { URL.revokeObjectURL(oldUrl); } catch (e) { /* ignore */ }
        }
        if (chatHasImage(id)) {
          const bodyEl = $('chatBody');
          const stick = bodyEl ? (bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight < 140) : false;
          renderChatBody();
          if (stick) scrollChatToBottom();
        }
      }).catch(() => {
        state.imageLoading.delete(id);
        state.imageFailed.add(id);
        if (chatHasImage(id)) renderChatBody();
      });
    }
  }

  async function loadMessages(force = false) {
    const peerId = state.activeThreadId;
    if (!peerId) return;
    if (state.chatBusy && !force) return;
    state.chatBusy = true;
    try {
      const data = await api('/api/messages?peerId=' + encodeURIComponent(peerId) + (force ? '&read=1' : ''));
      if (peerId !== state.activeThreadId) return;
      const msgs = Array.isArray(data.messages) ? data.messages : [];
      if (data.peer) state.chatPeer = data.peer;
      const key = msgs.map((m) => `${m.id}:${m.status}`).join(',');
      if (force || key !== state.chatLastKey) {
        const bodyEl = $('chatBody');
        const near = bodyEl ? (bodyEl.scrollHeight - bodyEl.scrollTop - bodyEl.clientHeight < 110) : true;
        const grew = msgs.length > (state.chatMessages || []).length;
        const newestOut = msgs.length > 0 && msgs[msgs.length - 1].direction === 'out';
        if (state.chatLoadedFor !== peerId || !(state.chatMessages || []).length || near || (grew && newestOut)) {
          state.chatShouldStick = true;
        }
        state.chatLastKey = key;
        state.chatMessages = msgs;
        renderChatBody();
        if (state.chatShouldStick) { scrollChatToBottom(); state.chatShouldStick = false; }
      } else {
        renderChatShell();
      }
    } catch (err) {
      if (force) showToast(err.message || '读取消息失败', 'error', 2800);
    } finally {
      state.chatBusy = false;
    }
  }

  function focusMsgInput() {
    const ta = $('msgInput');
    if (ta) { try { ta.focus(); } catch (e) { /* ignore */ } }
  }

  function autoGrowInput() {
    const ta = $('msgInput');
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight || 42, 132) + 'px';
  }

  function clearPendingImage() {
    state.pendingImage = null;
    const input = $('imageFileInput');
    if (input) input.value = '';
    const box = $('composerAttach');
    if (box) box.classList.add('hidden');
    const thumb = $('attachThumb');
    if (thumb) thumb.removeAttribute('src');
    const ta = $('msgInput');
    if (ta) ta.placeholder = '输入文字，或粘贴图片…';
  }

  function setPendingImage(file) {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      showToast('仅支持 PNG、JPG、GIF、WebP、BMP 图片', 'error', 2800);
      return;
    }
    if (!file.size) {
      showToast('图片内容为空', 'error', 2400);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast('图片过大，单张不能超过 10 MB', 'error', 2800);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string' || reader.result.indexOf('data:image/') !== 0) {
        showToast('读取图片失败，请重试', 'error', 2600);
        return;
      }
      state.pendingImage = { dataUrl: reader.result, name: file.name || 'image', size: file.size, mime: file.type };
      $('attachThumb').src = reader.result;
      $('attachName').textContent = file.name || 'image';
      $('attachMeta').textContent = `${fmtSize(file.size)} · ${String(file.type || '').replace('image/', '').toUpperCase()}`;
      $('composerAttach').classList.remove('hidden');
      $('msgInput').placeholder = '可继续输入文字一并发送，或直接点“发送”…';
      showToast('图片已添加，点击“发送”即可转发', 'info', 1700);
      focusMsgInput();
    };
    reader.onerror = () => showToast('读取图片失败，请重试', 'error', 2600);
    reader.readAsDataURL(file);
  }

  async function sendMessageFlow() {
    const peerId = state.activeThreadId;
    if (!peerId || state.sendingMsg) return;
    if (!state.chatPeer && !threadInfo(peerId)) return;
    const input = $('msgInput');
    const text = input.value;
    const pending = state.pendingImage;
    if (!pending && !text.trim()) {
      showToast('请输入要发送的文字，或选择一张图片', 'info', 1800);
      focusMsgInput();
      return;
    }
    if (pending && (!ALLOWED_IMAGE_TYPES.has(pending.mime) || pending.size > MAX_IMAGE_BYTES)) {
      showToast('图片不符合要求（最多 10 MB，仅支持常见图片格式）', 'error', 2800);
      return;
    }
    state.sendingMsg = true;
    const btn = $('sendMsgBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>';
    let failedTip = '';
    try {
      state.chatShouldStick = true;
      if (pending) {
        const res = await api('/api/messages/send', { body: { peerId, kind: 'image', dataUrl: pending.dataUrl, name: pending.name } });
        clearPendingImage();
        if (res && res.message && res.message.status === 'failed') failedTip = '图片发送失败，可在消息上点击“重试”';
      }
      if (text.trim()) {
        const res = await api('/api/messages/send', { body: { peerId, kind: 'text', text } });
        input.value = '';
        autoGrowInput();
        if (res && res.message && res.message.status === 'failed') failedTip = failedTip || '文字发送失败，可在消息上点击“重试”';
      }
      showToast(failedTip || '已发送', failedTip ? 'error' : 'success', failedTip ? 3200 : 1500);
      await loadMessages(true);
      await loadThreads(true);
    } catch (err) {
      showToast(err.message || '发送失败，请重试', 'error', 3200);
    } finally {
      state.sendingMsg = false;
      btn.disabled = false;
      btn.textContent = '发送';
      focusMsgInput();
    }
  }

  async function saveMessageImage(m) {
    if (!m || !m.image) return;
    let url = state.imageUrls.get(m.image.id);
    if (!url) {
      try {
        url = await apiBlob('/api/messages/image/' + m.image.id);
        state.imageUrls.set(m.image.id, url);
      } catch (err) {
        showToast('图片尚未加载完成，请稍后再试', 'error', 2500);
        return;
      }
    }
    if (window.LTH && typeof window.LTH.saveImage === 'function') {
      window.LTH.saveImage(m.image.id, m.image.name || 'image');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = m.image.name || 'image';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('图片已开始保存', 'success', 1800);
  }

  async function openImagePreview(id) {
    const m = (state.chatMessages || []).find((x) => x.id === id);
    if (!m || m.kind !== 'image' || !m.image) return;
    if (state.modal) return;
    state.modal = { type: 'image', id, submitting: false };
    let url = state.imageUrls.get(m.image.id);
    if (!url) {
      try { url = await apiBlob('/api/messages/image/' + m.image.id); state.imageUrls.set(m.image.id, url); } catch (e) { url = ''; }
    }
    if (!state.modal || state.modal.type !== 'image' || state.modal.id !== id) return;
    const root = $('modalRoot');
    root.innerHTML = `<div class="modal-card image-modal" role="document">
      <div class="image-modal-head">
        <div class="image-modal-title"><strong>${esc(m.image.name || '图片')}</strong><span class="muted small">${esc(fmtSize(m.image.size))} · ${esc(fmtTime(m.createdAt))}</span></div>
        <button class="icon-btn subtle" type="button" data-modal="cancel" aria-label="关闭预览" title="关闭">${ICON.alert && '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'}</button>
      </div>
      <div class="image-modal-stage">${url ? `<img src="${url}" alt="${esc(m.image.name || '图片')}">` : '<span class="muted">图片加载失败</span>'}</div>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-modal="cancel">关闭</button>
        <button class="btn primary" type="button" data-msg-action="save" data-id="${esc(m.id)}">保存图片</button>
      </div>
    </div>`;
    root.classList.remove('hidden');
    updateBodyLock();
  }

  async function handleMessageAction(act) {
    const id = act.dataset.id;
    const action = act.dataset.msgAction;
    const m = (state.chatMessages || []).find((x) => x.id === id);
    if (!m) return;
    if (action === 'preview') { openImagePreview(id); return; }
    if (action === 'copy') { copyText(m.text || '', '文本'); return; }
    if (action === 'save') { saveMessageImage(m); return; }
    if (action === 'retry') {
      act.disabled = true;
      try {
        const res = await api('/api/messages/retry', { body: { id } });
        if (res && res.message && res.message.status === 'failed') {
          showToast('仍然发送失败：' + (res.message.error || '对方不在线'), 'error', 3200);
        } else {
          showToast('已重新发送', 'success', 1800);
        }
        state.chatShouldStick = true;
        await loadMessages(true);
        await loadThreads(true);
      } catch (err) {
        showToast(err.message || '重试失败', 'error', 3000);
      } finally {
        act.disabled = false;
      }
      return;
    }
    if (action === 'delete') {
      const ok = await showConfirm({
        title: '删除这条消息？',
        desc: m.kind === 'image' ? '删除后本机上的图片文件也会一并移除，对方设备上的记录不受影响。' : '删除后仅影响本机记录，对方设备上的记录不受影响。',
        confirmText: '删除',
        danger: true,
        icon: 'trash',
      });
      if (!ok) return;
      try {
        await api('/api/messages/delete', { body: { ids: [id] } });
        if (m.kind === 'image' && m.image) releaseImageUrl(m.image.id);
        await loadMessages(true);
        await loadThreads(true);
      } catch (err) {
        showToast(err.message || '删除失败', 'error', 2800);
      }
    }
  }

  // ---------- Event bindings ----------
  function bindEvents() {
    // Tabs & navigation
    document.querySelectorAll('.tab[data-view]').forEach((el) => {
      el.addEventListener('click', () => switchView(el.dataset.view));
    });
    $('goDevicesBtn').addEventListener('click', () => switchView('devices'));
    $('chatBackBtn').addEventListener('click', () => {
      state.mobileList = true;
      renderChatShell();
      renderThreadList();
    });
    $('transfersBtn').addEventListener('click', openDrawer);
    $('drawerClose').addEventListener('click', closeDrawer);
    $('drawerMask').addEventListener('click', closeDrawer);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (state.modal) {
        if (state.modal.type === 'confirm' || state.modal.type === 'image' || (state.modal.type === 'pair' && !state.modal.submitting)) closeModal(false);
      } else if (state.drawerOpen) {
        closeDrawer();
      }
    });

    $('modalRoot').addEventListener('mousedown', (e) => {
      if (e.target === $('modalRoot') && state.modal && !state.modal.submitting) closeModal(false);
    });

    $('modalRoot').addEventListener('click', (e) => {
      const cancelEl = e.target.closest('[data-modal="cancel"]');
      if (cancelEl && state.modal && state.modal.type === 'image') { closeModal(false); return; }
      const saveEl = e.target.closest('[data-msg-action="save"]');
      if (saveEl) {
        const msg = (state.chatMessages || []).find((m) => m.id === saveEl.dataset.id);
        if (msg) saveMessageImage(msg);
      }
    });

    // Device page
    $('pairedList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.peer;
      const peer = (state.info && state.info.peers || []).find((p) => p.id === id);
      if (!peer) return;
      if (btn.dataset.action === 'browse') {
        state.selectedPeerId = id;
        state.path = '/';
        state.listing = null;
        state.listingPeerId = null;
        state.listError = null;
        state.filter = '';
        $('fileFilter').value = '';
        activateView('files');
        renderPeerSwitch();
        renderFilesShell();
        loadListing(id, '/');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (btn.dataset.action === 'remove') {
        const ok = await showConfirm({
          title: '解除配对？',
          desc: `解除后，“${peer.name}”将无法浏览这台设备，这台设备也需要重新输入配对码才能访问对方。`,
          confirmText: '解除配对',
          danger: true,
          icon: 'trash',
        });
        if (!ok) return;
        try {
          await api('/api/peers/remove', { body: { id } });
          if (state.selectedPeerId === id) {
            state.selectedPeerId = null;
            state.listing = null;
            state.listingPeerId = null;
            state.listError = null;
            state.path = '/';
          }
          showToast(`已解除与「${peer.name}」的配对`, 'success', 2200);
          refreshState();
        } catch (err) {
          showToast(err.message || '解除配对失败', 'error', 3000);
        }
      }
    });

    $('nearbyList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="pair-nearby"]');
      if (!btn) return;
      const id = btn.dataset.peer;
      const peer = (state.info && state.info.discovered || []).find((p) => p.id === id);
      if (!peer) return;
      openPairModal({ id: peer.id, name: peer.name, platform: peer.platform, host: peer.host, port: peer.port, manual: false });
    });

    $('myAddresses').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-copy]');
      if (!chip) return;
      copyText(chip.dataset.copy, '局域网地址');
    });

    $('myWebLinks').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-copy]');
      if (!chip) return;
      copyText(chip.dataset.copy, '随机网址');
    });

    $('rotateWebBtn').addEventListener('click', async () => {
      const ok = await showConfirm({
        title: '重新生成随机网址？',
        desc: '旧网址会立即失效，正在用旧网址打开的页面将无法继续访问；已配对设备和文件传输不受影响。',
        confirmText: '重新生成',
      });
      if (!ok) return;
      try {
        const data = await api('/api/web-link/rotate', { body: {} });
        showToast('已生成新的随机网址', 'success', 2200);
        if (BASE && Array.isArray(data.webLinks) && data.webLinks.length) {
          const current = BASE;
          const nextLink = data.webLinks.find((u) => !u.includes(current.replace('/r/', ''))) || data.webLinks[0];
          window.location.href = nextLink;
          return;
        }
        await refreshState();
      } catch (err) {
        showToast(err.message || '生成新网址失败', 'error', 3000);
      }
    });

    $('refreshBtn').addEventListener('click', () => {
      refreshState();
      showToast('已刷新', 'info', 1400);
    });

    $('manualConnectBtn').addEventListener('click', () => {
      const hostInput = $('manualHost');
      const portInput = $('manualPort');
      let host = hostInput.value.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      let port = parseInt(portInput.value, 10) || 47890;
      if (/^[A-Za-z0-9._-]+:\d+$/.test(host)) {
        const idx = host.lastIndexOf(':');
        port = parseInt(host.slice(idx + 1), 10) || port;
        host = host.slice(0, idx);
      }
      if (!host) {
        showToast('请输入对方设备的 IP 地址', 'error', 2500);
        hostInput.focus();
        return;
      }
      if (!(port >= 1 && port <= 65535)) {
        showToast('端口号必须在 1–65535 之间', 'error', 2500);
        portInput.focus();
        return;
      }
      hostInput.value = host;
      portInput.value = String(port);
      openPairModal({ name: host, platform: 'unknown', host, port, manual: true });
    });
    $('manualHost').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('manualConnectBtn').click(); });
    $('manualPort').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('manualConnectBtn').click(); });

    $('openSaveBtn').addEventListener('click', async () => {
      try {
        await api('/api/open-folder', { body: {} });
      } catch (err) {
        showToast(err.message || '无法打开保存目录', 'error', 3000);
      }
    });

    $('shutdownBtn').addEventListener('click', shutdownDesktop);

    // Files page
    $('peerSwitch').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-peer-switch]');
      if (!chip) return;
      const id = chip.dataset.peerSwitch;
      if (!id || id === state.selectedPeerId) return;
      state.selectedPeerId = id;
      state.path = '/';
      state.listing = null;
      state.listingPeerId = null;
      state.listError = null;
      state.filter = '';
      $('fileFilter').value = '';
      loadListing(id, '/');
    });

    $('crumbs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-crumb]');
      if (!btn || btn.classList.contains('current') || state.loadingList) return;
      loadListing(state.selectedPeerId, btn.dataset.crumb);
    });

    $('backBtn').addEventListener('click', () => {
      if (state.loadingList || !state.listing || state.listing.parent == null) return;
      loadListing(state.selectedPeerId, state.listing.parent);
    });

    $('reloadBtn').addEventListener('click', () => {
      if (!state.selectedPeerId || state.loadingList) return;
      loadListing(state.selectedPeerId, state.path || '/');
    });

    $('fileFilter').addEventListener('input', (e) => {
      state.filter = e.target.value || '';
      renderFileList();
    });

    $('fileList').addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.dataset.action;
        if (action === 'download') {
          const row = actionEl.closest('.file-row');
          if (!row) return;
          startDownload(state.listingPeerId || state.selectedPeerId, row.dataset.path, row.dataset.name, Number(row.dataset.size) || 0, actionEl);
        } else if (action === 'retry-list') {
          loadListing(state.listingPeerId || state.selectedPeerId, state.path || '/');
        } else if (action === 'go-devices') {
          switchView('devices');
        }
        return;
      }
      const row = e.target.closest('.file-row.dir');
      if (row && !state.loadingList) {
        loadListing(state.listingPeerId || state.selectedPeerId, row.dataset.path);
      }
    });

    $('fileList').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.file-row.dir');
      if (!row || e.target.closest('button')) return;
      e.preventDefault();
      if (!state.loadingList) loadListing(state.listingPeerId || state.selectedPeerId, row.dataset.path);
    });

    // Transfers drawer
    $('transferList').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-t-action]');
      if (!btn) return;
      const action = btn.dataset.tAction;
      const id = btn.dataset.id;
      if (action === 'cancel') {
        btn.disabled = true;
        try {
          await api('/api/transfers/cancel', { body: { id } });
          showToast('已取消下载', 'info', 1600);
          loadTransfers(true);
        } catch (err) {
          btn.disabled = false;
          showToast(err.message || '取消失败', 'error', 2800);
        }
      } else if (action === 'retry') {
        const job = (state.jobs || []).find((j) => j.id === id);
        if (!job) return;
        btn.disabled = true;
        try {
          await api('/api/pull', { body: { peerId: job.peerId, path: job.remotePath, name: job.name, size: job.size || 0 } });
          showToast(`已重新加入下载「${job.name}」`, 'success', 2000);
          loadTransfers(true);
        } catch (err) {
          btn.disabled = false;
          showToast(err.message || '重试失败', 'error', 2800);
        }
      } else if (action === 'open-folder') {
        try {
          await api('/api/open-folder', { body: {} });
        } catch (err) {
          showToast(err.message || '无法打开保存目录', 'error', 2800);
        }
      }
    });

    $('clearDoneBtn').addEventListener('click', async () => {
      try {
        await api('/api/transfers/clear', { body: {} });
        loadTransfers(true);
      } catch (err) {
        showToast(err.message || '清除失败', 'error', 2800);
      }
    });

    // 转发页（文本 / 图片）
    $('threadList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-thread]');
      if (!btn) return;
      const id = btn.dataset.thread;
      if (!id) return;
      if (id === state.activeThreadId && state.chatLoadedFor === id) return;
      selectThread(id);
    });

    $('threadsRefreshBtn').addEventListener('click', async () => {
      await loadThreads(true);
      if (state.activeThreadId) await loadMessages(true);
      showToast('已刷新会话', 'info', 1300);
    });

    $('msgGoDevicesBtn').addEventListener('click', () => switchView('devices'));

    $('chatBody').addEventListener('click', async (e) => {
      const act = e.target.closest('[data-msg-action]');
      if (!act) return;
      await handleMessageAction(act);
    });

    $('pickImageBtn').addEventListener('click', () => $('imageFileInput').click());
    $('imageFileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) setPendingImage(f);
    });
    $('attachRemoveBtn').addEventListener('click', () => clearPendingImage());

    $('sendMsgBtn').addEventListener('click', () => sendMessageFlow());
    $('msgInput').addEventListener('input', autoGrowInput);
    $('msgInput').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      sendMessageFlow();
    });
    $('msgInput').addEventListener('paste', (e) => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (const it of items) {
        if (it.kind === 'file' && it.type && it.type.indexOf('image/') === 0) {
          const file = it.getAsFile();
          if (file) { e.preventDefault(); setPendingImage(file); }
          break;
        }
      }
    });

    $('chatClearBtn').addEventListener('click', async () => {
      const peerId = state.activeThreadId;
      if (!peerId) return;
      const name = (state.chatPeer && state.chatPeer.name) || '对方设备';
      const ok = await showConfirm({
        title: '清空这个会话？',
        desc: `将删除本机上与「${name}」往来的全部文字和图片记录，对方设备上的记录不受影响。`,
        confirmText: '清空会话',
        danger: true,
        icon: 'trash',
      });
      if (!ok) return;
      try {
        await api('/api/messages/clear', { body: { peerId } });
        for (const m of state.chatMessages) {
          if (m.kind === 'image' && m.image) releaseImageUrl(m.image.id);
        }
        showToast('会话已清空', 'success', 1800);
        state.chatShouldStick = true;
        await loadMessages(true);
        await loadThreads(true);
      } catch (err) {
        showToast(err.message || '清空失败', 'error', 2800);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !state.shutdown) {
        refreshState();
        loadTransfers(true);
        loadThreads(true);
        if (state.view === 'messages' && state.activeThreadId) loadMessages(false);
      }
    });
  }

  // ---------- Init ----------
  function init() {
    bindEvents();
    bindNavKeyboard();
    activateView(state.view);
    window.addEventListener('resize', refreshNavPillLater);
    if (window.ResizeObserver) {
      const dock = $('dock');
      if (dock) {
        const ro = new ResizeObserver(refreshNavPillLater);
        ro.observe(dock);
        dock.querySelectorAll('.dock-tab').forEach((el) => ro.observe(el));
      }
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshNavPillLater);
    renderDevicesSkeleton();
    refreshState();
    loadTransfers(true);
    loadThreads(true);
    state.stateTimer = window.setInterval(() => {
      if (!state.shutdown && !document.hidden) refreshState();
    }, 2500);
    state.transferTimer = window.setInterval(() => {
      if (!state.shutdown && !document.hidden) loadTransfers();
    }, 500);
    state.threadTimer = window.setInterval(() => {
      if (state.shutdown || document.hidden) return;
      loadThreads();
      if (state.view === 'messages' && state.activeThreadId) loadMessages(false);
    }, 1300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 安卓壳与信息模块共用：当前视图 / 切换视图
  window.__lthView = function () { return state.view; };
  window.__lthGo = function (view) { switchView(view); };
  // 安卓壳：系统返回键与系统深浅色变化
  window.__lthBack = function () {
    if (typeof window.__ihBack === 'function' && window.__ihBack()) return true;
    if (state.modal) { if (!state.modal.submitting) closeModal(false); return true; }
    if (state.drawerOpen) { closeDrawer(); return true; }
    if (state.view !== 'devices') { switchView('devices'); return true; }
    return false;
  };
  window.__lthSystemTheme = function () {
    if (typeof window.__sysThemeChanged === 'function') window.__sysThemeChanged();
  };
})();