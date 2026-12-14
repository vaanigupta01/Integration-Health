import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Clock, Eye, Radar, Sparkles, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CATALOG, KIND_EXPLAIN, KIND_LABEL } from '../data/catalog';
import { CREDITS } from '../data/constants';
import { filtersToParams } from '../data/filters';
import { WITHOUT_DASHBOARD, type IssueMeta } from '../data/issues';
import { creditRunwayDays, docsAtRisk, inflightOnOldUrl, isOpen, liveIssues, type LiveIssue } from '../data/selectors';
import { fmtTime, fmtWhen, num } from '../lib/format';
import { navigate } from '../lib/router';
import { STREAM_META } from '../pages/Overview';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { FixList } from './EventDrawer';
import { IssueActions } from './IssueActions';
import { AIBadge, AnimatedNumber, CloseButton, Drawer, SeverityTag, StatusPill, cx } from './ui';

export function IssueDrawer() {
  const { issueId, openIssue } = useUi();
  const { prod } = useStore();
  const live = useMemo(() => liveIssues(prod.rows), [prod.rows]);
  const issue = live.find((i) => i.id === issueId) ?? null;
  const [last, setLast] = useState<LiveIssue | null>(null);
  useEffect(() => { if (issue) setLast(issue); }, [issue]);
  const i = issue ?? last;
  return (
    <Drawer open={!!issue} onClose={() => openIssue(null)} label="Issue details" width={720}>
      {i && <IssueBody issue={i} key={i.id} />}
    </Drawer>
  );
}

function IssueBody({ issue }: { issue: LiveIssue }) {
  const { openIssue, openEvent } = useUi();
  const { prod, flags } = useStore();
  const S = STREAM_META[issue.stream];
  const rows = useMemo(() => prod.rows.filter((r) => r.issueId === issue.id), [prod.rows, issue.id]);
  const open = rows.filter(isOpen);
  const sample = (open.length ? open : rows).slice(0, 5);
  const atRisk = docsAtRisk(prod.rows).size;
  const inflight = inflightOnOldUrl(prod.documents);
  const causes = [...new Set(rows.map((r) => r.cause).filter(Boolean))];
  const view = () => { openIssue(null); navigate('activity', filtersToParams({ issue: issue.id })); };

  return (
    <>
      <div className="border-b border-ink-150 px-5 md:px-6 py-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-500">
              <span className="font-mono">{issue.id}</span>·<span className="flex items-center gap-1"><S.Icon size={12} />{S.label}</span>·
              <span className="rounded bg-ink-100 px-1.5 py-[1px] text-[11px] font-medium text-ink-600" title={KIND_EXPLAIN[issue.kind]}>{KIND_LABEL[issue.kind]}</span>
              <AIBadge label="AI grouped" prod="Clusters failures by code, workflow, time and endpoint and writes this summary. Every claim below links to its rows." />
            </div>
            <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.01em] text-ink-900 leading-snug">{issue.title}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px]">
              {issue.resolved ? <span className="inline-flex items-center gap-1 rounded-md bg-ok-bg px-2 py-[2px] font-semibold text-ok"><CheckCircle2 size={13} />Resolved</span> : <SeverityTag severity={issue.severity} />}
              <span className="text-ink-600">Status: <b className="font-medium text-ink-800">{issue.status}</b></span>
            </div>
          </div>
          <CloseButton onClick={() => openIssue(null)} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 md:px-6 py-5 space-y-6 scrollbar-thin">
        {/* metrics */}
        <div className={cx('grid gap-3', issue.id === 'ISS-1' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3')}>
          <Metric label={`Open ${issue.affectedLabel}`} value={<AnimatedNumber value={issue.open} />} tone={issue.open ? 'bad' : 'good'} />
          {issue.id === 'ISS-1' && <Metric label="Documents at risk" value={<AnimatedNumber value={atRisk} />} tone={atRisk ? 'risk' : 'good'} />}
          {issue.id === 'ISS-1' && <Metric label="On old URL" value={<AnimatedNumber value={inflight} />} tone={inflight ? 'bad' : 'good'} />}
          {issue.id === 'ISS-1' && <Metric label="Dropped (retries exhausted)" value={<AnimatedNumber value={rows.filter((r) => r.status === 'dropped').length} />} tone="bad" />}
          {issue.id === 'ISS-3' && <Metric label="Credit runway" value={`~${creditRunwayDays().toFixed(1)} days`} tone="warn" sub={`${num(CREDITS.balance)} left · ${num(CREDITS.reserved)} reserved`} />}
          {issue.id !== 'ISS-1' && <Metric label="Who should act" value={<span className="text-[15px]">{issue.who}</span>} />}
          {issue.id !== 'ISS-1' && issue.id !== 'ISS-3' && <Metric label="Detected" value={<span className="text-[15px]">{fmtTime(issue.detectedAt)}</span>} sub={issue.detectedNote} />}
        </div>
        {issue.id === 'ISS-3' && !issue.resolved && <p className="-mt-3 rounded-lg bg-prog-bg px-3 py-2 text-[12.5px] text-prog">At today’s pace you run out again in ~2 days. The credit-runway alert is on.</p>}

        {/* actions */}
        <section className={cx('rounded-2xl p-4', issue.resolved ? 'bg-ok-bg/60' : 'bg-gradient-to-br from-ink-50 to-white ring-1 ring-ink-150')}>
          {issue.resolved ? (
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex items-start gap-3">
              <CheckCircle2 size={22} className="text-ok mt-0.5" />
              <div><div className="text-[14px] font-semibold text-ink-900">Resolved</div><div className="text-[13px] text-ink-600">{issue.id === 'ISS-1' ? 'All 376 callbacks delivered. Documents at risk: 0. Your loan system now matches Leegality.' : `All ${issue.total} ${issue.affectedLabel} recovered.`}</div></div>
            </motion.div>
          ) : (
            <>
              <div className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">Do this now{issue.id === 'ISS-1' && <span className="normal-case tracking-normal font-normal text-ink-500">· step {flags.urlUpdated ? '2' : '1'} of 2</span>}</div>
              {issue.id === 'ISS-1' && <Stepper done={flags.urlUpdated} />}
              <IssueActions issue={issue} />
              <p className="mt-3 text-[11.5px] text-ink-500">Nothing happens until you click. AI suggests; a human acts.</p>
            </>
          )}
        </section>

        <section>
          <H>What happened</H>
          <p className="text-[14px] leading-relaxed text-ink-700">{issue.whatHappened}</p>
        </section>

        <section>
          <H right={<button onClick={view} className="text-[12.5px] font-medium text-accent hover:underline">Evidence: {num(issue.total)} rows →</button>}>Why: the evidence</H>
          <ul className="space-y-1.5">
            {issue.why.map((w, i) => <li key={i} className="flex gap-2 text-[13px] text-ink-700"><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink-300" /><span className={w.startsWith('Old:') || w.startsWith('New:') ? 'font-mono text-[12px] break-all' : ''}>{w}</span></li>)}
          </ul>
          {causes.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{causes.map((c) => <span key={c} className="rounded-md bg-ink-100 px-2 py-[2px] font-mono text-[11.5px] text-ink-700">{CATALOG[c!].code}</span>)}</div>}
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <H>How to fix</H>
            <FixList steps={issue.fix} />
          </div>
          <div>
            <H>Timeline</H>
            <ol className="relative ml-1">
              {issue.timeline.map((t, i) => (
                <li key={i} className="relative pl-5 pb-2.5 last:pb-0">
                  {i < issue.timeline.length - 1 && <span className="absolute left-[4px] top-3.5 bottom-0 w-px bg-ink-200" />}
                  <span className={cx('absolute left-0 top-[5px] size-[9px] rounded-full', t.tone === 'bad' ? 'bg-fail-fill' : t.tone === 'good' ? 'bg-ok-fill' : 'bg-accent-500')} />
                  <div className="text-[12px] tnum text-ink-500">{fmtWhen(t.at)}</div>
                  <div className="text-[13px] text-ink-800">{t.text}</div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InfoCard Icon={Users} label="Who should act" value={issue.who} />
          <InfoCard Icon={Radar} label="Detected at" value={`${fmtTime(issue.detectedAt)}, ${issue.detectedNote}`} />
          <InfoCard Icon={Eye} label="Without this dashboard" value={WITHOUT_DASHBOARD} muted />
        </section>

        <section>
          <H right={<button onClick={view} className="flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">View {num(issue.open || issue.total)} in Activity <ArrowRight size={12} /></button>}>Affected items</H>
          <ul className="divide-y divide-ink-150 rounded-xl ring-1 ring-ink-150 overflow-hidden">
            {sample.map((r) => (
              <li key={r.id}>
                <button onClick={() => { openIssue(null); openEvent(r.id); }} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-ink-50">
                  <StatusPill status={r.status} stream={r.stream} />
                  <span className="min-w-0 flex-1"><span className="block font-mono text-[12px] text-ink-900 truncate">{r.documentId ?? r.requestId}</span><span className="block font-mono text-[11px] text-ink-500 truncate">{r.irn}</span></span>
                  <span className="text-[12px] tnum text-ink-500 whitespace-nowrap">{fmtWhen(r.ts)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Stepper({ done }: { done: boolean }) {
  return (
    <div className="mb-3 flex items-center gap-2 text-[12px]">
      <span className={cx('flex items-center gap-1.5 rounded-full px-2 py-[2px] font-medium', done ? 'bg-ok-bg text-ok' : 'bg-accent text-white')}>{done ? <CheckCircle2 size={12} /> : <span className="tnum">1</span>}Update URL</span>
      <span className="h-px w-6 bg-ink-300" />
      <span className={cx('flex items-center gap-1.5 rounded-full px-2 py-[2px] font-medium', done ? 'bg-accent text-white' : 'bg-ink-100 text-ink-500')}><span className="tnum">2</span>Redeliver callbacks</span>
    </div>
  );
}

function H({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">{children}</h3>{right}</div>;
}

function Metric({ label, value, tone, sub }: { label: string; value: React.ReactNode; tone?: 'bad' | 'risk' | 'good' | 'warn'; sub?: string }) {
  return (
    <div className={cx('rounded-xl px-3.5 py-3 ring-1', tone === 'risk' ? 'bg-risk-bg/60 ring-risk/15' : 'bg-white ring-ink-150')}>
      <div className="text-[11.5px] text-ink-500">{label}</div>
      <div className={cx('mt-1 text-[22px] font-semibold tracking-[-0.02em] tnum leading-tight', tone === 'risk' ? 'text-risk' : tone === 'bad' ? 'text-fail' : tone === 'good' ? 'text-ok' : tone === 'warn' ? 'text-prog' : 'text-ink-900')}>{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-ink-500">{sub}</div>}
    </div>
  );
}

function InfoCard({ Icon, label, value, muted }: { Icon: typeof Clock; label: string; value: string; muted?: boolean }) {
  return (
    <div className="rounded-xl bg-ink-50 px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[11.5px] text-ink-500"><Icon size={13} />{label}</div>
      <div className={cx('mt-1 text-[13px] leading-snug', muted ? 'text-ink-600 italic' : 'font-medium text-ink-900')}>{value}</div>
    </div>
  );
}

