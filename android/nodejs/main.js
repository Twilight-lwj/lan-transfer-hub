'use strict';
/*
 * 局域网传输 · 安卓端入口
 *
 * 安卓壳（WebView + nodejs-mobile）内置的 Node 版本为 12.19，缺少部分较新的核心 API，
 * 这里在加载服务端代码之前补齐，再按 server.js 相同的方式启动本地服务。
 */
const crypto = require('crypto');

/* Node 12.19 没有 crypto.randomInt（14.10 起提供），按 Node 官方语义补齐（含可选回调） */
if (typeof crypto.randomInt !== 'function') {
  const MAX_RANGE = 281474976710655; // 2^48 - 1
  const randomInt = function randomInt(min, max, cb) {
    let lo = min;
    let hi = max;
    let done = cb;
    if (typeof lo === 'function') { done = lo; lo = 0; hi = MAX_RANGE; }
    else if (typeof hi === 'function') { done = hi; hi = lo; lo = 0; }
    lo = Math.ceil(Number(lo));
    hi = Math.floor(Number(hi));
    const invalid = !Number.isFinite(lo) || !Number.isFinite(hi) || lo < -9007199254740991 || hi > 9007199254740991 || hi <= lo;
    if (typeof done === 'function') {
      if (invalid) { process.nextTick(done, new RangeError('The value of "max" is out of range.')); return undefined; }
      const range = hi - lo;
      const bytes = Math.max(1, Math.ceil(Math.log(range) / Math.log(256)));
      const maxBytes = Math.pow(256, bytes);
      const limit = maxBytes - (maxBytes % range);
      let v;
      do { v = crypto.randomBytes(bytes).readUIntBE(0, bytes); } while (v >= limit);
      const result = lo + (v % range);
      process.nextTick(done, null, result);
      return undefined;
    }
    if (invalid) throw new RangeError('The value of "max" is out of range.');
    const range = hi - lo;
    const bytes = Math.max(1, Math.ceil(Math.log(range) / Math.log(256)));
    const maxBytes = Math.pow(256, bytes);
    const limit = maxBytes - (maxBytes % range);
    let v;
    do { v = crypto.randomBytes(bytes).readUIntBE(0, bytes); } while (v >= limit);
    return lo + (v % range);
  };
  crypto.randomInt = randomInt;
}

const { loadConfig, APP_VERSION } = require('./lib/config');
const { createApp } = require('./server');

async function main() {
  const argv = process.argv.slice(2);
  const options = loadConfig(argv);
  options.onStop = () => setTimeout(() => process.exit(0), 200);

  // 支持 --port-file：把实际监听的 HTTP 端口原子写入文件，供安卓壳精确读取（避免旧实例占端口导致串台）
  const pfIdx = argv.indexOf('--port-file');
  const portFile = pfIdx >= 0 ? argv[pfIdx + 1] : '';

  // 默认端口被占用（例如旧版 App 仍在后台运行）时自动顺延重试，最多尝试 50 个端口
  const basePort = options.port;
  let app = null;
  for (let i = 0; i < 50; i++) {
    const opt = Object.assign({}, options, { port: basePort + i });
    const candidate = createApp(opt);
    try {
      await candidate.start();
      app = candidate;
      break;
    } catch (e) {
      if (!e || e.code !== 'EADDRINUSE' || i === 49) {
        console.error(e && e.code === 'EADDRINUSE'
          ? ('端口 ' + basePort + ' 起连续被占用，无法启动本地服务。')
          : ('启动失败：' + (e && e.message)));
        process.exit(1);
        return;
      }
      console.warn('端口 ' + opt.port + ' 已被占用，尝试下一端口…');
    }
  }

  if (portFile) {
    try {
      const fs = require('fs');
      const tmp = portFile + '.tmp';
      fs.writeFileSync(tmp, String(app.cfg.port));
      fs.renameSync(tmp, portFile);
    } catch (e) {
      console.error('写入端口文件失败：' + (e && e.message));
    }
  }
  const state = app.hub.stateResponse();
  console.log('');
  console.log('  局域网传输 v' + APP_VERSION + ' 已启动（安卓）');
  console.log('  设备名称：' + app.cfg.deviceName);
  console.log('  配对码：' + app.cfg.pairingCode);
  console.log('  本机访问：http://127.0.0.1:' + app.cfg.port + '/');
  for (const ip of state.addresses) console.log('  局域网地址：http://' + ip + ':' + app.cfg.port + '/');
  for (const link of state.webLinks) console.log('  随机网址：' + link);
  console.log('  共享目录：' + app.cfg.sharedRoot);
  console.log('  保存目录：' + app.cfg.downloadDir);
  console.log('');

  const shutdown = () => app.stop('signal');
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((e) => {
  console.error('启动异常：' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
