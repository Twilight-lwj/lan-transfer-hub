'use strict';

const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, code, message, headers) {
    super(message || '请求失败');
    this.status = status;
    this.code = code || '';
    this.headers = headers || null;
  }
}

function randomHex(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomId(bytes = 8) {
  return crypto.randomBytes(bytes).toString('hex');
}

function constantTimeEquals(a, b) {
  const sa = Buffer.from(String(a == null ? '' : a), 'utf8');
  const sb = Buffer.from(String(b == null ? '' : b), 'utf8');
  if (sa.length !== sb.length) {
    // 仍然做一次比较，减少时间差信息泄露
    crypto.timingSafeEqual(sa, sa);
    return false;
  }
  return crypto.timingSafeEqual(sa, sb);
}

function isValidPeerId(id) {
  return typeof id === 'string' && /^[a-f0-9]{16,64}$/.test(id);
}

function isValidToken(t) {
  return typeof t === 'string' && /^[a-f0-9]{32,128}$/.test(t);
}

function isValidPort(p) {
  return Number.isInteger(p) && p >= 1 && p <= 65535;
}

function cleanDeviceName(name, fallback = '未命名设备') {
  let s = typeof name === 'string' ? name : '';
  // 去除控制字符与首尾空白
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  // 按字符截断，避免截断代理对
  const chars = Array.from(s);
  if (chars.length > 32) s = chars.slice(0, 32).join('');
  return s || fallback;
}

const PLATFORMS = new Set(['windows', 'android', 'linux', 'mac', 'unknown']);

function sanitizePlatform(p) {
  return PLATFORMS.has(p) ? p : 'unknown';
}

function detectPlatform() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'mac';
  if (process.env.ANDROID_ROOT || process.env.ANDROID_DATA || /android/i.test(os.release())) return 'android';
  return 'linux';
}

function lanAddresses() {
  const out = [];
  try {
    const ifs = os.networkInterfaces();
    for (const name of Object.keys(ifs)) {
      for (const info of ifs[name] || []) {
        const fam = typeof info.family === 'string' ? info.family : (info.family === 4 ? 'IPv4' : 'IPv6');
        if (fam === 'IPv4' && !info.internal && info.address) out.push(info.address);
      }
    }
  } catch (e) { /* ignore */ }
  return Array.from(new Set(out));
}

function isLoopbackAddress(addr) {
  if (!addr) return false;
  let a = String(addr);
  if (a.startsWith('::ffff:')) a = a.slice(7);
  return a === '127.0.0.1' || a === '::1' || a.startsWith('127.');
}

/** 规范化虚拟路径：以 / 开头，禁止 .. 和控制字符 */
function normalizeVirtualPath(input) {
  if (input == null || input === '') return '/';
  if (typeof input !== 'string') throw new HttpError(400, 'BAD_PATH', '路径无效');
  if (input.length > 1024) throw new HttpError(400, 'BAD_PATH', '路径过长');
  if (input.includes('\u0000')) throw new HttpError(400, 'BAD_PATH', '路径无效');
  const raw = input.replace(/\\/g, '/');
  const parts = raw.split('/');
  const segs = [];
  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') throw new HttpError(400, 'BAD_PATH', '路径无效');
    segs.push(seg);
  }
  return '/' + segs.join('/');
}

function virtualParent(vpath) {
  const segs = vpath.split('/').filter(Boolean);
  if (!segs.length) return null;
  segs.pop();
  return segs.length ? '/' + segs.join('/') : '/';
}

function virtualJoin(vpath, name) {
  return vpath === '/' ? '/' + name : vpath + '/' + name;
}

/** 把虚拟路径解析到共享根目录内的真实路径（防路径穿越 / 符号链接逃逸） */
function resolveInRoot(rootReal, vpath) {
  const segs = vpath.split('/').filter(Boolean);
  const target = path.resolve(rootReal, ...segs);
  const rel = path.relative(rootReal, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new HttpError(403, 'DENIED', '没有权限访问该路径');
  }
  let real;
  try {
    real = fs.realpathSync(target);
  } catch (e) {
    if (e && (e.code === 'ENOENT' || e.code === 'ENOTDIR')) throw new HttpError(404, 'NOT_FOUND', '文件或文件夹不存在');
    throw new HttpError(403, 'DENIED', '没有权限访问该路径');
  }
  const relReal = path.relative(rootReal, real);
  if (relReal.startsWith('..') || path.isAbsolute(relReal)) {
    throw new HttpError(403, 'DENIED', '没有权限访问该路径');
  }
  return { real, rel: relReal };
}

function fmtSize(n) {
  n = Number(n) || 0;
  if (n < 1024) return Math.round(n) + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n;
  for (let i = 0; i < units.length; i++) {
    v /= 1024;
    if (v < 1024 || i === units.length - 1) return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + ' ' + units[i];
  }
  return n + ' B';
}

function safeFileName(name, fallback = 'download.bin') {
  let s = String(name == null ? '' : name).replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/]/g, '_').trim();
  // 去掉 Windows 保留名尾部的点与空格
  s = s.replace(/[. ]+$/g, '');
  if (!s || s === '.' || s === '..') s = fallback;
  // 按字节数截断（保留扩展名）
  const buf = Buffer.from(s, 'utf8');
  if (buf.length > 180) {
    const ext = path.extname(s).slice(0, 16);
    let base = s.slice(0, Math.max(1, s.length - ext.length));
    while (Buffer.byteLength(base + ext, 'utf8') > 180) base = base.slice(0, -1);
    s = base + ext;
  }
  return s;
}

function readJsonBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, 'TOO_LARGE', '请求内容过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const obj = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(obj && typeof obj === 'object' ? obj : {});
      } catch (e) {
        reject(new HttpError(400, 'BAD_REQUEST', '请求格式错误'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'BAD_REQUEST', '请求读取失败')));
  });
}

function sendJson(res, status, obj, headers) {
  if (res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
  }, headers || {}));
  res.end(body);
}

function sendError(res, status, code, message, headers) {
  const obj = { error: message || '' };
  if (code) obj.code = code;
  sendJson(res, status, obj, headers);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8', headers) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, Object.assign({
    'Content-Type': contentType,
    'Content-Length': body.length,
  }, headers || {}));
  res.end(body);
}

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
  };
}

const IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
};

function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 6).toString('latin1') === 'GIF87a' || buf.slice(0, 6).toString('latin1') === 'GIF89a') return 'image/gif';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';
  return null;
}

function contentTypeForFile(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  const map = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
    '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  };
  return map[ext] || 'application/octet-stream';
}

module.exports = {
  HttpError, randomHex, randomId, constantTimeEquals, isValidPeerId, isValidToken, isValidPort,
  cleanDeviceName, sanitizePlatform, detectPlatform, lanAddresses, isLoopbackAddress,
  normalizeVirtualPath, virtualParent, virtualJoin, resolveInRoot, fmtSize, safeFileName,
  readJsonBody, sendJson, sendError, sendText, securityHeaders, IMAGE_TYPES, sniffImage, contentTypeForFile,
};
