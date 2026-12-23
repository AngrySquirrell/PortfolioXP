import {
  CLIPPY_ANIMATIONS,
  CLIPPY_RESPONSE_SCHEMA,
  CLIPPY_SOUNDS,
  CLIPPY_SYSTEM_PROMPT,
} from './clippyPrompt.mjs';
import { getPublicPdfParts, loadProjectsContext, loadPublicTextContext } from './publicContext.mjs';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const REQUEST_TIMEOUT_MS = 8_000;
/** Au-delà, on répond sans le CV plutôt que de faire attendre le visiteur. */
const PDF_WAIT_MS = 2_500;
export const MAX_USER_REPLY_LEN = 400;
const MAX_MESSAGE_LEN = 380;
const MAX_JOURNAL_ENTRIES = 20;
const MAX_PREVIOUS_MESSAGES = 3;

/** Libellés des événements ; tout type absent de cette liste est ignoré. */
const ACTION_LABELS = {
  'desktop:ready': 'arrive sur le bureau',
  'app:open': 'ouvre une fenêtre',
  'app:close': 'ferme une fenêtre',
  'notepad:typing': 'écrit dans le Bloc-notes (contenu privé, non transmis)',
  'projets:inspect': 'consulte une fiche projet',
  'doc:open': 'lit un document',
  'ie:navigate': 'navigue dans Internet Explorer',
  'keep-pushing:milestone': 'conduit dans keep-pushing.exe',
  'desktop:minimize_all': 'réduit toutes les fenêtres',
  'desktop:idle': 'ne fait plus rien',
};

/** Seuls ces champs sont transmis au modèle. */
const PAYLOAD_KEYS = [
  'appId',
  'title',
  'project',
  'summary',
  'stack',
  'document',
  'host',
  'kind',
  'speedKmh',
  'durationSeconds',
];

function cleanText(value, maxLen) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maxLen) : '';
}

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

  const replyPrompt = expectsReply
    ? cleanText(obj.replyPrompt, 60) || 'Répondre à Clippy...'
    : null;

  const quickReplies =
    expectsReply && Array.isArray(obj.quickReplies)
      ? obj.quickReplies
          .map((item) => cleanText(item, 32))
          .filter(Boolean)
          .slice(0, 3)
      : [];

  return { message, animation, sound, expectsReply, replyPrompt, quickReplies };
}

function describeAction(action) {
  const label = ACTION_LABELS[action?.type];
  if (!label) return '';
  const payload = action.payload && typeof action.payload === 'object' ? action.payload : {};
  const details = PAYLOAD_KEYS.flatMap((key) => {
    const value = payload[key];
    if (typeof value === 'number' && Number.isFinite(value)) return [`${key}=${Math.round(value)}`];
    const text = cleanText(value, 200);
    return text ? [`${key}="${text}"`] : [];
  });
  return details.length > 0 ? `${label} (${details.join(', ')})` : label;
}

/** Résume pour le modèle ce que le visiteur a fait, sans jamais recopier de champ inattendu. */
export function describeVisit(payload) {
  const ctx = payload?.context ?? {};
  const openApps = (Array.isArray(ctx.openApps) ? ctx.openApps : [])
    .slice(0, 10)
    .map((id) => cleanText(id, 30))
    .filter(Boolean)
    .join(', ');

  const lines = [
    `Action qui te fait réagir : le visiteur ${describeAction(payload?.action) || 'explore le bureau'}`,
    `Fenêtres ouvertes : ${openApps || 'aucune'}`,
    `Fenêtre active : ${cleanText(ctx.activeApp, 30) || 'aucune'}`,
  ];

  const journal = (Array.isArray(payload?.journal) ? payload.journal : [])
    .slice(-MAX_JOURNAL_ENTRIES)
    .flatMap((entry) => {
      const description = describeAction(entry);
      const secondsAgo = Math.max(0, Math.round(Number(entry?.secondsAgo) || 0));
      return description ? [`- il y a ${secondsAgo} s : ${description}`] : [];
    });
  if (journal.length > 0) {
    lines.push('Journal de la visite (du plus ancien au plus récent) :', ...journal);
  }

  const previous = (Array.isArray(payload?.previousMessages) ? payload.previousMessages : [])
    .slice(-MAX_PREVIOUS_MESSAGES)
    .map((text) => cleanText(text, 160))
    .filter(Boolean);
  if (previous.length > 0) {
    lines.push('Tes dernières répliques (ne les répète pas) :', ...previous.map((text) => `- ${text}`));
  }

  if (payload?.manualRequest === true) {
    lines.push("Note : le visiteur a explicitement cliqué sur « Donner une astuce ».");
  }

  return lines.join('\n');
}

/**
 * Construit le corps de requête Gemini `generateContent` : system prompt, fichiers publics,
 * résumé de la visite et, si Clippy a invité le visiteur à répondre, l'échange en cours.
 */
export function buildGeminiRequestBody({ payload, turns = [], userReply = '', publicText, pdfParts }) {
  const systemText = publicText
    ? `${CLIPPY_SYSTEM_PROMPT}\n\n## Contenus réels du portfolio\n${publicText}`
    : CLIPPY_SYSTEM_PROMPT;

  const contents = [
    { role: 'user', parts: [...(pdfParts ?? []), { text: describeVisit(payload) }] },
  ];

  // Gemini 3.5 refuse une conversation terminée par le modèle : l'échange n'est joint qu'avec une réponse.
  if (userReply) {
    for (const turn of turns) {
      contents.push({ role: turn.role, parts: [{ text: turn.text }] });
    }
    contents.push({
      role: 'user',
      parts: [{ text: `Réponse du visiteur à ta question : "${userReply}"` }],
    });
  }

  return {
    systemInstruction: { parts: [{ text: systemText }] },
    contents,
    generationConfig: {
      // Inclut les tokens de réflexion : une limite trop basse tronquerait le JSON.
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      responseJsonSchema: CLIPPY_RESPONSE_SCHEMA,
    },
  };
}

function upstreamError(message) {
  const err = new Error(message);
  err.statusCode = 502;
  return err;
}

async function loadPdfPartsQuickly(publicDir, apiKey, fetchImpl) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve([]), PDF_WAIT_MS);
  });
  try {
    return await Promise.race([getPublicPdfParts(publicDir, apiKey, fetchImpl), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Appelle l'API Google Gemini pour générer une réplique structurée de Clippy.
 */
export async function requestClippyFromGemini(
  { payload, turns, userReply },
  { apiKey, model = DEFAULT_MODEL, publicDir, projectsFile, fetchImpl = fetch },
) {
  const [filesText, projectsText, pdfParts] = await Promise.all([
    publicDir ? loadPublicTextContext(publicDir) : '',
    projectsFile ? loadProjectsContext(projectsFile) : '',
    publicDir ? loadPdfPartsQuickly(publicDir, apiKey, fetchImpl) : [],
  ]);
  const publicText = [projectsText, filesText].filter(Boolean).join('\n\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(
      buildGeminiRequestBody({ payload, turns, userReply, publicText, pdfParts }),
    ),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw upstreamError(`Gemini HTTP ${response.status}: ${errorText.slice(0, 300)}`);
  }

  const data = await response.json();
  const candidate = data?.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .filter((part) => typeof part.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('');

  try {
    return sanitizeClippyResponse(JSON.parse(rawText));
  } catch {
    throw upstreamError(
      `Réponse Gemini vide ou tronquée (finishReason=${candidate?.finishReason ?? 'inconnu'})`,
    );
  }
}
