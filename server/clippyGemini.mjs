import {
  CLIPPY_ANIMATIONS,
  CLIPPY_RESPONSE_SCHEMA,
  CLIPPY_SOUNDS,
  CLIPPY_SYSTEM_PROMPT,
} from './clippyPrompt.mjs';
import { getPublicPdfParts, loadPublicTextContext } from './publicContext.mjs';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_HISTORY_TURNS = 6;
const MAX_USER_REPLY_LEN = 400;
const MAX_MESSAGE_LEN = 380;

/**
 * Assainit la réponse JSON retournée par Gemini pour respecter strictement le contrat UI.
 */
export function sanitizeClippyResponse(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const rawMessage = typeof obj.message === 'string' ? obj.message.trim() : '';
  const message = (rawMessage || "Il semble que vous exploriez le portfolio ! Besoin d'un conseil ?").slice(
    0,
    MAX_MESSAGE_LEN,
  );

  const animation = CLIPPY_ANIMATIONS.includes(obj.animation) ? obj.animation : 'idle';
  const sound = CLIPPY_SOUNDS.includes(obj.sound) ? obj.sound : 'balloon';
  const expectsReply = obj.expectsReply === true;

  const replyPrompt =
    expectsReply && typeof obj.replyPrompt === 'string' && obj.replyPrompt.trim()
      ? obj.replyPrompt.trim().slice(0, 60)
      : expectsReply
        ? 'Répondre à Clippy...'
        : null;

  const quickReplies =
    expectsReply && Array.isArray(obj.quickReplies)
      ? obj.quickReplies
          .filter((item) => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, 32))
          .slice(0, 3)
      : [];

  return {
    message,
    animation,
    sound,
    expectsReply,
    replyPrompt,
    quickReplies,
  };
}

function formatActionDescription(payload) {
  const action = payload?.action ?? { type: 'desktop:idle' };
  const ctx = payload?.context ?? {};
  const openApps = Array.isArray(ctx.openApps) ? ctx.openApps.slice(0, 10).join(', ') : '';
  const activeApp = typeof ctx.activeApp === 'string' ? ctx.activeApp : 'aucune';

  const lines = [
    `Événement déclencheur : ${String(action.type ?? 'unknown')}`,
    `Détails de l'action : ${JSON.stringify(action.payload ?? {}).slice(0, 600)}`,
    `Fenêtres ouvertes : ${openApps || 'aucune'}`,
    `Fenêtre active : ${activeApp}`,
  ];

  if (typeof ctx.activeProjectSummary === 'string' && ctx.activeProjectSummary.trim()) {
    lines.push(`Projet consulté : ${ctx.activeProjectSummary.trim().slice(0, 500)}`);
  }
  if (typeof ctx.notepadExcerpt === 'string' && ctx.notepadExcerpt.trim()) {
    lines.push(`Extrait Bloc-notes actuel : ${ctx.notepadExcerpt.trim().slice(0, 400)}`);
  }
  if (payload?.manualRequest === true) {
    lines.push("Note : l'utilisateur a explicitement cliqué sur « Donner une astuce ».");
  }

  return lines.join('\n');
}

/**
 * Construit le corps de requête Gemini `generateContent` en incluant le system prompt,
 * les fichiers texte de `public/`, les éventuels PDFs (CV) et l'historique d'échange.
 */
export function buildGeminiRequestBody({ payload, publicText, pdfParts }) {
  const systemText = publicText
    ? `${CLIPPY_SYSTEM_PROMPT}\n\n## Contenus des fichiers publics du portfolio\n${publicText}`
    : CLIPPY_SYSTEM_PROMPT;

  const contents = [];
  const baseParts = [];

  for (const pdfPart of pdfParts ?? []) {
    baseParts.push(pdfPart);
  }
  baseParts.push({ text: formatActionDescription(payload) });
  contents.push({ role: 'user', parts: baseParts });

  const history = Array.isArray(payload?.history) ? payload.history.slice(-MAX_HISTORY_TURNS) : [];
  for (const turn of history) {
    if (!turn || typeof turn.text !== 'string' || !turn.text.trim()) continue;
    contents.push({
      role: turn.role === 'model' ? 'model' : 'user',
      parts: [{ text: turn.text.trim().slice(0, MAX_USER_REPLY_LEN) }],
    });
  }

  if (typeof payload?.userReply === 'string' && payload.userReply.trim()) {
    contents.push({
      role: 'user',
      parts: [
        {
          text: `Réponse de l'utilisateur à ta question précédente : "${payload.userReply
            .trim()
            .slice(0, MAX_USER_REPLY_LEN)}"`,
        },
      ],
    });
  }

  return {
    systemInstruction: {
      parts: [{ text: systemText }],
    },
    contents,
    generationConfig: {
      temperature: 0.85,
      maxOutputTokens: 350,
      responseMimeType: 'application/json',
      responseSchema: CLIPPY_RESPONSE_SCHEMA,
    },
  };
}

/**
 * Appelle l'API Google Gemini pour générer une réplique structurée de Clippy.
 */
export async function requestClippyFromGemini(
  payload,
  { apiKey, model = DEFAULT_MODEL, publicDir, fetchImpl = fetch } = {},
) {
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY manquante');
    err.statusCode = 503;
    throw err;
  }

  const [publicText, pdfParts] = await Promise.all([
    publicDir ? loadPublicTextContext(publicDir) : Promise.resolve(''),
    publicDir ? getPublicPdfParts(publicDir, apiKey, fetchImpl) : Promise.resolve([]),
  ]);

  const requestBody = buildGeminiRequestBody({ payload, publicText, pdfParts });
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const err = new Error(`Gemini HTTP ${response.status}: ${errorText.slice(0, 200)}`);
      err.statusCode = 502;
      throw err;
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof rawText !== 'string' || !rawText.trim()) {
      const err = new Error('Réponse Gemini vide');
      err.statusCode = 502;
      throw err;
    }

    const parsed = JSON.parse(rawText);
    return sanitizeClippyResponse(parsed);
  } finally {
    clearTimeout(timeoutId);
  }
}
