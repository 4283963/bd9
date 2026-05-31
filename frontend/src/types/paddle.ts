export const EventType = {
  METRIC: 'metric',
  ACCIDENT: 'accident',
  ACCIDENT_END: 'accident_end',
} as const;

export const AccidentType = {
  LINE_JAM: 'line_jam',
  SENSOR_FAILURE: 'sensor_failure',
} as const;

export interface PaddleMetric {
  left_force: number;
  right_force: number;
  frequency: number;
  average_force: number;
  force_balance: number;
  velocity: number;
  angular_velocity: number;
  water_resistance: number;
  timestamp: number;
  sequence?: number;
  athlete_id: string;
}

export interface AccidentData {
  accident_type: string;
  message: string;
  left_force: number;
  right_force: number;
  frequency: number;
  duration_seconds: number;
}

export interface WSEvent {
  type: typeof EventType[keyof typeof EventType];
  timestamp: number;
  athlete_id: string;
  data: PaddleMetric | AccidentData;
}

export interface AccidentState {
  isActive: boolean;
  accidentType: string | null;
  message: string | null;
  startTime: number;
  data: AccidentData | null;
}

export interface BoatState {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  angularVelocity: number;
  waterResistance: number;
  speed: number;
}

export interface SplashParticle {
  id: number;
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  life: number;
  maxLife: number;
  size: number;
  color: { r: number; g: number; b: number };
}
