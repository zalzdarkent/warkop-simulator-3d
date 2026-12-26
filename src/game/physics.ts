import type { ItemKind, Vec3 } from './types';

export const FLOOR_Y = 0.0;
export const COUNTER_Y = 0.91;
export const STOVE_Y = 1.05;
export const SINK_Y = 0.81;

export const STALL_BOUNDS = {
  minX: -1.35,
  maxX: 1.35,
  minZ: -1.08,
  maxZ: 1.04,
  playerMinX: -0.78,
  playerMaxX: 0.78,
  playerMinZ: -0.34,
  playerMaxZ: 0.52,
};

export interface SocketDef {
  id: string;
  position: Vec3;
  radius: number;
  acceptedKinds: ItemKind[];
  occupiedBy: string | null;
}

export interface DropPlacement {
  position: Vec3;
  socketId: string | null;
}

export function createStallSockets(): SocketDef[] {
  return [
    {
      id: 'burner_0',
      position: { x: 1.26, y: STOVE_Y, z: 0.26 },
      radius: 0.44,
      acceptedKinds: ['kettle', 'pot'],
      occupiedBy: 'pot_0',
    },
    {
      id: 'burner_1',
      position: { x: 1.26, y: STOVE_Y, z: -0.1 },
      radius: 0.44,
      acceptedKinds: ['kettle', 'pot'],
      occupiedBy: 'kettle_0',
    },
    {
      id: 'counter_prep_0',
      position: { x: -0.1, y: COUNTER_Y, z: -0.78 },
      radius: 0.24,
      acceptedKinds: ['glass', 'bowl', 'kettle', 'sugar_jar', 'spoon'],
      occupiedBy: 'glass_0',
    },
    {
      id: 'counter_prep_1',
      position: { x: -0.26, y: COUNTER_Y, z: -0.78 },
      radius: 0.24,
      acceptedKinds: ['glass', 'bowl', 'kettle', 'sugar_jar', 'spoon'],
      occupiedBy: 'glass_1',
    },
    {
      id: 'counter_prep_2',
      position: { x: 0.14, y: COUNTER_Y, z: -0.78 },
      radius: 0.25,
      acceptedKinds: ['glass', 'bowl', 'kettle', 'pot'],
      occupiedBy: 'bowl_0',
    },
    {
      id: 'sink_basin',
      position: { x: -1.26, y: SINK_Y, z: 0.05 },
      radius: 0.36,
      acceptedKinds: ['glass', 'bowl', 'pot'],
      occupiedBy: null,
    },
    {
      id: 'drying_0',
      position: { x: -1.26, y: 0.89, z: -0.44 },
      radius: 0.26,
      acceptedKinds: ['glass', 'bowl'],
      occupiedBy: 'glass_2',
    },
    {
      id: 'drying_1',
      position: { x: -1.26, y: 0.89, z: -0.22 },
      radius: 0.26,
      acceptedKinds: ['glass', 'bowl'],
      occupiedBy: 'bowl_1',
    },
  ];
}

export function clampPlayerPosition(pos: { x: number; z: number }, bounds = STALL_BOUNDS): { x: number; z: number } {
  return {
    x: Math.max(bounds.playerMinX, Math.min(bounds.playerMaxX, pos.x)),
    z: Math.max(bounds.playerMinZ, Math.min(bounds.playerMaxZ, pos.z)),
  };
}

export function resolveDropPlacement(
  targetPos: Vec3,
  kind: ItemKind,
  sockets: SocketDef[],
  bounds = STALL_BOUNDS,
): DropPlacement {
  let bestSocket: SocketDef | null = null;
  let bestDist = Infinity;

  for (const s of sockets) {
    if (s.occupiedBy !== null) continue;
    if (!s.acceptedKinds.includes(kind)) continue;
    const dx = targetPos.x - s.position.x;
    const dy = targetPos.y - s.position.y;
    const dz = targetPos.z - s.position.z;
    const dist = Math.hypot(dx, dy * 0.7, dz);
    if (dist <= s.radius && dist < bestDist) {
      bestDist = dist;
      bestSocket = s;
    }
  }

  if (bestSocket) {
    return {
      position: { ...bestSocket.position },
      socketId: bestSocket.id,
    };
  }

  const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, targetPos.x));
  const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, targetPos.z));

  // Avoid dropping inside solid stove front body — place on stove top or counter front edge
  let finalX = clampedX;
  let finalZ = clampedZ;
  let y = Math.max(FLOOR_Y, targetPos.y);
  if (finalX >= 0.96 && finalZ >= -0.3 && finalZ <= 0.46) {
    finalX = Math.min(finalX, 0.9);
    y = 0.89;
  } else if (finalZ <= -0.58 && y >= 0.5) {
    y = COUNTER_Y;
  } else if (finalZ >= 0.78 && y >= 0.5) {
    y = 0.87;
  } else if (Math.abs(finalX) >= 0.95 && y >= 0.5) {
    y = 0.89;
  } else {
    y = FLOOR_Y;
  }

  return {
    position: { x: finalX, y, z: finalZ },
    socketId: null,
  };
}

export function stepHandSpring(
  current: Vec3,
  target: Vec3,
  velocity: Vec3,
  dt: number,
  stiffness = 190,
  damping = 24,
): { pos: Vec3; vel: Vec3 } {
  // Substep for numerical stability at 20-30fps spikes
  const maxStep = 1 / 60;
  let remaining = Math.min(0.1, Math.max(0, dt));
  let px = current.x;
  let py = current.y;
  let pz = current.z;
  let vx = velocity.x;
  let vy = velocity.y;
  let vz = velocity.z;

  while (remaining > 0) {
    const h = Math.min(maxStep, remaining);
    const ax = (target.x - px) * stiffness - vx * damping;
    const ay = (target.y - py) * stiffness - vy * damping;
    const az = (target.z - pz) * stiffness - vz * damping;
    vx += ax * h;
    vy += ay * h;
    vz += az * h;
    px += vx * h;
    py += vy * h;
    pz += vz * h;
    remaining -= h;
  }

  return { pos: { x: px, y: py, z: pz }, vel: { x: vx, y: vy, z: vz } };
}

export function computePourTransfer(
  tilt01: number,
  sourceVolume: number,
  targetVolume: number,
  dt: number,
  rate = 34,
): { poured: number; sourceVolume: number; targetVolume: number; overflow: number } {
  if (tilt01 <= 0.05 || sourceVolume <= 0) {
    return { poured: 0, sourceVolume, targetVolume, overflow: 0 };
  }
  const desired = Math.min(sourceVolume, tilt01 * rate * Math.max(0, dt));
  const nextSource = Math.max(0, sourceVolume - desired);
  const space = Math.max(0, 100 - targetVolume);
  const nextTarget = Math.min(100, targetVolume + desired);
  const overflow = Math.max(0, desired - space);
  return {
    poured: desired,
    sourceVolume: nextSource,
    targetVolume: nextTarget,
    overflow,
  };
}

