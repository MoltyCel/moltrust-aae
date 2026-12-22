// Amounts between autonomousThreshold and stepUpThreshold must not come back as
// plain "permitted". Reported 2026-12-21 against 1.0.0/1.1.0: defaultAAE() ships
// 100/1000/10000, and evaluate() answered {"allowed":true,"reason":"permitted"}
// for 101..1000 because it never read autonomousThreshold.
import { evaluate, defaultAAE } from './index';
import type { AAE } from './types';

function withLimits(a: number, s: number, h: number): AAE {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
  aae.constraints.limits = { autonomousThreshold: a, stepUpThreshold: s, approvalThreshold: h, currency: 'USDC' };
  return aae;
}

describe('amount bands of defaultAAE (100/1000/10000)', () => {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');

  test.each([0, 1, 100])('%p is autonomous', (amount) => {
    expect(evaluate(aae, { action: 'payment', amount })).toEqual({ allowed: true, reason: 'permitted' });
  });

  test.each([101, 500, 1000, 1001, 10000])('%p requires step-up', (amount) => {
    const r = evaluate(aae, { action: 'payment', amount });
    expect(r.allowed).toBe(true);
    expect(r.requiresStepUp).toBe(true);
    expect(r.requiresHumanApproval).toBeUndefined();
    expect(r.reason).toBe('allowed_with_step_up');
  });

  test.each([10001, 1e9])('%p requires human approval', (amount) => {
    const r = evaluate(aae, { action: 'payment', amount });
    expect(r.allowed).toBe(true);
    expect(r.requiresHumanApproval).toBe(true);
  });
});

describe('amount bands of a request-body envelope (10/100/1000)', () => {
  const aae = withLimits(10, 100, 1000);
  test.each([11, 50, 100])('%p requires step-up', (amount) => {
    expect(evaluate(aae, { action: 'payment', amount }).requiresStepUp).toBe(true);
  });
  test('10 is autonomous', () => {
    expect(evaluate(aae, { action: 'payment', amount: 10 })).toEqual({ allowed: true, reason: 'permitted' });
  });
});

describe('autonomousThreshold 0 means every positive amount needs step-up', () => {
  const aae = withLimits(0, 0, 1000);
  test('0 is autonomous, 0.01 is not', () => {
    expect(evaluate(aae, { action: 'payment', amount: 0 }).requiresStepUp).toBeUndefined();
    expect(evaluate(aae, { action: 'payment', amount: 0.01 }).requiresStepUp).toBe(true);
  });
});
