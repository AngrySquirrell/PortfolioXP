import { useEffect, useRef } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { DESKTOP_SHORTCUTS, useWindowManager } from '../../context/WindowManagerContext';
import { useClippy } from '../../context/ClippyContext';
import type { AppId } from '../../types/desktop';
import { AppIcon, PowerIcon, UserAvatarIcon } from '../icons/XpIcons';
import styles from './StartMenu.module.scss';

interface StartMenuProps {
  onClose: () => void;
  onLogout: () => void;
  onShutdown: () => void;
}

export function StartMenu({ onClose, onLogout, onShutdown }: StartMenuProps) {
  const { openApp } = useWindowManager();
  const { isVisible: isClippyVisible, showClippy, hideClippy } = useClippy();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('click', handlePointerDown);
    return () => window.removeEventListener('click', handlePointerDown);
  }, [onClose]);

  const handleLaunch = (id: AppId) => {
    openApp(id);
    onClose();
  };

  const appShortcuts = DESKTOP_SHORTCUTS.filter((item) => item.kind === 'app');
  const externalShortcuts = DESKTOP_SHORTCUTS.filter((item) => item.kind === 'external');

  return (
    <div
      ref={menuRef}
      className={styles.startMenu}
      onClick={(e) => e.stopPropagation()}
      role="menu"
      aria-label="Menu Démarrer"
    >
      <header className={styles.header}>
        <div className={styles.avatarFrame}>
          <UserAvatarIcon size={40} />
        </div>
        <div className={styles.userInfo}>
          <span className={styles.userName}>{APP_CONFIG.userName}</span>
          <span className={styles.userSubtitle}>{APP_CONFIG.userSubtitle}</span>
        </div>
      </header>

      <div className={styles.columns}>
        <div className={styles.leftColumn}>
          <div className={styles.sectionCaption}>Applications</div>
          {appShortcuts.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.appRow}
              onClick={() => handleLaunch(item.id as AppId)}
            >
              <AppIcon appId={item.id} size={24} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className={styles.rightColumn}>
          <div className={styles.sectionCaption}>Raccourcis</div>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('cv')}
          >
            Mon Curriculum Vitae
          </button>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('motivation')}
          >
            Lettre de motivation
          </button>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('projets')}
          >
            Mes Projets
          </button>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('doc')}
          >
            Mes Documents (.doc)
          </button>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('ie')}
          >
            Internet Explorer
          </button>

          <div className={styles.divider} />
          <div className={styles.sectionCaption}>Profils</div>
          {externalShortcuts.map((item) => (
            <a
              key={item.id}
              href={item.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.placeRow}
              style={{ textDecoration: 'none', display: 'block' }}
              onClick={onClose}
            >
              {item.label} ↗
            </a>
          ))}

          <div className={styles.divider} />
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => handleLaunch('credits')}
          >
            Crédits & Licences
          </button>
          <button
            type="button"
            className={styles.placeRow}
            onClick={() => {
              if (isClippyVisible) hideClippy();
              else showClippy();
              onClose();
            }}
          >
            {isClippyVisible ? 'Masquer Clippy' : 'Afficher Clippy'}
          </button>
        </div>
      </div>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.logoutBtn}
          onClick={() => {
            onClose();
            onLogout();
          }}
        >
          <span className={styles.logoutGlyph}>🔒</span>
          <span>Fermer la session</span>
        </button>
        <button
          type="button"
          className={`${styles.logoutBtn} ${styles.shutdownBtn}`}
          onClick={() => {
            onClose();
            onShutdown();
          }}
        >
          <PowerIcon size={18} />
          <span>Arrêter l&apos;ordinateur</span>
        </button>
      </footer>
    </div>
  );
}
