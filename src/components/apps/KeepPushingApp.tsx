import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { useClippyEmit } from '../../context/ClippyContext';
import type { RoadMilestoneEvent } from '../three/game/RoadScene';
// import { ExecutableIcon } from '../icons/XpIcons'; // utilisé par le bandeau commenté ci-dessous
import styles from './KeepPushingApp.module.scss';

// Three.js est chargé à la demande pour ne pas alourdir le bundle principal.
const CarViewer = lazy(() => import('../three/CarViewer'));
const RoadGame = lazy(() => import('../three/game/RoadGame'));

type Tab = 'game' | 'garage';

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class ViewerErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <ViewerMessage text="Impossible d'initialiser l'affichage 3D sur ce poste." />;
    }
    return this.props.children;
  }
}

function ViewerMessage({ text }: { text: string }) {
  return <div className={styles.viewerMessage}>{text}</div>;
}

export function KeepPushingApp() {
  const [webglAvailable] = useState(hasWebGL);
  // Onglets masqués pour l'instant (bandeau commenté) : on reste sur la conduite.
  const [tab] = useState<Tab>('game');
  const [autoRotate, setAutoRotate] = useState(true);
  const [wheelsSpinning, setWheelsSpinning] = useState(false);
  const emitClippyAction = useClippyEmit();

  const handleMilestone = useCallback(
    ({ kind, speedKmh }: RoadMilestoneEvent) => {
      emitClippyAction({
        type: 'keep-pushing:milestone',
        payload: { kind, speedKmh },
        signature: kind === 'speed' ? `milestone:speed:${speedKmh}` : 'milestone:offroad',
      });
    },
    [emitClippyAction],
  );

  return (
    <div className={styles.container}>
      {/* <div className={styles.banner}>
        <ExecutableIcon size={32} />
        <div>
          <h2 className={styles.title}>keep-pushing.exe</h2>
          <span className={styles.subtitle}>1000tipla — Visionneuse 3D</span>
        </div>
        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'game'}
            className={`${styles.tab} ${tab === 'game' ? styles.tabActive : ''}`}
            onClick={() => setTab('game')}
          >
            Conduire
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'garage'}
            className={`${styles.tab} ${tab === 'garage' ? styles.tabActive : ''}`}
            onClick={() => setTab('garage')}
          >
            Garage 3D
          </button>
        </div>
      </div> */}

      <div className={styles.viewport}>
        {webglAvailable ? (
          <ViewerErrorBoundary>
            <Suspense fallback={<ViewerMessage text="Chargement de la 1000tipla…" />}>
              {tab === 'game' ? (
                <RoadGame onMilestone={handleMilestone} />
              ) : (
                <CarViewer autoRotate={autoRotate} wheelSpeed={wheelsSpinning ? 14 : 0} />
              )}
            </Suspense>
          </ViewerErrorBoundary>
        ) : (
          <ViewerMessage text="WebGL n'est pas disponible : impossible d'afficher la 1000tipla." />
        )}
      </div>

      {tab === 'garage' && (
        <div className={styles.controls}>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={autoRotate}
              onChange={(e) => setAutoRotate(e.currentTarget.checked)}
            />
            Rotation automatique
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={wheelsSpinning}
              onChange={(e) => setWheelsSpinning(e.currentTarget.checked)}
            />
            Faire tourner les roues
          </label>
          <span className={styles.hint}>Glisser pour tourner • Molette pour zoomer</span>
        </div>
      )}
    </div>
  );
}
