import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Multipla1000tipla } from './Multipla1000tipla';

interface CarViewerProps {
  autoRotate?: boolean;
  wheelSpeed?: number;
}

/**
 * Scène 3D de présentation de la 1000tipla : studio éclairé localement
 * (aucun HDR téléchargé), ombre de contact et caméra orbitale.
 */
export default function CarViewer({ autoRotate = true, wheelSpeed = 0 }: CarViewerProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      // offsetSize : ignore le zoom d'ouverture de la fenêtre, qui fausserait la taille mesurée.
      resize={{ offsetSize: true }}
      camera={{ position: [5.2, 2.4, 5.4], fov: 35 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
    >
      <color attach="background" args={['#dfe7f3']} />
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[5, 8, 4]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4, -3]} intensity={0.5} />

      {/* Environnement « studio » généré localement pour les reflets */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[6, 2, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="ring" color="#9ec3ff" intensity={1} position={[0, 2, 6]} scale={3} />
      </Environment>

      <group position={[0, -0.8, 0]}>
        <Multipla1000tipla wheelSpeed={wheelSpeed} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={9} blur={2.2} far={2} />
      </group>

      <OrbitControls
        makeDefault
        autoRotate={autoRotate}
        autoRotateSpeed={0.9}
        enablePan={false}
        minDistance={3.5}
        maxDistance={12}
        maxPolarAngle={Math.PI / 2 - 0.05}
        target={[0, 0, 0]}
      />
    </Canvas>
  );
}
