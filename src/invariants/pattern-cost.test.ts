// Invariant: docs/invariants/pattern-cost.md
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, defaultAAE } from '../index';

const SRC = path.resolve(__dirname, '..');
// Asked through `resource`, because an empty action is refused before any pattern.
const ask = (pattern: string, resource: string) => {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
  aae.mandate.resources = [pattern];
  return evaluate(aae, { action: 'read', resource }).allowed;
};

describe('rule 1: no source file builds a regular expression from a value', () => {
  const files = (fs.readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  test('the source files are found', () => expect(files).toContain('evaluate.ts'));
  test.each(files)('%s', (f) => expect(fs.readFileSync(path.join(SRC, f), 'utf8')).not.toMatch(/\bRegExp\b|\.(match|matchAll|search)\(/));
});

describe('rule 2: the cost does not depend on the wildcards', () => {
  const timed = (pattern: string, action: string) => {
    const started = process.hrtime.bigint();
    expect(ask(pattern, action)).toBe(false);
    expect(Number(process.hrtime.bigint() - started) / 1e6).toBeLessThan(1000);
  };
  test.each(['**a', '*a'])('four times %p', (part) => timed(part.repeat(4) + 'b', 'a'.repeat(200)), 60_000);
});

describe('rule 3: what a pattern matches', () => {
  // The same by definition: try every split at a wildcard. Short inputs only.
  const reference = (p: string, v: string): boolean => {
    if (!p) return !v;
    const stars = p.startsWith('**') ? 2 : p.startsWith('*') ? 1 : 0;
    if (!stars) return p[0] === v[0] && reference(p.slice(1), v.slice(1));
    for (let i = 0; i <= v.length; i++) {
      if (stars === 1 && v.slice(0, i).includes('/')) return false;
      if (reference(p.slice(stars), v.slice(i))) return true;
    }
    return false;
  };
  test('generated patterns and actions', () => {
    let seed = 20270101;
    const next = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >> 8) % n;
    };
    const word = (parts: string[]) => Array.from({ length: next(6) }, () => parts[next(parts.length)]).join('');
    const matched = [0, 0];
    for (let i = 0; i < 20_000; i++) {
      const pattern = word(['a', 'b', '/', '*', '**', '.', '{', '\n']);
      const action = word(['a', 'b', '/', '.', '{', '\n']);
      const want = reference(pattern, action);
      matched[want ? 1 : 0]++;
      expect({ pattern, action, got: ask(pattern, action) }).toEqual({ pattern, action, got: want });
    }
    expect(Math.min(...matched)).toBeGreaterThan(500);
  });
});
