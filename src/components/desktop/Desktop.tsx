import { useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import {
  DESKTOP_SHORTCUTS,
  useWindowManager,
} from '../../context/WindowManagerContext';
import { useClippy, useClippyEmit } from '../../context/ClippyContext';
import type { AppId, DesktopShortcut, ShortcutId } from '../../types/desktop';
import { useDesktopIconPositions } from '../../hooks/useDesktopIconPositions';
import { AppIcon } from '../icons/XpIcons';
import { NotepadApp } from '../apps/NotepadApp';
import { PdfViewerApp } from '../apps/PdfViewerApp';
import { InternetExplorerApp } from '../apps/InternetExplorerApp';
import { KeepPushingApp } from '../apps/KeepPushingApp';
import { ProjectsFolderApp } from '../apps/ProjectsFolderApp';
import { DocFolderApp } from '../apps/DocFolderApp';
import { XpWindow } from '../window/XpWindow';
import { ClippyAssistant } from '../clippy/ClippyAssistant';
import { Taskbar } from '../taskbar/Taskbar';
import styles from './Desktop.module.scss';

interface DesktopProps {
  onLogout: () => void;
  onShutdown: () => void;
}

const SHORTCUT_IDS = DESKTOP_SHORTCUTS.map((item) => item.id);
/** Distance minimale (px) avant de considérer qu'on déplace une icône. */
const DRAG_THRESHOLD = 4;

export function Desktop({ onLogout, onShutdown }: DesktopProps) {
  const { windows, openApp, minimizeWindow } = useWindowManager();
  const { isVisible: isClippyVisible, showClippy, hideClippy } = useClippy();
  const emitClippyAction = useClippyEmit();
  const [selectedId, setSelectedId] = useState<ShortcutId | null>(null);
  const [draggingId, setDraggingId] = useState<ShortcutId | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const { positions, moveIcon, commitPositions, resetPositions } =
    useDesktopIconPositions(SHORTCUT_IDS);
  const dragRef = useRef<{
    id: ShortcutId;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const handleIconPointerDown = (e: PointerEvent<HTMLButtonElement>, id: ShortcutId) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(id);
    setContextMenu(null);
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: positions[id].x,
      origY: positions[id].y,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleIconPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      setDraggingId(drag.id);
    }
    moveIcon(drag.id, { x: drag.origX + dx, y: drag.origY + dy });
  };

  const handleIconPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      commitPositions();
    }
    dragRef.current = null;
    setDraggingId(null);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleDesktopClick = () => {
    setSelectedId(null);
    setContextMenu(null);
  };

  const handleContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-xp-window="true"]')) {
      return;
    }
    e.preventDefault();
    setContextMenu({
      x: Math.min(e.clientX, window.innerWidth - 190),
      y: Math.min(e.clientY, window.innerHeight - 190),
    });
  };

  const handleMinimizeAll = () => {
    (Object.keys(windows) as AppId[]).forEach((id) => {
      if (windows[id].isOpen && !windows[id].isMinimized) {
        minimizeWindow(id);
      }
    });
    emitClippyAction({ type: 'desktop:minimize_all' });
    setContextMenu(null);
  };

  const launchShortcut = (item: DesktopShortcut) => {
    if (item.kind === 'external' && item.externalUrl) {
      window.open(item.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (item.kind === 'app') {
      openApp(item.id as AppId);
    }
  };

  return (
    <div
      className={styles.desktopRoot}
      onClick={handleDesktopClick}
      onContextMenu={handleContextMenu}
    >
      <div className={styles.blissWallpaper} aria-hidden="true" />

      {/* Icônes du bureau (déplaçables, positions sauvegardées) */}
      <div className={styles.iconLayer} role="list" aria-label="Icônes du bureau">
        {DESKTOP_SHORTCUTS.map((item) => {
          const isSelected = selectedId === item.id;
          const isDragging = draggingId === item.id;
          const pos = positions[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="listitem"
              className={`${styles.desktopIcon} ${isSelected ? styles.selected : ''} ${
                isDragging ? styles.dragging : ''
              }`}
              style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
              onPointerDown={(e) => handleIconPointerDown(e, item.id)}
              onPointerMove={handleIconPointerMove}
              onPointerUp={handleIconPointerUp}
              onPointerCancel={handleIconPointerUp}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(item.id);
                setContextMenu(null);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                launchShortcut(item);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  launchShortcut(item);
                }
              }}
              title={
                item.kind === 'external'
                  ? `Double-cliquer pour ouvrir ${item.label} (${item.externalUrl})`
                  : item.label
              }
            >
              <span className={styles.iconWrapper}>
                <AppIcon appId={item.id} size={36} />
              </span>
              <span className={styles.iconLabel}>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Fenêtres actives */}
      <div className={styles.windowsLayer} data-xp-window="true">
        <XpWindow win={windows.motivation}>
          <NotepadApp filePath="/files/motivation.txt" fileName="motivation.txt" />
        </XpWindow>

        <XpWindow win={windows.credits}>
          <NotepadApp filePath="/files/Credits.txt" fileName="Credits.txt" />
        </XpWindow>

        <XpWindow win={windows.cv}>
          <PdfViewerApp filePath="/files/curriculum_vitae.pdf" fileName="curriculum_vitae.pdf" />
        </XpWindow>

        <XpWindow win={windows.ie}>
          <InternetExplorerApp />
        </XpWindow>

        <XpWindow win={windows['keep-pushing']}>
          <KeepPushingApp />
        </XpWindow>

        <XpWindow win={windows.projets}>
          <ProjectsFolderApp />
        </XpWindow>

        <XpWindow win={windows.doc}>
          <DocFolderApp />
        </XpWindow>
      </div>

      {/* Menu contextuel du bureau */}
      {contextMenu && (
        <div
          className={styles.contextMenu}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className={styles.contextItem}
            onClick={() => setContextMenu(null)}
          >
            Actualiser
          </button>
          <button
            type="button"
            className={styles.contextItem}
            onClick={handleMinimizeAll}
          >
            Afficher le Bureau
          </button>
          <button
            type="button"
            className={styles.contextItem}
            onClick={() => {
              resetPositions();
              setContextMenu(null);
            }}
          >
            Réorganiser les icônes
          </button>
          <button
            type="button"
            className={styles.contextItem}
            onClick={() => {
              if (isClippyVisible) hideClippy();
              else showClippy();
              setContextMenu(null);
            }}
          >
            {isClippyVisible ? 'Masquer Clippy' : 'Afficher Clippy'}
          </button>
          <div className={styles.contextDivider} />
          <button
            type="button"
            className={styles.contextItem}
            onClick={() => {
              openApp('credits');
              setContextMenu(null);
            }}
          >
            Crédits & Licences
          </button>
          <button
            type="button"
            className={styles.contextItem}
            onClick={() => {
              setContextMenu(null);
              onLogout();
            }}
          >
            Fermer la session
          </button>
        </div>
      )}

      <ClippyAssistant />

      <Taskbar onLogout={onLogout} onShutdown={onShutdown} />
    </div>
  );
}
