import { CATALOG } from './catalog';
import { HOUR, NOW, URL_CHANGE, WF, WORKFLOWS, ist, type WorkflowId } from './constants';
import type { CauseKey, EventRow, Status, Stream } from './types';

export type TimeKey = 'all' | 'today' | 'yesterday' | 'last_hour' | 'since_0915';
export const TIME_LABEL: Record<TimeKey, string> = {
  all: 'Last 24 hours', today: 'Today', yesterday: 'Yesterday', last_hour: 'Last hour', since_0915: 'Since 09:15',
};

export interface Filters {
  stream: 'all' | Stream;
  statuses: Status[];
  causes: CauseKey[];
  workflows: WorkflowId[];
  departments: string[];
  time: TimeKey;
  who?: string;
  issue?: string;
  atRisk?: boolean;
  q: string;
}

export const EMPTY_FILTERS: Filters = { stream: 'all', statuses: [], causes: [], workflows: [], departments: [], time: 'all', q: '' };

export const DEPARTMENTS = WORKFLOWS.map((w) => w.department);

function timeRange(t: TimeKey): [number, number] {
  switch (t) {
    case 'today': return [ist(0, 0, 0), NOW];
    case 'yesterday': return [0, ist(0, 0, 0)];
    case 'last_hour': return [NOW - HOUR, NOW];
    case 'since_0915': return [URL_CHANGE.deployAt, NOW];
    default: return [0, NOW + 1];
  }
}

export function matches(r: EventRow, f: Filters) {
  if (f.stream !== 'all' && r.stream !== f.stream) return false;
  if (f.statuses.length && !f.statuses.includes(r.status)) return false;
  if (f.causes.length && !(r.cause && f.causes.includes(r.cause))) return false;
  if (f.workflows.length && !f.workflows.includes(r.workflow)) return false;
  if (f.departments.length && !f.departments.includes(WF[r.workflow].department)) return false;
  if (f.issue && r.issueId !== f.issue) return false;
  if (f.atRisk && !(r.stream === 'callback' && r.eventType === 'document.completed' && (r.status === 'retrying' || r.status === 'dropped'))) return false;
  if (f.who && !(r.cause && CATALOG[r.cause].who === f.who && r.status !== 'succeeded')) return false;
  if (f.time !== 'all') {
    const [a, b] = timeRange(f.time);
    if (r.ts < a || r.ts >= b) return false;
  }
  if (f.q) {
    const q = f.q.trim().toLowerCase();
    const hay = [r.documentId, r.irn, r.requestId, r.signerEmail, r.signerPhone.replace(/\s/g, ''), r.signerPhone, r.id, r.signerName].filter(Boolean).join(' ').toLowerCase();
    if (!hay.includes(q) && !hay.includes(q.replace(/\s/g, ''))) return false;
  }
  return true;
}

// ---------- URL (de)serialisation ----------
export function filtersFromParams(p: URLSearchParams): Filters {
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(',').filter(Boolean) : []);
  return {
    stream: (p.get('stream') as Filters['stream']) || 'all',
    statuses: list('status') as Status[],
    causes: list('cause') as CauseKey[],
    workflows: list('workflow') as WorkflowId[],
    departments: list('dept'),
    time: (p.get('time') as TimeKey) || 'all',
    who: p.get('who') || undefined,
    issue: p.get('issue') || undefined,
    atRisk: p.get('atRisk') === '1' || undefined,
    q: p.get('q') || '',
  };
}

export function filtersToParams(f: Partial<Filters>): Record<string, string | string[] | undefined> {
  return {
    stream: f.stream && f.stream !== 'all' ? f.stream : undefined,
    status: f.statuses, cause: f.causes, workflow: f.workflows, dept: f.departments,
    time: f.time && f.time !== 'all' ? f.time : undefined,
    who: f.who, issue: f.issue, atRisk: f.atRisk ? '1' : undefined, q: f.q || undefined,
  };
}

// ---------- "Ask AI" (rule-based in the prototype) ----------
export interface ParsedQuery { filters: Filters; understood: string[]; }

const FAILURE_STATUSES: Status[] = ['failed', 'retrying', 'dropped'];

export function parseAsk(input: string): ParsedQuery {
  const s = ` ${input.toLowerCase().replace(/[^a-z0-9@.\s-]/g, ' ')} `;
  const has = (...words: string[]) => words.some((w) => new RegExp(`\\b${w}`).test(s));
  const f: Filters = { ...EMPTY_FILTERS, statuses: [], causes: [], workflows: [], departments: [] };
  const understood: string[] = [];

  // stream
  if (has('callback', 'webhook')) { f.stream = 'callback'; understood.push('stream: callbacks'); }
  else if (has('invite', 'bounce', 'email', 'sms', 'whatsapp', 'notification')) { f.stream = 'invite'; understood.push('stream: invite delivery'); }
  else if (has('request', 'api')) { f.stream = 'request'; understood.push('stream: API requests'); }

  // causes
  const cause = (c: CauseKey, label: string) => { f.causes.push(c); understood.push(`cause: ${label}`); };
  if (has('credit')) cause('credits', CATALOG.credits.short);
  if (has('stamp')) cause('stamps', CATALOG.stamps.short);
  if (has('token', '401', 'auth', 'expired')) cause('auth401', CATALOG.auth401.short);
  if (has('503', 'temporary', 'transient')) cause('http503', CATALOG.http503.short);
  if (has('404', 'url', 'not found')) cause('cb404', CATALOG.cb404.short);
  if (has('bounce')) cause('bounce', CATALOG.bounce.short);
  if (has('invalid', 'validation', 'bad data')) { f.causes.push('email_invalid', 'reviewer_name', 'no_invitee'); understood.push('cause: invalid data'); }
  if (has('whatsapp') && !has('bounce')) cause('wa', CATALOG.wa.short);
  if (has('sms') && !has('bounce')) cause('sms', CATALOG.sms.short);

  // status
  if (has('dropped', 'exhausted', 'gave up')) { f.statuses.push('dropped'); understood.push('status: dropped'); }
  else if (has('retrying')) { f.statuses.push('retrying'); understood.push('status: retrying'); }
  else if (has('stuck', 'pending', 'in progress', 'processing', 'slow')) { f.statuses.push('in_progress'); if (f.stream === 'all') f.stream = 'request'; understood.push('status: in progress'); }
  else if (has('warning', 'partial', 'gps')) { f.statuses.push('warning'); f.causes = f.causes.filter(() => false); understood.push('status: warning'); }
  else if (has('succeeded', 'success', 'delivered', 'ok')) { f.statuses.push('succeeded'); understood.push('status: succeeded'); }
  else if (has('fail', 'error', 'broken', 'rejected', 'bounced', 'missing', 'fix') || f.causes.length) { f.statuses.push(...FAILURE_STATUSES); understood.push('status: failures'); }

  if (has('at risk', 'risk', 'never told', 'never heard')) { f.atRisk = true; f.stream = 'callback'; understood.push('documents at risk'); }

  // workflow / department
  const wf = (id: WorkflowId) => { if (!f.workflows.includes(id)) { f.workflows.push(id); understood.push(`workflow: ${WF[id].name}`); } };
  if (has('loan', 'retail', 'lending')) wf('retail_loan');
  if (has('dealer', 'meridian')) wf('dealer');
  if (has('offer', 'hr', 'hiring')) wf('offer_letter');
  if (has('nda', 'vendor', 'procurement')) wf('vendor_nda');

  // who
  if (has('developer', 'dev', 'engineer', 'tech team')) { f.who = 'Your developers'; understood.push('who acts: your developers'); }
  else if (has('leegality')) { f.who = 'Leegality'; understood.push('who acts: Leegality'); }
  else if (has('my team', 'ops', 'our team')) { f.who = 'Your team'; understood.push('who acts: your team'); }

  // time
  if (has('last hour', 'past hour')) { f.time = 'last_hour'; understood.push('time: last hour'); }
  else if (has('yesterday')) { f.time = 'yesterday'; understood.push('time: yesterday'); }
  else if (has('today', 'this morning')) { f.time = 'today'; understood.push('time: today'); }
  else if (has('since 9', 'since 09')) { f.time = 'since_0915'; understood.push('time: since 09:15'); }

  // ids / emails typed directly
  const id = input.match(/[\w.+-]+@[\w.-]+|req_\w+|KF\/[\w/]+|\b[A-Za-z0-9]{10}\b/);
  if (id && !understood.length) { f.q = id[0]; understood.push(`search: ${id[0]}`); }

  return { filters: f, understood };
}

export const ASK_EXAMPLES = [
  'failed callbacks for loan agreements today',
  'invites that bounced',
  'requests that failed because of credits yesterday',
  'everything my developers need to fix',
];
