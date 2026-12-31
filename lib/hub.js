'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { Discovery } = require('./discovery');
const { httpJson } = require('./http-client');
const U = require('./util');

const DISCOVERY_FRESH_MS = 15000;
const PAIR_MAX_FAILS = 5;
const PAIR_LOCK_MS = 60 * 1000;
const PAIR_FAIL_WINDOW_MS = 10 * 60 * 1000;

class Hub {
  constructor({ config, store, platform, version }) {
    this.cfg = config;
    this.store = store;
    this.platform = platform;
    this.version = version;
    this.startedAt = Date.now();
    this.discovered = new Map(); // id -> {id,name,platform,host,port,lastSeen}
    this.probeState = new Map(); // id -> {fails, inFlight}
    this.pairRates = new Map(); // ip -> {fails, lastFailAt, lockUntil}
    this.sharedRootReal = (() => {
      try { return fs.realpathSync(this.cfg.sharedRoot); } catch (e) { return this.cfg.sharedRoot; }
    })();
    this.lanAddresses = U.lanAddresses();
    this.discovery = null;
    this.timer = null;
    this.stopped = false;
  }

  start() {
    if (this.cfg.options.discovery) {
      this.discovery = new Discovery({
        port: this.cfg.discoPort,
        deviceId: this.cfg.deviceId,
        deviceName: this.cfg.deviceName,
        platform: this.platform,
        listenPort: this.cfg.port,
        onDiscovered: (d) => this.onDiscovered(d),
      });
      this.discovery.start();
    }
    this.timer = setInterval(() => this.probePeers(), 4000);
    if (this.timer.unref) this.timer.unref();
    // 启动后立即探测一次
    setTimeout(() => this.probePeers(), 300);
  }

  stop() {
    this.stopped = true;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.discovery) this.discovery.stop();
  }

  // ---------- 地址 / 链接 ----------
  isLocalAddress(addr) {
    if (!addr) return false;
    let a = String(addr);
    if (a.startsWith('::ffff:')) a = a.slice(7);
    if (U.isLoopbackAddress(a)) return true;
    const addrs = U.lanAddresses();
    return addrs.includes(a);
  }

  webLinks() {
    const token = this.cfg.webToken;
    return U.lanAddresses().map((ip) => `http://${ip}:${this.cfg.port}/r/${token}/`);
  }

  rotateWebToken() {
    this.cfg.rotateWebToken();
    return this.webLinks();
  }

  // ---------- 发现 ----------
  onDiscovered(d) {
    if (this.stopped || d.id === this.cfg.deviceId) return;
    this.discovered.set(d.id, d);
    this.lanAddresses = U.lanAddresses();
  }

  // ---------- 在线探测 ----------
  async probePeers() {
    if (this.stopped) return;
    const peers = this.store.listPeers();
    await Promise.all(peers.map((p) => this.probePeer(p)));
  }

  async probePeer(p) {
    const st = this.probeState.get(p.id) || { fails: 0, inFlight: false };
    if (st.inFlight || this.stopped) return;
    st.inFlight = true;
    this.probeState.set(p.id, st);
    try {
      const { status, data } = await httpJson(`http://${hostForUrl(p.host)}:${p.port}/peer/ping`, {
        headers: { Authorization: 'Bearer ' + p.outboundToken },
        timeout: 1800,
      });
      const ok = status === 200 && data && data.ok === true;
      if (ok) {
        st.fails = 0;
        this.store.setPeerPresence(p.id, true, p.host);
      } else if (status === 401) {
        st.fails = 0;
        this.store.setPeerPresence(p.id, false);
      } else {
        st.fails++;
        if (st.fails >= 2) this.store.setPeerPresence(p.id, false);
      }
    } catch (e) {
      st.fails++;
      if (st.fails >= 2) this.store.setPeerPresence(p.id, false);
    } finally {
      st.inFlight = false;
    }
  }

  // ---------- 视图 ----------
  sortPeers(views) {
    return views.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      const c = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      return c !== 0 ? c : a.name.localeCompare(b.name);
    });
  }

  peerView(p) {
    return {
      id: p.id,
      name: p.name,
      platform: p.platform,
      host: p.host,
      port: p.port,
      paired: true,
      online: !!p.online,
      lastSeen: p.lastSeen || p.pairedAt || 0,
    };
  }

  stateResponse() {
    const now = Date.now();
    const peers = this.sortPeers(this.store.listPeers().map((p) => this.peerView(p)));
    const pairedIds = new Set(peers.map((p) => p.id));
    const nearby = [];
    for (const d of this.discovered.values()) {
      if (pairedIds.has(d.id) || d.id === this.cfg.deviceId) continue;
      if (now - d.lastSeen > DISCOVERY_FRESH_MS) continue;
      nearby.push({
        id: d.id, name: d.name, platform: d.platform, host: d.host, port: d.port,
        paired: false, online: true, lastSeen: d.lastSeen,
      });
    }
    nearby.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

    return {
      device: this.cfg.deviceInfo(),
      pairingCode: this.cfg.pairingCode,
      port: this.cfg.port,
      addresses: U.lanAddresses(),
      webLinks: this.webLinks(),
      downloadDir: this.cfg.downloadDir,
      shareDir: this.cfg.sharedRoot,
      peers,
      discovered: nearby,
      allFilesAccess: true,
      canShutdown: !!this.cfg.options.allowShutdown,
      canOpenFolder: true,
      canExportApk: false,
      unread: this.store.unreadCount(),
      serverTime: now,
    };
  }

  // ---------- 配对 ----------
  peerHostFromRequest(req) {
    let ip = (req.socket && req.socket.remoteAddress) || '';
    if (ip.startsWith('::ffff:')) ip = ip.slice(7);
    return ip;
  }

  pairRateCheck(ip) {
    const r = this.pairRates.get(ip);
    if (!r) return 0;
    const now = Date.now();
    if (r.lockUntil && r.lockUntil > now) return Math.ceil((r.lockUntil - now) / 1000);
    if (r.lastFailAt && now - r.lastFailAt > PAIR_FAIL_WINDOW_MS) { this.pairRates.delete(ip); return 0; }
    return 0;
  }

  pairRateFail(ip) {
    const now = Date.now();
    const r = this.pairRates.get(ip) || { fails: 0, lastFailAt: 0, lockUntil: 0 };
    if (r.lastFailAt && now - r.lastFailAt > PAIR_FAIL_WINDOW_MS) r.fails = 0;
    r.fails++;
    r.lastFailAt = now;
    if (r.fails >= PAIR_MAX_FAILS) { r.lockUntil = now + PAIR_LOCK_MS; r.fails = 0; }
    this.pairRates.set(ip, r);
    // 清理过期记录，防止无限增长
    if (this.pairRates.size > 2000) {
      for (const [k, v] of this.pairRates) {
        if (now - (v.lastFailAt || 0) > PAIR_FAIL_WINDOW_MS && (!v.lockUntil || v.lockUntil < now)) this.pairRates.delete(k);
      }
    }
  }

  pairRateClear(ip) { this.pairRates.delete(ip); }

  /** 入站配对：对端输入了本机配对码 */
  async handlePeerPair(req, res, ip) {
    if (req.method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
    const wait = this.pairRateCheck(ip);
    if (wait > 0) return U.sendError(res, 429, 'LOCKED', '配对码错误次数过多，请稍后再试', { 'Retry-After': String(wait) });
    let body;
    try { body = await U.readJsonBody(req, 64 * 1024); } catch (e) { return U.sendError(res, e.status || 400, e.code || 'BAD_REQUEST', e.message); }
    const code = String(body.code == null ? '' : body.code).trim();
    const reverseToken = String(body.reverseToken || '');
    const listenPort = Number(body.listenPort);
    const client = body.client && typeof body.client === 'object' ? body.client : {};
    const clientId = String(client.id || '');
    if (!U.isValidPeerId(clientId) || !U.isValidToken(reverseToken) || !U.isValidPort(listenPort) || !/^\d{6}$/.test(code)) {
      return U.sendError(res, 400, 'BAD_REQUEST', '配对请求参数无效');
    }
    if (!U.constantTimeEquals(code, this.cfg.pairingCode)) {
      this.pairRateFail(ip);
      return U.sendError(res, 401, 'CODE', '配对码错误');
    }
    this.pairRateClear(ip);
    const name = U.cleanDeviceName(client.name, '未命名设备');
    const platform = U.sanitizePlatform(client.platform);
    const inboundToken = U.randomHex(32); // 对端访问我时使用的令牌
    const now = Date.now();
    this.store.upsertPeer({
      id: clientId, name, platform, host: ip, port: listenPort,
      inboundToken, outboundToken: reverseToken, pairedAt: now, lastSeen: now, online: true,
    });
    this.discovered.set(clientId, { id: clientId, name, platform, host: ip, port: listenPort, lastSeen: now });
    this.probeState.set(clientId, { fails: 0, inFlight: false });
    U.sendJson(res, 200, { token: inboundToken, device: this.cfg.deviceInfo(), port: this.cfg.port });
  }

  /** 主动配对：向对方设备提交配对码 */
  async pairRemote(hostRaw, portRaw, codeRaw) {
    let host = String(hostRaw == null ? '' : hostRaw).trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    let port = Number(portRaw) || 47890;
    if (/^[A-Za-z0-9._-]+:\d+$/.test(host)) {
      const idx = host.lastIndexOf(':');
      port = Number(host.slice(idx + 1)) || port;
      host = host.slice(0, idx);
    }
    if (!host || host.length > 255 || !/^[A-Za-z0-9.\-:\[\]]+$/.test(host)) setBad('请输入正确的对方 IP 地址');
    if (!U.isValidPort(port)) setBad('端口号必须在 1–65535 之间');
    const code = String(codeRaw == null ? '' : codeRaw).trim();
    if (!/^\d{6}$/.test(code)) setBad('请输入 6 位数字配对码');

    const selfHosts = new Set(['127.0.0.1', 'localhost', '::1', ...U.lanAddresses()]);
    if (selfHosts.has(host.toLowerCase()) && port === this.cfg.port) setBad('不能与本机配对，请输入对方设备的地址');

    const reverseToken = U.randomHex(32); // 对端访问我时使用的令牌
    let resp;
    try {
      resp = await httpJson(`http://${hostForUrl(host)}:${port}/peer/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, reverseToken, listenPort: this.cfg.port, client: this.cfg.deviceInfo() }),
        timeout: 6000,
      });
    } catch (e) {
      throw new U.HttpError(502, 'OFFLINE', '无法连接对方设备，请确认 IP、端口且对方已启动局域网传输');
    }
    const data = resp.data || {};
    if (resp.status !== 200) {
      if (data.code === 'CODE') throw new U.HttpError(401, 'CODE', '配对码错误，请核对对方屏幕上的 6 位数字');
      if (data.code === 'LOCKED') throw new U.HttpError(429, 'LOCKED', data.error || '配对码错误次数过多，请稍后再试');
      throw new U.HttpError(resp.status >= 400 ? resp.status : 400, data.code || 'PAIR_FAILED', data.error || '配对失败，请重试');
    }
    const dev = data.device || {};
    if (!U.isValidPeerId(dev.id) || !U.isValidToken(data.token)) {
      throw new U.HttpError(502, 'PAIR_FAILED', '对方返回的配对信息无效');
    }
    if (dev.id === this.cfg.deviceId) throw new U.HttpError(400, 'BAD_REQUEST', '不能与本机配对');
    const now = Date.now();
    const peer = {
      id: dev.id,
      name: U.cleanDeviceName(dev.name, '未命名设备'),
      platform: U.sanitizePlatform(dev.platform),
      host,
      port: Number(data.port) || port,
      // 对端访问我时使用 reverseToken；我访问对端时使用对方返回的 token
      inboundToken: reverseToken,
      outboundToken: String(data.token),
      pairedAt: now,
      lastSeen: now,
      online: true,
    };
    this.store.upsertPeer(peer);
    this.discovered.set(peer.id, { id: peer.id, name: peer.name, platform: peer.platform, host: peer.host, port: peer.port, lastSeen: now });
    this.probeState.set(peer.id, { fails: 0, inFlight: false });
    return this.peerView(peer);
  }

  // ---------- 对端接口 ----------
  bearer(req) {
    const h = String((req.headers && req.headers.authorization) || '');
    const m = /^Bearer\s+([a-f0-9]+)$/i.exec(h.trim());
    return m ? m[1] : '';
  }

  handlePeer(req, res, pathname, query) {
    if (pathname === '/pair') {
      return this.handlePeerPair(req, res, this.peerHostFromRequest(req)).catch((e) => {
        if (!res.writableEnded) U.sendError(res, e.status || 500, e.code || 'INTERNAL', e.status ? e.message : '服务器内部错误');
      });
    }
    const token = this.bearer(req);
    if (!token) return U.sendError(res, 401, 'AUTH', '需要配对令牌');
    const peer = this.store.findByInboundToken(token);
    if (!peer) return U.sendError(res, 401, 'AUTH', '配对已失效，请重新配对');
    this.store.setPeerPresence(peer.id, true, peer.host);

    const route = () => {
      if (pathname === '/ping') {
        if (req.method !== 'GET') return U.sendError(res, 405, '', 'method not allowed');
        return U.sendJson(res, 200, { ok: true, device: this.cfg.deviceInfo() });
      }
      if (pathname === '/list') {
        if (req.method !== 'GET') return U.sendError(res, 405, '', 'method not allowed');
        return this.handlePeerList(req, res, query);
      }
      if (pathname === '/download') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return U.sendError(res, 405, '', 'method not allowed');
        return this.handlePeerDownload(req, res, query);
      }
      if (pathname === '/messages') {
        if (req.method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
        if (typeof this.onPeerMessage === 'function') return this.onPeerMessage(req, res, peer);
        return U.sendError(res, 404, '', '接口不存在');
      }
      return U.sendError(res, 404, '', '接口不存在');
    };
    try {
      const r = route();
      if (r && typeof r.catch === 'function') r.catch((e) => this.handleRouteError(res, e));
    } catch (e) {
      this.handleRouteError(res, e);
    }
  }

  handleRouteError(res, e) {
    if (res.writableEnded) return;
    if (e instanceof U.HttpError) return U.sendError(res, e.status, e.code, e.message, e.headers);
    console.error('[错误]', e && e.message);
    U.sendError(res, 500, 'INTERNAL', '服务器内部错误');
  }

  handlePeerList(req, res, query) {
    let vpath;
    try { vpath = U.normalizeVirtualPath(query.get('path')); } catch (e) { return U.sendError(res, 400, 'BAD_PATH', '路径无效'); }
    let real;
    try { real = U.resolveInRoot(this.sharedRootReal, vpath); } catch (e) { return U.sendError(res, e.status, e.code, e.message); }
    let st;
    try { st = fs.statSync(real.real); } catch (e) { return U.sendError(res, 404, 'NOT_FOUND', '文件或文件夹不存在'); }
    if (!st.isDirectory()) return U.sendError(res, 400, 'NOT_DIR', '这不是一个文件夹');

    let names;
    try { names = fs.readdirSync(real.real); } catch (e) { return U.sendError(res, 403, 'DENIED', '没有权限读取该文件夹'); }

    const entries = [];
    for (const name of names) {
      if (!name || name.includes('\u0000')) continue;
      let info;
      try { info = fs.lstatSync(path.join(real.real, name)); } catch (e) { continue; }
      // 符号链接可能逃逸出共享目录，直接隐藏
      if (info.isSymbolicLink()) continue;
      const isDir = info.isDirectory();
      entries.push({ name, path: U.virtualJoin(vpath, name), isDir, size: isDir ? 0 : info.size, modTime: isDir ? 0 : Math.round(info.mtimeMs) });
    }
    entries.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
    });
    U.sendJson(res, 200, { path: vpath, parent: U.virtualParent(vpath), entries });
  }

  handlePeerDownload(req, res, query) {
    let vpath;
    try { vpath = U.normalizeVirtualPath(query.get('path')); } catch (e) { return U.sendError(res, 400, 'BAD_PATH', '路径无效'); }
    let real;
    try { real = U.resolveInRoot(this.sharedRootReal, vpath); } catch (e) { return U.sendError(res, e.status, e.code, e.message); }
    let st;
    try { st = fs.statSync(real.real); } catch (e) { return U.sendError(res, 404, 'NOT_FOUND', '文件或文件夹不存在'); }
    if (!st.isFile()) return U.sendError(res, 400, 'NOT_FILE', '只能下载文件');
    const size = st.size;
    const name = path.basename(real.real);
    const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'download';
    const baseHeaders = {
      'Content-Type': 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    };

    let range = null;
    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const parsed = parseRangeHeader(rangeHeader, size);
      if (parsed === 'unsatisfiable') {
        return U.sendError(res, 416, 'RANGE', '请求范围无效', Object.assign({ 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' }, U.securityHeaders()));
      }
      if (parsed) range = parsed;
    }

    const start = range ? range.start : 0;
    const end = range ? range.end : Math.max(0, size - 1);
    const length = size === 0 ? 0 : end - start + 1;
    const headers = Object.assign({}, baseHeaders, {
      'Content-Length': length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD' || size === 0) return res.end();
    const stream = fs.createReadStream(real.real, { start, end });
    stream.on('error', () => { try { res.destroy(); } catch (e) { /* ignore */ } });
    req.on('close', () => { try { stream.destroy(); } catch (e) { /* ignore */ } });
    stream.pipe(res);
  }

  // ---------- 本地 API 辅助 ----------
  requirePeer(peerId) {
    const peer = this.store.getPeer(String(peerId || ''));
    if (!peer) throw new U.HttpError(404, 'NO_PEER', '设备不存在，请先配对');
    return peer;
  }

  async remoteList(peerId, pathRaw) {
    const peer = this.requirePeer(peerId);
    let vpath;
    try { vpath = U.normalizeVirtualPath(pathRaw); } catch (e) { throw new U.HttpError(400, 'BAD_PATH', '路径无效'); }
    let resp;
    try {
      resp = await httpJson(`http://${hostForUrl(peer.host)}:${peer.port}/peer/list?path=${encodeURIComponent(vpath)}`, {
        headers: { Authorization: 'Bearer ' + peer.outboundToken },
        timeout: 8000,
      });
    } catch (e) {
      this.store.setPeerPresence(peer.id, false);
      throw new U.HttpError(502, 'OFFLINE', '无法连接对方设备，请确认对方在线且在同一局域网');
    }
    const data = resp.data || {};
    if (resp.status !== 200) {
      if (resp.status === 401) throw new U.HttpError(401, 'AUTH', '配对已失效，请重新配对');
      throw new U.HttpError(resp.status >= 400 ? resp.status : 502, data.code || 'REMOTE_ERROR', data.error || '读取对方文件失败');
    }
    if (!Array.isArray(data.entries)) data.entries = [];
    return data;
  }

  async sendPeerMessage(peer, payload) {
    let resp;
    try {
      resp = await httpJson(`http://${hostForUrl(peer.host)}:${peer.port}/peer/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + peer.outboundToken },
        body: JSON.stringify(payload),
        timeout: 25000,
      });
    } catch (e) {
      this.store.setPeerPresence(peer.id, false);
      throw new U.HttpError(502, 'OFFLINE', '发送失败：无法连接对方设备');
    }
    const data = resp.data || {};
    if (resp.status !== 200) {
      if (resp.status === 401) throw new U.HttpError(401, 'AUTH', '配对已失效，请重新配对');
      throw new U.HttpError(resp.status >= 400 ? resp.status : 502, data.code || 'SEND_FAILED', data.error || '对方拒绝接收');
    }
    return data;
  }
}

function setBad(msg) { throw new U.HttpError(400, 'BAD_REQUEST', msg); }

function hostForUrl(host) {
  return String(host).includes(':') && !String(host).startsWith('[') ? `[${host}]` : String(host);
}

/** 解析单个 Range 头；返回 {start,end} / 'unsatisfiable' / null（忽略） */
function parseRangeHeader(header, size) {
  if (typeof header !== 'string') return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, a, b] = m;
  if (a === '' && b === '') return null;
  let start, end;
  if (a === '') {
    const suffix = Number(b);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return 'unsatisfiable';
    if (size === 0) return 'unsatisfiable';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === '' ? size - 1 : Number(b);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    if (start >= size) return 'unsatisfiable';
    if (end < start) return null;
    end = Math.min(end, size - 1);
  }
  return { start, end };
}

module.exports = { Hub, parseRangeHeader, hostForUrl };
