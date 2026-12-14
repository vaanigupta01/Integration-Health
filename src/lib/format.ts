import { DAY, HOUR, IST_OFFSET_MIN, MIN, NOW } from '../data/constants';

const pad = (n: number) => String(n).padStart(2, '0');
const istDate = (ts: number) => new Date(ts + IST_OFFSET_MIN * MIN);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const fmtTime = (ts: number) => { const d = istDate(ts); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
export const fmtTimeSec = (ts: number) => { const d = istDate(ts); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
export const fmtDay = (ts: number) => { const d = istDate(ts); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

/** "Today 09:14" / "Yesterday 16:05" / "14 Dec 10:22" relative to the fixed demo now. */
export function fmtWhen(ts: number, withSeconds = false) {
  const t = withSeconds ? fmtTimeSec(ts) : fmtTime(ts);
  const dayIdx = Math.floor((ts + IST_OFFSET_MIN * MIN) / DAY) - Math.floor((NOW + IST_OFFSET_MIN * MIN) / DAY);
  if (dayIdx === 0) return `Today ${t}`;
  if (dayIdx === -1) return `Yesterday ${t}`;
  if (dayIdx === 1) return `Tomorrow ${t}`;
  return `${fmtDay(ts)} ${t}`;
}

export function fmtAgo(ts: number) {
  const d = NOW - ts;
  if (d < 0) { const f = -d; return f < HOUR ? `in ${Math.round(f / MIN)} min` : `in ${(f / HOUR).toFixed(1)} h`; }
  if (d < MIN) return 'just now';
  if (d < HOUR) return `${Math.round(d / MIN)} min ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)} h ago`;
  return `${Math.floor(d / DAY)} d ago`;
}

export const fmtIso = (ts: number) => {
  const d = istDate(ts);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+05:30`;
};

export const num = (n: number) => n.toLocaleString('en-IN');
export const pct = (r: number, digits = 1) => `${(r * 100).toFixed(digits)}%`;

export function maskEmail(e: string) {
  if (!e.includes('@')) return e;
  const [l, d] = e.split('@');
  return `${l[0]}****@${d}`;
}
export function maskPhone(p: string) {
  if (p.length < 6) return p;
  return p.slice(0, 6) + '•••• ' + p.slice(-3);
}

/** Time the demo thinks it is when a human acts: the frozen 15:00 plus real seconds since page load. */
const loadedAt = Date.now();
export const actionNow = () => NOW + Math.min(Date.now() - loadedAt, 50 * MIN);

/**
 * The dashboard speaks to the client ("your server"). A support ticket is the client
 * speaking to Leegality, so the same text is rewritten in the client's voice
 * ("our server"), and Leegality's own "we" becomes "Leegality".
 */
export function clientVoice(text: string): string {
  return text
    .replace(/\bwhen we tried\b/g, 'when Leegality tried')
    .replace(/\bwe\b/g, 'Leegality')
    .replace(/\bdo not resend them, or you may create duplicates\b/g, 'we are not resending them, to avoid duplicates')
    .replace(/\bYour\b/g, 'Our')
    .replace(/\byour\b/g, 'our')
    .replace(/\byou\b/g, 'we')
    .replace(/\bYou\b/g, 'We');
}
