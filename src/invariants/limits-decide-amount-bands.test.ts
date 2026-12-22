// Invariant: docs/invariants/limits-decide-amount-bands.md
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, validate, defaultAAE } from '../index';
import type { AAE, EvaluationResult } from '../types';

const ROOT = path.resolve(__dirname, '..', '..');
const DOC = fs.readFileSync(path.join(ROOT, 'docs/invariants/limits-decide-amount-bands.md'), 'utf8');
const TYPES = fs.readFileSync(path.join(ROOT, 'src/types.ts'), 'utf8');
const EVAL = fs.readFileSync(path.join(ROOT, 'src/evaluate.ts'), 'utf8');

function numericLimitFields(): string[] {
  const body = TYPES.match(/export interface Limits \{([\s\S]*?)\}/);
  if (!body) throw new Error('interface Limits not found in src/types.ts');
  return [...body[1].matchAll(/^\s*(\w+)\??:\s*number\s*;/gm)].map(m => m[1]);
}

function exemptRows(): Map<string, string> {
  const section = DOC.split('## Exempt fields')[1]?.split('\n## ')[0] ?? '';
  const rows = new Map<string, string>();
  for (const line of section.split('\n')) {
    const cells = line.split('|').map(c => c.trim());
    if (cells.length < 5 || cells[1] === 'field' || /^-+$/.test(cells[1])) continue;
    rows.set(cells[1], cells[2]);
  }
  return rows;
}

// Code only, comments stripped, so a field named in a comment does not count as read.
const EVAL_CODE = EVAL.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const readsField = (f: string) => new RegExp(`\\blimits\\.${f}\\b`).test(EVAL_CODE);

describe('rule 2: every numeric limit is read by evaluate() or exempt', () => {
  const fields = numericLimitFields();
  const exempt = exemptRows();

  test('Limits has the threshold fields', () => {
    expect(fields).toEqual(expect.arrayContaining(['autonomousThreshold', 'stepUpThreshold', 'approvalThreshold']));
  });
  test.each(fields)('%s is read or exempt', (f) => {
    expect(readsField(f) || exempt.get(f) === 'exempt').toBe(true);
  });
  test('exempt rows name existing fields that evaluate() does not read', () => {
    expect(exempt.size).toBeGreaterThan(0);
    for (const [f, status] of exempt) {
      expect(status).toBe('exempt');
      expect(fields).toContain(f);
      expect(readsField(f)).toBe(false);
    }
  });
});

// Deterministic generator (mulberry32) so a failure is reproducible.
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Band = 'auto' | 'stepup' | 'human';
const RANK: Record<Band, number> = { auto: 0, stepup: 1, human: 2 };

function band(r: EvaluationResult): Band {
  expect(r.allowed).toBe(true);
  if (r.requiresHumanApproval) { expect(r.reason).toBe('allowed_pending_human_approval'); return 'human'; }
  if (r.requiresStepUp) { expect(r.reason).toBe('allowed_with_step_up'); return 'stepup'; }
  expect(r).toEqual({ allowed: true, reason: 'permitted' });
  return 'auto';
}

function want(a: number, h: number, amount: number, above?: number): Band {
  if (amount > h || (above !== undefined && amount > above)) return 'human';
  if (amount > a) return 'stepup';
  return 'auto';
}

describe('rule 1: amount bands follow the limits', () => {
  const next = rng(20261221);
  const int = (n: number) => Math.floor(next() * n);
  const base = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');

  test('generated envelopes, thresholds and the value above each', () => {
    let cases = 0;
    for (let i = 0; i < 400; i++) {
      const t = [int(20000), int(20000), int(20000)].sort((x, y) => x - y);
      if (i % 7 === 0) t[1] = t[0];
      if (i % 11 === 0) t[2] = t[1];
      const [a, s, h] = t;
      const aae: AAE = JSON.parse(JSON.stringify(base));
      aae.constraints.limits = { autonomousThreshold: a, stepUpThreshold: s, approvalThreshold: h, currency: 'USDC' };
      const above = i % 5 === 0 ? int(25000) : undefined;
      if (above !== undefined) aae.constraints.obligations = { requireHumanApprovalAbove: above };
      expect(validate(aae).valid).toBe(true);

      const amounts = [0, a, a + 1, a + 0.01, s, s + 1, h, h + 1, int(30000), int(30000)];
      if (above !== undefined) amounts.push(above, above + 1);
      let last: Band = 'auto';
      for (const amount of [...new Set(amounts)].filter(x => x >= 0).sort((x, y) => x - y)) {
        const got = band(evaluate(aae, { action: 'payment', amount }));
        expect({ limits: [a, s, h], above, amount, got }).toEqual({ limits: [a, s, h], above, amount, got: want(a, h, amount, above) });
        expect(RANK[got]).toBeGreaterThanOrEqual(RANK[last]);
        last = got;
        cases++;
      }
    }
    expect(cases).toBeGreaterThan(3000);
  });
});
