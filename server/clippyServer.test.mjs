import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildGeminiRequestBody, describeVisit, getThinkingConfig } from './clippyGemini.mjs';
import path from 'node:path';
import { createClippyServer } from './index.mjs';
import { loadProjectsContext, loadPublicTextContext } from './publicContext.mjs';
import { createRateLimiter, getClientIp } from './rateLimiter.mjs';
import { createReplyTokens } from './replyToken.mjs';

const QUESTION = {
  message: 'Vous cherchez le CV ?',
  animation: 'wave',
  sound: 'balloon',
  expectsReply: true,
  replyPrompt: 'Votre réponse...',
  quickReplies: ['Oui'],
};
const ACTION = { action: { type: 'desktop:ready' }, context: { openApps: [], activeApp: null } };

function geminiReply(body, extra = {}) {
  return {
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] }, ...extra }],
    }),
  };
}

describe('API Clippy', () => {
  let server;
  let geminiFetch;

  const start = async (options = {}) => {
    server = createClippyServer({
      apiKey: 'test-key',
      models: ['principal', 'secours'],
      publicDir: null,
      projectsFile: null,
      fetchImpl: geminiFetch,
      dailyLimit: 100,
      trustedHops: 1,
      ...options,
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  };

  const post = async (body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/clippy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  beforeEach(() => {
    geminiFetch = vi.fn(async () => geminiReply(QUESTION));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await new Promise((resolve) => server.close(resolve));
  });

  it('refuse une réponse du visiteur sans invitation, sans appeler Gemini', async () => {
    await start();
    expect((await post({ ...ACTION, userReply: 'Bonjour' })).status).toBe(403);
    expect((await post({ ...ACTION, userReply: 'Bonjour', replyToken: 'a.b' })).status).toBe(403);
    expect(geminiFetch).not.toHaveBeenCalled();
  });

  it('accepte une seule réponse par invitation et clôt après deux échanges', async () => {
    await start();
    const question = await post(ACTION);
    expect(question.body.replyToken).toEqual(expect.any(String));

    const reply = { ...ACTION, userReply: 'Oui', replyToken: question.body.replyToken };
    const second = await post(reply);
    expect(second.status).toBe(200);
    expect(second.body.expectsReply).toBe(true);
    expect((await post(reply)).status).toBe(403);

    const last = await post({ ...ACTION, userReply: 'Encore', replyToken: second.body.replyToken });
    expect(last.body).toMatchObject({ expectsReply: false, replyToken: null, quickReplies: [] });

    const sent = JSON.parse(geminiFetch.mock.calls[2][1].body);
    expect(sent.contents.map((turn) => turn.role)).toEqual(['user', 'model', 'user', 'model', 'user']);
  });

  it('ne transmet une commande que sur demande du visiteur et si sa cible existe', async () => {
    const withCommand = (command, commandTarget) =>
      geminiFetch.mockImplementation(async () =>
        geminiReply({ ...QUESTION, command, commandTarget }),
      );
    const ask = async () => {
      const { body } = await post(ACTION);
      expect(body.command).toBeNull();
      const reply = { ...ACTION, userReply: 'Ouvre', replyToken: body.replyToken };
      return (await post(reply)).body.command;
    };
    await start();
    withCommand('open_app', 'cv');
    expect(await ask()).toEqual({ type: 'open_app', target: 'cv' });
    withCommand('open_app', 'excel');
    expect(await ask()).toBeNull();
    withCommand('open_link', 'https://exemple.test');
    expect(await ask()).toBeNull();
    withCommand('formater_c', '');
    expect(await ask()).toBeNull();
  });

  it('limite chaque visiteur même si X-Forwarded-For est falsifié', async () => {
    await start();
    const statuses = [];
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await post(ACTION, { 'X-Forwarded-For': `1.1.1.${i}, 9.9.9.9` })).status);
    }
    expect(statuses.filter((status) => status === 200)).toHaveLength(10);
    expect(statuses.slice(-2)).toEqual([429, 429]);
  });

  it('respecte le plafond quotidien', async () => {
    await start({ dailyLimit: 1 });
    expect((await post(ACTION)).status).toBe(200);
    expect((await post(ACTION)).status).toBe(429);
  });

  it('ne divulgue pas les détails des erreurs Gemini', async () => {
    geminiFetch = vi.fn(async () => ({ ok: false, status: 400, text: async () => 'secret interne' }));
    await start();
    const { status, body } = await post(ACTION);
    expect(status).toBe(502);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('bascule sur le modèle de secours quand le principal est saturé', async () => {
    geminiFetch = vi.fn(async (url) =>
      url.includes('/principal:')
        ? { ok: false, status: 503, text: async () => 'high demand' }
        : geminiReply(QUESTION),
    );
    await start();
    const { status, body } = await post(ACTION);
    expect(status).toBe(200);
    expect(body.message).toBe(QUESTION.message);
    expect(geminiFetch).toHaveBeenCalledTimes(2);
  });

  it('laisse renvoyer une réponse quand Gemini était en panne', async () => {
    await start();
    const { body } = await post(ACTION);
    const reply = { ...ACTION, userReply: 'Oui', replyToken: body.replyToken };
    geminiFetch.mockImplementation(async () => ({ ok: false, status: 503, text: async () => '' }));
    expect((await post(reply)).status).toBe(502);

    geminiFetch.mockImplementation(async () => geminiReply(QUESTION));
    expect((await post(reply)).status).toBe(200);
    expect((await post(reply)).status).toBe(403);
  });

  it('n’essaie pas le secours si la clé ou la requête est refusée', async () => {
    geminiFetch = vi.fn(async () => ({ ok: false, status: 400, text: async () => 'bad key' }));
    await start();
    expect((await post(ACTION)).status).toBe(502);
    expect(geminiFetch).toHaveBeenCalledTimes(1);
  });

  it('signale une réponse tronquée au lieu d’inventer une réplique', async () => {
    geminiFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"mess' }] }, finishReason: 'MAX_TOKENS' }],
      }),
    }));
    await start();
    expect((await post(ACTION)).status).toBe(502);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('MAX_TOKENS'));
  });
});

describe('contexte transmis à Gemini', () => {
  it('décrit le journal et ignore les champs et événements inconnus', () => {
    const text = describeVisit({
      action: { type: 'notepad:typing', payload: { document: 'motivation.txt', content: 'mon secret' } },
      journal: [
        { type: 'app:close', secondsAgo: 12, payload: { appId: 'keep-pushing', durationSeconds: 180 } },
        { type: 'inconnu', secondsAgo: 1 },
      ],
    });
    expect(text).toContain('il y a 12 s : ferme une fenêtre (appId="keep-pushing", durationSeconds=180)');
    expect(text).toContain('motivation.txt');
    expect(text).not.toContain('mon secret');
    expect(text).not.toContain('inconnu');
  });

  it('charge les fiches projets et les fichiers publics', async () => {
    const root = process.cwd();
    const projects = await loadProjectsContext(path.join(root, 'src/config/projectsConfig.ts'));
    expect(projects).toContain('Portfolio Windows XP');
    expect(projects).not.toMatch(/^\s*\/\//m);

    const files = await loadPublicTextContext(path.join(root, 'public'));
    expect(files).toContain('public/files/motivation.txt');
    expect(files).toMatch(/public\/doc\/.+\.md/);
  });

  it('réduit la réflexion au niveau accepté par chaque modèle', () => {
    expect(getThinkingConfig('gemini-3.6-flash')).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(getThinkingConfig('gemini-3.8-flash')).toEqual({ thinkingLevel: 'LOW' });
    expect(getThinkingConfig('gemini-2.5-flash')).toBeUndefined();
  });

  it('termine toujours la conversation par un tour utilisateur', () => {
    const { contents } = buildGeminiRequestBody({
      payload: ACTION,
      turns: [{ role: 'model', text: 'Une question ?' }],
    });
    expect(contents.map((turn) => turn.role)).toEqual(['user']);
  });
});

describe('jetons et limites', () => {
  it('rejette un jeton falsifié ou expiré', () => {
    const tokens = createReplyTokens('secret');
    const token = tokens.issue([], 0);
    expect(createReplyTokens('autre').redeem(token, 1)).toBeNull();
    expect(tokens.redeem(token, 11 * 60 * 1000)).toBeNull();
    expect(tokens.redeem(token, 1)).toEqual([]);
  });

  it('retient l’adresse ajoutée par le premier proxy de confiance', () => {
    const req = { headers: { 'x-forwarded-for': 'faux, visiteur, proxy' }, socket: {} };
    expect(getClientIp(req, 1)).toBe('proxy');
    expect(getClientIp(req, 2)).toBe('visiteur');
  });

  it('réinitialise les compteurs après la fenêtre', () => {
    const limiter = createRateLimiter({ perMinute: 1, perDay: 1 });
    expect(limiter.allowVisitor('a', 100_000)).toBe(true);
    expect(limiter.allowVisitor('a', 100_001)).toBe(false);
    expect(limiter.allowVisitor('a', 170_000)).toBe(true);
  });
});
