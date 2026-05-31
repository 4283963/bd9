import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface CanyonTerrainProps {
  length?: number;
  width?: number;
}

export function CanyonTerrain({ length = 500, width = 40 }: CanyonTerrainProps) {
  const leftWallRef = useRef<THREE.Mesh>(null);
  const rightWallRef = useRef<THREE.Mesh>(null);
  const groundRef = useRef<THREE.Mesh>(null);

  const groundGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width * 1.5, length, 100, 200);
    const positions = geo.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i);

      let y = 0;
      const distFromCenter = Math.abs(x);
      const wallThreshold = width * 0.35;

      if (distFromCenter > wallThreshold) {
        const wallHeight = (distFromCenter - wallThreshold) * 3;
        y = wallHeight + Math.sin(z * 0.08) * 2 + Math.sin(z * 0.03) * 3;
      } else {
        const riverDepth = -1.5;
        const noise = Math.sin(z * 0.1) * 0.3 + Math.sin(x * 0.5 + z * 0.07) * 0.2;
        y = riverDepth + noise;
      }

      positions.setZ(i, y);
    }

    geo.computeVertexNormals();
    return geo;
  }, [length, width]);

  const leftWallGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(80, length, 40, 200);
    const positions = geo.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const height = 15 + Math.sin(z * 0.05) * 5 + Math.sin(z * 0.02) * 8;
      const yFactor = x / 40 + 0.5;
      const y = Math.pow(yFactor, 1.5) * height + Math.sin(z * 0.08 + x * 0.1) * 1.5;
      positions.setZ(i, y);
    }

    geo.computeVertexNormals();
    return geo;
  }, [length]);

  const rightWallGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(80, length, 40, 200);
    const positions = geo.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const height = 15 + Math.sin(z * 0.06 + 2) * 5 + Math.sin(z * 0.015 + 1) * 8;
      const yFactor = -x / 40 + 0.5;
      const y = Math.pow(yFactor, 1.5) * height + Math.sin(z * 0.07 + x * 0.12 + 1) * 1.5;
      positions.setZ(i, y);
    }

    geo.computeVertexNormals();
    return geo;
  }, [length]);

  useFrame(() => {
    if (groundRef.current) {
      const mat = groundRef.current.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.y += 0.002;
      }
    }
  });

  return (
    <group>
      <mesh ref={groundRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -length / 2]} geometry={groundGeometry} receiveShadow>
        <meshStandardMaterial color="#5a4a3a" roughness={0.9} metalness={0.1} />
      </mesh>

      <mesh ref={leftWallRef} rotation={[-Math.PI / 2, 0, 0]} position={[-width * 0.8, 0, -length / 2]} geometry={leftWallGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#4a6a5a" roughness={0.85} metalness={0.05} />
      </mesh>

      <mesh ref={rightWallRef} rotation={[-Math.PI / 2, 0, 0]} position={[width * 0.8, 0, -length / 2]} geometry={rightWallGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#5a7a6a" roughness={0.85} metalness={0.05} />
      </mesh>

      <RiverRocks width={width} length={length} />
    </group>
  );
}

function RiverRocks({ width, length }: { width: number; length: number }) {
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const rockCount = 80;

  const { positions, scales, rotations } = useMemo(() => {
    const pos: [number, number, number][] = [];
    const sca: number[] = [];
    const rot: [number, number, number][] = [];

    for (let i = 0; i < rockCount; i++) {
      const z = -Math.random() * length;
      const side = Math.random() > 0.5 ? 1 : -1;
      const x = side * (width * 0.25 + Math.random() * width * 0.15);
      const y = -1 + Math.random() * 0.5;
      pos.push([x, y, z]);
      sca.push(0.5 + Math.random() * 2);
      rot.push([Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI]);
    }

    return { positions: pos, scales: sca, rotations: rot };
  }, [width, length, rockCount]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    if (!rocksRef.current) return;

    for (let i = 0; i < rockCount; i++) {
      dummy.position.set(positions[i][0], positions[i][1], positions[i][2]);
      dummy.rotation.set(rotations[i][0], rotations[i][1], rotations[i][2]);
      dummy.scale.setScalar(scales[i]);
      dummy.updateMatrix();
      rocksRef.current.setMatrixAt(i, dummy.matrix);
    }
    rocksRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={rocksRef} args={[undefined, undefined, rockCount]} castShadow receiveShadow>
      <dodecahedronGeometry args={[1, 0]} />
      <meshStandardMaterial color="#6a6a6a" roughness={0.9} />
    </instancedMesh>
  );
}
