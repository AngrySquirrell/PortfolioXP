import type { ClippyAction, ClippyActionType, ClippyAiResponse } from '../types/clippy';

export const CLIPPY_RATE_LIMIT = {
  /** Délai minimal entre deux réactions spontanées de Clippy. */
  globalCooldownMs: 35_000,
  /** Silence forcé lorsque l'utilisateur ferme ou met en sourdine une bulle. */
  snoozeCooldownMs: 120_000,
  /** Délai après l'arrivée sur le bureau avant le message d'accueil. */
  initialGreetingDelayMs: 4_000,
  /** Durée d'inactivité avant une éventuelle suggestion spontanée. */
  idleThresholdMs: 55_000,
  /** Plafond de réactions automatiques par session pour rester discret. */
  maxAutoReactionsPerSession: 12,
} as const;

/** Nombre d'actions récentes du visiteur conservées pour le modèle. */
export const CLIPPY_JOURNAL_SIZE = 20;

/** Avertissements affichés quand la réponse du visiteur n'a pas pu être traitée. */
export const CLIPPY_REPLY_ERRORS = {
  retry:
    'Désolé, je n’ai pas pu traiter votre réponse : le service est momentanément indisponible. Votre texte est conservé, vous pouvez réessayer.',
  expired:
    'Désolé, votre réponse n’a pas pu être envoyée : ma question a expiré. Cliquez sur moi si vous voulez une autre astuce.',
} as const;

/** Clé localStorage mémorisant si le visiteur a masqué Clippy. */
export const CLIPPY_VISIBILITY_KEY = 'portfolio_winxp_clippy_visibility';

export interface ClippyActionRule {
  /** Probabilité de déclenchement (0..1) si tous les cooldowns sont passés. */
  probability: number;
  /** Probabilité réduite si la même signature d'action a déjà été vue. */
  repeatProbability?: number;
  /** Si true, n'est déclenchée qu'une seule fois pour une même signature. */
  oncePerSignature?: boolean;
}

export const CLIPPY_ACTION_RULES: Record<ClippyActionType, ClippyActionRule> = {
  'desktop:ready': { probability: 1, oncePerSignature: true },
  'app:open': { probability: 0.55, repeatProbability: 0.12 },
  'app:close': { probability: 0.14, repeatProbability: 0.05 },
  'notepad:typing': { probability: 0.5, oncePerSignature: true },
  'projets:inspect': { probability: 0.5, repeatProbability: 0.15 },
  'doc:open': { probability: 0.45, repeatProbability: 0.1 },
  'ie:navigate': { probability: 0.65, repeatProbability: 0.15 },
  'keep-pushing:milestone': { probability: 0.78, oncePerSignature: true },
  'desktop:minimize_all': { probability: 0.35, oncePerSignature: true },
  'desktop:idle': { probability: 0.55 },
};

const FALLBACK_BANK: Record<ClippyActionType, ClippyAiResponse[]> = {
  'desktop:ready': [
    {
      message:
        'Il semble que vous visitiez un portfolio Windows XP ! Vous cherchez plutôt le CV, les projets ou un tour de 1000tipla ?',
      animation: 'wave',
      sound: 'balloon',
      expectsReply: true,
      replyPrompt: 'Dites-moi ce que vous cherchez...',
      quickReplies: ['Voir le CV', 'Découvrir les projets'],
    },
    {
      message:
        'Bonjour ! Double-cliquez sur une icône du bureau, ou cliquez sur moi si vous voulez une astuce.',
      animation: 'wave',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'app:open': [
    {
      message:
        'Vous pouvez déplacer et redimensionner toutes les fenêtres XP, ou double-cliquer sur leur barre de titre pour les agrandir !',
      animation: 'think',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
    {
      message:
        'Il semble que vous ouvriez une fenêtre ! Voulez-vous un rapide résumé de ce que contient ce portfolio ?',
      animation: 'alert',
      sound: 'notify',
      expectsReply: true,
      replyPrompt: 'Votre question...',
      quickReplies: ['Oui, résume-moi', 'Non merci'],
    },
  ],
  'app:close': [
    {
      message:
        'Fenêtre fermée proprement ! Pas d’inquiétude, les raccourcis du bureau et du menu Démarrer restent toujours à portée de clic.',
      animation: 'idle',
      sound: 'ding',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'notepad:typing': [
    {
      message:
        'Il semble que vous soyez en train d’écrire dans le Bloc-notes ! N’oubliez pas le bouton « Télécharger (.txt) » en haut à gauche pour garder votre chef-d’œuvre.',
      animation: 'write',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'projets:inspect': [
    {
      message:
        'Joli coup d’œil ! Chaque fiche projet détaille la stack technique et les points clés. Un projet vous intrigue particulièrement ?',
      animation: 'think',
      sound: 'notify',
      expectsReply: true,
      replyPrompt: 'Quel aspect vous intéresse ?',
      quickReplies: ['La stack technique', 'Juste curieux'],
    },
    {
      message:
        'Dans le dossier `projets`, vous pouvez basculer entre la vue Icônes et la vue Détails depuis la barre d’outils XP.',
      animation: 'idle',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'doc:open': [
    {
      message:
        'Il semble que vous consultiez un `.doc` ! Petit secret : ce sont de vrais fichiers Markdown parsés à la volée en lecture seule.',
      animation: 'think',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'ie:navigate': [
    {
      message:
        'Ah, Internet Explorer 6 ! Certains sites modernes bloquent les iframes par sécurité, mais le bouton « Ouvrir dans un nouvel onglet » est là pour ça.',
      animation: 'alert',
      sound: 'exclamation',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'keep-pushing:milestone': [
    {
      message:
        'Wouah, la 1000tipla pousse fort ! Astuce de pilote : maintenez la flèche haut pour tenter les 292,6 km/h et sentir le vent défiler.',
      animation: 'celebrate',
      sound: 'ding',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
    {
      message:
        'Attention au bas-côté ! Rouler dans l’herbe de Bliss freine la 1000tipla : restez entre les vibreurs rouge et blanc pour la Vmax.',
      animation: 'alert',
      sound: 'exclamation',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'desktop:minimize_all': [
    {
      message:
        'Tout est rangé sur la barre des tâches ! On respire mieux devant la colline Bliss, pas vrai ?',
      animation: 'wave',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    },
  ],
  'desktop:idle': [
    {
      message:
        'Tout va bien ? Si vous ne savez pas par où commencer, `curriculum_vitae.pdf` et `keep-pushing.exe` sont mes deux recommandations du jour.',
      animation: 'sleep',
      sound: 'balloon',
      expectsReply: true,
      replyPrompt: 'Une préférence ?',
      quickReplies: ['Ouvre le CV', 'Lance le jeu 3D'],
    },
  ],
};

/**
 * Fournit une réplique locale fidèle à Clippy lorsque l'API Gemini est indisponible ou non configurée.
 */
export function getFallbackClippyResponse(
  action: ClippyAction,
  userReply?: string,
): ClippyAiResponse {
  if (userReply && userReply.trim()) {
    const normalized = userReply.toLowerCase();
    if (normalized.includes('cv') || normalized.includes('parcours')) {
      return {
        message:
          'Voici `curriculum_vitae.pdf` ! Vous pouvez zoomer, changer de vue, et le retrouver à tout moment sur le bureau.',
        command: { type: 'open_app', target: 'cv' },
        animation: 'celebrate',
        sound: 'ding',
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
      };
    }
    if (normalized.includes('jeu') || normalized.includes('1000tipla') || normalized.includes('3d')) {
      return {
        message:
          '`keep-pushing.exe` démarre ! Gardez le pied au plancher avec ↑ : 0 à 100 km/h en 3,6 s et jusqu’à 292,6 km/h sur la route infinie !',
        command: { type: 'open_app', target: 'keep-pushing' },
        animation: 'celebrate',
        sound: 'ding',
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
      };
    }
    if (normalized.includes('projet') || normalized.includes('stack') || normalized.includes('résume')) {
      return {
        message:
          'Ce portfolio tourne sous React 19, TypeScript, Mantine 7, SCSS Modules et Three.js/R3F. Les détails sont dans `projets` et `doc` !',
        command: normalized.includes('projet') ? { type: 'open_app', target: 'projets' } : null,
        animation: 'write',
        sound: 'notify',
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
      };
    }
    return {
      message:
        'Noté ! Pour ma part je retourne veiller sur le bureau XP. Cliquez sur moi si vous voulez une autre astuce.',
      animation: 'wave',
      sound: 'balloon',
      expectsReply: false,
      replyPrompt: null,
      quickReplies: [],
    };
  }

  if (action.type === 'app:open') {
    const appId = String(action.payload?.appId ?? '');
    if (appId === 'keep-pushing') {
      return {
        message:
          'Il semble que vous démarriez la 1000tipla ! Utilisez les flèches (ou ZQSD) et poussez jusqu’à 292,6 km/h pour voir le vent défiler.',
        animation: 'celebrate',
        sound: 'notify',
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
      };
    }
    if (appId === 'cv') {
      return {
        message:
          'Il semble que vous consultiez le CV ! Astuce : utilisez les boutons + / − ou « Vue Native » si vous préférez le lecteur PDF de votre navigateur.',
        animation: 'think',
        sound: 'balloon',
        expectsReply: false,
        replyPrompt: null,
        quickReplies: [],
      };
    }
  }

  if (action.type === 'keep-pushing:milestone') {
    return FALLBACK_BANK['keep-pushing:milestone'][action.payload?.kind === 'offroad' ? 1 : 0];
  }

  const options = FALLBACK_BANK[action.type];
  const idx = Math.floor(Math.random() * options.length);
  return options[idx];
}
