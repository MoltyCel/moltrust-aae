# Changelog

## 1.1.3

### Fixed

- `evaluate()` reads `duration.allowedHours` and `duration.allowedDays` in
  `duration.timezone`. Up to 1.1.2 it used the clock of the host process, so on
  a server in another timezone the window was shifted: actions outside the
  mandate's hours could be permitted, and actions inside them denied.
- `evaluate()` denies with `invalid_amount` when `ctx.amount` is not a finite
  number of at least 0, and with `invalid_counterparty_score` when the score
  is not a number from 0 to 100. `NaN`, text and negative amounts
  came back as `permitted`. An amount written as a string, such as `"50"`, is denied too.
- `evaluate()` denies with `invalid_envelope` when a field it reads holds a value
  that `validate()` refuses. It took `null`, `false`, `0` and `""` for an absent
  field, so `allowedHours: null` opened the window and `deniedActions: null`
  dropped the denials, and it did not check ranges, so an hour of -1 or a day 8
  still permitted. Other values made it throw. Envelopes that pass `validate()` are
  not affected. Thresholds out of order still get an answer, the stricter one decides.
- Fields that are left out stay optional until the context asks for them. With an
  amount, a missing `autonomousThreshold`, `approvalThreshold` or
  `limits.currency` denies with `invalid_limits`. It permitted before.
- An `action` that is empty or not a text denies with `invalid_action`.
- An empty `resource` or `jurisdiction` is compared with the envelope. It counted
  as absent and skipped the check.
- `isActive()` and `isExpired()` read `issuedAt` and `expiresAt` only as ISO 8601
  with `Z` or an offset. Anything else counts as not active and expired. `null`
  and `0` counted as 1970, a date without an offset was read in the timezone of
  the host.
- `evaluate()` denies an amount with `currency_mismatch` when `ctx.currency` is
  not `limits.currency`. It ignored the field, so 90 EUR passed a limit of 100
  USDC. Without `ctx.currency` the amount counts in `limits.currency`, as
  before.
- The time to match a pattern grows with pattern length times value length.
  Patterns with several wildcards could block the process for seconds on a
  value they do not match. `**` now also matches line breaks.

### Changed

- A window that cannot be placed in time denies. `evaluate()` returns
  `invalid_timezone` when the timezone is missing or not a known IANA name, and
  `invalid_timestamp` when `ctx.timestamp` is not an ISO 8601 date and time
  with `Z` or an offset, such as `2027-01-04T14:30:00Z`, or names a day that
  does not exist. Seconds are optional, a date alone is refused. Envelopes without a window ignore both fields, as before.
- `validate()` refuses an unknown timezone when `allowedHours` or `allowedDays`
  is set.
- `validate()` accepts `allowedHours.end: 24`, so a window can include the last hour
  of the day. `evaluate()` read it that way already.
- `validate()` accepts `issuedAt` and `expiresAt` with an offset such as `+02:00`, the
  form `isActive()` reads. Versions up to 1.1.1 accept only `Z` and an `end` up to 23
  in `validate()`.

### Added

- Invariants `time-window-in-mandate-timezone.md`, `pattern-cost.md`,
  `numbers-decide-or-deny.md` and `malformed-never-permits.md` in
  `docs/invariants` with their tests.
- CI runs on Node 18, 20 and 22.

## 1.1.2

- New package description, keywords and readme opening. No change in behaviour.

## 1.1.1 — unreleased (2026-12-21)

### Fixed

- `evaluate()` now starts the step-up band above `limits.autonomousThreshold`.
  Up to 1.1.0 it tested `limits.stepUpThreshold` and never read
  `autonomousThreshold`, so amounts between the two came back as
  `{ allowed: true, reason: 'permitted' }` without `requiresStepUp`. With
  `defaultAAE()` (100/1000/10000) that was every amount from 101 to 1000.
  Bands now: `<= autonomousThreshold` permitted, up to `approvalThreshold`
  step-up, above it human approval.

### Deprecated

- `limits.stepUpThreshold` has no decision of its own. It stays in the schema
  and still has to lie between the other two thresholds, so existing
  envelopes remain valid. It will be removed in the next major version.

### Changed

- An amount exactly equal to `autonomousThreshold` is still `permitted`
  without step-up; all three thresholds keep comparing with `>`. This patch
  does not move the boundary.
- Callers that act on `requiresStepUp` will see it for more amounts than
  before. `allowed` is unchanged for every input.

### Added

- Invariant `docs/invariants/limits-decide-amount-bands.md` with its test:
  every numeric limit is read by `evaluate()` or listed as exempt with a
  reason, and the bands hold for generated envelopes and amounts.
- CI workflow `test` (build and tests on every pull request).

## 1.1.0 — 2026-03-26

- `signingAlgorithm` field.

## 1.0.0 — 2026-03-25

- First release.
