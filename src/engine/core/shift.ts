// A shift: the plan of customers (generated up front from a seed) and the state machine
// that runs it in real time. No Phaser here: the scene calls tick() and listens to events.

import { evaluateDrink } from './evaluate';
import { pick, weightedPick, type Rng } from './rng';
import { computeTip, customerReaction } from './scoring';
import type {
  CustomerOrder, CustomerTypeDef, EvaluationResult, OrderRecord, PreparedDrink, RecipeDef, ThemeDefinition,
} from './types';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** How much a recipe of a given difficulty is favoured at shift progress p (0..1): easy first, hard later. */
export function difficultyWeight(difficulty: number, p: number): number {
  return Math.max(0.15, 1 + (p - 0.5) * (difficulty - 2) * 1.2);
}

/** The whole shift, decided before the first customer walks in. Same rng seed → same plan. */
export function generateShiftPlan(theme: ThemeDefinition, rng: Rng): CustomerOrder[] {
  const { shift } = theme;
  const pool = shift.recipePool
    .map((id) => theme.recipes.find((r) => r.id === id))
    .filter((r): r is RecipeDef => !!r);
  if (pool.length === 0) throw new Error('Shift recipe pool is empty');
  const plan: CustomerOrder[] = [];
  for (let i = 0; i < shift.customers; i++) {
    const p = shift.customers > 1 ? i / (shift.customers - 1) : 0;
    const customer = pick(rng, theme.customers);
    const recipe = weightedPick(rng, pool, (r) => recipeWeight(customer, r) * difficultyWeight(r.difficulty, p));
    plan.push({
      index: i,
      customerType: customer.id,
      recipe: recipe.id,
      patienceSec: round1(lerp(shift.patienceSec.start, shift.patienceSec.end, p) * customer.patienceMul),
      arrivalDelaySec: i === 0 ? 0.5 : round1(lerp(shift.arrivalGapSec.start, shift.arrivalGapSec.end, p)),
    });
  }
  return plan;
}

function recipeWeight(customer: CustomerTypeDef, recipe: RecipeDef): number {
  if (!customer.recipeWeights) return 1;
  return customer.recipeWeights[recipe.id] ?? 0.25;
}

export type ShiftPhase = 'gap' | 'arriving' | 'ordering' | 'leaving' | 'done';

export interface ShiftEvents {
  onArrive?(order: CustomerOrder): void;
  onOrder?(order: CustomerOrder): void;
  onServed?(order: CustomerOrder, record: OrderRecord, evaluation: EvaluationResult): void;
  onTimeout?(order: CustomerOrder, record: OrderRecord): void;
  onLeft?(order: CustomerOrder): void;
  onEnd?(records: OrderRecord[]): void;
}

export const ARRIVE_MS = 650;
export const LEAVE_MS = 1300;

export class ShiftController {
  phase: ShiftPhase = 'gap';
  index = 0;
  readonly records: OrderRecord[] = [];
  private timerMs: number;
  private patienceMs = 0;
  private patienceTotalMs = 1;
  private orderElapsedMs = 0;

  constructor(
    private readonly theme: ThemeDefinition,
    readonly plan: CustomerOrder[],
    private readonly events: ShiftEvents = {},
  ) {
    this.timerMs = (plan[0]?.arrivalDelaySec ?? 0) * 1000;
    if (plan.length === 0) this.phase = 'done';
  }

  get currentOrder(): CustomerOrder | null {
    return this.phase === 'done' ? null : this.plan[this.index] ?? null;
  }

  get currentRecipe(): RecipeDef | null {
    const o = this.currentOrder;
    return o ? this.theme.recipes.find((r) => r.id === o.recipe) ?? null : null;
  }

  get currentCustomer(): CustomerTypeDef | null {
    const o = this.currentOrder;
    return o ? this.theme.customers.find((c) => c.id === o.customerType) ?? null : null;
  }

  /** 0..1 patience left (1 while arriving). */
  get patienceLeft(): number {
    if (this.phase === 'arriving' || this.phase === 'gap') return 1;
    if (this.phase !== 'ordering') return 0;
    return Math.max(0, this.patienceMs / this.patienceTotalMs);
  }

  get canServe(): boolean {
    return this.phase === 'ordering';
  }

  tick(dtMs: number): void {
    if (this.phase === 'done') return;
    if (this.phase === 'ordering') {
      this.orderElapsedMs += dtMs;
      this.patienceMs -= dtMs;
      if (this.patienceMs <= 0) this.timeout();
      return;
    }
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const order = this.plan[this.index];
    if (this.phase === 'gap') {
      this.phase = 'arriving';
      this.timerMs = ARRIVE_MS;
      this.events.onArrive?.(order);
    } else if (this.phase === 'arriving') {
      this.phase = 'ordering';
      this.patienceTotalMs = order.patienceSec * 1000;
      this.patienceMs = this.patienceTotalMs;
      this.orderElapsedMs = 0;
      this.events.onOrder?.(order);
    } else if (this.phase === 'leaving') {
      this.events.onLeft?.(order);
      this.index++;
      if (this.index >= this.plan.length) {
        this.phase = 'done';
        this.events.onEnd?.(this.records);
      } else {
        this.phase = 'gap';
        this.timerMs = this.plan[this.index].arrivalDelaySec * 1000;
      }
    }
  }

  /** Serve the drink to the current customer. Returns null if nobody is waiting for an order. */
  serve(drink: PreparedDrink): { record: OrderRecord; evaluation: EvaluationResult } | null {
    const order = this.currentOrder;
    const recipe = this.currentRecipe;
    const customer = this.currentCustomer;
    if (!this.canServe || !order || !recipe || !customer) return null;
    const cfg = this.theme.scoring;
    const evaluation = evaluateDrink(recipe, drink, { acceptableFactor: cfg.acceptableFactor });
    const patienceLeft = this.patienceLeft;
    const record: OrderRecord = {
      recipe: recipe.id,
      customerType: customer.id,
      outcome: evaluation.outcome,
      accuracy: evaluation.accuracy,
      tipCents: computeTip({ outcome: evaluation.outcome, accuracy: evaluation.accuracy, patienceLeft, tipMul: customer.tipMul, cfg }),
      reaction: customerReaction(evaluation.outcome, patienceLeft, cfg),
      timeMs: Math.round(this.orderElapsedMs),
    };
    this.records.push(record);
    this.startLeaving();
    this.events.onServed?.(order, record, evaluation);
    return { record, evaluation };
  }

  private timeout(): void {
    const order = this.plan[this.index];
    const record: OrderRecord = {
      recipe: order.recipe,
      customerType: order.customerType,
      outcome: 'timeout',
      accuracy: 0,
      tipCents: 0,
      reaction: 'angry',
      timeMs: Math.round(this.orderElapsedMs),
    };
    this.records.push(record);
    this.startLeaving();
    this.events.onTimeout?.(order, record);
  }

  private startLeaving(): void {
    this.phase = 'leaving';
    this.timerMs = LEAVE_MS;
  }
}
