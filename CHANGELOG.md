# Changelog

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
