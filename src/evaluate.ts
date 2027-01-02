import type { AAE, EvaluationContext, EvaluationResult } from './types';
import { isCurrency } from './schema';
import { hasShape } from './shape';
import { isTimezone, localTime, parseInstant } from './timezone';
import { isActive } from './validate';

// `**` stands for any characters, `*` for any characters except `/`, everything else
// for itself. The time grows with pattern length times value length
// (docs/invariants/pattern-cost.md).
function matchesPattern(pattern: string, value: string): boolean {
  // reach[i]: the part of the pattern read so far matches the first i characters.
  const reach: boolean[] = [true, ...Array(value.length).fill(false)];
  for (let p = 0; p < pattern.length; p++) {
    if (pattern[p] !== '*') {
      for (let i = value.length; i > 0; i--) {
        reach[i] = reach[i - 1] && value[i - 1] === pattern[p];
      }
      reach[0] = false;
      continue;
    }
    const any = pattern[p + 1] === '*';
    if (any) p++;
    for (let i = 1; i < reach.length; i++) {
      reach[i] = reach[i] || (reach[i - 1] && (any || value[i - 1] !== '/'));
    }
  }
  return reach[value.length];
}

function matchesAnyPattern(patterns: string[], value: unknown): boolean {
  return typeof value === 'string' && patterns.some(p => matchesPattern(p, value));
}

// Every comparison with NaN or undefined is false, so a value is checked before it is
// compared (docs/invariants/numbers-decide-or-deny.md).
function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isScore(value: unknown): value is number {
  return isNumber(value) && value >= 0 && value <= 100;
}

// Answers for any value JSON can carry and does not throw. A field is absent only when it
// is undefined, so no check may ask `if (field)` (docs/invariants/malformed-never-permits.md).
export function evaluate(aae: AAE, ctx: EvaluationContext): EvaluationResult {
  if (!hasShape(aae)) {
    return { allowed: false, reason: 'invalid_envelope' };
  }
  if (typeof ctx?.action !== 'string' || ctx.action === '') {
    return { allowed: false, reason: 'invalid_action' };
  }

  // 1. Check validity
  if (!isActive(aae)) {
    return { allowed: false, reason: 'credential_expired_or_not_yet_valid' };
  }

  // 2. Check allowed actions (default-deny)
  if (!matchesAnyPattern(aae.mandate.allowedActions, ctx.action)) {
    return { allowed: false, reason: 'action_not_in_allowedActions' };
  }

  // 3. Check denied actions (takes precedence)
  if (aae.mandate.deniedActions &&
      matchesAnyPattern(aae.mandate.deniedActions, ctx.action)) {
    return { allowed: false, reason: 'action_in_deniedActions' };
  }

  // 4. Check resources (ABAC object layer)
  if (ctx.resource !== undefined && aae.mandate.resources) {
    if (!matchesAnyPattern(aae.mandate.resources, ctx.resource)) {
      return { allowed: false, reason: 'resource_not_in_scope' };
    }
  }

  // 5. Check jurisdiction
  if (ctx.jurisdiction !== undefined && aae.constraints.scope?.jurisdictions?.length) {
    if (!aae.constraints.scope.jurisdictions.includes(ctx.jurisdiction)) {
      return { allowed: false, reason: 'jurisdiction_not_permitted' };
    }
  }

  // 6. Check counterparty score
  if (ctx.counterpartyScore !== undefined &&
      aae.constraints.scope?.counterpartyMinScore !== undefined) {
    if (!isScore(ctx.counterpartyScore) || !isScore(aae.constraints.scope.counterpartyMinScore)) {
      return { allowed: false, reason: 'invalid_counterparty_score' };
    }
    if (ctx.counterpartyScore < aae.constraints.scope.counterpartyMinScore) {
      return { allowed: false, reason: 'counterparty_score_below_minimum' };
    }
  }

  // 7. Check time window, in the timezone of the mandate
  // (docs/invariants/time-window-in-mandate-timezone.md)
  const { duration } = aae.constraints;
  if (duration.allowedDays || duration.allowedHours) {
    if (!isTimezone(duration.timezone)) {
      return { allowed: false, reason: 'invalid_timezone' };
    }
    const now = ctx.timestamp !== undefined ? parseInstant(ctx.timestamp) : new Date();
    if (!now) {
      return { allowed: false, reason: 'invalid_timestamp' };
    }
    const { hour, day } = localTime(now, duration.timezone);
    if (duration.allowedDays && !duration.allowedDays.includes(day)) {
      return { allowed: false, reason: 'outside_allowed_days' };
    }
    if (duration.allowedHours) {
      const { start, end } = duration.allowedHours;
      if (!isNumber(start) || !isNumber(end) || hour < start || hour >= end) {
        return { allowed: false, reason: 'outside_allowed_hours' };
      }
    }
  }

  // 8. Check tool allowlist
  if (aae.constraints.obligations?.toolAllowlist?.length) {
    if (!matchesAnyPattern(aae.constraints.obligations.toolAllowlist, ctx.action)) {
      return { allowed: false, reason: 'tool_not_in_allowlist' };
    }
  }

  // 9. Check financial thresholds
  //   amount <= autonomousThreshold                     -> permitted
  //   autonomousThreshold < amount <= approvalThreshold -> step-up
  //   amount > approvalThreshold                        -> human approval
  // stepUpThreshold only orders the bands in the schema; it has no decision
  // of its own (docs/invariants/limits-decide-amount-bands.md).
  if (ctx.amount !== undefined) {
    const { limits, obligations } = aae.constraints;
    if (!isNumber(ctx.amount) || ctx.amount < 0) {
      return { allowed: false, reason: 'invalid_amount' };
    }
    if (!limits || !isCurrency(limits.currency) ||
        !isNumber(limits.autonomousThreshold) || !isNumber(limits.approvalThreshold) ||
        (obligations?.requireHumanApprovalAbove !== undefined && !isNumber(obligations.requireHumanApprovalAbove))) {
      return { allowed: false, reason: 'invalid_limits' };
    }
    // Without a currency the amount counts as one in limits.currency.
    if (ctx.currency !== undefined && ctx.currency !== limits.currency) {
      return { allowed: false, reason: 'currency_mismatch' };
    }

    if (obligations?.requireHumanApprovalAbove !== undefined &&
        ctx.amount > obligations.requireHumanApprovalAbove) {
      return {
        allowed: true,
        reason: 'allowed_pending_human_approval',
        requiresHumanApproval: true
      };
    }
    if (ctx.amount > limits.approvalThreshold) {
      return {
        allowed: true,
        reason: 'allowed_pending_human_approval',
        requiresHumanApproval: true
      };
    }
    if (ctx.amount > limits.autonomousThreshold) {
      return {
        allowed: true,
        reason: 'allowed_with_step_up',
        requiresStepUp: true
      };
    }
  }

  return { allowed: true, reason: 'permitted' };
}
