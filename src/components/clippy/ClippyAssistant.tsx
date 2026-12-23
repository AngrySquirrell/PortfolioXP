import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useViewportSize } from '@mantine/hooks';
import { useClippy } from '../../context/ClippyContext';
import type { ClippyAnimation } from '../../types/clippy';
import { ClippyBubble } from './ClippyBubble';
import { ClippyCharacter } from './ClippyCharacter';
import styles from './ClippyAssistant.module.scss';

const CLIPPY_WIDTH = 124;
const CLIPPY_HEIGHT = 116;
const TASKBAR_HEIGHT = 34;
const EDGE_MARGIN = 14;
/** Place nécessaire au-dessus de Clippy pour y afficher sa bulle. */
const BUBBLE_SPACE = 240;
/** Distance minimale (px) avant de considérer qu'on déplace Clippy. */
const DRAG_THRESHOLD = 4;
const PLAYFUL_ANIMATIONS: ClippyAnimation[] = ['wave', 'celebrate', 'alert', 'write', 'sleep'];

/** Position mesurée depuis le coin bas-droit de l'écran, pour suivre les redimensionnements. */
interface Offset {
  right: number;
  bottom: number;
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(0, max), Math.max(0, value));
}

export function ClippyAssistant() {
  const {
    isVisible,
    isLoading,
    animation,
    currentBubble,
    submitUserReply,
    requestManualTip,
    dismissBubble,
    hideClippy,
    triggerAnimation,
  } = useClippy();
  const viewport = useViewportSize();
  const [offset, setOffset] = useState<Offset>({
    right: EDGE_MARGIN,
    bottom: TASKBAR_HEIGHT + EDGE_MARGIN,
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; orig: Offset; moved: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!menuOpen) return;
    const closeMenu = () => setMenuOpen(false);
    window.addEventListener('click', closeMenu);
    window.addEventListener('contextmenu', closeMenu);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('contextmenu', closeMenu);
    };
  }, [menuOpen]);

  const handleClose = useCallback(() => dismissBubble(true), [dismissBubble]);
  const handleExpire = useCallback(() => dismissBubble(), [dismissBubble]);

  if (!isVisible) return null;

  const right = clamp(offset.right, viewport.width - CLIPPY_WIDTH);
  const bottom = Math.max(
    TASKBAR_HEIGHT,
    clamp(offset.bottom, viewport.height - CLIPPY_HEIGHT),
  );
  const isNearTop = viewport.height - bottom - CLIPPY_HEIGHT < BUBBLE_SPACE;
  const isNearLeft = right > viewport.width / 2;

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      orig: { right, bottom },
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || e.buttons === 0) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    setMenuOpen(false);
    setOffset({ right: drag.orig.right - dx, bottom: drag.orig.bottom - dy });
  };

  const menuItems = [
    { label: 'Donner une astuce', onSelect: requestManualTip },
    {
      label: 'Animation !',
      onSelect: () =>
        triggerAnimation(PLAYFUL_ANIMATIONS[Math.floor(Math.random() * PLAYFUL_ANIMATIONS.length)]),
    },
    { label: 'Silence, 2 minutes', onSelect: handleClose },
    { label: 'Masquer', onSelect: hideClippy },
  ];

  return (
    <aside
      className={`${styles.assistant} ${isNearTop ? styles.bubbleBelow : ''} ${
        isNearLeft ? styles.bubbleRight : ''
      }`}
      style={{ right: `${right}px`, bottom: `${bottom}px` }}
      aria-label="Clippy, le Compagnon Office"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(true);
      }}
    >
      {menuOpen ? (
        <div className={`${styles.popup} ${styles.menu}`} role="menu" aria-label="Menu de Clippy">
          {menuItems.map(({ label, onSelect }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={onSelect}
            >
              {label}
            </button>
          ))}
        </div>
      ) : (
        currentBubble && (
          <div className={`${styles.popup} ${styles.bubbleAnchor}`}>
            <ClippyBubble
              key={currentBubble.id}
              bubble={currentBubble}
              isLoading={isLoading}
              onReply={submitUserReply}
              onClose={handleClose}
              onExpire={handleExpire}
            />
          </div>
        )
      )}

      <button
        type="button"
        className={styles.characterBtn}
        aria-label="Clippy"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onClick={(e) => {
          // Sans quoi ce même clic atteindrait `window` et refermerait aussitôt le menu.
          e.stopPropagation();
          const wasDragged = dragRef.current?.moved;
          dragRef.current = null;
          if (!wasDragged) setMenuOpen(!menuOpen);
        }}
      >
        <ClippyCharacter animation={animation} />
      </button>
    </aside>
  );
}
