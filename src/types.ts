export type Purpose =
  | 'commerce'
  | 'data_read'
  | 'data_write'
  | 'communication'
  | 'delegation'
  | 'administration'
  | 'general';

export type Currency = 'USDC' | 'EUR' | 'CHF' | 'USD';

export type SigningAlgorithm = 'Ed25519' | 'ML-DSA-65';

export interface Delegation {
  allowed: boolean;
  maxSubAgents: number;
  maxDepth: number;        // MUST NOT exceed 8
  attenuationOnly: boolean;
}

export interface Mandate {
  purpose: Purpose[];
  allowedActions: string[];   // URI patterns, default-deny
  deniedActions?: string[];   // takes precedence over allowedActions
  resources?: string[];       // ABAC object layer (URI patterns)
  delegation?: Delegation;
}

export interface Duration {
  ttl: number;                // seconds, max 86400 autonomous / 604800 supervised
  maxSessionDuration?: number;
  allowedDays?: number[];     // 1=Mon..7=Sun (ISO 8601), in timezone
  allowedHours?: { start: number; end: number }; // start <= hour < end, in timezone; end at most 24
  timezone?: string;          // IANA timezone, required if allowedDays/Hours present
}

export interface Limits {
  /** Highest amount that is permitted without step-up. */
  autonomousThreshold: number;
  /**
   * Orders the bands (autonomous <= stepUp <= approval); no decision of its own since 1.1.1.
   * @deprecated since 1.1.1; kept so existing envelopes stay valid, removed in the next major version.
   */
  stepUpThreshold: number;
  /** Amounts above this require human approval; up to it, above autonomousThreshold, step-up. */
  approvalThreshold: number;
  maxTransactionsPerHour?: number;
  currency: Currency;
}

export interface Scope {
  jurisdictions?: string[];   // ISO 3166-1 alpha-2, empty = unrestricted
  counterpartyMinScore?: number; // 0-100
}

export interface Obligations {
  requireHumanApprovalAbove?: number;
  toolAllowlist?: string[];   // URI patterns
}

export interface Constraints {
  duration: Duration;
  limits: Limits;
  scope?: Scope;
  obligations?: Obligations;
}

export interface OnChainAnchor {
  chain: string;
  block: number;
  txHash: string;
}

export interface Validity {
  issuer: string;             // DID
  holderBinding: string;      // DID
  issuedAt: string;           // ISO 8601 with Z or an offset
  expiresAt: string;          // ISO 8601 with Z or an offset
  revocationEndpoint: string; // URL
  signingAlgorithm?: SigningAlgorithm; // default: Ed25519, future: ML-DSA-65
  onChainAnchor?: OnChainAnchor;
}

export interface AAE {
  mandate: Mandate;
  constraints: Constraints;
  validity: Validity;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface EvaluationContext {
  action: string;             // URI of the action being attempted
  resource?: string;          // URI of the target resource
  amount?: number;            // transaction amount, finite and not negative
  currency?: Currency;        // of amount; defaults to limits.currency, another one denies
  jurisdiction?: string;      // ISO 3166-1 alpha-2
  counterpartyScore?: number; // 0-100
  timestamp?: string;         // 2027-01-04T14:30:00Z or with an offset, seconds optional; defaults to now
}

export interface EvaluationResult {
  allowed: boolean;
  reason: string;
  requiresStepUp?: boolean;
  requiresHumanApproval?: boolean;
}
