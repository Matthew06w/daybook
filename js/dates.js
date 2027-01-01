// Dates are 'YYYY-MM-DD' strings. Day numbers (days since 1970) make the arithmetic time-zone safe.
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export function today(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function nowTime(d = new Date()) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
export function toNum(s) { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; }
export function fromNum(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
export function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toNum(s)) && fromNum(toNum(s)) === s; }

// Weeks start on Monday. Week 0 starts on Monday 29 December 1969 (day -3).
export const weekOf = (n) => Math.floor((n + 3) / 7);
export const weekStart = (w) => w * 7 - 3;

export const dayOfWeek = (n) => (((n + 3) % 7) + 7) % 7; // 0 is Monday

// A month is a single number: year * 12 + month (0-11).
export function monthOf(s) { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; }
export function monthStart(m) { return Date.UTC(Math.floor(m / 12), m % 12, 1) / DAY; }

const format = (opts) => { const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }); return (n) => f.format(new Date(n * DAY)); };
export const longDate = format({ weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = format({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const weekday = format({ weekday: 'short' });
export const monthName = format({ month: 'long', year: 'numeric' });

export function relativeName(date, now = today()) {
  const diff = toNum(date) - toNum(now);
  return { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' }[diff] || weekdayLong(toNum(date));
}
export const weekdayLong = format({ weekday: 'long' });
