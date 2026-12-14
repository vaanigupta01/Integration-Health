import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, ChevronLeft, ChevronRight, CornerDownLeft, Download, RotateCw, Search, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBulkRun } from '../components/IssueActions';
import { PageTitle } from '../components/Shell';
import { AIBadge, Button, Checkbox, Modal, Segmented, StatusPill, Tooltip, cx } from '../components/ui';
import { retryVerdict } from '../data/actions';
import { CATALOG, KIND_LABEL } from '../data/catalog';
import { WF, WORKFLOWS, type WorkflowId } from '../data/constants';
import { ASK_EXAMPLES, DEPARTMENTS, EMPTY_FILTERS, TIME_LABEL, filtersFromParams, filtersToParams, matches, parseAsk, type Filters, type TimeKey } from '../data/filters';
import { ISSUE_BY_ID } from '../data/issues';
import type { CauseKey, EventRow, Status, Stream } from '../data/types';
import { download, plainReason, rowKind, toCsv, whoActs } from '../lib/export';
import { fmtWhen, num } from '../lib/format';
import { navigate, type Route } from '../lib/router';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { STREAM_META } from './Overview';

const PAGE = 50;
const TABS: { value: Filters['stream']; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'request', label: 'API requests' }, { value: 'callback', label: 'Callbacks' }, { value: 'invite', label: 'Invite delivery' },
];
const STATUS_OPTS: { value: Status; label: string }[] = [
  { value: 'succeeded', label: 'Succeeded / delivered' }, { value: 'failed', label: 'Failed' }, { value: 'in_progress', label: 'In progress' },
  { value: 'warning', label: 'Warning' }, { value: 'retrying', label: 'Retrying' }, { value: 'dropped', label: 'Dropped' },
];
const CAUSE_KEYS = Object.keys(CATALOG) as CauseKey[];

export function Activity({ route }: { route: Route }) {
  const { ds, range, env } = useStore();
  const { openEvent, toast } = useUi();
  const f = useMemo(() => filtersFromParams(route.params), [route.params]);
  const setF = (patch: Partial<Filters>) => navigate('activity', filtersToParams({ ...f, ...patch }));
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<null | 'retry' | 'redeliver'>(null);
  const { run, modal } = useBulkRun();

  const [sort, setSort] = useState<'attention' | 'newest'>('attention');
  const filtered = useMemo(() => {
    const m = ds.rows.filter((r) => matches(r, f));
    if (sort === 'newest') return m;
    const rank = (r: EventRow) => (r.status === 'dropped' ? 0 : r.status === 'retrying' || r.status === 'failed' ? 1 : r.status === 'in_progress' ? 2 : r.status === 'warning' ? 3 : 4);
    return [...m].sort((a, b) => rank(a) - rank(b) || b.ts - a.ts);
  }, [ds.rows, f, sort]);
  const counts = useMemo(() => {
    const c = { all: 0, request: 0, callback: 0, invite: 0 } as Record<string, number>;
    const g = { ...f, stream: 'all' as const };
    for (const r of ds.rows) if (matches(r, g)) { c.all++; c[r.stream]++; }
    return c;
  }, [ds.rows, f]);

  useEffect(() => { setPage(0); }, [route.params.toString(), env]);
  useEffect(() => { setSel(new Set()); }, [env]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const view = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const selectedRows = useMemo(() => ds.rows.filter((r) => sel.has(r.id)), [ds.rows, sel]);
  const allOnPage = view.length > 0 && view.every((r) => sel.has(r.id));
  const someOnPage = view.some((r) => sel.has(r.id));

  const exportCsv = (rows: EventRow[]) => {
    download(`integration-health_${env}_${rows.length}-events.csv`, toCsv(rows));
    toast({ title: `Exported ${num(rows.length)} events to CSV`, body: 'Signer details are masked in the export.' });
  };

  const hasFilters = JSON.stringify({ ...f, stream: 'all' }) !== JSON.stringify({ ...EMPTY_FILTERS, who: undefined, issue: undefined, atRisk: undefined }) && (f.statuses.length + f.causes.length + f.workflows.length + f.departments.length > 0 || f.time !== 'all' || !!f.who || !!f.issue || !!f.atRisk || !!f.q);

  return (
    <div>
      <PageTitle title="Activity" sub={<>Every API request, callback and invite in the last 24 hours. Click a row for what happened and how to fix it.{range !== '24h' && <span className="text-prog"> Detailed events are kept for 24 hours in this prototype; the {range} view on Overview uses daily aggregates.</span>}</>}
        right={<Button icon={<Download size={15} />} onClick={() => exportCsv(filtered)} disabled={!filtered.length}>Export CSV ({num(filtered.length)})</Button>} />

      {/* tabs */}
      <div role="tablist" aria-label="Stream" className="flex gap-1 border-b border-ink-200 mb-4 overflow-x-auto scrollbar-thin">
        {TABS.map((t) => {
          const active = f.stream === t.value;
          return (
            <button key={t.value} role="tab" aria-selected={active} onClick={() => setF({ stream: t.value })} className={cx('relative -mb-px flex shrink-0 items-center gap-2 px-3 py-2 text-[13.5px] font-medium transition-colors', active ? 'text-ink-900' : 'text-ink-500 hover:text-ink-800')}>
              {t.label}<span className={cx('rounded-full px-1.5 text-[11px] tnum', active ? 'bg-ink-900 text-white' : 'bg-ink-100 text-ink-500')}>{num(counts[t.value])}</span>
              {active && <motion.span layoutId="tab-underline" className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent" />}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3">
        <SearchBox value={f.q} onChange={(q) => setF({ q })} />
        <AskAi onApply={(nf) => navigate('activity', filtersToParams(nf))} />
      </div>

      {/* filter chips */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <MultiChip label="Status" options={STATUS_OPTS} values={f.statuses} onChange={(statuses) => setF({ statuses })} />
        <MultiChip label="Cause" options={CAUSE_KEYS.map((c) => ({ value: c, label: CATALOG[c].short, hint: CATALOG[c].code }))} values={f.causes} onChange={(causes) => setF({ causes })} />
        <MultiChip label="Workflow" options={WORKFLOWS.map((w) => ({ value: w.id, label: w.name }))} values={f.workflows} onChange={(workflows) => setF({ workflows: workflows as WorkflowId[] })} />
        <MultiChip label="Department" options={DEPARTMENTS.map((d) => ({ value: d, label: d }))} values={f.departments} onChange={(departments) => setF({ departments })} />
        <SingleChip label="Time" value={f.time} options={(Object.keys(TIME_LABEL) as TimeKey[]).map((k) => ({ value: k, label: TIME_LABEL[k] }))} onChange={(time) => setF({ time })} />
        {f.issue && <FixedChip onClear={() => setF({ issue: undefined })}>Issue: {ISSUE_BY_ID[f.issue]?.title.split(':')[0] ?? f.issue}</FixedChip>}
        {f.atRisk && <FixedChip tone="risk" onClear={() => setF({ atRisk: undefined })}>Documents at risk</FixedChip>}
        {f.who && <FixedChip onClear={() => setF({ who: undefined })}>Who acts: {f.who}</FixedChip>}
        {hasFilters && <button onClick={() => navigate('activity', filtersToParams({ stream: f.stream }))} className="text-[12.5px] font-medium text-ink-500 hover:text-ink-900 px-1">Clear all</button>}
        <span className="ml-auto flex items-center gap-2.5 text-[12.5px] text-ink-500 tnum">{num(filtered.length)} event{filtered.length === 1 ? '' : 's'}
          <Segmented size="sm" label="Sort" value={sort} onChange={setSort} options={[{ value: 'attention', label: 'Needs attention first' }, { value: 'newest', label: 'Newest' }]} /></span>
      </div>

      {/* bulk bar */}
      <AnimatePresence>
        {sel.size > 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-ink-900 px-3 py-2 text-white shadow-pop w-[calc(100%-2rem)] sm:w-auto">
            <span className="px-2 text-[13px] font-medium tnum">{num(sel.size)} selected</span>
            <span className="h-4 w-px bg-white/15" />
            <button onClick={() => setBulk('retry')} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium hover:bg-white/10"><RotateCw size={14} />Retry selected</button>
            <button onClick={() => setBulk('redeliver')} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium hover:bg-white/10"><Send size={14} />Redeliver</button>
            <button onClick={() => exportCsv(selectedRows)} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium hover:bg-white/10"><Download size={14} />Export CSV</button>
            <button onClick={() => setSel(new Set())} aria-label="Clear selection" className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"><X size={15} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* table */}
      <div className="mt-3 card overflow-hidden">
        {sel.size > 0 && allOnPage && filtered.length > view.length && sel.size < filtered.length && (
          <div className="bg-accent-50 px-4 py-2 text-[12.5px] text-ink-700 border-b border-accent/10">All {view.length} on this page selected. <button className="font-semibold text-accent hover:underline" onClick={() => setSel(new Set(filtered.map((r) => r.id)))}>Select all {num(filtered.length)} matching</button></div>
        )}
        <div className="hidden md:block px-2 pt-2">
        <table className="w-full table-fixed border-separate border-spacing-0 text-[13px]">
          <thead>
            <tr className="font-display text-left text-[12px] font-semibold text-ink-500">
              <th className="w-[44px] rounded-l-xl bg-gradient-to-r from-accent-50 to-[#f6f4ff] pl-3 py-2.5"><Checkbox label="Select page" checked={allOnPage} indeterminate={!allOnPage && someOnPage} onChange={(v) => setSel((s) => { const n = new Set(s); view.forEach((r) => (v ? n.add(r.id) : n.delete(r.id))); return n; })} /></th>
              <th className="w-[124px] bg-[#f6f4ff] px-2 py-2.5 font-semibold">Time</th>
              <th className="w-[136px] bg-[#f6f4ff] px-2 py-2.5 font-semibold">Status</th>
              <th className="w-[168px] bg-[#f6f4ff] px-2 py-2.5 font-semibold">Document / IRN</th>
              <th className="hidden xl:table-cell w-[150px] bg-[#f7f3fe] px-2 py-2.5 font-semibold">Workflow</th>
              <th className="bg-[#f7f3fe] px-2 py-2.5 font-semibold">Reason</th>
              <th className="w-[96px] bg-[#f8f2fc] px-2 py-2.5 font-semibold text-right xl:rounded-none rounded-r-xl pr-3 xl:pr-2">Attempts</th>
              <th className="hidden xl:table-cell w-[140px] rounded-r-xl bg-gradient-to-r from-[#f8f2fc] to-[#fdf2f8] px-2 pr-3 py-2.5 font-semibold">Who acts</th>
            </tr>
          </thead>
          <tbody>
            {view.map((r) => <Row key={r.id} r={r} selected={sel.has(r.id)} onSelect={(v) => setSel((s) => { const n = new Set(s); v ? n.add(r.id) : n.delete(r.id); return n; })} onOpen={() => openEvent(r.id)} />)}
          </tbody>
        </table>
        </div>
        {/* mobile cards */}
        <ul className="md:hidden divide-y divide-ink-150">
          {view.map((r) => <MobileRow key={r.id} r={r} onOpen={() => openEvent(r.id)} />)}
        </ul>
        {!view.length && (
          <div className="py-16 text-center">
            <div className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-ink-100 text-ink-400"><Search size={18} /></div>
            <div className="text-[14px] font-medium text-ink-800">No events match</div>
            <div className="text-[12.5px] text-ink-500 mt-1">{env === 'sandbox' ? 'Sandbox has no failures to show.' : 'Try removing a filter.'}</div>
          </div>
        )}
        {filtered.length > PAGE && (
          <div className="flex items-center justify-between border-t border-ink-150 px-4 py-2.5 text-[12.5px] text-ink-500">
            <span className="tnum">{num(page * PAGE + 1)}–{num(Math.min(filtered.length, (page + 1) * PAGE))} of {num(filtered.length)}</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft size={14} />} aria-label="Previous page" />
              <span className="tnum px-1">Page {page + 1} of {num(pages)}</span>
              <Button size="sm" variant="ghost" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} icon={<ChevronRight size={14} />} aria-label="Next page" />
            </div>
          </div>
        )}
      </div>

      <BulkConfirm mode={bulk} rows={selectedRows} onClose={() => setBulk(null)} onRun={(ids, kind, count) => {
        setBulk(null);
        if (!ids.length) return;
        run({ title: kind === 'redeliver' ? `Redeliver ${count} callbacks` : `Retry ${count} events`, ids, kind, note: kind === 'redeliver' ? 'Redelivered from Activity' : 'Retried from Activity', verb: kind === 'redeliver' ? 'Redelivering' : 'Retrying', done: `${count} ${kind === 'redeliver' ? 'callbacks delivered' : 'events recovered'}` });
        setSel(new Set());
      }} />
      {modal}
    </div>
  );
}

// ------------------------------------------------------------------ rows
function Reason({ r }: { r: EventRow }) {
  const k = rowKind(r);
  return (
    <div className="min-w-0">
      <div className={cx('truncate', r.status === 'succeeded' ? 'text-ink-500' : 'font-medium text-ink-800')}>{plainReason(r)}</div>
      {k && <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] text-ink-500"><span className="shrink-0 whitespace-nowrap rounded-md bg-white px-1.5 py-[0.5px] font-medium text-ink-600 ring-1 ring-inset ring-ink-200">{KIND_LABEL[k]}</span>{r.cause && <span className="truncate">{CATALOG[r.cause].code}</span>}</div>}
    </div>
  );
}

function Attempts({ r }: { r: EventRow }) {
  const done = r.attempts.filter((a) => !a.scheduled);
  const next = r.attempts.find((a) => a.scheduled);
  if (r.stream === 'invite') return <span className="text-ink-500 tnum">{r.channel === 'sms' ? 'SMS' : r.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}</span>;
  return (
    <Tooltip content={<span>{done.map((a, i) => <span key={i} className="block">{fmtWhen(a.at, true)} · {a.code}{a.note ? ` · ${a.note}` : ''}</span>)}{next && <span className="block text-white/60 mt-1">Next retry {fmtWhen(next.at)}</span>}</span>}>
      <span tabIndex={0} className="inline-flex items-center gap-1 tnum text-ink-700">
        {done.length}
        <span className="flex gap-[2px]">{r.attempts.map((a, i) => <span key={i} className={cx('h-2.5 w-[5px] rounded-[1.5px]', a.scheduled ? 'bg-ink-200' : a.ok ? 'bg-ok-fill' : 'bg-fail-fill')} />)}</span>
      </span>
    </Tooltip>
  );
}

const WHO_CHIP: Record<string, string> = {
  'Your team': 'bg-accent-50 text-accent',
  'Your developers': 'bg-violet-bg text-violet',
  Leegality: 'bg-sky-bg text-sky',
  "Signer's IT": 'bg-rose-bg text-rose',
  None: 'bg-ink-100 text-ink-500',
};

function Row({ r, selected, onSelect, onOpen }: { r: EventRow; selected: boolean; onSelect: (v: boolean) => void; onOpen: () => void }) {
  const S = STREAM_META[r.stream];
  const who = whoActs(r);
  return (
    <tr tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className={cx('group cursor-pointer [&>td]:border-b [&>td]:border-ink-150 [&>td]:transition-colors', selected ? '[&>td]:bg-accent-50/70' : 'hover:[&>td]:bg-accent-50/35')}>
      <td className="pl-3 py-2.5 first:rounded-l-xl" onClick={(e) => e.stopPropagation()}><Checkbox label={`Select ${r.irn}`} checked={selected} onChange={onSelect} /></td>
      <td className="px-2 py-2.5 whitespace-nowrap tnum text-ink-600 text-[12.5px] truncate">{fmtWhen(r.ts)}</td>
      <td className="px-2 py-2.5">
        <StatusPill status={r.status} stream={r.stream} />
        <div><span className={cx('mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-[1px] text-[11px] font-semibold', S.chip)}><S.Icon size={11} strokeWidth={2.4} />{r.stream === 'request' ? 'API request' : r.stream === 'callback' ? 'Callback' : 'Signer invite'}</span></div>
      </td>
      <td className="px-2 py-2.5"><div className="truncate font-medium tnum text-ink-900">{r.documentId ?? <span className="font-normal italic text-ink-400">not created</span>}</div><div className="truncate text-[11.5px] tnum text-ink-500">{r.irn}</div><div className="xl:hidden truncate text-[11.5px] text-ink-500">{WF[r.workflow].name}</div></td>
      <td className="hidden xl:table-cell px-2 py-2.5 text-[12.5px] text-ink-700"><div className="line-clamp-2">{WF[r.workflow].name}</div></td>
      <td className="px-2 py-2.5"><Reason r={r} /></td>
      <td className="px-2 py-2.5 text-right pr-3 xl:pr-2"><Attempts r={r} /></td>
      <td className="hidden xl:table-cell px-2 pr-3 py-2.5">{who === '—' ? <span className="text-ink-300">—</span> : <span className={cx('inline-block max-w-full truncate rounded-full px-2 py-[2px] text-[11.5px] font-semibold', WHO_CHIP[who] ?? 'bg-ink-100 text-ink-600')}>{who}</span>}</td>
    </tr>
  );
}

function MobileRow({ r, onOpen }: { r: EventRow; onOpen: () => void }) {
  const S = STREAM_META[r.stream];
  return (
    <li>
      <button onClick={onOpen} className="w-full px-4 py-3 text-left active:bg-ink-50">
        <div className="flex items-center gap-2">
          <StatusPill status={r.status} stream={r.stream} />
          <span className="flex items-center gap-1 text-[12px] text-ink-500"><S.Icon size={12} />{S.label}</span>
          <span className="ml-auto text-[12px] tnum text-ink-500">{fmtWhen(r.ts)}</span>
        </div>
        <div className="mt-1.5 text-[13.5px] font-medium text-ink-900">{plainReason(r)}</div>
        <div className="mt-0.5 text-[12px] text-ink-500">{WF[r.workflow].name} · <span className="font-mono">{r.irn}</span></div>
        {r.status !== 'succeeded' && <div className="mt-0.5 text-[12px] text-ink-500">Who acts: <span className="text-ink-700">{whoActs(r)}</span></div>}
      </button>
    </li>
  );
}

// ------------------------------------------------------------------ search + ask
function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  useEffect(() => { const t = setTimeout(() => v !== value && onChange(v), 250); return () => clearTimeout(t); }, [v]); // eslint-disable-line
  return (
    <label className="relative flex items-center">
      <Search size={15} className="pointer-events-none absolute left-3 text-ink-400" />
      <span className="sr-only">Search events</span>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Search document ID, IRN, request ID, email or phone"
        className="h-10 w-full rounded-xl bg-white pl-9 pr-9 text-[13.5px] shadow-card outline-none placeholder:text-ink-400 focus:shadow-[0_0_0_1px_var(--color-accent),0_0_0_4px_rgb(59_63_182/0.12)] transition-shadow" />
      {v && <button onClick={() => { setV(''); onChange(''); }} aria-label="Clear search" className="absolute right-2.5 text-ink-400 hover:text-ink-700"><X size={15} /></button>}
    </label>
  );
}

function AskAi({ onApply }: { onApply: (f: Filters) => void }) {
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const [understood, setUnderstood] = useState<string[] | null>(null);
  const submit = (text = q) => {
    if (!text.trim()) return;
    const p = parseAsk(text);
    setQ(text);
    setUnderstood(p.understood);
    onApply(p.filters);
  };
  return (
    <div className="relative">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="relative flex items-center">
        <Sparkles size={15} className="pointer-events-none absolute left-3 text-accent" />
        <label className="sr-only" htmlFor="ask-ai">Ask AI to filter</label>
        <input id="ask-ai" value={q} onChange={(e) => { setQ(e.target.value); setUnderstood(null); }} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          placeholder="Ask AI in plain English…"
          className="h-10 w-full rounded-xl bg-gradient-to-r from-white to-[#fbfaff] pl-9 pr-24 text-[13.5px] shadow-[0_0_0_1px_rgb(59_63_182/0.18),0_1px_2px_rgb(16_18_27/0.04)] outline-none placeholder:text-ink-400 focus:shadow-[0_0_0_1px_var(--color-accent),0_0_0_4px_rgb(59_63_182/0.12)] transition-shadow" />
        <div className="absolute right-2 flex items-center gap-1.5">
          <AIBadge prod="An LLM turns the question into a structured filter. It only ever sets filters; you see exactly which ones before anything else happens." />
          <button type="submit" aria-label="Apply" className="grid size-7 place-items-center rounded-lg text-ink-500 hover:bg-accent-50 hover:text-accent"><CornerDownLeft size={14} /></button>
        </div>
      </form>
      <AnimatePresence>
        {focus && !understood && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute left-0 right-0 top-12 z-20 rounded-xl bg-white p-2 shadow-pop">
            <div className="px-2 pb-1 pt-0.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-400">Try</div>
            {ASK_EXAMPLES.map((e) => (
              <button key={e} type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => submit(e)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink-700 hover:bg-accent-50 hover:text-accent">
                <Sparkles size={12} className="text-accent/60" />{e}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      {understood && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11.5px] text-ink-500">
          {understood.length ? <>Understood as:{understood.map((u) => <span key={u} className="rounded-md bg-accent-50 px-1.5 py-[1px] text-accent">{u}</span>)}</> : <span>Couldn’t map that to filters. Try one of the examples.</span>}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ chips
function usePopover() {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!open) return;
    const r = btn.current!.getBoundingClientRect();
    setPos({ x: Math.min(r.left, window.innerWidth - 290), y: r.bottom + 6 });
    const close = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    // Close when the page scrolls (the menu is pinned to the button), but not when the menu's own list scrolls.
    const scroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc); window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', scroll, true); };
  }, [open]);
  return { open, setOpen, btn, pop, pos };
}

function ChipButton({ active, children, ...p }: { active: boolean; children: ReactNode; ref?: React.Ref<HTMLButtonElement> } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} className={cx('inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors', active ? 'bg-accent text-white shadow-[0_4px_12px_-6px_rgb(59_63_182/0.7)]' : 'bg-white text-ink-700 ring-1 ring-inset ring-ink-200 hover:ring-accent/30 hover:bg-accent-50/40')}>
      {children}
    </button>
  );
}

function MultiChip<T extends string>({ label, options, values, onChange }: { label: string; options: { value: T; label: string; hint?: string }[]; values: T[]; onChange: (v: T[]) => void }) {
  const p = usePopover();
  const summary = values.length === 0 ? null : values.length === 1 ? options.find((o) => o.value === values[0])?.label : `${values.length} selected`;
  return (
    <>
      <ChipButton ref={p.btn} active={values.length > 0} aria-haspopup="listbox" aria-expanded={p.open} onClick={() => p.setOpen(!p.open)}>
        {label}{summary && <span className="font-normal opacity-80 max-w-[160px] truncate">: {summary}</span>}<ChevronDown size={13} className="opacity-60" />
      </ChipButton>
      {p.open && createPortal(
        <div ref={p.pop} style={{ left: p.pos.x, top: p.pos.y }} className="fixed z-50 w-[280px] rounded-xl bg-white p-1.5 shadow-pop" role="listbox" aria-multiselectable aria-label={label}>
          <div style={{ maxHeight: Math.max(160, Math.min(320, window.innerHeight - p.pos.y - 24)) }} className="overflow-y-auto overscroll-contain scrollbar-thin">
            {options.map((o) => {
              const on = values.includes(o.value);
              return (
                <button key={o.value} role="option" aria-selected={on} onClick={() => onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-ink-50">
                  <span className={cx('mt-[2px] grid size-4 shrink-0 place-items-center rounded border', on ? 'border-accent bg-accent text-white' : 'border-ink-300')}>{on && <Check size={11} strokeWidth={3} />}</span>
                  <span className="min-w-0"><span className="block text-ink-800">{o.label}</span>{o.hint && <span className="block text-[11px] text-ink-400 truncate">{o.hint}</span>}</span>
                </button>
              );
            })}
          </div>
          {values.length > 0 && <div className="border-t border-ink-150 mt-1 pt-1"><button onClick={() => onChange([])} className="w-full rounded-lg px-2 py-1.5 text-left text-[12.5px] text-ink-500 hover:bg-ink-50">Clear {label.toLowerCase()}</button></div>}
        </div>,
        document.body,
      )}
    </>
  );
}

function SingleChip<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const p = usePopover();
  const active = value !== options[0].value;
  return (
    <>
      <ChipButton ref={p.btn} active={active} aria-haspopup="listbox" aria-expanded={p.open} onClick={() => p.setOpen(!p.open)}>
        {label}<span className="font-normal opacity-80">: {options.find((o) => o.value === value)?.label}</span><ChevronDown size={13} className="opacity-60" />
      </ChipButton>
      {p.open && createPortal(
        <div ref={p.pop} style={{ left: p.pos.x, top: p.pos.y }} className="fixed z-50 w-[220px] rounded-xl bg-white p-1.5 shadow-pop" role="listbox" aria-label={label}>
          {options.map((o) => (
            <button key={o.value} role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); p.setOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink-800 hover:bg-ink-50">
              <span className="w-4">{o.value === value && <Check size={14} className="text-accent" />}</span>{o.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

function FixedChip({ children, onClear, tone }: { children: ReactNode; onClear: () => void; tone?: 'risk' }) {
  return (
    <span className={cx('inline-flex h-8 items-center gap-1 rounded-lg pl-2.5 pr-1 text-[12.5px] font-medium', tone === 'risk' ? 'bg-risk text-white' : 'bg-accent text-white')}>
      <span className="max-w-[260px] truncate">{children}</span>
      <button onClick={onClear} aria-label="Remove filter" className="grid size-6 place-items-center rounded-md hover:bg-white/15"><X size={13} /></button>
    </span>
  );
}

// ------------------------------------------------------------------ bulk guardrail
function BulkConfirm({ mode, rows, onClose, onRun }: { mode: null | 'retry' | 'redeliver'; rows: EventRow[]; onClose: () => void; onRun: (ids: string[], kind: 'retry' | 'redeliver', count: number) => void }) {
  const { flags } = useStore();
  const plan = useMemo(() => {
    const go: EventRow[] = [];
    const skipped = new Map<string, number>();
    const skip = (why: string) => skipped.set(why, (skipped.get(why) ?? 0) + 1);
    for (const r of rows) {
      if (mode === 'redeliver') {
        if (r.stream !== 'callback') { skip('Not a callback'); continue; }
        const v = retryVerdict(r, flags);
        if (v.ok) go.push(r); else skip(v.tip);
      } else {
        if (r.stream === 'invite') { skip('Invites are resent on another channel from their issue, not retried'); continue; }
        if (r.stream === 'callback') { skip('Callbacks are redelivered, not retried: use Redeliver'); continue; }
        const v = retryVerdict(r, flags);
        if (v.ok) go.push(r); else skip(v.tip);
      }
    }
    return { go, skipped: [...skipped.entries()].sort((a, b) => b[1] - a[1]) };
  }, [rows, mode, flags]);
  const verb = mode === 'redeliver' ? 'Redeliver' : 'Retry';
  return (
    <Modal open={!!mode} onClose={onClose} title={`${verb} ${num(rows.length)} selected events?`} width={540}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!plan.go.length} data-autofocus onClick={() => onRun(plan.go.map((r) => r.id), mode!, plan.go.length)}>{plan.go.length ? `${verb} ${num(plan.go.length)} safe` : `Nothing safe to ${verb.toLowerCase()}`}</Button></>}>
      <div className="space-y-3 text-[13px]">
        <div className="flex items-center gap-2 rounded-xl bg-ok-bg/60 px-3.5 py-2.5"><Check size={16} className="text-ok" /><span><b className="tnum">{num(plan.go.length)}</b> safe to {verb.toLowerCase()}. Retries reuse the idempotency key, so no duplicate documents are created.</span></div>
        {plan.skipped.length > 0 && (
          <div className="rounded-xl border border-ink-200">
            <div className="px-3.5 pt-2.5 pb-1 text-[12px] font-semibold text-ink-700">{num(plan.skipped.reduce((s, x) => s + x[1], 0))} will be skipped</div>
            <ul className="divide-y divide-ink-150">
              {plan.skipped.map(([why, n]) => <li key={why} className="flex gap-3 px-3.5 py-2 text-ink-600"><span className="tnum font-semibold text-ink-800 w-8 shrink-0 text-right">{n}</span><span>{why}</span></li>)}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}

export type { Stream };
