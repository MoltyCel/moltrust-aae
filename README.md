# @moltrust/aae: permissions and spending limits for AI agents

Write down once which actions an AI agent may take and how much it may spend, and check every action against that before it runs.

```bash
npm install @moltrust/aae
```

```js
const { defaultAAE, evaluate } = require('@moltrust/aae');

const aae = defaultAAE('did:example:company', 'did:example:agent', 'https://example.com/revocations');
aae.mandate.allowedActions = ['invoice/pay'];
aae.constraints.limits = { autonomousThreshold: 100, stepUpThreshold: 500, approvalThreshold: 1000, currency: 'USDC' };

for (const ctx of [
  { action: 'invoice/pay', amount: 50 },
  { action: 'invoice/pay', amount: 500 },
  { action: 'invoice/pay', amount: 5000 },
  { action: 'account/delete' },
]) {
  console.log(ctx.action, ctx.amount ?? '', evaluate(aae, ctx));
}
```

Read all three fields of the result: an amount above a threshold comes back with `allowed: true` together with `requiresStepUp` or `requiresHumanApproval`, and your code has to hold the action until that happened. The evaluation runs locally. It does not check signatures or ask a revocation endpoint.

## API

`evaluate(aae, context)` decides one action. `validate(aae)` checks the shape of an envelope, `isActive(aae)` and `isExpired(aae)` its validity window. `defaultAAE(issuerDid, holderDid, revocationEndpoint, ttlSeconds)` builds a starting envelope that allows every action without a slash in its name, so narrow `allowedActions` before you use it. `AAESchema` is the zod schema.

`evaluate()` checks a limit against what the context names. Leave out `resource`, `jurisdiction`, `counterpartyScore` or `amount`, and the limit for it is not checked, so pass every value you know. An amount without `currency` counts in the currency of the envelope. `evaluate()` keeps no state and does not enforce `maxTransactionsPerHour`, `maxSessionDuration`, `purpose` or `delegation`.

A value that `validate()` refuses in a field that `evaluate()` reads is denied. For envelopes from others, check the signature, run `validate()` and limit their size first.
