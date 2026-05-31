import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { BoatState, AccidentState } from '../types/paddle';

interface KayakBoatProps {
  boatState: BoatState;
  waterResistance: number;
  accident: AccidentState;
}

export function KayakBoat({ boatState, waterResistance, accident }: KayakBoatProps) {
  const boatRef = useRef<THREE.Group>(null);
  const paddleLeftRef = useRef<THREE.Group>(null);
  const paddleRightRef = useRef<THREE.Group>(null);
  const hullMaterialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const timeRef = useRef(0);

  const hullGeometry = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.4, 0.5, 4.5, 12, 1, true);
    const positions = geo.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);

      const normalizedY = (y + 2.25) / 4.5;
      const taper = Math.sin(normalizedY * Math.PI);
      const newX = x * taper * 0.9;
      const newZ = z * taper * 0.7;

      const hullCurve = Math.sin(normalizedY * Math.PI * 2) * 0.05;

      positions.setX(i, newX);
      positions.setZ(i, newZ + hullCurve);
    }

    geo.computeVertexNormals();
    return geo;
  }, []);

  const seatGeometry = useMemo(() => {
    return new THREE.BoxGeometry(0.6, 0.15, 0.8);
  }, []);

  const paddleGeometry = useMemo(() => {
    const shaftGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8);
    const bladeGeo = new THREE.BoxGeometry(0.2, 0.5, 0.05);

    const group = new THREE.Group();

    const shaft = new THREE.Mesh(shaftGeo);
    shaft.position.y = 0;
    group.add(shaft);

    const bladeTop = new THREE.Mesh(bladeGeo);
    bladeTop.position.y = 1.3;
    bladeTop.rotation.z = Math.PI / 6;
    group.add(bladeTop);

    const bladeBottom = new THREE.Mesh(bladeGeo);
    bladeBottom.position.y = -1.3;
    bladeBottom.rotation.z = -Math.PI / 6;
    group.add(bladeBottom);

    return group;
  }, []);

  useFrame((_, delta) => {
    timeRef.current += delta;
    const t = timeRef.current;

    if (boatRef.current) {
      const baseY = boatState.position.y + Math.sin(t * 2) * 0.05;
      const accidentShake = accident.isActive ? Math.sin(t * 20) * 0.02 : 0;

      boatRef.current.position.set(
        boatState.position.x + accidentShake,
        baseY,
        boatState.position.z + accidentShake * 0.5
      );

      boatRef.current.rotation.set(
        boatState.rotation.x + Math.sin(t * 1.5) * 0.02,
        boatState.rotation.y + (accident.isActive ? Math.sin(t * 10) * 0.03 : 0),
        boatState.rotation.z + Math.sin(t * 3) * 0.01
      );
    }

    if (hullMaterialRef.current && accident.isActive) {
      const flashIntensity = (Math.sin(t * 8) + 1) / 2;
      const red = 0.3 + flashIntensity * 0.7;
      hullMaterialRef.current.color.setRGB(red, 0.05, 0.05);
      hullMaterialRef.current.emissive.setRGB(flashIntensity * 0.8, 0, 0);
      hullMaterialRef.current.emissiveIntensity = flashIntensity * 1.5;
    } else if (hullMaterialRef.current) {
      const greenTint = Math.min(waterResistance / 500, 1.0);
      hullMaterialRef.current.color.setRGB(
        0.9 - greenTint * 0.7,
        0.1 + greenTint * 0.6,
        0.1 - greenTint * 0.05
      );
      hullMaterialRef.current.emissive.setRGB(0, 0, 0);
      hullMaterialRef.current.emissiveIntensity = 0;
    }

    const paddleSpeed = accident.isActive ? 0.5 : boatState.speed * 2;
    const paddleAngle = Math.sin(t * paddleSpeed) * 0.8;

    if (paddleLeftRef.current) {
      paddleLeftRef.current.rotation.y = paddleAngle;
      paddleLeftRef.current.rotation.x = Math.sin(t * paddleSpeed + Math.PI) * 0.3;
    }

    if (paddleRightRef.current) {
      paddleRightRef.current.rotation.y = -paddleAngle;
      paddleRightRef.current.rotation.x = Math.sin(t * paddleSpeed) * 0.3;
    }
  });

  const greenTint = Math.min(waterResistance / 500, 1.0);
  const hullColor = new THREE.Color().setRGB(
    0.9 - greenTint * 0.7,
    0.1 + greenTint * 0.6,
    0.1 - greenTint * 0.05
  );

  return (
    <group ref={boatRef}>
      <mesh geometry={hullGeometry} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          ref={hullMaterialRef}
          color={hullColor}
          roughness={0.3}
          metalness={0.6}
          clearcoat={0.5}
        />
      </mesh>

      <mesh geometry={seatGeometry} position={[0, 0.25, 0]} castShadow>
        <meshStandardMaterial color="#2a2a2a" roughness={0.9} />
      </mesh>

      <group ref={paddleLeftRef} position={[-0.6, 0.1, 0.2]}>
        <primitive object={paddleGeometry} dispose={null}>
          <meshStandardMaterial color="#8b4513" />
        </primitive>
      </group>

      <group ref={paddleRightRef} position={[0.6, 0.1, 0.2]}>
        <primitive object={paddleGeometry.clone()} dispose={null}>
          <meshStandardMaterial color="#8b4513" />
        </primitive>
      </group>

      {accident.isActive && (
        <group position={[0, 3.5, 2]}>
          <Html
            center
            distanceFactor={8}
            style={{
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                background: 'linear-gradient(135deg, #ff0000 0%, #cc0000 100%)',
                color: '#ffffff',
                padding: '12px 24px',
                borderRadius: '8px',
                fontSize: '18px',
                fontWeight: 'bold',
                whiteSpace: 'nowrap',
                boxShadow: '0 0 20px rgba(255,0,0,0.8), 0 0 40px rgba(255,0,0,0.4)',
                border: '2px solid #ffff00',
                animation: 'pulse 0.5s ease-in-out infinite',
                textAlign: 'center',
                transform: `scale(${1 + Math.sin(Date.now() / 200) * 0.1})`,
              }}
            >
              <div style={{ fontSize: '20px', marginBottom: '4px' }}>🚨 设备卡死！</div>
              <div style={{ fontSize: '14px' }}>请求紧急救援！</div>
              <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.9 }}>
                {accident.data && `拉力: L=${accident.data.left_force.toFixed(0)}N R=${accident.data.right_force.toFixed(0)}N`}
              </div>
            </div>
          </Html>

          <pointLight color="#ff0000" intensity={3} distance={15} decay={2}>
            <animate
              attributeName="intensity"
              values="0;4;0"
              dur="0.5s"
              repeatCount="indefinite"
            />
          </pointLight>
        </group>
      )}

      <BoatSpray boatState={boatState} waterResistance={waterResistance} />
    </group>
  );
}

function BoatSpray({ boatState, waterResistance }: { boatState: BoatState; waterResistance: number }) {
  const sprayRef = useRef<THREE.Points>(null);
  const timeRef = useRef(0);
  const particleCount = 300;

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = new Float32Array(particleCount * 3);
    const lifetimes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 0.8;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3;

      velocities[i * 3] = (Math.random() - 0.5) * 2;
      velocities[i * 3 + 1] = Math.random() * 3 + 1;
      velocities[i * 3 + 2] = Math.random() * 2;

      lifetimes[i] = Math.random();
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('velocity', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('lifetime', new THREE.BufferAttribute(lifetimes, 1));

    return geo;
  }, []);

  const material = useMemo(() => {
    return new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.15,
      transparent: true,
      opacity: 0.8,
      sizeAttenuation: true,
      vertexColors: false,
    });
  }, []);

  useFrame((_, delta) => {
    timeRef.current += delta;
    if (!sprayRef.current) return;

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const velocities = geometry.getAttribute('velocity') as THREE.BufferAttribute;
    const lifetimes = geometry.getAttribute('lifetime') as THREE.BufferAttribute;

    const posArr = positions.array as Float32Array;
    const velArr = velocities.array as Float32Array;
    const lifeArr = lifetimes.array as Float32Array;

    const intensity = Math.min(waterResistance / 100, 3);
    const greenAmount = Math.min(waterResistance / 500, 1.0);

    (sprayRef.current.material as THREE.PointsMaterial).color.setRGB(
      1 - greenAmount * 0.7,
      1 - greenAmount * 0.3,
      1 - greenAmount * 0.8
    );

    for (let i = 0; i < particleCount; i++) {
      const idx = i * 3;

      lifeArr[i] -= delta * (0.5 + intensity * 0.3);

      if (lifeArr[i] <= 0) {
        lifeArr[i] = 1;
        posArr[idx] = (Math.random() - 0.5) * 0.8;
        posArr[idx + 1] = 0;
        posArr[idx + 2] = -1.5 + Math.random() * 0.5;

        const side = Math.random() > 0.5 ? 1 : -1;
        velArr[idx] = side * (1 + Math.random() * 2) * intensity;
        velArr[idx + 1] = (1 + Math.random() * 3) * intensity;
        velArr[idx + 2] = -Math.random() * 2;
      } else {
        posArr[idx] += velArr[idx] * delta;
        posArr[idx + 1] += velArr[idx + 1] * delta;
        posArr[idx + 2] += velArr[idx + 2] * delta;

        velArr[idx + 1] -= 9.8 * delta;

        (sprayRef.current.material as THREE.PointsMaterial).opacity = 0.8 * lifeArr[i];
      }
    }

    positions.needsUpdate = true;
  });

  return <points ref={sprayRef} geometry={geometry} material={material} />;
}
