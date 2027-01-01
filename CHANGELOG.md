# Changelog

## 1.1.3

### Fixed

- `evaluate()` reads `duration.allowedHours` and `duration.allowedDays` in
  `duration.timezone`. Up to 1.1.2 it used the clock of the host process, so on
  a server in another timezone the window was shifted: actions outside the
  mandate's hours could be permitted, and actions inside them denied.
- `evaluate()` denies with `currency_mismatch` when `ctx.currency` is not
  `limits.currency`. It ignored the field, so 90 EUR passed a limit of 100
  USDC. Without `ctx.currency` the amount counts in `limits.currency`, as
  before.
- Matching a pattern takes at most pattern length times value length steps.
  Patterns with several wildcards could block the process for seconds on a
  value they do not match. `**` now also matches line breaks.

### Changed

- A window that cannot be placed in time denies. `evaluate()` returns
  `invalid_timezone` when the timezone is missing or not a known IANA name, and
  `invalid_timestamp` when `ctx.timestamp` is not an RFC 3339 date and time
  with `Z` or an offset, or names a day that does not exist. A date alone is
  refused too. Envelopes without a window ignore both fields, as before.
- `validate()` refuses an unknown timezone when `allowedHours` or `allowedDays`
  is set.

### Added

- Invariants `docs/invariants/time-window-in-mandate-timezone.md` and
  `docs/invariants/pattern-cost.md` with their tests.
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
