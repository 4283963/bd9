import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface WaterSurfaceProps {
  length?: number;
  width?: number;
  waterResistance: number;
}

export function WaterSurface({ length = 500, width = 40, waterResistance }: WaterSurfaceProps) {
  const waterRef = useRef<THREE.Mesh>(null);
  const foamRef = useRef<THREE.Points>(null);
  const timeRef = useRef(0);

  const waterGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(width * 0.9, length, 120, 300);
    return geo;
  }, [length, width]);

  const foamGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const particleCount = 2000;
    const positions = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * width * 0.85;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = -Math.random() * length;
      sizes[i] = Math.random() * 2 + 0.5;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    return geo;
  }, [length, width]);

  const foamMaterial = useMemo(() => {
    return new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.3,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true,
    });
  }, []);

  useFrame((_, delta) => {
    timeRef.current += delta;
    const t = timeRef.current;

    if (waterRef.current) {
      const positions = waterGeometry.attributes.position;
      const normal = waterGeometry.attributes.normal;

      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const z = positions.getY(i);

        const wave1 = Math.sin(z * 0.4 + t * 3) * 0.15;
        const wave2 = Math.sin(x * 0.8 + z * 0.3 + t * 2.5) * 0.1;
        const wave3 = Math.sin(z * 0.15 + x * 0.2 + t * 1.5) * 0.08;
        const turbulence = Math.sin(x * 3 + z * 2 + t * 4) * 0.05;

        const y = wave1 + wave2 + wave3 + turbulence;
        positions.setZ(i, y);
      }

      positions.needsUpdate = true;
      waterGeometry.computeVertexNormals();
      normal.needsUpdate = true;

      const mat = waterRef.current.material as THREE.MeshPhysicalMaterial;
      const greenAmount = Math.min(waterResistance / 500, 1.0);
      mat.color.setRGB(0.1 + greenAmount * 0.3, 0.3 + greenAmount * 0.5, 0.5 - greenAmount * 0.2);
    }

    if (foamRef.current) {
      const positions = foamGeometry.attributes.position as THREE.BufferAttribute;
      const arr = positions.array as Float32Array;

      for (let i = 0; i < 2000; i++) {
        const idx = i * 3;
        arr[idx + 2] += delta * 8;

        if (arr[idx + 2] > 0) {
          arr[idx] = (Math.random() - 0.5) * width * 0.85;
          arr[idx + 2] = -length;
        }

        arr[idx + 1] = Math.sin(t * 2 + i * 0.1) * 0.1 + 0.1;
      }
      positions.needsUpdate = true;
    }
  });

  return (
    <group position={[0, 0.1, -length / 2]}>
      <mesh ref={waterRef} rotation={[-Math.PI / 2, 0, 0]} geometry={waterGeometry} receiveShadow>
        <meshPhysicalMaterial
          color="#1a4a6a"
          transparent
          opacity={0.85}
          roughness={0.1}
          metalness={0.1}
          clearcoat={0.8}
          clearcoatRoughness={0.1}
          ior={1.33}
          transmission={0.9}
          thickness={0.5}
        />
      </mesh>

      <points ref={foamRef} geometry={foamGeometry} material={foamMaterial} />

      <WaterFlowLines width={width} length={length} />
    </group>
  );
}

function WaterFlowLines({ width, length }: { width: number; length: number }) {
  const linesRef = useRef<THREE.LineSegments>(null);
  const timeRef = useRef(0);

  const lineCount = 60;
  const pointsPerLine = 15;

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const totalPoints = lineCount * pointsPerLine * 2;
    const positions = new Float32Array(totalPoints * 3);

    for (let i = 0; i < lineCount; i++) {
      const baseX = (Math.random() - 0.5) * width * 0.7;
      const baseZ = -Math.random() * length;

      for (let j = 0; j < pointsPerLine; j++) {
        const idx = (i * pointsPerLine + j) * 6;
        const zOffset = j * 0.5;

        positions[idx] = baseX;
        positions[idx + 1] = 0.02;
        positions[idx + 2] = baseZ - zOffset;

        positions[idx + 3] = baseX + (Math.random() - 0.5) * 0.3;
        positions[idx + 4] = 0.02;
        positions[idx + 5] = baseZ - zOffset - 0.3;
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [width, length]);

  useFrame((_, delta) => {
    timeRef.current += delta;
    if (!linesRef.current) return;

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const arr = positions.array as Float32Array;
    const t = timeRef.current;

    for (let i = 0; i < lineCount; i++) {
      const lineStartIdx = i * pointsPerLine * 6;
      const flowSpeed = 8 + Math.sin(t * 0.5 + i) * 2;

      for (let j = 0; j < pointsPerLine * 2; j++) {
        const idx = lineStartIdx + j * 3;
        arr[idx + 2] += delta * flowSpeed;

        if (arr[idx + 2] > 5) {
          arr[idx + 2] = -length + Math.random() * 20;
        }
      }
    }
    positions.needsUpdate = true;
  });

  return (
    <lineSegments ref={linesRef} geometry={geometry}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.3} />
    </lineSegments>
  );
}
