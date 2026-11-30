import { describe, expect, it } from 'vitest';
import { bandCandidate, chooseRecipient, closeness, type ServeCandidate } from '../src/engine/core/assign';
import { make, OPTS, recipe } from './helpers';

const cand = (customer: number, id: string, patienceLeft: number, item = 0): ServeCandidate => ({
  customer, item, recipe: recipe(id), patienceLeft,
});

describe('chooseRecipient', () => {
  it('nobody waiting → null', () => {
    expect(chooseRecipient(make('tazzina', ['espresso', 25]), [], OPTS)).toBeNull();
  });
  it('the right order wins over a more urgent wrong one', () => {
    const c = chooseRecipient(make('tazzina', ['espresso', 25]), [cand(0, 'cappuccino', 0.1), cand(1, 'caffe', 0.9)], OPTS)!;
    expect(c.candidate.customer).toBe(1);
    expect(c.evaluation.outcome).toBe('perfect');
  });
  it('same drink for two customers → the one with less patience left', () => {
    const c = chooseRecipient(make('tazzina', ['espresso', 25]), [cand(0, 'caffe', 0.8), cand(1, 'caffe', 0.3), cand(2, 'caffe', 0.5)], OPTS)!;
    expect(c.candidate.customer).toBe(1);
  });
  it('a perfect match beats an acceptable one, even if less urgent', () => {
    // 25 ml espresso + 25 ml milk: acceptable macchiato (target 15 ± 6, acceptable up to 27).
    const drink = make('tazzina', ['espresso', 25], ['milk', 25]);
    const twoMacchiato = { ...recipe('macchiato'), id: 'big', steps: [recipe('macchiato').steps[0], { ingredient: 'milk', target: 25, tolerance: 6 }] };
    const c = chooseRecipient(drink, [cand(0, 'macchiato', 0.1), { customer: 1, item: 0, recipe: twoMacchiato, patienceLeft: 0.9 }], OPTS)!;
    expect(c.candidate.customer).toBe(1);
  });
  it('a wrong drink goes to the closest order (container first, then ingredients)', () => {
    const halfCappuccino = make('tazza_grande', ['espresso', 25], ['milk', 20]);
    const c = chooseRecipient(halfCappuccino, [cand(0, 'caffe', 0.1), cand(1, 'cappuccino', 0.9), cand(2, 'macchiato', 0.2)], OPTS)!;
    expect(c.candidate.customer).toBe(1);
    expect(c.evaluation.outcome).toBe('wrong');
    // Wrong container for everybody: the ingredients decide (espresso + milk → macchiato, not caffè).
    const glass = make('vetro', ['espresso', 25], ['milk', 15]);
    expect(chooseRecipient(glass, [cand(0, 'caffe', 0.1), cand(2, 'macchiato', 0.9)], OPTS)!.candidate.customer).toBe(2);
  });
  it('closeness scores', () => {
    expect(closeness(recipe('caffe'), make('tazzina', ['espresso', 25]))).toBe(3);
    expect(closeness(recipe('macchiato'), make('tazzina', ['espresso', 25]))).toBe(2.5);
    expect(closeness(recipe('cappuccino'), make('tazzina'))).toBe(0);
  });
});

describe('bandCandidate', () => {
  const cands = [cand(0, 'macchiato', 0.5), cand(1, 'caffe', 0.2), cand(2, 'cappuccino', 0.1)];
  it('no container → no band', () => {
    expect(bandCandidate(make(null), cands)).toBeNull();
  });
  it('orders in the chosen container, most urgent first', () => {
    expect(bandCandidate(make('tazzina'), cands)?.customer).toBe(1);
    expect(bandCandidate(make('tazza_grande'), cands)?.customer).toBe(2);
    expect(bandCandidate(make('vetro'), cands)).toBeNull();
  });
  it('skips orders that do not use what is already in the cup', () => {
    expect(bandCandidate(make('tazzina', ['espresso', 25], ['milk', 5]), cands)?.customer).toBe(0);
  });
  it('the focused customer comes first', () => {
    expect(bandCandidate(make('tazzina'), cands, 0)?.customer).toBe(0);
    expect(bandCandidate(make('tazza_grande'), cands, 0)?.customer).toBe(2); // focused order does not fit
  });
});
