import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Canvas } from '@react-three/fiber';
import { MAX_SPEED_KMH } from './gameLogic';
import { RoadScene, type DriveInput, type RoadMilestoneEvent } from './RoadScene';
import styles from './RoadGame.module.scss';

const KEY_BINDINGS: Record<string, keyof DriveInput> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  KeyQ: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'accelerate',
  KeyW: 'accelerate',
  KeyZ: 'accelerate',
  ArrowDown: 'brake',
  KeyS: 'brake',
};

const EMPTY_INPUT: DriveInput = { left: false, right: false, accelerate: false, brake: false };

export interface RoadGameProps {
  onMilestone?: (event: RoadMilestoneEvent) => void;
}

/** Balade libre avec la 1000tipla sur une route infinie : la voiture, la route et la vitesse. */
export default function RoadGame({ onMilestone }: RoadGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<DriveInput>({ ...EMPTY_INPUT });
  const [speedKmh, setSpeedKmh] = useState(0);

  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const binding = KEY_BINDINGS[e.code];
    if (!binding) return;
    e.preventDefault();
    inputRef.current[binding] = true;
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    const binding = KEY_BINDINGS[e.code];
    if (binding) inputRef.current[binding] = false;
  };

  const speedIntensity = Math.min(1, Math.max(0, (speedKmh - 140) / (MAX_SPEED_KMH - 140)));

  return (
    <div
      ref={containerRef}
      className={styles.game}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => {
        inputRef.current = { ...EMPTY_INPUT };
      }}
      onPointerDown={() => containerRef.current?.focus()}
      aria-label="Conduite de la 1000tipla"
    >
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [-8.2, 3.5, 0], fov: 50, near: 0.1, far: 600 }}
        // offsetSize : ignore le zoom d'ouverture de la fenêtre, qui fausserait la taille mesurée.
        resize={{ offsetSize: true }}
      >
        <RoadScene inputRef={inputRef} onSpeed={setSpeedKmh} onMilestone={onMilestone} />
      </Canvas>

      <div
        className={styles.speedLines}
        aria-hidden="true"
        style={{ '--speed-intensity': speedIntensity.toFixed(3) } as CSSProperties}
      />

      <div className={styles.speedometer}>
        <span className={styles.speedValue}>{speedKmh}</span>
        <span className={styles.speedUnit}>km/h</span>
      </div>

      <div className={styles.hint}>↑ accélérer • ↓ freiner • ← → diriger</div>
    </div>
  );
}
