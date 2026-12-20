'use strict';

const http = require('http');
const https = require('https');

function pickModule(url) {
  return url.protocol === 'https:' ? https : http;
}

/** 发起请求并返回原始响应流（调用方负责消费/销毁） */
function openStream(urlStr, { method = 'GET', headers = {}, body = null, timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    let url;
    try { url = new URL(urlStr); } catch (e) { reject(Object.assign(new Error('地址无效'), { code: 'BAD_URL' })); return; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      reject(Object.assign(new Error('仅支持 HTTP 协议'), { code: 'BAD_URL' }));
      return;
    }
    const mod = pickModule(url);
    const reqHeaders = Object.assign({ Connection: 'close' }, headers);
    if (body != null) reqHeaders['Content-Length'] = Buffer.byteLength(body);
    const req = mod.request(url, { method, headers: reqHeaders }, (res) => {
      resolve({ status: res.statusCode || 0, headers: res.headers, res, req });
    });
    req.setTimeout(timeout, () => {
      req.destroy(Object.assign(new Error('连接超时'), { code: 'TIMEOUT' }));
    });
    req.on('error', (err) => reject(err));
    if (body != null) req.write(body);
    req.end();
  });
}

/** 读取 JSON 响应（限制大小） */
async function readJsonBody(res, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of res) {
    size += chunk.length;
    if (size > limit) throw new Error('响应过大');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return null;
  try { return JSON.parse(text); } catch (e) { return null; }
}

async function httpJson(urlStr, opts = {}) {
  const { status, res, req } = await openStream(urlStr, opts);
  // 若调用方需要中途取消
  if (opts.signal) {
    opts.signal.addEventListener('abort', () => { try { req.destroy(new Error('aborted')); } catch (e) { /* ignore */ } }, { once: true });
  }
  const data = await readJsonBody(res);
  return { status, data };
}

module.exports = { openStream, httpJson, readJsonBody };
