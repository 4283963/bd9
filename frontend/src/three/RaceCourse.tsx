import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls, Sky, Html } from '@react-three/drei';
import * as THREE from 'three';
import { CanyonTerrain } from './CanyonTerrain';
import { WaterSurface } from './WaterSurface';
import { KayakBoat } from './KayakBoat';
import { BoatPhysics } from './BoatPhysics';
import { useSimulationStore } from '../store/useSimulationStore';

export function RaceCourse() {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null);
  const boatState = useSimulationStore((state) => state.boatState);
  const waterResistance = useSimulationStore((state) => state.waterResistance);
  const accident = useSimulationStore((state) => state.accident);

  useFrame(() => {
    if (cameraRef.current) {
      const cameraDistance = accident.isActive ? 3.5 : 12;
      const cameraHeight = accident.isActive ? 1.8 : 6;
      const cameraFov = accident.isActive ? 85 : 60;
      const smoothFactor = accident.isActive ? 0.15 : 0.05;

      const targetX = boatState.position.x - Math.sin(boatState.rotation.y) * cameraDistance;
      const targetZ = boatState.position.z + Math.cos(boatState.rotation.y) * cameraDistance;
      const targetY = cameraHeight;

      cameraRef.current.position.x += (targetX - cameraRef.current.position.x) * smoothFactor;
      cameraRef.current.position.y += (targetY - cameraRef.current.position.y) * smoothFactor;
      cameraRef.current.position.z += (targetZ - cameraRef.current.position.z) * smoothFactor;

      cameraRef.current.fov += (cameraFov - cameraRef.current.fov) * 0.05;
      cameraRef.current.updateProjectionMatrix();

      const lookAtOffset = accident.isActive ? 0.8 : 1;
      cameraRef.current.lookAt(
        boatState.position.x,
        boatState.position.y + lookAtOffset,
        boatState.position.z
      );
    }
  });

  const gatePositions = useMemo(() => {
    const gates: { x: number; z: number; isUpstream: boolean }[] = [];
    for (let i = 0; i < 20; i++) {
      gates.push({
        x: (Math.random() - 0.5) * 20,
        z: -20 - i * 25,
        isUpstream: i % 5 === 0,
      });
    }
    return gates;
  }, []);

  return (
    <>
      <Sky
        distance={450000}
        sunPosition={[100, 50, 100]}
        inclination={0.5}
        azimuth={0.25}
      />

      <ambientLight intensity={0.4} />
      <directionalLight
        position={[50, 100, 50]}
        intensity={1.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-far={500}
        shadow-camera-left={-100}
        shadow-camera-right={100}
        shadow-camera-top={100}
        shadow-camera-bottom={-100}
      />
      <hemisphereLight args={['#87CEEB', '#3d5c5c', 0.6]} />

      <fog attach="fog" args={['#a8c8e8', 50, 300]} />

      <CanyonTerrain length={500} width={40} />
      <WaterSurface length={500} width={40} waterResistance={waterResistance} />

      <Gates positions={gatePositions} />

      <BoatPhysics>
        <KayakBoat boatState={boatState} waterResistance={waterResistance} accident={accident} />
      </BoatPhysics>

      <FinishLine z={-480} />
      <StartLine z={0} />

      <perspectiveCamera
        ref={cameraRef}
        makeDefault
        position={[0, 6, 12]}
        fov={60}
        near={0.1}
        far={1000}
      />

      <OrbitControls
        enablePan={false}
        minDistance={5}
        maxDistance={50}
        maxPolarAngle={Math.PI / 2 - 0.1}
      />
    </>
  );
}

function Gates({ positions }: { positions: { x: number; z: number; isUpstream: boolean }[] }) {
  return (
    <group>
      {positions.map((pos, i) => (
        <Gate key={i} x={pos.x} z={pos.z} isUpstream={pos.isUpstream} number={i + 1} />
      ))}
    </group>
  );
}

function Gate({ x, z, isUpstream, number }: { x: number; z: number; isUpstream: boolean; number: number }) {
  const leftPole = useMemo(() => new THREE.CylinderGeometry(0.1, 0.15, 6, 8), []);
  const rightPole = useMemo(() => new THREE.CylinderGeometry(0.1, 0.15, 6, 8), []);
  const crossbar = useMemo(() => new THREE.CylinderGeometry(0.05, 0.05, 4, 8), []);

  const poleColor = isUpstream ? '#228B22' : '#ff3333';

  return (
    <group position={[x, 3, z]}>
      <mesh position={[-2, 0, 0]} geometry={leftPole} castShadow>
        <meshStandardMaterial color={poleColor} />
      </mesh>
      <mesh position={[2, 0, 0]} geometry={rightPole} castShadow>
        <meshStandardMaterial color={poleColor} />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation={[0, 0, Math.PI / 2]} geometry={crossbar}>
        <meshStandardMaterial color={poleColor} />
      </mesh>
      <mesh position={[0, 3, 0]}>
        <textGeometry args={[`${number}`, { size: 0.5, height: 0.05 }]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function FinishLine({ z }: { z: number }) {
  return (
    <group position={[0, 1, z]}>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 2]} />
        <meshBasicMaterial color="#ff0000" transparent opacity={0.8} />
      </mesh>
      <mesh position={[-15, 5, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 10, 8]} />
        <meshStandardMaterial color="#ffff00" />
      </mesh>
      <mesh position={[15, 5, 0]}>
        <cylinderGeometry args={[0.2, 0.2, 10, 8]} />
        <meshStandardMaterial color="#ffff00" />
      </mesh>
    </group>
  );
}

function StartLine({ z }: { z: number }) {
  return (
    <group position={[0, 1, z]}>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[30, 2]} />
        <meshBasicMaterial color="#00ff00" transparent opacity={0.8} />
      </mesh>
    </group>
  );
}
