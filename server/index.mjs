import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { requestClippyFromGemini } from './clippyGemini.mjs';

const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
const PUBLIC_DIR = process.env.PUBLIC_DIR
  ? path.resolve(process.env.PUBLIC_DIR)
  : path.resolve(process.cwd(), 'public');

const MAX_BODY_BYTES = 24 * 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    ipHits.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return true;
  }
  entry.count += 1;
  return false;
}

function sendJson(res, statusCode, body) {
  const json = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const err = new Error('Invalid JSON');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

export function createClippyServer({
  apiKey = GEMINI_API_KEY,
  model = GEMINI_MODEL,
  publicDir = PUBLIC_DIR,
} = {}) {
  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        configured: Boolean(apiKey),
        model,
      });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/clippy') {
      const clientIp =
        String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
        req.socket.remoteAddress ||
        'unknown';

      if (isRateLimited(clientIp)) {
        sendJson(res, 429, { error: 'Trop de requêtes vers Clippy, réessayez dans un instant.' });
        return;
      }

      if (!apiKey) {
        sendJson(res, 503, { error: 'GEMINI_API_KEY non configurée sur le serveur.' });
        return;
      }

      try {
        const payload = await readJsonBody(req);
        const result = await requestClippyFromGemini(payload, {
          apiKey,
          model,
          publicDir,
        });
        sendJson(res, 200, result);
      } catch (err) {
        const statusCode = Number(err?.statusCode) || 500;
        sendJson(res, statusCode, {
          error: err instanceof Error ? err.message : 'Erreur interne Clippy',
        });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMainModule) {
  const server = createClippyServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[clippy-api] listening on :${PORT} (model=${GEMINI_MODEL}, configured=${Boolean(
        GEMINI_API_KEY,
      )})`,
    );
  });
}
