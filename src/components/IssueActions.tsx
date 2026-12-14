import { ArrowRight, Bell, BellRing, Check, ClipboardCopy, CreditCard, KeyRound, Link2, ListChecks, Mail, MessageCircle, RotateCw, Send, Stamp } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { IDEMPOTENCY_NOTE } from '../data/actions';
import { NEW_WEBHOOK, OLD_WEBHOOK } from '../data/constants';
import { filtersToParams } from '../data/filters';
import type { IssueActionId } from '../data/issues';
import { docsAtRisk, inflightOnOldUrl, isOpen, type LiveIssue } from '../data/selectors';
import { navigate } from '../lib/router';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { Button, Modal, Mono, ProgressBar, Tooltip, cx } from './ui';

type Kind = 'retry' | 'redeliver' | 'resend';

type Job = { title: string; ids: string[]; kind: Kind; note: string; done: string; doneBody?: string; verb: string };
const BulkCtx = createContext<((j: Job) => void) | null>(null);

/** One app-level progress modal, so it survives the issue card re-rendering as "resolved". */
export function BulkRunProvider({ children }: { children: ReactNode }) {
  const { run, modal } = useBulkRunLocal();
  return <BulkCtx.Provider value={run}>{children}{modal}</BulkCtx.Provider>;
}

export function useBulkRun() {
  const run = useContext(BulkCtx)!;
  return { run, modal: null as ReactNode };
}

/** Runs a bulk action with a visible progress bar, then mutates the rows. Used by issues and the Activity bulk bar. */
function useBulkRunLocal() {
  const { resolveRows } = useStore();
  const { toast } = useUi();
  const [job, setJob] = useState<Job | null>(null);
  const [progress, setProgress] = useState(0);
  const [finished, setFinished] = useState(false);
  const raf = useRef<number>(0);

  useEffect(() => {
    if (!job) return;
    setProgress(0); setFinished(false);
    const dur = Math.min(2600, 900 + job.ids.length * 5);
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      setProgress(p);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else {
        resolveRows(job.ids, job.kind, job.note);
        setFinished(true);
        toast({ title: job.done, body: job.doneBody });
      }
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [job, resolveRows, toast]);

  const run = (j: Job) => setJob(j);
  const close = () => { if (finished || !job) { setJob(null); } };
  const n = job?.ids.length ?? 0;
  const modal = (
    <Modal open={!!job} onClose={close} title={job?.title ?? ''} width={460}
      footer={<Button variant={finished ? 'primary' : 'secondary'} disabled={!finished} onClick={close} data-autofocus>{finished ? 'Done' : 'Working…'}</Button>}>
      <div className="space-y-3">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="text-ink-600">{finished ? `${job?.verb} complete` : `${job?.verb}…`}</span>
          <span className="tnum font-medium text-ink-900">{Math.round(progress * n).toLocaleString('en-IN')} / {n.toLocaleString('en-IN')}</span>
        </div>
        <ProgressBar value={progress} />
        <p className="text-[12.5px] text-ink-500">{job?.kind === 'retry' ? IDEMPOTENCY_NOTE : job?.kind === 'redeliver' ? 'Each callback is sent with its original event payload and event ID, so your endpoint can de-duplicate.' : 'Invites are resent on the new channel; the signing link stays the same.'}</p>
        {finished && <p className="flex items-center gap-1.5 text-[13px] font-medium text-ok"><Check size={15} />{job?.done}</p>}
      </div>
    </Modal>
  );
  return { run, modal };
}

function copy(text: string) {
  navigator.clipboard?.writeText(text).catch(() => {});
}

export const TOKEN_STEPS = `Fix: nightly Dealer batch is using an expired Leegality API token
1. Leegality dashboard → Settings → API → Generate new token (Production).
2. Update the secret LEEGALITY_AUTH_TOKEN used by the dealer-agreements-nightly job.
3. Restart the job's worker so it picks up the new secret.
4. Tell ops; they will retry the 52 failed requests from Integration Health.`;

export const ALLOWLIST_TEXT = `Hi Meridian Motors IT team,

Invites to sign Kestrel Finance dealer agreements are being rejected by your mail gateway (550 5.7.1 Message rejected by policy).
Please allow-list:
  • Sender domain: leegality.com (and its SPF include)
  • Sender address: no-reply@leegality.com
After this, invites will reach @meridianmotors.in inboxes again.

Thanks,
Dealer Ops, Kestrel Finance`;

export function IssueActions({ issue, compact, onlyPrimary }: { issue: LiveIssue; compact?: boolean; onlyPrimary?: boolean }) {
  const { prod, flags, dispatch } = useStore();
  const { toast } = useUi();
  const { run, modal } = useBulkRun();
  const [confirmUrl, setConfirmUrl] = useState(false);
  const [buyStamps, setBuyStamps] = useState(false);
  const openIds = prod.rows.filter((r) => r.issueId === issue.id && isOpen(r)).map((r) => r.id);
  const n = openIds.length;
  const inflight = inflightOnOldUrl(prod.documents);
  const atRisk = docsAtRisk(prod.rows).size;
  const size = compact ? 'sm' : 'md';
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };

  const btn: Partial<Record<IssueActionId, ReactNode>> = {
    update_url: inflight > 0
      ? <Button key="u" size={size} variant="primary" icon={<Link2 size={14} />} onClick={stop(() => setConfirmUrl(true))}>Update URL on {inflight} in-flight documents</Button>
      : <Button key="u" size={size} variant="secondary" disabled icon={<Check size={14} />}>URL updated on 412 documents</Button>,
    redeliver_callbacks: (
      <Tooltip key="r" content={flags.urlUpdated ? 'Sends each failed callback again to the v2 URL with its original payload.' : 'Unlocks after you update the URL. Redelivering to the old URL would just 404 again.'}>
        <Button size={size} variant={flags.urlUpdated ? 'primary' : 'secondary'} disabled={!flags.urlUpdated || n === 0} icon={<Send size={14} />}
          onClick={stop(() => run({ title: `Redeliver ${n} callbacks`, ids: openIds, kind: 'redeliver', note: 'Redelivered after URL fix', verb: 'Redelivering', done: `${n} callbacks delivered`, doneBody: `${atRisk} at-risk loans are now marked signed in your system.` }))}>
          {n === 0 ? 'All callbacks delivered' : `Redeliver ${n} callbacks`}
        </Button>
      </Tooltip>
    ),
    buy_stamps: flags.stampsRestocked
      ? <Button key="b" size={size} disabled icon={<Check size={14} />}>Stamps restocked</Button>
      : <Button key="b" size={size} variant="primary" icon={<Stamp size={14} />} onClick={stop(() => setBuyStamps(true))}>Buy stamps</Button>,
    retry_stamps: (
      <Tooltip key="rs" content={flags.stampsRestocked ? IDEMPOTENCY_NOTE : 'Retrying now would fail again: series 03 is out of stock.'}>
        <Button size={size} variant={flags.stampsRestocked ? 'primary' : 'secondary'} disabled={!flags.stampsRestocked || n === 0} icon={<RotateCw size={14} />}
          onClick={stop(() => run({ title: `Retry ${n} requests`, ids: openIds, kind: 'retry', note: 'Retried after stamp restock', verb: 'Retrying', done: `${n} loan agreements created` }))}>
          {n === 0 ? 'All retried' : flags.stampsRestocked ? `Retry ${n}` : `Retry ${n} when restocked`}
        </Button>
      </Tooltip>
    ),
    retry_credits: (
      <Tooltip key="rc" content={`Credits were recharged at 17:30 yesterday. ${IDEMPOTENCY_NOTE}`}>
        <Button size={size} variant="primary" disabled={n === 0} icon={<RotateCw size={14} />}
          onClick={stop(() => run({ title: `Retry ${n} requests`, ids: openIds, kind: 'retry', note: 'Retried after credit recharge', verb: 'Retrying', done: `${n} documents created`, doneBody: 'Credits reserved for the new invites.' }))}>
          {n === 0 ? 'All retried' : `Retry all ${n} now`}
        </Button>
      </Tooltip>
    ),
    buy_credits: <Button key="bc" size={size} icon={<CreditCard size={14} />} onClick={stop(() => toast({ title: 'Opening Billing → Buy credits', body: 'Simulated: in production this links to Leegality’s credit purchase page.', tone: 'info' }))}>Buy credits</Button>,
    copy_token_steps: <Button key="ct" size={size} icon={<ClipboardCopy size={14} />} onClick={stop(() => { copy(TOKEN_STEPS); toast({ title: 'Fix steps copied', body: 'Paste them into your developers’ ticket or Slack.' }); })}>Copy fix steps</Button>,
    confirm_token: !compact ? (
      <label key="cf" className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink-700 ring-1 ring-ink-200 cursor-pointer select-none" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="size-4 accent-[#3b3fb6]" checked={flags.tokenUpdated} onChange={(e) => dispatch({ type: 'flag', key: 'tokenUpdated', value: e.target.checked })} />
        <KeyRound size={14} className="text-ink-400" />Token updated in the batch job
      </label>
    ) : null,
    retry_token: (
      <Tooltip key="rt" content={flags.tokenUpdated ? IDEMPOTENCY_NOTE : 'Unlocks once the token is updated (tick the box in the issue). Retrying with the expired token would fail again.'}>
        <Button size={size} variant={flags.tokenUpdated ? 'primary' : 'secondary'} disabled={!flags.tokenUpdated || n === 0} icon={<RotateCw size={14} />}
          onClick={stop(() => run({ title: `Retry ${n} requests`, ids: openIds, kind: 'retry', note: 'Retried with new token', verb: 'Retrying', done: `${n} dealer agreements created` }))}>
          {n === 0 ? 'All retried' : flags.tokenUpdated ? `Retry ${n}` : `Retry ${n} after updating the token`}
        </Button>
      </Tooltip>
    ),
    resend_whatsapp: (
      <Button key="rw" size={size} variant="primary" disabled={n === 0} icon={<MessageCircle size={14} />}
        onClick={stop(() => run({ title: `Resend ${n} invites by WhatsApp or SMS`, ids: openIds, kind: 'resend', note: 'Resent by WhatsApp', verb: 'Resending', done: `${n} invites resent by WhatsApp`, doneBody: 'Falls back to SMS where the number is not on WhatsApp.' }))}>
        {n === 0 ? 'All resent' : 'Resend by WhatsApp or SMS'}
      </Button>
    ),
    copy_allowlist: <Button key="ca" size={size} icon={<ClipboardCopy size={14} />} onClick={stop(() => { copy(ALLOWLIST_TEXT); toast({ title: 'Allow-list instructions copied', body: 'Ready to send to Meridian Motors’ IT team.' }); })}>Copy allow-list instructions</Button>,
    subscribe_status: (
      <Button key="ss" size={size} variant={flags.statusSubscribed ? 'secondary' : 'primary'} icon={flags.statusSubscribed ? <BellRing size={14} /> : <Bell size={14} />}
        onClick={stop(() => { dispatch({ type: 'flag', key: 'statusSubscribed', value: !flags.statusSubscribed }); toast({ title: flags.statusSubscribed ? 'Unsubscribed from status updates' : 'Subscribed to status updates', body: flags.statusSubscribed ? undefined : 'You’ll get an email and Slack message when Leegality posts an update.', tone: 'info' }); })}>
        {flags.statusSubscribed ? 'Subscribed to updates' : 'Get status updates'}
      </Button>
    ),
    view_fix_list: (
      <Tooltip key="vf" content="Retrying the same payload would fail again. Open the list, fix the data at source, and send new requests.">
        <Button size={size} variant="secondary" icon={<ListChecks size={14} />} onClick={stop(() => navigate('activity', filtersToParams({ issue: issue.id })))}>Fix and resend <ArrowRight size={13} /></Button>
      </Tooltip>
    ),
    resend_email: (
      <Button key="re" size={size} variant="primary" disabled={n === 0} icon={<Mail size={14} />}
        onClick={stop(() => run({ title: `Resend ${n} invites by email`, ids: openIds, kind: 'resend', note: 'Resent by email', verb: 'Resending', done: `${n} invites resent by email` }))}>
        {n === 0 ? 'All resent' : 'Resend by email'}
      </Button>
    ),
    retry_503: (
      <Tooltip key="r5" content={IDEMPOTENCY_NOTE}>
        <Button size={size} variant="primary" disabled={n === 0} icon={<RotateCw size={14} />}
          onClick={stop(() => run({ title: `Retry ${n} requests`, ids: openIds, kind: 'retry', note: 'Retried after temporary error', verb: 'Retrying', done: `${n} documents created` }))}>
          {n === 0 ? 'All retried' : `Retry ${n}`}
        </Button>
      </Tooltip>
    ),
  };

  let actions = issue.actions.filter((a) => !(compact && a === 'confirm_token'));
  if (onlyPrimary) actions = actions.slice(0, 2);

  return (
    <>
      <div className={cx('flex flex-wrap items-center', compact ? 'gap-1.5' : 'gap-2')}>{actions.map((a) => btn[a])}</div>
      {modal}
      <Modal open={confirmUrl} onClose={() => setConfirmUrl(false)} title="Update the webhook URL on in-flight documents?" width={560}
        footer={<>
          <Button onClick={() => setConfirmUrl(false)}>Cancel</Button>
          <Button variant="primary" data-autofocus onClick={() => { dispatch({ type: 'updateUrl' }); setConfirmUrl(false); toast({ title: `Webhook URL updated on ${inflight} documents`, body: 'Future callbacks go to the v2 route. You can now redeliver the 376 failed callbacks.' }); }}>Update {inflight} documents</Button>
        </>}>
        <p className="text-[13.5px] text-ink-600 leading-relaxed">Leegality copies the webhook URL onto each document when it is sent, so editing the workflow did not change documents already out for signing. This updates them in one go.</p>
        <div className="mt-4 rounded-xl border border-ink-200 overflow-hidden text-[12.5px]">
          <div className="flex items-center gap-3 bg-fail-bg/50 px-3.5 py-2.5"><span className="w-10 shrink-0 font-medium text-ink-500">From</span><Mono className="text-fail line-through decoration-fail/40 break-all">{OLD_WEBHOOK}</Mono></div>
          <div className="flex items-center gap-3 bg-ok-bg/50 px-3.5 py-2.5 border-t border-ink-200"><span className="w-10 shrink-0 font-medium text-ink-500">To</span><Mono className="text-ok break-all">{NEW_WEBHOOK}</Mono></div>
        </div>
        <ul className="mt-4 space-y-1.5 text-[13px] text-ink-600">
          <li className="flex gap-2"><Check size={15} className="mt-[2px] text-ok shrink-0" /><span><b className="font-semibold text-ink-800 tnum">{inflight}</b> Retail Loan Agreement documents sent before 09:14</span></li>
          <li className="flex gap-2"><Check size={15} className="mt-[2px] text-ok shrink-0" />Error Webhook URL is unchanged</li>
          <li className="flex gap-2"><Check size={15} className="mt-[2px] text-ok shrink-0" />Nothing is redelivered yet: you’ll do that next</li>
        </ul>
      </Modal>
      <Modal open={buyStamps} onClose={() => setBuyStamps(false)} title="Buy e-stamps" width={480}
        footer={<>
          <Button onClick={() => setBuyStamps(false)}>Cancel</Button>
          <Button variant="primary" data-autofocus onClick={() => { dispatch({ type: 'flag', key: 'stampsRestocked', value: true }); setBuyStamps(false); toast({ title: '500 stamps added to series 03', body: 'Simulated purchase. You can now retry the 41 failed requests.' }); }}>Buy 500 stamps</Button>
        </>}>
        <div className="rounded-xl border border-ink-200 p-4 text-[13px] space-y-2">
          <div className="flex justify-between"><span className="text-ink-500">Series</span><span className="font-medium">03 · Maharashtra · ₹500</span></div>
          <div className="flex justify-between"><span className="text-ink-500">In stock</span><span className="font-medium text-fail tnum">0</span></div>
          <div className="flex justify-between"><span className="text-ink-500">Suggested quantity</span><span className="font-medium tnum">500 (~11 days at today’s pace)</span></div>
        </div>
        <p className="mt-3 text-[12.5px] text-ink-500">Simulated in the prototype. In production this links to Leegality → Stamps → Buy.</p>
      </Modal>
    </>
  );
}
