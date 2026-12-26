import {
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  STARTING_CASH,
  STARTING_LPG,
  STARTING_REPUTATION,
  type CustomerId,
  type CustomerMemory,
  type SaveData,
} from './types';

function makeDefaultCustomers(): Record<CustomerId, CustomerMemory> {
  return {
    dimas: {
      id: 'dimas',
      name: 'Bang Dimas',
      trust: 55,
      lastOrderQuality: 0,
      visitCount: 0,
    },
    raka: {
      id: 'raka',
      name: 'Raka',
      trust: 62,
      lastOrderQuality: 0,
      visitCount: 0,
    },
  };
}

export function createDefaultSave(): SaveData {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    day: 1,
    cash: STARTING_CASH,
    reputation: STARTING_REPUTATION,
    lpg: STARTING_LPG,
    lastCommittedDayId: null,
    customers: makeDefaultCustomers(),
  };
}

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadSave(storage?: Storage | null): SaveData {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createDefaultSave();

  try {
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData> | null;
    if (!parsed || typeof parsed !== 'object') return createDefaultSave();
    if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) return createDefaultSave();
    if (typeof parsed.day !== 'number' || typeof parsed.cash !== 'number') {
      return createDefaultSave();
    }

    const defaults = createDefaultSave();
    return {
      schemaVersion: SAVE_SCHEMA_VERSION,
      day: Math.max(1, Math.floor(parsed.day)),
      cash: Math.max(0, Math.round(parsed.cash)),
      reputation:
        typeof parsed.reputation === 'number'
          ? Math.max(0, Math.min(5, parsed.reputation))
          : defaults.reputation,
      lpg: typeof parsed.lpg === 'number' ? Math.max(0, Math.min(100, parsed.lpg)) : defaults.lpg,
      lastCommittedDayId:
        typeof parsed.lastCommittedDayId === 'string' ? parsed.lastCommittedDayId : null,
      customers: {
        dimas: {
          ...defaults.customers.dimas,
          ...(parsed.customers?.dimas ?? {}),
        },
        raka: {
          ...defaults.customers.raka,
          ...(parsed.customers?.raka ?? {}),
        },
      },
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveProgress(data: SaveData, storage?: Storage | null): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function hasExistingSave(storage?: Storage | null): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    return store.getItem(SAVE_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

