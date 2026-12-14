# Integration Health

A prototype dashboard that makes silent eSign integration failures visible, explainable and fixable. It's built as a proposed new tab for Leegality's dashboard, as Part 2 of an Associate PM take-home.

> All data is synthetic (a fictional NBFC, *Kestrel Finance Ltd*), and all AI is simulated. There is no backend and no login.

## The problem

> "Our tech team tells us integrations fail silently. We don't get notified, but later we find transactions missing. Ops gets blindsided."

A "missing transaction" is one of four things, and the fix differs for each, so the dashboard labels every event and issue with its kind:

| Kind | What it means | Fix |
|---|---|---|
| **Request failed** | The document was never created | Retry if safe, otherwise fix the data and resend |
| **Callback failed** | Signed on Leegality, but your system never heard | Fix your endpoint, then redeliver |
| **Partial success** | Created, but a setting was dropped (`status: 1` warning) | Fix the workflow setting |
| **Stuck** | Still processing | Wait; don't resend |

## What's inside

- **Overview**: 6 KPIs (each with a definition tooltip); **9 AI-grouped issues** covering the 900 failures in 24h, each with who should act and one-click fixes; an hourly volume chart with a computed anomaly marker; failures by cause; health by workflow.
- **Activity**: a log of all 19,060 events (requests, callbacks, invites) with search, filter chips, a rule-based **Ask AI** box, guarded bulk retry and redeliver, and a real **CSV export**.
- **Event drawer**: plain-English *What happened*, a fix checklist and the attempt timeline. A **Developer** tab has headers, body and response, plus a cURL copy. There are also *Download log* (JSON), *Explain this* and an AI-drafted **Notify support** ticket.
- **Issue drawer**: the evidence, a timeline and the fix steps. **ISS-1 plays out end to end:** update the webhook URL on 412 in-flight documents → redeliver 376 callbacks → *Documents at risk* goes from **97 → 0**.
- **Alerts**: recommended rules (burn-rate credit runway, dropped callbacks, per-domain bounces…), test alerts with Slack and email previews, and a daily digest.
- **About**: the problem, the users, the assumptions, the Part 1 complaints it absorbs, and what each AI feature would do in production.

**Guardrails:** Retry is enabled only where it's safe; otherwise the button reads "Fix and resend" and explains why. Retries reuse an idempotency key, so they create no duplicates. AI never acts on its own.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # consistency tests: every planted number is checked against the rows
npm run build
```

## Deploy (Cloudflare Workers static assets)

```bash
npx wrangler login     # or set CLOUDFLARE_API_TOKEN
npm run deploy         # builds, then `wrangler deploy` using wrangler.jsonc
```

It's a fully static site with hash routing, so any static host also works: serve `dist/`.

## How the data works

- `src/data/generate.ts`: a seeded, deterministic generator. "Now" is frozen at **17 Dec 2026, 15:00 IST**.
- `src/data/catalog.ts`: the error catalog (plain title, explanation, who acts, retry safety, raw code).
- `src/data/selectors.ts`: every KPI is computed from the event rows, never hard-coded.
- `src/data/__tests__/consistency.test.ts`: checks that the totals reconcile (4,800 requests, 276 failures by cause, 5,934 + 228 + 148 = 6,310 callbacks, 7,702 + 248 = 7,950 invites, 97 at risk, p95 41s / 118s, runway 1,140 ÷ 610, the anomaly at 25–30×, and the Ask AI examples).

Stack: Vite, React, TypeScript, Tailwind v4, Recharts, Framer Motion and lucide-react.
