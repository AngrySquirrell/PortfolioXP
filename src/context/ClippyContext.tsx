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
import { CLIPPY_ACTION_RULES, CLIPPY_RATE_LIMIT } from '../config/clippyConfig';
import { fetchClippyReaction } from '../services/clippyClient';
import type {
  ClippyAction,
  ClippyAnimation,
  ClippyBubbleData,
  ClippyConversationTurn,
  ClippyRuntimeContext,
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

interface ClippyContextValue {
  isVisible: boolean;
  isLoading: boolean;
  isSnoozed: boolean;
  animation: ClippyAnimation;
  currentBubble: ClippyBubbleData | null;
  emitAction: (action: ClippyAction, extraContext?: Partial<ClippyRuntimeContext>) => void;
  submitUserReply: (text: string) => Promise<void>;
  requestManualTip: () => Promise<void>;
  dismissBubble: (snooze?: boolean) => void;
  hideClippy: () => void;
  showClippy: () => void;
  triggerAnimation: (anim: ClippyAnimation, durationMs?: number) => void;
}

const ClippyContext = createContext<ClippyContextValue | null>(null);

export function ClippyProvider({ children }: { children: ReactNode }) {
  const { windows, activeWindowId } = useWindowManager();
  const [isVisible, setIsVisible] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [snoozeUntil, setSnoozeUntil] = useState(0);
  const [animation, setAnimation] = useState<ClippyAnimation>('idle');
  const [currentBubble, setCurrentBubble] = useState<ClippyBubbleData | null>(null);

  const lastAutoReactionAtRef = useRef(0);
  const autoReactionsCountRef = useRef(0);
  const seenSignaturesRef = useRef<Set<string>>(new Set());
  const prevOpenAppsRef = useRef<Set<AppId>>(new Set());
  const lastActionRef = useRef<ClippyAction>({ type: 'desktop:ready' });
  const conversationHistoryRef = useRef<ClippyConversationTurn[]>([]);
  const animTimerRef = useRef<number | null>(null);
  const activeContextRef = useRef<Partial<ClippyRuntimeContext>>({});

  const windowsRef = useRef(windows);
  const activeWindowIdRef = useRef(activeWindowId);
  windowsRef.current = windows;
  activeWindowIdRef.current = activeWindowId;

  const isLoadingRef = useRef(isLoading);
  const isVisibleRef = useRef(isVisible);
  const hasBubbleRef = useRef(false);
  const snoozeUntilRef = useRef(snoozeUntil);
  isLoadingRef.current = isLoading;
  isVisibleRef.current = isVisible;
  hasBubbleRef.current = currentBubble !== null;
  snoozeUntilRef.current = snoozeUntil;

  const buildRuntimeContext = useCallback(
    (extra?: Partial<ClippyRuntimeContext>): ClippyRuntimeContext => {
      const openApps = (Object.keys(windowsRef.current) as AppId[]).filter(
        (id) => windowsRef.current[id].isOpen,
      );
      return {
        openApps,
        activeApp: activeWindowIdRef.current,
        ...activeContextRef.current,
        ...extra,
      };
    },
    [],
  );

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

  useEffect(() => {
    return () => {
      if (animTimerRef.current !== null) {
        window.clearTimeout(animTimerRef.current);
      }
    };
  }, []);

  const presentReaction = useCallback(
    (
      action: ClippyAction,
      options: {
        extraContext?: Partial<ClippyRuntimeContext>;
        userReply?: string;
        manualRequest?: boolean;
        isAutomatic?: boolean;
      } = {},
    ) => {
      const { extraContext, userReply, manualRequest = false, isAutomatic = false } = options;

      if (extraContext) {
        activeContextRef.current = { ...activeContextRef.current, ...extraContext };
      }

      const now = Date.now();
      if (isAutomatic) {
        lastAutoReactionAtRef.current = now;
        autoReactionsCountRef.current += 1;
        seenSignaturesRef.current.add(action.signature ?? action.type);
      }

      lastActionRef.current = action;
      setIsLoading(true);
      triggerAnimation('think', 10_000);

      const historySnapshot = [...conversationHistoryRef.current];

      return fetchClippyReaction({
        action,
        context: buildRuntimeContext(extraContext),
        history: historySnapshot.length > 0 ? historySnapshot : undefined,
        userReply,
        manualRequest,
      })
        .then(({ response, source }) => {
          setIsLoading(false);
          const bubbleId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

          if (userReply) {
            conversationHistoryRef.current = [
              ...historySnapshot,
              { role: 'user', text: userReply },
              { role: 'model', text: response.message },
            ].slice(-6);
          } else if (response.expectsReply) {
            conversationHistoryRef.current = [{ role: 'model', text: response.message }];
          } else {
            conversationHistoryRef.current = [];
          }

          setCurrentBubble({
            ...response,
            id: bubbleId,
            source,
          });
          triggerAnimation(response.animation, 3500);
          playSound(response.sound);
        })
        .catch(() => {
          setIsLoading(false);
          setAnimation('idle');
        });
    },
    [buildRuntimeContext, triggerAnimation],
  );

  const emitAction = useCallback(
    (action: ClippyAction, extraContext?: Partial<ClippyRuntimeContext>) => {
      if (extraContext) {
        activeContextRef.current = { ...activeContextRef.current, ...extraContext };
      }

      const allowed = shouldTriggerClippy(
        action,
        {
          isVisible: isVisibleRef.current,
          isLoading: isLoadingRef.current,
          hasActiveBubble: hasBubbleRef.current,
          snoozeUntil: snoozeUntilRef.current,
          lastAutoReactionAt: lastAutoReactionAtRef.current,
          autoReactionsCount: autoReactionsCountRef.current,
          seenSignatures: seenSignaturesRef.current,
        },
        Date.now(),
      );

      if (!allowed) return;
      void presentReaction(action, { extraContext, isAutomatic: true });
    },
    [presentReaction],
  );

  const submitUserReply = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !currentBubble?.expectsReply || isLoadingRef.current) {
        return;
      }
      await presentReaction(lastActionRef.current, {
        userReply: trimmed,
        isAutomatic: false,
      });
    },
    [currentBubble?.expectsReply, presentReaction],
  );

  const requestManualTip = useCallback(async () => {
    if (isLoadingRef.current) return;
    setIsVisible(true);
    setSnoozeUntil(0);
    conversationHistoryRef.current = [];
    const activeApp = activeWindowIdRef.current;
    const action: ClippyAction = activeApp
      ? {
          type: 'app:open',
          payload: { appId: activeApp, title: windowsRef.current[activeApp]?.title },
          signature: `manual:${activeApp}`,
        }
      : { type: 'desktop:idle', signature: 'manual:desktop' };
    await presentReaction(action, { manualRequest: true, isAutomatic: false });
  }, [presentReaction]);

  const dismissBubble = useCallback((snooze = false) => {
    setCurrentBubble(null);
    conversationHistoryRef.current = [];
    setAnimation('idle');
    if (snooze) {
      setSnoozeUntil(Date.now() + CLIPPY_RATE_LIMIT.snoozeCooldownMs);
    }
  }, []);

  const hideClippy = useCallback(() => {
    setCurrentBubble(null);
    conversationHistoryRef.current = [];
    setIsVisible(false);
  }, []);

  const showClippy = useCallback(() => {
    setIsVisible(true);
    setSnoozeUntil(0);
    triggerAnimation('wave', 2200);
  }, [triggerAnimation]);

  // Observe les ouvertures / fermetures de fenêtres pour hooker Clippy sans couplage circulaire.
  useEffect(() => {
    const currentOpen = new Set(
      (Object.keys(windows) as AppId[]).filter((id) => windows[id].isOpen),
    );
    const prevOpen = prevOpenAppsRef.current;

    for (const id of currentOpen) {
      if (!prevOpen.has(id)) {
        emitAction({
          type: 'app:open',
          payload: { appId: id, title: windows[id].title },
          signature: `app:open:${id}`,
        });
      }
    }

    for (const id of prevOpen) {
      if (!currentOpen.has(id)) {
        emitAction({
          type: 'app:close',
          payload: { appId: id },
          signature: `app:close:${id}`,
        });
      }
    }

    prevOpenAppsRef.current = currentOpen;
  }, [emitAction, windows]);

  // Accueil initial différé sur le bureau.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      emitAction({ type: 'desktop:ready', signature: 'desktop:ready' });
    }, CLIPPY_RATE_LIMIT.initialGreetingDelayMs);
    return () => window.clearTimeout(timer);
  }, [emitAction]);

  // Détection d'inactivité douce sur le bureau.
  useEffect(() => {
    let idleTimer: number | null = null;

    const resetIdle = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        emitAction({ type: 'desktop:idle', signature: 'desktop:idle' });
      }, CLIPPY_RATE_LIMIT.idleThresholdMs);
    };

    resetIdle();
    window.addEventListener('pointerdown', resetIdle, { passive: true });
    window.addEventListener('keydown', resetIdle, { passive: true });

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
    };
  }, [emitAction]);

  const value = useMemo<ClippyContextValue>(
    () => ({
      isVisible,
      isLoading,
      isSnoozed: Date.now() < snoozeUntil,
      animation,
      currentBubble,
      emitAction,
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
      emitAction,
      hideClippy,
      isLoading,
      isVisible,
      requestManualTip,
      showClippy,
      snoozeUntil,
      submitUserReply,
      triggerAnimation,
    ],
  );

  return <ClippyContext.Provider value={value}>{children}</ClippyContext.Provider>;
}

export function useClippy(): ClippyContextValue {
  const ctx = useContext(ClippyContext);
  if (!ctx) {
    throw new Error('useClippy doit être utilisé dans ClippyProvider');
  }
  return ctx;
}

export function useClippyOptional(): ClippyContextValue | null {
  return useContext(ClippyContext);
}
