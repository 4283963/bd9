import { useRef, useEffect, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSimulationStore } from '../store/useSimulationStore';
import type { PaddleMetric, BoatState } from '../types/paddle';

interface BoatPhysicsProps {
  children: React.ReactNode;
}

interface PhysicsState {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  angularVelocity: number;
  speed: number;
  targetVelocity: number;
  targetAngularVelocity: number;
}

interface CollisionBoundary {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const MAX_SPEED = 20;
const MAX_ANGULAR_SPEED = 2.5;
const MAX_ACCELERATION = 30;
const MAX_ANGULAR_ACCELERATION = 8;
const RIVER_WIDTH = 14;
const COURSE_LENGTH = 480;
const BOAT_LENGTH = 4.5;
const BOAT_WIDTH = 0.8;

const boundaries: CollisionBoundary = {
  minX: -RIVER_WIDTH + BOAT_WIDTH / 2,
  maxX: RIVER_WIDTH - BOAT_WIDTH / 2,
  minZ: -COURSE_LENGTH,
  maxZ: 10,
};

export function BoatPhysics({ children }: BoatPhysicsProps) {
  const paddleData = useSimulationStore((state) => state.paddleData);
  const updateBoatState = useSimulationStore((state) => state.updateBoatState);

  const stateRef = useRef<PhysicsState>({
    position: { x: 0, y: 0.3, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: 0,
    speed: 0,
    targetVelocity: 0,
    targetAngularVelocity: 0,
  });

  const lastDataRef = useRef<PaddleMetric | null>(null);
  const lastUpdateTimeRef = useRef(0);
  const collisionCooldownRef = useRef(0);

  const checkAndResolveCollision = useCallback((state: PhysicsState, delta: number) => {
    let collision = false;

    if (state.position.x < boundaries.minX) {
      const overlap = boundaries.minX - state.position.x;
      state.position.x = boundaries.minX + overlap * 0.5;

      if (collisionCooldownRef.current <= 0) {
        const normalAngle = 0;
        const velDotNormal = state.velocity.z * Math.cos(state.rotation.y) +
                            state.velocity.z * Math.sin(state.rotation.y);

        if (velDotNormal < 0) {
          state.velocity.z *= 0.3;
          state.angularVelocity *= -0.4;
          collisionCooldownRef.current = 0.2;
        }
      }
      collision = true;
    }

    if (state.position.x > boundaries.maxX) {
      const overlap = state.position.x - boundaries.maxX;
      state.position.x = boundaries.maxX - overlap * 0.5;

      if (collisionCooldownRef.current <= 0) {
        const normalAngle = Math.PI;
        const velDotNormal = state.velocity.z * Math.cos(state.rotation.y) +
                            state.velocity.z * Math.sin(state.rotation.y);

        if (velDotNormal > 0) {
          state.velocity.z *= 0.3;
          state.angularVelocity *= -0.4;
          collisionCooldownRef.current = 0.2;
        }
      }
      collision = true;
    }

    if (state.position.z < boundaries.minZ) {
      state.position.z = boundaries.minZ;
      state.velocity.z = Math.max(0, state.velocity.z * 0.5);
      collision = true;
    }

    if (state.position.z > boundaries.maxZ) {
      state.position.z = boundaries.maxZ;
      state.velocity.z = Math.min(0, state.velocity.z * 0.5);
      collision = true;
    }

    collisionCooldownRef.current = Math.max(0, collisionCooldownRef.current - delta);

    return collision;
  }, []);

  const clamp = useCallback((value: number, min: number, max: number): number => {
    return Math.max(min, Math.min(max, value));
  }, []);

  useEffect(() => {
    if (paddleData) {
      lastDataRef.current = paddleData;
      lastUpdateTimeRef.current = performance.now();

      const state = stateRef.current;

      state.targetVelocity = clamp(paddleData.velocity, -MAX_SPEED, MAX_SPEED);
      state.targetAngularVelocity = clamp(
        paddleData.angular_velocity,
        -MAX_ANGULAR_SPEED,
        MAX_ANGULAR_SPEED
      );
    }
  }, [paddleData, clamp]);

  useFrame((_, delta) => {
    const state = stateRef.current;
    const now = performance.now();
    const timeSinceLastUpdate = now - lastUpdateTimeRef.current;

    let targetVelocity = state.targetVelocity;
    let targetAngularVelocity = state.targetAngularVelocity;
    let waterResistance = 0;

    if (lastDataRef.current && timeSinceLastUpdate < 5000) {
      waterResistance = lastDataRef.current.water_resistance;
    } else {
      targetVelocity *= Math.exp(-delta * 2);
      targetAngularVelocity *= Math.exp(-delta * 2);
    }

    const currentSpeed = Math.abs(state.velocity.z);
    const desiredAccel = (targetVelocity - state.velocity.z);
    const actualAccel = clamp(desiredAccel, -MAX_ACCELERATION * delta, MAX_ACCELERATION * delta);
    state.velocity.z += actualAccel;

    const desiredAngularAccel = (targetAngularVelocity - state.angularVelocity);
    const actualAngularAccel = clamp(
      desiredAngularAccel,
      -MAX_ANGULAR_ACCELERATION * delta,
      MAX_ANGULAR_ACCELERATION * delta
    );
    state.angularVelocity += actualAngularAccel;

    const baseDrag = 0.5;
    const velocityDrag = 0.02 * currentSpeed;
    const waterDrag = Math.min(waterResistance / 5000, 0.3);
    const totalDrag = baseDrag + velocityDrag + waterDrag;

    state.velocity.z *= Math.exp(-delta * totalDrag);
    state.angularVelocity *= Math.exp(-delta * (baseDrag + 0.5));

    state.velocity.z = clamp(state.velocity.z, -MAX_SPEED, MAX_SPEED);
    state.angularVelocity = clamp(state.angularVelocity, -MAX_ANGULAR_SPEED, MAX_ANGULAR_SPEED);

    state.speed = Math.abs(state.velocity.z);

    state.rotation.y += state.angularVelocity * delta;

    const forwardX = Math.sin(state.rotation.y);
    const forwardZ = -Math.cos(state.rotation.y);

    const deltaX = forwardX * state.velocity.z * delta;
    const deltaZ = forwardZ * state.velocity.z * delta;

    const maxDelta = MAX_SPEED * delta * 1.5;
    const clampedDeltaX = clamp(deltaX, -maxDelta, maxDelta);
    const clampedDeltaZ = clamp(deltaZ, -maxDelta, maxDelta);

    state.position.x += clampedDeltaX;
    state.position.z += clampedDeltaZ;

    checkAndResolveCollision(state, delta);

    const targetPitch = state.velocity.z * 0.025;
    const targetRoll = -state.angularVelocity * 0.12;

    const pitchSmoothing = 8;
    const rollSmoothing = 6;

    state.rotation.x += (targetPitch - state.rotation.x) * pitchSmoothing * delta;
    state.rotation.z += (targetRoll - state.rotation.z) * rollSmoothing * delta;

    state.rotation.x = clamp(state.rotation.x, -0.3, 0.3);
    state.rotation.z = clamp(state.rotation.z, -0.4, 0.4);

    updateBoatState({
      position: { ...state.position },
      rotation: {
        x: state.rotation.x,
        y: state.rotation.y,
        z: state.rotation.z,
      },
      velocity: { ...state.velocity },
      angularVelocity: state.angularVelocity,
      waterResistance,
      speed: state.speed,
    });
  });

  return <>{children}</>;
}
