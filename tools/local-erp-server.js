#!/usr/bin/env node
/*
 * 이 컴퓨터에서만 쓰는 ERP 서버. 화면 파일을 내주고, 아직 서버에 올리지 않은 네이버 가져오기 함수(ad-sync-naver)를 대신한다.
 * 네이버에서는 읽기만 하고 DB에는 쓰지 않는다. 저장은 화면에서 로그인한 관리자 권한으로 한다.
 * 키는 .env.local(NAVER_ADS_API_KEY, NAVER_ADS_SECRET_KEY, NAVER_ADS_CUSTOMER_ID)에서만 읽고 출력하지 않는다.
 *
 * 실행: node tools/local-erp-server.js [포트, 기본 4207]   →  http://127.0.0.1:4207
 */
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const ROOT = path.resolve(__dirname, '..');
const mapping = () => import(pathToFileURL(path.join(ROOT, 'supabase', 'functions', 'ad-sync-naver', 'mapping.mjs')).href);

// 내줘도 되는 파일이면 그 경로를, 아니면 null. 숨김 파일, *.local.*, 폴더 밖, Windows의 다른 이름 표기는 막는다.
function staticPath(root, url) {
  let name;
  try { name = decodeURIComponent(String(url).split('?')[0].split('#')[0]); } catch { return null; }
  if (/[\\:~\0]/.test(name)) return null;
  const parts = name.split('/').filter(Boolean);
  if (!parts.length) parts.push('index.html');
  if (parts.some((part) => part.startsWith('.') || /[. ]$/.test(part) || /\.local(\.|$)/i.test(part))) return null;
  if (!TYPES[path.extname(parts[parts.length - 1]).toLowerCase()]) return null;
  return path.join(root, ...parts);
}

// 다른 사이트가 이 서버를 부르지 못하게, 이 컴퓨터 주소로 온 요청만 받는다.
function allowedRequest(headers, port) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(headers.host)) return false;
  return !headers.origin || hosts.some((host) => headers.origin === `http://${host}`);
}

// config.js는 그대로 두고, 내줄 때만 "함수는 이 서버를 부르라"는 줄을 붙인다.
function configScript(original) {
  return `${original}\nwindow.LOCAL_FUNCTIONS_URL = location.origin;\n`;
}

async function naverSync(input, cred, fetchImpl = fetch) {
  const M = await mapping();
  const configured = Boolean(cred.key && cred.secret && cred.customer);
  const message = configured ? '' : '네이버 키가 아직 등록되지 않았어요.';
  if (input.action === 'status' || !configured) return { status: 200, body: { connected: configured, rows: [], message } };
  const problem = M.checkRange(input.from, input.to);
  if (problem) return { status: 400, body: { connected: true, rows: [], error: 'range', message: problem } };
  const get = async (uri, query) => {
    const timestamp = String(Date.now());
    const qs = query ? `?${new URLSearchParams(query)}` : '';
    const response = await fetchImpl(M.NAVER_BASE + uri + qs, { method: 'GET', headers: { 'X-Timestamp': timestamp, 'X-API-KEY': cred.key, 'X-Customer': cred.customer, 'X-Signature': await M.signNaver(timestamp, 'GET', uri, cred.secret) } });
    let body = null; try { body = await response.json(); } catch { /* 본문 없음 */ }
    return { status: response.status, body };
  };
  const collect = input.action === 'detail' ? M.collectNaverDetail : M.collectNaverStats;
  try { return { status: 200, body: await collect(get, input.from, input.to) }; }
  catch { return { status: 200, body: { connected: true, rows: [], error: 'network', message: '네이버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.' } }; }
}

function loadCred() {
  const file = path.join(ROOT, '.env.local');
  const env = {};
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return { key: env.NAVER_ADS_API_KEY || '', secret: env.NAVER_ADS_SECRET_KEY || '', customer: env.NAVER_ADS_CUSTOMER_ID || '' };
}

function serve(port) {
  const wallet = require('./ad-balances.cjs');
  const context = {window:{}};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(ROOT,'config.js'),'utf8'),context);
  const send = (res, status, type, body) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  const sendJson = (res, status, body) => send(res, status, TYPES['.json'], JSON.stringify(body));
  const server = http.createServer(async (req, res) => {
    if (!allowedRequest(req.headers, port)) return sendJson(res, 403, { error: 'forbidden' });
    if (req.method === 'GET' && req.url === '/kakao-ab.local.json') {
      try {
        if (!await wallet.admin(req.headers.authorization,context.window.APP_CONFIG)) return sendJson(res,403,{});
        return sendJson(res,200,JSON.parse(fs.readFileSync(path.join(ROOT,'kakao-ab.local.json'),'utf8')));
      } catch { return sendJson(res,404,{}); }
    }
    if (req.url === '/functions/v1/ad-balances' || req.url === '/functions/v1/ad-comparison') {
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return sendJson(res,405,{});
      let text = '';
      req.on('data', chunk => { text += chunk; if (text.length > 256) req.destroy(); });
      req.on('end', async () => {
        try {
          if (!await wallet.admin(req.headers.authorization,context.window.APP_CONFIG)) return sendJson(res,403,{});
          if (req.url === '/functions/v1/ad-comparison') {
            const report = await require('./ad-comparison.cjs').compare(JSON.parse(text),loadCred());
            return sendJson(res,200,report);
          }
          const {refresh}=JSON.parse(text);
          if (refresh === null) return sendJson(res,200,{balances:wallet.cached()});
          if (!wallet.channels.includes(refresh)) return sendJson(res,400,{});
          sendJson(res,200,await wallet.collect(refresh,loadCred()));
        } catch { sendJson(res,503,{}); }
      });
      return;
    }
    if (req.url.split('?')[0] === '/functions/v1/ad-sync-naver') {
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return sendJson(res, 405, { error: 'method' });
      let text = '';
      req.on('data', (chunk) => { text += chunk; if (text.length > 10000) req.destroy(); });
      req.on('end', async () => {
        let input = {}; try { input = JSON.parse(text) || {}; } catch { /* 빈 본문 */ }
        const out = await naverSync(input, loadCred());
        sendJson(res, out.status, out.body);
      });
      return undefined;
    }
    const file = req.method === 'GET' || req.method === 'HEAD' ? staticPath(ROOT, req.url) : null;
    if (!file) return send(res, 404, 'text/plain; charset=utf-8', 'not found');
    return fs.readFile(file, (error, data) => {
      if (error) return send(res, 404, 'text/plain; charset=utf-8', 'not found');
      const isConfig = path.relative(ROOT, file).toLowerCase() === 'config.js';
      return send(res, 200, TYPES[path.extname(file).toLowerCase()], isConfig ? configScript(data.toString('utf8')) : data);
    });
  });
  server.listen(port, '127.0.0.1', () => console.log(`ERP 로컬 서버: http://127.0.0.1:${port}`));
  return server;
}

module.exports = { loadCred, staticPath, allowedRequest, configScript, naverSync };
if (require.main === module) serve(Number(process.argv[2]) || 4207);
