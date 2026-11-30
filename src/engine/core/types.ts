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
  customerArt: CustomerArtDef;
  shift: ShiftConfig;
  scoring: ScoringConfig;
  /** Ordered from worst to best. */
  titles: TitleDef[];
  sounds: Record<SoundId, SoundDef>;
  i18n: Record<Lang, Record<string, string>>;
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
  layer?: 'liquid' | 'foam' | 'topping';
}

export type Interaction =
  | { kind: 'hold'; ingredient: Id; flowRate: number; rampMs: number; dripMl: number }
  | { kind: 'tap'; ingredient: Id; amountPerTap: number }
  | { kind: 'select'; options: Id[] };

export interface StationDef {
  id: Id;
  nameKey: string;
  art: string;
  interaction: Interaction;
  sound?: SoundId;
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
  patienceSec: { start: number; end: number };
  arrivalGapSec: { start: number; end: number };
}

export interface ScoringConfig {
  acceptableFactor: number;
  baseTipCents: number;
  tipRoundCents: number;
  happyMinPatience: number;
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
  recipe: Id;
  patienceSec: number;
  arrivalDelaySec: number;
}

export type GameMode = 'free' | 'daily';

export interface OrderRecord {
  recipe: Id;
  customerType: Id;
  /** 'timeout' = the customer left before being served. */
  outcome: Outcome | 'timeout';
  accuracy: number;
  tipCents: number;
  reaction: Reaction;
  timeMs: number;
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
}
