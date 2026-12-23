import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { playSound } from '../audio/soundManager';
import {
  CLIPPY_ACTION_RULES,
  CLIPPY_JOURNAL_SIZE,
  CLIPPY_RATE_LIMIT,
  CLIPPY_REPLY_ERRORS,
  CLIPPY_VISIBILITY_KEY,
} from '../config/clippyConfig';
import { runClippyCommand } from '../services/clippyCommands';
import { ClippyReplyError, fetchClippyReaction } from '../services/clippyClient';
import type {
  ClippyAction,
  ClippyAnimation,
  ClippyBubbleData,
  ClippyRequestPayload,
} from '../types/clippy';
import type { AppId } from '../types/desktop';
import { useWindowManager } from './WindowManagerContext';

export interface ClippyGateState {
  isVisible: boolean;
  isLoading: boolean;
  hasActiveBubble: boolean;
  snoozeUntil: number;
  lastAutoReactionAt: number;
  autoReactionsCount: number;
  seenSignatures: Set<string>;
}

/**
 * Décide si Clippy doit réagir spontanément à une action utilisateur.
 * Garantit que Clippy reste parcimonieux et ne réagit pas à chaque interaction.
 */
export function shouldTriggerClippy(
  action: ClippyAction,
  gate: ClippyGateState,
  now: number,
  randomFn: () => number = Math.random,
): boolean {
  if (!gate.isVisible || gate.isLoading || gate.hasActiveBubble) {
    return false;
  }
  if (now < gate.snoozeUntil) {
    return false;
  }
  if (gate.autoReactionsCount >= CLIPPY_RATE_LIMIT.maxAutoReactionsPerSession) {
    return false;
  }
  if (
    gate.lastAutoReactionAt > 0 &&
    now - gate.lastAutoReactionAt < CLIPPY_RATE_LIMIT.globalCooldownMs
  ) {
    return false;
  }

  const rule = CLIPPY_ACTION_RULES[action.type];
  const signature = action.signature ?? action.type;
  const alreadySeen = gate.seenSignatures.has(signature);

  if (alreadySeen && rule.oncePerSignature) {
    return false;
  }

  const probability =
    alreadySeen && rule.repeatProbability !== undefined ? rule.repeatProbability : rule.probability;

  return randomFn() <= probability;
}

function loadVisibility(): boolean {
  try {
    return localStorage.getItem(CLIPPY_VISIBILITY_KEY) !== 'hidden';
  } catch {
    return true;
  }
}

function saveVisibility(visible: boolean): void {
  try {
    localStorage.setItem(CLIPPY_VISIBILITY_KEY, visible ? 'visible' : 'hidden');
  } catch {
    // Stockage indisponible : la préférence ne vaut que pour cette session.
  }
}

type EmitClippyAction = (action: ClippyAction) => void;

interface ClippyContextValue {
  isVisible: boolean;
  isLoading: boolean;
  animation: ClippyAnimation;
  currentBubble: ClippyBubbleData | null;
  submitUserReply: (text: string) => void;
  requestManualTip: () => void;
  dismissBubble: (snooze?: boolean) => void;
  hideClippy: () => void;
  showClippy: () => void;
  triggerAnimation: (anim: ClippyAnimation, durationMs?: number) => void;
}

const ClippyContext = createContext<ClippyContextValue | null>(null);
/** Séparé du contexte principal : émettre une action ne doit pas re-rendre les applications. */
const ClippyEmitContext = createContext<EmitClippyAction | null>(null);

export function ClippyProvider({ children }: { children: ReactNode }) {
  const { windows, activeWindowId, openApp, closeWindow, minimizeAll } = useWindowManager();
  const [isVisible, setIsVisible] = useState(loadVisibility);
  const [isLoading, setIsLoading] = useState(false);
  const [animation, setAnimation] = useState<ClippyAnimation>('idle');
  const [currentBubble, setCurrentBubble] = useState<ClippyBubbleData | null>(null);

  // Reflets synchrones de l'état, lus par les actions sans attendre le rendu suivant.
  const gateRef = useRef<ClippyGateState>({
    isVisible,
    isLoading: false,
    hasActiveBubble: false,
    snoozeUntil: 0,
    lastAutoReactionAt: 0,
    autoReactionsCount: 0,
    seenSignatures: new Set(),
  });
  const windowsRef = useRef(windows);
  const activeWindowIdRef = useRef(activeWindowId);
  const commandActionsRef = useRef({ openApp, closeWindow, minimizeAll });
  commandActionsRef.current = { openApp, closeWindow, minimizeAll };
  windowsRef.current = windows;
  activeWindowIdRef.current = activeWindowId;

  const greetedRef = useRef(false);
  const journalRef = useRef<Array<{ action: ClippyAction; at: number }>>([]);
  const previousMessagesRef = useRef<string[]>([]);
  const openedAtRef = useRef<Map<AppId, number>>(new Map());
  const lastActionRef = useRef<ClippyAction>({ type: 'desktop:ready' });
  const animTimerRef = useRef<number | null>(null);
  /** Incrémenté pour ignorer une réponse arrivée après un masquage ou une fermeture. */
  const requestIdRef = useRef(0);

  const triggerAnimation = useCallback((anim: ClippyAnimation, durationMs = 2800) => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    setAnimation(anim);
    if (anim !== 'idle') {
      animTimerRef.current = window.setTimeout(() => {
        setAnimation('idle');
        animTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  const updateBubble = useCallback((bubble: ClippyBubbleData | null) => {
    gateRef.current.hasActiveBubble = bubble !== null;
    setCurrentBubble(bubble);
  }, []);

  const updateLoading = useCallback((loading: boolean) => {
    gateRef.current.isLoading = loading;
    setIsLoading(loading);
  }, []);

  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
    };
  }, []);

  const presentReaction = useCallback(
    async (
      action: ClippyAction,
      options: Pick<ClippyRequestPayload, 'userReply' | 'replyToken' | 'manualRequest'> = {},
    ) => {
      requestIdRef.current += 1;
      const requestId = requestIdRef.current;
      lastActionRef.current = action;
      updateLoading(true);
      triggerAnimation('think', 25_000);

      const now = Date.now();
      const request: ClippyRequestPayload = {
        ...options,
        action,
        context: {
          openApps: (Object.keys(windowsRef.current) as AppId[]).filter(
            (id) => windowsRef.current[id].isOpen,
          ),
          activeApp: activeWindowIdRef.current,
        },
        journal: journalRef.current.map(({ action: { type, payload }, at }) => ({
          type,
          payload,
          secondsAgo: Math.round((now - at) / 1000),
        })),
        previousMessages: previousMessagesRef.current,
      };

      let bubble: Omit<ClippyBubbleData, 'id'>;
      try {
        bubble = await fetchClippyReaction(request);
      } catch (err) {
        const canRetry = err instanceof ClippyReplyError && err.canRetry;
        bubble = {
          message: canRetry ? CLIPPY_REPLY_ERRORS.retry : CLIPPY_REPLY_ERRORS.expired,
          animation: 'alert',
          sound: 'exclamation',
          expectsReply: canRetry,
          replyPrompt: null,
          quickReplies: [],
          replyToken: options.replyToken,
          failedReply: options.userReply,
        };
      }

      if (requestId !== requestIdRef.current) return;
      if (bubble.failedReply === undefined) {
        previousMessagesRef.current = [...previousMessagesRef.current, bubble.message].slice(-3);
      }
      updateLoading(false);
      updateBubble({ ...bubble, id: `clippy-${requestId}` });
      triggerAnimation(bubble.animation, 3500);
      playSound(bubble.sound);
      // Clippy n'agit que sur demande du visiteur, jamais lors d'une réaction spontanée.
      if (options.userReply && bubble.command) {
        runClippyCommand(bubble.command, commandActionsRef.current);
      }
    },
    [triggerAnimation, updateBubble, updateLoading],
  );

  const emitAction = useCallback<EmitClippyAction>(
    (action) => {
      const now = Date.now();
      const signature = action.signature ?? action.type;

      // Toute action est consignée ; le journal part au modèle quand Clippy prend la parole.
      const last = journalRef.current[journalRef.current.length - 1];
      const isRepeat = last && (last.action.signature ?? last.action.type) === signature;
      journalRef.current = [
        ...(isRepeat ? journalRef.current.slice(0, -1) : journalRef.current),
        { action, at: now },
      ].slice(-CLIPPY_JOURNAL_SIZE);

      // Clippy se présente toujours avant de commenter quoi que ce soit.
      if (action.type === 'desktop:ready') greetedRef.current = true;
      if (!greetedRef.current) return;

      const gate = gateRef.current;
      if (!shouldTriggerClippy(action, gate, now)) return;
      gate.lastAutoReactionAt = now;
      gate.autoReactionsCount += 1;
      gate.seenSignatures.add(signature);
      void presentReaction(action);
    },
    [presentReaction],
  );

  const submitUserReply = useCallback(
    (text: string) => {
      const userReply = text.trim();
      if (!userReply || !currentBubble?.expectsReply || gateRef.current.isLoading) return;
      void presentReaction(lastActionRef.current, {
        userReply,
        replyToken: currentBubble.replyToken,
      });
    },
    [currentBubble, presentReaction],
  );

  const requestManualTip = useCallback(() => {
    if (gateRef.current.isLoading) return;
    gateRef.current.snoozeUntil = 0;
    updateBubble(null);
    const activeApp = activeWindowIdRef.current;
    void presentReaction(
      activeApp
        ? {
            type: 'app:open',
            payload: { appId: activeApp, title: windowsRef.current[activeApp].title },
          }
        : { type: 'desktop:idle' },
      { manualRequest: true },
    );
  }, [presentReaction, updateBubble]);

  const dismissBubble = useCallback(
    (snooze = false) => {
      requestIdRef.current += 1;
      updateLoading(false);
      updateBubble(null);
      triggerAnimation('idle');
      if (snooze) {
        gateRef.current.snoozeUntil = Date.now() + CLIPPY_RATE_LIMIT.snoozeCooldownMs;
      }
    },
    [triggerAnimation, updateBubble, updateLoading],
  );

  const updateVisibility = useCallback((visible: boolean) => {
    gateRef.current.isVisible = visible;
    setIsVisible(visible);
    saveVisibility(visible);
  }, []);

  const hideClippy = useCallback(() => {
    dismissBubble();
    updateVisibility(false);
  }, [dismissBubble, updateVisibility]);

  const showClippy = useCallback(() => {
    gateRef.current.snoozeUntil = 0;
    updateVisibility(true);
    triggerAnimation('wave', 2200);
  }, [triggerAnimation, updateVisibility]);

  // Observe les ouvertures / fermetures de fenêtres pour hooker Clippy sans couplage circulaire.
  useEffect(() => {
    const openedAt = openedAtRef.current;
    for (const id of Object.keys(windows) as AppId[]) {
      const since = openedAt.get(id);
      if (windows[id].isOpen && since === undefined) {
        openedAt.set(id, Date.now());
        emitAction({
          type: 'app:open',
          payload: { appId: id, title: windows[id].title },
          signature: `app:open:${id}`,
        });
      } else if (!windows[id].isOpen && since !== undefined) {
        openedAt.delete(id);
        emitAction({
          type: 'app:close',
          payload: { appId: id, durationSeconds: Math.round((Date.now() - since) / 1000) },
          signature: `app:close:${id}`,
        });
      }
    }
  }, [emitAction, windows]);

  // Accueil initial différé sur le bureau.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      emitAction({ type: 'desktop:ready' });
    }, CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    return () => window.clearTimeout(timer);
  }, [emitAction]);

  // Détection d'inactivité douce sur le bureau.
  useEffect(() => {
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
    let idleTimer: number;

    const resetIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        // Onglet en arrière-plan : personne ne lirait la bulle.
        if (document.visibilityState === 'visible') {
          emitAction({ type: 'desktop:idle' });
        }
      }, CLIPPY_RATE_LIMIT.idleThresholdMs);
    };

    resetIdle();
    events.forEach((name) => window.addEventListener(name, resetIdle, { passive: true }));
    return () => {
      window.clearTimeout(idleTimer);
      events.forEach((name) => window.removeEventListener(name, resetIdle));
    };
  }, [emitAction]);

  const value = useMemo<ClippyContextValue>(
    () => ({
      isVisible,
      isLoading,
      animation,
      currentBubble,
      submitUserReply,
      requestManualTip,
      dismissBubble,
      hideClippy,
      showClippy,
      triggerAnimation,
    }),
    [
      animation,
      currentBubble,
      dismissBubble,
      hideClippy,
      isLoading,
      isVisible,
      requestManualTip,
      showClippy,
      submitUserReply,
      triggerAnimation,
    ],
  );

  return (
    <ClippyEmitContext.Provider value={emitAction}>
      <ClippyContext.Provider value={value}>{children}</ClippyContext.Provider>
    </ClippyEmitContext.Provider>
  );
}

export function useClippy(): ClippyContextValue {
  const ctx = useContext(ClippyContext);
  if (!ctx) {
    throw new Error('useClippy doit être utilisé dans ClippyProvider');
  }
  return ctx;
}

/** Signale une action du visiteur à Clippy. Fonction stable, sans re-rendu du composant appelant. */
export function useClippyEmit(): EmitClippyAction {
  const emit = useContext(ClippyEmitContext);
  if (!emit) {
    throw new Error('useClippyEmit doit être utilisé dans ClippyProvider');
  }
  return emit;
}
