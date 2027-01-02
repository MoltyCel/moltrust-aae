# Invariant: what is not a number never permits

Since 2027-01-01. JavaScript answers `false` to every comparison with `NaN` or
`undefined`, so a check written as `amount > limit` lets such a value pass.

1. **Context.** An `amount` that is not a finite number of at least 0 denies with
   `invalid_amount`. A `counterpartyScore` that is not a number from 0 to 100 denies with
   `invalid_counterparty_score` when the envelope has a minimum.
2. **Envelope.** A limit, a minimum score or an hour that is not a number in the
   range of the schema denies with `invalid_envelope`
   (`malformed-never-permits.md`). With an `amount`, `autonomousThreshold`,
   `approvalThreshold` and `currency` have to be there, or the answer is
   `invalid_limits`.
3. **Fields.** Every numeric field of `interface EvaluationContext` in
   `src/types.ts` has a case in the test.

A number written as a string is not a number here: `amount: "50"` is denied.

The test `src/invariants/numbers-decide-or-deny.test.ts` puts thirteen values that
are not finite numbers into each of these places, and negative amounts into
`amount`.

## Origin

Second publish review of 1.1.3, 2027-01-01. `evaluate(aae, { action, amount: NaN })`
returned `permitted`, and so did an amount of 5000 against an envelope without
thresholds. 1.1.1, the version on npm then, does the same.
