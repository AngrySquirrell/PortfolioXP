import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Multipla1000tipla } from '../Multipla1000tipla';
import {
  CAR_MAX_Z,
  MAX_SPEED,
  ROAD_HALF_WIDTH,
  SEGMENT_LENGTH,
  STEER_SPEED,
  createRng,
  updateSpeed,
} from './gameLogic';
import { RoadSegment, createGrassTexture } from './SceneryParts';

export interface DriveInput {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
}

export interface RoadMilestoneEvent {
  kind: 'speed' | 'offroad';
  speedKmh: number;
}

interface RoadSceneProps {
  inputRef: MutableRefObject<DriveInput>;
  /** Appelé ≈10 fois par seconde avec la vitesse en km/h. */
  onSpeed: (speedKmh: number) => void;
  /** Appelé ponctuellement lors de paliers de vitesse ou de sortie de route. */
  onMilestone?: (event: RoadMilestoneEvent) => void;
}

const SEGMENTS_BEHIND = 2;
const SEGMENTS_AHEAD = 10;
const WHEEL_RADIUS = 0.34;
const BASE_FOV = 50;
const MAX_FOV_BOOST = 26;
const WIND_COUNT = 56;
const WIND_MIN_X = -12;
const WIND_MAX_X = 24;
const WIND_SPEED_THRESHOLD = 11; // ~40 km/h
const GRASS_SPAN = 700;
const GRASS_REPEAT = 35;
const GRASS_TILE_METERS = GRASS_SPAN / GRASS_REPEAT;
const SPEED_MILESTONES_KMH = [100, 200, 290];

/** Fond « Bliss » : collines vertes et nuages, fixes par rapport à la caméra. */
function BlissBackdrop() {
  const hills = useMemo(
    () => [
      { pos: [230, -38, -70], scale: [120, 50, 90], color: '#5fae3a' },
      { pos: [250, -42, 60], scale: [140, 52, 100], color: '#4f9e33' },
      { pos: [205, -30, 0], scale: [90, 36, 70], color: '#6bbb43' },
      { pos: [190, -34, 130], scale: [80, 40, 60], color: '#58a83a' },
      { pos: [190, -34, -140], scale: [80, 40, 60], color: '#58a83a' },
    ],
    [],
  );
  const clouds = useMemo(() => {
    const rng = createRng(99);
    return Array.from({ length: 9 }, () => ({
      pos: [150 + rng() * 120, 35 + rng() * 25, -160 + rng() * 320] as [number, number, number],
      scale: 6 + rng() * 9,
    }));
  }, []);
  return (
    <group>
      {hills.map((h, i) => (
        <mesh key={i} position={h.pos as [number, number, number]} scale={h.scale as [number, number, number]}>
          <sphereGeometry args={[1, 24, 12]} />
          <meshStandardMaterial color={h.color} roughness={1} fog={false} />
        </mesh>
      ))}
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.scale}>
          {[
            [0, 0, 0, 1],
            [1.1, -0.2, 0.3, 0.75],
            [-1.1, -0.25, -0.2, 0.7],
            [0.4, 0.35, -0.4, 0.65],
          ].map(([x, y, z, s], j) => (
            <mesh key={j} position={[x, y, z]} scale={[s * 1.4, s * 0.7, s]}>
              <icosahedronGeometry args={[1, 1]} />
              <meshStandardMaterial
                color="#ffffff"
                roughness={1}
                flatShading
                emissive="#ffffff"
                emissiveIntensity={0.25}
                fog={false}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/**
 * Filets de vent 3D instanciés autour de la voiture : invisibles à l'arrêt,
 * ils s'allongent et défilent de plus en plus vite pour matérialiser la vitesse.
 */
function WindStreaks({ speedRef }: { speedRef: MutableRefObject<number> }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#eef7ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );

  const particles = useMemo(() => {
    const rng = createRng(2026);
    return Array.from({ length: WIND_COUNT }, () => {
      const side = rng() < 0.5 ? -1 : 1;
      const lateral = side * (1.7 + rng() * 8.5);
      return {
        x: WIND_MIN_X + rng() * (WIND_MAX_X - WIND_MIN_X),
        y: 0.35 + rng() * 4.4,
        z: lateral,
        baseLen: 0.7 + rng() * 1.4,
        speedMul: 1.2 + rng() * 0.55,
      };
    });
  }, []);

  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(rawDt, 0.05);
    const speed = speedRef.current;

    if (speed < WIND_SPEED_THRESHOLD) {
      material.opacity = THREE.MathUtils.lerp(material.opacity, 0, Math.min(1, dt * 10));
      if (material.opacity < 0.01) {
        mesh.visible = false;
        return;
      }
    } else {
      mesh.visible = true;
      const intensity = THREE.MathUtils.clamp(
        (speed - WIND_SPEED_THRESHOLD) / (MAX_SPEED - WIND_SPEED_THRESHOLD),
        0,
        1,
      );
      const targetOpacity = 0.1 + intensity * 0.45;
      material.opacity = THREE.MathUtils.lerp(material.opacity, targetOpacity, Math.min(1, dt * 8));
    }

    const speedRatio = THREE.MathUtils.clamp(speed / MAX_SPEED, 0, 1);
    const streakScaleX = 0.8 + speedRatio * 4.8;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.x -= speed * p.speedMul * dt;
      if (p.x < WIND_MIN_X) {
        p.x = WIND_MAX_X + (p.x - WIND_MIN_X);
      }
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.set(p.baseLen * streakScaleX, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, WIND_COUNT]} material={material} frustumCulled={false}>
      <boxGeometry args={[1, 0.022, 0.022]} />
    </instancedMesh>
  );
}

/**
 * Balade sur une route infinie : la voiture reste vers l'origine et c'est
 * le « monde » (route et décor) qui défile en -X.
 */
export function RoadScene({ inputRef, onSpeed, onMilestone }: RoadSceneProps) {
  const camera = useThree((s) => s.camera);
  const worldRef = useRef<THREE.Group>(null);
  const carRef = useRef<THREE.Group>(null);
  const wheelSpeedRef = useRef(0);
  const speedRef = useRef(0);
  const drive = useRef({
    distance: 0,
    speed: 0,
    z: 0,
    lateralVel: 0,
    hudTimer: 0,
    offRoadTimer: 0,
    offRoadNotified: false,
    lastMilestoneIdx: -1,
    elapsed: 0,
  });
  const [baseSegment, setBaseSegment] = useState(0);
  const lookTarget = useMemo(() => new THREE.Vector3(), []);
  const grassTexture = useMemo(() => createGrassTexture(), []);

  useEffect(() => () => grassTexture.dispose(), [grassTexture]);

  useFrame((_, rawDt) => {
    const d = drive.current;
    const dt = Math.min(rawDt, 0.05);
    d.elapsed += dt;
    const input = inputRef.current;

    // Vitesse et direction (on ne braque qu'en roulant)
    const offRoad = Math.abs(d.z) > ROAD_HALF_WIDTH - 1.1;
    d.speed = updateSpeed(d.speed, input, offRoad, dt);
    speedRef.current = d.speed;
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const grip = Math.min(1, d.speed / 6);
    const targetLat = steer * STEER_SPEED * grip * (0.75 + Math.min(d.speed, 45) / 120);
    d.lateralVel += (targetLat - d.lateralVel) * Math.min(1, dt * 10);
    d.z = THREE.MathUtils.clamp(d.z + d.lateralVel * dt, -CAR_MAX_Z, CAR_MAX_Z);
    if (Math.abs(d.z) >= CAR_MAX_Z) d.lateralVel = 0;
    d.distance += d.speed * dt;

    const speedKmh = Math.round(d.speed * 3.6);
    d.hudTimer -= dt;
    if (d.hudTimer <= 0) {
      d.hudTimer = 0.1;
      onSpeed(speedKmh);
    }

    if (onMilestone) {
      for (let i = d.lastMilestoneIdx + 1; i < SPEED_MILESTONES_KMH.length; i += 1) {
        if (speedKmh >= SPEED_MILESTONES_KMH[i]) {
          d.lastMilestoneIdx = i;
          onMilestone({ kind: 'speed', speedKmh: SPEED_MILESTONES_KMH[i] });
        }
      }
      if (offRoad && d.speed > 15) {
        d.offRoadTimer += dt;
        if (d.offRoadTimer > 2.5 && !d.offRoadNotified) {
          d.offRoadNotified = true;
          onMilestone({ kind: 'offroad', speedKmh });
        }
      } else {
        d.offRoadTimer = 0;
        if (!offRoad) d.offRoadNotified = false;
      }
    }

    // Tronçons visibles + défilement du monde et de la texture d'herbe
    const segment = Math.floor(d.distance / SEGMENT_LENGTH);
    if (segment !== baseSegment) setBaseSegment(segment);
    if (worldRef.current) worldRef.current.position.x = -d.distance;
    grassTexture.offset.x = (d.distance / GRASS_TILE_METERS) % 1;

    // Voiture : position latérale, lacet et roulis
    const car = carRef.current;
    if (car) {
      car.position.z = d.z;
      car.rotation.y = THREE.MathUtils.lerp(car.rotation.y, -d.lateralVel * 0.035, Math.min(1, dt * 8));
      car.rotation.x = THREE.MathUtils.lerp(car.rotation.x, d.lateralVel * 0.012, Math.min(1, dt * 6));
    }
    wheelSpeedRef.current = d.speed / WHEEL_RADIUS;

    // Caméra de poursuite : FOV progressif, recul léger, vibrations haute vitesse et roulis en virage
    const speedRatio = THREE.MathUtils.clamp(d.speed / MAX_SPEED, 0, 1);
    const targetFov = BASE_FOV + Math.pow(speedRatio, 1.15) * MAX_FOV_BOOST;
    if (camera instanceof THREE.PerspectiveCamera) {
      const nextFov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 8));
      if (Math.abs(camera.fov - nextFov) > 0.02) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

    const rumbleIntensity = Math.max(0, speedRatio - 0.44) / 0.56;
    const shakeY = rumbleIntensity * (Math.sin(d.elapsed * 42) * 0.022 + Math.sin(d.elapsed * 67) * 0.014);
    const shakeZ = rumbleIntensity * Math.sin(d.elapsed * 53) * 0.026;
    const camX = -8.2 - speedRatio * 0.75;
    const camY = 3.5 - speedRatio * 0.28 + shakeY;
    const camZ = d.z * 0.52 + shakeZ;

    camera.position.set(camX, camY, camZ);
    lookTarget.set(8 + speedRatio * 2.5, 0.7, d.z * 0.35);
    camera.lookAt(lookTarget);
    camera.rotation.z += -d.lateralVel * 0.008;
  });

  const segments = [];
  for (let i = baseSegment - SEGMENTS_BEHIND; i <= baseSegment + SEGMENTS_AHEAD; i += 1) {
    segments.push(<RoadSegment key={i} index={i} />);
  }

  return (
    <>
      <color attach="background" args={['#5c9ae8']} />
      <fog attach="fog" args={['#a9c9f2', 60, 230]} />
      <hemisphereLight args={['#cfe3ff', '#4f8a2e', 1.1]} />
      <directionalLight position={[14, 8, -6]} intensity={0.6} />
      <directionalLight
        position={[-10, 16, 7]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />

      {/* Prairie infinie avec texture d'herbe défilante pour le flux optique latéral */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[100, 0, 0]} receiveShadow>
        <planeGeometry args={[GRASS_SPAN, GRASS_SPAN]} />
        <meshStandardMaterial map={grassTexture} roughness={1} />
      </mesh>
      <BlissBackdrop />

      <group ref={worldRef}>{segments}</group>

      <WindStreaks speedRef={speedRef} />

      <group ref={carRef}>
        <Multipla1000tipla wheelSpeedRef={wheelSpeedRef} />
      </group>
    </>
  );
}
