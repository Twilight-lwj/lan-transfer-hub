'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { loadConfig, ConfigStore, APP_VERSION } = require('./lib/config');
const { Store } = require('./lib/store');
const { Hub } = require('./lib/hub');
const { TransferManager } = require('./lib/transfers');
const { MessagesService } = require('./lib/messages');
const U = require('./lib/util');

const PUBLIC_DIR = path.join(__dirname, 'public');
const ASSETS = {
  'app.js': 'text/javascript; charset=utf-8',
  'info.js': 'text/javascript; charset=utf-8',
  'tokens.css': 'text/css; charset=utf-8',
  'styles.css': 'text/css; charset=utf-8',
  'info.css': 'text/css; charset=utf-8',
  'fonts/outfit/Outfit-Regular.ttf': 'font/ttf',
  'fonts/outfit/Outfit-Bold.ttf': 'font/ttf',
  'fonts/nunito/Nunito-Regular.ttf': 'font/ttf',
  'fonts/nunito/Nunito-Bold.ttf': 'font/ttf',
  'fonts/wenyuan/WenYuanRound.woff2': 'font/woff2',
  'fonts/maple/MapleMono.woff2': 'font/woff2',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

function serveAsset(res, name, head) {
  if (!Object.prototype.hasOwnProperty.call(ASSETS, name)) return U.sendError(res, 404, 'NOT_FOUND', '资源不存在');
  let buf;
  try { buf = fs.readFileSync(path.join(PUBLIC_DIR, 'assets', name)); } catch (e) {
    return U.sendError(res, 404, 'NOT_FOUND', '资源不存在');
  }
  res.writeHead(200, Object.assign({
    'Content-Type': ASSETS[name],
    'Content-Length': buf.length,
  }, U.securityHeaders()));
  res.end(head ? undefined : buf);
}

function serveIndex(res, token, base, head) {
  let html;
  try { html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8'); } catch (e) {
    return U.sendError(res, 500, 'INTERNAL', '界面资源缺失');
  }
  const out = Buffer.from(
    html.replace(/__FL_TOKEN__/g, token).replace(/__FL_BASE__/g, base),
    'utf8'
  );
  res.writeHead(200, Object.assign({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': out.length,
    'Content-Security-Policy': CSP,
  }, U.securityHeaders()));
  res.end(head ? undefined : out);
}

function openFolder(dir) {
  return new Promise((resolve, reject) => {
    const cmd = process.platform === 'win32' ? 'explorer' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
    let child;
    try {
      child = spawn(cmd, [dir], { detached: true, stdio: 'ignore' });
    } catch (e) {
      reject(new U.HttpError(500, 'OPEN_FAILED', '无法打开保存目录'));
      return;
    }
    let failed = false;
    child.once('error', () => {
      if (failed) return;
      failed = true;
      reject(new U.HttpError(500, 'OPEN_FAILED', '当前环境无法打开文件夹，请手动前往保存目录'));
    });
    setTimeout(() => {
      if (failed) return;
      try { child.unref(); } catch (e) { /* ignore */ }
      resolve();
    }, 250);
  });
}

function createApp(options) {
  const platform = U.detectPlatform();
  const cfg = new ConfigStore(options, platform);
  const store = new Store(options.dataDir);
  const hub = new Hub({ config: cfg, store, platform, version: APP_VERSION });
  const transfers = new TransferManager({ config: cfg, hub });
  const messages = new MessagesService({ config: cfg, store, hub });

  async function routeLocalApi(req, res, pathname) {
    const method = req.method;
    if (pathname === '/api/state') {
      if (method !== 'GET') return U.sendError(res, 405, '', 'method not allowed');
      return U.sendJson(res, 200, hub.stateResponse());
    }
    if (pathname === '/api/peers/pair') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      const body = await U.readJsonBody(req, 64 * 1024);
      const peer = await hub.pairRemote(body.host, body.port, body.code);
      return U.sendJson(res, 200, { peer });
    }
    if (pathname === '/api/peers/remove') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      const body = await U.readJsonBody(req, 64 * 1024);
      const id = String(body.id || '');
      if (!U.isValidPeerId(id)) throw new U.HttpError(400, 'BAD_REQUEST', '请求格式错误');
      store.removePeer(id);
      hub.probeState.delete(id);
      return U.sendJson(res, 200, { ok: true });
    }
    if (pathname === '/api/remote/list') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      const body = await U.readJsonBody(req, 64 * 1024);
      const data = await hub.remoteList(body.peerId, body.path);
      return U.sendJson(res, 200, data);
    }
    if (pathname === '/api/web-link/rotate') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      await U.readJsonBody(req, 16 * 1024);
      return U.sendJson(res, 200, { webLinks: hub.rotateWebToken() });
    }
    if (pathname === '/api/open-folder') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      await U.readJsonBody(req, 16 * 1024);
      await openFolder(cfg.downloadDir);
      return U.sendJson(res, 200, { ok: true });
    }
    if (pathname === '/api/shutdown') {
      if (method !== 'POST') return U.sendError(res, 405, '', 'method not allowed');
      await U.readJsonBody(req, 16 * 1024);
      if (!options.allowShutdown) throw new U.HttpError(403, 'FORBIDDEN', '当前启动方式不允许远程停止服务');
      U.sendJson(res, 200, { ok: true });
      setTimeout(() => app.stop('shutdown'), 150);
      return;
    }
    if (pathname.startsWith('/api/transfers') || pathname === '/api/pull') {
      return transfers.handleLocal(req, res, pathname);
    }
    if (pathname.startsWith('/api/messages')) {
      return messages.handleLocal(req, res, pathname, new URL(req.url, 'http://localhost').searchParams);
    }
    throw new U.HttpError(404, 'NOT_FOUND', '接口不存在');
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    const query = url.searchParams;
    const remote = req.socket.remoteAddress || '';
    const isLocal = hub.isLocalAddress(remote);
    const isGetLike = req.method === 'GET' || req.method === 'HEAD';

    // 1) 随机网址入口 /r/<token>/...
    if (pathname.startsWith('/r/')) {
      const rest = pathname.slice(3);
      const slash = rest.indexOf('/');
      const token = slash >= 0 ? rest.slice(0, slash) : rest;
      if (!U.constantTimeEquals(token, cfg.webToken)) {
        return U.sendText(res, 403, '随机网址已失效，请在设备屏幕上重新获取最新网址。', 'text/plain; charset=utf-8', U.securityHeaders());
      }
      if (slash < 0) {
        res.writeHead(301, Object.assign({ Location: `/r/${token}/` }, U.securityHeaders()));
        return res.end();
      }
      const inner = rest.slice(slash);
      const base = `/r/${token}`;
      if (inner === '/' || inner === '/index.html') {
        if (!isGetLike) return U.sendError(res, 405, '', 'method not allowed');
        return serveIndex(res, token, base, req.method === 'HEAD');
      }
      if (inner.startsWith('/assets/')) {
        if (!isGetLike) return U.sendError(res, 405, '', 'method not allowed');
        return serveAsset(res, inner.slice(8), req.method === 'HEAD');
      }
      if (inner.startsWith('/api/')) {
        const given = String(req.headers['x-local-token'] || '');
        if (!U.constantTimeEquals(given, token)) {
          return U.sendError(res, 403, 'SESSION', '本地会话已失效，请刷新页面');
        }
        return routeLocalApi(req, res, inner);
      }
      return U.sendError(res, 404, 'NOT_FOUND', '接口不存在');
    }

    // 2) 本机入口 /
    if (pathname === '/' || pathname === '/index.html') {
      if (!isLocal) {
        return U.sendText(res, 403, '局域网传输正在此设备上运行。请在已配对设备或同一局域网的浏览器中打开本设备的随机网址。', 'text/plain; charset=utf-8', U.securityHeaders());
      }
      if (!isGetLike) return U.sendError(res, 405, '', 'method not allowed');
      return serveIndex(res, cfg.localToken, '', req.method === 'HEAD');
    }

    // 3) 静态资源（仅本机直接访问）
    if (pathname.startsWith('/assets/')) {
      if (!isLocal) return U.sendError(res, 404, 'NOT_FOUND', '资源不存在');
      if (!isGetLike) return U.sendError(res, 405, '', 'method not allowed');
      return serveAsset(res, pathname.slice(8), req.method === 'HEAD');
    }

    // 4) 本地 API
    if (pathname.startsWith('/api/')) {
      const given = String(req.headers['x-local-token'] || '');
      const ok = (isLocal && U.constantTimeEquals(given, cfg.localToken)) || U.constantTimeEquals(given, cfg.webToken);
      if (!ok) return U.sendError(res, 403, 'SESSION', '本地会话已失效，请刷新页面');
      return routeLocalApi(req, res, pathname);
    }

    // 5) 设备间接口
    if (pathname.startsWith('/peer/')) {
      return hub.handlePeer(req, res, pathname.slice(5), query);
    }

    return U.sendError(res, 404, 'NOT_FOUND', '接口不存在');
  }

  const server = http.createServer((req, res) => {
    res.on('error', () => {});
    handle(req, res).catch((e) => {
      if (res.writableEnded) return;
      if (e instanceof U.HttpError) return U.sendError(res, e.status, e.code, e.message, e.headers);
      console.error('[服务]', e && e.stack ? e.stack : e);
      U.sendError(res, 500, 'INTERNAL', '服务器内部错误');
    });
  });

  const app = {
    cfg, store, hub, transfers, messages, server,
    started: false,
    stopping: false,

    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(options.port, options.host, () => {
          hub.start();
          app.started = true;
          resolve(app);
        });
      });
    },

    stop(reason = 'stop') {
      if (app.stopping) return;
      app.stopping = true;
      hub.stop();
      transfers.shutdown();
      try { server.close(); } catch (e) { /* ignore */ }
      if (typeof options.onStop === 'function') options.onStop(reason);
    },
  };
  return app;
}

/* istanbul ignore next */
async function main() {
  const options = loadConfig(process.argv.slice(2));
  options.onStop = () => setTimeout(() => process.exit(0), 200);
  const app = createApp(options);
  try {
    await app.start();
  } catch (e) {
    if (e && e.code === 'EADDRINUSE') {
      console.error(`端口 ${options.port} 已被占用，请关闭占用程序或使用 --port 指定其它端口。`);
    } else {
      console.error('启动失败：' + (e && e.message));
    }
    process.exit(1);
  }
  const state = app.hub.stateResponse();
  console.log('');
  console.log(`  局域网传输 v${APP_VERSION} 已启动`);
  console.log(`  设备名称：${app.cfg.deviceName}`);
  console.log(`  配对码：${app.cfg.pairingCode}`);
  console.log(`  本机访问：http://127.0.0.1:${app.cfg.port}/`);
  for (const ip of state.addresses) console.log(`  局域网地址：http://${ip}:${app.cfg.port}/`);
  for (const link of state.webLinks) console.log(`  随机网址：${link}`);
  console.log(`  共享目录：${app.cfg.sharedRoot}`);
  console.log(`  保存目录：${app.cfg.downloadDir}`);
  console.log('  按 Ctrl+C 停止服务');
  console.log('');

  const shutdown = () => app.stop('signal');
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) main();

module.exports = { createApp };
