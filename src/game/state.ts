import { createDefaultSave } from './save';
import {
  AMBIENT_TEMP,
  MAX_TEMP,
  SHIFT_DURATION_SEC,
  SPARE_LPG_COST,
  TIP_PERFECT,
  type BowlState,
  type CoffeeOrder,
  type GameState,
  type GlassState,
  type LedgerSummary,
  type NoodleOrder,
  type NoodleStage,
  type OrderEval,
  type SaveData,
  type WorldItem,
} from './types';

export function getNoodleStage(progress: number): NoodleStage {
  if (progress < 25) return 'raw';
  if (progress < 50) return 'al_dente';
  if (progress < 82) return 'perfect';
  if (progress < 104) return 'lodoh';
  return 'burnt';
}

export function formatShiftClock(elapsedSec: number, durationSec = SHIFT_DURATION_SEC): string {
  const progress = Math.max(0, Math.min(1, elapsedSec / durationSec));
  // 18:30 to 23:30 (5 in-game hours across 4.5 real minutes)
  const totalMinutes = Math.floor(18 * 60 + 30 + progress * 300);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function createInitialItems(): WorldItem[] {
  return [
    {
      id: 'kettle_0',
      kind: 'kettle',
      position: { x: 1.26, y: 1.05, z: -0.1 },
      socketId: 'burner_1',
      kettle: { waterVol: 82, waterTemp: 72 },
    },
    {
      id: 'pot_0',
      kind: 'pot',
      position: { x: 1.26, y: 1.05, z: 0.26 },
      socketId: 'burner_0',
      pot: { waterVol: 0, waterTemp: AMBIENT_TEMP, hasNoodle: false, noodleProgress: 0, noodleStage: 'raw' },
    },
    {
      id: 'glass_0',
      kind: 'glass',
      position: { x: -0.1, y: 0.91, z: -0.78 },
      socketId: 'counter_prep_0',
      glass: { waterVol: 0, waterTemp: AMBIENT_TEMP, coffeeScoops: 0, sugarScoops: 0, stirProgress: 0, dirty: false, cleanProgress: 0 },
    },
    {
      id: 'glass_1',
      kind: 'glass',
      position: { x: -0.26, y: 0.91, z: -0.78 },
      socketId: 'counter_prep_1',
      glass: { waterVol: 0, waterTemp: AMBIENT_TEMP, coffeeScoops: 0, sugarScoops: 0, stirProgress: 0, dirty: false, cleanProgress: 0 },
    },
    {
      id: 'glass_2',
      kind: 'glass',
      position: { x: -1.26, y: 0.89, z: -0.44 },
      socketId: 'drying_0',
      glass: { waterVol: 0, waterTemp: AMBIENT_TEMP, coffeeScoops: 0, sugarScoops: 0, stirProgress: 0, dirty: false, cleanProgress: 0 },
    },
    {
      id: 'bowl_0',
      kind: 'bowl',
      position: { x: 0.14, y: 0.91, z: -0.78 },
      socketId: 'counter_prep_2',
      bowl: { hasNoodle: false, noodleStage: 'raw', waterVol: 0, waterTemp: AMBIENT_TEMP, dirty: false, cleanProgress: 0 },
    },
    {
      id: 'bowl_1',
      kind: 'bowl',
      position: { x: -1.26, y: 0.89, z: -0.22 },
      socketId: 'drying_1',
      bowl: { hasNoodle: false, noodleStage: 'raw', waterVol: 0, waterTemp: AMBIENT_TEMP, dirty: false, cleanProgress: 0 },
    },
    {
      id: 'spoon_0',
      kind: 'spoon',
      position: { x: 0.34, y: 0.91, z: -0.74 },
      socketId: null,
    },
    {
      id: 'sugar_jar_0',
      kind: 'sugar_jar',
      position: { x: -0.42, y: 0.91, z: -0.74 },
      socketId: null,
    },
    {
      id: 'coffee_sachet_0',
      kind: 'coffee_sachet',
      position: { x: -0.35, y: 0.87, z: 0.98 },
      socketId: null,
    },
    {
      id: 'noodle_pack_0',
      kind: 'noodle_pack',
      position: { x: 0.15, y: 0.87, z: 0.98 },
      socketId: null,
    },
    {
      id: 'sponge_0',
      kind: 'sponge',
      position: { x: -1.12, y: 0.89, z: 0.28 },
      socketId: null,
    },
    {
      id: 'rag_0',
      kind: 'rag',
      position: { x: 0.56, y: 0.91, z: -0.66 },
      socketId: null,
    },
  ];
}

export function createInitialState(save?: SaveData): GameState {
  const s = save ?? createDefaultSave();
  return {
    phase: 'title',
    day: s.day,
    dayId: `day-${s.day}`,
    shiftElapsed: 0,
    shiftDuration: SHIFT_DURATION_SEC,
    openingCash: s.cash,
    cash: s.cash,
    revenue: 0,
    tips: 0,
    expenses: 0,
    wastedCount: 0,
    servedCount: 0,
    rejectedCount: 0,
    reputation: s.reputation,
    lpg: s.lpg > 0 ? s.lpg : 100,
    spareLpgCount: 2,
    galonWater: 100,
    coffeeSachetCount: 20,
    noodlePackCount: 16,
    burners: [
      { index: 0, knob: 0, flameState: 'off', vesselId: 'pot_0' },
      { index: 1, knob: 1, flameState: 'blue', vesselId: 'kettle_0' },
    ],
    items: createInitialItems(),
    spills: [],
    customers: {
      dimas: { ...s.customers.dimas },
      raka: { ...s.customers.raka },
    },
    activeCustomers: [],
    seatClaims: [null, null],
    spawnCooldown: 2.2,
    lastCommittedDayId: s.lastCommittedDayId,
    cashDrawerOpen: false,
    selectedChange: 0,
    ledger: null,
    nextEntitySeq: 1,
  };
}

export function swapSpareLpg(state: GameState): boolean {
  if (state.lpg >= 98) return false;
  if (state.spareLpgCount > 0) {
    state.spareLpgCount -= 1;
    state.lpg = 100;
    state.expenses += SPARE_LPG_COST;
    state.cash = Math.max(0, state.cash - SPARE_LPG_COST);
    return true;
  }
  // Emergency refill so player never soft-locks in Slice 1
  if (state.cash >= SPARE_LPG_COST) {
    state.expenses += SPARE_LPG_COST;
    state.cash -= SPARE_LPG_COST;
    state.lpg = 100;
    return true;
  }
  state.lpg = 40;
  return true;
}

export function evaluateCoffeeOrder(glass: GlassState, target: CoffeeOrder): OrderEval {
  if (glass.dirty) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -14,
      reaction: 'Gelasnya kotor!',
      reason: 'dirty',
    };
  }
  if (glass.coffeeScoops < 1) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -10,
      reaction: 'Kok air doang?',
      reason: 'no_coffee',
    };
  }
  if (glass.waterVol < 45) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -8,
      reaction: 'Dikit banget!',
      reason: 'underfill',
    };
  }
  if (glass.waterTemp < 55) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -10,
      reaction: 'Masih dingin!',
      reason: 'cold',
    };
  }
  if (glass.stirProgress < 30) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -6,
      reaction: 'Belum diaduk!',
      reason: 'unstirred',
    };
  }

  const sugarOk = glass.sugarScoops === target.sugarScoops;
  const tempPerfect = glass.waterTemp >= 78;
  const volPerfect = glass.waterVol >= 68 && glass.waterVol <= 94;
  const stirPerfect = glass.stirProgress >= 75;

  if (sugarOk && tempPerfect && volPerfect && stirPerfect) {
    return {
      accepted: true,
      perfect: true,
      tip: TIP_PERFECT,
      trustDelta: 6,
      reaction: 'Mantap, pas!',
      reason: 'perfect',
    };
  }

  let reaction = 'Kurang pas...';
  if (!sugarOk) {
    reaction = glass.sugarScoops > target.sugarScoops ? 'Kemanisan nih.' : 'Kurang manis.';
  } else if (!tempPerfect) {
    reaction = 'Agak hangat aja.';
  } else if (!stirPerfect) {
    reaction = 'Kurang diaduk.';
  }

  return {
    accepted: true,
    perfect: false,
    tip: 0,
    trustDelta: -3,
    reaction,
    reason: !sugarOk ? 'wrong_sugar' : !tempPerfect ? 'lukewarm' : 'minor_miss',
  };
}

export function evaluateNoodleOrder(bowl: BowlState, target: NoodleOrder): OrderEval {
  if (bowl.dirty) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -14,
      reaction: 'Mangkoknya kotor!',
      reason: 'dirty',
    };
  }
  if (!bowl.hasNoodle) {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -10,
      reaction: 'Mienya mana?',
      reason: 'empty',
    };
  }
  if (bowl.noodleStage === 'raw') {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -10,
      reaction: 'Masih mentah!',
      reason: 'raw',
    };
  }
  if (bowl.noodleStage === 'burnt') {
    return {
      accepted: false,
      perfect: false,
      tip: 0,
      trustDelta: -14,
      reaction: 'Gosong bang!',
      reason: 'burnt',
    };
  }

  if (bowl.noodleStage === target.doneness && bowl.waterTemp >= 68) {
    return {
      accepted: true,
      perfect: true,
      tip: TIP_PERFECT,
      trustDelta: 7,
      reaction: 'Mie pas banget!',
      reason: 'perfect',
    };
  }

  if (bowl.noodleStage === 'lodoh') {
    return {
      accepted: true,
      perfect: false,
      tip: 0,
      trustDelta: -5,
      reaction: 'Yah, lodoh...',
      reason: 'lodoh',
    };
  }

  return {
    accepted: true,
    perfect: false,
    tip: 0,
    trustDelta: -2,
    reaction: 'Agak beda dikit.',
    reason: 'doneness_miss',
  };
}

export function buildLedgerSummary(state: GameState): LedgerSummary {
  const closingCash = state.openingCash + state.revenue + state.tips - state.expenses;
  const gameOver = closingCash <= 0 || state.reputation <= 0.5;
  const gameOverReason =
    closingCash <= 0 ? 'Modal habis' : state.reputation <= 0.5 ? 'Reputasi anjlok' : null;
  return {
    day: state.day,
    dayId: state.dayId,
    openingCash: state.openingCash,
    revenue: state.revenue,
    tips: state.tips,
    expenses: state.expenses,
    wastedCount: state.wastedCount,
    servedCount: state.servedCount,
    rejectedCount: state.rejectedCount,
    closingCash,
    reputation: Number(state.reputation.toFixed(1)),
    gameOver,
    gameOverReason,
  };
}

export function commitDayLedger(state: GameState, dayId: string): SaveData {
  // Idempotent transaction guard: reloading or double-committing same dayId never duplicates cash/day
  if (state.lastCommittedDayId === dayId) {
    return {
      schemaVersion: 1,
      day: state.day + 1,
      cash: state.cash,
      reputation: state.reputation,
      lpg: state.lpg,
      lastCommittedDayId: dayId,
      customers: {
        dimas: { ...state.customers.dimas },
        raka: { ...state.customers.raka },
      },
    };
  }

  state.lastCommittedDayId = dayId;
  const ledger = buildLedgerSummary(state);
  state.cash = ledger.closingCash;
  state.ledger = ledger;

  return {
    schemaVersion: 1,
    day: state.day + 1,
    cash: ledger.closingCash,
    reputation: ledger.reputation,
    lpg: state.lpg,
    lastCommittedDayId: dayId,
    customers: {
      dimas: { ...state.customers.dimas },
      raka: { ...state.customers.raka },
    },
  };
}

export function assignVesselToBurner(
  state: GameState,
  burnerIndex: 0 | 1,
  vesselId: string | null,
): void {
  if (vesselId !== null) {
    for (const b of state.burners) {
      if (b.vesselId === vesselId) b.vesselId = null;
    }
  }
  state.burners[burnerIndex].vesselId = vesselId;
}

export function stepSimulation(state: GameState, dt: number): void {
  if (state.phase !== 'playing') return;
  const safeDt = Math.max(0, dt);

  state.shiftElapsed += safeDt;

  // Step burners & LPG consumption
  let totalDrain = 0;
  for (const burner of state.burners) {
    if (burner.knob === 0) {
      burner.flameState = 'off';
    } else if (state.lpg <= 0) {
      burner.flameState = 'empty';
    } else if (state.lpg <= 15) {
      burner.flameState = 'low_gas';
      totalDrain += burner.knob * 0.22 * safeDt;
    } else {
      burner.flameState = 'blue';
      totalDrain += burner.knob * 0.28 * safeDt;
    }
  }
  state.lpg = Math.max(0, state.lpg - totalDrain);

  const burnerByVessel = new Map<string, number>();
  for (const burner of state.burners) {
    if (burner.vesselId) {
      const heat =
        burner.flameState === 'blue'
          ? burner.knob
          : burner.flameState === 'low_gas'
            ? burner.knob * 0.55
            : 0;
      burnerByVessel.set(burner.vesselId, heat);
    }
  }

  // Step vessels
  for (const item of state.items) {
    const heat = burnerByVessel.get(item.id) ?? 0;

    if (item.kettle) {
      if (heat > 0 && item.kettle.waterVol > 1) {
        item.kettle.waterTemp = Math.min(MAX_TEMP, item.kettle.waterTemp + heat * 2.8 * safeDt);
      } else {
        item.kettle.waterTemp = Math.max(AMBIENT_TEMP, item.kettle.waterTemp - 0.35 * safeDt);
      }
    }

    if (item.pot) {
      if (heat > 0 && item.pot.waterVol > 1) {
        item.pot.waterTemp = Math.min(MAX_TEMP, item.pot.waterTemp + heat * 2.2 * safeDt);
      } else {
        item.pot.waterTemp = Math.max(AMBIENT_TEMP, item.pot.waterTemp - 0.4 * safeDt);
      }

      if (item.pot.hasNoodle) {
        if (item.pot.waterVol > 10 && item.pot.waterTemp >= 85) {
          const speed = 1.9 + (item.pot.waterTemp - 85) * 0.08;
          item.pot.noodleProgress = Math.min(120, item.pot.noodleProgress + speed * safeDt);
        } else if (heat > 0 && item.pot.waterVol <= 10) {
          // Dry scorching!
          item.pot.noodleProgress = Math.min(120, item.pot.noodleProgress + 8 * safeDt);
        }
        item.pot.noodleStage = getNoodleStage(item.pot.noodleProgress);
      }
    }

    if (item.glass && !item.glass.dirty && item.glass.waterVol > 0) {
      item.glass.waterTemp = Math.max(AMBIENT_TEMP, item.glass.waterTemp - 0.25 * safeDt);
    }

    if (item.bowl && !item.bowl.dirty && item.bowl.waterVol > 0) {
      item.bowl.waterTemp = Math.max(AMBIENT_TEMP, item.bowl.waterTemp - 0.28 * safeDt);
    }
  }

  // Check end of shift
  if (state.shiftElapsed >= state.shiftDuration) {
    state.shiftElapsed = state.shiftDuration;
    const ledger = buildLedgerSummary(state);
    state.ledger = ledger;
    state.phase = ledger.gameOver ? 'gameover' : 'ledger';
  }
}
