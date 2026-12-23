import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

const TOKEN_TTL_MS = 10 * 60 * 1000;

/**
 * Jetons d'invitation : Clippy en émet un quand il pose une question, et le visiteur ne peut
 * répondre qu'avec un jeton valide et jamais utilisé. L'échange y est signé, donc infalsifiable.
 */
export function createReplyTokens(secret = randomBytes(32)) {
  const used = new Map();
  const sign = (body) => createHmac('sha256', secret).update(body).digest('base64url');

  return {
    issue(turns, now = Date.now()) {
      const body = Buffer.from(
        JSON.stringify({ id: randomUUID(), exp: now + TOKEN_TTL_MS, turns }),
      ).toString('base64url');
      return `${body}.${sign(body)}`;
    },
    /** Retourne les tours de l'échange, ou `null` si le jeton est absent, falsifié, expiré ou déjà utilisé. */
    redeem(token, now = Date.now()) {
      if (typeof token !== 'string') return null;
      const [body, signature] = token.split('.');
      if (!body || !signature) return null;
      const expected = Buffer.from(sign(body));
      const received = Buffer.from(signature);
      if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

      const { id, exp, turns } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      for (const [usedId, usedExp] of used) {
        if (usedExp < now) used.delete(usedId);
      }
      if (exp < now || used.has(id)) return null;
      used.set(id, exp);
      return turns;
    },
    /** Rend de nouveau utilisable un jeton déjà validé, quand Clippy n'a pas pu répondre. */
    release(token) {
      const { id } = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
      used.delete(id);
    },
  };
}
