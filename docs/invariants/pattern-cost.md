# Invariant: matching a pattern costs at most length times length

Since 2027-01-01. For `allowedActions`, `deniedActions`, `resources` and
`toolAllowlist`.

1. **No regular expression from a value.** No source file builds a `RegExp` from
   a pattern or another input.
2. **Cost.** Matching takes at most pattern length times value length steps,
   however many wildcards the pattern has. Whoever takes envelopes from
   strangers still has to limit those lengths.
3. **Meaning.** `*` stands for any characters except `/`, `**` for any
   characters, everything else for itself. The pattern has to match the whole
   value.

The test `src/invariants/pattern-cost.test.ts` checks rule 1 against the source,
rule 2 with patterns of several wildcards and rule 3 over generated pairs against
the definition.

## Origin

Publish review of 1.1.3, 2027-01-01. Up to 1.1.1 a pattern became a regular
expression, and the time to refuse a value grew with a power of its length: four
wildcards and 200 characters took more than two seconds.
