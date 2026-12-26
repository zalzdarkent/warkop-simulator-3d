export type ShiftPhase = 'title' | 'playing' | 'paused' | 'ledger' | 'gameover';

export type NoodleStage = 'raw' | 'al_dente' | 'perfect' | 'lodoh' | 'burnt';

export type ItemKind =
  | 'kettle'
  | 'pot'
  | 'glass'
  | 'bowl'
  | 'spoon'
  | 'rag'
  | 'sponge'
  | 'sugar_jar'
  | 'coffee_sachet'
  | 'noodle_pack'
  | 'lpg_spare';

export type SocketKind =
  | 'burner_0'
  | 'burner_1'
  | 'counter_prep'
  | 'serve_0'
  | 'serve_1'
  | 'dirty_tray'
  | 'sink_basin'
  | 'drying_rack'
  | 'galon_fill'
  | 'storage_shelf'
  | 'lpg_active'
  | 'lpg_spare';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CoffeeOrder {
  kind: 'kopi_item';
  sugarScoops: 0 | 1 | 2;
}

export interface NoodleOrder {
  kind: 'mie_rebus';
  doneness: 'al_dente' | 'perfect';
}

export type OrderItemSpec = CoffeeOrder | NoodleOrder;

export interface OrderSpec {
  id: string;
  items: OrderItemSpec[];
}

export interface OrderEval {
  accepted: boolean;
  perfect: boolean;
  tip: number;
  trustDelta: number;
  reaction: string;
  reason: string;
}

export interface GlassState {
  waterVol: number; // 0..100
  waterTemp: number; // 24..100 C
  coffeeScoops: number;
  sugarScoops: number;
  stirProgress: number; // 0..100
  dirty: boolean;
  cleanProgress: number; // 0..100
}

export interface PotState {
  waterVol: number; // 0..100
  waterTemp: number; // 24..100 C
  hasNoodle: boolean;
  noodleProgress: number; // 0..120
  noodleStage: NoodleStage;
}

export interface BowlState {
  hasNoodle: boolean;
  noodleStage: NoodleStage;
  waterVol: number;
  waterTemp: number;
  dirty: boolean;
  cleanProgress: number;
}

export interface KettleState {
  waterVol: number; // 0..100
  waterTemp: number; // 24..100 C
}

export interface BurnerState {
  index: 0 | 1;
  knob: 0 | 1 | 2 | 3;
  flameState: 'off' | 'blue' | 'low_gas' | 'empty';
  vesselId: string | null;
}

export type CustomerId = 'dimas' | 'raka';

export type NpcPhase =
  | 'approaching'
  | 'waiting_order'
  | 'observing_prep'
  | 'reacting'
  | 'consuming'
  | 'paying'
  | 'leaving';

export interface CustomerMemory {
  id: CustomerId;
  name: string;
  trust: number; // 0..100
  lastOrderQuality: number; // -1 bad, 0 neutral, 1 great
  visitCount: number;
}

export interface ActiveCustomer {
  instanceId: string;
  id: CustomerId;
  name: string;
  seatIndex: 0 | 1;
  phase: NpcPhase;
  patience: number;
  maxPatience: number;
  order: OrderSpec;
  fulfilledItemIndices: number[];
  reaction: string;
  reactionTimer: number;
  consumeTimer: number;
  owedAmount: number;
  paidCash: number;
  expectedChange: number;
  phaseTimer: number;
  orderTaken: boolean;
  remakeCount: number;
}

export interface CounterSpill {
  id: string;
  x: number;
  z: number;
  severity: number;
}

export interface WorldItem {
  id: string;
  kind: ItemKind;
  position: Vec3;
  socketId: string | null;
  glass?: GlassState;
  bowl?: BowlState;
  pot?: PotState;
  kettle?: KettleState;
}

export interface LedgerSummary {
  day: number;
  dayId: string;
  openingCash: number;
  revenue: number;
  tips: number;
  expenses: number;
  wastedCount: number;
  servedCount: number;
  rejectedCount: number;
  closingCash: number;
  reputation: number;
  gameOver: boolean;
  gameOverReason: string | null;
}

export interface SaveData {
  schemaVersion: 1;
  day: number;
  cash: number;
  reputation: number;
  lpg: number;
  lastCommittedDayId: string | null;
  customers: Record<CustomerId, CustomerMemory>;
}

export interface SettingsState {
  muted: boolean;
  reducedMotion: boolean;
  graphicsLow: boolean;
  sensitivity: number;
}

export interface GameState {
  phase: ShiftPhase;
  day: number;
  dayId: string;
  shiftElapsed: number;
  shiftDuration: number;
  openingCash: number;
  cash: number;
  revenue: number;
  tips: number;
  expenses: number;
  wastedCount: number;
  servedCount: number;
  rejectedCount: number;
  reputation: number;
  lpg: number;
  spareLpgCount: number;
  galonWater: number;
  coffeeSachetCount: number;
  noodlePackCount: number;
  burners: [BurnerState, BurnerState];
  items: WorldItem[];
  spills: CounterSpill[];
  customers: Record<CustomerId, CustomerMemory>;
  activeCustomers: ActiveCustomer[];
  seatClaims: [string | null, string | null];
  spawnCooldown: number;
  lastCommittedDayId: string | null;
  cashDrawerOpen: boolean;
  selectedChange: number;
  ledger: LedgerSummary | null;
  nextEntitySeq: number;
}

export interface ProjectedBubble {
  seatIndex: 0 | 1;
  instanceId: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  patience01: number;
  phase: NpcPhase;
  items: OrderItemSpec[];
  fulfilledIndices: number[];
  reaction: string;
  owedAmount: number;
  paidCash: number;
  expectedChange: number;
}

export interface HudSnapshot {
  phase: ShiftPhase;
  day: number;
  clockText: string;
  shiftProgress01: number;
  cash: number;
  lpg: number;
  reputation: number;
  heldLabel: string | null;
  heldKind: ItemKind | null;
  promptText: string | null;
  holdProgress01: number | null;
  orderClipOpen: boolean;
  drawerOpen: boolean;
  selectedChange: number;
  muted: boolean;
  pointerLocked: boolean;
  bubbles: ProjectedBubble[];
  ledger: LedgerSummary | null;
  hasSave: boolean;
  drawCalls?: number;
  activeNotice: string | null;
  activeOrders: {
    instanceId: string;
    name: string;
    phase: NpcPhase;
    orderTaken: boolean;
    patience01: number;
    items: OrderItemSpec[];
    fulfilledIndices: number[];
    paidCash: number;
    expectedChange: number;
  }[];
}

export const SHIFT_DURATION_SEC = 270;
export const STARTING_CASH = 85000;
export const STARTING_LPG = 100;
export const STARTING_REPUTATION = 4.0;
export const SPARE_LPG_COST = 22000;
export const COFFEE_PRICE = 6000;
export const NOODLE_PRICE = 12000;
export const TIP_PERFECT = 3000;
export const AMBIENT_TEMP = 24;
export const MAX_TEMP = 100;
export const SAVE_STORAGE_KEY = 'warkop-sim-3d-save';
export const SAVE_SCHEMA_VERSION = 1 as const;

