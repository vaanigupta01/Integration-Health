import {
  CREDITS, DAY, ERROR_WEBHOOK, HOUR, IST_OFFSET_MIN, MIN, NEW_WEBHOOK, NOW, OLD_WEBHOOK, OTHER_WEBHOOK,
  SPEED, URL_CHANGE, WF, WINDOW_START_24H, WORKFLOWS, ist, type WorkflowId,
} from './constants';
import { makeRng, type Rng } from './rng';
import type { Attempt, CauseKey, DayAgg, Dataset, DocumentRec, EventRow, Status } from './types';

// ---------------------------------------------------------------------------
// Planted numbers (brief §4.1). Everything on screen is computed from the rows
// these produce; the tests check the rows add up to these.
// ---------------------------------------------------------------------------
export const PLANTED = {
  requests: { total: 4800, succeeded: 4452, warnings: 23, failed: 276, inProgress: 72 },
  requestFailures: { credits: 118, auth401: 52, email_invalid: 21, reviewer_name: 17, no_invitee: 11, stamps: 41, http503: 16 } as Record<string, number>,
  callbacks: { total: 6310, delivered: 5934, retrying: 228, dropped: 148, atRisk: 97, inflightOldUrl: 412 },
  invites: { total: 7950, delivered: 7702, failed: 248, bounce: 96, sms: 90, wa: 62, waFallbackDelivered: 58 },
  p95: { day: 41, peak: 118, baseline: 6 },
};

/** Relative traffic by IST hour of day. */
const HOUR_WEIGHT = [0.5, 0.35, 0.3, 0.3, 0.3, 0.4, 0.7, 1.2, 2.0, 3.2, 4.2, 5.0, 5.2, 4.6, 4.4, 4.6, 4.4, 4.0, 3.2, 2.4, 1.8, 1.4, 1.0, 0.7];

export function istHour(ts: number) {
  return Math.floor(((ts + IST_OFFSET_MIN * MIN) % DAY) / HOUR);
}

type Interval = [number, number];

/** Sample `count` timestamps inside [from, to) following the hourly traffic curve, skipping excluded intervals. */
function sampleTimes(rng: Rng, count: number, from: number, to: number, exclude: Interval[] = []): number[] {
  const slots: { start: number; end: number; w: number; allowed: Interval[] }[] = [];
  for (let t = Math.floor((from + IST_OFFSET_MIN * MIN) / HOUR) * HOUR - IST_OFFSET_MIN * MIN; t < to; t += HOUR) {
    const s = Math.max(t, from), e = Math.min(t + HOUR, to);
    if (e <= s) continue;
    let allowed: Interval[] = [[s, e]];
    for (const [xs, xe] of exclude) {
      allowed = allowed.flatMap(([a, b]): Interval[] => {
        if (xe <= a || xs >= b) return [[a, b]];
        const out: Interval[] = [];
        if (xs > a) out.push([a, xs]);
        if (xe < b) out.push([xe, b]);
        return out;
      });
    }
    const len = allowed.reduce((sum, [a, b]) => sum + (b - a), 0);
    slots.push({ start: s, end: e, w: HOUR_WEIGHT[istHour(s)] * (len / HOUR), allowed });
  }
  const total = slots.reduce((s, x) => s + x.w, 0);
  const raw = slots.map((s) => (s.w / total) * count);
  const alloc = raw.map(Math.floor);
  let rem = count - alloc.reduce((a, b) => a + b, 0);
  raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f).forEach(({ i }) => { if (rem > 0) { alloc[i]++; rem--; } });
  const out: number[] = [];
  slots.forEach((slot, i) => {
    const len = slot.allowed.reduce((sum, [a, b]) => sum + (b - a), 0);
    for (let k = 0; k < alloc[i]; k++) {
      let r = rng.next() * len;
      for (const [a, b] of slot.allowed) {
        if (r < b - a) { out.push(Math.floor(a + r)); break; }
        r -= b - a;
      }
    }
  });
  return out;
}

function uniformTimes(rng: Rng, count: number, from: number, to: number) {
  return Array.from({ length: count }, () => Math.floor(rng.range(from, to)));
}

// --- people ------------------------------------------------------------------
const FIRST = ['Aarav', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Sneha', 'Arjun', 'Kavya', 'Rahul', 'Meera', 'Aditya', 'Pooja', 'Karan', 'Isha', 'Siddharth', 'Nisha', 'Manish', 'Divya', 'Harsh', 'Ritika', 'Nikhil', 'Tanvi', 'Amit', 'Shreya', 'Varun', 'Neha', 'Sanjay', 'Aisha', 'Deepak', 'Lakshmi', 'Imran', 'Farah', 'Gaurav', 'Swati', 'Rajesh', 'Anjali', 'Suresh', 'Preeti', 'Kunal', 'Jyoti'];
const LAST = ['Sharma', 'Patel', 'Iyer', 'Reddy', 'Nair', 'Gupta', 'Singh', 'Kulkarni', 'Desai', 'Joshi', 'Menon', 'Rao', 'Verma', 'Shah', 'Pillai', 'Banerjee', 'Chatterjee', 'Kapoor', 'Mehta', 'Bhat', 'Khan', 'Das', 'Pawar', 'Jain', 'Agarwal', 'Shetty', 'Naidu', 'Malhotra', 'Thakur', 'Saxena'];
const CONSUMER_DOMAINS = ['gmail.com', 'gmail.com', 'gmail.com', 'yahoo.co.in', 'outlook.com', 'rediffmail.com', 'hotmail.com'];
const DEALER_DOMAINS = ['meridianmotors.in', 'shivautoworld.com', 'prakashmotors.co.in', 'vegawheels.in', 'gmail.com'];
const VENDOR_DOMAINS = ['nimbusinfotech.com', 'clearpathlogistics.in', 'brightsparkservices.com', 'zenithfacility.in'];

function person(rng: Rng, wf: WorkflowId, opts: { domain?: string; excludeDomain?: string } = {}) {
  const f = rng.pick(FIRST), l = rng.pick(LAST);
  let domain = opts.domain;
  if (!domain) {
    const pool = wf === 'dealer' ? DEALER_DOMAINS : wf === 'vendor_nda' ? VENDOR_DOMAINS : CONSUMER_DOMAINS;
    do domain = rng.pick(pool); while (domain === opts.excludeDomain);
  }
  const local = domain.includes('gmail') || domain.includes('yahoo') || domain.includes('outlook') || domain.includes('rediff') || domain.includes('hotmail')
    ? `${f}.${l}${rng.int(1, 99)}`.toLowerCase()
    : `${f[0]}.${l}`.toLowerCase();
  return {
    signerName: `${f} ${l}`,
    signerEmail: `${local}@${domain}`,
    signerPhone: `+91 ${rng.pick(['98', '99', '97', '96', '95', '93', '90', '88', '87', '81', '70'])}${rng.int(100, 999)} ${rng.int(10000, 99999)}`,
  };
}

const IRN_PREFIX: Record<WorkflowId, string> = { retail_loan: 'KF/RL', dealer: 'KF/DA', offer_letter: 'KF/HR/OL', vendor_nda: 'KF/PR/NDA' };

function wfPick(rng: Rng, excl: WorkflowId[] = []): WorkflowId {
  const list = WORKFLOWS.filter((w) => !excl.includes(w.id));
  return rng.weighted(list.map((w) => w.id), list.map((w) => w.share));
}

const VALIDATION_ISSUE = 'ISS-7';
export const CAUSE_ISSUE: Record<CauseKey, string | undefined> = {
  cb404: 'ISS-1', stamps: 'ISS-2', credits: 'ISS-3', auth401: 'ISS-4', bounce: 'ISS-5',
  email_invalid: VALIDATION_ISSUE, reviewer_name: VALIDATION_ISSUE, no_invitee: VALIDATION_ISSUE,
  sms: 'ISS-8', wa: 'ISS-8', http503: 'ISS-9', gps_warn: undefined,
};

// ---------------------------------------------------------------------------
export function generateProduction(): Dataset {
  const rng = makeRng(20261217);
  const rows: EventRow[] = [];
  let seq = 0;
  const irnSeq: Record<WorkflowId, number> = { retail_loan: 418_200, dealer: 22_410, offer_letter: 9_870, vendor_nda: 5_120 };
  const nextIrn = (wf: WorkflowId) => `${IRN_PREFIX[wf]}/2612/${String(++irnSeq[wf]).padStart(6, '0')}`;
  const evtId = (p: string) => `${p}_${String(++seq).padStart(5, '0')}${rng.id(4, 'abcdefghjkmnpqrstuvwxyz23456789')}`;

  // ---------------- API requests ----------------
  const reqBase = (ts: number, wf: WorkflowId, status: Status, cause?: CauseKey, p?: ReturnType<typeof person>): EventRow => {
    const pp = p ?? person(rng, wf);
    const code = cause ? String(cause === 'credits' ? 402 : cause === 'auth401' ? 401 : cause === 'http503' ? 503 : cause === 'stamps' ? 422 : 400) : status === 'in_progress' ? '202' : '200';
    return {
      id: evtId('evt'),
      stream: 'request',
      ts,
      workflow: wf,
      status,
      cause,
      issueId: cause ? CAUSE_ISSUE[cause] : status === 'in_progress' ? 'ISS-6' : undefined,
      requestId: `req_${rng.id(14)}`,
      documentId: status === 'failed' ? undefined : rng.id(10),
      irn: nextIrn(wf),
      ...pp,
      attempts: [{ at: ts, code, ok: !cause, note: status === 'in_progress' ? 'Accepted · still processing' : undefined }],
    };
  };

  const creditsWin: Interval = [ist(-1, 16, 5), ist(-1, 17, 30)];
  const batchWin: Interval = [ist(0, 2, 10), ist(0, 2, 40)];
  const stampsFrom = ist(0, 8, 2);

  for (const ts of uniformTimes(rng, 118, ...creditsWin)) rows.push(reqBase(ts, wfPick(rng), 'failed', 'credits'));
  for (const ts of uniformTimes(rng, 52, ...batchWin)) rows.push(reqBase(ts, 'dealer', 'failed', 'auth401'));
  const validation: CauseKey[] = [...Array(21).fill('email_invalid'), ...Array(17).fill('reviewer_name'), ...Array(11).fill('no_invitee')];
  sampleTimes(rng, 49, WINDOW_START_24H, NOW, [creditsWin]).forEach((ts, i) => {
    const cause = validation[i];
    const wf = cause === 'reviewer_name' ? rng.pick<WorkflowId>(['retail_loan', 'dealer', 'retail_loan']) : wfPick(rng, ['retail_loan']);
    const p = person(rng, wf);
    if (cause === 'email_invalid') p.signerEmail = rng.pick([`${p.signerEmail.split('@')[0]}@gmail,com`, `${p.signerEmail.split('@')[0]}gmail.com`, `${p.signerEmail.split('@')[0]}@@outlook.com`, `${p.signerEmail.split('@')[0]}@yahoo.co.in `]);
    if (cause === 'reviewer_name') p.signerName = rng.pick([`${p.signerName} 2`, `${p.signerName}.`, `Mr. ${p.signerName} (Guarantor)`, `${p.signerName} #`]);
    if (cause === 'no_invitee') { p.signerName = '—'; p.signerEmail = '—'; p.signerPhone = '—'; }
    rows.push(reqBase(ts, wf, 'failed', cause, p));
  });
  for (const ts of sampleTimes(rng, 41, stampsFrom, NOW)) rows.push(reqBase(ts, 'retail_loan', 'failed', 'stamps'));
  for (const ts of sampleTimes(rng, 16, WINDOW_START_24H, NOW, [creditsWin])) rows.push(reqBase(ts, wfPick(rng), 'failed', 'http503'));
  for (const ts of uniformTimes(rng, 72, SPEED.peakStart, SPEED.peakEnd)) rows.push(reqBase(ts, wfPick(rng), 'in_progress'));

  // Succeeded requests: never inside the credit outage, never Dealer inside the batch window.
  const succTimes = sampleTimes(rng, PLANTED.requests.succeeded, WINDOW_START_24H, NOW, [creditsWin]);
  const succRows: EventRow[] = succTimes.map((ts) => {
    const inBatch = ts >= batchWin[0] && ts < batchWin[1];
    return reqBase(ts, wfPick(rng, inBatch ? ['dealer'] : []), 'succeeded');
  });
  // 23 Offer Letters succeeded with a warning (GPS ignored).
  const olCandidates = rng.shuffle(succRows.filter((r) => r.workflow === 'offer_letter'));
  for (const r of olCandidates.slice(0, PLANTED.requests.warnings)) {
    r.status = 'warning';
    r.cause = 'gps_warn';
    r.attempts[0].note = 'status: 1 · warning: gps.restriction.ignored';
  }

  // Creation time (ms). Build so the nearest-rank p95 over the day is exactly 41s and over the 11:00–13:00 peak exactly 118s.
  const inPeak = (ts: number) => ts >= SPEED.peakStart && ts < SPEED.peakEnd;
  const peak = rng.shuffle(succRows.filter((r) => inPeak(r.ts)));
  const rest = rng.shuffle(succRows.filter((r) => !inPeak(r.ts)));
  const N = succRows.length;
  const aboveDay = N - Math.ceil(0.95 * N); // values strictly above the day p95
  const P = peak.length;
  const abovePeak = P - Math.ceil(0.95 * P);
  const midPeak = aboveDay - abovePeak - 1; // peak values between 41s and 118s
  peak.forEach((r, i) => {
    let s: number;
    if (i < abovePeak) s = rng.range(119, 186);
    else if (i === abovePeak) s = 118;
    else if (i <= abovePeak + midPeak) s = rng.range(42, 117);
    else s = rng.range(9, 39.5);
    r.durationMs = Math.round(s * 1000);
  });
  rest.forEach((r, i) => {
    // One request just after the peak sits exactly on the day p95.
    let s: number;
    if (i === 0) s = 41;
    else {
      const shoulder = r.ts >= SPEED.peakEnd && r.ts < SPEED.peakEnd + HOUR;
      s = shoulder ? rng.range(5, 24) : Math.min(9.5, 1.6 + Math.pow(rng.next(), 2.2) * 7.2);
    }
    r.durationMs = Math.round(s * 1000);
  });
  rows.push(...succRows);
  for (const r of rows) {
    if (r.stream !== 'request' || r.durationMs) continue;
    r.durationMs = r.status === 'in_progress' ? undefined : Math.round(rng.range(180, 900));
  }

  // ---------------- Documents on the old webhook URL ----------------
  const documents: DocumentRec[] = [];
  for (let i = 0; i < PLANTED.callbacks.inflightOldUrl; i++) {
    documents.push({ id: rng.id(10), workflow: 'retail_loan', sentAt: Math.floor(rng.range(ist(-4, 10, 0), URL_CHANGE.at - MIN)), callbackUrl: OLD_WEBHOOK, completed: false });
  }
  const docIrn = new Map(documents.map((d) => [d.id, nextIrn('retail_loan')]));
  const docPerson = new Map(documents.map((d) => [d.id, person(rng, 'retail_loan')]));

  // ---------------- Callbacks ----------------
  const cbRow = (ts: number, wf: WorkflowId, status: Status, eventType: EventRow['eventType'], url: string, docId?: string): EventRow => {
    const attempts: Attempt[] = [];
    if (status === 'succeeded') attempts.push({ at: ts, code: '200', ok: true });
    else {
      const sched = [ts, ts + 2_000, ts + HOUR, ts + 4 * HOUR];
      const labels = ['Attempt 1', 'Immediate retry', 'Retry after 1 h', 'Retry after 3 h more'];
      sched.forEach((at, i) => {
        if (at <= NOW) attempts.push({ at, code: '404', ok: false, note: labels[i] });
        else attempts.push({ at, code: '—', ok: false, note: labels[i], scheduled: true });
      });
    }
    const docId2 = docId ?? rng.id(10);
    const p = docId ? docPerson.get(docId)! : person(rng, wf);
    return {
      id: evtId('cb'),
      stream: 'callback',
      ts,
      workflow: wf,
      status,
      cause: status === 'succeeded' ? undefined : 'cb404',
      issueId: status === 'succeeded' ? undefined : 'ISS-1',
      documentId: docId2,
      irn: docId ? docIrn.get(docId)! : nextIrn(wf),
      ...p,
      attempts,
      eventType,
      callbackUrl: url,
    };
  };

  // Failed callbacks: 148 dropped (first attempt 09:15–11:00, all 4 attempts done) and 228 still retrying (11:00–15:00).
  const dropTimes = uniformTimes(rng, PLANTED.callbacks.dropped, URL_CHANGE.firstFailure, NOW - 4 * HOUR);
  const retryTimes = uniformTimes(rng, PLANTED.callbacks.retrying, NOW - 4 * HOUR + 1_000, NOW - 2 * MIN);
  const failed = [...dropTimes.map((t) => ({ t, s: 'dropped' as Status })), ...retryTimes.map((t) => ({ t, s: 'retrying' as Status }))];
  rng.shuffle(failed);
  const docs = rng.shuffle([...documents]);
  failed.forEach(({ t, s }, i) => {
    if (i < PLANTED.callbacks.atRisk) {
      const d = docs[i];
      d.completed = true;
      rows.push(cbRow(t, 'retail_loan', s, 'document.completed', OLD_WEBHOOK, d.id));
    } else {
      const d = docs[PLANTED.callbacks.atRisk + ((i * 7) % (docs.length - PLANTED.callbacks.atRisk))];
      rows.push(cbRow(t, 'retail_loan', s, rng.next() < 0.93 ? 'invitee.signed' : 'invitee.rejected', OLD_WEBHOOK, d.id));
    }
  });

  // Delivered callbacks.
  for (const ts of sampleTimes(rng, PLANTED.callbacks.delivered, WINDOW_START_24H, NOW)) {
    const afterChange = ts >= URL_CHANGE.deployAt;
    const wf = rng.weighted(WORKFLOWS.map((w) => w.id), WORKFLOWS.map((w) => (w.id === 'retail_loan' && afterChange ? 0.12 : w.share)));
    const et = rng.weighted(['invitee.signed', 'document.completed', 'invitee.rejected'] as const, [0.58, 0.39, 0.03]);
    const url = wf === 'retail_loan' ? (et === 'invitee.rejected' ? ERROR_WEBHOOK : afterChange ? NEW_WEBHOOK : OLD_WEBHOOK) : OTHER_WEBHOOK[wf];
    rows.push(cbRow(ts, wf, 'succeeded', et, url));
  }

  // ---------------- Invite delivery ----------------
  const invRow = (ts: number, wf: WorkflowId, channel: 'email' | 'sms' | 'whatsapp', status: Status, cause?: CauseKey, p?: ReturnType<typeof person>, note?: string): EventRow => {
    const pp = p ?? person(rng, wf, { excludeDomain: 'meridianmotors.in' });
    const ok = status === 'succeeded';
    const failCode = cause === 'bounce' ? '550 5.7.1 Message rejected by policy' : cause === 'sms' ? 'DLR: UNDELIV' : cause === 'wa' ? '131026 not a WhatsApp user' : '';
    return {
      id: evtId('inv'),
      stream: 'invite',
      ts,
      workflow: wf,
      status,
      cause,
      issueId: cause ? CAUSE_ISSUE[cause] : undefined,
      documentId: rng.id(10),
      irn: nextIrn(wf),
      ...pp,
      channel,
      attempts: [
        { at: ts, code: 'sent', ok: true, note: `Invite sent by ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : 'email'}` },
        { at: ts + rng.int(3_000, 90_000), code: ok ? 'delivered' : failCode, ok, note: ok ? 'Delivered' : 'Not delivered' },
      ],
      note,
    };
  };
  for (const ts of sampleTimes(rng, PLANTED.invites.bounce, WINDOW_START_24H, NOW)) rows.push(invRow(ts, 'dealer', 'email', 'failed', 'bounce', person(rng, 'dealer', { domain: 'meridianmotors.in' })));
  for (const ts of sampleTimes(rng, PLANTED.invites.sms, WINDOW_START_24H, NOW)) rows.push(invRow(ts, wfPick(rng), 'sms', 'failed', 'sms'));
  sampleTimes(rng, PLANTED.invites.wa, WINDOW_START_24H, NOW).forEach((ts, i) =>
    rows.push(invRow(ts, wfPick(rng), 'whatsapp', 'failed', 'wa', undefined, i < PLANTED.invites.waFallbackDelivered ? 'Fell back to SMS · delivered' : 'Fell back to SMS · not delivered')));
  for (const ts of sampleTimes(rng, PLANTED.invites.delivered, WINDOW_START_24H, NOW)) {
    const wf = wfPick(rng);
    rows.push(invRow(ts, wf, rng.weighted(['email', 'sms', 'whatsapp'] as const, [0.55, 0.28, 0.17]), 'succeeded'));
  }

  rows.sort((a, b) => b.ts - a.ts);
  return { env: 'production', rows, documents, history: makeHistory(rng, false) };
}

/** 30 calm days before the 24h window (aggregates only). */
function makeHistory(rng: Rng, sandbox: boolean): DayAgg[] {
  const out: DayAgg[] = [];
  for (let i = 30; i >= 1; i--) {
    const dayStart = WINDOW_START_24H - i * DAY;
    if (sandbox) {
      const req = rng.int(30, 55);
      const failedReq = i === 3 ? 1 : 0; // last sandbox failure 3 days ago
      const cb = rng.int(40, 70), inv = rng.int(50, 80);
      out.push({ dayStart, requests: req, reqSucceeded: req - failedReq, reqFailed: failedReq, callbacks: cb, cbDelivered: cb, cbFailed: 0, invites: inv, invDelivered: inv, invFailed: 0, p95s: +rng.range(4.5, 6.5).toFixed(1) });
      continue;
    }
    const requests = rng.int(4480, 4720);
    const rate = rng.range(0.986, 0.992);
    const reqSucceeded = Math.round(requests * rate);
    const callbacks = rng.int(5950, 6250);
    const cbFailed = rng.int(52, 62);
    const invites = rng.int(7600, 7950);
    const invFailed = Math.round(invites * rng.range(0.012, 0.019));
    out.push({ dayStart, requests, reqSucceeded, reqFailed: requests - reqSucceeded, callbacks, cbDelivered: callbacks - cbFailed, cbFailed, invites, invDelivered: invites - invFailed, invFailed, p95s: +rng.range(5.4, 6.6).toFixed(1) });
  }
  return out;
}

export const SANDBOX_LAST_FAILURE = ist(-3, 11, 42);

export function generateSandbox(): Dataset {
  const rng = makeRng(777);
  const rows: EventRow[] = [];
  let seq = 0;
  const mk = (stream: EventRow['stream'], ts: number): EventRow => {
    const wf = wfPick(rng);
    const p = person(rng, wf, { excludeDomain: 'meridianmotors.in' });
    return {
      id: `sbx_${String(++seq).padStart(4, '0')}`,
      stream, ts, workflow: wf, status: 'succeeded',
      requestId: stream === 'request' ? `req_${rng.id(14)}` : undefined,
      documentId: rng.id(10), irn: `TEST/${WF[wf].profileId}/${1000 + seq}`, ...p,
      attempts: [{ at: ts, code: stream === 'invite' ? 'delivered' : '200', ok: true }],
      channel: stream === 'invite' ? rng.pick(['email', 'sms', 'whatsapp'] as const) : undefined,
      eventType: stream === 'callback' ? rng.pick(['invitee.signed', 'document.completed'] as const) : undefined,
      callbackUrl: stream === 'callback' ? 'https://staging-api.kestrelfin.in/hooks/leegality' : undefined,
      durationMs: stream === 'request' ? rng.int(2200, 6100) : undefined,
    };
  };
  for (const ts of sampleTimes(rng, 42, WINDOW_START_24H, NOW)) rows.push(mk('request', ts));
  for (const ts of sampleTimes(rng, 57, WINDOW_START_24H, NOW)) rows.push(mk('callback', ts));
  for (const ts of sampleTimes(rng, 66, WINDOW_START_24H, NOW)) rows.push(mk('invite', ts));
  rows.sort((a, b) => b.ts - a.ts);
  return { env: 'sandbox', rows, documents: [], history: makeHistory(rng, true) };
}

export { CREDITS };
