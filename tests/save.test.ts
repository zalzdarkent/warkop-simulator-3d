import { describe, expect, it } from 'vitest';
import { createDefaultSave, loadSave, saveProgress } from '../src/game/save';
import { commitDayLedger, createInitialState } from '../src/game/state';
import { SAVE_STORAGE_KEY } from '../src/game/types';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('save persistence', () => {
  it('test_save_roundtrip_and_idempotent_day_commit', () => {
    const storage = makeMemoryStorage();
    const state = createInitialState();
    state.revenue = 36000;
    state.tips = 6000;
    state.expenses = 22000;
    state.cash = state.openingCash + state.revenue + state.tips - state.expenses;
    state.servedCount = 3;
    state.customers.dimas.visitCount = 2;

    const first = commitDayLedger(state, 'day-1');
    expect(saveProgress(first, storage)).toBe(true);
    expect(first.day).toBe(2);
    expect(first.cash).toBe(105000);
    expect(first.lastCommittedDayId).toBe('day-1');

    const second = commitDayLedger(state, 'day-1');
    expect(second.day).toBe(2);
    expect(second.cash).toBe(105000);
    expect(second.customers.dimas.visitCount).toBe(2);

    const loaded = loadSave(storage);
    expect(loaded).toEqual(first);
  });

  it('test_save_corrupt_or_future_version_falls_back_safely', () => {
    const corrupt = makeMemoryStorage({ [SAVE_STORAGE_KEY]: '{not-valid-json' });
    expect(loadSave(corrupt)).toEqual(createDefaultSave());

    const future = makeMemoryStorage({
      [SAVE_STORAGE_KEY]: JSON.stringify({ ...createDefaultSave(), schemaVersion: 99, cash: 999999 }),
    });
    expect(loadSave(future)).toEqual(createDefaultSave());
  });
});

