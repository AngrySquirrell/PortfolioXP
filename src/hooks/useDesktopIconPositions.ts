import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShortcutId, WindowPosition } from '../types/desktop';

export const ICON_STORAGE_KEY = 'portfolio_winxp_icon_positions';
export const ICON_WIDTH = 122;
export const ICON_HEIGHT = 84;
const GRID_GAP_X = 8;
const GRID_GAP_Y = 10;
const PADDING_X = 14;
const PADDING_Y = 16;
const TASKBAR_HEIGHT = 34;

type IconPositions = Partial<Record<ShortcutId, WindowPosition>>;

/** Disposition par défaut : en colonnes depuis le coin supérieur gauche, comme sous XP. */
export function computeDefaultPositions(
  ids: ShortcutId[],
  viewportHeight: number,
): Record<ShortcutId, WindowPosition> {
  const usableHeight = Math.max(ICON_HEIGHT, viewportHeight - TASKBAR_HEIGHT - PADDING_Y * 2);
  const perColumn = Math.max(1, Math.floor((usableHeight + GRID_GAP_Y) / (ICON_HEIGHT + GRID_GAP_Y)));
  const result = {} as Record<ShortcutId, WindowPosition>;
  ids.forEach((id, index) => {
    const col = Math.floor(index / perColumn);
    const row = index % perColumn;
    result[id] = {
      x: PADDING_X + col * (ICON_WIDTH + GRID_GAP_X),
      y: PADDING_Y + row * (ICON_HEIGHT + GRID_GAP_Y),
    };
  });
  return result;
}

function loadSavedPositions(ids: ShortcutId[]): IconPositions {
  try {
    const raw = localStorage.getItem(ICON_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: IconPositions = {};
    ids.forEach((id) => {
      const value = parsed[id] as Partial<WindowPosition> | undefined;
      if (value && Number.isFinite(value.x) && Number.isFinite(value.y)) {
        result[id] = { x: Number(value.x), y: Number(value.y) };
      }
    });
    return result;
  } catch {
    return {};
  }
}

function savePositions(positions: IconPositions): void {
  try {
    localStorage.setItem(ICON_STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // Stockage indisponible : les positions restent valables pour la session.
  }
}

/** Garde l'icône dans la zone visible du bureau (au-dessus de la barre des tâches). */
export function clampIconPosition(
  pos: WindowPosition,
  viewport: { width: number; height: number },
): WindowPosition {
  const maxX = Math.max(0, viewport.width - ICON_WIDTH);
  const maxY = Math.max(0, viewport.height - TASKBAR_HEIGHT - ICON_HEIGHT);
  return {
    x: Math.round(Math.min(maxX, Math.max(0, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(0, pos.y))),
  };
}

function getViewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * Positions des icônes du bureau, déplaçables et sauvegardées dans le localStorage.
 */
export function useDesktopIconPositions(ids: ShortcutId[]) {
  const [viewport, setViewport] = useState(getViewport);
  const [saved, setSaved] = useState<IconPositions>(() => loadSavedPositions(ids));
  const savedRef = useRef(saved);
  savedRef.current = saved;

  useEffect(() => {
    const onResize = () => setViewport(getViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const defaults = computeDefaultPositions(ids, viewport.height);
  const positions = {} as Record<ShortcutId, WindowPosition>;
  ids.forEach((id) => {
    positions[id] = clampIconPosition(saved[id] ?? defaults[id], viewport);
  });

  /** Déplace une icône (pendant le glisser), sans sauvegarder. */
  const moveIcon = useCallback((id: ShortcutId, pos: WindowPosition) => {
    const next = { ...savedRef.current, [id]: clampIconPosition(pos, getViewport()) };
    savedRef.current = next;
    setSaved(next);
  }, []);

  /** Sauvegarde les positions courantes (à la fin du glisser). */
  const commitPositions = useCallback(() => {
    savePositions(savedRef.current);
  }, []);

  /** Réaligne toutes les icônes sur la grille par défaut. */
  const resetPositions = useCallback(() => {
    setSaved({});
    try {
      localStorage.removeItem(ICON_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return { positions, moveIcon, commitPositions, resetPositions };
}
