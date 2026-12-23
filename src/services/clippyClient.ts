import { getFallbackClippyResponse } from '../config/clippyConfig';
import type { ClippyAiResponse, ClippyRequestPayload } from '../types/clippy';

const CLIENT_TIMEOUT_MS = 12_000;

function isValidClippyAiResponse(value: unknown): value is ClippyAiResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ClippyAiResponse>;
  return (
    typeof candidate.message === 'string' &&
    candidate.message.trim().length > 0 &&
    typeof candidate.expectsReply === 'boolean' &&
    Array.isArray(candidate.quickReplies)
  );
}

/**
 * Interroge le proxy backend `/api/clippy` (Google Gemini) avec repli transparent
 * sur les astuces locales si l'API est absente, désactivée ou en erreur.
 */
export async function fetchClippyReaction(
  payload: ClippyRequestPayload,
): Promise<ClippyAiResponse> {
  // Question posée par une réplique locale : le serveur n'a pas d'invitation à honorer.
  if (payload.userReply && !payload.replyToken) {
    return getFallbackClippyResponse(payload.action, payload.userReply);
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/clippy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data: unknown = await res.json();
    if (!isValidClippyAiResponse(data)) {
      throw new Error('Réponse Clippy invalide');
    }
    return data;
  } catch {
    return getFallbackClippyResponse(payload.action, payload.userReply);
  } finally {
    window.clearTimeout(timeoutId);
  }
}
