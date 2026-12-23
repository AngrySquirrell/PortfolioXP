const WINDOW_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Identifie le visiteur sans faire confiance aux valeurs qu'il peut forger : seules les
 * `trustedHops` dernières entrées de X-Forwarded-For ont été ajoutées par nos propres proxys.
 */
export function getClientIp(req, trustedHops = 1) {
  const forwarded = String(req.headers['x-forwarded-for'] || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (trustedHops > 0 && forwarded.length > 0) {
    return forwarded[Math.max(0, forwarded.length - trustedHops)];
  }
  return req.socket.remoteAddress || 'unknown';
}

/** Limite les requêtes par visiteur (fenêtre d'une minute) et le total d'appels Gemini par jour. */
export function createRateLimiter({ perMinute, perDay }) {
  const hits = new Map();
  let lastPurge = 0;
  let day = { start: 0, count: 0 };

  return {
    allowVisitor(ip, now = Date.now()) {
      if (now - lastPurge > WINDOW_MS) {
        for (const [key, entry] of hits) {
          if (now - entry.start > WINDOW_MS) hits.delete(key);
        }
        lastPurge = now;
      }
      const entry = hits.get(ip);
      if (!entry || now - entry.start > WINDOW_MS) {
        hits.set(ip, { start: now, count: 1 });
        return true;
      }
      entry.count += 1;
      return entry.count <= perMinute;
    },
    consumeDailyBudget(now = Date.now()) {
      if (now - day.start > DAY_MS) day = { start: now, count: 0 };
      if (day.count >= perDay) return false;
      day.count += 1;
      return true;
    },
  };
}
