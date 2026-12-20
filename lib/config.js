'use strict';

const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { randomHex, cleanDeviceName } = require('./util');

const APP_VERSION = '2.0.0';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const eq = key.indexOf('=');
    if (eq >= 0) {
      out[key.slice(0, eq)] = key.slice(eq + 1);
    } else {
      const next = argv[i + 1];
      if (next == null || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    }
  }
  return out;
}

function intOr(v, fallback) {
  const n = parseInt(v, 10);
  return Number.isInteger(n) ? n : fallback;
}

function loadConfig(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const env = process.env;
  const home = os.homedir();

  const port = intOr(args.port || env.LTH_PORT, 47890);
  const discoPort = intOr(args['disco-port'] || env.LTH_DISCO_PORT, 47891);
  const host = String(args.host || env.LTH_HOST || '0.0.0.0');
  const dataDir = path.resolve(String(args.data || env.LTH_DATA || path.join(home, '.lan-transfer-hub')));
  const shareDir = path.resolve(String(args.share || args.root || env.LTH_SHARE || path.join(home, 'LanTransferHub-Share')));
  const downloadDir = path.resolve(String(args.downloads || env.LTH_DOWNLOADS || path.join(home, 'LanTransferHub-Downloads')));
  const name = cleanDeviceName(String(args.name || env.LTH_NAME || os.hostname() || '我的设备'), '我的设备');
  const concurrency = Math.max(1, Math.min(8, intOr(args.concurrency || env.LTH_CONCURRENCY, 2)));
  const discovery = !(args['no-discovery'] === true || env.LTH_NO_DISCOVERY === '1');
  const allowShutdown = !(args['no-shutdown'] === true || env.LTH_NO_SHUTDOWN === '1');

  return { port, discoPort, host, dataDir, shareDir, downloadDir, name, concurrency, discovery, allowShutdown };
}

class ConfigStore {
  constructor(options, platform) {
    this.options = options;
    this.platform = platform;
    this.file = path.join(options.dataDir, 'config.json');
    fs.mkdirSync(options.dataDir, { recursive: true });
    fs.mkdirSync(options.shareDir, { recursive: true });
    fs.mkdirSync(options.downloadDir, { recursive: true });

    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch (e) { saved = {}; }

    this.deviceId = /^[a-f0-9]{32}$/.test(saved.deviceId || '') ? saved.deviceId : randomHex(16);
    this.pairingCode = /^\d{6}$/.test(saved.pairingCode || '') ? saved.pairingCode : String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    this.localToken = /^[a-f0-9]{32,128}$/.test(saved.localToken || '') ? saved.localToken : randomHex(32);
    this.webToken = /^[a-f0-9]{32,128}$/.test(saved.webToken || '') ? saved.webToken : randomHex(24);
    this.deviceName = cleanDeviceName(options.name || saved.deviceName || os.hostname(), '我的设备');

    this.port = options.port;
    this.discoPort = options.discoPort;
    this.sharedRoot = options.shareDir;
    this.downloadDir = options.downloadDir;
    this.uploadsDir = path.join(options.dataDir, 'uploads');
    fs.mkdirSync(this.uploadsDir, { recursive: true });

    this.save();
  }

  save() {
    const data = {
      deviceId: this.deviceId,
      pairingCode: this.pairingCode,
      localToken: this.localToken,
      webToken: this.webToken,
      deviceName: this.deviceName,
    };
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    try { fs.chmodSync(tmp, 0o600); } catch (e) { /* ignore */ }
    fs.renameSync(tmp, this.file);
  }

  rotateWebToken() {
    this.webToken = randomHex(24);
    this.save();
    return this.webToken;
  }

  rotatePairingCode() {
    this.pairingCode = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    this.save();
    return this.pairingCode;
  }

  deviceInfo() {
    return {
      id: this.deviceId,
      name: this.deviceName,
      platform: this.platform,
      version: APP_VERSION,
      app: 'lan-transfer-hub',
      capabilities: ['files', 'text', 'image'],
    };
  }
}

module.exports = { loadConfig, ConfigStore, APP_VERSION };
