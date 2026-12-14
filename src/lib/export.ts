import { CATALOG, KIND_LABEL } from '../data/catalog';
import { API_ENDPOINT, WF } from '../data/constants';
import type { EventRow, Kind } from '../data/types';
import { fmtIso, maskEmail, maskPhone } from './format';

export function rowKind(r: EventRow): Kind | null {
  if (r.status === 'in_progress') return 'stuck';
  if (r.status === 'warning') return 'partial_success';
  if (r.status === 'succeeded' || !r.cause) return null;
  return CATALOG[r.cause].kind;
}

const STREAM_NAME = { request: 'API request', callback: 'Callback', invite: 'Invite delivery' } as const;

export function plainReason(r: EventRow) {
  if (r.status === 'in_progress') return 'Still processing on Leegality';
  if (r.status === 'succeeded') return r.actionNote ? `Recovered: ${r.actionNote.toLowerCase()}` : r.stream === 'request' ? 'Document created' : 'Delivered';
  return r.cause ? CATALOG[r.cause].title : '';
}

export function whoActs(r: EventRow) {
  if (r.status === 'in_progress') return 'Leegality';
  if (r.status === 'succeeded') return '—';
  return r.cause ? CATALOG[r.cause].who : '—';
}

function csvCell(v: unknown) {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: EventRow[]) {
  const head = ['time_ist', 'stream', 'workflow', 'department', 'profile_id', 'document_id', 'irn', 'request_id', 'status', 'kind', 'error_code', 'plain_reason', 'who_acts', 'retry_safe', 'attempts', 'channel', 'event_type', 'callback_url', 'signer_email_masked', 'signer_phone_masked'];
  const lines = rows.map((r) => {
    const k = rowKind(r);
    return [
      fmtIso(r.ts), STREAM_NAME[r.stream], WF[r.workflow].name, WF[r.workflow].department, WF[r.workflow].profileId, r.documentId ?? '', r.irn, r.requestId ?? '',
      r.status, k ? KIND_LABEL[k] : '', r.cause ? CATALOG[r.cause].code : '', plainReason(r), whoActs(r), r.cause ? CATALOG[r.cause].retryText : '',
      r.attempts.filter((a) => !a.scheduled).length, r.channel ?? '', r.eventType ?? '', r.callbackUrl ?? '', maskEmail(r.signerEmail), maskPhone(r.signerPhone),
    ].map(csvCell).join(',');
  });
  return [head.join(','), ...lines].join('\n');
}

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function eventLog(r: EventRow) {
  const k = rowKind(r);
  return {
    event_id: r.id,
    stream: r.stream,
    time_ist: fmtIso(r.ts),
    workflow: { name: WF[r.workflow].name, profileId: WF[r.workflow].profileId, department: WF[r.workflow].department },
    document_id: r.documentId ?? null,
    irn: r.irn,
    request_id: r.requestId ?? null,
    status: r.status,
    missing_transaction_kind: k ? KIND_LABEL[k] : null,
    error: r.cause ? { code: CATALOG[r.cause].code, title: CATALOG[r.cause].title, explanation: CATALOG[r.cause].explanation, who_acts: CATALOG[r.cause].who, retry_safe: CATALOG[r.cause].retryText } : null,
    attempts: r.attempts.map((a) => ({ at: fmtIso(a.at), result: a.code, ok: a.ok, note: a.note ?? null, scheduled: !!a.scheduled })),
    endpoint: r.stream === 'request' ? API_ENDPOINT : r.callbackUrl ?? null,
    signer: { email: maskEmail(r.signerEmail), phone: maskPhone(r.signerPhone) },
    channel: r.channel ?? null,
    note: r.note ?? r.actionNote ?? null,
    exported_from: 'Integration Health prototype (synthetic data)',
  };
}
