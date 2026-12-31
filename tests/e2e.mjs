// 端到端冒烟测试：同机启动两个中枢实例，真实走完 发现 → 配对 → 文件浏览 → 下载/续传/取消 → 文本/图片转发 → 随机网址 → 限速 → 退出
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lth-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

let passed = 0;
let failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed++; console.log('  \u2713 ' + name); }
  else { failed++; console.error('  \u2717 ' + name + (extra ? ' — ' + extra : '')); }
}
function eq(a, b, name) { ok(a === b, name, `expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

async function startInstance(name, port, discoPort) {
  const base = path.join(tmp, name);
  const share = path.join(base, 'share');
  const downloads = path.join(base, 'downloads');
  const data = path.join(base, 'data');
  fs.mkdirSync(path.join(share, 'sub'), { recursive: true });
  fs.mkdirSync(downloads, { recursive: true });
  const proc = spawn(process.execPath, [
    SERVER, '--port', String(port), '--disco-port', String(discoPort),
    '--data', data, '--share', share, '--downloads', downloads, '--name', name,
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', (d) => { log += d; });
  proc.stderr.on('data', (d) => { log += d; });
  const cfgFile = path.join(data, 'config.json');
  let cfg = null;
  for (let i = 0; i < 80; i++) {
    try { cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8')); if (cfg.localToken) break; } catch (e) { /* retry */ }
    await sleep(100);
  }
  if (!cfg) throw new Error(name + ' 未生成配置：' + log);
  const inst = { name, port, discoPort, data, share, downloads, proc, cfg, url: `http://127.0.0.1:${port}`, exited: false, log: () => log };
  proc.on('exit', () => { inst.exited = true; });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(inst.url + '/api/state', { headers: { 'X-Local-Token': cfg.localToken } });
      if (r.ok) return inst;
    } catch (e) { /* retry */ }
    await sleep(100);
  }
  throw new Error(name + ' 启动超时：' + log);
}

async function api(inst, p, opts = {}) {
  const headers = Object.assign({}, opts.token === null ? {} : { 'X-Local-Token': opts.token || inst.cfg.localToken }, opts.headers || {});
  const init = { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(opts.body);
  }
  const res = await fetch(inst.url + p, init);
  let data = null;
  try { data = await res.json(); } catch (e) { /* 非 JSON */ }
  return { status: res.status, data, res };
}

async function raw(inst, p, opts = {}) {
  return fetch(inst.url + p, opts);
}

async function waitFor(fn, timeoutMs, interval = 150) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) return null;
    await sleep(interval);
  }
}

let A;
let B;
try {
  console.log('启动两个实例…');
  A = await startInstance('device-a', 47910, 47915);
  B = await startInstance('device-b', 47920, 47915);

  // 测试文件
  const bigBuf = crypto.randomBytes(6 * 1024 * 1024);
  const secondBuf = crypto.randomBytes(4 * 1024 * 1024);
  fs.writeFileSync(path.join(A.share, 'hello.txt'), '你好，局域网传输！\n');
  fs.writeFileSync(path.join(A.share, 'sub', 'nested.txt'), 'nested-file');
  fs.writeFileSync(path.join(A.share, 'big.bin'), bigBuf);
  fs.writeFileSync(path.join(A.share, 'second.bin'), secondBuf);
  fs.writeFileSync(path.join(B.share, 'b.txt'), 'from-b');

  console.log('\n[1] 自动发现（UDP 47891 协议）');
  const stateA0 = (await api(A, '/api/state')).data;
  const stateB0 = (await api(B, '/api/state')).data;
  eq(stateB0.device.name, 'device-b', '设备名称正确');
  ok(/^\d{6}$/.test(stateB0.pairingCode), '配对码为 6 位数字');
  ok(Array.isArray(stateB0.webLinks) && stateB0.webLinks.length >= 1, '生成随机网址');
  const foundA = await waitFor(async () => {
    const s = (await api(B, '/api/state')).data;
    return s.discovered.some((d) => d.id === stateA0.device.id);
  }, 9000, 250);
  ok(!!foundA, 'B 自动发现 A（UDP 广播）');
  const foundB = await waitFor(async () => {
    const s = (await api(A, '/api/state')).data;
    return s.discovered.some((d) => d.id === stateB0.device.id);
  }, 5000, 250);
  ok(!!foundB, 'A 自动发现 B（UDP 广播）');

  console.log('\n[2] 配对');
  const wrong = await api(B, '/api/peers/pair', { body: { host: '127.0.0.1', port: A.port, code: '000000' === A.cfg.pairingCode ? '111111' : '000000' } });
  eq(wrong.status, 401, '错误配对码被拒绝（401）');
  eq(wrong.data && wrong.data.code, 'CODE', '错误码 CODE');
  const selfPair = await api(B, '/api/peers/pair', { body: { host: '127.0.0.1', port: B.port, code: B.cfg.pairingCode } });
  eq(selfPair.status, 400, '禁止与本机配对');
  const paired = await api(B, '/api/peers/pair', { body: { host: '127.0.0.1', port: A.port, code: A.cfg.pairingCode } });
  eq(paired.status, 200, '正确配对码配对成功');
  eq(paired.data.peer.id, stateA0.device.id, '返回对端设备 ID');
  const stateB1 = (await api(B, '/api/state')).data;
  ok(stateB1.peers.some((p) => p.id === stateA0.device.id && p.online), 'B 的已配对列表包含在线的 A');
  ok(!stateB1.discovered.some((d) => d.id === stateA0.device.id), '已配对设备不再出现在附近设备');
  const onlineA = await waitFor(async () => {
    const s = (await api(A, '/api/state')).data;
    return s.peers.some((p) => p.id === stateB0.device.id && p.online);
  }, 5000, 250);
  ok(!!onlineA, 'A 侧已保存 B 且在线（双向配对）');

  console.log('\n[3] 远程文件浏览');
  let list = await api(B, '/api/remote/list', { body: { peerId: stateA0.device.id, path: '/' } });
  eq(list.status, 200, '读取对方根目录');
  const names = list.data.entries.map((e) => e.name);
  ok(names.includes('hello.txt') && names.includes('sub') && names.includes('big.bin'), '目录条目完整');
  ok(list.data.entries[0].isDir === true, '文件夹排在前面');
  eq(list.data.parent, null, '根目录 parent 为 null');
  const sub = await api(B, '/api/remote/list', { body: { peerId: stateA0.device.id, path: '/sub' } });
  eq(sub.data.entries[0].name, 'nested.txt', '进入子目录');
  eq(sub.data.parent, '/', '子目录 parent 为根路径');
  const badPath = await api(B, '/api/remote/list', { body: { peerId: stateA0.device.id, path: '/../../etc' } });
  eq(badPath.status, 400, '路径穿越被拒绝（..）');
  const badPath2 = await api(B, '/api/remote/list', { body: { peerId: stateA0.device.id, path: '/sub/../../..' } });
  eq(badPath2.status, 400, '嵌套路径穿越被拒绝');
  const noPeer = await api(B, '/api/remote/list', { body: { peerId: 'ffffffffffffffffffffffffffffffff', path: '/' } });
  eq(noPeer.status, 404, '未配对设备返回 404');

  console.log('\n[4] 下载队列 / 断点续传 / 取消');
  // 预置一半的断点文件，验证续传
  const partKey = crypto.createHash('sha1').update(`${stateA0.device.id}|/big.bin`).digest('hex').slice(0, 20);
  const partsDir = path.join(B.downloads, '.parts');
  fs.mkdirSync(partsDir, { recursive: true });
  fs.writeFileSync(path.join(partsDir, partKey + '.part'), bigBuf.subarray(0, 1024 * 1024));
  const pull1 = await api(B, '/api/pull', { body: { peerId: stateA0.device.id, path: '/big.bin', name: 'big.bin', size: bigBuf.length } });
  eq(pull1.status, 200, '加入下载队列');
  const job1 = await waitFor(async () => {
    const t = (await api(B, '/api/transfers')).data.jobs.find((j) => j.id === pull1.data.job.id);
    return t && ['done', 'error', 'cancelled'].includes(t.status) ? t : null;
  }, 20000);
  eq(job1 && job1.status, 'done', '断点续传下载完成');
  eq(job1 && job1.done, bigBuf.length, 'done 等于文件大小');
  eq(sha256(fs.readFileSync(path.join(B.downloads, 'big.bin'))), sha256(bigBuf), '续传后的文件 SHA-256 一致');

  const pull2 = await api(B, '/api/pull', { body: { peerId: stateB0.device.id ? stateA0.device.id : '', path: '/hello.txt', name: 'hello.txt', size: fs.statSync(path.join(A.share, 'hello.txt')).size } });
  const job2 = await waitFor(async () => {
    const t = (await api(B, '/api/transfers')).data.jobs.find((j) => j.id === pull2.data.job.id);
    return t && t.status === 'done' ? t : null;
  }, 8000);
  ok(!!job2, '小文件下载完成');
  eq(fs.readFileSync(path.join(B.downloads, 'hello.txt'), 'utf8'), '你好，局域网传输！\n', '小文件内容一致');

  // 并发 + 排队 + 取消 + 重名自动改名
  const jobs = [];
  for (let i = 0; i < 4; i++) {
    const r = await api(B, '/api/pull', { body: { peerId: stateA0.device.id, path: '/second.bin', name: 'second.bin', size: secondBuf.length } });
    jobs.push(r.data.job);
  }
  const cancelRes = await api(B, '/api/transfers/cancel', { body: { id: jobs[3].id } });
  eq(cancelRes.status, 200, '取消任务接口可用');
  const finals = await waitFor(async () => {
    const all = (await api(B, '/api/transfers')).data.jobs;
    const mine = jobs.map((j) => all.find((x) => x.id === j.id));
    return mine.every((j) => j && ['done', 'error', 'cancelled'].includes(j.status)) ? mine : null;
  }, 30000);
  ok(!!finals, '并发队列全部结束');
  ok(finals && finals[3].status === 'cancelled', '第 4 个任务已取消');
  const doneJobs = (finals || []).filter((j) => j.status === 'done');
  eq(doneJobs.length, 3, '其余 3 个任务完成');
  ok(doneJobs.every((j) => fs.existsSync(j.localPath) && sha256(fs.readFileSync(j.localPath)) === sha256(secondBuf)), '3 份文件内容均一致');
  const localNames = fs.readdirSync(B.downloads).filter((n) => n.startsWith('second'));
  ok(localNames.length === 3 && new Set(localNames).size === 3, '重名文件自动改名保存（' + localNames.join(', ') + '）');

  console.log('\n[5] 文本转发');
  const sendText = await api(B, '/api/messages/send', { body: { peerId: stateA0.device.id, kind: 'text', text: '你好，这是从 B 发来的文字！\n第二行' } });
  eq(sendText.status, 200, 'B 发送文本');
  eq(sendText.data.message.status, 'delivered', '文本送达状态 delivered');
  const threadsA = await api(A, '/api/messages/threads');
  eq(threadsA.data.unread, 1, 'A 未读数为 1');
  eq(threadsA.data.threads[0].unread, 1, 'A 会话未读数为 1');
  const msgsA = await api(A, `/api/messages?peerId=${stateB0.device.id}&read=1`);
  eq(msgsA.data.messages.length, 1, 'A 收到 1 条消息');
  eq(msgsA.data.messages[0].direction, 'in', '方向为收到');
  eq(msgsA.data.messages[0].text, '你好，这是从 B 发来的文字！\n第二行', '文本内容与换行一致');
  eq(msgsA.data.messages[0].read, true, '打开会话后标记已读');
  eq((await api(A, '/api/messages/threads')).data.unread, 0, '已读后未读数归零');
  const reply = await api(A, '/api/messages/send', { body: { peerId: stateB0.device.id, kind: 'text', text: '收到，这是 A 的回复' } });
  eq(reply.data.message.status, 'delivered', 'A 回复送达');
  const msgsB = await api(B, `/api/messages?peerId=${stateA0.device.id}`);
  eq(msgsB.data.messages.length, 2, 'B 会话含 2 条消息（一出一入）');
  ok(msgsB.data.messages[0].direction === 'out' && msgsB.data.messages[1].direction === 'in', '消息顺序与方向正确');
  const emptyText = await api(B, '/api/messages/send', { body: { peerId: stateA0.device.id, kind: 'text', text: '   ' } });
  eq(emptyText.status, 400, '空文本被拒绝');

  console.log('\n[6] 图片转发');
  const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const sendImg = await api(B, '/api/messages/send', { body: { peerId: stateA0.device.id, kind: 'image', dataUrl: 'data:image/png;base64,' + pngB64, name: '测试图片.png' } });
  eq(sendImg.status, 200, 'B 发送图片');
  eq(sendImg.data.message.status, 'delivered', '图片送达');
  const msgsA2 = await api(A, `/api/messages?peerId=${stateB0.device.id}&read=1`);
  const imgMsg = msgsA2.data.messages.find((m) => m.kind === 'image');
  ok(!!imgMsg && imgMsg.image.name === '测试图片.png' && imgMsg.image.mime === 'image/png', 'A 收到图片消息并保留文件名/MIME');
  const imgRes = await raw(A, `/api/messages/image/${imgMsg.image.id}`, { headers: { 'X-Local-Token': A.cfg.localToken } });
  eq(imgRes.status, 200, 'A 可读取图片内容');
  eq(imgRes.headers.get('content-type'), 'image/png', '图片响应类型固定为 image/png');
  const imgBuf = Buffer.from(await imgRes.arrayBuffer());
  eq(sha256(imgBuf), sha256(Buffer.from(pngB64, 'base64')), '图片字节一致');
  const imgNoToken = await raw(A, `/api/messages/image/${imgMsg.image.id}`);
  eq(imgNoToken.status, 403, '图片接口需要令牌');
  const badImg = await api(B, '/api/messages/send', { body: { peerId: stateA0.device.id, kind: 'image', dataUrl: 'data:image/png;base64,' + Buffer.from('not-an-image').toString('base64'), name: 'fake.png' } });
  eq(badImg.status, 400, '伪造图片（魔数不符）被拒绝');
  const badMime = await api(B, '/api/messages/send', { body: { peerId: stateA0.device.id, kind: 'image', dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64'), name: 'x.svg' } });
  eq(badMime.status, 400, 'SVG 等非白名单图片格式被拒绝');

  console.log('\n[7] 消息删除 / 清空');
  const delRes = await api(A, '/api/messages/delete', { body: { ids: [imgMsg.id] } });
  eq(delRes.data.removed, 1, '删除图片消息');
  const afterDel = await raw(A, `/api/messages/image/${imgMsg.image.id}`, { headers: { 'X-Local-Token': A.cfg.localToken } });
  eq(afterDel.status, 404, '删除消息后图片文件同步移除');
  const clearRes = await api(B, '/api/messages/clear', { body: { peerId: stateA0.device.id } });
  eq(clearRes.status, 200, '清空会话');
  eq((await api(B, `/api/messages?peerId=${stateA0.device.id}`)).data.messages.length, 0, 'B 会话已清空');
  eq((await api(A, `/api/messages?peerId=${stateB0.device.id}`)).data.messages.length, 2, 'A 侧记录不受 B 清空影响（文字往来仍在）');

  console.log('\n[8] 随机网址与鉴权');
  let page = await raw(B, '/');
  eq(page.status, 200, '本机访问首页 200');
  const html = await page.text();
  ok(html.includes(B.cfg.localToken) && html.includes('局域网传输'), '首页注入本机会话令牌');
  ok(html.includes("fill='%23000000'") && html.includes('dock-label'), '首页使用黑底图标与 Inkline 实体导航栏');
  const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  ok(html.includes(`局域网传输 · ${pkgVer}`), `设置页关于版本与 package.json 一致（${pkgVer}）`);
  const stylesText = await (await raw(B, '/assets/styles.css')).text();
  ok(stylesText.includes('实体导航栏') && /border-radius:\s*0;/.test(stylesText) && stylesText.includes('--ink-nav-line'), '样式表含实体通栏导航规则');
  eq((await raw(B, '/assets/tokens.css')).status, 200, 'Inkline 设计令牌样式可访问');
  eq((await raw(B, '/assets/info.css')).status, 200, '信息模块样式可访问');
  const tokensText = await (await raw(B, '/assets/tokens.css')).text();
  const infoCssText = await (await raw(B, '/assets/info.css')).text();
  const infoJsText = await (await raw(B, '/assets/info.js')).text();
  ok(tokensText.includes('"Helvetica Neue", Roboto, "PingFang SC", "Noto Sans CJK SC"') && tokensText.includes('--ink-font-scale:1') && !tokensText.includes('@font-face') && !tokensText.includes('Nunito') && !tokensText.includes('Outfit'), '字体令牌采用 Inkline 系统字族方案且无自托管字体');
  ok(!infoCssText.includes('@font-face') && !infoJsText.includes('FONT_STACKS') && !html.includes('fontSeg'), '旧字体切换器与内置字体已移除');
  eq((await raw(B, '/assets/fonts/nunito/Nunito-Regular.ttf')).status, 404, '旧内置字体文件不再提供');
  const noToken = await api(B, '/api/state', { token: null });
  eq(noToken.status, 403, '无令牌调用 API 返回 403');
  eq(noToken.data && noToken.data.code, 'SESSION', '错误码 SESSION');
  const webPath = `/r/${B.cfg.webToken}/`;
  const webPage = await raw(B, webPath);
  eq(webPage.status, 200, '随机网址可打开页面');
  const webHtml = await webPage.text();
  ok(webHtml.includes(B.cfg.webToken) && webHtml.includes(`/r/${B.cfg.webToken}`), '随机网址页面注入 webToken 与 base');
  eq((await raw(B, `/r/${B.cfg.webToken}`, { redirect: 'manual' })).status, 301, '随机网址无尾斜杠时重定向');
  eq((await raw(B, '/r/deadbeef/')).status, 403, '错误随机网址 403');
  const webState = await raw(B, `/r/${B.cfg.webToken}/api/state`, { headers: { 'X-Local-Token': B.cfg.webToken } });
  eq(webState.status, 200, '随机网址会话可调用 API');
  const wrongWebToken = await raw(B, `/r/${B.cfg.webToken}/api/state`, { headers: { 'X-Local-Token': 'a'.repeat(48) } });
  eq(wrongWebToken.status, 403, '随机网址会话令牌错误 403');
  const rot = await api(B, '/api/web-link/rotate', { body: {} });
  eq(rot.status, 200, '重新生成随机网址');
  eq((await raw(B, webPath)).status, 403, '旧随机网址立即失效');
  const newLink = rot.data.webLinks[0];
  const newToken = newLink.split('/r/')[1].replace(/\/$/, '');
  eq((await raw(B, `/r/${newToken}/`)).status, 200, '新随机网址可用');
  ok((await raw(B, '/assets/app.js')).status === 200, '静态资源可访问');
  eq((await raw(B, '/assets/../server.js')).status, 404, '静态资源路径穿越被拒绝');

  console.log('\n[9] 解除配对');
  const removed = await api(B, '/api/peers/remove', { body: { id: stateA0.device.id } });
  eq(removed.status, 200, '解除配对');
  eq((await api(B, '/api/remote/list', { body: { peerId: stateA0.device.id, path: '/' } })).status, 404, '解除后无法再访问对方');
  ok(!(await api(B, '/api/state')).data.peers.length, 'B 已配对列表为空');

  console.log('\n[10] 配对码限速');
  for (let i = 0; i < 5; i++) {
    await raw(A, '/peer/pair', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '999999' === A.cfg.pairingCode ? '888888' : '999999', reverseToken: 'a'.repeat(64), listenPort: 47999, client: { id: 'b'.repeat(32), name: 'attacker', platform: 'linux' } }),
    });
  }
  const locked = await raw(A, '/peer/pair', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: A.cfg.pairingCode, reverseToken: 'a'.repeat(64), listenPort: 47999, client: { id: 'b'.repeat(32), name: 'attacker', platform: 'linux' } }),
  });
  eq(locked.status, 429, '连续 5 次错误后锁定（429）');
  ok(Number(locked.headers.get('retry-after')) > 0, '返回 Retry-After');

  console.log('\n[11] 退出服务');
  const sd = await api(B, '/api/shutdown', { body: {} });
  eq(sd.status, 200, '停止服务接口返回 200');
  const exited = await waitFor(async () => B.exited, 4000, 100);
  ok(!!exited, 'B 进程退出');
} catch (err) {
  failed++;
  console.error('\n测试异常：', err && err.stack ? err.stack : err);
  if (A) console.error('--- A 日志 ---\n' + A.log());
  if (B) console.error('--- B 日志 ---\n' + B.log());
} finally {
  for (const inst of [A, B]) {
    if (inst && !inst.exited) { try { inst.proc.kill('SIGKILL'); } catch (e) { /* ignore */ } }
  }
  await sleep(200);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}

console.log(`\n结果：${passed} 项通过，${failed} 项失败`);
process.exit(failed ? 1 : 0);
