// A shift: the plan of customers (generated up front from a seed) and the state machine
// that runs it in real time. No Phaser here: the scene calls tick() and listens to events.
//
// The counter has `shift.seats` places. Customers walk in at times fixed by the plan; who finds
// the counter full waits outside in a queue (patience only starts once seated). Serve gives the
// drink to the waiting customer it fits best (assign.ts). A customer leaves when they have
// everything they ordered, when a drink is wrong, or when their patience runs out.

import { chooseRecipient, type ServeCandidate } from './assign';
import { difficultyTipMul } from './progression';
import { pick, randomInt, shuffle, weightedPick, type Rng } from './rng';
import { computeTip, customerReaction } from './scoring';
import type {
  CustomerOrder, CustomerTypeDef, EvaluationResult, Id, OrderRecord, Outcome, PreparedDrink, RecipeDef, RegularDef, ThemeDefinition,
} from './types';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Seconds between two customers of the same group walking in. */
export const GROUP_STAGGER_SEC = 0.6;
/** When the first customer walks in. */
export const FIRST_ARRIVAL_SEC = 0.5;

/** How much a recipe of a given difficulty is favoured at shift progress p (0..1): easy first, hard later. */
export function difficultyWeight(difficulty: number, p: number): number {
  return Math.max(0.15, 1 + (p - 0.5) * (difficulty - 2) * 1.2);
}

/** Group size for the group starting at shift progress p. */
function groupSize(theme: ThemeDefinition, rng: Rng, p: number): number {
  const rush = theme.shift.rush;
  if (!rush || p < rush.from) return 1;
  return randomInt(rng, Math.max(1, rush.groupSize.min), Math.max(1, rush.groupSize.max));
}

/**
 * The whole shift, decided before the first customer walks in: who comes, what they want,
 * their patience and when they arrive. Same rng seed → same plan, on every device.
 */
export function generateShiftPlan(theme: ThemeDefinition, rng: Rng): CustomerOrder[] {
  const { shift } = theme;
  const pool = shift.recipePool
    .map((id) => theme.recipes.find((r) => r.id === id))
    .filter((r): r is RecipeDef => !!r);
  if (pool.length === 0) throw new Error('Shift recipe pool is empty');
  const extra = shift.extraItem;
  const extraPool = (extra?.pool ?? [])
    .map((id) => theme.recipes.find((r) => r.id === id))
    .filter((r): r is RecipeDef => !!r);
  const n = shift.customers;
  const progress = (i: number) => (n > 1 ? i / (n - 1) : 0);
  const plan: CustomerOrder[] = [];
  let t = FIRST_ARRIVAL_SEC;
  let group = 0;
  for (let i = 0; i < n; ) {
    const size = Math.min(groupSize(theme, rng, progress(i)), n - i);
    for (let k = 0; k < size; k++) {
      const j = i + k;
      const p = progress(j);
      // Avoid twins at the counter: skip the types of the last few customers when possible.
      const recent = new Set(plan.slice(-Math.max(2, k)).map((o) => o.customerType));
      const fresh = theme.customers.filter((c) => !recent.has(c.id));
      const customer = pick(rng, fresh.length > 0 ? fresh : theme.customers);
      const recipe = weightedPick(rng, pool, (r) => recipeWeight(customer, r) * difficultyWeight(r.difficulty, p));
      const items = [recipe.id];
      // Something more with it (e.g. a pastry), more often as the shift goes on.
      if (extra && extraPool.length > 0 && rng() < lerp(extra.chance.start, extra.chance.end, p)) {
        items.push(weightedPick(rng, extraPool, (r) => recipeWeight(customer, r)).id);
      }
      const patienceMul = customer.patienceMul * (1 + (extra?.patienceBonus ?? 0) * (items.length - 1));
      plan.push({
        index: j,
        customerType: customer.id,
        items,
        patienceSec: round1(lerp(shift.patienceSec.start, shift.patienceSec.end, p) * patienceMul),
        arriveAtSec: round1(t + k * GROUP_STAGGER_SEC),
        group,
      });
    }
    t += lerp(shift.arrivalGapSec.start, shift.arrivalGapSec.end, progress(i));
    i += size;
    group++;
  }
  placeRegulars(theme, plan, rng, new Set([...pool, ...extraPool].map((r) => r.id)));
  return plan;
}

/** The theme's regulars whose usual is all on this shift's menu. */
export function eligibleRegulars(theme: ThemeDefinition, menu: ReadonlySet<Id>): RegularDef[] {
  return (theme.regulars ?? []).filter((r) => r.usual.length > 0 && r.usual.every((id) => menu.has(id)));
}

/**
 * Regulars (shift.regulars): picks `count` of them and gives each `visits` places in the plan,
 * interleaved. The shift is cut into `visits` bands; in every band each regular gets one place, in
 * the same order, so it goes A B · A B · A B. The first visit orders explicitly, the others say
 * «il solito!». Arrival times and groups stay as planned. Uses the same rng: deterministic.
 */
function placeRegulars(theme: ThemeDefinition, plan: CustomerOrder[], rng: Rng, menu: ReadonlySet<Id>): void {
  const cfg = theme.shift.regulars;
  if (!cfg || cfg.count < 1 || cfg.visits < 1) return;
  const n = plan.length;
  const eligible = eligibleRegulars(theme, menu);
  const visits = Math.max(1, Math.min(cfg.visits, Math.floor(n / Math.max(1, Math.min(cfg.count, eligible.length)))));
  const chosen = shuffle(rng, [...eligible]).slice(0, Math.min(cfg.count, eligible.length, Math.floor(n / visits)));
  if (chosen.length === 0) return;
  const band = n / visits;
  const lerpP = (i: number) => (n > 1 ? i / (n - 1) : 0);
  const bonus = theme.shift.extraItem?.patienceBonus ?? 0;
  for (let v = 0; v < visits; v++) {
    const from = Math.floor(v * band);
    const to = Math.floor((v + 1) * band); // exclusive
    const places = shuffle(rng, Array.from({ length: to - from }, (_, k) => from + k)).slice(0, chosen.length).sort((a, b) => a - b);
    chosen.forEach((reg, j) => {
      const i = places[j];
      const items = [...reg.usual];
      plan[i] = {
        ...plan[i],
        customerType: reg.id,
        items,
        visit: v,
        patienceSec: round1(lerp(theme.shift.patienceSec.start, theme.shift.patienceSec.end, lerpP(i)) * reg.patienceMul * (1 + bonus * (items.length - 1))),
      };
    });
  }
}

function recipeWeight(customer: CustomerTypeDef, recipe: RecipeDef): number {
  if (!customer.recipeWeights) return 1;
  return customer.recipeWeights[recipe.id] ?? 0.25;
}

/** Seats filled from the middle outwards (one customer stands in the centre of the counter). */
export function seatOrder(seats: number): number[] {
  const mid = (seats - 1) / 2;
  return Array.from({ length: seats }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
}

export type CustomerPhase = 'arriving' | 'ordering' | 'leaving';

/** A customer at the counter. */
export interface SeatedCustomer {
  order: CustomerOrder;
  seat: number;
  type: CustomerTypeDef;
  recipes: RecipeDef[];
  phase: CustomerPhase;
  /** Evaluation of each item of the order; null = not served yet. */
  results: (EvaluationResult | null)[];
  /** Set when the customer is done (served, wrong drink or timeout). */
  record: OrderRecord | null;
  /** A regular's «il solito!» visit (the bubble hides the order until peeked). */
  usual: boolean;
  /** The player peeked at the usual (half tip, not remembered). */
  peeked: boolean;
  patienceMs: number;
  patienceTotalMs: number;
  elapsedMs: number;
  timerMs: number;
}

export interface ServeResult {
  customer: SeatedCustomer;
  item: number;
  evaluation: EvaluationResult;
  /** The customer's record if this drink finished their order (all served, or a wrong drink). */
  record: OrderRecord | null;
}

export interface ShiftEvents {
  /** The people waiting outside changed (someone joined or took a seat). */
  onQueue?(queue: readonly CustomerOrder[]): void;
  /** A customer takes a seat and walks to it. */
  onArrive?(c: SeatedCustomer): void;
  /** The customer is at the counter and orders: patience starts. */
  onOrder?(c: SeatedCustomer): void;
  /** One item was served to the customer. */
  onItemServed?(c: SeatedCustomer, item: number, evaluation: EvaluationResult): void;
  /** The customer is done: everything served, a wrong drink, or out of patience (record.outcome 'timeout'). */
  onDone?(c: SeatedCustomer, record: OrderRecord): void;
  /** The customer has walked away; the seat is free. */
  onLeft?(c: SeatedCustomer): void;
  onEnd?(records: OrderRecord[]): void;
}

export const ARRIVE_MS = 650;
export const LEAVE_MS = 1300;
/** With nobody at the counter or outside, the next customer walks in at most this soon. */
export const IDLE_LEAD_MS = 700;

export class ShiftController {
  /** Shift clock (ms); jumps forward when the bar is empty so the player never waits for nobody. */
  clockMs = 0;
  /** Plan index of the next customer to walk in. */
  private next = 0;
  readonly queue: CustomerOrder[] = [];
  readonly seats: (SeatedCustomer | null)[];
  /** Records of the customers who are done, sorted by plan index. */
  readonly records: OrderRecord[] = [];
  combo = 0;
  maxCombo = 0;
  done = false;
  private readonly order: number[];
  private readonly recipes: Map<Id, RecipeDef>;
  private readonly types: Map<Id, CustomerTypeDef>;

  constructor(
    private readonly theme: ThemeDefinition,
    readonly plan: CustomerOrder[],
    private readonly events: ShiftEvents = {},
  ) {
    const seats = Math.max(1, theme.shift.seats ?? 1);
    this.seats = Array.from({ length: seats }, () => null);
    this.order = seatOrder(seats);
    this.recipes = new Map(theme.recipes.map((r) => [r.id, r]));
    this.types = new Map<Id, CustomerTypeDef>([...theme.customers, ...(theme.regulars ?? [])].map((c) => [c.id, c]));
    if (plan.length === 0) this.done = true;
  }

  /** Customers at the counter (any phase), in seat order. */
  get seated(): SeatedCustomer[] {
    return this.seats.filter((c): c is SeatedCustomer => c !== null);
  }

  /** Customers waiting for their order. */
  get ordering(): SeatedCustomer[] {
    return this.seated.filter((c) => c.phase === 'ordering');
  }

  get canServe(): boolean {
    return this.ordering.length > 0;
  }

  /** How many customers have walked in so far. */
  get arrived(): number {
    return this.next;
  }

  /** 0..1 patience left (1 while walking in, 0 once done). */
  patienceLeft(c: SeatedCustomer): number {
    if (c.phase === 'arriving') return 1;
    if (c.phase !== 'ordering') return 0;
    return Math.max(0, c.patienceMs / c.patienceTotalMs);
  }

  /** Every item still to serve, for assignment and for the target band. */
  candidates(): ServeCandidate[] {
    const out: ServeCandidate[] = [];
    for (const c of this.ordering) {
      c.results.forEach((r, item) => {
        if (r !== null) return;
        out.push({ customer: c.order.index, item, recipe: c.recipes[item], patienceLeft: this.patienceLeft(c), hidden: c.usual && !c.peeked });
      });
    }
    return out;
  }

  tick(dtMs: number): void {
    if (this.done) return;
    this.clockMs += dtMs;
    const upcoming = this.plan[this.next];
    if (upcoming && this.seated.length === 0 && this.queue.length === 0) {
      this.clockMs = Math.max(this.clockMs, upcoming.arriveAtSec * 1000 - IDLE_LEAD_MS);
    }
    let queueChanged = false;
    while (this.next < this.plan.length && this.plan[this.next].arriveAtSec * 1000 <= this.clockMs) {
      this.queue.push(this.plan[this.next++]);
      queueChanged = true;
    }
    if (this.fillSeats()) queueChanged = true;

    for (const c of this.seated) {
      if (c.phase === 'arriving') {
        c.timerMs -= dtMs;
        if (c.timerMs <= 0) {
          c.phase = 'ordering';
          this.events.onOrder?.(c);
        }
      } else if (c.phase === 'ordering') {
        c.elapsedMs += dtMs;
        c.patienceMs -= dtMs;
        if (c.patienceMs <= 0) this.finish(c, 'timeout');
      } else {
        c.timerMs -= dtMs;
        if (c.timerMs <= 0) {
          this.seats[c.seat] = null;
          this.events.onLeft?.(c);
        }
      }
    }
    if (this.fillSeats()) queueChanged = true;
    if (queueChanged) this.events.onQueue?.(this.queue);

    if (this.next >= this.plan.length && this.queue.length === 0 && this.seated.length === 0) {
      this.done = true;
      this.events.onEnd?.(this.records);
    }
  }

  /** A regular whose previous visit is still at the counter waits outside (one person, one place). */
  private canSit(o: CustomerOrder): boolean {
    return o.visit === undefined || !this.seated.some((c) => c.order.customerType === o.customerType);
  }

  /** Seats the first people of the queue on free seats. Returns true if anyone sat down. */
  private fillSeats(): boolean {
    let any = false;
    for (const seat of this.order) {
      if (this.queue.length === 0) break;
      if (this.seats[seat] !== null) continue;
      const at = this.queue.findIndex((o) => this.canSit(o));
      if (at < 0) break;
      const order = this.queue.splice(at, 1)[0];
      const type = this.types.get(order.customerType);
      const recipes = order.items.map((id) => this.recipes.get(id));
      if (!type || recipes.some((r) => !r)) throw new Error(`Unknown customer or recipe in order ${order.index}`);
      const patience = order.patienceSec * 1000;
      const c: SeatedCustomer = {
        order, seat, type, recipes: recipes as RecipeDef[], phase: 'arriving',
        results: order.items.map(() => null), record: null, usual: (order.visit ?? 0) > 0, peeked: false,
        patienceMs: patience, patienceTotalMs: patience, elapsedMs: 0, timerMs: ARRIVE_MS,
      };
      this.seats[seat] = c;
      this.events.onArrive?.(c);
      any = true;
    }
    return any;
  }

  /**
   * Serves the drink to the customer it fits best (see chooseRecipient).
   * Returns null if nobody is waiting for an order.
   */
  serve(drink: PreparedDrink): ServeResult | null {
    const choice = chooseRecipient(drink, this.candidates(), { acceptableFactor: this.theme.scoring.acceptableFactor });
    if (!choice) return null;
    const c = this.ordering.find((x) => x.order.index === choice.candidate.customer)!;
    const item = choice.candidate.item;
    c.results[item] = choice.evaluation;
    this.events.onItemServed?.(c, item, choice.evaluation);
    if (choice.evaluation.outcome === 'wrong') this.finish(c, 'wrong');
    else if (c.results.every((r) => r !== null)) this.finish(c, 'served');
    return { customer: c, item, evaluation: choice.evaluation, record: c.record };
  }

  /** The player taps an «il solito!» bubble to see the order: it will tip less and not count as remembered. */
  peek(c: SeatedCustomer): boolean {
    if (!c.usual || c.peeked || c.phase !== 'ordering') return false;
    c.peeked = true;
    return true;
  }

  private finish(c: SeatedCustomer, how: 'served' | 'wrong' | 'timeout'): void {
    const cfg = this.theme.scoring;
    const patienceLeft = this.patienceLeft(c);
    let outcome: Outcome | 'timeout' = how === 'served' ? 'perfect' : how;
    let accuracy = 0;
    let tipCents = 0;
    if (how === 'served') {
      const results = c.results as EvaluationResult[];
      outcome = results.every((r) => r.outcome === 'perfect') ? 'perfect' : 'acceptable';
      accuracy = Math.round((results.reduce((a, r) => a + r.accuracy, 0) / results.length) * 1000) / 1000;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      tipCents = computeTip({
        outcome, accuracy, patienceLeft, tipMul: c.type.tipMul, cfg, items: c.results.length, combo: this.combo,
        weight: c.recipes.reduce((a, r) => a + difficultyTipMul(r, cfg.difficultyTipStep), 0),
        extraMul: c.usual ? (c.peeked ? this.theme.shift.regulars?.peekTipMul ?? 1 : this.theme.shift.regulars?.rememberedTipMul ?? 1) : 1,
      });
    } else {
      this.combo = 0;
    }
    const record: OrderRecord = {
      index: c.order.index,
      items: [...c.order.items],
      customerType: c.order.customerType,
      outcome,
      accuracy,
      tipCents,
      reaction: customerReaction(outcome, patienceLeft, cfg),
      timeMs: Math.round(c.elapsedMs),
      combo: this.combo,
    };
    if (c.usual) {
      record.usual = true;
      if (c.peeked) record.peeked = true;
      if (how === 'served' && !c.peeked) record.remembered = true;
    }
    c.record = record;
    c.phase = 'leaving';
    c.timerMs = LEAVE_MS;
    const at = this.records.findIndex((r) => (r.index ?? 0) > c.order.index);
    if (at < 0) this.records.push(record);
    else this.records.splice(at, 0, record);
    this.events.onDone?.(c, record);
  }
}
