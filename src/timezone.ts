const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// A date alone is UTC by definition. A time without an offset would be read in the
// timezone of the host, so it is not accepted.
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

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

/** The instant an ISO 8601 string names, or undefined if it names none. */
export function parseInstant(timestamp: string): Date | undefined {
  const instant = new Date(timestamp);
  return ISO_INSTANT.test(timestamp) && !Number.isNaN(instant.getTime()) ? instant : undefined;
}

/** Hour (0-23) and ISO weekday (1=Mon..7=Sun) of an instant in a timezone. */
export function localTime(instant: Date, timezone: string): { hour: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, weekday: 'short', hour: 'numeric', hourCycle: 'h23'
  }).formatToParts(instant);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return { hour: Number(part('hour')), day: WEEKDAYS.indexOf(part('weekday')) + 1 };
}
