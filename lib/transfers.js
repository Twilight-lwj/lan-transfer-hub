'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const U = require('./util');
const { openStream, readJsonBody } = require('./http-client');
const { hostForUrl } = require('./hub');

const MAX_ATTEMPTS = 6;
const SPEED_WINDOW_MS = 300;

class CancelError extends Error { constructor() { super('已取消'); this.cancel = true; } }
class RetryableError extends Error {}
class FatalError extends Error {}

function fileSizeSafe(file) {
  try { return fs.statSync(file).size; } catch (e) { return 0; }
}

function uniquePath(dir, name) {
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length) || 'file';
  let candidate = path.join(dir, name);
  let i = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${i})${ext}`);
    i++;
  }
  return candidate;
}

/** 下载队列：并发 2、支持断点续传、自动重试、取消 */
class TransferManager {
  constructor({ config, hub }) {
    this.cfg = config;
    this.hub = hub;
    this.jobs = [];
    this.queue = [];
    this.running = 0;
    this.partsDir = path.join(config.downloadDir, '.parts');
    fs.mkdirSync(this.partsDir, { recursive: true });
  }

  publicJob(j) {
    return {
      id: j.id, peerId: j.peerId, peerName: j.peerName, remotePath: j.remotePath, name: j.name,
      size: j.size, done: j.done, speed: j.speed, status: j.status, error: j.error || '',
      localPath: j.localPath || '', createdAt: j.createdAt, finishedAt: j.finishedAt || 0,
    };
  }

  list() { return { jobs: this.jobs.map((j) => this.publicJob(j)) }; }

  partPathFor(peerId, remotePath) {
    const h = crypto.createHash('sha1').update(peerId + '|' + remotePath).digest('hex').slice(0, 20);
    return path.join(this.partsDir, h + '.part');
  }

  enqueue(peerId, remotePath, name, size) {
    const peer = this.hub.requirePeer(peerId);
    let vpath;
    try { vpath = U.normalizeVirtualPath(remotePath); } catch (e) { throw new U.HttpError(400, 'BAD_PATH', '路径无效'); }
    if (vpath === '/') throw new U.HttpError(400, 'BAD_REQUEST', '不能下载根目录');
    const safeName = U.safeFileName(name || path.basename(vpath), 'download.bin');
    const job = {
      id: U.randomId(8),
      peerId: peer.id,
      peerName: peer.name,
      remotePath: vpath,
      name: safeName,
      size: Math.max(0, Number(size) || 0),
      done: 0,
      speed: 0,
      status: 'queued',
      error: '',
      localPath: '',
      createdAt: Date.now(),
      finishedAt: 0,
      cancelRequested: false,
      _peer: peer,
      _part: this.partPathFor(peer.id, vpath),
      _lastTick: 0,
      _lastBytes: 0,
      _abort: null,
    };
    // 如果上次的断点文件比声明的还大，先清掉
    const existing = fileSizeSafe(job._part);
    if (job.size > 0 && existing > job.size) {
      try { fs.truncateSync(job._part, 0); } catch (e) { /* ignore */ }
    }
    this.jobs.push(job);
    this.queue.push(job);
    this._pump();
    return this.publicJob(job);
  }

  _pump() {
    while (this.running < this.cfg.options.concurrency && this.queue.length) {
      const job = this.queue.shift();
      if (!job || job.status !== 'queued' || job.cancelRequested) continue;
      this.running++;
      this._run(job).catch((e) => console.error('[传输]', e && e.message));
    }
  }

  async _run(job) {
    try {
      job.status = 'running';
      job._peer = this.hub.store.getPeer(job.peerId) || job._peer;
      if (!job._peer) throw new FatalError('设备已解除配对');
      for (;;) {
        if (job.cancelRequested) throw new CancelError();
        try {
          await this._attempt(job);
          await this._finalize(job);
          job.status = 'done';
          job.speed = 0;
          job.done = job.size || job.done;
          job.finishedAt = Date.now();
          return;
        } catch (e) {
          if (e instanceof CancelError) {
            job.status = 'cancelled';
            job.speed = 0;
            job.finishedAt = Date.now();
            return;
          }
          if (e instanceof FatalError || e instanceof U.HttpError) {
            job.status = 'error';
            job.error = e.message || '下载失败';
            job.speed = 0;
            job.finishedAt = Date.now();
            return;
          }
          job._attempts = (job._attempts || 0) + 1;
          if (job._attempts >= MAX_ATTEMPTS) {
            job.status = 'error';
            job.error = (e && e.message) || '下载失败';
            job.speed = 0;
            job.finishedAt = Date.now();
            return;
          }
          try { await this._sleep(300 * Math.pow(2, job._attempts - 1), job); } catch (se) { /* 取消由下一轮判断 */ }
        }
      }
    } catch (e) {
      job.status = 'error';
      job.error = e.message || '下载失败';
      job.speed = 0;
      job.finishedAt = Date.now();
    } finally {
      job._abort = null;
      this.running--;
      this._pump();
    }
  }

  _sleep(ms, job) {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const tick = () => {
        if (job.cancelRequested) return reject(new CancelError());
        if (Date.now() - started >= ms) return resolve();
        job._sleepTimer = setTimeout(tick, 30);
      };
      tick();
    });
  }

  async _attempt(job) {
    const peer = job._peer;
    const part = job._part;
    let offset = fileSizeSafe(part);
    if (job.size > 0 && offset > job.size) {
      fs.truncateSync(part, 0);
      offset = 0;
    }
    if (job.size > 0 && offset === job.size) {
      job.done = offset;
      return; // 断点文件已完整，直接收尾
    }

    const url = `http://${hostForUrl(peer.host)}:${peer.port}/peer/download?path=${encodeURIComponent(job.remotePath)}`;
    const headers = { Authorization: 'Bearer ' + peer.outboundToken };
    if (offset > 0) headers.Range = `bytes=${offset}-`;

    let opened;
    try {
      opened = await openStream(url, { headers, timeout: 15000 });
    } catch (e) {
      this.hub.store.setPeerPresence(peer.id, false);
      throw new RetryableError('无法连接对方设备');
    }
    const { status, headers: rh, res, req } = opened;
    if (job.cancelRequested) {
      try { req.destroy(); res.destroy(); } catch (e) { /* ignore */ }
      throw new CancelError();
    }

    if (status === 416) {
      try { res.resume(); } catch (e) { /* ignore */ }
      if (job.size > 0 && offset >= job.size) { job.done = job.size; return; }
      fs.truncateSync(part, 0);
      throw new RetryableError('断点无效，正在重新下载');
    }
    if (status !== 200 && status !== 206) {
      let data = null;
      try { data = await readJsonBody(res, 64 * 1024); } catch (e) { /* ignore */ }
      if (status === 401) throw new FatalError('配对已失效，请重新配对');
      if (status === 404) throw new FatalError((data && data.error) || '文件不存在或已被移动');
      if (status >= 500) throw new RetryableError((data && data.error) || `对方服务异常（${status}）`);
      throw new FatalError((data && data.error) || `下载失败（${status}）`);
    }

    let append = status === 206 && offset > 0;
    if (status === 200 && offset > 0) {
      append = false; // 对方未按 Range 返回，只能从头下载
      offset = 0;
    }
    let total = 0;
    if (status === 206) {
      const m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(String(rh['content-range'] || '').trim());
      if (m && m[3] !== '*') total = Number(m[3]);
    } else if (rh['content-length'] != null) {
      total = Number(rh['content-length']);
    }
    if (Number.isFinite(total) && total > 0) job.size = total;
    job.done = offset;
    job._lastTick = Date.now();
    job._lastBytes = job.done;

    const ws = fs.createWriteStream(part, { flags: append ? 'a' : 'w' });
    await new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => { job._abort = null; };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        try { res.destroy(); } catch (e) { /* ignore */ }
        try { ws.destroy(); } catch (e) { /* ignore */ }
        try { req.destroy(); } catch (e) { /* ignore */ }
        reject(err);
      };
      job._abort = () => fail(new CancelError());
      res.on('data', (chunk) => {
        job.done += chunk.length;
        const now = Date.now();
        const dt = now - job._lastTick;
        if (dt >= SPEED_WINDOW_MS) {
          const inst = ((job.done - job._lastBytes) * 1000) / dt;
          job.speed = job.speed > 0 ? Math.round(job.speed * 0.6 + inst * 0.4) : Math.round(inst);
          job._lastTick = now;
          job._lastBytes = job.done;
        }
      });
      res.on('error', () => fail(job.cancelRequested ? new CancelError() : new RetryableError('连接中断')));
      res.on('aborted', () => fail(job.cancelRequested ? new CancelError() : new RetryableError('连接中断')));
      ws.on('error', (e) => fail(new RetryableError('写入文件失败：' + e.message)));
      ws.on('finish', () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      });
      res.pipe(ws);
    });

    if (job.cancelRequested) throw new CancelError();
    if (total > 0 && job.done < total) throw new RetryableError('传输中断，正在续传');
    if (job.size > 0 && job.done < job.size) throw new RetryableError('传输中断，正在续传');
  }

  async _finalize(job) {
    const finalPath = uniquePath(this.cfg.downloadDir, job.name);
    await fs.promises.rename(job._part, finalPath);
    job.localPath = finalPath;
    job.name = path.basename(finalPath);
  }

  cancel(id) {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) throw new U.HttpError(404, 'NOT_FOUND', '任务不存在');
    if (job.status === 'queued') {
      job.cancelRequested = true;
      job.status = 'cancelled';
      job.finishedAt = Date.now();
      this.queue = this.queue.filter((j) => j !== job);
      return this.publicJob(job);
    }
    if (job.status === 'running') {
      job.cancelRequested = true;
      if (typeof job._abort === 'function') job._abort();
      return this.publicJob(job);
    }
    return this.publicJob(job);
  }

  clear() {
    this.jobs = this.jobs.filter((j) => !['done', 'error', 'cancelled'].includes(j.status));
    return { ok: true };
  }

  /** 服务退出时中止进行中的任务 */
  shutdown() {
    for (const job of this.jobs) {
      if (job.status === 'running') {
        job.cancelRequested = true;
        if (typeof job._abort === 'function') job._abort();
      }
    }
  }

  // ---------- 本地路由 ----------
  async handleLocal(req, res, pathname) {
    if (pathname === '/api/transfers' && req.method === 'GET') {
      return U.sendJson(res, 200, this.list());
    }
    if (pathname === '/api/pull' && req.method === 'POST') {
      const body = await U.readJsonBody(req, 64 * 1024);
      const job = this.enqueue(body.peerId, body.path, body.name, body.size);
      return U.sendJson(res, 200, { job });
    }
    if (pathname === '/api/transfers/cancel' && req.method === 'POST') {
      const body = await U.readJsonBody(req, 64 * 1024);
      const job = this.cancel(String(body.id || ''));
      return U.sendJson(res, 200, { ok: true, job });
    }
    if (pathname === '/api/transfers/clear' && req.method === 'POST') {
      await U.readJsonBody(req, 64 * 1024);
      return U.sendJson(res, 200, this.clear());
    }
    throw new U.HttpError(404, 'NOT_FOUND', '接口不存在');
  }
}

module.exports = { TransferManager };
