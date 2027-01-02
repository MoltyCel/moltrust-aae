// Invariant: docs/invariants/numbers-decide-or-deny.md
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, defaultAAE } from '../index';
import type { Constraints, EvaluationContext } from '../types';

const NOT_NUMBERS: unknown[] = [NaN, Infinity, -Infinity, null, '', 'abc', '50', '$5000', true, {}, [], [50], new Date(0)];

// Any value in any place, so the types are left out on purpose.
function ask(change: (c: any) => void, ctx: Record<string, unknown>) {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
  aae.constraints.limits = { autonomousThreshold: 100, stepUpThreshold: 500, approvalThreshold: 1000, currency: 'USDC' };
  change(aae.constraints as Constraints);
  return evaluate(aae, { action: 'purchase', ...ctx } as unknown as EvaluationContext);
}
const same = () => {};
const PERMITTED = { allowed: true, reason: 'permitted' };
const denies = (reason: string) => ({ allowed: false, reason });

describe('rule 1: a context value that is not a number denies', () => {
  const CONTEXT: Record<string, (v: unknown) => void> = {
    amount: (v) => expect(ask(same, { amount: v })).toEqual(denies('invalid_amount')),
    counterpartyScore: (v) => expect(ask((c) => { c.scope = { counterpartyMinScore: 50 }; }, { counterpartyScore: v }))
      .toEqual(denies('invalid_counterparty_score')),
  };
  for (const [field, check] of Object.entries(CONTEXT)) {
    test.each(NOT_NUMBERS.map((v) => [v]))(`${field} %p`, (v) => check(v));
  }
  test.each([-5, -0.01, -Number.MAX_VALUE])('amount %p', (v) => CONTEXT.amount(v));

  test('rule 3: every numeric field of EvaluationContext has a case', () => {
    const types = fs.readFileSync(path.resolve(__dirname, '..', 'types.ts'), 'utf8');
    const body = types.match(/export interface EvaluationContext \{([\s\S]*?)\n\}/)![1];
    const fields = [...body.matchAll(/^\s*(\w+)\??:\s*number\s*;/gm)].map((m) => m[1]);
    expect(Object.keys(CONTEXT).sort()).toEqual(fields.sort());
  });
});

describe('rule 2: an envelope value that is not a number denies', () => {
  const values = [undefined, ...NOT_NUMBERS].map((v) => [v]);
  const reason = (v: unknown) => denies(v === undefined ? 'invalid_limits' : 'invalid_envelope');
  const at = '2027-01-04T20:30:00Z';
  test.each(values)('approvalThreshold %p', (v) =>
    expect(ask((c) => { c.limits.approvalThreshold = v; }, { amount: 50 })).toEqual(reason(v)));
  test.each(values)('autonomousThreshold %p', (v) =>
    expect(ask((c) => { c.limits.autonomousThreshold = v; }, { amount: 50 })).toEqual(reason(v)));
  test.each(NOT_NUMBERS.map((v) => [v]))('requireHumanApprovalAbove %p', (v) =>
    expect(ask((c) => { c.obligations = { requireHumanApprovalAbove: v }; }, { amount: 50 })).toEqual(denies('invalid_envelope')));
  test.each(NOT_NUMBERS.map((v) => [v]))('counterpartyMinScore %p', (v) =>
    expect(ask((c) => { c.scope = { counterpartyMinScore: v }; }, { counterpartyScore: 10 })).toEqual(denies('invalid_envelope')));
  test.each(values)('allowedHours.end %p', (v) =>
    expect(ask((c) => Object.assign(c.duration, { timezone: 'UTC', allowedHours: { start: 14, end: v } }), { timestamp: at }))
      .toEqual(denies('invalid_envelope')));
  test.each(values)('allowedHours.start %p', (v) =>
    expect(ask((c) => Object.assign(c.duration, { timezone: 'UTC', allowedHours: { start: v, end: 23 } }), { timestamp: at }))
      .toEqual(denies('invalid_envelope')));
});

describe('numbers still decide', () => {
  test.each([0, -0, 0.01, 50, 100])('amount %p', (amount) => expect(ask(same, { amount })).toEqual(PERMITTED));
  test('the largest amount needs a human', () =>
    expect(ask(same, { amount: Number.MAX_VALUE })).toMatchObject({ requiresHumanApproval: true }));
  test('no amount, no thresholds needed', () => expect(ask((c) => { c.limits = {}; }, {})).toEqual(PERMITTED));
  test('a score without a minimum is not read', () => expect(ask(same, { counterpartyScore: NaN })).toEqual(PERMITTED));
  test.each([[49, 'counterparty_score_below_minimum'], [50, 'permitted']])('score %p against 50', (counterpartyScore, reason) =>
    expect(ask((c) => { c.scope = { counterpartyMinScore: 50 }; }, { counterpartyScore }).reason).toBe(reason));
});
