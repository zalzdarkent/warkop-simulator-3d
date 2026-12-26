import { describe, expect, it } from 'vitest';
import {
  collectCustomerPayment,
  serveActiveCustomer,
  spawnNextCustomer,
  stepNpcs,
} from '../src/game/npc';
import { createInitialState } from '../src/game/state';

describe('npc behavior and memory', () => {
  it('test_atomic_seat_claim_prevents_double_occupancy', () => {
    const state = createInitialState();
    state.phase = 'playing';

    expect(spawnNextCustomer(state)).toBe(true);
    expect(spawnNextCustomer(state)).toBe(true);
    expect(spawnNextCustomer(state)).toBe(false);

    const seats = state.activeCustomers.map((c) => c.seatIndex);
    expect(new Set(seats).size).toBe(2);
    expect(state.seatClaims[0]).not.toBeNull();
    expect(state.seatClaims[1]).not.toBeNull();
    expect(state.seatClaims[0]).not.toBe(state.seatClaims[1]);
  });

  it('test_dimas_and_raka_patience_and_memory', () => {
    const state = createInitialState();
    state.phase = 'playing';
    state.customers.dimas.lastOrderQuality = -1;
    state.customers.raka.lastOrderQuality = 1;

    spawnNextCustomer(state, 0); // dimas
    spawnNextCustomer(state, 1); // raka
    const dimas = state.activeCustomers.find((c) => c.id === 'dimas')!;
    const raka = state.activeCustomers.find((c) => c.id === 'raka')!;
    expect(dimas.maxPatience).toBeLessThan(raka.maxPatience);

    dimas.phase = 'waiting_order';
    raka.phase = 'waiting_order';
    const d0 = dimas.patience;
    const r0 = raka.patience;
    stepNpcs(state, 5);
    expect(d0 - dimas.patience).toBeGreaterThan(r0 - raka.patience);
  });

  it('test_rejected_order_keeps_customer_waiting_for_remake', () => {
    const state = createInitialState();
    state.phase = 'playing';
    spawnNextCustomer(state, 0);
    const c = state.activeCustomers[0];
    c.phase = 'observing_prep';
    c.order = { id: 'o1', items: [{ kind: 'kopi_item', sugarScoops: 1 }] };

    const res = serveActiveCustomer(state, 0, {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -10,
      reaction: 'Masih dingin!',
      reason: 'cold',
    }, 6000);

    expect(res.accepted).toBe(false);
    expect(c.phase).toBe('reacting');
    expect(c.fulfilledItemIndices.length).toBe(0);

    // After short reaction, returns to observing_prep for remake
    stepNpcs(state, 3);
    expect(c.phase).toBe('observing_prep');
    expect(c.remakeCount).toBe(1);
  });

  it('test_empty_vessel_returns_to_counter_tray', () => {
    const state = createInitialState();
    state.phase = 'playing';
    spawnNextCustomer(state, 0);
    const c = state.activeCustomers[0];
    c.phase = 'observing_prep';
    c.order = { id: 'o2', items: [{ kind: 'kopi_item', sugarScoops: 1 }] };

    const glass = state.items.find((i) => i.kind === 'glass')!;
    glass.glass!.waterVol = 80;
    glass.glass!.waterTemp = 88;
    glass.glass!.coffeeScoops = 1;
    glass.glass!.sugarScoops = 1;
    glass.glass!.stirProgress = 100;

    serveActiveCustomer(state, 0, {
      accepted: true,
      perfect: true,
      tip: 3000,
      trustDelta: 6,
      reaction: 'Mantap, pas!',
      reason: 'perfect',
    }, 6000, glass.id);

    stepNpcs(state, 3); // finish reacting -> consuming
    stepNpcs(state, 11); // finish consuming -> paying & return vessel
    expect(c.phase).toBe('paying');
    expect(glass.glass!.dirty).toBe(true);
    expect(glass.socketId).toBe('dirty_tray');

    const pay = collectCustomerPayment(state, 0, c.expectedChange);
    expect(pay.ok).toBe(true);
    expect(c.phase).toBe('leaving');
    stepNpcs(state, 4);
    expect(state.seatClaims[0]).toBeNull();
  });

  it('test_short_indonesian_reaction_copy', () => {
    const state = createInitialState();
    state.phase = 'playing';
    spawnNextCustomer(state, 0);
    const c = state.activeCustomers[0];
    c.phase = 'observing_prep';
    c.order = { id: 'o3', items: [{ kind: 'kopi_item', sugarScoops: 1 }] };
    serveActiveCustomer(state, 0, {
      accepted: true,
      perfect: true,
      tip: 3000,
      trustDelta: 5,
      reaction: 'Mantap, pas!',
      reason: 'perfect',
    }, 6000);
    expect(c.reaction.split(/\s+/).length).toBeLessThanOrEqual(4);
  });
});
