# Invariant: a malformed envelope or context never permits

Since 2027-01-02. `evaluate()` does not call `validate()`, so it answers for every
value JSON can carry, in every field it reads.

1. **Envelope.** A field that is there with the wrong type denies. That holds for
   `null`, `false`, `0` and `""` as well: a field is absent only when it is
   `undefined`. Objects and lists of the wrong shape deny with `invalid_envelope`,
   a validity period that names no instant with `credential_expired_or_not_yet_valid`,
   numbers as in `numbers-decide-or-deny.md`.
2. **Context.** An `action` that is not a text, or is empty, denies with
   `invalid_action`. Any other field of the wrong type denies when the envelope
   limits it.
3. **No exception.** `evaluate()` returns a verdict and does not throw.
4. **Fields.** The test takes the fields from `AAESchema`. A field that
   `evaluate()` does not read stands in the table below with a reason.

The test `src/invariants/malformed-never-permits.test.ts` starts from an envelope
with every field and a context that it permits. It removes each field, list
entry and object once and puts each of thirteen values in its place. If
`validate()` refuses the result for a field that is not exempt, `evaluate()` has
to deny.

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

## Origin

Third publish review of 1.1.3, 2027-01-02. The checks asked `if (field)`, so
`allowedHours: null` opened the window and `deniedActions: null` dropped the
denials. An `action` of `[]` matched `*`, one of `null` threw, and `issuedAt: 0`
counted as 1970. 1.1.1, the version on npm then, permitted all of these.
