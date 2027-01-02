import { z } from 'zod';
import { isTimezone, parseInstant } from './timezone';

const PurposeEnum = z.enum([
  'commerce', 'data_read', 'data_write',
  'communication', 'delegation', 'administration', 'general'
]);

const CurrencyEnum = z.enum(['USDC', 'EUR', 'CHF', 'USD']);

const DelegationSchema = z.object({
  allowed: z.boolean(),
  maxSubAgents: z.number().int().min(0),
  maxDepth: z.number().int().min(0).max(8),
  attenuationOnly: z.boolean()
});

const MandateSchema = z.object({
  purpose: z.array(PurposeEnum).min(1),
  allowedActions: z.array(z.string()).min(1),
  deniedActions: z.array(z.string()).optional(),
  resources: z.array(z.string()).optional(),
  delegation: DelegationSchema.optional()
});

const DurationSchema = z.object({
  ttl: z.number().int().min(1).max(604800),
  maxSessionDuration: z.number().int().min(1).optional(),
  allowedDays: z.array(z.number().int().min(1).max(7)).optional(),
  allowedHours: z.object({
    start: z.number().int().min(0).max(23),
    end: z.number().int().min(0).max(24)
  }).optional(),
  timezone: z.string().optional()
}).refine(
  (d) => !(d.allowedDays || d.allowedHours) || d.timezone,
  { message: 'timezone is required when allowedDays or allowedHours is present' }
).refine(
  (d) => !(d.allowedDays || d.allowedHours) || !d.timezone || isTimezone(d.timezone),
  { message: 'timezone must be a known IANA name when allowedDays or allowedHours is present' }
);

const LimitsSchema = z.object({
  autonomousThreshold: z.number().min(0),
  stepUpThreshold: z.number().min(0),
  approvalThreshold: z.number().min(0),
  maxTransactionsPerHour: z.number().int().min(1).optional(),
  currency: CurrencyEnum
}).refine(
  (l) => l.autonomousThreshold <= l.stepUpThreshold &&
         l.stepUpThreshold <= l.approvalThreshold,
  { message: 'Thresholds must be: autonomousThreshold <= stepUpThreshold <= approvalThreshold' }
);

const ScopeSchema = z.object({
  jurisdictions: z.array(z.string().length(2)).optional(),
  counterpartyMinScore: z.number().int().min(0).max(100).optional()
});

const ObligationsSchema = z.object({
  requireHumanApprovalAbove: z.number().min(0).optional(),
  toolAllowlist: z.array(z.string()).optional()
});

const ConstraintsSchema = z.object({
  duration: DurationSchema,
  limits: LimitsSchema,
  scope: ScopeSchema.optional(),
  obligations: ObligationsSchema.optional()
});

// The form isActive() and isExpired() read.
const InstantSchema = z.string().refine((s) => parseInstant(s) !== undefined, {
  message: 'must be an ISO 8601 date and time with Z or an offset'
});

const ValiditySchema = z.object({
  issuer: z.string().startsWith('did:'),
  holderBinding: z.string().startsWith('did:'),
  issuedAt: InstantSchema,
  expiresAt: InstantSchema,
  revocationEndpoint: z.string().url(),
  signingAlgorithm: z.enum(['Ed25519', 'ML-DSA-65']).optional(),
  onChainAnchor: z.object({
    chain: z.string(),
    block: z.number().int().min(0),
    txHash: z.string()
  }).optional()
}).refine(
  (v) => new Date(v.expiresAt) > new Date(v.issuedAt),
  { message: 'expiresAt must be after issuedAt' }
);

export const AAESchema = z.object({
  mandate: MandateSchema,
  constraints: ConstraintsSchema,
  validity: ValiditySchema
});

/**
 * What evaluate() reads from an envelope, built from the fields above so that it cannot
 * accept a value validate() refuses (docs/invariants/malformed-never-permits.md). Fields
 * that are left out pass here; evaluate() denies when the context asks for them. The
 * order of the thresholds is not checked, since each of them holds on its own.
 */
export const DecisionSchema = z.object({
  mandate: z.object({
    // An empty list is denied as action_not_in_allowedActions.
    allowedActions: z.array(z.string()),
    deniedActions: MandateSchema.shape.deniedActions,
    resources: MandateSchema.shape.resources
  }),
  constraints: z.object({
    duration: z.object({
      allowedDays: DurationSchema.shape.allowedDays,
      allowedHours: DurationSchema.shape.allowedHours,
      timezone: DurationSchema.shape.timezone
    }),
    limits: z.object({
      autonomousThreshold: LimitsSchema.shape.autonomousThreshold.optional(),
      approvalThreshold: LimitsSchema.shape.approvalThreshold.optional(),
      currency: LimitsSchema.shape.currency.optional()
    }).optional(),
    scope: ConstraintsSchema.shape.scope,
    obligations: ConstraintsSchema.shape.obligations
  })
});
