import { describe, expect, it } from 'vitest';
import {
  assignVesselToBurner,
  buildLedgerSummary,
  createInitialState,
  evaluateCoffeeOrder,
  evaluateNoodleOrder,
  getNoodleStage,
  stepSimulation,
  swapSpareLpg,
} from '../src/game/state';
import { SHIFT_DURATION_SEC, STARTING_CASH, TIP_PERFECT } from '../src/game/types';

describe('simulation state', () => {
  it('test_burner_consumes_lpg_and_sputters_when_empty', () => {
    const state = createInitialState();
    state.phase = 'playing';
    state.burners[0].knob = 3;
    stepSimulation(state, 10);
    expect(state.lpg).toBeLessThan(100);
    expect(state.burners[0].flameState).toBe('blue');

    state.lpg = 8;
    stepSimulation(state, 0.5);
    expect(state.burners[0].flameState).toBe('low_gas');

    state.lpg = 0;
    const kettle = state.items.find((i) => i.kind === 'kettle')!;
    kettle.kettle!.waterTemp = 30;
    state.burners[0].vesselId = kettle.id;
    stepSimulation(state, 4);
    expect(state.burners[0].flameState).toBe('empty');
    expect(kettle.kettle!.waterTemp).toBeLessThanOrEqual(30);

    expect(swapSpareLpg(state)).toBe(true);
    expect(state.lpg).toBe(100);
  });

  it('test_kettle_heats_only_on_lit_burner_with_water', () => {
    const state = createInitialState();
    state.phase = 'playing';
    const kettle = state.items.find((i) => i.kind === 'kettle')!;
    kettle.kettle!.waterVol = 80;
    kettle.kettle!.waterTemp = 24;

    assignVesselToBurner(state, 0, kettle.id);
    state.burners[0].knob = 3;
    stepSimulation(state, 10);
    const heated = kettle.kettle!.waterTemp;
    expect(heated).toBeGreaterThan(50);
    expect(heated).toBeLessThanOrEqual(100);

    stepSimulation(state, 60);
    expect(kettle.kettle!.waterTemp).toBe(100);

    assignVesselToBurner(state, 0, null);
    stepSimulation(state, 10);
    expect(kettle.kettle!.waterTemp).toBeLessThan(100);
  });

  it('test_noodle_doneness_progression', () => {
    expect(getNoodleStage(10)).toBe('raw');
    expect(getNoodleStage(35)).toBe('al_dente');
    expect(getNoodleStage(65)).toBe('perfect');
    expect(getNoodleStage(90)).toBe('lodoh');
    expect(getNoodleStage(110)).toBe('burnt');

    const state = createInitialState();
    state.phase = 'playing';
    const pot = state.items.find((i) => i.kind === 'pot')!;
    pot.pot!.waterVol = 70;
    pot.pot!.waterTemp = 96;
    pot.pot!.hasNoodle = true;
    pot.pot!.noodleProgress = 0;
    state.burners[1].vesselId = pot.id;
    state.burners[1].knob = 3;

    stepSimulation(state, 20);
    expect(pot.pot!.noodleProgress).toBeGreaterThan(25);
    const progressBeforeOff = pot.pot!.noodleProgress;

    assignVesselToBurner(state, 1, null);
    pot.pot!.waterTemp = 50;
    stepSimulation(state, 10);
    expect(pot.pot!.noodleProgress).toBe(progressBeforeOff);
  });

  it('test_coffee_and_noodle_acceptance_rules', () => {
    const perfectCoffee = evaluateCoffeeOrder(
      {
        waterVol: 82,
        waterTemp: 88,
        coffeeScoops: 1,
        sugarScoops: 1,
        stirProgress: 100,
        dirty: false,
        cleanProgress: 0,
      },
      { kind: 'kopi_item', sugarScoops: 1 },
    );
    expect(perfectCoffee.accepted).toBe(true);
    expect(perfectCoffee.perfect).toBe(true);
    expect(perfectCoffee.tip).toBe(TIP_PERFECT);

    const slightMissCoffee = evaluateCoffeeOrder(
      {
        waterVol: 78,
        waterTemp: 62,
        coffeeScoops: 1,
        sugarScoops: 2,
        stirProgress: 65,
        dirty: false,
        cleanProgress: 0,
      },
      { kind: 'kopi_item', sugarScoops: 1 },
    );
    expect(slightMissCoffee.accepted).toBe(true);
    expect(slightMissCoffee.perfect).toBe(false);
    expect(slightMissCoffee.tip).toBe(0);
    expect(slightMissCoffee.trustDelta).toBeLessThan(0);

    const coldCoffee = evaluateCoffeeOrder(
      {
        waterVol: 80,
        waterTemp: 40,
        coffeeScoops: 1,
        sugarScoops: 1,
        stirProgress: 100,
        dirty: false,
        cleanProgress: 0,
      },
      { kind: 'kopi_item', sugarScoops: 1 },
    );
    expect(coldCoffee.accepted).toBe(false);

    const lodohNoodle = evaluateNoodleOrder(
      { hasNoodle: true, noodleStage: 'lodoh', waterVol: 60, waterTemp: 82, dirty: false, cleanProgress: 0 },
      { kind: 'mie_rebus', doneness: 'perfect' },
    );
    expect(lodohNoodle.accepted).toBe(true);
    expect(lodohNoodle.tip).toBe(0);
    expect(lodohNoodle.trustDelta).toBeLessThan(0);

    const rawNoodle = evaluateNoodleOrder(
      { hasNoodle: true, noodleStage: 'raw', waterVol: 60, waterTemp: 80, dirty: false, cleanProgress: 0 },
      { kind: 'mie_rebus', doneness: 'perfect' },
    );
    expect(rawNoodle.accepted).toBe(false);
  });

  it('test_shift_clock_duration_and_ledger_reconciliation', () => {
    const state = createInitialState();
    state.phase = 'playing';
    state.revenue = 24000;
    state.tips = 3000;
    state.expenses = 22000;
    state.cash = STARTING_CASH + 24000 + 3000 - 22000;

    stepSimulation(state, SHIFT_DURATION_SEC + 1);
    expect(state.phase).toBe('ledger');

    const ledger = buildLedgerSummary(state);
    expect(ledger.closingCash).toBe(ledger.openingCash + ledger.revenue + ledger.tips - ledger.expenses);
  });
});
