import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Hash, Mail, Send, Sparkles, Webhook } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageTitle } from '../components/Shell';
import { AIBadge, Button, Modal, Segmented, cx } from '../components/ui';
import { CREDITS, NOW, URL_CHANGE } from '../data/constants';
import { callbackAnomaly, callbackStats, creditRunwayDays, docsAtRisk, inviteStats, liveIssues, p95Seconds, requestStats } from '../data/selectors';
import { fmtWhen, num, pct } from '../lib/format';
import { useStore, type AlertRule } from '../state/store';
import { useUi } from '../state/ui';

export function Alerts() {
  const { rules, dispatch } = useStore();
  const { toast } = useUi();
  const [preview, setPreview] = useState<AlertRule | null>(null);
  const on = rules.filter((r) => r.on).length;
  return (
    <div>
      <PageTitle title="Alerts" sub="So ops are never blindsided again. These rules are recommended from your last 30 days of failures; each one would have caught an issue on the Overview within minutes." right={<span className="flex items-center gap-1.5 rounded-full bg-ok-bg px-2.5 py-1 text-[12.5px] font-medium text-ok"><BellRing size={14} />{on} of {rules.length} rules on</span>} />
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-5 items-start">
        <section className="card divide-y divide-ink-150 overflow-hidden" aria-label="Recommended rules">
          <div className="px-5 py-3.5 flex items-center justify-between"><h2 className="text-[14.5px] font-semibold">Recommended rules</h2><span className="text-[12px] text-ink-500">Pre-set from your traffic</span></div>
          {rules.map((r) => <RuleRow key={r.id} rule={r} onTest={() => { setPreview(r); toast({ title: 'Test alert sent', body: `To ${r.recipients.split(',')[0]}${r.recipients.includes(',') ? ' and others' : ''}.`, tone: 'info' }); }} onChange={(patch) => dispatch({ type: 'rule', id: r.id, patch })} />)}
        </section>
        <Digest />
      </div>
      <TestPreview rule={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx('relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-ink-300')}>
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 32 }} className={cx('absolute top-[3px] size-4 rounded-full bg-white shadow', on ? 'right-[3px]' : 'left-[3px]')} />
    </button>
  );
}

function RuleRow({ rule, onChange, onTest }: { rule: AlertRule; onChange: (p: Partial<AlertRule>) => void; onTest: () => void }) {
  const ch = [
    { k: 'email' as const, label: 'Email', Icon: Mail },
    { k: 'slack' as const, label: 'Slack', Icon: Hash },
    { k: 'webhook' as const, label: 'Webhook', Icon: Webhook },
  ];
  return (
    <div className={cx('px-5 py-4 transition-opacity', !rule.on && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <Toggle on={rule.on} onChange={(on) => onChange({ on })} label={rule.title} />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-ink-900">{rule.title}</div>
          <div className="text-[12.5px] text-ink-500 mt-0.5">{rule.detail}</div>
          {rule.note && <div className="mt-1.5 inline-block rounded-md bg-accent-50 px-2 py-1 text-[12px] text-accent">{rule.note}</div>}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {ch.map(({ k, label, Icon }) => (
              <button key={k} aria-pressed={rule.channels[k]} onClick={() => onChange({ channels: { ...rule.channels, [k]: !rule.channels[k] } })}
                className={cx('inline-flex items-center gap-1 rounded-md px-2 py-[3px] text-[12px] font-medium ring-1 ring-inset transition-colors', rule.channels[k] ? 'bg-ink-900 text-white ring-ink-900' : 'bg-white text-ink-500 ring-ink-200 hover:text-ink-800')}>
                <Icon size={12} />{label}
              </button>
            ))}
            <span className="ml-1 text-[12px] text-ink-500 truncate max-w-full">→ {rule.recipients}</span>
          </div>
        </div>
        <Button size="sm" variant="ghost" icon={<Send size={13} />} onClick={onTest} className="hidden sm:inline-flex">Send test alert</Button>
      </div>
      <Button size="sm" variant="ghost" icon={<Send size={13} />} onClick={onTest} className="sm:hidden mt-2 ml-[50px]">Send test alert</Button>
    </div>
  );
}

function TestPreview({ rule, onClose }: { rule: AlertRule | null; onClose: () => void }) {
  const { prod } = useStore();
  const [chan, setChan] = useState<'slack' | 'email'>('slack');
  const c = callbackStats(prod.rows);
  const since = prod.rows.filter((r) => r.stream === 'callback' && r.ts >= URL_CHANGE.deployAt);
  const sinceRate = since.length ? since.filter((r) => r.status !== 'succeeded').length / since.length : 0;
  const body: Record<string, { title: string; lines: string[] }> = {
    'fail-rate': { title: `Callback failure rate ${pct(sinceRate)} since 09:15 (threshold 5%)`, lines: [`Stream: Callbacks · Workflow: Retail Loan Agreement`, `First failure 09:15 · HTTP 404 from api.kestrelfin.in`, `Likely cause: webhook URL changed 09:14 by r.mehta (Admin)`] },
    'cb-dropped': { title: `Callback dropped after all retries`, lines: [`${c.dropped} callbacks dropped so far · ${docsAtRisk(prod.rows).size} signed documents at risk`, 'Leegality has stopped retrying these. Redeliver from Integration Health.'] },
    runway: { title: `Credit runway ~${creditRunwayDays().toFixed(1)} days (threshold 3)`, lines: [`Balance ${num(CREDITS.balance)} · 7-day burn 610/day · ${num(CREDITS.reserved)} reserved by ${CREDITS.pendingInvites} pending invites`, 'Top up to avoid failures like yesterday 16:05–17:30.'] },
    'bounce-domain': { title: 'Invite bounces: 100% at meridianmotors.in', lines: ['96 hard bounces · 550 5.7.1 Message rejected by policy', 'Resend by WhatsApp or SMS, and send allow-list steps to their IT.'] },
    p95: { title: 'p95 document creation 118s (threshold 30s)', lines: ['Peak 11:00–13:00 · 72 requests still processing', 'Leegality is investigating. Do not resend.'] },
    digest: { title: 'Daily integration health · 17 Dec', lines: ['See the digest preview on this page.'] },
  };
  const b = rule ? body[rule.id] : null;
  return (
    <Modal open={!!rule} onClose={onClose} title="Test alert sent: preview" width={560} footer={<Button variant="primary" onClick={onClose} data-autofocus>Done</Button>}>
      <div className="mb-3"><Segmented size="sm" label="Channel" value={chan} onChange={setChan} options={[{ value: 'slack', label: 'Slack' }, { value: 'email', label: 'Email' }]} /></div>
      {b && (chan === 'slack' ? (
        <div className="rounded-xl bg-[#1a1d21] p-4 text-[13px] text-[#d1d2d3]">
          <div className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-md bg-accent text-white text-[11px] font-bold">IH</span><span className="font-bold text-white">Integration Health</span><span className="rounded bg-[#2c2d30] px-1 text-[10px] text-[#ababad]">APP</span><span className="text-[11.5px] text-[#ababad]">15:00</span></div>
          <div className="mt-2 border-l-4 border-[#e01e5a] pl-3">
            <div className="font-bold text-white">🔴 {b.title}</div>
            {b.lines.map((l) => <div key={l} className="mt-1">{l}</div>)}
            <div className="mt-2.5 flex gap-2"><span className="rounded border border-[#565856] px-2.5 py-1 text-[12px] font-semibold text-white">Open issue</span><span className="rounded border border-[#565856] px-2.5 py-1 text-[12px] font-semibold text-white">View rows</span></div>
          </div>
          <div className="mt-2 text-[11px] text-[#ababad]">#esign-alerts · [TEST]</div>
        </div>
      ) : (
        <div className="rounded-xl ring-1 ring-ink-200 overflow-hidden text-[13px]">
          <div className="bg-ink-50 px-4 py-2.5 text-[12px] text-ink-600 space-y-0.5"><div><b>From:</b> Leegality Integration Health &lt;alerts@leegality.com&gt;</div><div><b>To:</b> {rule!.recipients}</div><div><b>Subject:</b> [TEST] {b.title}</div></div>
          <div className="p-4 space-y-1.5 text-ink-700">{b.lines.map((l) => <p key={l}>{l}</p>)}<p className="pt-2"><span className="inline-block rounded-md bg-accent px-3 py-1.5 text-white font-medium">Open in Integration Health</span></p></div>
        </div>
      ))}
    </Modal>
  );
}

function Digest() {
  const { prod } = useStore();
  const req = requestStats(prod.rows), cb = callbackStats(prod.rows), inv = inviteStats(prod.rows);
  const atRisk = docsAtRisk(prod.rows).size;
  const issues = liveIssues(prod.rows).filter((i) => !i.resolved);
  const anomaly = callbackAnomaly(prod);
  const [show, setShow] = useState(true);
  const p95 = p95Seconds(prod.rows);
  const lines = useMemo(() => {
    const out: string[] = [];
    out.push(`${num(req.total)} requests (${pct(req.successRate)} succeeded), ${num(cb.total)} callbacks (${pct(cb.rate)} delivered), ${num(inv.total)} invites (${pct(inv.rate)} delivered).`);
    if (atRisk) out.push(`Biggest problem: since 09:15 Retail Loan callbacks are hitting a removed URL (404), about ${Math.round(anomaly.multiplier)}× the usual failure rate. ${atRisk} loans are signed but still pending in our LOS. Fix: update the URL on 412 in-flight documents, then redeliver.`);
    else out.push('All signed documents have reached our systems. Callback issue from 09:15 is resolved.');
    const stamps = issues.find((i) => i.id === 'ISS-2'); if (stamps) out.push(`Stamp series 03 (MH ₹500) ran out at 08:02; ${stamps.open} loan agreements are waiting on a restock.`);
    const cr = issues.find((i) => i.id === 'ISS-3'); if (cr) out.push(`${cr.open} requests from yesterday’s credit outage (16:05–17:30) still need a retry. Runway is ~${creditRunwayDays().toFixed(1)} days at 610/day: top up today.`);
    out.push(`Leegality is slow at peak (p95 ${Math.round(p95)}s vs 6s); 72 requests are still processing, so don’t resend them.`);
    const b = issues.find((i) => i.id === 'ISS-5'); if (b) out.push(`Meridian Motors’ mail gateway is blocking our invites (${b.open} bounces). Dealer Ops to resend by WhatsApp.`);
    return out;
  }, [req.total, req.successRate, cb.total, cb.rate, inv.total, inv.rate, atRisk, anomaly.multiplier, issues, p95]);
  return (
    <section className="card overflow-hidden" aria-labelledby="digest-h">
      <div className="flex items-center gap-2 px-5 py-3.5 border-b border-ink-150">
        <h2 id="digest-h" className="text-[14.5px] font-semibold">Daily digest preview</h2>
        <AIBadge prod="An LLM writes a short summary of the day from the same numbers and issues shown here, in the voice of an ops update. Every number links back to its rows." />
        <span className="ml-auto text-[12px] text-ink-500">Tomorrow 09:00 → ops-head</span>
      </div>
      <AnimatePresence initial={false}>
        {show && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-5">
            <div className="text-[12px] text-ink-500">Integration health · last 24 hours to {fmtWhen(NOW)}</div>
            <div className="mt-1 text-[16px] font-semibold text-ink-900">{atRisk ? `${issues.filter((i) => i.severity === 'Critical' || i.severity === 'High').length} things need you today; one is critical.` : 'A quieter day: nothing critical open.'}</div>
            <ul className="mt-3 space-y-2.5">
              {lines.map((l, i) => <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-700"><span className={cx('mt-[9px] size-1.5 shrink-0 rounded-full', i === 0 ? 'bg-ink-300' : i === 1 && atRisk ? 'bg-risk' : 'bg-prog-fill')} />{l}</li>)}
            </ul>
            <div className="mt-4 rounded-lg bg-ink-50 px-3 py-2 text-[12px] text-ink-500 flex items-center gap-2"><Sparkles size={12} className="text-accent" />Simulated: written from today’s numbers, which update as you fix issues.</div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="px-5 pb-4 -mt-1"><button onClick={() => setShow((s) => !s)} className="text-[12.5px] font-medium text-accent hover:underline">{show ? 'Hide preview' : 'Show preview'}</button></div>
    </section>
  );
}
