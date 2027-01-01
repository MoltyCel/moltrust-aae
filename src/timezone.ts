const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// An ISO 8601 date and time, seconds optional. Without an offset Date would read the zone
// of the host, and a date alone names no hour, so both are refused.
const INSTANT = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** True for a name from the IANA timezone database that this runtime knows. */
export function isTimezone(name: unknown): name is string {
  // Some runtimes also take offsets such as +02:00, which are not IANA names.
  if (typeof name !== 'string' || !/^[A-Za-z]/.test(name)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The instant a timestamp names, or undefined if it names none. */
export function parseInstant(timestamp: unknown): Date | undefined {
  const match = typeof timestamp === 'string' ? INSTANT.exec(timestamp) : null;
  if (!match) return undefined;
  const instant = new Date(match[0]);
  // Date rolls 31 February into March. Read as UTC, a real date and time comes back unchanged.
  const wall = new Date(match[1] + 'Z');
  const exists = !Number.isNaN(wall.getTime()) && wall.toISOString().startsWith(match[1]);
  return exists && !Number.isNaN(instant.getTime()) ? instant : undefined;
}

/** Hour (0-23) and ISO weekday (1=Mon..7=Sun) of an instant in a timezone. */
export function localTime(instant: Date, timezone: string): { hour: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, weekday: 'short', hour: 'numeric', hourCycle: 'h23'
  }).formatToParts(instant);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return { hour: Number(part('hour')), day: WEEKDAYS.indexOf(part('weekday')) + 1 };
}
