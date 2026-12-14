import { AnimatePresence, motion } from 'framer-motion';
import { Check, CheckCircle2, ClipboardCopy, Code2, Download, FileText, LifeBuoy, RotateCw, Send, Sparkles, User, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IDEMPOTENCY_NOTE, retryVerdict } from '../data/actions';
import { CATALOG, KIND_EXPLAIN, KIND_LABEL } from '../data/catalog';
import { ACCOUNT, API_ENDPOINT, WF } from '../data/constants';
import { ISSUE_BY_ID } from '../data/issues';
import type { EventRow } from '../data/types';
import { download, eventLog, plainReason, rowKind, whoActs } from '../lib/export';
import { clientVoice, fmtIso, fmtWhen, maskEmail, maskPhone } from '../lib/format';
import { STREAM_META } from '../pages/Overview';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';
import { useBulkRun } from './IssueActions';
import { AIBadge, Button, CloseButton, Drawer, Modal, Mono, StatusPill, Tooltip, cx } from './ui';

export function EventDrawer() {
  const { eventId, openEvent } = useUi();
  const { ds } = useStore();
  const row = useMemo(() => ds.rows.find((r) => r.id === eventId) ?? null, [ds.rows, eventId]);
  const [last, setLast] = useState<EventRow | null>(null);
  useEffect(() => { if (row) setLast(row); }, [row]);
  const r = row ?? last;
  return (
    <Drawer open={!!eventId && !!row} onClose={() => openEvent(null)} label="Event details" width={660}>
      {r && <EventBody r={r} key={r.id} />}
    </Drawer>
  );
}

function EventBody({ r }: { r: EventRow }) {
  const { openEvent, openIssue, toast } = useUi();
  const { flags, env } = useStore();
  const [tab, setTab] = useState<'what' | 'dev'>('what');
  const [explain, setExplain] = useState<null | 'loading' | 'done'>(null);
  const [support, setSupport] = useState(false);
  const { run, modal } = useBulkRun();
  const k = rowKind(r);
  const c = r.cause ? CATALOG[r.cause] : null;
  const v = retryVerdict(r, flags);
  const S = STREAM_META[r.stream];
  const issue = r.issueId ? ISSUE_BY_ID[r.issueId] : null;
  const failed = r.status !== 'succeeded';

  const doRetry = () => {
    if (!v.ok || env !== 'production') return;
    const kind = v.verb === 'Redeliver' ? 'redeliver' : v.verb === 'Resend' ? 'resend' : 'retry';
    const note = kind === 'resend' ? (r.cause === 'bounce' ? 'Resent by WhatsApp' : 'Resent by email') : kind === 'redeliver' ? 'Redelivered manually' : 'Retried manually';
    run({ title: `${v.verb} this event`, ids: [r.id], kind, note, verb: v.verb === 'Retry' ? 'Retrying' : v.verb === 'Redeliver' ? 'Redelivering' : 'Resending', done: kind === 'retry' ? 'Document created' : kind === 'redeliver' ? 'Callback delivered' : 'Invite resent' });
  };

  return (
    <>
      <div className="border-b border-ink-150 px-5 md:px-6 pt-4 pb-0">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-500">
              <span className="flex items-center gap-1"><S.Icon size={12} />{S.label}</span>·<span>{WF[r.workflow].name}</span>·<span className="tnum">{fmtWhen(r.ts, true)}</span>
            </div>
            <h2 className="mt-1.5 text-[18px] font-semibold tracking-[-0.01em] text-ink-900">{plainReason(r)}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusPill status={r.status} stream={r.stream} size="md" />
              {k && <Tooltip content={KIND_EXPLAIN[k]}><span tabIndex={0} className="rounded-full bg-ink-100 px-2.5 py-1 text-[12px] font-medium text-ink-700">{KIND_LABEL[k]}</span></Tooltip>}
              {issue && <button onClick={() => { openEvent(null); openIssue(issue.id); }} className="rounded-full bg-accent-50 px-2.5 py-1 text-[12px] font-medium text-accent hover:bg-accent-100">Part of {issue.id} →</button>}
            </div>
          </div>
          <CloseButton onClick={() => openEvent(null)} />
        </div>
        <div role="tablist" className="mt-4 flex gap-1">
          {([['what', 'What happened', FileText], ['dev', 'Developer', Code2]] as const).map(([id, label, Icon]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx('relative flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium', tab === id ? 'text-ink-900' : 'text-ink-500 hover:text-ink-800')}>
              <Icon size={14} />{label}
              {tab === id && <motion.span layoutId="drawer-tab" className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent" />}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 md:px-6 py-5 scrollbar-thin">
        {tab === 'what' ? (
          <div className="space-y-5">
            {c && failed && (
              <div className="rounded-xl bg-ink-50 p-4">
                <p className="text-[13.5px] leading-relaxed text-ink-700">{r.status === 'in_progress' ? 'The request was accepted and is still being processed into a document. Leegality is working through a slowdown at peak.' : c.explanation}</p>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px]">
                  <Fact label="Who should act" value={whoActs(r)} strong />
                  <Fact label="Retry safe?" value={r.status === 'in_progress' ? 'No: wait' : c.retryText} />
                  <Fact label="Raw code" value={<Mono className="text-ink-800">{c.code}{c.assumed ? ' *' : ''}</Mono>} />
                </div>
                {c.assumed && <p className="mt-2 text-[11px] text-ink-400">* Assumed code: Leegality’s public docs don’t list the exact message for this case.</p>}
              </div>
            )}
            {!failed && <div className="flex items-center gap-2 rounded-xl bg-ok-bg/60 p-4 text-[13.5px] text-ink-700"><CheckCircle2 size={18} className="text-ok" />{r.actionNote ? `Recovered in this session: ${r.actionNote}.` : r.stream === 'request' ? 'Document created normally.' : 'Delivered normally.'}</div>}
            {r.status === 'in_progress' && <div className="rounded-xl bg-ink-50 p-4 text-[13.5px] text-ink-700">The request was accepted and is still being processed. Don’t resend it: wait for it to finish. <b>Who acts:</b> Leegality.</div>}

            {/* explain */}
            {failed && (
              <div className="rounded-xl border border-accent/15 bg-gradient-to-br from-accent-50/70 to-white p-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="text-accent" />
                  <span className="text-[13px] font-semibold text-ink-900">Explain this</span>
                  <AIBadge prod="An LLM writes this, grounded only in the error code, the event fields and Leegality’s docs. It never invents a cause." />
                  {!explain && <Button size="sm" variant="subtle" className="ml-auto" onClick={() => { setExplain('loading'); setTimeout(() => setExplain('done'), 700); }}>Explain in plain words</Button>}
                </div>
                <AnimatePresence>
                  {explain === 'loading' && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 space-y-1.5"><div className="h-3 w-11/12 rounded bg-accent-100 animate-pulse" /><div className="h-3 w-3/4 rounded bg-accent-100 animate-pulse" /></motion.div>}
                  {explain === 'done' && <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-[13px] leading-relaxed text-ink-700">{explainText(r)} <span className="text-ink-400">Source: error catalog + this event’s fields.</span></motion.p>}
                </AnimatePresence>
              </div>
            )}

            {c && failed && r.status !== 'in_progress' && (
              <section>
                <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">How to fix</h3>
                <FixList steps={c.fix} />
              </section>
            )}

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">{r.stream === 'invite' ? 'Delivery timeline' : 'Attempts'}</h3>
              <AttemptTimeline r={r} />
            </section>

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">Document</h3>
              <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-2 text-[13px]">
                <dt className="text-ink-500">Document ID</dt><dd>{r.documentId ? <Mono>{r.documentId}</Mono> : <span className="text-ink-500">Not created (the request failed)</span>}</dd>
                <dt className="text-ink-500">IRN</dt><dd><Mono>{r.irn}</Mono></dd>
                <dt className="text-ink-500">Workflow</dt><dd>{WF[r.workflow].name} <span className="text-ink-400">· {WF[r.workflow].department} · <Mono>{WF[r.workflow].profileId}</Mono></span></dd>
                <dt className="text-ink-500">Signer</dt><dd className="flex items-center gap-1.5"><User size={13} className="text-ink-400" />{r.signerName === '—' ? <span className="text-ink-500">None in request</span> : <span>{r.signerName.split(' ')[0]} {r.signerName.split(' ').slice(-1)[0]?.[0]}. · <Mono>{maskEmail(r.signerEmail)}</Mono> · <Mono>{maskPhone(r.signerPhone)}</Mono></span>}</dd>
                {r.channel && <><dt className="text-ink-500">Channel</dt><dd className="capitalize">{r.channel === 'sms' ? 'SMS' : r.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}{r.note && <span className="text-ink-500"> · {r.note}</span>}</dd></>}
                {r.callbackUrl && <><dt className="text-ink-500">Callback URL</dt><dd className="break-all"><Mono className={r.status !== 'succeeded' && r.cause === 'cb404' && !flags.urlUpdated ? 'text-fail' : ''}>{r.callbackUrl}</Mono></dd></>}
                {r.eventType && <><dt className="text-ink-500">Event</dt><dd><Mono>{r.eventType}</Mono></dd></>}
              </dl>
              <p className="mt-2 text-[11.5px] text-ink-400">Personal details are masked. Full values stay in Leegality’s audit trail.</p>
            </section>
          </div>
        ) : <DevTab r={r} />}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-ink-150 bg-white px-5 md:px-6 py-3">
        {failed && (
          <Tooltip content={v.ok ? `${v.tip}${v.verb === 'Retry' ? '' : ''}` : v.tip} width={300}>
            <Button variant={v.ok ? 'primary' : 'secondary'} disabled={!v.ok || env !== 'production'} onClick={doRetry} icon={v.verb === 'Redeliver' ? <Send size={14} /> : <RotateCw size={14} />}>{v.verb}</Button>
          </Tooltip>
        )}
        <Button icon={<Download size={14} />} onClick={() => { download(`event_${r.id}.json`, JSON.stringify(eventLog(r), null, 2), 'application/json'); toast({ title: 'Event log downloaded', body: `event_${r.id}.json` }); }}>Download log</Button>
        {failed && <Button icon={<LifeBuoy size={14} />} onClick={() => setSupport(true)}>Notify support</Button>}
      </div>
      {modal}
      <NotifySupport open={support} onClose={() => setSupport(false)} r={r} />
    </>
  );
}

function Fact({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return <div><div className="text-[11px] font-medium uppercase tracking-[0.05em] text-ink-400">{label}</div><div className={cx('mt-0.5', strong ? 'font-semibold text-ink-900' : 'text-ink-700')}>{value}</div></div>;
}

export function FixList({ steps }: { steps: string[] }) {
  const [done, setDone] = useState<boolean[]>(() => steps.map(() => false));
  return (
    <ol className="space-y-1.5">
      {steps.map((s, i) => (
        <li key={i}>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 -mx-2 hover:bg-ink-50">
            <input type="checkbox" checked={done[i]} onChange={() => setDone((d) => d.map((x, j) => (j === i ? !x : x)))} className="mt-[3px] size-4 accent-[#3b3fb6]" />
            <span className={cx('text-[13.5px] leading-snug', done[i] ? 'text-ink-400 line-through' : 'text-ink-800')}><span className="mr-1 tnum text-ink-400">{i + 1}.</span>{s}</span>
          </label>
        </li>
      ))}
    </ol>
  );
}

function AttemptTimeline({ r }: { r: EventRow }) {
  return (
    <ol className="relative ml-1.5">
      {r.attempts.map((a, i) => (
        <li key={i} className="relative pl-6 pb-3 last:pb-0">
          {i < r.attempts.length - 1 && <span className="absolute left-[5px] top-4 bottom-0 w-px bg-ink-200" />}
          <span className={cx('absolute left-0 top-[5px] size-[11px] rounded-full ring-[3px] ring-white', a.scheduled ? 'border border-dashed border-ink-400 bg-white' : a.ok ? 'bg-ok-fill' : 'bg-fail-fill')} />
          <div className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
            <span className={cx('font-medium', a.scheduled ? 'text-ink-500' : 'text-ink-900')}>{a.note ?? `Attempt ${i + 1}`}</span>
            <span className="tnum text-ink-500 text-[12px]">{a.scheduled ? `scheduled ${fmtWhen(a.at)}` : fmtWhen(a.at, true)}</span>
          </div>
          {!a.scheduled && <div className="mt-0.5 flex items-center gap-1.5 text-[12px]">{a.ok ? <Check size={12} className="text-ok" /> : <XCircle size={12} className="text-fail" />}<Mono className={a.ok ? 'text-ok' : 'text-fail'}>{r.stream === 'invite' ? a.code : `HTTP ${a.code}`}</Mono></div>}
        </li>
      ))}
      {r.status === 'dropped' && <li className="pl-6 pt-1 text-[12px] font-medium text-drop">Leegality stopped retrying. Without a manual redelivery your system will never hear about this event.</li>}
    </ol>
  );
}

function explainText(r: EventRow) {
  const wf = WF[r.workflow].name;
  switch (r.cause) {
    case 'cb404': return `This ${wf} document was ${r.eventType === 'document.completed' ? 'fully signed' : 'signed by an invitee'} on Leegality, but when Leegality called your server to say so, the address it called (/hooks/leegality) no longer exists, so your server answered 404. The URL was changed on the workflow at 09:14, but this document was sent before that and kept the old address. Update the URL on in-flight documents, then redeliver.`;
    case 'credits': return `This ${wf} request arrived while your account had no eSign credits (16:05–17:30 yesterday), so Leegality couldn’t reserve credits for the invite and created nothing. Credits were added at 17:30, so retrying now is safe and won’t create a duplicate.`;
    case 'stamps': return `This loan agreement needs a ₹500 Maharashtra e-stamp and your stock of that series is empty, so the document wasn’t created. Buy stamps for series 03, then retry.`;
    case 'auth401': return `The nightly batch sent this request with an API token that expired at midnight, so Leegality rejected it before reading it. Update the token in the batch job, then retry.`;
    case 'http503': return `Leegality had a brief internal error when this request arrived. Nothing was wrong with the request, so retrying is safe.`;
    case 'bounce': return `The invite email reached Meridian Motors’ mail gateway, which rejected it by policy. The document is fine and waiting; the signer just never saw the invite. Resend it by WhatsApp or SMS, and ask their IT to allow-list Leegality.`;
    case 'sms': return `The SMS left Leegality but the mobile operator couldn’t deliver it (often the phone was off, or the number is on DND). Resending by email is the quickest fix.`;
    case 'wa': return `This number isn’t registered on WhatsApp. ${r.note?.includes('· delivered') ? 'The invite automatically fell back to SMS and was delivered, so there’s nothing to do.' : 'The SMS fallback also failed, so resend by email.'}`;
    case 'email_invalid': return `The signer’s email in this request (${maskEmail(r.signerEmail)}) isn’t a valid address, so the document wasn’t created. Retrying the same data will fail again: correct it in your source system and resend.`;
    case 'reviewer_name': return `The signer’s name contains characters the API doesn’t accept (digits or symbols), so the document wasn’t created. Clean the name in your system and resend.`;
    case 'no_invitee': return `This request had no signers in it, so there was nobody to send the document to. Your integration probably sent an empty list; fix that and resend.`;
    default: return r.status === 'in_progress' ? 'Leegality accepted the request and is still creating the document; creation is slow at peak today. Don’t resend.' : 'No further detail.';
  }
}

// ------------------------------------------------------------ Developer tab
function DevTab({ r }: { r: EventRow }) {
  const { toast } = useUi();
  const wf = WF[r.workflow];
  const idem = `idem_${r.irn.replace(/\//g, '-')}`;
  const headers = r.stream === 'request'
    ? { 'Content-Type': 'application/json', 'X-Auth-Token': r.cause === 'auth401' ? 'lg_live_••••••••7Qx2 (expired)' : 'lg_live_••••••••K9mB', 'Idempotency-Key': idem }
    : r.stream === 'callback' ? { 'Content-Type': 'application/json', 'User-Agent': 'Leegality-Webhooks/3.0', 'X-Leegality-Event-Id': r.id, 'X-Leegality-Signature': 'sha256=••••••••' } : null;
  const body = r.stream === 'request'
    ? {
      profileId: r.cause === 'no_invitee' ? wf.profileId : wf.profileId,
      file: { name: `${r.irn.replace(/\//g, '_')}.pdf`, file: 'JVBERi0xLjcKJeLjz9MKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZy…[truncated, 412 KB]' },
      invitees: r.cause === 'no_invitee' ? [] : [{ name: r.signerName, email: r.signerEmail.includes('@') ? maskEmail(r.signerEmail) : r.signerEmail, phone: maskPhone(r.signerPhone) }],
      irn: r.irn,
      ...(r.cause === 'gps_warn' ? { gpsRestriction: { enabled: true, radiusKm: 5 } } : {}),
    }
    : r.stream === 'callback' ? {
      documentId: r.documentId, irn: r.irn, event: r.eventType, profileId: wf.profileId,
      invitee: { name: r.signerName, email: maskEmail(r.signerEmail) }, signedAt: fmtIso(r.ts - 4000),
    } : null;
  const response = r.stream === 'request' ? requestResponse(r) : r.stream === 'callback' ? callbackResponse(r) : { channel: r.channel, status: r.attempts[1]?.code, providerMessageId: `${r.channel}-${r.id.slice(-6)}` };
  const endpoint = r.stream === 'request' ? API_ENDPOINT : r.stream === 'callback' ? r.callbackUrl! : `Notification provider (${r.channel})`;
  const curl = r.stream === 'request'
    ? `curl -X POST '${API_ENDPOINT}' \\\n  -H 'Content-Type: application/json' \\\n  -H 'X-Auth-Token: $LEEGALITY_TOKEN' \\\n  -H 'Idempotency-Key: ${idem}' \\\n  -d @request.json`
    : r.stream === 'callback' ? `curl -X POST '${r.callbackUrl}' \\\n  -H 'Content-Type: application/json' \\\n  -H 'X-Leegality-Event-Id: ${r.id}' \\\n  -d '${JSON.stringify(body)}'` : '';
  const respMs = r.stream === 'request' ? (r.durationMs ?? 0) : r.stream === 'callback' ? 38 + (r.id.charCodeAt(r.id.length - 1) % 60) : 0;

  return (
    <div className="space-y-5 text-[13px]">
      <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2">
        <dt className="text-ink-500">Endpoint</dt><dd className="break-all"><Mono><span className="rounded bg-ink-900 px-1 py-[1px] text-[10.5px] text-white mr-1.5">{r.stream === 'invite' ? 'SEND' : 'POST'}</span>{endpoint}</Mono></dd>
        {r.requestId && <><dt className="text-ink-500">Request ID</dt><dd><Mono>{r.requestId}</Mono></dd></>}
        {r.stream !== 'invite' && <><dt className="text-ink-500">{r.stream === 'callback' ? 'Event ID' : 'Idempotency key'}</dt><dd><Mono>{r.stream === 'callback' ? r.id : idem}</Mono></dd></>}
        <dt className="text-ink-500">Response time</dt><dd className="tnum">{r.status === 'in_progress' ? 'still processing' : respMs ? (respMs >= 1000 ? `${(respMs / 1000).toFixed(1)} s` : `${respMs} ms`) : '—'}</dd>
        <dt className="text-ink-500">Environment</dt><dd>Production · {ACCOUNT.name}</dd>
      </dl>
      {headers && <CodeBlock title="Request headers" code={JSON.stringify(headers, null, 2)} />}
      {body && <CodeBlock title="Request body" code={JSON.stringify(body, null, 2)} />}
      <CodeBlock title="Response" code={JSON.stringify(response, null, 2)} />
      {curl && (
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<ClipboardCopy size={14} />} onClick={() => { navigator.clipboard?.writeText(curl).catch(() => {}); toast({ title: 'cURL copied', body: 'The token is a placeholder: set $LEEGALITY_TOKEN.' }); }}>Copy cURL</Button>
          <span className="text-[12px] text-ink-500">{IDEMPOTENCY_NOTE}</span>
        </div>
      )}
    </div>
  );
}

function requestResponse(r: EventRow) {
  if (r.status === 'in_progress') return { status: 1, message: 'Request accepted. Document is being processed.', data: { requestId: r.requestId } };
  if (r.status === 'warning') return { status: 1, messages: [{ code: 'gps.restriction.ignored', message: 'GPS restriction ignored as the setting is disabled for this workflow' }], data: { documentId: r.documentId, irn: r.irn } };
  if (r.status === 'succeeded') return { status: 1, messages: [], data: { documentId: r.documentId, irn: r.irn, invitees: [{ signUrl: `https://app1.leegality.com/sign/${r.documentId}-••••` }] } };
  const c = CATALOG[r.cause!];
  if (r.cause === 'auth401') return { httpStatus: 401, error: 'Unauthorized', message: 'Invalid or expired X-Auth-Token' };
  if (r.cause === 'http503') return { httpStatus: 503, error: 'Service Unavailable', message: 'Please retry after some time' };
  return { status: 0, messages: [{ code: c.code, message: c.title }], data: null };
}

function callbackResponse(r: EventRow) {
  if (r.status === 'succeeded') return { httpStatus: 200, body: { received: true } };
  return { httpStatus: 404, body: '<html><head><title>404 Not Found</title></head><body>Cannot POST /hooks/leegality</body></html>', server: 'nginx' };
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500">{title}</div>
      <pre className="max-h-[260px] overflow-auto rounded-xl bg-[#0f1117] p-3.5 font-mono text-[11.5px] leading-[1.6] text-[#d6d9e0] scrollbar-thin"><code>{code}</code></pre>
    </div>
  );
}

// ------------------------------------------------------------ Notify support (AI draft)
function NotifySupport({ open, onClose, r }: { open: boolean; onClose: () => void; r: EventRow }) {
  const { ds } = useStore();
  const { toast } = useUi();
  const draft = useMemo(() => draftTicket(r, ds.rows), [r, ds.rows]);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [drafting, setDrafting] = useState(true);
  useEffect(() => {
    if (!open) return;
    setSubject(draft.subject); setBody(draft.body); setDrafting(true);
    const t = setTimeout(() => setDrafting(false), 650);
    return () => clearTimeout(t);
  }, [open, draft]);
  return (
    <Modal open={open} onClose={onClose} width={640} title={<span className="flex items-center gap-2">Notify Leegality support <AIBadge label="AI draft" prod="An LLM drafts the ticket from the event, its issue and the timeline. You always review and edit before anything is sent." /></span>}
      footer={<><span className="mr-auto text-[12px] text-ink-500">Goes to support with the event log attached.</span><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon={<Send size={14} />} disabled={drafting} onClick={() => { onClose(); toast({ title: `Ticket LGS-${48213 + (r.id.charCodeAt(5) % 50)} sent to Leegality support`, body: 'A copy is in your inbox. Support sees the same view you do.' }); }}>Send to Leegality support</Button></>}>
      {drafting ? (
        <div className="space-y-2 py-2">{[90, 70, 95, 60, 85, 40].map((w, i) => <div key={i} className="h-3.5 rounded bg-accent-50 animate-pulse" style={{ width: `${w}%` }} />)}<p className="pt-2 text-[12px] text-accent flex items-center gap-1.5"><Sparkles size={12} />Drafting from the event, its issue and the timeline…</p></div>
      ) : (
        <div className="space-y-3">
          <label className="block"><span className="text-[12px] font-medium text-ink-600">Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 h-9 w-full rounded-lg px-3 text-[13.5px] ring-1 ring-ink-200 outline-none focus:ring-2 focus:ring-accent" /></label>
          <label className="block"><span className="text-[12px] font-medium text-ink-600">Message (edit freely)</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} className="mt-1 w-full rounded-lg px-3 py-2 font-mono text-[12px] leading-[1.55] ring-1 ring-ink-200 outline-none focus:ring-2 focus:ring-accent" /></label>
          <p className="text-[11.5px] text-ink-500">Review before sending. The AI only summarises what’s in the logs; it never sends on its own.</p>
        </div>
      )}
    </Modal>
  );
}

function draftTicket(r: EventRow, rows: EventRow[]) {
  const issue = r.issueId ? ISSUE_BY_ID[r.issueId] : null;
  const related = issue ? rows.filter((x) => x.issueId === issue.id) : [r];
  const ids = related.slice(0, 5).map((x) => x.documentId ?? x.requestId ?? x.irn);
  const c = r.cause ? CATALOG[r.cause] : null;
  const subject = issue ? `[${ACCOUNT.short}] ${issue.title}` : `[${ACCOUNT.short}] ${plainReason(r)} (${r.irn})`;
  const tried = r.attempts.filter((a) => !a.scheduled).map((a) => `- ${fmtWhen(a.at, true)}: ${r.stream === 'invite' ? a.code : `HTTP ${a.code}`}${a.note ? ` (${a.note})` : ''}`).join('\n');
  const body = `Summary
${clientVoice(issue ? issue.whatHappened : c?.explanation ?? plainReason(r))}

Account: ${ACCOUNT.name} · Production
Workflow: ${WF[r.workflow].name} (profileId ${WF[r.workflow].profileId})
Error: ${c?.code ?? '—'}${c ? ` (${c.title})` : ''}
Affected: ${related.length} ${issue?.affectedLabel ?? 'event'}

Affected IDs (first ${ids.length})
${ids.map((i) => `- ${i}`).join('\n')}${related.length > ids.length ? `\n- …and ${related.length - ids.length} more (CSV attached)` : ''}

Timeline
${issue ? issue.timeline.map((t) => `- ${fmtWhen(t.at)}: ${t.text}`).join('\n') : `- ${fmtWhen(r.ts)}: event`}

What we've tried
${tried}

Ask
${c?.who === 'Leegality' ? 'Please confirm the cause on your side and an ETA.' : 'Please confirm our diagnosis and whether anything else is needed on your side.'}

Event log attached: event_${r.id}.json`;
  return { subject, body };
}
