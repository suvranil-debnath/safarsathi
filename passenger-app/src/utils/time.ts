export function isValidTime24h(value?: string): value is string {
  return Boolean(value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()));
}

export function time24hToMinutes(time24: string): number {
  const [h, m] = time24.trim().split(':').map(Number);
  return h * 60 + m;
}

export function formatTime12h(time24: string): string {
  if (!isValidTime24h(time24)) return time24;
  const [h, m] = time24.trim().split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMinutes12h(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatClock12h(ms: number): string {
  const d = new Date(ms);
  return formatMinutes12h(d.getHours() * 60 + d.getMinutes());
}
