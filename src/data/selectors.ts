import { CREDITS, DAY, HOUR, NOW, OLD_WEBHOOK, SPEED, URL_CHANGE, WINDOW_START_24H, WORKFLOWS, type WorkflowId } from './constants';
import { CATALOG } from './catalog';
import { ISSUES, SEVERITY_ORDER, type IssueMeta } from './issues';
import type { CauseKey, Dataset, DayAgg, DocumentRec, EventRow, RangeKey, Status, Stream } from './types';

export const OPEN_STATUSES: Status[] = ['failed', 'retrying', 'dropped', 'in_progress'];
export const isFailure = (r: EventRow) => r.status === 'failed' || r.status === 'retrying' || r.status === 'dropped';
export const isOpen = (r: EventRow) => OPEN_STATUSES.includes(r.status);

export function percentile(values: number[], p: number) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil(p * s.length) - 1)];
}

export function requestStats(rows: EventRow[]) {
  let total = 0, succeeded = 0, warnings = 0, failed = 0, inProgress = 0;
  for (const r of rows) {
    if (r.stream !== 'request') continue;
    total++;
    if (r.status === 'succeeded') succeeded++;
    else if (r.status === 'warning') { succeeded++; warnings++; }
    else if (r.status === 'failed') failed++;
    else if (r.status === 'in_progress') inProgress++;
  }
  return { total, succeeded, warnings, failed, inProgress, successRate: succeeded + failed ? succeeded / (succeeded + failed) : 1 };
}

export function callbackStats(rows: EventRow[]) {
  let total = 0, delivered = 0, retrying = 0, dropped = 0;
  for (const r of rows) {
    if (r.stream !== 'callback') continue;
    total++;
    if (r.status === 'succeeded') delivered++;
    else if (r.status === 'retrying') retrying++;
    else if (r.status === 'dropped') dropped++;
  }
  return { total, delivered, retrying, dropped, failed: retrying + dropped, rate: total ? delivered / total : 1 };
}

export function inviteStats(rows: EventRow[]) {
  let total = 0, delivered = 0, failed = 0;
  const byCause: Partial<Record<CauseKey, number>> = {};
  for (const r of rows) {
    if (r.stream !== 'invite') continue;
    total++;
    if (r.status === 'succeeded') delivered++;
    else if (r.status === 'failed') { failed++; if (r.cause) byCause[r.cause] = (byCause[r.cause] ?? 0) + 1; }
  }
  return { total, delivered, failed, byCause, rate: total ? delivered / total : 1 };
}

/** Signed/completed documents whose completion callback never reached the client. */
export function docsAtRisk(rows: EventRow[]) {
  const ids = new Set<string>();
  for (const r of rows) if (r.stream === 'callback' && r.eventType === 'document.completed' && (r.status === 'retrying' || r.status === 'dropped') && r.documentId) ids.add(r.documentId);
  return ids;
}

export const inflightOnOldUrl = (docs: DocumentRec[]) => docs.filter((d) => d.callbackUrl === OLD_WEBHOOK).length;

export function p95Seconds(rows: EventRow[], from = WINDOW_START_24H, to = NOW) {
  const v = rows.filter((r) => r.stream === 'request' && (r.status === 'succeeded' || r.status === 'warning') && r.durationMs && r.ts >= from && r.ts < to).map((r) => r.durationMs! / 1000);
  return percentile(v, 0.95);
}

export const avgDailyCreditUse = () => CREDITS.dailyUse7d.reduce((a, b) => a + b, 0) / CREDITS.dailyUse7d.length;
export const creditRunwayDays = () => CREDITS.balance / avgDailyCreditUse();

/** Prior 7 calm days (before the 24h window). */
export const baseline7 = (h: DayAgg[]) => h.slice(-7);

export function callbackAnomaly(ds: Dataset) {
  const since = URL_CHANGE.deployAt;
  const failures = ds.rows.filter((r) => r.stream === 'callback' && r.cause === 'cb404' && r.ts >= since).length;
  const originalFailures = ds.rows.filter((r) => r.stream === 'callback' && r.ts >= since && r.attempts.some((a) => !a.ok && !a.scheduled)).length;
  const hours = (NOW - since) / HOUR;
  const base = baseline7(ds.history);
  const basePerHour = base.reduce((s, d) => s + d.cbFailed, 0) / base.length / 24;
  const n = basePerHour ? originalFailures / hours / basePerHour : 0;
  return { multiplier: n, failuresSince: originalFailures, currentFailures: failures, basePerHour, perHour: originalFailures / hours };
}

// ----- window aggregates (24h rows + history for 7d / 30d) -----
export function rangeDays(range: RangeKey) { return range === '24h' ? 0 : range === '7d' ? 6 : 29; }

export function windowKpis(ds: Dataset, range: RangeKey) {
  const req = requestStats(ds.rows), cb = callbackStats(ds.rows), inv = inviteStats(ds.rows);
  const extra = ds.history.slice(ds.history.length - rangeDays(range));
  const add = (k: keyof DayAgg) => extra.reduce((s, d) => s + (d[k] as number), 0);
  const reqSucc = req.succeeded + add('reqSucceeded'), reqFail = req.failed + add('reqFailed');
  const cbTotal = cb.total + add('callbacks'), cbDel = cb.delivered + add('cbDelivered');
  const invTotal = inv.total + add('invites'), invDel = inv.delivered + add('invDelivered');
  return {
    apiSuccessRate: reqSucc / (reqSucc + reqFail),
    reqTotal: req.total + add('requests'),
    reqSucceeded: reqSucc,
    reqFailed: reqFail,
    callbackRate: cbDel / cbTotal,
    cbTotal, cbDelivered: cbDel, cbFailed: cbTotal - cbDel,
    inviteRate: invDel / invTotal,
    invTotal, invDelivered: invDel, invFailed: invTotal - invDel,
    req, cb, inv,
  };
}

// ----- chart series -----
export interface Bucket { label: string; start: number; succeeded: number; failed: number; inProgress: number; }

export function hourlySeries(rows: EventRow[], stream: Stream): Bucket[] {
  const buckets: Bucket[] = [];
  for (let i = 0; i < 24; i++) {
    const start = WINDOW_START_24H + i * HOUR;
    const d = new Date(start + 330 * 60_000);
    buckets.push({ label: `${String(d.getUTCHours()).padStart(2, '0')}:00`, start, succeeded: 0, failed: 0, inProgress: 0 });
  }
  for (const r of rows) {
    if (r.stream !== stream) continue;
    const i = Math.floor((r.ts - WINDOW_START_24H) / HOUR);
    if (i < 0 || i > 23) continue;
    if (r.status === 'succeeded' || r.status === 'warning') buckets[i].succeeded++;
    else if (r.status === 'in_progress' || r.status === 'retrying') {
      if (stream === 'callback') buckets[i].failed++; else buckets[i].inProgress++;
    } else buckets[i].failed++;
  }
  return buckets;
}

export function dailySeries(ds: Dataset, stream: Stream, range: RangeKey): Bucket[] {
  const days = ds.history.slice(ds.history.length - rangeDays(range));
  const fmt = (t: number) => new Date(t + DAY + 330 * 60_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const out: Bucket[] = days.map((d) => {
    if (stream === 'request') return { label: fmt(d.dayStart), start: d.dayStart, succeeded: d.reqSucceeded, failed: d.reqFailed, inProgress: 0 };
    if (stream === 'callback') return { label: fmt(d.dayStart), start: d.dayStart, succeeded: d.cbDelivered, failed: d.cbFailed, inProgress: 0 };
    return { label: fmt(d.dayStart), start: d.dayStart, succeeded: d.invDelivered, failed: d.invFailed, inProgress: 0 };
  });
  const h = hourlySeries(ds.rows, stream);
  out.push({ label: 'Last 24h', start: WINDOW_START_24H, succeeded: h.reduce((s, b) => s + b.succeeded, 0), failed: h.reduce((s, b) => s + b.failed, 0), inProgress: h.reduce((s, b) => s + b.inProgress, 0) });
  return out;
}

export function failuresByCause(rows: EventRow[]) {
  const counts = new Map<CauseKey, number>();
  for (const r of rows) if (isFailure(r) && r.cause) counts.set(r.cause, (counts.get(r.cause) ?? 0) + 1);
  return [...counts.entries()].map(([cause, count]) => ({ cause, count, entry: CATALOG[cause] })).sort((a, b) => b.count - a.count);
}

export function workflowHealth(rows: EventRow[]) {
  return WORKFLOWS.map((w) => {
    const wr = rows.filter((r) => r.workflow === w.id);
    const req = requestStats(wr), cb = callbackStats(wr), inv = inviteStats(wr);
    const failures = wr.filter(isFailure).length;
    const atRisk = docsAtRisk(wr).size;
    const events = wr.length;
    const health = events ? (events - failures) / events : 1;
    const tone: 'bad' | 'warn' | 'good' = atRisk > 0 || health < 0.95 ? 'bad' : health < 0.985 ? 'warn' : 'good';
    return { workflow: w, requests: req.total, successRate: req.successRate, callbackRate: cb.rate, inviteRate: inv.rate, failures, atRisk, tone };
  });
}

// ----- issues -----
export interface LiveIssue extends IssueMeta { open: number; total: number; status: string; resolved: boolean; }

export function liveIssues(rows: EventRow[]): LiveIssue[] {
  const open = new Map<string, number>(), total = new Map<string, number>();
  for (const r of rows) {
    if (!r.issueId) continue;
    total.set(r.issueId, (total.get(r.issueId) ?? 0) + 1);
    if (isOpen(r)) open.set(r.issueId, (open.get(r.issueId) ?? 0) + 1);
  }
  return ISSUES.map((m) => {
    const o = open.get(m.id) ?? 0, t = total.get(m.id) ?? 0;
    const resolved = t > 0 && o === 0;
    let status = m.baseStatus;
    if (resolved) status = 'Resolved';
    else if (m.id === 'ISS-3') status = `Resolved, ${o} still to retry`;
    return { ...m, open: o, total: t, status, resolved };
  }).sort((a, b) => Number(a.resolved) - Number(b.resolved) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function issueRows(rows: EventRow[], issueId: string) {
  return rows.filter((r) => r.issueId === issueId);
}

export const totalFailures = (rows: EventRow[]) => rows.filter(isFailure).length;

export type { WorkflowId };
