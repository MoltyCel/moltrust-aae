# Invariant: a malformed envelope or context never permits

Since 2027-01-02. `evaluate()` does not call `validate()`, so it answers for every
value JSON can carry, in every field it reads.

1. **Envelope.** A field that is there with a value `validate()` refuses denies with
   `invalid_envelope`, whatever the context asks: a wrong type, a number out of
   range, a day 8. That holds for `null`, `false`, `0` and
   `""` as well: a field is absent only when it is `undefined`. A validity period
   that names no instant denies with `credential_expired_or_not_yet_valid`.
   A field that is left out denies only when the context asks for it, so an
   envelope without `limits` answers as long as no `amount` is asked.
2. **Context.** An `action` that is not a text, or is empty, denies with
   `invalid_action`. Any other field of the wrong type denies when the envelope
   limits it.
3. **No exception.** `evaluate()` returns a verdict and does not throw.
4. **Fields.** `evaluate()` checks with `DecisionSchema`, which takes its fields
   from `AAESchema`. A field of `AAESchema` that is not in it stands in the table
   below with a reason, or belongs to `validity`, which `isActive()` reads.

The test `src/invariants/malformed-never-permits.test.ts` starts from an envelope
with every field and a context that it permits. It removes each field, list
entry and object once and puts each of the values in `VALUES` in its place, wrong
types and numbers out of range. If `validate()` refuses the result for a field that
is not exempt, `evaluate()` has to deny. A step-up or an approval is no denial.

## Exempt fields

| field | reason |
|---|---|
| mandate.purpose | The context names no purpose. |
| mandate.delegation | The caller checks a delegation when it is made, not per action. |
| constraints.duration.ttl | The issuer derives `validity.expiresAt` from it. |
| constraints.duration.maxSessionDuration | `evaluate()` sees no session start. |
| constraints.limits.stepUpThreshold | No decision of its own since 1.1.1. |
| constraints.limits.maxTransactionsPerHour | `evaluate()` keeps no count. |
| validity.issuer | Checked with the signature, outside this package. |
| validity.holderBinding | Checked with the signature, outside this package. |
| validity.revocationEndpoint | `evaluate()` asks no endpoint. |
| validity.signingAlgorithm | Checked with the signature, outside this package. |
| validity.onChainAnchor | Checked outside this package. |

`validate()` also refuses thresholds that are not in ascending order. `evaluate()`
answers for them: every threshold holds on its own, so the stricter one decides.
Envelopes in use have them, because an issuer that lowers `approvalThreshold` alone
leaves `stepUpThreshold` above it.

## Origin

Third publish review of 1.1.3, 2027-01-02. The checks asked `if (field)`, so
`allowedHours: null` opened the window and `deniedActions: null` dropped the
denials. An `action` of `[]` matched `*`, one of `null` threw, and `issuedAt: 0`
counted as 1970. 1.1.1, the version on npm then, permitted all of these.

Fourth publish review, the same day. The fix checked types in a list of its own next
to the schema, so a day 8, an hour -1 and a score of 50.5 still passed. The test had no such values and took a step-up for a denial. Since
then both functions check with the same fields.
