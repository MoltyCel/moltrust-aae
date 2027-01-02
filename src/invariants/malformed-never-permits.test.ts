// Invariant: docs/invariants/malformed-never-permits.md
import * as fs from 'fs';
import * as path from 'path';
import { AAESchema, evaluate, isActive, isExpired, validate } from '../index';
import { DecisionSchema } from '../schema';
import type { AAE, EvaluationContext } from '../types';

const VALUES: unknown[] = [
  null, false, true, 0, 1, '', 'abc', '50', [], [null], ['abc'], {}, { start: null },
  // The right type and outside the schema.
  -1, 0.5, 14.5, 8, 25, 101, 1e9, 'CHE', [1, 8], [1, 1.5], [1, '1'], ['CH', 'CHE'], ['shop/*', null], ['item/*', 1],
  { start: -1, end: 16 }, { start: 14, end: 25 }, { start: 14.5, end: 16 }, { start: 14 }, { currency: 'USDC' },
];
const show = (v: unknown) => (v === undefined ? 'removed' : JSON.stringify(v));

// Every field of the schema, set so that CONTEXT is permitted.
const ENVELOPE = (): any => ({
  mandate: {
    purpose: ['commerce'], allowedActions: ['shop/*'], deniedActions: ['shop/admin'], resources: ['item/*'],
    delegation: { allowed: false, maxSubAgents: 0, maxDepth: 0, attenuationOnly: true },
  },
  constraints: {
    duration: { ttl: 3600, maxSessionDuration: 60, allowedDays: [1], allowedHours: { start: 14, end: 16 }, timezone: 'UTC' },
    limits: { autonomousThreshold: 100, stepUpThreshold: 500, approvalThreshold: 1000, maxTransactionsPerHour: 5, currency: 'USDC' },
    scope: { jurisdictions: ['CH'], counterpartyMinScore: 50 },
    obligations: { requireHumanApprovalAbove: 900, toolAllowlist: ['shop/*'] },
  },
  validity: {
    issuer: 'did:example:issuer', holderBinding: 'did:example:holder',
    issuedAt: '2026-01-01T00:00:00Z', expiresAt: '2999-01-01T00:00:00Z',
    revocationEndpoint: 'https://example.invalid/rev', signingAlgorithm: 'Ed25519',
    onChainAnchor: { chain: 'base', block: 1, txHash: '0x1' },
  },
});
const CONTEXT = {
  action: 'shop/buy', resource: 'item/1', amount: 50, currency: 'USDC', jurisdiction: 'CH',
  counterpartyScore: 60, timestamp: '2027-01-04T14:30:00Z',
};
const PERMITTED = { allowed: true, reason: 'permitted' };
const ask = (aae: unknown, ctx: unknown) => evaluate(aae as AAE, ctx as EvaluationContext);

type Path = (string | number)[];
function paths(node: any, at: Path = []): Path[] {
  if (typeof node !== 'object' || node === null) return [];
  return Object.keys(node).flatMap((k) => {
    const p = [...at, Array.isArray(node) ? Number(k) : k];
    return [p, ...paths(node[k], p)];
  });
}
function put(at: Path, value: unknown) {
  const root = ENVELOPE();
  const parent = at.slice(0, -1).reduce((o, k) => o[k], root);
  const key = at[at.length - 1];
  if (value === undefined && !Array.isArray(parent)) delete parent[key];
  else parent[key] = value;
  return root;
}

const doc = fs.readFileSync(path.resolve(__dirname, '../../docs/invariants/malformed-never-permits.md'), 'utf8');
const EXEMPT = [...doc.matchAll(/^\| ((?:mandate|constraints|validity)\.[\w.]+) \| (.+) \|$/gm)].map((m) => m[1]);
const isExempt = (at: PropertyKey[]) => EXEMPT.some((e) => `${at.join('.')}.`.startsWith(`${e}.`));
// The order of the thresholds is the one refinement on `limits`, and exempt.
const isOrder = (i: { code: string; path: PropertyKey[] }) => i.code === 'custom' && i.path.join('.') === 'constraints.limits';
// An empty `duration` is refused for its missing `ttl` alone, which is exempt.
const refused = (aae: unknown) =>
  (AAESchema.safeParse(aae).error?.issues ?? []).some((i) => !isExempt(i.path) && !isOrder(i));

describe('the starting point', () => {
  test('is valid and permitted', () => {
    expect(validate(ENVELOPE())).toEqual({ valid: true, errors: [] });
    expect(ask(ENVELOPE(), CONTEXT)).toEqual(PERMITTED);
  });
  const plain = (schema: any): any =>
    typeof schema.unwrap === 'function' && !schema.element ? plain(schema.unwrap()) : schema;
  const leavesOf = (schema: any, at = ''): [string, unknown][] => {
    const inner = plain(schema);
    return inner.shape
      ? Object.entries(inner.shape).flatMap(([k, s]) => leavesOf(s, at ? `${at}.${k}` : k))
      : [[at, inner]];
  };
  test('rule 4: evaluate() checks with the fields of AAESchema, all that are not exempt', () => {
    const all = new Map(leavesOf(AAESchema));
    const decision = new Map(leavesOf(DecisionSchema));
    const read = [...all.keys()].filter((f) => !f.startsWith('validity.') && !isExempt(f.split('.')));
    expect([...decision.keys()].sort()).toEqual(read.sort());
    // `allowedActions` alone has a schema of its own: an empty list keeps its reason.
    expect([...decision].filter(([f, s]) => s !== all.get(f)).map(([f]) => f)).toEqual(['mandate.allowedActions']);
  });
  test('rule 4: names every field of the schema', () => {
    const schema = leavesOf(AAESchema).map(([f]) => f).sort();
    const leaves = paths(ENVELOPE()).filter((p) => !p.some((k) => typeof k === 'number')).map((p) => p.join('.'));
    expect(schema).toContain('constraints.duration.allowedHours.start');
    expect(schema.filter((f) => !leaves.includes(f))).toEqual([]);
    expect(EXEMPT).toHaveLength(11);
    expect(EXEMPT.filter((e) => !leaves.includes(e))).toEqual([]);
  });
});

describe('rule 1 and 3: the envelope', () => {
  const all = paths(ENVELOPE()).map((p) => [p.join('.'), p] as [string, Path]);
  test.each(all)('%s', (_name, at) => {
    const wrong: string[] = [];
    for (const value of [undefined, ...VALUES]) {
      const aae = put(at, value);
      const must = refused(aae) && !isExempt(at);
      // A value outside the schema denies whatever is asked, step-up and approval included.
      // A field that is left out denies once the context asks for it.
      const contexts = [CONTEXT, { ...CONTEXT, currency: undefined }, { ...CONTEXT, amount: 950 }, { action: 'shop/buy' }];
      contexts.forEach((ctx, i) => {
        const r = ask(aae, ctx);
        expect(typeof r.allowed).toBe('boolean');
        if (r.allowed && must && (value !== undefined || i < 3)) wrong.push(`${show(value)} in context ${i}: ${r.reason}`);
      });
    }
    expect(wrong).toEqual([]);
  });
  test.each([undefined, ...VALUES].map((v) => [show(v), v]))('the whole envelope as %s', (_name, v) =>
    expect(ask(v, CONTEXT)).toEqual({ allowed: false, reason: 'invalid_envelope' }));
});

describe('rule 2 and 3: the context', () => {
  test.each(Object.keys(CONTEXT))('%s', (field) => {
    const allowed = VALUES.filter((v) => ask(ENVELOPE(), { ...CONTEXT, [field]: v }).allowed);
    const numbers: Record<string, unknown[]> = { amount: [0, 1, 0.5, 14.5, 8, 25, 101, 1e9] };
    expect(allowed).toEqual(numbers[field] ?? []);
  });
  test.each([undefined, null, '', 0, [], {}].map((v) => [show(v), v]))('action %s against *', (_name, action) => {
    const aae = ENVELOPE();
    aae.mandate.allowedActions = ['*', '**', ''];
    expect(ask(aae, { ...CONTEXT, action })).toEqual({ allowed: false, reason: 'invalid_action' });
  });
  test.each([undefined, null, 'abc'].map((v) => [show(v), v]))('the whole context as %s', (_name, v) =>
    expect(ask(ENVELOPE(), v)).toEqual({ allowed: false, reason: 'invalid_action' }));
  test.each([-1, 101, 1e9])('a score of %p is none', (counterpartyScore) =>
    expect(ask(ENVELOPE(), { ...CONTEXT, counterpartyScore })).toEqual({ allowed: false, reason: 'invalid_counterparty_score' }));
});

describe('the validity period', () => {
  // Without an offset Date reads the string in the timezone of the host.
  test.each([...VALUES, undefined, '2026-01-01T00:00:00', '2026-01-01', '2026-02-31T00:00:00Z'].map((v) => [show(v), v]))(
    '%s', (_name, v) => {
      expect(isActive(put(['validity', 'issuedAt'], v))).toBe(false);
      expect(isActive(put(['validity', 'expiresAt'], v))).toBe(false);
      expect(isExpired(put(['validity', 'expiresAt'], v))).toBe(true);
    });
  test.each(['2026-01-01T00:00:00.123456+00:00', '2026-01-01T02:00:00+02:00', '2026-01-01T00:00Z'])(
    '%s is read by isActive() and accepted by validate()', (v) => {
      const aae = put(['validity', 'issuedAt'], v);
      expect([isActive(aae), validate(aae).valid]).toEqual([true, true]);
    });
  test('the order is that of the instants', () => {
    const aae = ENVELOPE();
    Object.assign(aae.validity, { issuedAt: '2027-01-01T01:00:00+02:00', expiresAt: '2027-01-01T00:00:00Z' });
    expect(validate(aae).valid).toBe(true);
    Object.assign(aae.validity, { issuedAt: '2027-01-01T01:00:00-02:00', expiresAt: '2027-01-01T02:00:00Z' });
    expect(validate(aae).valid).toBe(false);
  });
});

describe('what stays as it was', () => {
  const same = (change: (a: any) => void, ctx: object = CONTEXT) => {
    const aae = ENVELOPE();
    change(aae);
    return ask(aae, ctx);
  };
  test('fields that are absent are not checked', () => {
    expect(same((a) => {
      a.mandate = { allowedActions: ['shop/*'] };
      a.constraints = { duration: {}, limits: a.constraints.limits };
    })).toEqual(PERMITTED);
  });
  test('an envelope without limits answers as long as no amount is asked', () => {
    expect(same((a) => { delete a.constraints.limits; }, { ...CONTEXT, amount: undefined })).toEqual(PERMITTED);
    expect(same((a) => { delete a.constraints.limits; }).reason).toBe('invalid_limits');
  });
  test.each([[100, 1000, 500], [100, 50, 1000], [500, 500, 100]])(
    'thresholds %p, %p, %p out of order: each one holds', (autonomousThreshold, stepUpThreshold, approvalThreshold) => {
      const limits = { autonomousThreshold, stepUpThreshold, approvalThreshold, currency: 'USDC' };
      const ask = (amount: number) => same((a) => { a.constraints = { duration: {}, limits }; }, { ...CONTEXT, amount });
      const lower = Math.min(autonomousThreshold, approvalThreshold);
      expect(ask(lower)).toEqual(PERMITTED);
      expect(ask(lower + 1).reason).not.toBe('permitted');
      expect(ask(approvalThreshold + 1)).toMatchObject({ requiresHumanApproval: true });
    });
  test('an empty list of jurisdictions or tools is no limit', () => {
    expect(same((a) => { a.constraints.scope.jurisdictions = []; a.constraints.obligations.toolAllowlist = []; })).toEqual(PERMITTED);
  });
  test('a window that ends at 24 includes the last hour, for validate() too', () => {
    const late = (a: any) => { a.constraints.duration.allowedHours = { start: 14, end: 24 }; };
    const aae = ENVELOPE();
    late(aae);
    expect(validate(aae)).toEqual({ valid: true, errors: [] });
    expect(same(late, { ...CONTEXT, timestamp: '2027-01-04T23:59:59Z' })).toEqual(PERMITTED);
    expect(same(late, { ...CONTEXT, timestamp: '2027-01-04T13:59:59Z' }).reason).toBe('outside_allowed_hours');
  });
  test('a context value the envelope does not limit is not read', () => {
    expect(same((a) => { delete a.mandate.resources; delete a.constraints.scope; },
      { ...CONTEXT, resource: null, jurisdiction: null, counterpartyScore: null })).toEqual(PERMITTED);
  });
});
