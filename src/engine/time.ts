export const DAY = 1440;

/** 570 -> "09:30". Wraps across midnight. */
export function clock(min: number): string {
  const m = ((Math.floor(min + 1e-6) % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function clockSeconds(min: number): string {
  const total = Math.floor((((min % DAY) + DAY) % DAY) * 60);
  return `${clock(min)}:${String(total % 60).padStart(2, '0')}`;
}
/** Arrival time for display. A late one rounds up, so it never reads the same as the deadline it missed. */
export const arrivalClock = (arrive: number, deadline: number): string => clock(arrive > deadline ? Math.ceil(arrive) : arrive);
export function parseClock(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : null;
}
export function duration(min: number): string {
  const m = Math.max(0, Math.round(min));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
export function hourOf(min: number): number {
  return Math.floor((((min % DAY) + DAY) % DAY) / 60);
}
/** Current date and minute-of-day in IST, whatever the device timezone. */
export function nowIST(ms = Date.now()): { date: string; minutes: number } {
  const d = new Date(ms + 330 * 60000);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 };
}
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}
/** 0 = Monday ... 6 = Sunday */
export function weekdayIndex(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[weekdayIndex(date)]} ${d} ${MONTHS[m - 1]}`;
}
export function nextOccurrence(deadline: number, lead = 20): string {
  const now = nowIST();
  return deadline > now.minutes + lead ? now.date : addDays(now.date, 1);
}
