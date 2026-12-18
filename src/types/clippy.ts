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
  payload?: Record<string, unknown>;
  /** Identifiant logique optionnel pour éviter les réactions répétées sur la même cible. */
  signature?: string;
}

export interface ClippyAiResponse {
  message: string;
  animation: ClippyAnimation;
  sound: ClippySound;
  expectsReply: boolean;
  replyPrompt: string | null;
  quickReplies: string[];
}

export interface ClippyBubbleData extends ClippyAiResponse {
  id: string;
  source: 'ai' | 'fallback';
}

export interface ClippyConversationTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ClippyRuntimeContext {
  openApps: AppId[];
  activeApp: AppId | null;
  activeProjectSummary?: string;
  notepadExcerpt?: string;
}

export interface ClippyRequestPayload {
  action: ClippyAction;
  context: ClippyRuntimeContext;
  history?: ClippyConversationTurn[];
  userReply?: string;
  manualRequest?: boolean;
}
