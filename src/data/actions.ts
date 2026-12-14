import { CATALOG } from './catalog';
import type { EventRow } from './types';

export interface Flags {
  urlUpdated: boolean;
  stampsRestocked: boolean;
  tokenUpdated: boolean;
  statusSubscribed: boolean;
}

export const INITIAL_FLAGS: Flags = { urlUpdated: false, stampsRestocked: false, tokenUpdated: false, statusSubscribed: false };

export const IDEMPOTENCY_NOTE = 'Retries reuse the original idempotency key, so Leegality never creates a duplicate document.';

export type RetryVerdict =
  | { ok: true; verb: 'Retry' | 'Redeliver' | 'Resend'; tip: string }
  | { ok: false; verb: string; tip: string };

/** The retry guardrail: one place decides whether a retry is safe for a row. */
export function retryVerdict(r: EventRow, flags: Flags): RetryVerdict {
  if (r.status === 'succeeded') return { ok: false, verb: 'Nothing to retry', tip: 'This event succeeded.' };
  if (r.status === 'warning') return { ok: false, verb: 'Fix the setting', tip: 'The document was created. Retrying would not change the dropped setting: turn it on in the workflow instead.' };
  if (r.status === 'in_progress') return { ok: false, verb: 'Wait', tip: 'Still processing on Leegality. Resending now could create a duplicate request, so wait for it to finish.' };
  if (!r.cause) return { ok: false, verb: 'Retry', tip: 'No failure cause recorded.' };
  const c = CATALOG[r.cause];
  switch (r.cause) {
    case 'credits':
      return { ok: true, verb: 'Retry', tip: `Credits were added at 17:30 yesterday, so a retry is safe. ${IDEMPOTENCY_NOTE}` };
    case 'http503':
      return { ok: true, verb: 'Retry', tip: `Temporary error on Leegality's side. ${IDEMPOTENCY_NOTE}` };
    case 'stamps':
      return flags.stampsRestocked
        ? { ok: true, verb: 'Retry', tip: `Stamps are back in stock. ${IDEMPOTENCY_NOTE}` }
        : { ok: false, verb: 'Retry after restock', tip: 'Retrying now would fail again: series 03 stamps are out of stock. Buy stamps first.' };
    case 'auth401':
      return flags.tokenUpdated
        ? { ok: true, verb: 'Retry', tip: `Token updated. ${IDEMPOTENCY_NOTE}` }
        : { ok: false, verb: 'Retry after token update', tip: 'Retrying with the expired token would fail again. Update the token in your batch job first.' };
    case 'cb404':
      return flags.urlUpdated
        ? { ok: true, verb: 'Redeliver', tip: 'The document now points to the v2 URL. Redelivery sends the same event payload again.' }
        : { ok: false, verb: 'Redeliver after URL fix', tip: 'The document still carries the old URL, which returns 404. Update the URL on in-flight documents first.' };
    case 'email_invalid':
    case 'reviewer_name':
    case 'no_invitee':
      return { ok: false, verb: 'Fix and resend', tip: `${c.title}. Retrying the same data fails again: fix it in your system and send a new request.` };
    case 'bounce':
      return { ok: true, verb: 'Resend', tip: 'Resend by WhatsApp or SMS: email to this domain is being blocked.' };
    case 'sms':
      return { ok: true, verb: 'Resend', tip: 'Resend the invite by email.' };
    case 'wa':
      return { ok: true, verb: 'Resend', tip: r.note?.includes('· delivered') ? 'Already delivered by SMS fallback; resend by email if the signer asks.' : 'Resend the invite by email.' };
    default:
      return { ok: false, verb: 'Retry', tip: c.retryText };
  }
}
