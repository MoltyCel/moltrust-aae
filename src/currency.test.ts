import { evaluate, defaultAAE } from './index';
import type { Currency } from './types';

const ask = (amount?: number, currency?: string) => {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
  aae.constraints.limits = { autonomousThreshold: 100, stepUpThreshold: 100, approvalThreshold: 1000, currency: 'USDC' };
  return evaluate(aae, { action: 'purchase', amount, currency: currency as Currency });
};
const MISMATCH = { allowed: false, reason: 'currency_mismatch' };
const PERMITTED = { allowed: true, reason: 'permitted' };

describe('an amount is compared with limits in its own currency only', () => {
  test.each([0, 90, 500, 5000])('%p EUR against limits in USDC', (amount) => expect(ask(amount, 'EUR')).toEqual(MISMATCH));
  test.each(['usdc', '', 'XXX'])('currency %p', (currency) => expect(ask(90, currency)).toEqual(MISMATCH));
  test('the currency of the limits', () => expect(ask(90, 'USDC')).toEqual(PERMITTED));
  // Callers up to 1.1.2 state no currency; the amount counts as one in limits.currency.
  test('no currency', () => expect(ask(90)).toEqual(PERMITTED));
  test('a currency without an amount', () => expect(ask(undefined, 'EUR')).toEqual(PERMITTED));
});
