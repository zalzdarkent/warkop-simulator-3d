import { describe, expect, it } from 'vitest';
import {
  clampPlayerPosition,
  computePourTransfer,
  createStallSockets,
  FLOOR_Y,
  resolveDropPlacement,
  STALL_BOUNDS,
  stepHandSpring,
  type SocketDef,
} from '../src/game/physics';

describe('lightweight physics and sockets', () => {
  it('test_dropped_item_clamped_inside_stall_and_above_floor', () => {
    const res = resolveDropPlacement({ x: 99, y: -5, z: -99 }, 'glass', []);
    expect(res.socketId).toBeNull();
    expect(res.position.x).toBeGreaterThanOrEqual(STALL_BOUNDS.minX);
    expect(res.position.x).toBeLessThanOrEqual(STALL_BOUNDS.maxX);
    expect(res.position.z).toBeGreaterThanOrEqual(STALL_BOUNDS.minZ);
    expect(res.position.z).toBeLessThanOrEqual(STALL_BOUNDS.maxZ);
    expect(res.position.y).toBeGreaterThanOrEqual(FLOOR_Y);

    const p = clampPlayerPosition({ x: -10, z: 10 });
    expect(p.x).toBeGreaterThanOrEqual(STALL_BOUNDS.playerMinX);
    expect(p.x).toBeLessThanOrEqual(STALL_BOUNDS.playerMaxX);
    expect(p.z).toBeGreaterThanOrEqual(STALL_BOUNDS.playerMinZ);
    expect(p.z).toBeLessThanOrEqual(STALL_BOUNDS.playerMaxZ);
  });

  it('test_socket_snap_respects_accepted_kind_and_occupancy', () => {
    const sockets: SocketDef[] = [
      {
        id: 'burner_0',
        position: { x: 1.25, y: 1.05, z: 0.18 },
        radius: 0.28,
        acceptedKinds: ['kettle', 'pot'],
        occupiedBy: null,
      },
      {
        id: 'burner_1',
        position: { x: 1.25, y: 1.05, z: -0.18 },
        radius: 0.28,
        acceptedKinds: ['kettle', 'pot'],
        occupiedBy: 'pot_1',
      },
    ];

    const snapKettle = resolveDropPlacement({ x: 1.2, y: 1.1, z: 0.14 }, 'kettle', sockets);
    expect(snapKettle.socketId).toBe('burner_0');

    const badKind = resolveDropPlacement({ x: 1.25, y: 1.05, z: 0.18 }, 'sugar_jar', sockets);
    expect(badKind.socketId).toBeNull();

    const occupied = resolveDropPlacement({ x: 1.25, y: 1.05, z: -0.18 }, 'kettle', sockets);
    expect(occupied.socketId).toBeNull();

    // Dropping kettle near front edge of stove snaps cleanly to unoccupied burner_1
    const stallSockets = createStallSockets();
    const b1 = stallSockets.find((s) => s.id === 'burner_1')!;
    b1.occupiedBy = null;
    const snapFromFront = resolveDropPlacement({ x: 1.0, y: 0.91, z: 0.0 }, 'kettle', stallSockets);
    expect(snapFromFront.socketId).toBe('burner_1');
    expect(snapFromFront.position).toEqual(b1.position);
  });

  it('test_pour_transfer_detects_overflow_accurately', () => {
    const out = computePourTransfer(1.0, 50, 98, 0.5, 25);
    expect(out.targetVolume).toBe(100);
    expect(out.overflow).toBeGreaterThan(0);
    expect(out.sourceVolume).toBeLessThan(50);
  });

  it('test_hand_spring_converges_without_exploding_at_low_fps', () => {
    let pos = { x: 0, y: 0, z: 0 };
    let vel = { x: 0, y: 0, z: 0 };
    const target = { x: 1, y: 0.5, z: -0.4 };
    for (let i = 0; i < 60; i++) {
      const next = stepHandSpring(pos, target, vel, 0.05, 180, 22);
      pos = next.pos;
      vel = next.vel;
      expect(Number.isFinite(pos.x) && Math.abs(pos.x) < 10).toBe(true);
    }
    expect(Math.abs(pos.x - target.x)).toBeLessThan(0.05);
  });
});

