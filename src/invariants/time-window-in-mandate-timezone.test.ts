// Invariant: docs/invariants/time-window-in-mandate-timezone.md
import * as fs from 'fs';
import * as path from 'path';
import { evaluate, validate, defaultAAE } from '../index';

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'src');
const DOC = fs.readFileSync(path.join(ROOT, 'docs/invariants/time-window-in-mandate-timezone.md'), 'utf8');
const TYPES = fs.readFileSync(path.join(SRC, 'types.ts'), 'utf8');

// Comments stripped, so a name in a comment does not count.
const code = (file: string) => fs.readFileSync(path.join(SRC, file), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

describe('rule 1: the verdict follows duration.timezone', () => {
  // Zones without daylight saving time, offset in minutes.
  const ZONES: [string, number][] = [
    ['Pacific/Honolulu', -600], ['America/Bogota', -300], ['UTC', 0],
    ['Asia/Kolkata', 330], ['Asia/Tokyo', 540], ['Pacific/Kiritimati', 840],
  ];

  test.each(ZONES)('%s, every hour of eight days', (timezone, offset) => {
    const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
    const first = Date.UTC(2026, 11, 28);
    for (let h = 0; h < 8 * 24; h++) {
      const instant = new Date(first + h * 3600e3);
      const local = new Date(instant.getTime() + offset * 60e3);
      const hour = local.getUTCHours();
      const day = local.getUTCDay() || 7;
      const start = h % 23;
      const end = Math.min(start + 1 + (h % 9), 23);
      const allowedDays = [1 + (h % 7), 1 + ((h + 2) % 7), 1 + ((h + 3) % 7)];
      const ask = (fields: object) => {
        aae.constraints.duration = { ttl: 3600, timezone, ...fields };
        expect(validate(aae).valid).toBe(true);
        return evaluate(aae, { action: 'payment', timestamp: instant.toISOString() }).allowed;
      };
      const inHours = hour >= start && hour < end;
      const inDays = allowedDays.includes(day);
      const window = { allowedHours: { start, end }, allowedDays };
      expect({ instant, window, got: [ask({ allowedHours: window.allowedHours }), ask({ allowedDays }), ask(window)] })
        .toEqual({ instant, window, got: [inHours, inDays, inHours && inDays] });
    }
  });
});

describe('rule 2: no source file reads the clock of the host', () => {
  const HOST_CLOCK = /\.(get(Hours|Day|Date|Month|FullYear|Year|Minutes|Seconds|Milliseconds|TimezoneOffset)|to(Locale|Date|Time)\w*String|toString)\(|DateTimeFormat\((?![^)]*\btimeZone:)/;
  const files = (fs.readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

  test('the source files are found', () => expect(files).toContain('evaluate.ts'));
  test.each(files)('%s', (file) => {
    expect(code(file).match(HOST_CLOCK)).toBeNull();
  });
});

describe('rule 3: every field of Duration is read by evaluate() or exempt', () => {
  const body = TYPES.match(/export interface Duration \{([\s\S]*?)\n\}/)![1];
  const fields = [...body.matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1]);
  const exempt = [...DOC.split('## Exempt fields')[1].split('\n## ')[0].matchAll(/^\| (\w+) \| exempt \| \S/gm)].map((m) => m[1]);
  const read = (f: string) => new RegExp(`\\bduration\\.${f}\\b`).test(code('evaluate.ts'));

  test('the fields are found', () => {
    expect(fields).toEqual(expect.arrayContaining(['ttl', 'allowedDays', 'allowedHours', 'timezone']));
  });
  test.each(fields)('%s is read, or exempt and not read', (f) => {
    expect(read(f)).toBe(!exempt.includes(f));
  });
  test('exempt rows name existing fields', () => {
    expect(exempt.length).toBeGreaterThan(0);
    expect(fields).toEqual(expect.arrayContaining(exempt));
  });
});
