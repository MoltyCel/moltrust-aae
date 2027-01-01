# Invariant: the time window is read in the timezone of the mandate

Since 2027-01-01. Three rules for `constraints.duration`.

1. **Verdict.** `allowedHours` and `allowedDays` are compared with the hour and
   the ISO weekday that `ctx.timestamp` (or the current time) has in
   `duration.timezone`. The timezone of the host process has no influence. A
   window that cannot be placed in time denies: `invalid_timezone` for a
   missing or unknown IANA name, `invalid_timestamp` for a timestamp that is
   not an ISO 8601 date and time with `Z` or an offset (seconds optional), or
   names a day that does not exist.

2. **Host clock.** No source file calls a `Date` method that answers in the
   timezone of the host (`getHours`, `getDay`, `getDate`, `toLocaleString`, ...)
   or uses `Intl.DateTimeFormat` without `timeZone`.

3. **Fields.** Every field of `interface Duration` in `src/types.ts` is read in
   `src/evaluate.ts` as `duration.<field>`, or stands in the table below as
   `exempt` with a reason.

The test `src/invariants/time-window-in-mandate-timezone.test.ts` checks rule 1
with generated windows, instants and zones of different offsets, so at most one
of them can agree with the host, and compares with UTC arithmetic. It checks
rules 2 and 3 against the source.

## Exempt fields

| field | status | reason |
|---|---|---|
| ttl | exempt | The issuer derives `validity.expiresAt` from it, and `isActive()` checks that. |
| maxSessionDuration | exempt | `evaluate()` sees one action and no session start, so the caller has to measure. |

## Origin

On 2027-01-01 an external report showed that `evaluate()` compared the window
with `now.getHours()` and `now.getDay()`, the clock of the host, and never read
`duration.timezone`, although the schema requires it with either field. A
mandate for 14:00 to 16:00 in Honolulu was permitted at 04:00 there on a server
in UTC, and denied at 14:00. It is the second field of the schema without a
decision in the evaluator, after `autonomousThreshold`
(`limits-decide-amount-bands.md`), so rule 3 extends that check to `Duration`.
