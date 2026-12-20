'use strict';

const dgram = require('dgram');
const os = require('os');
const { isValidPeerId, isValidPort, cleanDeviceName, sanitizePlatform } = require('./util');

const REQUEST = 'FLASHLINK_DISCOVER_V1';
const ANNOUNCE_PREFIX = 'FLASHLINK_ANNOUNCE_V1 ';
const ANNOUNCE_INTERVAL = 3000;

/** 局域网自动发现（兼容原版 FlashLink 的 UDP 广播协议） */
class Discovery {
  constructor({ port, deviceId, deviceName, platform, listenPort, onDiscovered }) {
    this.port = port;
    this.deviceId = deviceId;
    this.deviceName = deviceName;
    this.platform = platform;
    this.listenPort = listenPort;
    this.onDiscovered = onDiscovered;
    this.socket = null;
    this.timer = null;
    this.running = false;
  }

  announcePayload() {
    return Buffer.from(ANNOUNCE_PREFIX + JSON.stringify({
      v: 1, id: this.deviceId, name: this.deviceName, platform: this.platform, port: this.listenPort,
    }), 'utf8');
  }

  broadcastTargets() {
    const set = new Set(['255.255.255.255', '127.0.0.1']);
    try {
      const ifs = os.networkInterfaces();
      for (const name of Object.keys(ifs)) {
        for (const info of ifs[name] || []) {
          if (info.family === 'IPv4' && !info.internal && info.netmask) {
            const ip = info.address.split('.').map(Number);
            const mask = info.netmask.split('.').map(Number);
            const bcast = ip.map((n, i) => ((n & mask[i]) | (~mask[i] & 255)) & 255).join('.');
            set.add(bcast);
          }
        }
      }
    } catch (e) { /* ignore */ }
    return Array.from(set);
  }

  send(sock, buf, address, port) {
    try { sock.send(buf, port, address, () => {}); } catch (e) { /* ignore */ }
  }

  sendDiscovery() {
    const sock = this.socket;
    if (!sock) return;
    const req = Buffer.from(REQUEST, 'utf8');
    const ann = this.announcePayload();
    for (const target of this.broadcastTargets()) {
      this.send(sock, req, target, this.port);
      this.send(sock, ann, target, this.port);
    }
  }

  handleMessage(msg, rinfo) {
    const text = msg.toString('utf8').trim();
    if (!text) return;
    if (text === REQUEST) {
      this.send(this.socket, this.announcePayload(), rinfo.address, rinfo.port);
      return;
    }
    if (text.startsWith(ANNOUNCE_PREFIX)) {
      let data;
      try { data = JSON.parse(text.slice(ANNOUNCE_PREFIX.length)); } catch (e) { return; }
      if (!data || data.v !== 1) return;
      if (!isValidPeerId(data.id) || data.id === this.deviceId) return;
      if (!isValidPort(data.port)) return;
      const host = rinfo && rinfo.address;
      if (!host) return;
      this.onDiscovered({
        id: data.id,
        name: cleanDeviceName(data.name, '未命名设备'),
        platform: sanitizePlatform(data.platform),
        host,
        port: data.port,
        lastSeen: Date.now(),
      });
    }
  }

  start() {
    if (this.running) return;
    try {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      this.socket = socket;
      socket.on('error', (err) => {
        // 端口占用等错误只记录，不影响主服务
        console.warn('[发现] UDP 套接字异常：' + err.message);
        try { socket.close(); } catch (e) { /* ignore */ }
        if (this.socket === socket) this.socket = null;
      });
      socket.on('message', (msg, rinfo) => {
        try { this.handleMessage(msg, rinfo); } catch (e) { /* ignore */ }
      });
      socket.bind(this.port, () => {
        try { socket.setBroadcast(true); } catch (e) { /* ignore */ }
        this.running = true;
        this.sendDiscovery();
        this.timer = setInterval(() => this.sendDiscovery(), ANNOUNCE_INTERVAL);
        if (this.timer.unref) this.timer.unref();
      });
    } catch (e) {
      console.warn('[发现] 启动失败：' + e.message);
    }
  }

  stop() {
    this.running = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.socket) {
      const s = this.socket;
      this.socket = null;
      try { s.close(); } catch (e) { /* ignore */ }
    }
  }
}

module.exports = { Discovery, REQUEST, ANNOUNCE_PREFIX };
