import { useEffect, useState } from 'react';
import { useWindowManager } from '../../context/WindowManagerContext';
import type { WindowState } from '../../types/desktop';
import { AppIcon, WindowsFlagIcon } from '../icons/XpIcons';
import { StartMenu } from './StartMenu';
import { TrayCalendar } from './TrayCalendar';
import { VolumeControl } from './VolumeControl';
import { playSound, useSoundSettings } from '../../audio/soundManager';
import styles from './Taskbar.module.scss';

interface TaskbarProps {
  onLogout: () => void;
  onShutdown: () => void;
}

type TrayId = 'wifi' | 'sound' | 'security' | 'usb';
type TrayPanelId = TrayId | 'calendar';

interface TrayItem {
  id: TrayId;
  iconSrc: string;
  label: string;
  title: string;
  lines: string[];
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFullDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function Taskbar({ onLogout, onShutdown }: TaskbarProps) {
  const { windows, activeWindowId, toggleMinimizeFromTaskbar, closeWindow } = useWindowManager();
  const [startOpen, setStartOpen] = useState(false);
  const [openTray, setOpenTray] = useState<TrayPanelId | null>(null);
  const { volume, muted } = useSoundSettings();
  const isMuted = muted || volume <= 0;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!openTray) return;
    const closeTray = () => setOpenTray(null);
    window.addEventListener('click', closeTray);
    return () => window.removeEventListener('click', closeTray);
  }, [openTray]);

  const trayItems: TrayItem[] = [
    {
      id: 'wifi',
      iconSrc: '/icons/wifi-16.png',
      label: 'Réseau sans fil',
      title: 'Connexion réseau sans fil (Livebox-XP)',
      lines: ['État : Connecté', 'Vitesse : 54,0 Mbits/s • Signal : Excellent (98 %)'],
    },
    {
      id: 'sound',
      iconSrc: '/icons/tray-sound.png',
      label: 'Volume',
      title: isMuted ? 'Volume : Muet' : `Volume : ${Math.round(volume * 100)} %`,
      lines: ['Cliquez pour régler le volume'],
    },
    {
      id: 'security',
      iconSrc: '/icons/tray-security.png',
      label: 'Centre de sécurité',
      title: 'Centre de sécurité Windows',
      lines: ['Pare-feu Windows : Activé', 'Session : Ouverte (sans mot de passe)'],
    },
    {
      id: 'usb',
      iconSrc: '/icons/tray-usb.png',
      label: 'Périphérique USB',
      title: 'Périphérique USB (E:)',
      lines: ['Stockage Portfolio_CV prêt', 'Aucun problème détecté'],
    },
  ];

  const openWindows = (Object.values(windows) as WindowState[]).filter((w) => w.isOpen);
  const activeTrayItem =
    openTray !== 'sound' ? (trayItems.find((item) => item.id === openTray) ?? null) : null;

  const toggleTrayPanel = (id: TrayPanelId) => {
    setStartOpen(false);
    setOpenTray((prev) => {
      const next = prev === id ? null : id;
      if (next && next !== 'sound' && next !== 'calendar') {
        playSound('balloon');
      }
      return next;
    });
  };

  return (
    <>
      {startOpen && (
        <StartMenu
          onClose={() => setStartOpen(false)}
          onLogout={onLogout}
          onShutdown={onShutdown}
        />
      )}

      {activeTrayItem && (
        <div
          // Passer d'une icône à l'autre fait apparaître une nouvelle bulle.
          key={activeTrayItem.id}
          className={styles.trayBalloon}
          onClick={(e) => e.stopPropagation()}
          role="status"
        >
          <div className={styles.balloonHeader}>
            <img src={activeTrayItem.iconSrc} alt="" width={16} height={16} />
            <strong>{activeTrayItem.title}</strong>
          </div>
          {activeTrayItem.lines.map((line) => (
            <div key={line} className={styles.balloonLine}>
              {line}
            </div>
          ))}
        </div>
      )}

      {openTray === 'sound' && <VolumeControl />}
      {openTray === 'calendar' && <TrayCalendar now={now} />}

      <footer className={styles.taskbar} aria-label="Barre des tâches">
        <button
          type="button"
          className={`${styles.startBtn} ${startOpen ? styles.startActive : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setOpenTray(null);
            setStartOpen((prev) => !prev);
          }}
          aria-expanded={startOpen}
          aria-label="Menu Démarrer"
        >
          <WindowsFlagIcon size={18} />
          <span className={styles.startLabel}>Démarrer</span>
        </button>

        <div className={styles.tasksList}>
          {openWindows.map((win) => {
            const isActive = activeWindowId === win.id && !win.isMinimized;
            return (
              <div
                key={win.id}
                className={`${styles.taskTabWrap} ${isActive ? styles.taskActive : ''}`}
              >
                <button
                  type="button"
                  className={styles.taskItemBtn}
                  onClick={() => toggleMinimizeFromTaskbar(win.id)}
                  title={win.title}
                >
                  <AppIcon appId={win.id} size={15} />
                  <span className={styles.taskTitle}>{win.title}</span>
                </button>
                <button
                  type="button"
                  className={styles.taskCloseBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeWindow(win.id);
                  }}
                  title={`Fermer ${win.title}`}
                  aria-label={`Fermer ${win.title}`}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>

        <div className={styles.systemTray}>
          <div className={styles.trayIcons}>
            {trayItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.trayIconBtn} ${openTray === item.id ? styles.trayIconActive : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTrayPanel(item.id);
                }}
                title={`${item.title} — ${item.lines[0]}`}
                aria-label={item.label}
              >
                <img
                  src={item.iconSrc}
                  alt=""
                  width={16}
                  height={16}
                  className={item.id === 'sound' && isMuted ? styles.mutedIcon : undefined}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${styles.clock} ${openTray === 'calendar' ? styles.trayIconActive : ''}`}
            title={formatFullDate(now)}
            aria-label="Horloge — afficher le calendrier"
            onClick={(e) => {
              e.stopPropagation();
              toggleTrayPanel('calendar');
            }}
          >
            {formatClock(now)}
          </button>
        </div>
      </footer>
    </>
  );
}
