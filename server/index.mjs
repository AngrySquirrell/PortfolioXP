import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_FALLBACK_MODELS,
  DEFAULT_MODEL,
  MAX_USER_REPLY_LEN,
  requestClippyFromGemini,
} from './clippyGemini.mjs';
import { getPublicPdfParts } from './publicContext.mjs';
import { createRateLimiter, getClientIp } from './rateLimiter.mjs';
import { createReplyTokens } from './replyToken.mjs';

function readNumberEnv(name, fallback) {
  const raw = (process.env[name] || '').trim();
  const value = Number(raw);
  return raw && Number.isFinite(value) && value >= 0 ? value : fallback;
}

const PORT = readNumberEnv('PORT', 3001);
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
/** Modèle principal puis modèles de secours, sans doublon. Une liste vide désactive le secours. */
const GEMINI_MODELS = [
  ...new Set([
    (process.env.GEMINI_MODEL || '').trim() || DEFAULT_MODEL,
    ...(process.env.GEMINI_FALLBACK_MODELS ?? DEFAULT_FALLBACK_MODELS.join(','))
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
  ]),
];
const PUBLIC_DIR = process.env.PUBLIC_DIR
  ? path.resolve(process.env.PUBLIC_DIR)
  : path.resolve(process.cwd(), 'public');
const PROJECTS_FILE = path.resolve(process.cwd(), 'src/config/projectsConfig.ts');

const MAX_BODY_BYTES = 24 * 1024;
const REQUESTS_PER_MINUTE = 10;
/** Nombre de réponses du visiteur après lequel Clippy clôt l'échange. */
const MAX_REPLIES_PER_EXCHANGE = 2;

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.expose = true;
  return err;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total <= MAX_BODY_BYTES) chunks.push(chunk);
    });
    req.on('end', () => {
      if (total > MAX_BODY_BYTES) {
        reject(httpError(413, 'Requête trop volumineuse.'));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(httpError(400, 'JSON invalide.'));
      }
    });
    req.on('error', reject);
  });
}

export function createClippyServer({
  apiKey = GEMINI_API_KEY,
  models = GEMINI_MODELS,
  publicDir = PUBLIC_DIR,
  projectsFile = PROJECTS_FILE,
  trustedHops = readNumberEnv('TRUSTED_PROXY_HOPS', 1),
  dailyLimit = readNumberEnv('CLIPPY_DAILY_LIMIT', 500),
  fetchImpl = fetch,
} = {}) {
  const limiter = createRateLimiter({ perMinute: REQUESTS_PER_MINUTE, perDay: dailyLimit });
  const replyTokens = createReplyTokens();

  async function handleClippy(req) {
    if (!limiter.allowVisitor(getClientIp(req, trustedHops))) {
      throw httpError(429, 'Trop de requêtes vers Clippy, réessayez dans un instant.');
    }
    if (!apiKey) {
      throw httpError(503, 'GEMINI_API_KEY non configurée sur le serveur.');
    }
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
      throw httpError(415, 'Contenu JSON attendu.');
    }

    const payload = await readJsonBody(req);
    const userReply =
      typeof payload?.userReply === 'string'
        ? payload.userReply.trim().slice(0, MAX_USER_REPLY_LEN)
        : '';
    const turns = userReply ? replyTokens.redeem(payload.replyToken) : [];
    if (!turns) {
      throw httpError(403, "Clippy n'attend pas de réponse.");
    }

    let result;
    try {
      if (!limiter.consumeDailyBudget()) {
        throw httpError(429, 'Clippy a trop parlé pour aujourd’hui.');
      }
      result = await requestClippyFromGemini(
        { payload, turns, userReply },
        { apiKey, models, publicDir, projectsFile, fetchImpl },
      );
    } catch (err) {
      // Le visiteur doit pouvoir renvoyer sa réponse après une panne.
      if (userReply) replyTokens.release(payload.replyToken);
      throw err;
    }

    // Clippy n'agit que si le visiteur vient de le lui demander.
    if (!userReply) result.command = null;

    const nextTurns = userReply ? [...turns, { role: 'user', text: userReply }] : [];
    const repliesCount = nextTurns.filter((turn) => turn.role === 'user').length;
    if (!result.expectsReply || repliesCount >= MAX_REPLIES_PER_EXCHANGE) {
      return {
        ...result,
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
        replyToken: null,
      };
    }
    return {
      ...result,
      replyToken: replyTokens.issue([...nextTurns, { role: 'model', text: result.message }]),
    };
  }

  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      sendJson(res, 200, { ok: true, configured: Boolean(apiKey), models });
      return;
    }
    if (req.method !== 'POST' || urlPath !== '/api/clippy') {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }

    try {
      sendJson(res, 200, await handleClippy(req));
    } catch (err) {
      // Le détail des pannes Gemini reste dans les logs du serveur.
      if (!err?.expose) console.error('[clippy-api]', err instanceof Error ? err.message : err);
      sendJson(res, Number(err?.statusCode) || 500, {
        error: err?.expose ? err.message : 'Clippy est momentanément indisponible.',
      });
    }
  });
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMainModule) {
  createClippyServer().listen(PORT, '0.0.0.0', () => {
    console.log(
      `[clippy-api] listening on :${PORT} (models=${GEMINI_MODELS.join(' > ')}, configured=${Boolean(
        GEMINI_API_KEY,
      )})`,
    );
  });
  // Envoie le CV à Gemini dès le démarrage pour ne pas ralentir la première réplique.
  void getPublicPdfParts(PUBLIC_DIR, GEMINI_API_KEY);
}
