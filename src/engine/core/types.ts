// Data model shared by the engine and every theme.
// The engine only knows these shapes: a theme is pure data that fills them in.

export type Id = string;
export type Lang = 'it' | 'en';
export type SoundId = string;

export interface ThemeDefinition {
  /** Short id, used as namespace for the daily seed. */
  id: Id;
  /** Bump when a change alters the daily sequence (recipes, customers, shift config). */
  version: number;
  /** Game name shown in the menu and share text (not translated). */
  title: string;
  /** localStorage namespace, e.g. 'ilsolito'. */
  storageNamespace: string;
  /** Date (YYYY-MM-DD, Europe/Rome) of daily shift #1. */
  dailyEpoch: string;
  /** Emoji used in the share text header. */
  shareEmoji: string;
  palette: ThemePalette;
  /** Art key → SVG URL. Every `art` field below refers to a key of this map. */
  art: Record<string, string>;
  /** Optional art key drawn as wall decoration behind the customer. */
  backdropArt?: string;
  containers: ContainerDef[];
  ingredients: IngredientDef[];
  stations: StationDef[];
  recipes: RecipeDef[];
  customers: CustomerTypeDef[];
  /**
   * Regulars: characters with a fixed usual order (ids distinct from `customers`). Each shift
   * picks `shift.regulars.count` of them; the first visit orders explicitly, the next ones only
   * say «il solito!». Remembered within the shift only (nothing is saved).
   */
  regulars?: RegularDef[];
  customerArt: CustomerArtDef;
  shift: ShiftConfig;
  scoring: ScoringConfig;
  /** Ordered from worst to best. */
  titles: TitleDef[];
  sounds: Record<SoundId, SoundDef>;
  i18n: Record<Lang, Record<string, string>>;
  /**
   * Daily streak (engine/core/streak.ts). Optional: defaults to a freeze every 7 days, at most 2,
   * milestones at 7, 30 and 100 days. Texts: `streak.freeze` (the freeze's name) and, for every
   * milestone, `streak.milestone.<n>` (optional: falls back to the generic "{n} days" text).
   */
  streak?: Partial<StreakRules>;
  /**
   * Recipes unlocked by the tips earned in total (all shifts, never spent), in order. They are
   * not in `shift.recipePool`: once unlocked they join the free shift (the daily shift never
   * changes, so it stays the same for everyone). Stations, pick options and containers that only
   * locked recipes use are hidden. Only the tips counter is saved on the device.
   */
  progression?: ProgressionStep[];
}

export interface ProgressionStep {
  recipe: Id;
  /** Total tips earned (cents) that unlock it. */
  tipsCents: number;
}

export interface StreakRules {
  /** A freeze is earned every this many days of streak. */
  freezeEvery: number;
  /** Freezes kept in reserve at most. */
  maxFreezes: number;
  /** Streak lengths celebrated as milestones (prestige only). */
  milestones: number[];
}

export interface ThemePalette {
  background: number;
  wall: number;
  wallStripe: number;
  counter: number;
  counterTop: number;
  floor: number;
  panel: number;
  panelDark: number;
  accent: number;
  good: number;
  bad: number;
  text: number;
  textLight: number;
  paper: number;
  /** Chalkboard of the «Il listino» scene (default: a dark green board). */
  board?: number;
}

export interface ContainerDef {
  id: Id;
  nameKey: string;
  /** Millilitres before it overflows. */
  capacity: number;
  art: string;
  /** Liquid area inside the art, normalized 0..1. bottomScale < 1 makes it narrower at the bottom. */
  fillArea: { x: number; y: number; w: number; h: number; bottomScale?: number };
  /** Size on the work spot, in game pixels (the art is scaled to this height). */
  displayHeight: number;
}

export interface IngredientDef {
  id: Id;
  nameKey: string;
  icon: string;
  color: number;
  unit: 'ml' | 'unit';
  /** Millilitres added per tap for unit ingredients (0 = does not raise the level). */
  volumePerUnit?: number;
  /**
   * How it shows in the container. 'item' = a solid piece (a pastry on a plate): its `icon` art
   * is drawn sitting in the container.
   * 'process' = not a thing but an action measured in units (e.g. seconds of shaking, from a
   * 'hold' station with flowRate 1 = 1 unit per second): it adds no volume, shows a timer gauge
   * above the container while it runs and a foam cap of its colour on the drink once done. Default: a liquid layer (ml) or a dusting on top (units).
   */
  layer?: 'liquid' | 'foam' | 'topping' | 'item' | 'process';
  /** 'item' only: width of one piece as a fraction of the container's liquid area (default 0.9). */
  itemSize?: number;
}

export type Interaction =
  | { kind: 'hold'; ingredient: Id; flowRate: number; rampMs: number; dripMl: number }
  | { kind: 'tap'; ingredient: Id; amountPerTap: number }
  | { kind: 'select'; options: Id[] }
  /** A display case: several ingredients (unit), each tap on one puts one piece in the container. */
  | { kind: 'pick'; options: Id[] };

export interface StationDef {
  id: Id;
  nameKey: string;
  art: string;
  interaction: Interaction;
  sound?: SoundId;
  /** Grid cells the station takes in its row (default 1; e.g. 2 for a wide display case). */
  span?: number;
}

export interface RecipeStep {
  ingredient: Id;
  target: number;
  tolerance: number;
  /** 'amount' (default): quantity poured in this step. 'level': total level after the step. */
  measure?: 'amount' | 'level';
  optional?: boolean;
}

export interface RecipeDef {
  id: Id;
  /** Never translated. */
  name: string;
  descKey: string;
  container: Id;
  orderMatters: boolean;
  steps: RecipeStep[];
  difficulty: 1 | 2 | 3;
}

export interface CustomerPart {
  art: string;
  /** Tint the part with one of the look colours (art drawn in white/grey); none = drawn as is. */
  tint?: 'skin' | 'hair' | 'outfit';
}

export interface CustomerLook {
  skin: number;
  hair: number;
  outfit: number;
  /** Layers drawn on top of body and head, in order (hair style, accessories). */
  parts: CustomerPart[];
}

export interface CustomerTypeDef {
  id: Id;
  nameKey: string;
  look: CustomerLook;
  patienceMul: number;
  tipMul: number;
  recipeWeights?: Record<Id, number>;
}

export interface RegularDef extends Omit<CustomerTypeDef, 'recipeWeights'> {
  /** Recipe ids of their usual (e.g. a cappuccino and a cornetto). Only eligible when all are on the menu. */
  usual: Id[];
}

/** Art keys of the generic customer figure. Body and head are tinted with the look colours. */
export interface CustomerArtDef {
  body: string;
  head: string;
  faces: Record<Reaction | 'waiting' | 'shocked', string>;
  /** Size of every customer art layer, in game pixels. */
  width: number;
  height: number;
}

export interface ShiftConfig {
  customers: number;
  recipePool: Id[];
  /** Patience of a customer who sits down at the start and at the end of the shift (× the type's patienceMul). */
  patienceSec: { start: number; end: number };
  /** Seconds between one arrival (a customer or a group) and the next, at the start and at the end of the shift. */
  arrivalGapSec: { start: number; end: number };
  /** Places at the counter (default 1). Who finds it full waits outside; patience starts when they sit down. */
  seats?: number;
  /** Rush hour: from shift progress `from` (0..1) customers arrive in groups of groupSize.min..max. */
  rush?: { from: number; groupSize: { min: number; max: number } };
  /**
   * Orders with a second thing (e.g. a pastry with the coffee): the chance grows from start to end
   * of the shift; the extra comes from `pool` (recipe ids, not in recipePool). Each extra item
   * adds `patienceBonus` × the customer's patience.
   */
  extraItem?: { pool: Id[]; chance: { start: number; end: number }; patienceBonus: number };
  /**
   * Regulars per shift (theme.regulars): `count` characters, `visits` each, interleaved (A B A B ...).
   * A usual served right without peeking tips × `rememberedTipMul`; peeking (tapping the bubble
   * to see the recipe) tips × `peekTipMul` and does not count as remembered.
   */
  regulars?: { count: number; visits: number; rememberedTipMul: number; peekTipMul: number };
}

export interface ScoringConfig {
  acceptableFactor: number;
  baseTipCents: number;
  tipRoundCents: number;
  happyMinPatience: number;
  /**
   * Streak of customers served without mistakes: every customer in the streak after the first
   * adds `step` to the tip multiplier, up to `max` (e.g. 0.1 and 0.5: ×1.1, ×1.2 ... ×1.5).
   */
  combo?: { step: number; max: number };
  /** Harder recipes tip more: each item tips × (1 + step × (difficulty − 1)), e.g. 0.25 → ×1, ×1.25, ×1.5. */
  difficultyTipStep?: number;
}

export interface TitleDef {
  minScore: number;
  key: string;
}

export interface SoundDef {
  synth: string;
  file?: string;
  loop?: boolean;
  volume?: number;
}

// ---- Runtime state ----

export interface PourSegment {
  ingredient: Id;
  amount: number;
  levelAfter: number;
}

export interface PreparedDrink {
  container: Id | null;
  segments: PourSegment[];
  level: number;
  overflowed: boolean;
}

export type Outcome = 'perfect' | 'acceptable' | 'wrong';
export type Reaction = 'happy' | 'neutral' | 'angry';

export type WrongReason =
  | 'no_container'
  | 'wrong_container'
  | 'missing_step'
  | 'extra_ingredient'
  | 'wrong_order'
  | 'overflow'
  | 'out_of_range';

export type StepBand = 'perfect' | 'acceptable' | 'out' | 'skipped';

export interface StepResult {
  stepIndex: number;
  actual: number | null;
  error: number;
  accuracy: number;
  band: StepBand;
}

export interface EvaluationResult {
  outcome: Outcome;
  accuracy: number;
  reasons: WrongReason[];
  steps: StepResult[];
}

export interface CustomerOrder {
  index: number;
  customerType: Id;
  /** Recipe ids: everything this customer wants. They leave when they have all of it. */
  items: Id[];
  patienceSec: number;
  /** Seconds from the start of the shift when the customer walks in (decided by the seed). */
  arriveAtSec: number;
  /** Customers who walk in together share the group number. */
  group: number;
  /** Regulars only (customerType = the regular's id): 0 = first visit, 1+ = «il solito!» visits. */
  visit?: number;
}

export type GameMode = 'free' | 'daily';

export interface OrderRecord {
  /** Position of the customer in the plan (missing in summaries saved before M7). */
  index?: number;
  /** The recipes the customer ordered. */
  items: Id[];
  customerType: Id;
  /** 'timeout' = the customer left before being served. */
  outcome: Outcome | 'timeout';
  accuracy: number;
  tipCents: number;
  reaction: Reaction;
  timeMs: number;
  /** Streak length after this customer (0 after a mistake). */
  combo?: number;
  /** A regular's «il solito!» visit. */
  usual?: boolean;
  /** The player tapped the bubble to see the usual (half tip, not remembered). */
  peeked?: boolean;
  /** A usual served right without peeking. */
  remembered?: boolean;
}

export interface ShiftSummary {
  mode: GameMode;
  dateKey: string;
  dayNumber: number;
  orders: OrderRecord[];
  totalTipsCents: number;
  served: number;
  errors: number;
  score: number;
  titleKey: string;
  complete: boolean;
  /** Customers planned for the shift (missing in summaries saved before M7). */
  customers?: number;
  /** Longest streak of customers served without mistakes. */
  maxCombo?: number;
  /** Daily shifts only: the streak of days including this one. */
  streak?: number;
  /** Recipes unlocked by the tips of this shift (theme.progression). */
  unlocked?: Id[];
  /** Regulars' «il solito!» visits remembered (served right without peeking) out of those planned. */
  regulars?: { remembered: number; total: number };
}
