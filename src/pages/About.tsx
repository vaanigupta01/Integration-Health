import { Bot, Check, PlayCircle, Rocket, RotateCcw, ShieldCheck, Target } from 'lucide-react';
import { PageTitle } from '../components/Shell';
import { Button } from '../components/ui';
import { KIND_EXPLAIN } from '../data/catalog';
import { useStore } from '../state/store';
import { useUi } from '../state/ui';

export function About() {
  const { dispatch } = useStore();
  const { toast } = useUi();
  return (
    <div className="max-w-[880px]">
      <PageTitle title="About this prototype" sub="Integration Health: a proposed tab in the Leegality dashboard that turns “integrations fail silently” into issues you can see, understand and fix." right={<Button icon={<RotateCcw size={14} />} onClick={() => { dispatch({ type: 'reset' }); toast({ title: 'Demo reset', body: 'All issues are open again; documents at risk is back to 97.' }); }}>Reset demo</Button>} />

      <Card title="The problem">
        <blockquote className="border-l-2 border-accent pl-3 text-[14px] italic text-ink-700">“Our tech team tells us integrations fail silently. We don’t get notified, but later we find transactions missing. Ops gets blindsided.”</blockquote>
        <p className="mt-3">Today a failure shows up hours or days later as an escalation. Nothing tells ops <i>that</i> something broke, <i>what kind</i> of break it was, or <i>who</i> should fix it. This page answers that in three seconds.</p>
      </Card>

      <Card title="Try the 2-minute demo" icon={<PlayCircle size={16} className="text-accent" />}>
        <ol className="space-y-2">
          {[
            ['Overview', 'See 900 failures grouped into 8 issues, plus 1 speed issue; the critical one is pinned on top.', '#/overview'],
            ['Fix ISS-1', 'Click “Fix it” → Update URL on 412 documents → Redeliver 376 callbacks. Documents at risk goes from 97 to 0.', '#/overview'],
            ['Activity', 'Ask AI: “everything my developers need to fix”, open a row, switch to the Developer tab, draft a support ticket.', '#/activity'],
            ['Alerts', 'Send a test alert and read tomorrow’s digest, which rewrites itself as you fix issues.', '#/alerts'],
          ].map(([t, d, href], i) => (
            <li key={t} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-[12px] font-semibold text-white tnum">{i + 1}</span><span><a href={href} className="font-semibold text-accent hover:underline">{t}</a> <span className="text-ink-600">{d}</span></span></li>
          ))}
        </ol>
        <p className="mt-3 text-[12.5px] text-ink-500">Use Reset demo (top right) to start again. Source code and the consistency tests: <a href="https://github.com/vaanigupta01/integration-health" target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">github.com/vaanigupta01/integration-health</a></p>
      </Card>

      <Card title="A “missing transaction” is one of four things">
        <p className="mb-3">The fix differs, so every row and issue is labelled with its kind.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {([['Request failed', 'request_failed', 'Retry (if safe) or fix the data and resend'], ['Callback failed', 'callback_failed', 'Fix your endpoint, then redeliver'], ['Partial success', 'partial_success', 'Fix the workflow setting; nothing to retry'], ['Stuck', 'stuck', 'Wait; do not resend']] as const).map(([t, k, fix]) => (
            <div key={k} className="rounded-xl bg-ink-50 p-3.5"><div className="text-[13.5px] font-semibold text-ink-900">{t}</div><div className="text-[13px] text-ink-600">{KIND_EXPLAIN[k]}</div><div className="mt-1 text-[12.5px] text-accent">Fix: {fix}</div></div>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-ink-500">Invite delivery failures are tracked as a fifth stream: the document exists, but the signer may never have seen it.</p>
      </Card>

      <Card title="Who it’s for">
        <ul className="space-y-2">
          <li><b>Primary: the client’s ops or integration owner.</b> Plain language: what broke, how many documents are affected, who should act, what to click.</li>
          <li><b>Secondary: the client’s developer.</b> Raw request and response, codes, cURL and the attempt timeline, one click away in the Developer tab of every event.</li>
          <li><b>Also: Leegality support and CSMs</b> see the same view, so tickets arrive with context instead of “some documents are missing”.</li>
        </ul>
      </Card>

      <Card title="Part 1 complaints this also absorbs">
        <ul className="space-y-2">
          {[
            ['#2 Credits', 'Credit runway KPI (burn-rate based), ISS-3 with retry-all, and a runway alert.'],
            ['#3 Invites “sent” but not received', 'Invite delivery as its own stream with delivery rate, plus ISS-5 (domain-level bounces).'],
            ['#4 Slow API', 'p95 creation time on the In-progress KPI and ISS-6, owned by Leegality.'],
            ['#8 Admin rights', 'ISS-1 evidence shows who changed the webhook URL, when, and with what role.'],
          ].map(([t, d]) => <li key={t} className="flex gap-2.5"><Check size={16} className="mt-[3px] shrink-0 text-ok" /><span><b>{t}:</b> {d}</span></li>)}
        </ul>
      </Card>

      <Card title="How Leegality integrations work (built to the public docs)">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Requests: <code className="font-mono text-[12px]">POST /v3.0/sign/request</code> with an X-Auth-Token, a profileId (workflow), a Base64 PDF and invitees. Some calls succeed with warnings (<code className="font-mono text-[12px]">status: 1</code>).</li>
          <li>Callbacks are set per invitee in the workflow. The client must return 2XX; Leegality retries immediately, after 1 h and after 3 more hours, then stops.</li>
          <li>The webhook URL is copied onto each document when it is sent: editing the workflow doesn’t update documents already out. That is exactly what ISS-1 shows.</li>
          <li>Credits are reserved when an invite is sent and debited on signing or refunded on expiry.</li>
        </ul>
      </Card>

      <Card title="AI: what is simulated, and what it would do" icon={<Bot size={16} className="text-accent" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-[0.04em] text-ink-500"><th className="py-1.5 pr-3 font-medium">Feature</th><th className="py-1.5 pr-3 font-medium">In this prototype</th><th className="py-1.5 font-medium">In production</th></tr></thead>
            <tbody className="divide-y divide-ink-150">
              {[
                ['Issue grouping', 'Pre-computed groups', 'Clusters failures by code, workflow, time and endpoint; writes the summary'],
                ['Explain this', 'Error catalog + event fields', 'LLM grounded in the error code and docs; never invents a cause'],
                ['Ask AI', 'Rule-based keyword → filter chips', 'LLM turns the question into a structured filter'],
                ['Anomaly marker', 'Computed vs a planted 7-day baseline', 'Per-stream, per-workflow baseline'],
                ['Support ticket', 'Template filled with event data', 'LLM drafts; user edits before sending'],
                ['Daily digest', 'Template over live numbers', 'LLM summary of the day'],
              ].map((r) => <tr key={r[0]}><td className="py-2 pr-3 font-medium text-ink-900">{r[0]}</td><td className="py-2 pr-3 text-ink-600">{r[1]}</td><td className="py-2 text-ink-600">{r[2]}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-accent-50 px-3 py-2 text-[13px] text-ink-700"><ShieldCheck size={16} className="mt-[2px] shrink-0 text-accent" />Guardrails: AI never retries or changes anything on its own; a human clicks. Every AI claim links to its evidence rows. Retry is only enabled where it is safe, and retries reuse an idempotency key so no duplicates are created.</div>
      </Card>

      <Card title="Assumptions">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>All data is synthetic and deterministic for a fictional NBFC, Kestrel Finance Ltd. “Now” is frozen at 17 Dec 2026, 15:00 IST.</li>
          <li><code className="font-mono text-[12px]">esign.credits.insufficient</code> is an assumed code; the others come from Leegality’s public knowledge base.</li>
          <li>Leegality would expose per-document webhook URL updates and manual redelivery via API: both are proposed here.</li>
          <li>Detailed events are kept for 24 hours in the prototype; 7d and 30d views use daily aggregates. Every number on screen is computed from the event rows, and Vitest checks that they match the brief.</li>
          <li>No login, no backend: actions change in-memory state only. Use Reset demo to start again.</li>
        </ul>
      </Card>

      <Card title="How I’d know it works" icon={<Target size={16} className="text-accent" />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            ['Time to detect', 'From first failure to someone knowing. Today: hours or days, via escalation. Target: under 5 minutes (ISS-1 here: 4).'],
            ['Time to recover', 'From detection to every affected document back in sync. Target: same day, mostly self-serve.'],
            ['“Missing transaction” escalations', 'Tickets where a client finds a signed document their system never recorded. Should trend towards zero.'],
            ['Self-serve fix rate', 'Share of issues closed by the client’s own team without a support ticket. Tickets that are raised arrive pre-filled.'],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl bg-ink-50 p-3.5"><div className="text-[13.5px] font-semibold text-ink-900">{t}</div><div className="text-[13px] text-ink-600">{d}</div></div>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-ink-500">Guardrail metrics: duplicate documents from retries (must stay at 0, enforced by idempotency keys) and alert noise (rules ignored or muted).</p>
      </Card>

      <Card title="What I’d build next" icon={<Rocket size={16} className="text-accent" />}>
        <ul className="list-disc pl-5 space-y-1.5">
          <li><b>Webhook URL change safety:</b> when an admin edits a workflow’s webhook URL, offer to update in-flight documents in the same step, and ping the new URL first. This would have prevented ISS-1 entirely.</li>
          <li><b>Role-based permissions on integration settings:</b> who can change webhook URLs and tokens, with an audit trail (complaint #8).</li>
          <li><b>Token expiry warnings</b> 7 days ahead, per token, to the developer who created it (ISS-4).</li>
          <li><b>Stamp inventory runway</b>, like credit runway: alert before a series runs out (ISS-2).</li>
          <li><b>A health API and Slack app</b> so clients pipe this into their own monitoring tools instead of opening another dashboard.</li>
        </ul>
      </Card>

      <p className="mt-6 text-[12px] text-ink-400">Not affiliated with or endorsed by Leegality. Built as a take-home prototype with synthetic data.</p>
    </div>
  );
}

function Card({ title, children, icon }: { title: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <section className="card mb-4 p-5 text-[13.5px] leading-relaxed text-ink-700">
      <h2 className="mb-2.5 flex items-center gap-2 text-[15px] font-semibold text-ink-900">{icon}{title}</h2>
      {children}
    </section>
  );
}
