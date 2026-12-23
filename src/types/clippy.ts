import type { AppId } from './desktop';

export type ClippyAnimation =
  | 'idle'
  | 'wave'
  | 'think'
  | 'alert'
  | 'write'
  | 'celebrate'
  | 'sleep';

export type ClippySound = 'balloon' | 'notify' | 'ding' | 'exclamation';

export type ClippyActionType =
  | 'desktop:ready'
  | 'app:open'
  | 'app:close'
  | 'notepad:typing'
  | 'projets:inspect'
  | 'doc:open'
  | 'ie:navigate'
  | 'keep-pushing:milestone'
  | 'desktop:minimize_all'
  | 'desktop:idle';

export interface ClippyAction {
  type: ClippyActionType;
  /** Détails transmis au modèle : jamais de texte saisi par le visiteur. */
  payload?: Record<string, string | number>;
  /** Identifiant logique optionnel pour éviter les réactions répétées sur la même cible. */
  signature?: string;
}

/** Action passée, telle que transmise au modèle dans le journal de la visite. */
export interface ClippyJournalEntry extends Omit<ClippyAction, 'signature'> {
  secondsAgo: number;
}

export type ClippyCommandType =
  | 'open_app'
  | 'close_app'
  | 'open_project'
  | 'open_doc'
  | 'open_link'
  | 'minimize_all';

/** Action que Clippy effectue sur le bureau à la demande du visiteur. */
export interface ClippyCommand {
  type: ClippyCommandType;
  /** Application, projet, document ou lien visé ; vide pour `minimize_all`. */
  target: string;
}

export interface ClippyAiResponse {
  message: string;
  animation: ClippyAnimation;
  sound: ClippySound;
  expectsReply: boolean;
  replyPrompt: string | null;
  quickReplies: string[];
  /** Invitation signée par le serveur, exigée pour lui transmettre une réponse du visiteur. */
  replyToken?: string | null;
  command?: ClippyCommand | null;
}

export interface ClippyBubbleData extends ClippyAiResponse {
  id: string;
  /** Réponse du visiteur restée sans suite à cause d'une panne : la bulle l'en avertit. */
  failedReply?: string;
}

export interface ClippyRuntimeContext {
  openApps: AppId[];
  activeApp: AppId | null;
}

export interface ClippyRequestPayload {
  action: ClippyAction;
  context: ClippyRuntimeContext;
  journal: ClippyJournalEntry[];
  previousMessages: string[];
  userReply?: string;
  replyToken?: string | null;
  manualRequest?: boolean;
}
