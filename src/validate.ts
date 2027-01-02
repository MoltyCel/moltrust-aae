import { AAESchema } from './schema';
import { parseInstant } from './timezone';
import type { AAE, ValidationResult } from './types';

export function validate(aae: unknown): ValidationResult {
  const result = AAESchema.safeParse(aae);
  if (result.success) {
    return { valid: true, errors: [] };
  }
  return {
    valid: false,
    errors: result.error.issues.map((e: any) => `${(e.path || []).join('.')}: ${e.message}`)
  };
}

// A date that names no instant counts as expired, and as not active. Read with
// new Date(), null would be 1970 and a date without an offset in the zone of the host.
export function isExpired(aae: AAE): boolean {
  const expires = parseInstant(aae?.validity?.expiresAt);
  return !expires || expires < new Date();
}

export function isActive(aae: AAE): boolean {
  const now = new Date();
  const issued = parseInstant(aae?.validity?.issuedAt);
  const expires = parseInstant(aae?.validity?.expiresAt);
  return !!issued && !!expires && issued <= now && now < expires;
}
