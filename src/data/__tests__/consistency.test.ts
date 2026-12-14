import { describe, expect, it } from 'vitest';
import { CREDITS, NOW, SPEED, WINDOW_START_24H } from '../constants';
import { generateProduction, generateSandbox, PLANTED } from '../generate';
import { ISSUES } from '../issues';
import {
  callbackAnomaly, callbackStats, creditRunwayDays, docsAtRisk, failuresByCause, inflightOnOldUrl, inviteStats,
  liveIssues, p95Seconds, requestStats, totalFailures, workflowHealth,
} from '../selectors';

const ds = generateProduction();
const rows = ds.rows;

describe('deterministic data', () => {
  it('is identical on every generation', () => {
    const again = generateProduction();
    expect(again.rows.length).toBe(rows.length);
    expect(again.rows.slice(0, 50)).toEqual(rows.slice(0, 50));
  });
  it('every row sits inside the 24h window', () => {
    expect(rows.every((r) => r.ts >= WINDOW_START_24H && r.ts < NOW)).toBe(true);
  });
});

describe('API requests (§4.1)', () => {
  const s = requestStats(rows);
  it('statuses sum to 4,800', () => {
    expect(s.total).toBe(4800);
    expect(s.succeeded + s.failed + s.inProgress).toBe(4800);
    expect(s.succeeded).toBe(4452);
    expect(s.warnings).toBe(23);
    expect(s.failed).toBe(276);
    expect(s.inProgress).toBe(72);
  });
  it('success rate = succeeded ÷ (succeeded + failed) = 94.2%', () => {
    expect((s.successRate * 100).toFixed(1)).toBe('94.2');
  });
  it('failure causes sum to 276 and match the planted counts', () => {
    const failed = rows.filter((r) => r.stream === 'request' && r.status === 'failed');
    const by: Record<string, number> = {};
    failed.forEach((r) => (by[r.cause!] = (by[r.cause!] ?? 0) + 1));
    expect(by).toEqual(PLANTED.requestFailures);
    expect(Object.values(by).reduce((a, b) => a + b, 0)).toBe(276);
  });
  it('credit failures sit in 16:05–17:30 yesterday with no successes inside it', () => {
    const credits = rows.filter((r) => r.cause === 'credits');
    const lo = Math.min(...credits.map((r) => r.ts)), hi = Math.max(...credits.map((r) => r.ts));
    expect(rows.some((r) => r.stream === 'request' && r.status !== 'failed' && r.ts >= lo && r.ts <= hi)).toBe(false);
  });
  it('401s are all Dealer Agreement in the 02:10–02:40 batch; stamps all Retail Loan', () => {
    expect(rows.filter((r) => r.cause === 'auth401').every((r) => r.workflow === 'dealer')).toBe(true);
    expect(rows.filter((r) => r.cause === 'stamps').every((r) => r.workflow === 'retail_loan')).toBe(true);
  });
  it('in-progress requests are all from the 11:00–13:00 peak and older than 2 minutes', () => {
    const ip = rows.filter((r) => r.status === 'in_progress');
    expect(ip.every((r) => r.ts >= SPEED.peakStart && r.ts < SPEED.peakEnd && NOW - r.ts > 120_000)).toBe(true);
  });
});

describe('speed', () => {
  it('p95 is 41s over 24h and 118s at the 11:00–13:00 peak', () => {
    expect(p95Seconds(rows)).toBe(41);
    expect(p95Seconds(rows, SPEED.peakStart, SPEED.peakEnd)).toBe(118);
  });
  it('7-day baseline p95 is about 6s', () => {
    const b = ds.history.slice(-7);
    expect(Math.round(b.reduce((s, d) => s + d.p95s, 0) / b.length)).toBe(6);
  });
});

describe('callbacks', () => {
  const c = callbackStats(rows);
  it('5,934 + 228 + 148 = 6,310', () => {
    expect([c.delivered, c.retrying, c.dropped, c.total]).toEqual([5934, 228, 148, 6310]);
    expect(c.delivered + c.retrying + c.dropped).toBe(c.total);
    expect((c.rate * 100).toFixed(1)).toBe('94.0');
  });
  it('97 documents at risk; 412 in-flight documents on the old URL', () => {
    expect(docsAtRisk(rows).size).toBe(97);
    expect(inflightOnOldUrl(ds.documents)).toBe(412);
  });
  it('every failed callback is a 404 on Retail Loan after 09:15', () => {
    const f = rows.filter((r) => r.stream === 'callback' && r.status !== 'succeeded');
    expect(f.length).toBe(376);
    expect(f.every((r) => r.cause === 'cb404' && r.workflow === 'retail_loan')).toBe(true);
  });
  it('dropped callbacks have used all 4 attempts; retrying ones still have one scheduled', () => {
    expect(rows.filter((r) => r.status === 'dropped').every((r) => r.attempts.length === 4 && r.attempts.every((a) => !a.scheduled))).toBe(true);
    expect(rows.filter((r) => r.status === 'retrying').every((r) => r.attempts.some((a) => a.scheduled))).toBe(true);
  });
  it('anomaly marker: callback failures are 25–30× the 7-day usual', () => {
    const a = callbackAnomaly(ds);
    expect(a.multiplier).toBeGreaterThanOrEqual(25);
    expect(a.multiplier).toBeLessThanOrEqual(30);
  });
});

describe('invites', () => {
  const i = inviteStats(rows);
  it('7,702 + 248 = 7,950 at 96.9%', () => {
    expect([i.delivered, i.failed, i.total]).toEqual([7702, 248, 7950]);
    expect((i.rate * 100).toFixed(1)).toBe('96.9');
  });
  it('96 + 90 + 62 = 248, bounces all at meridianmotors.in', () => {
    expect([i.byCause.bounce, i.byCause.sms, i.byCause.wa]).toEqual([96, 90, 62]);
    expect(rows.filter((r) => r.cause === 'bounce').every((r) => r.signerEmail.endsWith('@meridianmotors.in'))).toBe(true);
    expect(rows.filter((r) => r.stream === 'invite' && r.status === 'succeeded' && r.channel === 'email').some((r) => r.signerEmail.endsWith('@meridianmotors.in'))).toBe(false);
    expect(rows.filter((r) => r.cause === 'wa' && r.note?.includes('· delivered')).length).toBe(58);
  });
});

describe('totals, issues and credits', () => {
  it('total failures = 276 + 376 + 248 = 900', () => {
    expect(totalFailures(rows)).toBe(900);
  });
  it('9 issues: the 8 failure issues cover all 900 failures; issue counts match their rows', () => {
    const live = liveIssues(rows);
    expect(live.length).toBe(9);
    const expected: Record<string, number> = { 'ISS-1': 376, 'ISS-2': 41, 'ISS-3': 118, 'ISS-4': 52, 'ISS-5': 96, 'ISS-6': 72, 'ISS-7': 49, 'ISS-8': 152, 'ISS-9': 16 };
    for (const iss of live) {
      expect(iss.open, iss.id).toBe(expected[iss.id]);
      expect(rows.filter((r) => r.issueId === iss.id).length).toBe(iss.open);
    }
    const failureIssueSum = live.filter((x) => x.id !== 'ISS-6').reduce((s, x) => s + x.open, 0);
    expect(failureIssueSum).toBe(900);
    expect(ISSUES.map((x) => x.id)).toEqual(['ISS-1', 'ISS-2', 'ISS-3', 'ISS-4', 'ISS-5', 'ISS-6', 'ISS-7', 'ISS-8', 'ISS-9']);
  });
  it('runway = 1,140 ÷ 610 ≈ 1.9 days', () => {
    expect(CREDITS.dailyUse7d.reduce((a, b) => a + b, 0) / 7).toBe(610);
    expect(creditRunwayDays()).toBeCloseTo(1140 / 610, 10);
    expect(creditRunwayDays().toFixed(1)).toBe('1.9');
  });
  it('failures by cause sums to 900', () => {
    expect(failuresByCause(rows).reduce((s, x) => s + x.count, 0)).toBe(900);
  });
  it('Retail Loan Agreement is the worst workflow', () => {
    const wh = workflowHealth(rows);
    const worst = [...wh].sort((a, b) => b.failures - a.failures)[0];
    expect(worst.workflow.id).toBe('retail_loan');
    expect(worst.atRisk).toBe(97);
  });
  it('7d and 30d history is a calm 98.6–99.2% baseline around 4,600 requests a day', () => {
    for (const d of ds.history) {
      const r = d.reqSucceeded / d.requests;
      expect(r).toBeGreaterThanOrEqual(0.9855);
      expect(r).toBeLessThanOrEqual(0.9925);
      expect(Math.abs(d.requests - 4600)).toBeLessThan(200);
    }
  });
});

describe('sandbox', () => {
  it('is all healthy', () => {
    const sb = generateSandbox();
    expect(totalFailures(sb.rows)).toBe(0);
    expect(requestStats(sb.rows).successRate).toBe(1);
  });
});

describe('Ask AI (rule-based parser)', () => {
  it('maps the four example prompts to filters', async () => {
    const { parseAsk, matches } = await import('../filters');
    const count = (q: string) => rows.filter((r) => matches(r, parseAsk(q).filters)).length;
    const a = parseAsk('failed callbacks for loan agreements today').filters;
    expect([a.stream, a.workflows, a.time]).toEqual(['callback', ['retail_loan'], 'today']);
    expect(count('failed callbacks for loan agreements today')).toBe(376);
    expect(count('invites that bounced')).toBe(96);
    expect(count('requests that failed because of credits yesterday')).toBe(118);
    expect(count('everything my developers need to fix')).toBe(49 + 52);
  });
});
