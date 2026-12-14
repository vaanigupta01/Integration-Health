import { motion } from 'framer-motion';
import { AlertOctagon, ArrowRight, ArrowUpRight, Bell, CheckCircle2, ChevronRight, Clock, Coins, FileWarning, Gauge, Mail, Send, ShieldCheck, Sparkles, Timer, Webhook } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { IssueActions } from '../components/IssueActions';
import { PageTitle } from '../components/Shell';
import { AIBadge, AnimatedNumber, InfoTip, SectionTitle, SeverityTag, Segmented, Tooltip, cx } from '../components/ui';
import { CATALOG, KIND_LABEL } from '../data/catalog';
import { CREDITS, HOUR, URL_CHANGE, WINDOW_START_24H } from '../data/constants';
import { filtersToParams } from '../data/filters';
import { SANDBOX_LAST_FAILURE } from '../data/generate';
import {
  avgDailyCreditUse, callbackAnomaly, creditRunwayDays, dailySeries, docsAtRisk, failuresByCause, hourlySeries, liveIssues,
  p95Seconds, totalFailures, windowKpis, workflowHealth, type LiveIssue,
} from '../data/selectors';
import type { Stream } from '../data/types';
import { fmtAgo, fmtTime, fmtWhen, num, pct } from '../lib/format';
import { navigate } from '../lib/router';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';

const STREAM_META: Record<Stream | 'speed', { label: string; Icon: typeof Send }> = {
  request: { label: 'API requests', Icon: Send },
  callback: { label: 'Callbacks', Icon: Webhook },
  invite: { label: 'Invite delivery', Icon: Mail },
  speed: { label: 'Speed', Icon: Gauge },
};

const RANGE_LABEL = { '24h': 'last 24 hours', '7d': 'last 7 days', '30d': 'last 30 days' } as const;

export function Overview() {
  const { ds, range, env } = useStore();
  const sandbox = env === 'sandbox';
  return (
    <div>
      <PageTitle
        title="Overview"
        sub={sandbox ? 'Sandbox · test traffic only' : <>Is anything broken, and what do I do? · <span className="text-ink-700">{RANGE_LABEL[range]}</span> · Production</>}
      />
      {sandbox ? <HealthyBanner /> : <IncidentBanner />}
      <Kpis />
      {!sandbox && <IssuesPanel />}
      <div className="mt-6 grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-5">
        <VolumeChart key={ds.env} />
        <FailuresByCause />
      </div>
      <WorkflowTable />
    </div>
  );
}

function HealthyBanner() {
  return (
    <div className="mb-5 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-ok-bg to-white p-5 ring-1 ring-ok/15">
      <div className="grid size-11 place-items-center rounded-full bg-ok text-white shadow-[0_0_0_6px_rgb(19_122_63/0.12)]"><ShieldCheck size={22} /></div>
      <div>
        <div className="text-[16px] font-semibold text-ink-900">All healthy</div>
        <div className="text-[13px] text-ink-600">No failures in the last 24 hours. Last failure was {fmtAgo(SANDBOX_LAST_FAILURE).replace(' ago', '')} ago ({fmtWhen(SANDBOX_LAST_FAILURE)}, one HTTP 401 while rotating a test token).</div>
      </div>
    </div>
  );
}

function IncidentBanner() {
  const { prod } = useStore();
  const { openIssue } = useUi();
  const live = liveIssues(prod.rows);
  const top = live.find((i) => !i.resolved && i.severity === 'Critical');
  if (!top) {
    return (
      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-3 rounded-2xl bg-ok-bg/70 px-5 py-3.5 ring-1 ring-ok/15">
        <CheckCircle2 size={18} className="text-ok" />
        <span className="text-[13.5px] text-ink-800"><b className="font-semibold">No critical issues.</b> Every document that was signed has reached your system.</span>
      </motion.div>
    );
  }
  return (
    <button onClick={() => openIssue(top.id)} className="group mb-5 flex w-full items-center gap-3.5 rounded-2xl bg-white px-4 md:px-5 py-3.5 text-left shadow-card ring-1 ring-risk/20 hover:ring-risk/40 transition-shadow">
      <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-risk-bg text-risk">
        <span className="absolute inset-0 rounded-full bg-risk/15 animate-ping [animation-duration:2.4s]" />
        <AlertOctagon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2"><SeverityTag severity="Critical" /><span className="text-[14px] font-semibold text-ink-900">{top.title}</span></span>
        <span className="mt-0.5 block text-[12.5px] text-ink-500">Detected at {fmtTime(top.detectedAt)}, {top.detectedNote} · {top.who} should act · Without this dashboard: usually found through an escalation, hours or days later</span>
      </span>
      <span className="hidden sm:flex items-center gap-1 text-[13px] font-medium text-accent group-hover:gap-1.5 transition-all">Fix it <ArrowRight size={14} /></span>
    </button>
  );
}

// ---------------------------------------------------------------- KPIs
function Kpis() {
  const { ds, range, env } = useStore();
  const k = useMemo(() => windowKpis(ds, range), [ds, range]);
  const atRisk = docsAtRisk(ds.rows).size;
  const p95 = p95Seconds(ds.rows);
  const runway = creditRunwayDays();
  const sandbox = env === 'sandbox';
  const goTo = (p: Parameters<typeof filtersToParams>[0]) => navigate('activity', filtersToParams(p));
  const rateTone = (r: number, ok = 0.985) => (r >= ok ? 'good' : r >= 0.95 ? 'warn' : 'bad');

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      <Kpi label="API success rate" tone={rateTone(k.apiSuccessRate)} value={<AnimatedNumber value={k.apiSuccessRate * 100} format={(n) => `${n.toFixed(1)}%`} />}
        sub={<>{num(k.reqFailed)} failed of {num(k.reqSucceeded + k.reqFailed)}{k.req.warnings && range === '24h' ? <><br /><span className="text-warn">{k.req.warnings} succeeded with warnings</span></> : null}</>}
        info={{ t: 'API success rate', d: 'Share of finished API requests that created a document. Succeeded ÷ (succeeded + failed); requests still processing are left out. Calls that succeeded with warnings count as succeeded, but are flagged.', why: 'A failed request means no document exists at all.' }}
        onClick={() => goTo({ stream: 'request', statuses: ['failed'] })} />
      <Kpi label="Callback delivery" tone={rateTone(k.callbackRate)} value={<AnimatedNumber value={k.callbackRate * 100} format={(n) => `${n.toFixed(1)}%`} />}
        sub={<>{num(k.cbFailed)} not delivered of {num(k.cbTotal)}</>}
        info={{ t: 'Callback delivery', d: 'Share of webhook events your server accepted with a 2XX. Delivered ÷ total events. Leegality retries once immediately, after 1 h and after 3 more hours, then stops.', why: 'A failed callback means the document is signed but your system never heard.' }}
        onClick={() => goTo({ stream: 'callback', statuses: ['retrying', 'dropped'] })} />
      <Kpi label="Invite delivery" tone={rateTone(k.inviteRate, 0.98)} value={<AnimatedNumber value={k.inviteRate * 100} format={(n) => `${n.toFixed(1)}%`} />}
        sub={<>{num(k.invFailed)} not delivered of {num(k.invTotal)}</>}
        info={{ t: 'Invite delivery', d: 'Share of email, SMS and WhatsApp invites and reminders confirmed delivered. Delivered ÷ sent, across all documents (today’s Notification Logs show this per document only).', why: '“Sent” is not “received”. Undelivered invites look like signers ignoring you.' }}
        onClick={() => goTo({ stream: 'invite', statuses: ['failed'] })} />
      <Kpi hero={atRisk > 0} label="Documents at risk" tone={atRisk > 0 ? 'risk' : 'good'} value={<AnimatedNumber value={atRisk} />}
        sub={atRisk > 0 ? <>Signed, but your system was never told</> : sandbox ? 'Nothing at risk' : <span className="flex items-center gap-1"><CheckCircle2 size={12} />All signed documents reached you</span>}
        info={{ t: 'Documents at risk', d: 'Documents that are fully signed on Leegality whose completion callback failed (still retrying or dropped). Counted now, not per window.', why: 'These are the “missing transactions” ops find days later: a borrower signed, but the loan never moved.' }}
        onClick={() => goTo({ atRisk: true, stream: 'callback' })} cta={atRisk > 0 ? 'View documents' : undefined} />
      <Kpi label="In progress" tone={p95 > 30 ? 'warn' : 'good'} value={<AnimatedNumber value={k.req.inProgress} />}
        sub={<>p95 creation <b className="font-semibold text-ink-700">{Math.round(p95)}s</b> <span className="text-ink-400">(usually 6s)</span></>}
        info={{ t: 'In progress', d: 'Requests accepted but still being processed into documents, right now. p95 = 95% of documents in the last 24 h were created within this time.', why: 'Slow creation delays invites; requests stuck in progress should not be resent.' }}
        onClick={() => goTo({ stream: 'request', statuses: ['in_progress'] })} />
      <Kpi label="Credit runway" tone={sandbox ? 'good' : runway < 3 ? 'warn' : 'good'} value={sandbox ? <span>Unlimited</span> : <>~<AnimatedNumber value={runway} format={(n) => n.toFixed(1)} /> <span className="text-[15px] font-medium text-ink-500">days</span></>}
        sub={sandbox ? 'Sandbox uses test credits' : <>{num(CREDITS.balance)} left · {num(CREDITS.reserved)} reserved by pending invites</>}
        info={{ t: 'Credit runway', d: `Balance ÷ average daily use over 7 days = ${num(CREDITS.balance)} ÷ ${num(avgDailyCreditUse())} = ${runway.toFixed(2)} days. Credits are reserved when an invite is sent and debited on signing.`, why: 'Running out stops every new request; it happened yesterday at 16:05.' }}
        onClick={() => navigate('alerts')} cta={sandbox ? undefined : 'Alert under 3 days'} />
    </div>
  );
}

type Tone = 'good' | 'warn' | 'bad' | 'risk';
const TONE: Record<Tone, { dot: string; text: string; label: string }> = {
  good: { dot: 'bg-ok', text: 'text-ok', label: 'Healthy' },
  warn: { dot: 'bg-prog-fill', text: 'text-prog', label: 'Watch' },
  bad: { dot: 'bg-fail', text: 'text-fail', label: 'Degraded' },
  risk: { dot: 'bg-risk', text: 'text-risk', label: 'Act now' },
};

function Kpi({ label, value, sub, info, tone, hero, onClick, cta }: { label: string; value: React.ReactNode; sub: React.ReactNode; info: { t: string; d: string; why: string }; tone: Tone; hero?: boolean; onClick?: () => void; cta?: string }) {
  const t = TONE[tone];
  return (
    <div className={cx('group relative flex flex-col rounded-2xl p-3.5 xl:p-4 pb-3.5 transition-shadow min-w-0', hero ? 'bg-gradient-to-b from-[#fff5f3] to-white shadow-[0_0_0_1px_rgb(142_26_18/0.22),0_6px_20px_-8px_rgb(142_26_18/0.25)]' : 'card hover:shadow-[0_0_0_1px_rgb(16_18_27/0.1),0_4px_12px_-4px_rgb(16_18_27/0.08)]')}>
      <div className="flex items-center gap-1.5 min-w-0">
        <span className={cx('text-[12.5px] font-medium whitespace-nowrap truncate', hero ? 'text-risk' : 'text-ink-600')}>{label}</span>
        <InfoTip title={info.t}><span className="block">{info.d}</span><span className="mt-1.5 block text-white/65">Why it matters: {info.why}</span></InfoTip>
      </div>
      <button onClick={onClick} className="mt-2 flex items-end justify-between gap-2 text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none" aria-label={`${label}: open in Activity`}>
        <span className={cx('block font-semibold tracking-[-0.025em] tnum leading-none whitespace-nowrap', hero ? 'text-[34px] text-risk' : 'text-[28px] xl:text-[26px] 2xl:text-[28px] text-ink-900')}>{value}</span>
        <span className={cx('mb-[2px] flex shrink-0 items-center gap-1 text-[11px] font-medium', t.text)}><span className={cx('size-1.5 rounded-full', t.dot)} />{t.label}</span>
      </button>
      <div className="mt-2 text-[12px] leading-snug text-ink-500">{sub}</div>
      {cta && <div className={cx('mt-2.5 flex items-center gap-1 text-[12px] font-medium', hero ? 'text-risk' : 'text-accent')}>{cta}<ArrowUpRight size={12} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></div>}
    </div>
  );
}

// ---------------------------------------------------------------- Issues
function IssuesPanel() {
  const { prod } = useStore();
  const live = useMemo(() => liveIssues(prod.rows), [prod.rows]);
  const failures = totalFailures(prod.rows);
  const failureIssues = live.filter((i) => i.stream !== 'speed' && !i.resolved).length;
  const speed = live.filter((i) => i.stream === 'speed' && !i.resolved).length;
  const resolved = live.filter((i) => i.resolved);
  const open = live.filter((i) => !i.resolved);

  return (
    <section className="mt-6" aria-labelledby="issues-h">
      <SectionTitle
        sub={<>Grouped by error code, workflow, time and endpoint. Each one says who should act. <span className="text-ink-400">Detected within minutes; without this dashboard, usually found through an escalation.</span></>}
        right={<AIBadge label="AI grouped" prod="Clusters failures by code, workflow, time and endpoint, then writes the plain-English summary. Every claim links to its rows." />}>
        <span id="issues-h"><AnimatedNumber value={failures} /> failures grouped into {failureIssues} issue{failureIssues === 1 ? '' : 's'}{speed ? ', plus 1 speed issue' : ''}</span>
      </SectionTitle>
      <div className="card divide-y divide-ink-150 overflow-hidden">
        {open.map((iss) => <IssueRow key={iss.id} issue={iss} />)}
        {open.length === 0 && <div className="p-6 text-center text-[13.5px] text-ink-500">No open issues. Nice.</div>}
      </div>
      {resolved.length > 0 && (
        <details className="mt-3 group">
          <summary className="cursor-pointer list-none text-[12.5px] font-medium text-ink-500 hover:text-ink-800 flex items-center gap-1"><ChevronRight size={14} className="transition-transform group-open:rotate-90" />{resolved.length} resolved in this session</summary>
          <div className="card mt-2 divide-y divide-ink-150 overflow-hidden opacity-90">{resolved.map((iss) => <IssueRow key={iss.id} issue={iss} />)}</div>
        </details>
      )}
    </section>
  );
}

function IssueRow({ issue }: { issue: LiveIssue }) {
  const { openIssue } = useUi();
  const { prod } = useStore();
  const atRisk = issue.id === 'ISS-1' ? docsAtRisk(prod.rows).size : 0;
  const S = STREAM_META[issue.stream];
  return (
    <motion.div layout="position" transition={{ duration: 0.3 }}
      role="button" tabIndex={0} onClick={() => openIssue(issue.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openIssue(issue.id); } }}
      className={cx('group relative grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 md:px-5 py-3.5 cursor-pointer transition-colors hover:bg-ink-50/70 focus-visible:bg-ink-50', issue.severity === 'Critical' && !issue.resolved && 'bg-gradient-to-r from-risk-bg/40 to-transparent')}>
      {issue.severity === 'Critical' && !issue.resolved && <span className="absolute left-0 top-0 h-full w-[3px] bg-risk" />}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {issue.resolved ? <span className="inline-flex items-center gap-1 rounded-md bg-ok-bg px-1.5 py-[1px] text-[11px] font-semibold uppercase tracking-[0.04em] text-ok"><CheckCircle2 size={11} />Resolved</span> : <SeverityTag severity={issue.severity} />}
          <span className={cx('text-[14px] font-semibold', issue.resolved ? 'text-ink-500' : 'text-ink-900')}>{issue.title}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-500">
          <span className="flex items-center gap-1"><S.Icon size={12} />{S.label}</span>
          <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[11px] font-medium text-ink-600">{KIND_LABEL[issue.kind]}</span>
          <span className="tnum"><b className={cx('font-semibold', issue.resolved ? 'text-ink-500' : 'text-ink-800')}><AnimatedNumber value={issue.open} /></b> {issue.affectedLabel}{issue.id === 'ISS-1' && !issue.resolved ? <> · <b className="font-semibold text-risk">{atRisk} documents at risk</b></> : null}</span>
          <span>Who acts: <span className="font-medium text-ink-700">{issue.who}</span></span>
          {!issue.resolved && issue.baseStatus !== 'Open' && <span className="text-ink-600">· {issue.status}</span>}
          <span className="hidden md:inline text-ink-400">· Detected {fmtTime(issue.detectedAt)}</span>
        </div>
      </div>
      {!issue.resolved && <div className="flex items-center lg:justify-end" onClick={(e) => e.stopPropagation()}><IssueActions issue={issue} compact onlyPrimary /></div>}
    </motion.div>
  );
}

// ---------------------------------------------------------------- Volume chart
const FILL = { succeeded: '#3fa36d', failed: '#dc4a3d', inProgress: '#e8a33a' };

function VolumeChart() {
  const { ds, range, env } = useStore();
  const [stream, setStream] = useState<Stream>('callback');
  const data = useMemo(() => (range === '24h' ? hourlySeries(ds.rows, stream) : dailySeries(ds, stream, range)), [ds, stream, range]);
  const anomaly = useMemo(() => callbackAnomaly(ds), [ds]);
  const showAnomaly = env === 'production' && stream === 'callback' && range === '24h';
  const anomalyIdx = Math.floor((URL_CHANGE.deployAt - WINDOW_START_24H) / HOUR);
  const labels = { succeeded: stream === 'request' ? 'Succeeded' : 'Delivered', failed: stream === 'callback' ? 'Failed (retrying or dropped)' : 'Failed', inProgress: 'In progress' };

  return (
    <section className="card p-4 md:p-5 min-w-0" aria-labelledby="vol-h">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 id="vol-h" className="text-[14.5px] font-semibold">Volume {range === '24h' ? 'per hour' : 'per day'}</h2>
          <p className="text-[12.5px] text-ink-500">{range === '24h' ? 'Last 24 hours, IST' : `${RANGE_LABEL[range]}; older days are aggregates`}</p>
        </div>
        <Segmented size="sm" label="Stream" value={stream} onChange={setStream} options={[{ value: 'request', label: 'Requests' }, { value: 'callback', label: 'Callbacks' }, { value: 'invite', label: 'Invites' }]} />
      </div>
      {showAnomaly && anomaly.multiplier > 3 && (
        <button onClick={() => navigate('activity', filtersToParams({ stream: 'callback', time: 'since_0915', statuses: ['retrying', 'dropped'] }))}
          className="mb-3 flex w-full items-center gap-2.5 rounded-xl bg-gradient-to-r from-accent-50 to-[#f8f2ff] px-3 py-2 text-left ring-1 ring-accent/10 hover:ring-accent/30 transition">
          <Sparkles size={15} className="text-accent shrink-0" />
          <span className="text-[12.5px] text-ink-700 flex-1"><b className="font-semibold text-ink-900">Callback failures {Math.round(anomaly.multiplier)}× the 7-day usual since 09:15</b> <span className="text-ink-500">({anomaly.perHour.toFixed(0)}/h vs {anomaly.basePerHour.toFixed(1)}/h) · {num(anomaly.failuresSince)} rows →</span></span>
          <AIBadge prod="Compares every stream and workflow against its own 7-day baseline per hour, and flags anything over 5×." />
        </button>
      )}
      <div className="h-[300px] -ml-2" role="img" aria-label={`Stacked bar chart of ${stream} volume`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barCategoryGap={range === '24h' ? '18%' : '22%'} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#eceef1" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e3e5ea' }} tick={{ fontSize: 11, fill: '#6b7180' }} interval={range === '24h' ? 2 : range === '7d' ? 0 : 4} />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#6b7180' }} width={44} tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : v)} />
            {showAnomaly && <ReferenceArea x1={data[anomalyIdx]?.label} x2={data[data.length - 1]?.label} fill="#5458cc" fillOpacity={0.05} stroke="#5458cc" strokeOpacity={0.25} strokeDasharray="3 3" label={{ value: '09:15 anomaly', position: 'insideTopLeft', fontSize: 11, fill: '#3b3fb6', fontWeight: 600 }} />}
            <RTooltip cursor={{ fill: 'rgb(16 18 27 / 0.04)' }} content={<ChartTip labels={labels} />} />
            <Bar dataKey="succeeded" stackId="a" fill={FILL.succeeded} stroke="#fff" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="inProgress" stackId="a" fill={FILL.inProgress} stroke="#fff" strokeWidth={1} isAnimationActive={false} />
            <Bar dataKey="failed" stackId="a" fill={FILL.failed} stroke="#fff" strokeWidth={1} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-600">
        <Legend color={FILL.succeeded} label={labels.succeeded} />
        <Legend color={FILL.failed} label={labels.failed} />
        {stream === 'request' && <Legend color={FILL.inProgress} label={labels.inProgress} />}
      </div>
    </section>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: color }} />{label}</span>;
}

function ChartTip({ active, payload, label, labels }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string; labels: Record<string, string> }) {
  if (!active || !payload?.length) return null;
  const v = Object.fromEntries(payload.map((p) => [p.dataKey, p.value])) as Record<string, number>;
  const total = (v.succeeded ?? 0) + (v.failed ?? 0) + (v.inProgress ?? 0);
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2 text-[12px] text-white shadow-pop min-w-[170px]">
      <div className="font-semibold mb-1">{label}{label?.includes(':') ? '–' + String((Number(label.slice(0, 2)) + 1) % 24).padStart(2, '0') + ':00' : ''}</div>
      {(['succeeded', 'inProgress', 'failed'] as const).filter((k) => v[k]).map((k) => (
        <div key={k} className="flex items-center gap-2 tnum"><span className="size-2 rounded-sm" style={{ background: FILL[k] }} /><span className="text-white/70 flex-1">{labels[k]}</span>{num(v[k])}</div>
      ))}
      <div className="mt-1 border-t border-white/10 pt-1 flex justify-between tnum text-white/70"><span>Total</span><span>{num(total)}</span></div>
      {total > 0 && <div className="flex justify-between tnum text-white/70"><span>Failure rate</span><span>{pct((v.failed ?? 0) / total)}</span></div>}
    </div>
  );
}

// ---------------------------------------------------------------- Failures by cause
function FailuresByCause() {
  const { ds } = useStore();
  const rows = useMemo(() => failuresByCause(ds.rows), [ds.rows]);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <section className="card p-4 md:p-5 min-w-0" aria-labelledby="fbc-h">
      <div className="mb-3">
        <h2 id="fbc-h" className="text-[14.5px] font-semibold">Failures by cause</h2>
        <p className="text-[12.5px] text-ink-500">{total ? <>{num(total)} open failures · click a bar to see the rows</> : 'No open failures'}</p>
      </div>
      {total === 0 && <div className="grid h-[200px] place-items-center text-[13px] text-ink-500"><span className="flex items-center gap-2"><CheckCircle2 size={16} className="text-ok" />Nothing failing</span></div>}
      <ul className="space-y-0">
        {rows.map((r) => {
          const S = STREAM_META[r.entry.stream];
          return (
            <li key={r.cause}>
              <button onClick={() => navigate('activity', filtersToParams({ causes: [r.cause], statuses: r.entry.stream === 'callback' ? ['retrying', 'dropped'] : ['failed'] }))}
                className="group w-full rounded-lg px-2 py-1.5 -mx-2 text-left hover:bg-ink-50 transition-colors">
                <div className="flex items-center gap-2 text-[12.5px]">
                  <S.Icon size={12} className="text-ink-400 shrink-0" aria-label={S.label} />
                  <span className="truncate text-ink-800 font-medium">{r.entry.short}</span>
                  <span className="ml-auto tnum font-semibold text-ink-900">{num(r.count)}</span>
                </div>
                <div className="mt-1 h-[6px] rounded-full bg-ink-100 overflow-hidden">
                  <motion.div className="h-full rounded-full bg-fail-fill group-hover:bg-fail" initial={false} animate={{ width: `${(r.count / max) * 100}%` }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} />
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Workflow table
function WorkflowTable() {
  const { ds } = useStore();
  const rows = useMemo(() => workflowHealth(ds.rows), [ds.rows]);
  const dot = { bad: 'bg-fail', warn: 'bg-prog-fill', good: 'bg-ok' } as const;
  const word = { bad: 'Degraded', warn: 'Watch', good: 'Healthy' } as const;
  return (
    <section className="mt-6 card overflow-hidden" aria-labelledby="wf-h">
      <div className="px-4 md:px-5 pt-4 pb-3">
        <h2 id="wf-h" className="text-[14.5px] font-semibold">Health by workflow</h2>
        <p className="text-[12.5px] text-ink-500">Last 24 hours · click a workflow to see its events</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-y border-ink-150 bg-ink-50/70 text-left text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-500">
              <th className="px-4 md:px-5 py-2 font-medium">Workflow</th>
              <th className="px-3 py-2 font-medium hidden sm:table-cell">Department</th>
              <th className="px-3 py-2 font-medium text-right">API success</th>
              <th className="px-3 py-2 font-medium text-right hidden md:table-cell">Callbacks</th>
              <th className="px-3 py-2 font-medium text-right hidden md:table-cell">Invites</th>
              <th className="px-3 py-2 font-medium text-right">Failures</th>
              <th className="px-3 py-2 font-medium text-right">At risk</th>
              <th className="px-4 md:px-5 py-2 font-medium hidden sm:table-cell">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-150">
            {rows.map((r) => (
              <tr key={r.workflow.id} tabIndex={0} onClick={() => navigate('activity', filtersToParams({ workflows: [r.workflow.id] }))} onKeyDown={(e) => e.key === 'Enter' && navigate('activity', filtersToParams({ workflows: [r.workflow.id] }))} className="cursor-pointer hover:bg-ink-50/70 transition-colors">
                <td className="px-4 md:px-5 py-2.5"><div className="flex items-center gap-2 font-medium text-ink-900"><span className={cx('size-2 rounded-full sm:hidden', dot[r.tone])} />{r.workflow.name}</div><div className="font-mono text-[11px] text-ink-400">{r.workflow.profileId}</div></td>
                <td className="px-3 py-2.5 text-ink-600 hidden sm:table-cell">{r.workflow.department}</td>
                <td className={cx('px-3 py-2.5 text-right tnum', r.successRate < 0.95 ? 'text-fail font-semibold' : 'text-ink-800')}>{pct(r.successRate)}</td>
                <td className={cx('px-3 py-2.5 text-right tnum hidden md:table-cell', r.callbackRate < 0.95 ? 'text-fail font-semibold' : 'text-ink-800')}>{pct(r.callbackRate)}</td>
                <td className={cx('px-3 py-2.5 text-right tnum hidden md:table-cell', r.inviteRate < 0.95 ? 'text-fail font-semibold' : 'text-ink-800')}>{pct(r.inviteRate)}</td>
                <td className="px-3 py-2.5 text-right tnum text-ink-800">{num(r.failures)}</td>
                <td className={cx('px-3 py-2.5 text-right tnum', r.atRisk ? 'font-semibold text-risk' : 'text-ink-400')}>{r.atRisk || '—'}</td>
                <td className="px-4 md:px-5 py-2.5 hidden sm:table-cell"><span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-700"><span className={cx('size-2 rounded-full', dot[r.tone])} />{word[r.tone]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export { STREAM_META };
