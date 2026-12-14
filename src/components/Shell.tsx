import { AnimatePresence, motion } from 'framer-motion';
import { Activity, BellRing, CheckCircle2, Info, LayoutDashboard, PanelLeftClose, PanelLeftOpen, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ACCOUNT } from '../data/constants';
import { type Page } from '../lib/router';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { Segmented, Tooltip, cx } from './ui';

const NAV: { page: Page; label: string; Icon: typeof Activity }[] = [
  { page: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { page: 'activity', label: 'Activity', Icon: Activity },
  { page: 'alerts', label: 'Alerts', Icon: BellRing },
  { page: 'about', label: 'About', Icon: Info },
];

const LOGO_URL = 'https://play-lh.googleusercontent.com/QwBG_mbNSPlDvbwAO3xT0cFRUXfqR7j1nQ8YwKP8MRux3kjRzSjVmE1HmJAJJ6kdvtdusVJeqjbbBtDrR_IRx2o=w240-h480-rw';

export function Logo({ size = 32 }: { size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <div style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-accent-500 to-accent-700 font-display text-[15px] font-bold text-white">L</div>;
  }
  return <img src={LOGO_URL} alt="Leegality" width={size} height={size} onError={() => setFailed(true)} referrerPolicy="no-referrer" style={{ width: size, height: size }} className="shrink-0 rounded-[10px] object-cover shadow-[0_1px_3px_rgb(16_18_27/0.12),0_0_0_1px_rgb(16_18_27/0.06)]" />;
}

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <Logo />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-[14px] font-bold tracking-[-0.01em] text-ink-900 truncate">Leegality</div>
          <div className="text-[11.5px] font-medium text-accent truncate">Integration Health</div>
        </div>
      )}
    </div>
  );
}

const SIDEBAR_KEY = 'ih.sidebar.v2';

/**
 * Expanded by default on wide screens so page names are visible; collapsed below 1280px.
 * Only an explicit click is remembered, so the default still applies to anyone who hasn't chosen.
 */
export function useSidebar() {
  const [open, setOpen] = useState(() => {
    try { const saved = localStorage.getItem(SIDEBAR_KEY); if (saved) return saved === 'open'; } catch { /* ignore */ }
    return window.innerWidth >= 1280;
  });
  const toggle = () => setOpen((o) => {
    try { localStorage.setItem(SIDEBAR_KEY, o ? 'closed' : 'open'); } catch { /* ignore */ }
    return !o;
  });
  return [open, toggle] as const;
}

export function Sidebar({ page, openIssues, open: pinned, onToggle }: { page: Page; openIssues: number; open: boolean; onToggle: () => void }) {
  const { env, rules } = useStore();
  const activeRules = rules.filter((r) => r.on).length;
  // Collapsed sidebar peeks open on hover, after a short pause so passing the cursor over it doesn't flicker.
  // It floats over the page instead of pushing it, so tables don't reflow under the cursor.
  const [peek, setPeek] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const enter = () => { if (pinned) return; window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setPeek(true), 220); };
  const leave = () => { window.clearTimeout(timer.current); setPeek(false); };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => { if (pinned) setPeek(false); }, [pinned]);
  const open = pinned || peek;
  return (
    <motion.div initial={false} animate={{ width: pinned ? 228 : 68 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
      className="hidden md:block shrink-0 sticky top-0 h-screen z-40">
    <motion.aside initial={false} animate={{ width: open ? 228 : 68 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}
      onMouseEnter={enter} onMouseLeave={leave}
      className={cx('absolute inset-y-0 left-0 flex flex-col border-r border-white/60 backdrop-blur-xl overflow-hidden transition-[background-color,box-shadow] duration-200',
        peek ? 'bg-white/95 shadow-[8px_0_32px_-8px_rgb(59_63_182/0.22)]' : 'bg-white/65')}>
      <div className={cx('flex items-center pt-4 pb-5', open ? 'px-4' : 'px-[18px]')}><Brand compact={!open} /></div>
      <nav aria-label="Main" className="px-2.5 space-y-1">
        {NAV.map(({ page: p, label, Icon }) => {
          const active = p === page;
          const badge = p === 'overview' && env === 'production' && openIssues > 0 ? openIssues : null;
          const link = (
            <a key={p} href={`#/${p}`} aria-current={active ? 'page' : undefined} aria-label={open ? undefined : label}
              className={cx('group relative flex h-10 items-center gap-3 rounded-xl text-[13.5px] font-medium transition-colors', open ? 'px-3' : 'justify-center px-0 w-[46px]',
                active ? 'bg-gradient-to-r from-accent-100 to-accent-50 text-accent-700' : 'text-ink-600 hover:text-ink-900 hover:bg-white')}>
              {active && <motion.span layoutId="nav-active" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-accent" />}
              <Icon size={18} strokeWidth={2} className={active ? 'text-accent' : 'text-ink-400 group-hover:text-ink-700'} />
              {open && <span className="whitespace-nowrap">{label}</span>}
              {badge !== null && (open
                ? <span className="ml-auto rounded-full bg-fail px-1.5 text-[11px] font-semibold text-white tnum">{badge}</span>
                : <span className="absolute right-1 top-1 grid min-w-4 h-4 place-items-center rounded-full bg-fail px-1 text-[10px] font-bold text-white tnum ring-2 ring-white">{badge}</span>)}
              {open && p === 'alerts' && <span className="ml-auto text-[11px] text-ink-400 tnum">{activeRules} on</span>}
            </a>
          );
          return open ? link : <Tooltip key={p} content={label} side="top" width={110}>{link}</Tooltip>;
        })}
      </nav>
      <div className="mt-auto p-2.5 space-y-2">
        {open && (
          <div className="rounded-xl bg-gradient-to-br from-accent-50 to-[#fdf2f8] p-3 text-[11.5px] leading-relaxed text-ink-600 ring-1 ring-accent/10">
            <div className="font-semibold text-ink-800 mb-0.5">A proposed new tab</div>
            Would sit in the Leegality dashboard next to Documents and Workflows. Prototype with synthetic data.
          </div>
        )}
        <button onClick={() => { setPeek(false); onToggle(); }} aria-label={pinned ? 'Collapse sidebar' : peek ? 'Keep sidebar open' : 'Expand sidebar'} aria-expanded={pinned}
          className={cx('flex h-10 items-center gap-3 rounded-xl text-[13px] font-medium text-ink-500 hover:bg-white hover:text-ink-900 transition-colors', open ? 'w-full px-3' : 'w-[46px] justify-center')}>
          {pinned ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}{open && (pinned ? 'Collapse' : 'Keep open')}
        </button>
      </div>
    </motion.aside>
    </motion.div>
  );
}

export function MobileNav({ page }: { page: Page }) {
  return (
    <nav aria-label="Main" className="md:hidden flex gap-1.5 overflow-x-auto px-4 pb-2 scrollbar-thin">
      {NAV.map(({ page: p, label, Icon }) => (
        <a key={p} href={`#/${p}`} aria-current={p === page ? 'page' : undefined}
          className={cx('flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-medium', p === page ? 'bg-accent text-white shadow-[0_4px_12px_-4px_rgb(59_63_182/0.6)]' : 'text-ink-600 bg-white ring-1 ring-ink-200')}>
          <Icon size={14} />{label}
        </a>
      ))}
    </nav>
  );
}

function Account() {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#1f2937] to-[#0b0d12] font-display text-[11px] font-bold text-white">KF</span>
      <span className="min-w-0 leading-tight">
        <span className="block font-display text-[14px] font-semibold text-ink-900 truncate">{ACCOUNT.name}</span>
        <span className="block text-[11.5px] text-ink-500 truncate">Demo account · synthetic data</span>
      </span>
    </div>
  );
}

export function Header({ title }: { title: string }) {
  const { env, range, dispatch, rules } = useStore();
  const alertsOn = rules.some((r) => r.on);
  return (
    <header className="sticky top-0 z-30 border-b border-white/70 bg-white/55 backdrop-blur-xl">
      <div className="flex items-center gap-3 px-4 md:px-8 pt-3 md:pt-0 md:h-[64px]">
        <div className="md:hidden flex-1"><Brand /></div>
        <div className="hidden md:flex min-w-0"><Account /></div>
        <div className="ml-auto hidden md:flex items-center gap-2.5">
          <Segmented label="Environment" value={env} onChange={(v) => dispatch({ type: 'env', env: v })} options={[{ value: 'production', label: 'Production' }, { value: 'sandbox', label: 'Sandbox' }]} />
          <Segmented label="Time range" value={range} onChange={(v) => dispatch({ type: 'range', range: v })} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
          <div className="h-5 w-px bg-ink-200 mx-1" />
          <Tooltip content="Data is frozen at 17 Dec 2026, 15:00 IST so the demo never changes. In production this refreshes every 30 seconds.">
            <span tabIndex={0} className="flex items-center gap-1.5 text-[12px] text-ink-500 whitespace-nowrap"><RefreshCw size={12} />Updated 15:00</span>
          </Tooltip>
          <a href="#/alerts" className={cx('flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset', alertsOn ? 'bg-ok-bg text-ok ring-ok/20' : 'bg-ink-100 text-ink-500 ring-ink-200')}>
            <span className={cx('size-1.5 rounded-full', alertsOn ? 'bg-ok animate-pulse' : 'bg-ink-400')} />Alerts {alertsOn ? 'on' : 'off'}
          </a>
        </div>
        <a href="#/alerts" className="md:hidden flex items-center gap-1 rounded-full bg-ok-bg px-2 py-[3px] text-[11.5px] font-medium text-ok"><span className="size-1.5 rounded-full bg-ok" />Alerts on</a>
      </div>
      {/* mobile controls */}
      <div className="md:hidden flex flex-wrap items-center gap-2 px-4 pt-2.5 pb-2.5">
        <Account />
        <div className="flex w-full flex-wrap items-center gap-2">
          <Segmented size="sm" label="Environment" value={env} onChange={(v) => dispatch({ type: 'env', env: v })} options={[{ value: 'production', label: 'Production' }, { value: 'sandbox', label: 'Sandbox' }]} />
          <Segmented size="sm" label="Time range" value={range} onChange={(v) => dispatch({ type: 'range', range: v })} options={[{ value: '24h', label: '24h' }, { value: '7d', label: '7d' }, { value: '30d', label: '30d' }]} />
          <span className="ml-auto text-[11.5px] text-ink-500">Updated 15:00</span>
        </div>
      </div>
      <div className="sr-only" aria-live="polite">{title}</div>
    </header>
  );
}

export function PageTitle({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="font-display text-[24px] md:text-[28px] font-bold tracking-[-0.025em] text-ink-900">{title}</h1>
        {sub && <p className="mt-1.5 text-[13.5px] text-ink-500 max-w-[760px]">{sub}</p>}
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
