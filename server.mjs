import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const TDX_TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function readBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isAllowedTarget(rawUrl, expectedHost, expectedPrefix) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && u.hostname === expectedHost && u.pathname.startsWith(expectedPrefix);
  } catch {
    return false;
  }
}

async function handleProxy(req, res, urlObj) {
  // Handle CORS preflight cleanly if accessed from a separate dev origin
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept'
    });
    res.end();
    return;
  }

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  };

  try {
    if (urlObj.pathname === '/proxy/tdx-token' && req.method === 'POST') {
      const body = await readBody(req);
      const upstream = await fetch(TDX_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        ...corsHeaders,
        'Content-Type': upstream.headers.get('content-type') || 'application/json'
      });
      res.end(text);
      return;
    }

    if (urlObj.pathname === '/proxy/tdx' && req.method === 'GET') {
      const target = urlObj.searchParams.get('url') || '';
      if (!isAllowedTarget(target, 'tdx.transportdata.tw', '/api/')) {
        sendJson(res, 400, { error: '不允許的 TDX 代理目標網址' });
        return;
      }
      const headers = { Accept: 'application/json' };
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      const upstream = await fetch(target, { headers });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        ...corsHeaders,
        'Content-Type': upstream.headers.get('content-type') || 'application/json'
      });
      res.end(text);
      return;
    }

    if (urlObj.pathname === '/proxy/cwa' && req.method === 'GET') {
      const target = urlObj.searchParams.get('url') || '';
      if (!isAllowedTarget(target, 'opendata.cwa.gov.tw', '/api/')) {
        sendJson(res, 400, { error: '不允許的 CWA 代理目標網址' });
        return;
      }
      const upstream = await fetch(target, { headers: { Accept: 'application/json' } });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        ...corsHeaders,
        'Content-Type': upstream.headers.get('content-type') || 'application/json'
      });
      res.end(text);
      return;
    }

    sendJson(res, 404, { error: 'Unknown proxy endpoint' });
  } catch (err) {
    sendJson(res, 502, { error: String(err?.message || err) });
  }
}

function serveStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const resolved = path.normalize(path.join(__dirname, reqPath));
  if (!resolved.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': mime };
    if (ext === '.html' || reqPath === '/sw.js') {
      headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(200, headers);
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (urlObj.pathname.startsWith('/proxy/')) {
    handleProxy(req, res, urlObj);
    return;
  }
  serveStatic(req, res, urlObj);
});

server.listen(PORT, HOST, () => {
  console.log(`Commute PWA server running at http://${HOST}:${PORT}`);
});
