'use strict';

const fs = require('fs');
const path = require('path');
const U = require('./util');

const MAX_TEXT_CHARS = 20000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PEER_BODY = 20 * 1024 * 1024;

function summarize(m) {
  if (!m) return null;
  if (m.kind === 'image') return `[图片] ${m.image && m.image.name ? m.image.name : ''}`.trim();
  const t = String(m.text || '').replace(/\s+/g, ' ').trim();
  return t.length > 60 ? t.slice(0, 60) + '…' : t;
}

class MessagesService {
  constructor({ config, store, hub }) {
    this.cfg = config;
    this.store = store;
    this.hub = hub;
    this.hub.onPeerMessage = (req, res, peer) => this.handleInbound(req, res, peer).catch((e) => {
      if (res.writableEnded) return;
      if (e instanceof U.HttpError) return U.sendError(res, e.status, e.code, e.message);
      console.error('[消息]', e && e.message);
      U.sendError(res, 500, 'INTERNAL', '服务器内部错误');
    });
  }

  // ---------- 校验 ----------
  parseText(text) {
    if (typeof text !== 'string') throw new U.HttpError(400, 'BAD_REQUEST', '文本内容不能为空');
    const t = text.replace(/\r\n/g, '\n');
    if (!t.trim()) throw new U.HttpError(400, 'BAD_REQUEST', '文本内容不能为空');
    if (Array.from(t).length > MAX_TEXT_CHARS) throw new U.HttpError(413, 'TOO_LARGE', `文本过长（最多 ${MAX_TEXT_CHARS} 字）`);
    return t;
  }

  /** 支持 dataURL 或 {data, mime}（data 为纯 base64） */
  decodeImage(dataUrl, rawMime) {
    let mime = '';
    let b64 = '';
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
      const m = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
      if (!m) throw new U.HttpError(400, 'BAD_IMAGE', '图片数据格式无效');
      mime = m[1].toLowerCase();
      b64 = m[2];
    } else if (typeof dataUrl === 'string') {
      mime = String(rawMime || '').toLowerCase();
      b64 = dataUrl;
    } else {
      throw new U.HttpError(400, 'BAD_IMAGE', '图片数据格式无效');
    }
    if (!U.IMAGE_TYPES[mime]) throw new U.HttpError(400, 'BAD_IMAGE', '仅支持 PNG、JPG、GIF、WebP、BMP 图片');
    // base64 体积预估，避免先分配超大内存
    if (b64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 1024) throw new U.HttpError(413, 'TOO_LARGE', '图片过大（最多 10 MB）');
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length) throw new U.HttpError(400, 'BAD_IMAGE', '图片内容为空');
    if (buf.length > MAX_IMAGE_BYTES) throw new U.HttpError(413, 'TOO_LARGE', '图片过大（最多 10 MB）');
    const sniffed = U.sniffImage(buf);
    if (!sniffed) throw new U.HttpError(400, 'BAD_IMAGE', '文件不是受支持的图片');
    return { buf, mime: sniffed };
  }

  saveImage(buf, mime, name) {
    const imageId = U.randomId(12);
    const file = this.store.imageFile(imageId, mime);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
    return { id: imageId, name: U.safeFileName(name || ('image.' + U.IMAGE_TYPES[mime]), 'image.' + U.IMAGE_TYPES[mime]), size: buf.length, mime };
  }

  removeImageFiles(msgs) {
    for (const m of msgs) {
      if (m.kind === 'image' && m.image && m.image.id && m.image.mime) {
        const f = this.store.imageFile(m.image.id, m.image.mime);
        try { fs.unlinkSync(f); } catch (e) { /* 文件可能已不存在 */ }
      }
    }
  }

  // ---------- 入站 ----------
  async handleInbound(req, res, peer) {
    let body;
    try { body = await U.readJsonBody(req, MAX_PEER_BODY); } catch (e) { return U.sendError(res, e.status || 400, e.code || 'BAD_REQUEST', e.message); }
    const kind = body.kind === 'image' ? 'image' : (body.kind === 'text' ? 'text' : '');
    if (!kind) return U.sendError(res, 400, 'BAD_REQUEST', '不支持的消息类型');
    const now = Date.now();
    let msg;
    if (kind === 'text') {
      let text;
      try { text = this.parseText(body.text); } catch (e) { return U.sendError(res, e.status, e.code, e.message); }
      msg = {
        id: U.randomId(8), kind: 'text', peerId: peer.id, peerName: peer.name, direction: 'in',
        text, status: 'received', createdAt: now, seq: now, read: false,
      };
    } else {
      const img = body.image || {};
      let decoded;
      try { decoded = this.decodeImage(img.dataUrl != null ? img.dataUrl : img.data, img.mime); } catch (e) { return U.sendError(res, e.status, e.code, e.message); }
      const saved = this.saveImage(decoded.buf, decoded.mime, img.name);
      msg = {
        id: U.randomId(8), kind: 'image', peerId: peer.id, peerName: peer.name, direction: 'in',
        image: saved, status: 'received', createdAt: now, seq: now, read: false,
      };
    }
    msg.seq = now;
    this.store.addMessage(msg);
    // 回执中带回对方看到的会话标识，便于排查
    U.sendJson(res, 200, { ok: true, id: msg.id, createdAt: msg.createdAt });
  }

  // ---------- 出站 ----------
  async sendLocal(peerId, payload) {
    const peer = this.store.getPeer(String(peerId || ''));
    if (!peer) throw new U.HttpError(404, 'NO_PEER', '设备不存在，请先配对');
    const kind = payload.kind === 'image' ? 'image' : (payload.kind === 'text' ? 'text' : '');
    if (!kind) throw new U.HttpError(400, 'BAD_REQUEST', '不支持的消息类型');
    const now = Date.now();
    let msg;
    let sendBody;
    if (kind === 'text') {
      const text = this.parseText(payload.text);
      msg = {
        id: U.randomId(8), kind: 'text', peerId: peer.id, peerName: peer.name, direction: 'out',
        text, status: 'sending', createdAt: now, seq: now, read: true,
      };
      sendBody = { kind: 'text', text };
    } else {
      const decoded = this.decodeImage(payload.dataUrl, payload.mime);
      const saved = this.saveImage(decoded.buf, decoded.mime, payload.name);
      msg = {
        id: U.randomId(8), kind: 'image', peerId: peer.id, peerName: peer.name, direction: 'out',
        image: saved, status: 'sending', createdAt: now, seq: now, read: true,
      };
      sendBody = { kind: 'image', image: { data: decoded.buf.toString('base64'), mime: decoded.mime, name: saved.name } };
    }
    this.store.addMessage(msg);
    return this.deliver(peer, msg, sendBody);
  }

  async deliver(peer, msg, sendBody) {
    try {
      await this.hub.sendPeerMessage(peer, sendBody);
      this.store.updateMessage(msg.id, { status: 'delivered' });
    } catch (e) {
      // 会话还在本地保留（失败可重试），不会丢内容
      this.store.updateMessage(msg.id, { status: 'failed', error: e.message || '发送失败' });
    }
    const updated = this.store.getMessage(msg.id);
    return updated || msg;
  }

  async retry(id) {
    const msg = this.store.getMessage(String(id || ''));
    if (!msg) throw new U.HttpError(404, 'NOT_FOUND', '消息不存在');
    if (msg.direction !== 'out' || msg.status !== 'failed') throw new U.HttpError(400, 'BAD_REQUEST', '这条消息无需重试');
    const peer = this.store.getPeer(msg.peerId);
    if (!peer) throw new U.HttpError(404, 'NO_PEER', '设备已解除配对，无法重试');
    let sendBody;
    if (msg.kind === 'text') {
      sendBody = { kind: 'text', text: msg.text };
    } else {
      const file = this.store.imageFile(msg.image.id, msg.image.mime);
      let buf;
      try { buf = fs.readFileSync(file); } catch (e) { throw new U.HttpError(404, 'NOT_FOUND', '图片文件已不存在'); }
      sendBody = { kind: 'image', image: { data: buf.toString('base64'), mime: msg.image.mime, name: msg.image.name } };
    }
    this.store.updateMessage(msg.id, { status: 'sending', error: '' });
    return this.deliver(peer, msg, sendBody);
  }

  // ---------- 查询 ----------
  threads() {
    const now = Date.now();
    const byPeer = new Map();
    for (const p of this.store.listPeers()) {
      byPeer.set(p.id, { peerId: p.id, peerName: p.name, platform: p.platform, host: p.host, port: p.port, online: !!p.online, lastSeen: p.lastSeen || 0, unread: 0, lastMessage: null, updatedAt: 0, paired: true });
    }
    for (const m of this.store.messages) {
      let t = byPeer.get(m.peerId);
      if (!t) {
        t = { peerId: m.peerId, peerName: m.peerName, platform: 'unknown', host: '', port: 0, online: false, lastSeen: 0, unread: 0, lastMessage: null, updatedAt: 0, paired: false };
        byPeer.set(m.peerId, t);
      }
      if (m.createdAt >= t.updatedAt) {
        t.updatedAt = m.createdAt;
        t.lastMessage = { id: m.id, kind: m.kind, direction: m.direction, status: m.status, summary: summarize(m), createdAt: m.createdAt };
      }
      if (m.direction === 'in' && !m.read) t.unread++;
    }
    const list = Array.from(byPeer.values());
    list.sort((a, b) => {
      if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.peerName.localeCompare(b.peerName, 'zh-CN');
    });
    return { threads: list, unread: this.store.unreadCount(), serverTime: now };
  }

  listForPeer(peerId) {
    const peer = this.store.getPeer(peerId);
    return {
      peer: peer ? this.hub.peerView(peer) : null,
      messages: this.store.listMessages(peerId),
      unread: this.store.unreadCount(),
    };
  }

  // ---------- 本地路由 ----------
  async handleLocal(req, res, pathname, query) {
    const method = req.method;
    if (pathname === '/api/messages/threads' && method === 'GET') {
      return U.sendJson(res, 200, this.threads());
    }
    if (pathname === '/api/messages' && method === 'GET') {
      const peerId = String(query.get('peerId') || '');
      if (!peerId) throw new U.HttpError(400, 'BAD_REQUEST', '缺少 peerId');
      // 打开会话即视为已读，避免频繁轮询反复写盘
      if (query.get('read') === '1') this.store.markRead(peerId);
      return U.sendJson(res, 200, this.listForPeer(peerId));
    }
    if (pathname === '/api/messages/send' && method === 'POST') {
      const body = await U.readJsonBody(req, MAX_PEER_BODY + 1024 * 1024);
      const msg = await this.sendLocal(body.peerId, body);
      return U.sendJson(res, 200, { message: msg });
    }
    if (pathname === '/api/messages/retry' && method === 'POST') {
      const body = await U.readJsonBody(req, 64 * 1024);
      const msg = await this.retry(body.id);
      return U.sendJson(res, 200, { message: msg });
    }
    if (pathname === '/api/messages/read' && method === 'POST') {
      const body = await U.readJsonBody(req, 64 * 1024);
      this.store.markRead(String(body.peerId || ''));
      return U.sendJson(res, 200, { ok: true, unread: this.store.unreadCount() });
    }
    if (pathname === '/api/messages/delete' && method === 'POST') {
      const body = await U.readJsonBody(req, 256 * 1024);
      const ids = Array.isArray(body.ids) ? body.ids.map(String).slice(0, 500) : [];
      const removed = this.store.removeMessages(ids);
      this.removeImageFiles(removed);
      return U.sendJson(res, 200, { ok: true, removed: removed.length, unread: this.store.unreadCount() });
    }
    if (pathname === '/api/messages/clear' && method === 'POST') {
      const body = await U.readJsonBody(req, 64 * 1024);
      const peerId = String(body.peerId || '');
      if (!peerId) throw new U.HttpError(400, 'BAD_REQUEST', '缺少 peerId');
      const removed = this.store.clearMessages(peerId);
      this.removeImageFiles(removed);
      return U.sendJson(res, 200, { ok: true, removed: removed.length, unread: this.store.unreadCount() });
    }
    const imageMatch = /^\/api\/messages\/image\/([a-f0-9]{8,32})$/.exec(pathname);
    if (imageMatch && method === 'GET') {
      if (!this.findImage(imageMatch[1])) throw new U.HttpError(404, 'NOT_FOUND', '图片不存在');
      return this.serveImage(res, imageMatch[1]);
    }
    throw new U.HttpError(404, 'NOT_FOUND', '接口不存在');
  }

  findImage(imageId) {
    for (const m of this.store.messages) {
      if (m.kind === 'image' && m.image && m.image.id === imageId) return m.image;
    }
    return null;
  }

  serveImage(res, imageId) {
    const img = this.findImage(imageId);
    if (!img) return U.sendError(res, 404, 'NOT_FOUND', '图片不存在');
    const file = this.store.imageFile(img.id, img.mime);
    let st;
    try { st = fs.statSync(file); } catch (e) { return U.sendError(res, 404, 'NOT_FOUND', '图片文件不存在'); }
    res.writeHead(200, {
      'Content-Type': img.mime,
      'Content-Length': st.size,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(img.name)}`,
    });
    const stream = fs.createReadStream(file);
    stream.on('error', () => { try { res.destroy(); } catch (e) { /* ignore */ } });
    stream.pipe(res);
  }
}

module.exports = { MessagesService, MAX_IMAGE_BYTES, MAX_TEXT_CHARS, summarize };
