import { create } from 'zustand';
import type { PaddleMetric, BoatState, AccidentState, AccidentData } from '../types/paddle';

interface SimulationState {
  paddleData: PaddleMetric | null;
  boatState: BoatState;
  accident: AccidentState;
  isConnected: boolean;
  waterResistance: number;
  speedKmh: number;
  lastTimestamp: number;
  lastSequence: number;
  droppedFrames: number;
  setPaddleData: (data: PaddleMetric) => boolean;
  setConnected: (connected: boolean) => void;
  updateBoatState: (state: Partial<BoatState>) => void;
  triggerAccident: (data: AccidentData) => void;
  resolveAccident: () => void;
  reset: () => void;
}

const initialBoatState: BoatState = {
  position: { x: 0, y: 0.3, z: 0 },
  rotation: { x: 0, y: 0, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
  angularVelocity: 0,
  waterResistance: 0,
  speed: 0,
};

const initialAccidentState: AccidentState = {
  isActive: false,
  accidentType: null,
  message: null,
  startTime: 0,
  data: null,
};

export const useSimulationStore = create<SimulationState>((set, get) => ({
  paddleData: null,
  boatState: initialBoatState,
  accident: initialAccidentState,
  isConnected: false,
  waterResistance: 0,
  speedKmh: 0,
  lastTimestamp: 0,
  lastSequence: 0,
  droppedFrames: 0,

  setPaddleData: (data: PaddleMetric): boolean => {
    const state = get();

    if (state.lastTimestamp > 0 && data.timestamp < state.lastTimestamp) {
      console.warn(
        `[Anti-Shake] Dropping out-of-order data: ` +
        `${data.timestamp} < ${state.lastTimestamp} ` +
        `(diff: ${state.lastTimestamp - data.timestamp}ms)`
      );
      set((s) => ({ droppedFrames: s.droppedFrames + 1 }));
      return false;
    }

    if (data.sequence && state.lastSequence > 0 && data.sequence <= state.lastSequence) {
      console.warn(
        `[Anti-Shake] Dropping duplicate/old sequence: ` +
        `${data.sequence} <= ${state.lastSequence}`
      );
      set((s) => ({ droppedFrames: s.droppedFrames + 1 }));
      return false;
    }

    const maxVelocity = 25;
    const maxAngularVelocity = 5;
    const clampedVelocity = Math.min(Math.max(data.velocity, -maxVelocity), maxVelocity);
    const clampedAngularVelocity = Math.min(
      Math.max(data.angular_velocity, -maxAngularVelocity),
      maxAngularVelocity
    );

    if (clampedVelocity !== data.velocity || clampedAngularVelocity !== data.angular_velocity) {
      console.warn(
        `[Anti-Shake] Clamping extreme values: ` +
        `vel=${data.velocity.toFixed(2)}→${clampedVelocity.toFixed(2)}, ` +
        `ang=${data.angular_velocity.toFixed(2)}→${clampedAngularVelocity.toFixed(2)}`
      );
    }

    set({
      paddleData: {
        ...data,
        velocity: clampedVelocity,
        angular_velocity: clampedAngularVelocity,
      },
      waterResistance: data.water_resistance,
      speedKmh: clampedVelocity * 3.6,
      lastTimestamp: data.timestamp,
      lastSequence: data.sequence || 0,
    });

    return true;
  },

  setConnected: (connected: boolean) =>
    set(() => ({ isConnected: connected })),

  updateBoatState: (newState: Partial<BoatState>) =>
    set((state) => ({
      boatState: { ...state.boatState, ...newState },
    })),

  triggerAccident: (data: AccidentData) => {
    console.error(`🚨 ACCIDENT TRIGGERED: ${data.accident_type} - ${data.message}`);
    set({
      accident: {
        isActive: true,
        accidentType: data.accident_type,
        message: data.message,
        startTime: Date.now(),
        data,
      },
    });
  },

  resolveAccident: () => {
    console.log('✅ ACCIDENT RESOLVED');
    set({
      accident: initialAccidentState,
    });
  },

  reset: () =>
    set(() => ({
      paddleData: null,
      boatState: initialBoatState,
      accident: initialAccidentState,
      waterResistance: 0,
      speedKmh: 0,
      lastTimestamp: 0,
      lastSequence: 0,
      droppedFrames: 0,
    })),
}));
