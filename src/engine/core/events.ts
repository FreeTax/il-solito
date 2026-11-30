// One place where the game announces what happens, so audio, analytics or storage can react
// without touching the scenes:  gameEvents.on('drink:served', (e) => ...)

import type {
  CustomerOrder, EvaluationResult, GameMode, Id, OrderRecord, Reaction, ShiftSummary, SoundId,
} from './types';

export interface GameEventMap {
  'shift:start': { mode: GameMode; dateKey: string; plan: CustomerOrder[] };
  'customer:arrive': { order: CustomerOrder };
  'customer:order': { order: CustomerOrder };
  /** A customer reacts to the drink or leaves because they waited too long. */
  'customer:reaction': { order: CustomerOrder; reaction: Reaction; timeout: boolean };
  'customer:leave': { order: CustomerOrder };
  'container:select': { container: Id };
  /** A hold station started or stopped pouring (sound: the station's sound id, if any). */
  'pour:start': { station: Id; ingredient: Id; sound?: SoundId };
  'pour:stop': { station: Id; ingredient: Id; sound?: SoundId };
  /** A tap station added one unit. */
  'tap': { station: Id; ingredient: Id; sound?: SoundId };
  /** The drink went over the rim (fires once per drink). */
  'drink:overflow': { container: Id; ingredient: Id };
  'drink:trash': { container: Id | null };
  /** One item was handed to a customer (who may still wait for the rest of the order). */
  'drink:served': { order: CustomerOrder; recipe: Id; evaluation: EvaluationResult };
  /** A customer is done: everything served, a wrong drink, or out of patience (outcome 'timeout'). */
  'order:done': { order: CustomerOrder; record: OrderRecord };
  /** A streak of customers served without mistakes grew (combo ≥ 2). */
  'combo': { combo: number };
  'tip': { cents: number; totalCents: number };
  /** A customer left (served or not); records so far, e.g. to save progress. */
  'shift:progress': { mode: GameMode; dateKey: string; records: OrderRecord[] };
  'shift:end': { summary: ShiftSummary };
  /** Any button press in the UI (for a click sound). */
  'ui:click': Record<string, never>;
}

export type GameEventName = keyof GameEventMap;
type Handler<K extends GameEventName> = (payload: GameEventMap[K]) => void;

export class GameEvents {
  private handlers = new Map<GameEventName, Set<Handler<GameEventName>>>();

  /** Subscribes; returns a function that unsubscribes. */
  on<K extends GameEventName>(name: K, handler: Handler<K>): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(handler as Handler<GameEventName>);
    return () => set.delete(handler as Handler<GameEventName>);
  }

  /** Subscribes to every event (e.g. analytics). */
  onAny(handler: <K extends GameEventName>(name: K, payload: GameEventMap[K]) => void): () => void {
    this.anyHandlers.add(handler);
    return () => this.anyHandlers.delete(handler);
  }

  emit<K extends GameEventName>(name: K, payload: GameEventMap[K]): void {
    for (const h of this.handlers.get(name) ?? []) {
      try {
        (h as Handler<K>)(payload);
      } catch (err) {
        console.error(`gameEvents "${name}" handler failed`, err);
      }
    }
    for (const h of this.anyHandlers) {
      try {
        h(name, payload);
      } catch (err) {
        console.error('gameEvents any-handler failed', err);
      }
    }
  }

  private anyHandlers = new Set<<K extends GameEventName>(name: K, payload: GameEventMap[K]) => void>();
}

/** The game's event bus (one game per page). */
export const gameEvents = new GameEvents();
