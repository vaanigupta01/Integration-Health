import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { AlertTriangle, Ban, CheckCircle2, Info, Loader2, RotateCw, Sparkles, X, XCircle } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Severity } from '../data/issues';
import type { Status, Stream } from '../data/types';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------------- Tooltip ----------------
export function Tooltip({ content, children, side = 'top', className, width = 260 }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom'; className?: string; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; side: 'top' | 'bottom' }>({ x: 0, y: 0, side });
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const s = side === 'top' && r.top < 140 ? 'bottom' : side;
    const x = Math.min(Math.max(r.left + r.width / 2, width / 2 + 8), window.innerWidth - width / 2 - 8);
    setPos({ x, y: s === 'top' ? r.top - 8 : r.bottom + 8, side: s });
  }, [open, side, width]);
  return (
    <span ref={ref} className={cx('inline-flex', className)} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} aria-describedby={open ? id : undefined}>
      {children}
      {open && createPortal(
        <span id={id} role="tooltip" style={{ left: pos.x, top: pos.y, width, transform: `translate(-50%, ${pos.side === 'top' ? '-100%' : '0'})` }} className="pointer-events-none fixed z-[100] rounded-lg bg-ink-900 px-3 py-2 text-[12px] leading-[1.45] font-normal text-white/90 shadow-pop normal-case tracking-normal text-left">
          {content}
        </span>,
        document.body,
      )}
    </span>
  );
}

export function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Tooltip width={280} content={<span className="block"><span className="block font-semibold text-white mb-1">{title}</span>{children}</span>}>
      <button type="button" aria-label={`About ${title}`} className="text-ink-400 hover:text-ink-700 transition-colors rounded-full">
        <Info size={14} strokeWidth={2} />
      </button>
    </Tooltip>
  );
}

// ---------------- AI badge ----------------
export function AIBadge({ prod, label = 'AI' }: { prod: string; label?: string }) {
  return (
    <Tooltip width={280} content={<span><span className="block font-semibold text-white mb-1">Simulated in prototype</span>In production: {prod}<span className="block mt-1.5 text-white/60">AI never retries or changes anything on its own. A human clicks.</span></span>}>
      <span tabIndex={0} className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-accent-50 to-[#f4ecff] px-1.5 py-[1px] text-[10.5px] font-semibold tracking-wide text-accent ring-1 ring-inset ring-accent/15 cursor-help">
        <Sparkles size={10} strokeWidth={2.5} />{label}
      </span>
    </Tooltip>
  );
}

// ---------------- Status pill ----------------
const STATUS_META: Record<Status, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  succeeded: { label: 'Succeeded', cls: 'bg-ok-bg text-ok', Icon: CheckCircle2 },
  failed: { label: 'Failed', cls: 'bg-fail-bg text-fail', Icon: XCircle },
  in_progress: { label: 'In progress', cls: 'bg-prog-bg text-prog', Icon: Loader2 },
  warning: { label: 'Warning', cls: 'bg-warn-bg text-warn', Icon: AlertTriangle },
  retrying: { label: 'Retrying', cls: 'bg-prog-bg text-prog', Icon: RotateCw },
  dropped: { label: 'Dropped', cls: 'bg-drop-bg text-drop', Icon: Ban },
};

export function statusLabel(s: Status, stream?: Stream) {
  if (s === 'succeeded' && (stream === 'callback' || stream === 'invite')) return 'Delivered';
  if (s === 'failed' && stream === 'invite') return 'Not delivered';
  return STATUS_META[s].label;
}

export function StatusPill({ status, stream, size = 'sm' }: { status: Status; stream?: Stream; size?: 'sm' | 'md' }) {
  const m = STATUS_META[status];
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full font-medium', m.cls, size === 'sm' ? 'px-2 py-[2px] text-[11.5px]' : 'px-2.5 py-1 text-[12.5px]')}>
      <m.Icon size={size === 'sm' ? 12 : 14} strokeWidth={2.25} aria-hidden />
      {statusLabel(status, stream)}
    </span>
  );
}

// ---------------- Severity ----------------
const SEV: Record<Severity, string> = {
  Critical: 'bg-risk text-white',
  High: 'bg-fail-bg text-fail ring-1 ring-inset ring-fail/20',
  Medium: 'bg-prog-bg text-prog ring-1 ring-inset ring-prog/20',
  Low: 'bg-ink-100 text-ink-600 ring-1 ring-inset ring-ink-200',
};
export function SeverityTag({ severity }: { severity: Severity }) {
  return <span className={cx('inline-flex items-center rounded-md px-1.5 py-[1px] text-[11px] font-semibold uppercase tracking-[0.04em]', SEV[severity])}>{severity}</span>;
}

// ---------------- Button ----------------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'; size?: 'sm' | 'md'; icon?: ReactNode };
export function Button({ variant = 'secondary', size = 'md', icon, className, children, ...p }: BtnProps) {
  const v = {
    primary: 'bg-accent text-white hover:bg-accent-700 shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(30_32_120/0.3)] disabled:bg-ink-200 disabled:text-ink-500 disabled:shadow-none',
    secondary: 'bg-white text-ink-800 ring-1 ring-inset ring-ink-200 hover:bg-ink-50 hover:ring-ink-300 shadow-[0_1px_2px_rgb(16_18_27/0.04)] disabled:text-ink-400 disabled:bg-ink-50',
    ghost: 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 disabled:text-ink-300',
    subtle: 'bg-accent-50 text-accent hover:bg-accent-100 disabled:bg-ink-100 disabled:text-ink-400',
    danger: 'bg-fail text-white hover:bg-risk disabled:bg-ink-200',
  }[variant];
  const s = size === 'sm' ? 'h-7 px-2.5 text-[12.5px] gap-1.5 rounded-md' : 'h-9 px-3.5 text-[13.5px] gap-2 rounded-lg';
  return (
    <button type="button" {...p} className={cx('inline-flex items-center justify-center whitespace-nowrap font-medium transition-[background,color,box-shadow] duration-150 select-none', v, s, className)}>
      {icon}
      {children}
    </button>
  );
}

// ---------------- Segmented control ----------------
export function Segmented<T extends string>({ value, options, onChange, label, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md' }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg bg-ink-100 p-[3px]">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cx('relative rounded-md font-medium transition-colors', size === 'sm' ? 'px-2 py-[3px] text-[12px]' : 'px-2.5 py-1 text-[12.5px]', value === o.value ? 'text-ink-900' : 'text-ink-500 hover:text-ink-800')}>
          {value === o.value && <motion.span layoutId={id} className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgb(16_18_27/0.08),0_0_0_1px_rgb(16_18_27/0.05)]" transition={{ type: 'spring', duration: 0.3, bounce: 0.15 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

// ---------------- Animated number ----------------
export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString('en-IN') }: { value: number; format?: (n: number) => string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, format);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; mv.set(value); return; }
    const c = animate(mv, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1] });
    return () => c.stop();
  }, [value, mv]);
  return <motion.span className="tnum">{text}</motion.span>;
}

// ---------------- Focus trap helper ----------------
function useFocusTrap(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current?.querySelector<HTMLElement>('button:not([disabled]), input, textarea, select');
      el?.focus();
    }, 30);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { clearTimeout(t); document.removeEventListener('keydown', key); prev?.focus?.(); };
  }, [open, onClose]);
  return ref;
}

// ---------------- Drawer ----------------
export function Drawer({ open, onClose, children, label, width = 640 }: { open: boolean; onClose: () => void; children: ReactNode; label: string; width?: number }) {
  const ref = useFocusTrap(open, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div className="absolute inset-0 bg-ink-950/25 backdrop-blur-[1px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            style={{ maxWidth: width }}
            className="absolute right-0 top-0 flex h-full w-full flex-col bg-white shadow-drawer sm:rounded-l-2xl"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 34, stiffness: 340 }}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Close" className="grid size-8 place-items-center rounded-lg text-ink-500 hover:bg-ink-100 hover:text-ink-900 transition-colors">
      <X size={18} />
    </button>
  );
}

// ---------------- Modal ----------------
export function Modal({ open, onClose, title, children, footer, width = 520, icon }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number; icon?: ReactNode }) {
  const ref = useFocusTrap(open, onClose);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] grid place-items-center p-0 sm:p-6">
          <motion.div className="absolute inset-0 bg-ink-950/35 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            style={{ maxWidth: width }}
            className="relative flex h-full w-full flex-col bg-white shadow-pop sm:h-auto sm:max-h-[88vh] sm:rounded-2xl"
            initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-start gap-3 px-6 pt-5 pb-3">
              {icon}
              <h2 className="flex-1 pt-1 text-[16px] font-semibold text-ink-900">{title}</h2>
              <CloseButton onClick={onClose} />
            </div>
            <div className="flex-1 overflow-y-auto px-6 pb-5 scrollbar-thin">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink-150 bg-ink-50/60 px-6 py-3.5 sm:rounded-b-2xl">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ---------------- Misc ----------------
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-ink-200 bg-white px-1 font-mono text-[10.5px] text-ink-500">{children}</kbd>;
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('font-mono text-[12px]', className)}>{children}</span>;
}

export function SectionTitle({ children, right, sub }: { children: ReactNode; right?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
      <div>
        <h2 className="font-display text-[15.5px] font-bold tracking-[-0.01em] text-ink-900 flex items-center gap-2">{children}</h2>
        {sub && <p className="text-[12.5px] text-ink-500 mt-0.5">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className="h-full rounded-full bg-gradient-to-r from-accent-500 to-accent" initial={{ width: 0 }} animate={{ width: `${value * 100}%` }} transition={{ ease: 'linear', duration: 0.12 }} />
    </div>
  );
}

export function Checkbox({ checked, indeterminate, onChange, label }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  return (
    <input ref={ref} type="checkbox" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} onClick={(e) => e.stopPropagation()}
      className="size-4 cursor-pointer rounded border-ink-300 accent-[#3b3fb6]" />
  );
}
