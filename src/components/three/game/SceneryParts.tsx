import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { createRng, ROAD_HALF_WIDTH, SEGMENT_LENGTH } from './gameLogic';

/**
 * Décor low-poly de la balade, dans le même esprit que le modèle de la 1000tipla :
 * formes simples, facettes visibles, couleurs franches façon « Bliss ».
 */

// ---- Géométries et matériaux partagés (créés une seule fois) ----
const GEO = {
  trunk: new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6),
  pine: new THREE.ConeGeometry(1.3, 3.2, 6),
  bush: new THREE.IcosahedronGeometry(1.4, 0),
  pole: new THREE.CylinderGeometry(0.07, 0.09, 5.5, 6),
  arm: new THREE.BoxGeometry(0.08, 0.08, 1.6),
  lamp: new THREE.BoxGeometry(0.5, 0.12, 0.28),
  guidePost: new THREE.BoxGeometry(0.11, 0.72, 0.11),
  reflector: new THREE.BoxGeometry(0.12, 0.14, 0.12),
};

const MAT = {
  trunk: new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.9, flatShading: true }),
  pine: new THREE.MeshStandardMaterial({ color: '#2f7d32', roughness: 0.85, flatShading: true }),
  bush: new THREE.MeshStandardMaterial({ color: '#4ea33b', roughness: 0.85, flatShading: true }),
  metal: new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.4, metalness: 0.7 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffe9a8', emissiveIntensity: 0.6 }),
  guidePost: new THREE.MeshStandardMaterial({ color: '#f2f4f7', roughness: 0.6 }),
  reflector: new THREE.MeshStandardMaterial({ color: '#ff4b2b', emissive: '#ff3b1f', emissiveIntensity: 0.4 }),
};

// ---- Textures dessinées dans un canvas ----
function makeCanvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Texture d'herbe subtile et répétable pour percevoir le défilement latéral de la prairie. */
export function createGrassTexture() {
  const texture = makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#5aa83c';
    ctx.fillRect(0, 0, 256, 256);

    const rng = createRng(404);
    for (let i = 0; i < 650; i += 1) {
      const x = rng() * 256;
      const y = rng() * 256;
      const len = 8 + rng() * 18;
      const shade = rng();
      ctx.fillStyle = shade < 0.5 ? 'rgba(72, 145, 44, 0.35)' : 'rgba(116, 198, 72, 0.28)';
      ctx.fillRect(x, y, len, 3);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(35, 35);
  return texture;
}

/** Bitume + lignes pointillées + vibreurs rouge/blanc, raccordable bout à bout. */
const ROAD_TOTAL_WIDTH = ROAD_HALF_WIDTH * 2 + 2; // + 1 m de vibreur de chaque côté
const roadTexture = makeCanvasTexture(512, 256, (ctx) => {
  const W = 512;
  const H = 256;
  const pxPerM = H / ROAD_TOTAL_WIDTH;
  ctx.fillStyle = '#50545a';
  ctx.fillRect(0, 0, W, H);
  // Grain du bitume
  const rng = createRng(1234);
  for (let i = 0; i < 2500; i += 1) {
    const shade = 70 + Math.floor(rng() * 40);
    ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
    ctx.fillRect(rng() * W, rng() * H, 2, 2);
  }
  // Vibreurs
  const kerb = pxPerM;
  const blocks = 12;
  for (let i = 0; i < blocks; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#d6261c' : '#f4f4f4';
    ctx.fillRect((i * W) / blocks, 0, W / blocks + 1, kerb);
    ctx.fillRect((i * W) / blocks, H - kerb, W / blocks + 1, kerb);
  }
  // Lignes de rive
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, kerb + 3, W, 4);
  ctx.fillRect(0, H - kerb - 7, W, 4);
  // Pointillés entre les voies (à ±1,5 m de l'axe)
  [-1.5, 1.5].forEach((z) => {
    const y = (z + ROAD_TOTAL_WIDTH / 2) * pxPerM;
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect((i * W) / 4, y - 2, W / 8, 4);
    }
  });
});

const roadMaterial = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.9 });
const roadGeometry = new THREE.PlaneGeometry(SEGMENT_LENGTH, ROAD_TOTAL_WIDTH);

// ---- Éléments de décor ----
function Tree({ position, scale, kind }: { position: [number, number, number]; scale: number; kind: 'pine' | 'bush' }) {
  return (
    <group position={position} scale={scale}>
      <mesh geometry={GEO.trunk} material={MAT.trunk} position={[0, 0.7, 0]} castShadow />
      {kind === 'pine' ? (
        <mesh geometry={GEO.pine} material={MAT.pine} position={[0, 2.8, 0]} castShadow />
      ) : (
        <mesh geometry={GEO.bush} material={MAT.bush} position={[0, 2.2, 0]} castShadow />
      )}
    </group>
  );
}

function Lamppost({ x, side }: { x: number; side: 1 | -1 }) {
  const z = side * (ROAD_HALF_WIDTH + 1.6);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={GEO.pole} material={MAT.metal} position={[0, 2.75, 0]} />
      <mesh geometry={GEO.arm} material={MAT.metal} position={[0, 5.45, -side * 0.75]} />
      <mesh geometry={GEO.lamp} material={MAT.lamp} position={[0, 5.36, -side * 1.45]} />
    </group>
  );
}

function GuidePost({ x, side }: { x: number; side: 1 | -1 }) {
  const z = side * (ROAD_HALF_WIDTH + 1.25);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={GEO.guidePost} material={MAT.guidePost} position={[0, 0.36, 0]} />
      <mesh geometry={GEO.reflector} material={MAT.reflector} position={[0, 0.56, 0]} />
    </group>
  );
}

/**
 * Un tronçon de route de SEGMENT_LENGTH mètres. Son décor est tiré
 * d'une graine dépendant de son index : la route est infinie et aléatoire.
 */
export const RoadSegment = memo(function RoadSegment({ index }: { index: number }) {
  const x0 = index * SEGMENT_LENGTH;

  const trees = useMemo(() => {
    const rng = createRng(index * 7919 + 17);
    const trees: Array<{ position: [number, number, number]; scale: number; kind: 'pine' | 'bush' }> = [];
    [1, -1].forEach((side) => {
      const count = Math.floor(rng() * 4);
      for (let i = 0; i < count; i += 1) {
        trees.push({
          position: [rng() * SEGMENT_LENGTH, 0, side * (ROAD_HALF_WIDTH + 4 + rng() * 26)],
          scale: 0.7 + rng() * 0.8,
          kind: rng() < 0.55 ? 'pine' : 'bush',
        });
      }
    });
    return trees;
  }, [index]);

  return (
    <group position={[x0, 0, 0]}>
      <mesh
        geometry={roadGeometry}
        material={roadMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[SEGMENT_LENGTH / 2, 0.01, 0]}
        receiveShadow
      />
      <Lamppost x={SEGMENT_LENGTH / 2} side={index % 2 === 0 ? 1 : -1} />
      <GuidePost x={6} side={1} />
      <GuidePost x={6} side={-1} />
      <GuidePost x={18} side={1} />
      <GuidePost x={18} side={-1} />
      {trees.map((tree, i) => (
        <Tree key={i} {...tree} />
      ))}
    </group>
  );
});
