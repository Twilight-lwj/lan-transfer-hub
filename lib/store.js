'use strict';

const fs = require('fs');
const path = require('path');
const { constantTimeEquals, IMAGE_TYPES } = require('./util');

function readJson(file, fallback) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data == null ? fallback : data;
  } catch (e) {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  try { fs.chmodSync(tmp, 0o600); } catch (e) { /* ignore */ }
  fs.renameSync(tmp, file);
}

const MAX_MESSAGES_PER_PEER = 500;

class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.peersFile = path.join(dataDir, 'peers.json');
    this.messagesFile = path.join(dataDir, 'messages.json');
    this.peers = readJson(this.peersFile, []);
    if (!Array.isArray(this.peers)) this.peers = [];
    this.messages = readJson(this.messagesFile, []);
    if (!Array.isArray(this.messages)) this.messages = [];
    for (const p of this.peers) {
      p.online = false;
      p.lastSeen = p.lastSeen || 0;
    }
  }

  savePeers() {
    writeJsonAtomic(this.peersFile, this.peers.map((p) => ({
      id: p.id, name: p.name, platform: p.platform, host: p.host, port: p.port,
      inboundToken: p.inboundToken, outboundToken: p.outboundToken,
      pairedAt: p.pairedAt, lastSeen: p.lastSeen || 0,
    })));
  }

  saveMessages() {
    writeJsonAtomic(this.messagesFile, this.messages);
  }

  // ---------- Peers ----------
  listPeers() { return this.peers.slice(); }

  getPeer(id) { return this.peers.find((p) => p.id === id) || null; }

  findByInboundToken(token) {
    if (!token) return null;
    let found = null;
    for (const p of this.peers) {
      if (p.inboundToken && constantTimeEquals(p.inboundToken, token)) found = p;
    }
    return found;
  }

  upsertPeer(peer) {
    const idx = this.peers.findIndex((p) => p.id === peer.id);
    if (idx >= 0) {
      Object.assign(this.peers[idx], peer);
    } else {
      this.peers.push(peer);
    }
    this.savePeers();
    return this.getPeer(peer.id);
  }

  removePeer(id) {
    const idx = this.peers.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    this.peers.splice(idx, 1);
    this.savePeers();
    return true;
  }

  setPeerPresence(id, online, host) {
    const p = this.getPeer(id);
    if (!p) return;
    p.online = !!online;
    if (online) {
      p.lastSeen = Date.now();
      if (host) p.host = host;
    }
  }

  // ---------- Messages ----------
  addMessage(msg) {
    this.messages.push(msg);
    this._trimPeer(msg.peerId);
    this.saveMessages();
    return msg;
  }

  _trimPeer(peerId) {
    const mine = this.messages.filter((m) => m.peerId === peerId);
    if (mine.length <= MAX_MESSAGES_PER_PEER) return;
    const drop = new Set(mine.slice(0, mine.length - MAX_MESSAGES_PER_PEER).map((m) => m.id));
    this.messages = this.messages.filter((m) => !drop.has(m.id));
  }

  getMessage(id) { return this.messages.find((m) => m.id === id) || null; }

  listMessages(peerId) {
    return this.messages.filter((m) => m.peerId === peerId).sort((a, b) => (a.createdAt - b.createdAt) || (a.seq - b.seq));
  }

  updateMessage(id, patch) {
    const m = this.getMessage(id);
    if (!m) return null;
    Object.assign(m, patch);
    this.saveMessages();
    return m;
  }

  markRead(peerId) {
    let changed = false;
    for (const m of this.messages) {
      if (m.peerId === peerId && m.direction === 'in' && !m.read) { m.read = true; changed = true; }
    }
    if (changed) this.saveMessages();
    return changed;
  }

  removeMessages(ids) {
    const set = new Set(ids);
    const removed = this.messages.filter((m) => set.has(m.id));
    if (!removed.length) return [];
    this.messages = this.messages.filter((m) => !set.has(m.id));
    this.saveMessages();
    return removed;
  }

  clearMessages(peerId) {
    const removed = this.messages.filter((m) => m.peerId === peerId);
    if (!removed.length) return [];
    this.messages = this.messages.filter((m) => m.peerId !== peerId);
    this.saveMessages();
    return removed;
  }

  unreadCount() {
    let n = 0;
    for (const m of this.messages) if (m.direction === 'in' && !m.read) n++;
    return n;
  }

  imageFile(imageId, mime) {
    const ext = IMAGE_TYPES[mime] || 'bin';
    return path.join(this.dataDir, 'uploads', `${imageId}.${ext}`);
  }
}

module.exports = { Store, MAX_MESSAGES_PER_PEER };
