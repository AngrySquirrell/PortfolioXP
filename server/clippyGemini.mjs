import {
  CLIPPY_ANIMATIONS,
  CLIPPY_APP_IDS,
  CLIPPY_COMMANDS,
  CLIPPY_LINK_IDS,
  CLIPPY_RESPONSE_SCHEMA,
  CLIPPY_SOUNDS,
  CLIPPY_SYSTEM_PROMPT,
} from './clippyPrompt.mjs';
import { getPublicPdfParts, loadProjectsContext, loadPublicTextContext } from './publicContext.mjs';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
/** Modèles de secours, essayés dans l'ordre quand le principal est saturé ou en panne. */
export const DEFAULT_FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.6-flash'];
const MINIMAL_THINKING_MODELS = new Set([DEFAULT_MODEL, ...DEFAULT_FALLBACK_MODELS]);
/** Budget total, inférieur au délai du navigateur (24 s) même après l'attente du CV. */
const TOTAL_TIMEOUT_MS = 20_000;
const ATTEMPT_TIMEOUT_MS = 8_000;
const MIN_ATTEMPT_MS = 2_000;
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

/** Ne retient qu'une commande connue, avec une cible plausible. */
function sanitizeCommand(type, rawTarget) {
  if (type === 'none' || !CLIPPY_COMMANDS.includes(type)) return null;
  if (type === 'minimize_all') return { type, target: '' };
  const target = cleanText(rawTarget, 60);
  if (!target) return null;
  if ((type === 'open_app' || type === 'close_app') && !CLIPPY_APP_IDS.includes(target)) return null;
  if (type === 'open_link' && !CLIPPY_LINK_IDS.includes(target)) return null;
  return { type, target };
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

  const command = sanitizeCommand(obj.command, obj.commandTarget);

  return { message, animation, sound, expectsReply, replyPrompt, quickReplies, command };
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

/** Pannes propres à un modèle : un autre peut réussir. Une clé ou une requête invalide échouerait partout. */
function isModelUnavailable(status) {
  return status === 404 || status === 408 || status === 429 || status >= 500;
}

/** Une bulle n'exige pas de raisonnement : on réduit la réflexion, qui ralentit la réponse. */
export function getThinkingConfig(model) {
  if (MINIMAL_THINKING_MODELS.has(model)) return { thinkingLevel: 'MINIMAL' };
  // Les modèles antérieurs à Gemini 3 refusent ce réglage ; certains récents n'ont pas « minimal ».
  return /^gemini-([3-9]|\d{2})/.test(model) ? { thinkingLevel: 'LOW' } : undefined;
}

async function callModel(model, requestBody, { apiKey, fetchImpl, timeoutMs }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      ...requestBody,
      generationConfig: {
        ...requestBody.generationConfig,
        thinkingConfig: getThinkingConfig(model),
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    const err = upstreamError(
      `HTTP ${response.status} ${errorText.replace(/\s+/g, ' ').slice(0, 300)}`,
    );
    err.isFatal = !isModelUnavailable(response.status);
    throw err;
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
      `réponse vide ou tronquée (finishReason=${candidate?.finishReason ?? 'inconnu'})`,
    );
  }
}

/**
 * Demande une réplique structurée à Gemini, en essayant chaque modèle dans l'ordre
 * tant que le précédent est indisponible et qu'il reste du temps.
 */
export async function requestClippyFromGemini(
  { payload, turns, userReply },
  { apiKey, models = [DEFAULT_MODEL], publicDir, projectsFile, fetchImpl = fetch },
) {
  const [filesText, projectsText, pdfParts] = await Promise.all([
    publicDir ? loadPublicTextContext(publicDir) : '',
    projectsFile ? loadProjectsContext(projectsFile) : '',
    publicDir ? loadPdfPartsQuickly(publicDir, apiKey, fetchImpl) : [],
  ]);
  const publicText = [projectsText, filesText].filter(Boolean).join('\n\n');
  const requestBody = buildGeminiRequestBody({
    payload,
    turns,
    userReply,
    publicText,
    pdfParts,
  });

  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  for (const model of models) {
    const startedAt = Date.now();
    const remainingMs = deadline - startedAt;
    if (remainingMs < MIN_ATTEMPT_MS) break;
    try {
      const result = await callModel(model, requestBody, {
        apiKey,
        fetchImpl,
        timeoutMs: Math.min(ATTEMPT_TIMEOUT_MS, remainingMs),
      });
      console.log(`[clippy-api] ${model} : réponse en ${Date.now() - startedAt} ms`);
      return result;
    } catch (err) {
      const reason = err instanceof Error ? err.message : err;
      console.error(`[clippy-api] ${model} : ${reason} (après ${Date.now() - startedAt} ms)`);
      if (err?.isFatal) break;
    }
  }
  throw upstreamError(`Aucun modèle Gemini n'a répondu (${models.join(', ')})`);
}
