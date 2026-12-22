# Invariant: every limit decides a band, or says why it does not

Since 2026-12-21. Two rules for the financial limits in `constraints.limits`.

1. **Bands.** For every envelope that passes `validate()` and every amount:

   | amount | result |
   |---|---|
   | `amount <= autonomousThreshold` | `{ allowed: true, reason: 'permitted' }`, no flags |
   | `autonomousThreshold < amount <= approvalThreshold` | `requiresStepUp: true`, `reason: 'allowed_with_step_up'` |
   | `amount > approvalThreshold` | `requiresHumanApproval: true`, `reason: 'allowed_pending_human_approval'` |

   `obligations.requireHumanApprovalAbove` can only move an amount into the
   human-approval band, never out of it. A larger amount never gets a weaker
   control than a smaller one under the same envelope.

2. **Fields.** Every numeric field of `interface Limits` in `src/types.ts`
   is read in `src/evaluate.ts` as `limits.<field>`, or stands in the table
   below as `exempt` with a reason.

The test `src/invariants/limits-decide-amount-bands.test.ts` checks rule 1 with
generated envelopes and amounts, including every threshold and the next value
above it, and checks rule 2 against the source: it fails when a numeric field of
`Limits` is neither read by `evaluate()` nor listed here, when a listed field no
longer exists, or when a field listed as exempt is read after all.

## Exempt fields

| field | status | reason |
|---|---|---|
| stepUpThreshold | exempt | Orders the bands in the schema (`autonomousThreshold <= stepUpThreshold <= approvalThreshold`). Up to 1.1.0 it was the only start of the step-up band; since 1.1.1 the band starts above `autonomousThreshold`, so this field has no decision of its own. Kept so existing envelopes stay valid. |
| maxTransactionsPerHour | exempt | A rate over past transactions. `evaluate()` sees one action and has no history, so the caller has to count. |

## Origin

On 2026-12-21 an external report showed that `evaluate()` never read
`autonomousThreshold`. The step-up branch tested `stepUpThreshold`, so with
`defaultAAE()` (100/1000/10000) every amount from 101 to 1000 came back as
plain `permitted`, while the developer page says step-up starts at 100. The
package tests used 50 and 750 against 100/500/10000, so the band in between
never ran. Nothing tied a field of the schema to a decision in the evaluator.
This file is that rule.
