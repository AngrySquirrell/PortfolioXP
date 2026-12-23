import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { playSound } from '../audio/soundManager';
import type {
  AppId,
  DesktopShortcut,
  WindowPosition,
  WindowSize,
  WindowState,
} from '../types/desktop';

export const DESKTOP_SHORTCUTS: DesktopShortcut[] = [
  { id: 'motivation', label: 'motivation.txt', kind: 'app' },
  { id: 'cv', label: 'curriculum_vitae.pdf', kind: 'app' },
  { id: 'projets', label: 'projets', kind: 'app' },
  { id: 'doc', label: 'doc', kind: 'app' },
  { id: 'ie', label: 'Internet Explorer', kind: 'app' },
  { id: 'keep-pushing', label: 'keep-pushing.exe', kind: 'app' },
  { id: 'credits', label: 'Credits.txt', kind: 'app' },
  {
    id: 'github',
    label: 'GitHub',
    kind: 'external',
    externalUrl: APP_CONFIG.links.githubUrl,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    kind: 'external',
    externalUrl: APP_CONFIG.links.linkedinUrl,
  },
];

const DEFAULT_WINDOWS: Record<AppId, Omit<WindowState, 'isOpen' | 'isMinimized' | 'isMaximized' | 'zIndex'>> = {
  motivation: {
    id: 'motivation',
    title: 'motivation.txt — Bloc-notes',
    position: { x: 165, y: 42 },
    size: { width: 540, height: 390 },
  },
  cv: {
    id: 'cv',
    title: 'curriculum_vitae.pdf — Visionneuse PDF',
    position: { x: 205, y: 64 },
    size: { width: 650, height: 500 },
  },
  ie: {
    id: 'ie',
    title: 'Microsoft Internet Explorer',
    position: { x: 185, y: 28 },
    size: { width: 740, height: 510 },
  },
  'keep-pushing': {
    id: 'keep-pushing',
    title: 'keep-pushing.exe',
    position: { x: 220, y: 50 },
    size: { width: 720, height: 520 },
  },
  projets: {
    id: 'projets',
    title: 'projets',
    position: { x: 170, y: 48 },
    size: { width: 700, height: 480 },
  },
  doc: {
    id: 'doc',
    title: 'doc',
    position: { x: 200, y: 74 },
    size: { width: 720, height: 500 },
  },
  credits: {
    id: 'credits',
    title: 'Credits.txt — Bloc-notes',
    position: { x: 235, y: 105 },
    size: { width: 540, height: 390 },
  },
};

function createInitialWindows(): Record<AppId, WindowState> {
  const result = {} as Record<AppId, WindowState>;
  (Object.keys(DEFAULT_WINDOWS) as AppId[]).forEach((id, index) => {
    result[id] = {
      ...DEFAULT_WINDOWS[id],
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10 + index,
    };
  });
  return result;
}

interface WindowManagerContextValue {
  windows: Record<AppId, WindowState>;
  activeWindowId: AppId | null;
  /** `itemId` désigne un projet ou un document à afficher directement dans la fenêtre. */
  openApp: (id: AppId, itemId?: string) => void;
  closeWindow: (id: AppId) => void;
  minimizeWindow: (id: AppId) => void;
  minimizeAll: () => void;
  toggleMinimizeFromTaskbar: (id: AppId) => void;
  toggleMaximizeWindow: (id: AppId) => void;
  focusWindow: (id: AppId) => void;
  updateWindowBounds: (id: AppId, position: WindowPosition, size: WindowSize) => void;
  resetWindows: () => void;
}

const WindowManagerContext = createContext<WindowManagerContextValue | null>(null);

export function WindowManagerProvider({ children }: { children: ReactNode }) {
  const [windows, setWindows] = useState<Record<AppId, WindowState>>(createInitialWindows);
  const topZIndexRef = useRef<number>(20);
  const [activeWindowId, setActiveWindowId] = useState<AppId | null>(null);

  const focusWindow = useCallback((id: AppId) => {
    topZIndexRef.current += 1;
    const nextZ = topZIndexRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isMinimized: false,
        zIndex: nextZ,
        // Une fenêtre restaurée est remontée : la demande déjà traitée ne doit pas être rejouée.
        target: undefined,
      },
    }));
    setActiveWindowId(id);
  }, []);

  const openApp = useCallback((id: AppId, itemId?: string) => {
    topZIndexRef.current += 1;
    const nextZ = topZIndexRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isOpen: true,
        isMinimized: false,
        zIndex: nextZ,
        target: itemId === undefined ? undefined : { itemId },
      },
    }));
    setActiveWindowId(id);
  }, []);

  const closeWindow = useCallback((id: AppId) => {
    setWindows((prev) => {
      const updated = {
        ...prev,
        [id]: {
          ...prev[id],
          isOpen: false,
          isMinimized: false,
          isMaximized: false,
        },
      };

      const remaining = (Object.values(updated) as WindowState[])
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      setActiveWindowId(remaining[0]?.id ?? null);
      return updated;
    });
  }, []);

  const minimizeWindow = useCallback((id: AppId) => {
    playSound('minimize');
    setWindows((prev) => {
      const updated = {
        ...prev,
        [id]: {
          ...prev[id],
          isMinimized: true,
        },
      };
      const remaining = (Object.values(updated) as WindowState[])
        .filter((w) => w.isOpen && !w.isMinimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      setActiveWindowId(remaining[0]?.id ?? null);
      return updated;
    });
  }, []);

  const minimizeAll = useCallback(() => {
    (Object.keys(windows) as AppId[]).forEach((id) => {
      if (windows[id].isOpen && !windows[id].isMinimized) minimizeWindow(id);
    });
  }, [minimizeWindow, windows]);

  const toggleMinimizeFromTaskbar = useCallback(
    (id: AppId) => {
      const target = windows[id];
      if (!target.isOpen) {
        openApp(id);
        return;
      }
      if (target.isMinimized || activeWindowId !== id) {
        if (target.isMinimized) playSound('restore');
        focusWindow(id);
      } else {
        minimizeWindow(id);
      }
    },
    [activeWindowId, focusWindow, minimizeWindow, openApp, windows],
  );

  const toggleMaximizeWindow = useCallback((id: AppId) => {
    topZIndexRef.current += 1;
    const nextZ = topZIndexRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isMaximized: !prev[id].isMaximized,
        isMinimized: false,
        zIndex: nextZ,
      },
    }));
    setActiveWindowId(id);
  }, []);

  const updateWindowBounds = useCallback(
    (id: AppId, position: WindowPosition, size: WindowSize) => {
      setWindows((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          position,
          size,
        },
      }));
    },
    [],
  );

  const resetWindows = useCallback(() => {
    setWindows(createInitialWindows());
    setActiveWindowId(null);
  }, []);

  const value = useMemo(
    () => ({
      windows,
      activeWindowId,
      openApp,
      closeWindow,
      minimizeWindow,
      minimizeAll,
      toggleMinimizeFromTaskbar,
      toggleMaximizeWindow,
      focusWindow,
      updateWindowBounds,
      resetWindows,
    }),
    [
      activeWindowId,
      closeWindow,
      focusWindow,
      minimizeAll,
      minimizeWindow,
      openApp,
      resetWindows,
      toggleMaximizeWindow,
      toggleMinimizeFromTaskbar,
      updateWindowBounds,
      windows,
    ],
  );

  return (
    <WindowManagerContext.Provider value={value}>
      {children}
    </WindowManagerContext.Provider>
  );
}

export function useWindowManager(): WindowManagerContextValue {
  const ctx = useContext(WindowManagerContext);
  if (!ctx) {
    throw new Error('useWindowManager doit être utilisé dans WindowManagerProvider');
  }
  return ctx;
}
