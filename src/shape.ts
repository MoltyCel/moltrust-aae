import type { AAE } from './types';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isListOf = (type: 'string' | 'number') => (v: unknown): boolean =>
  Array.isArray(v) && [...v].every(x => typeof x === type);
// Absent is undefined and nothing else: null, false, 0 and '' are values of the wrong type.
const absentOr = (check: (v: unknown) => boolean, v: unknown): boolean => v === undefined || check(v);

/**
 * True if the objects and lists that evaluate() reads have their shape. Numbers, the
 * timezone and the validity period are checked where they are compared
 * (docs/invariants/malformed-never-permits.md).
 */
export function hasShape(aae: unknown): aae is AAE {
  if (!isObject(aae) || !isObject(aae.mandate) || !isObject(aae.constraints)) return false;
  const { allowedActions, deniedActions, resources } = aae.mandate;
  const { duration, limits, scope, obligations } = aae.constraints;
  const texts = isListOf('string');
  return texts(allowedActions) && absentOr(texts, deniedActions) && absentOr(texts, resources) &&
    isObject(duration) && absentOr(isListOf('number'), duration.allowedDays) && absentOr(isObject, duration.allowedHours) &&
    absentOr(isObject, limits) &&
    absentOr(s => isObject(s) && absentOr(texts, s.jurisdictions), scope) &&
    absentOr(o => isObject(o) && absentOr(texts, o.toolAllowlist), obligations);
}
