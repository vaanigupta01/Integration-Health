import { AnimatePresence, motion } from 'framer-motion';
import { Activity, BellRing, Building2, CheckCircle2, ChevronDown, Info, LayoutDashboard, RefreshCw, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { ACCOUNT } from '../data/constants';
import { navigate, type Page } from '../lib/router';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { Segmented, Tooltip, cx } from './ui';

const NAV: { page: Page; label: string; Icon: typeof Activity }[] = [
  { page: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { page: 'activity', label: 'Activity', Icon: Activity },
  { page: 'alerts', label: 'Alerts', Icon: BellRing },
  { page: 'about', label: 'About', Icon: Info },
];

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-accent text-white shadow-[0_1px_0_rgb(255_255_255/0.2)_inset,0_2px_6px_rgb(59_63_182/0.35)]">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 13h3.5l2.5-6 4 11 2.5-5H21" /></svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="text-[13.5px] font-semibold tracking-[-0.01em] text-ink-900 truncate">Leegality</div>
        {!compact && <div className="text-[11.5px] text-ink-500 truncate">Integration Health</div>}
      </div>
    </div>
  );
}

export function Sidebar({ page, openIssues }: { page: Page; openIssues: number }) {
  const { env, rules } = useStore();
  const activeRules = rules.filter((r) => r.on).length;
  return (
    <aside className="hidden md:flex w-[232px] shrink-0 flex-col border-r border-ink-200/80 bg-white/70 backdrop-blur sticky top-0 h-screen">
      <div className="px-4 pt-4 pb-5"><Brand /></div>
      <nav aria-label="Main" className="px-2.5 space-y-0.5">
        {NAV.map(({ page: p, label, Icon }) => {
          const active = p === page;
          return (
            <a key={p} href={`#/${p}`} aria-current={active ? 'page' : undefined}
              className={cx('group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] font-medium transition-colors', active ? 'text-ink-900 bg-ink-100' : 'text-ink-600 hover:text-ink-900 hover:bg-ink-50')}>
              <Icon size={16} strokeWidth={2} className={active ? 'text-accent' : 'text-ink-400 group-hover:text-ink-600'} />
              {label}
              {p === 'overview' && env === 'production' && openIssues > 0 && <span className="ml-auto rounded-full bg-fail-bg px-1.5 text-[11px] font-semibold text-fail tnum">{openIssues}</span>}
              {p === 'alerts' && <span className="ml-auto text-[11px] text-ink-400 tnum">{activeRules} on</span>}
            </a>
          );
        })}
      </nav>
      <div className="mt-auto p-3">
        <div className="rounded-xl border border-dashed border-ink-200 bg-ink-50/70 p-3 text-[11.5px] leading-relaxed text-ink-500">
          <div className="font-semibold text-ink-700 mb-0.5">A proposed new tab</div>
          This page would sit inside the Leegality dashboard next to Documents and Workflows.
        </div>
      </div>
    </aside>
  );
}

export function MobileNav({ page }: { page: Page }) {
  return (
    <nav aria-label="Main" className="md:hidden flex gap-1 overflow-x-auto px-3 pb-2 scrollbar-thin">
      {NAV.map(({ page: p, label, Icon }) => (
        <a key={p} href={`#/${p}`} aria-current={p === page ? 'page' : undefined}
          className={cx('flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium', p === page ? 'bg-ink-900 text-white' : 'text-ink-600 bg-white ring-1 ring-ink-200')}>
          <Icon size={14} />{label}
        </a>
      ))}
    </nav>
  );
}

export function Header({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  const { env, range, dispatch, rules } = useStore();
  const alertsOn = rules.some((r) => r.on);
  return (
    <header className="sticky top-0 z-30 border-b border-ink-200/80 bg-ink-50/85 backdrop-blur-md">
      <div className="flex items-center gap-3 px-4 md:px-8 pt-3 md:pt-0 md:h-[60px]">
        <div className="md:hidden flex-1"><Brand /></div>
        <div className="hidden md:flex items-center gap-2 min-w-0">
          <button className="flex items-center gap-2 rounded-lg px-2 py-1 -ml-2 text-[13.5px] font-semibold text-ink-900 hover:bg-ink-100" aria-label="Switch account (one account in this prototype)">
            <span className="grid size-6 place-items-center rounded-md bg-ink-900 text-[10.5px] font-bold text-white">KF</span>
            {ACCOUNT.name}
            <ChevronDown size={14} className="text-ink-400" />
          </button>
          <span className="rounded-full bg-[#fff6dc] px-2 py-[2px] text-[11px] font-semibold text-[#7a5a00] ring-1 ring-inset ring-[#f0d98a]">Prototype · synthetic data</span>
        </div>
        <div className="ml-auto hidden md:flex items-center gap-2.5">
          <Segmented label="Environment" value={env} onChange={(v) => dispatch({ type: 'env', env: v })} options={[{ value: 'production', label: 'Production' }, { value: 'sandbox', label: 'Sandbox' }]} />
          <Segmented label="Time range" value={range} onChange={(v) => dispatch({ type: 'range', range: v })} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
          <div className="h-5 w-px bg-ink-200 mx-1" />
          <Tooltip content="Data is frozen at 17 Dec 2026, 15:00 IST so the demo never changes. In production this refreshes every 30 seconds.">
            <span tabIndex={0} className="flex items-center gap-1.5 text-[12px] text-ink-500"><RefreshCw size={12} />Updated 15:00</span>
          </Tooltip>
          <a href="#/alerts" className={cx('flex items-center gap-1.5 rounded-full px-2 py-[3px] text-[12px] font-medium ring-1 ring-inset', alertsOn ? 'bg-ok-bg text-ok ring-ok/20' : 'bg-ink-100 text-ink-500 ring-ink-200')}>
            <span className={cx('size-1.5 rounded-full', alertsOn ? 'bg-ok animate-pulse' : 'bg-ink-400')} />Alerts {alertsOn ? 'on' : 'off'}
          </a>
        </div>
        <a href="#/alerts" className="md:hidden flex items-center gap-1 rounded-full bg-ok-bg px-2 py-[3px] text-[11.5px] font-medium text-ok"><span className="size-1.5 rounded-full bg-ok" />Alerts on</a>
      </div>
      {/* mobile controls */}
      <div className="md:hidden flex flex-wrap items-center gap-2 px-4 pt-2 pb-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-800"><Building2 size={13} className="text-ink-400" />{ACCOUNT.name}</span>
        <span className="rounded-full bg-[#fff6dc] px-1.5 py-[1px] text-[10.5px] font-semibold text-[#7a5a00] ring-1 ring-inset ring-[#f0d98a]">Prototype · synthetic</span>
        <div className="flex w-full flex-wrap items-center gap-2">
          <Segmented size="sm" label="Environment" value={env} onChange={(v) => dispatch({ type: 'env', env: v })} options={[{ value: 'production', label: 'Production' }, { value: 'sandbox', label: 'Sandbox' }]} />
          <Segmented size="sm" label="Time range" value={range} onChange={(v) => dispatch({ type: 'range', range: v })} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
          <span className="ml-auto text-[11.5px] text-ink-500">Updated 15:00</span>
        </div>
      </div>
      <div className="sr-only" aria-live="polite">{title}{subtitle ? '' : ''}</div>
    </header>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-[22px] md:text-[24px] font-semibold tracking-[-0.02em] text-ink-900">{title}</h1>
        {sub && <p className="mt-1 text-[13.5px] text-ink-500 max-w-[720px]">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useUi();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 left-4 sm:left-auto z-[80] flex flex-col items-end gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex w-full sm:w-[380px] items-start gap-3 rounded-xl bg-ink-900 px-4 py-3 text-white shadow-pop">
            <CheckCircle2 size={18} className={cx('mt-[1px] shrink-0', t.tone === 'warn' ? 'text-[#f5c451]' : t.tone === 'info' ? 'text-[#a9acff]' : 'text-[#5fd394]')} />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium">{t.title}</div>
              {t.body && <div className="mt-0.5 text-[12.5px] text-white/65 leading-snug">{t.body}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-white/50 hover:text-white"><X size={16} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
