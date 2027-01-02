import { evaluate, validate, defaultAAE } from './index';
import type { AAE, Duration } from './types';

function envelope(duration: Partial<Duration>): AAE {
  const aae = defaultAAE('did:moltrust:issuer', 'did:moltrust:holder', 'https://example.invalid/rev');
  aae.constraints.duration = { ttl: 3600, ...duration };
  return aae;
}
const at = (duration: Partial<Duration>, timestamp: string) =>
  evaluate(envelope(duration), { action: 'purchase', timestamp });

const hours = (start: number, end: number, timezone?: string) => ({ allowedHours: { start, end }, timezone });
const OUTSIDE_HOURS = { allowed: false, reason: 'outside_allowed_hours' };
const OUTSIDE_DAYS = { allowed: false, reason: 'outside_allowed_days' };
const PERMITTED = { allowed: true, reason: 'permitted' };

describe('allowedHours and allowedDays are read in duration.timezone', () => {
  test.each([
    ['the reported case: 04:00 in Honolulu', hours(14, 16, 'Pacific/Honolulu'), '2026-12-31T14:00:00Z', OUTSIDE_HOURS],
    ['14:00 in Honolulu', hours(14, 16, 'Pacific/Honolulu'), '2027-01-01T00:00:00Z', PERMITTED],
    ['16:00 in Honolulu, end is exclusive', hours(14, 16, 'Pacific/Honolulu'), '2027-01-01T02:00:00Z', OUTSIDE_HOURS],
    ['midnight in Tokyo is hour 0', hours(0, 1, 'Asia/Tokyo'), '2026-12-31T15:00:00Z', PERMITTED],
    ['09:15 in Kolkata, half-hour offset', hours(9, 10, 'Asia/Kolkata'), '2026-12-31T03:45:00Z', PERMITTED],
    ['08:30 in Zurich in winter', hours(8, 9, 'Europe/Zurich'), '2026-12-31T07:30:00Z', PERMITTED],
    ['08:30 in Zurich in summer', hours(8, 9, 'Europe/Zurich'), '2026-07-01T06:30:00Z', PERMITTED],
    ['01:30 in New York, before the clock goes forward', hours(1, 2, 'America/New_York'), '2026-03-08T06:30:00Z', PERMITTED],
    ['03:30 an hour later, 02:30 does not exist', hours(2, 3, 'America/New_York'), '2026-03-08T07:30:00Z', OUTSIDE_HOURS],
    ['01:30 in New York, first time in autumn', hours(1, 2, 'America/New_York'), '2026-11-01T05:30:00Z', PERMITTED],
    ['01:30 in New York, second time', hours(1, 2, 'America/New_York'), '2026-11-01T06:30:00Z', PERMITTED],
    ['12:45 in Chatham, 45-minute offset', hours(12, 13, 'Pacific/Chatham'), '2026-07-01T00:00:00Z', PERMITTED],
    ['11:00 on Lord Howe, half-hour daylight saving', hours(11, 12, 'Australia/Lord_Howe'), '2026-12-31T00:00:00Z', PERMITTED],
    ['a leap day', { allowedDays: [2], timezone: 'UTC' }, '2028-02-29T12:00:00Z', PERMITTED],
    ['an offset in the timestamp', hours(14, 16, 'Pacific/Honolulu'), '2027-01-01T09:00:00+09:00', PERMITTED],
    ['Saturday in Tokyo, Friday in UTC', { allowedDays: [6], timezone: 'Asia/Tokyo' }, '2027-01-01T16:00:00Z', PERMITTED],
    ['the same against Friday', { allowedDays: [5], timezone: 'Asia/Tokyo' }, '2027-01-01T16:00:00Z', OUTSIDE_DAYS],
    ['Sunday in Honolulu is 7', { allowedDays: [7], timezone: 'Pacific/Honolulu' }, '2027-01-04T09:00:00Z', PERMITTED],
  ])('%s', (_name, duration, timestamp, want) => {
    expect(at(duration, timestamp)).toEqual(want);
  });
});

describe('a window that cannot be placed in time denies', () => {
  test.each([undefined, '', 'Mars/Olympus', '+02:00'])('timezone %p', (timezone) => {
    expect(at(hours(0, 23, timezone), '2026-12-31T12:00:00Z')).toEqual({ allowed: false, reason: 'invalid_timezone' });
    expect(validate(envelope(hours(0, 23, timezone))).valid).toBe(false);
  });
  // Without an offset, Date reads the string in the zone of the host.
  // Date rolls a day that does not exist into the next month. A date alone names no hour.
  test.each([
    'not-a-date', '', '2026-12-31T12:00:00', '2026-13-01T12:00:00Z', '2027-01-01',
    '2026-02-29T12:00:00Z', '2026-02-31T12:00:00Z', '2026-04-31T12:00:00+02:00', '2026-12-31T24:00:00Z',
    '2026-12-31T12:00:00Z\n', '2026-12-31T12:00:00+25:00', '2026-12-31T12:00:00-99:00', '2026-12-31T12:00:60Z',
    1735689600000, true, {}, ['2026-12-31T12:00:00Z'], Symbol('now'), null,
  ])('timestamp %p', (timestamp) => {
    expect(at(hours(0, 23, 'UTC'), timestamp as string)).toEqual({ allowed: false, reason: 'invalid_timestamp' });
  });
  test('without a window neither is read', () => {
    expect(at({ timezone: 'Mars/Olympus' }, 'not-a-date')).toEqual(PERMITTED);
    expect(validate(envelope({ timezone: 'Mars/Olympus' })).valid).toBe(true);
  });
  test('without ctx.timestamp the current time counts', () => {
    expect(evaluate(envelope({ allowedDays: [1, 2, 3, 4, 5, 6, 7], timezone: 'Asia/Tokyo' }), { action: 'purchase' }))
      .toEqual(PERMITTED);
  });
});
