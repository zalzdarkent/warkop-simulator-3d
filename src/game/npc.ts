import {
  COFFEE_PRICE,
  NOODLE_PRICE,
  type ActiveCustomer,
  type CustomerId,
  type GameState,
  type OrderEval,
  type OrderItemSpec,
} from './types';

export interface NpcEvent {
  type: 'arrived' | 'left_angry' | 'left_done' | 'returned_vessel';
  seatIndex: 0 | 1;
  name: string;
}

export interface ServeOutcome {
  accepted: boolean;
  allFulfilled: boolean;
  reaction: string;
}

export interface PaymentOutcome {
  ok: boolean;
  reaction: string;
}

function makeOrder(id: CustomerId, day: number, seq: number): OrderItemSpec[] {
  const roll = (seq + day) % 3;
  if (id === 'dimas') {
    if (roll === 0) return [{ kind: 'kopi_item', sugarScoops: 1 }];
    if (roll === 1) return [{ kind: 'kopi_item', sugarScoops: 2 }];
    return [
      { kind: 'kopi_item', sugarScoops: 0 },
      { kind: 'mie_rebus', doneness: 'al_dente' },
    ];
  }
  // Raka (mahasiswa skripsian)
  if (roll === 0) return [{ kind: 'mie_rebus', doneness: 'perfect' }];
  if (roll === 1)
    return [
      { kind: 'kopi_item', sugarScoops: 1 },
      { kind: 'mie_rebus', doneness: 'perfect' },
    ];
  return [{ kind: 'kopi_item', sugarScoops: 2 }];
}

function computeTenderedCash(total: number): number {
  if (total <= 6000) return 10000;
  if (total <= 12000) return 20000;
  if (total <= 18000) return 20000;
  return 50000;
}

export function spawnNextCustomer(state: GameState, forcedSeat?: 0 | 1): boolean {
  const freeSeats: (0 | 1)[] = [];
  if (state.seatClaims[0] === null) freeSeats.push(0);
  if (state.seatClaims[1] === null) freeSeats.push(1);
  if (freeSeats.length === 0) return false;

  const seatIndex =
    forcedSeat !== undefined && freeSeats.includes(forcedSeat) ? forcedSeat : freeSeats[0];

  const seq = state.nextEntitySeq++;
  const id: CustomerId =
    forcedSeat === 0 ? 'dimas' : forcedSeat === 1 ? 'raka' : seq % 2 === 1 ? 'dimas' : 'raka';
  const mem = state.customers[id];
  const basePatience = id === 'dimas' ? 105 : 145;
  const memoryAdj = mem.lastOrderQuality * 12 + (mem.trust - 55) * 0.25;
  const maxPatience = Math.max(70, Math.min(180, basePatience + memoryAdj));

  const instanceId = `npc_${seq}_${id}`;
  state.seatClaims[seatIndex] = instanceId;

  const items = makeOrder(id, state.day, seq);
  const customer: ActiveCustomer = {
    instanceId,
    id,
    name: mem.name,
    seatIndex,
    phase: 'approaching',
    patience: maxPatience,
    maxPatience,
    order: { id: `ord_${seq}`, items },
    fulfilledItemIndices: [],
    reaction: '',
    reactionTimer: 0,
    consumeTimer: 0,
    owedAmount: 0,
    paidCash: 0,
    expectedChange: 0,
    phaseTimer: 1.6,
    orderTaken: false,
    remakeCount: 0,
  };

  mem.visitCount += 1;
  state.activeCustomers.push(customer);
  return true;
}

const vesselByCustomer = new Map<string, string[]>();

export function serveActiveCustomer(
  state: GameState,
  seatIndex: 0 | 1,
  evalResult: OrderEval,
  price: number,
  vesselId?: string,
  itemIndex?: number,
): ServeOutcome {
  const c = state.activeCustomers.find((x) => x.seatIndex === seatIndex && x.phase !== 'leaving');
  if (!c) return { accepted: false, allFulfilled: false, reaction: '' };

  const mem = state.customers[c.id];
  mem.trust = Math.max(0, Math.min(100, mem.trust + evalResult.trustDelta));
  c.reaction = evalResult.reaction;
  c.reactionTimer = 2.4;

  if (!evalResult.accepted) {
    state.rejectedCount += 1;
    state.reputation = Math.max(0, state.reputation - 0.12);
    mem.lastOrderQuality = -1;
    c.remakeCount += 1;
    c.phase = 'reacting';
    c.patience = Math.max(20, c.patience - 14);
    return { accepted: false, allFulfilled: false, reaction: evalResult.reaction };
  }

  state.servedCount += 1;
  c.owedAmount += price + evalResult.tip;
  if (evalResult.perfect) {
    state.tips += evalResult.tip;
    state.reputation = Math.min(5, state.reputation + 0.08);
    mem.lastOrderQuality = 1;
  } else {
    state.reputation = Math.max(0, state.reputation - 0.04);
    mem.lastOrderQuality = -1;
  }

  const nextIdx =
    itemIndex !== undefined
      ? itemIndex
      : c.order.items.findIndex((_, i) => !c.fulfilledItemIndices.includes(i));
  if (nextIdx >= 0 && !c.fulfilledItemIndices.includes(nextIdx)) {
    c.fulfilledItemIndices.push(nextIdx);
  }

  if (vesselId) {
    const list = vesselByCustomer.get(c.instanceId) ?? [];
    list.push(vesselId);
    vesselByCustomer.set(c.instanceId, list);
    const v = state.items.find((it) => it.id === vesselId);
    if (v) {
      v.socketId = seatIndex === 0 ? 'serve_0' : 'serve_1';
      v.position = { x: seatIndex === 0 ? -0.35 : 0.45, y: 0.91, z: -1.04 };
    }
  }

  const allFulfilled = c.fulfilledItemIndices.length >= c.order.items.length;
  c.phase = 'reacting';
  if (allFulfilled) {
    c.consumeTimer = 10;
    c.paidCash = computeTenderedCash(c.owedAmount);
    c.expectedChange = Math.max(0, c.paidCash - c.owedAmount);
  } else {
    c.patience = Math.min(c.maxPatience, c.patience + 18);
  }

  return { accepted: true, allFulfilled, reaction: evalResult.reaction };
}

export function collectCustomerPayment(
  state: GameState,
  seatIndex: 0 | 1,
  tenderedChange: number,
): PaymentOutcome {
  const c = state.activeCustomers.find((x) => x.seatIndex === seatIndex && x.phase === 'paying');
  if (!c) return { ok: false, reaction: '' };

  if (tenderedChange < c.expectedChange) {
    return { ok: false, reaction: 'Kurang balik!' };
  }

  const baseRevenue = c.order.items.reduce(
    (sum, it) => sum + (it.kind === 'kopi_item' ? COFFEE_PRICE : NOODLE_PRICE),
    0,
  );
  state.revenue += baseRevenue;
  state.cash += c.owedAmount;
  const overpaid = tenderedChange - c.expectedChange;
  if (overpaid > 0) {
    state.cash = Math.max(0, state.cash - overpaid);
    state.expenses += overpaid;
  }

  c.phase = 'leaving';
  c.phaseTimer = 2.0;
  c.reaction = overpaid > 0 ? 'Makasih lebihnya!' : 'Makasih bang!';
  state.cashDrawerOpen = false;
  state.selectedChange = 0;
  return { ok: true, reaction: c.reaction };
}

export function returnCustomerVesselsToTray(state: GameState, instanceId: string): boolean {
  const ids = vesselByCustomer.get(instanceId);
  if (!ids || ids.length === 0) return false;
  ids.forEach((vid, idx) => {
    const v = state.items.find((it) => it.id === vid);
    if (!v) return;
    v.socketId = 'dirty_tray';
    v.position = { x: -0.78 + idx * 0.14, y: 0.93, z: -0.88 };
    if (v.glass) {
      v.glass.dirty = true;
      v.glass.waterVol = 0;
      v.glass.cleanProgress = 0;
    }
    if (v.bowl) {
      v.bowl.dirty = true;
      v.bowl.hasNoodle = false;
      v.bowl.waterVol = 0;
      v.bowl.cleanProgress = 0;
    }
  });
  vesselByCustomer.delete(instanceId);
  return true;
}

export function stepNpcs(state: GameState, dt: number): NpcEvent[] {
  const events: NpcEvent[] = [];
  if (state.phase !== 'playing') return events;

  // Periodic spawning
  if (state.activeCustomers.length < 2) {
    state.spawnCooldown -= dt;
    if (state.spawnCooldown <= 0 && state.shiftElapsed < state.shiftDuration - 25) {
      if (spawnNextCustomer(state)) {
        const last = state.activeCustomers[state.activeCustomers.length - 1];
        events.push({ type: 'arrived', seatIndex: last.seatIndex, name: last.name });
      }
      state.spawnCooldown = 12;
    }
  }

  for (let i = state.activeCustomers.length - 1; i >= 0; i--) {
    const c = state.activeCustomers[i];
    const baseDrain = c.id === 'dimas' ? 0.9 : 0.58;
    const phaseFactor = c.phase === 'waiting_order' ? 0.55 : 1.0;
    const drainRate = baseDrain * phaseFactor;
    const spillPenalty = 1 + state.spills.length * 0.15;

    if (c.phase === 'approaching') {
      c.phaseTimer -= dt;
      if (c.phaseTimer <= 0) {
        c.phase = 'waiting_order';
      }
    } else if (c.phase === 'waiting_order' || c.phase === 'observing_prep') {
      c.patience -= drainRate * spillPenalty * dt;
      if (c.patience <= 0) {
        c.phase = 'leaving';
        c.phaseTimer = 2.0;
        c.reaction = 'Kelamaan ah!';
        state.reputation = Math.max(0, state.reputation - 0.25);
        state.customers[c.id].trust = Math.max(0, state.customers[c.id].trust - 12);
        state.customers[c.id].lastOrderQuality = -1;
        returnCustomerVesselsToTray(state, c.instanceId);
        events.push({ type: 'left_angry', seatIndex: c.seatIndex, name: c.name });
      }
    } else if (c.phase === 'reacting') {
      c.reactionTimer -= dt;
      if (c.reactionTimer <= 0) {
        const done = c.fulfilledItemIndices.length >= c.order.items.length;
        c.phase = done ? 'consuming' : 'observing_prep';
      }
    } else if (c.phase === 'consuming') {
      c.consumeTimer -= dt;
      if (c.consumeTimer <= 0) {
        if (returnCustomerVesselsToTray(state, c.instanceId)) {
          events.push({ type: 'returned_vessel', seatIndex: c.seatIndex, name: c.name });
        }
        c.phase = 'paying';
        c.reaction = '';
      }
    } else if (c.phase === 'leaving') {
      c.phaseTimer -= dt;
      if (c.phaseTimer <= 0) {
        state.seatClaims[c.seatIndex] = null;
        vesselByCustomer.delete(c.instanceId);
        events.push({ type: 'left_done', seatIndex: c.seatIndex, name: c.name });
        state.activeCustomers.splice(i, 1);
      }
    }
  }

  return events;
}

