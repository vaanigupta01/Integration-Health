import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from 'react';
import { INITIAL_FLAGS, type Flags } from '../data/actions';
import { NEW_WEBHOOK, OLD_WEBHOOK } from '../data/constants';
import { generateProduction, generateSandbox } from '../data/generate';
import type { Dataset, Env, EventRow, RangeKey } from '../data/types';
import { actionNow } from '../lib/format';

export interface AlertRule {
  id: string;
  title: string;
  detail: string;
  note?: string;
  on: boolean;
  channels: { email: boolean; slack: boolean; webhook: boolean };
  recipients: string;
}

const INITIAL_RULES: AlertRule[] = [
  { id: 'fail-rate', title: 'Failure rate above 5% for 10 minutes', detail: 'Per stream: API requests, callbacks and invite delivery, evaluated separately.', on: true, channels: { email: true, slack: true, webhook: false }, recipients: 'integration-oncall@kestrelfin.in, #esign-alerts' },
  { id: 'cb-dropped', title: 'Any callback dropped after all retries', detail: 'Fires the moment Leegality gives up on a callback (after the 1 h and 3 h retries), with the document ID.', on: true, channels: { email: true, slack: true, webhook: true }, recipients: 'integration-oncall@kestrelfin.in, #esign-alerts, PagerDuty' },
  { id: 'runway', title: 'Credit runway under 3 days', detail: 'Uses your 7-day burn rate (610/day today).', note: 'Today’s threshold alerts are % of last purchase; this one uses your actual burn rate.', on: true, channels: { email: true, slack: false, webhook: false }, recipients: 'finance@kestrelfin.in, ops-head@kestrelfin.in' },
  { id: 'bounce-domain', title: 'Invite bounce rate above 3% for a single email domain', detail: 'Catches a dealer or vendor gateway blocking invites before signers complain.', on: true, channels: { email: true, slack: true, webhook: false }, recipients: 'dealer-ops@kestrelfin.in, #esign-alerts' },
  { id: 'p95', title: 'p95 document creation above 30s', detail: 'Slowness usually sits on Leegality’s side; turn on if your SLAs depend on it.', on: false, channels: { email: true, slack: false, webhook: false }, recipients: 'integration-oncall@kestrelfin.in' },
  { id: 'digest', title: 'Daily health digest to the ops head at 09:00', detail: 'A short written summary of the last 24 hours, every morning.', on: true, channels: { email: true, slack: true, webhook: false }, recipients: 'ops-head@kestrelfin.in' },
];

interface State {
  env: Env;
  range: RangeKey;
  prod: Dataset;
  sandbox: Dataset;
  flags: Flags;
  rules: AlertRule[];
  version: number;
}

type Action =
  | { type: 'env'; env: Env }
  | { type: 'range'; range: RangeKey }
  | { type: 'flag'; key: keyof Flags; value: boolean }
  | { type: 'updateUrl' }
  | { type: 'resolve'; ids: string[]; note: string; kind: 'retry' | 'redeliver' | 'resend' }
  | { type: 'rule'; id: string; patch: Partial<AlertRule> }
  | { type: 'reset' };

const init = (): State => ({ env: 'production', range: '24h', prod: generateProduction(), sandbox: generateSandbox(), flags: { ...INITIAL_FLAGS }, rules: INITIAL_RULES.map((r) => ({ ...r, channels: { ...r.channels } })), version: 0 });

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'env': return { ...s, env: a.env };
    case 'range': return { ...s, range: a.range };
    case 'flag': return { ...s, flags: { ...s.flags, [a.key]: a.value } };
    case 'updateUrl': {
      const documents = s.prod.documents.map((d) => (d.callbackUrl === OLD_WEBHOOK ? { ...d, callbackUrl: NEW_WEBHOOK } : d));
      const rows = s.prod.rows.map((r) => (r.stream === 'callback' && r.cause === 'cb404' && r.status !== 'succeeded' ? { ...r, callbackUrl: NEW_WEBHOOK } : r));
      return { ...s, prod: { ...s.prod, documents, rows }, flags: { ...s.flags, urlUpdated: true }, version: s.version + 1 };
    }
    case 'resolve': {
      const ids = new Set(a.ids);
      const at = actionNow();
      const rows = s.prod.rows.map((r): EventRow => {
        if (!ids.has(r.id)) return r;
        const attempts = r.attempts.filter((x) => !x.scheduled);
        if (a.kind === 'retry') {
          return { ...r, status: 'succeeded', documentId: r.documentId ?? Math.random().toString(36).slice(2, 12), attempts: [...attempts, { at, code: '200', ok: true, note: 'Manual retry (same idempotency key)' }], actionNote: a.note };
        }
        if (a.kind === 'redeliver') {
          return { ...r, status: 'succeeded', attempts: [...attempts, { at, code: '200', ok: true, note: `Manual redelivery to ${r.callbackUrl === NEW_WEBHOOK ? 'v2 URL' : 'URL'}` }], actionNote: a.note };
        }
        return { ...r, status: 'succeeded', attempts: [...attempts, { at, code: 'delivered', ok: true, note: a.note }], actionNote: a.note };
      });
      return { ...s, prod: { ...s.prod, rows }, version: s.version + 1 };
    }
    case 'rule': return { ...s, rules: s.rules.map((r) => (r.id === a.id ? { ...r, ...a.patch } : r)) };
    case 'reset': return { ...init(), env: s.env, range: s.range, version: s.version + 1 };
  }
}

interface Ctx extends State {
  ds: Dataset;
  dispatch: (a: Action) => void;
  resolveRows: (ids: string[], kind: 'retry' | 'redeliver' | 'resend', note: string) => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  const resolveRows = useCallback((ids: string[], kind: 'retry' | 'redeliver' | 'resend', note: string) => dispatch({ type: 'resolve', ids, kind, note }), []);
  const value = useMemo<Ctx>(() => ({ ...state, ds: state.env === 'production' ? state.prod : state.sandbox, dispatch, resolveRows }), [state, resolveRows]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider missing');
  return c;
}
