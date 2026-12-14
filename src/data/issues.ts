import { NEW_WEBHOOK, OLD_WEBHOOK, URL_CHANGE, ist } from './constants';
import type { Kind, Stream } from './types';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export type IssueActionId =
  | 'update_url' | 'redeliver_callbacks'
  | 'buy_stamps' | 'retry_stamps'
  | 'retry_credits' | 'buy_credits'
  | 'copy_token_steps' | 'confirm_token' | 'retry_token'
  | 'resend_whatsapp' | 'copy_allowlist'
  | 'subscribe_status'
  | 'view_fix_list'
  | 'resend_email'
  | 'retry_503';

export interface IssueMeta {
  id: string;
  severity: Severity;
  baseStatus: string;
  title: string;
  stream: Stream | 'speed';
  kind: Kind;
  who: string;
  whatHappened: string;
  why: string[]; // evidence lines
  fix: string[];
  timeline: { at: number; text: string; tone?: 'bad' | 'good' | 'info' }[];
  detectedAt: number;
  detectedNote: string;
  firstFailureAt: number;
  actions: IssueActionId[];
  affectedLabel: string;
}

export const SEVERITY_ORDER: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
export const WITHOUT_DASHBOARD = 'Usually found through an escalation, hours or days later';

export const ISSUES: IssueMeta[] = [
  {
    id: 'ISS-1',
    severity: 'Critical',
    baseStatus: 'Open',
    title: 'Callbacks failing: old webhook URL returns 404 since 09:15',
    stream: 'callback',
    kind: 'callback_failed',
    who: 'Your team',
    whatHappened:
      'Since 09:15 every callback for Retail Loan Agreement documents is being rejected by your server with a 404. The documents are being signed normally on Leegality, but your loan system is not being told. 97 loans are fully signed that your system still shows as pending. The cause is a webhook URL change: documents sent before the change still carry the old URL, which your 09:15 deploy removed.',
    why: [
      `Webhook URL on “Retail Loan Agreement” changed at 09:14 by ${URL_CHANGE.by} (${URL_CHANGE.role})`,
      `Old: ${OLD_WEBHOOK}`,
      `New: ${NEW_WEBHOOK}`,
      'First 404 at 09:15:08, a minute after your deploy removed the old route',
      'Leegality copies the webhook URL onto each document when it is sent, so 412 documents sent before 09:14 still call the old URL',
      'All 376 failures are HTTP 404 from the same host; no other workflow is affected',
    ],
    fix: [
      'Update the webhook URL on the 412 in-flight documents to the v2 route',
      'Redeliver the 376 failed callbacks (148 already dropped after 3 retries)',
      'Check the 97 at-risk loans are now marked signed in your LOS',
      'Next time, keep the old route alive for 7 days after changing a webhook URL',
    ],
    timeline: [
      { at: URL_CHANGE.at, text: 'Webhook URL changed by r.mehta (Admin)', tone: 'info' },
      { at: URL_CHANGE.deployAt, text: 'Your deploy removes /hooks/leegality', tone: 'info' },
      { at: URL_CHANGE.firstFailure, text: 'First callback returns 404', tone: 'bad' },
      { at: URL_CHANGE.detectedAt, text: 'Detected and grouped (4 min after first failure)', tone: 'info' },
      { at: ist(0, 11, 0), text: 'First callbacks dropped after all retries', tone: 'bad' },
    ],
    detectedAt: URL_CHANGE.detectedAt,
    detectedNote: '4 minutes after the first failure',
    firstFailureAt: URL_CHANGE.firstFailure,
    actions: ['update_url', 'redeliver_callbacks'],
    affectedLabel: 'failed callbacks',
  },
  {
    id: 'ISS-2',
    severity: 'High',
    baseStatus: 'Open',
    title: 'Stamp series 03 (Maharashtra, ₹500) is out of stock',
    stream: 'request',
    kind: 'request_failed',
    who: 'Your team',
    whatHappened:
      'Since 08:02 every Retail Loan Agreement that needs a ₹500 Maharashtra e-stamp has been rejected, because that stamp series has run out. These loan documents were never created, so the borrowers have not received anything to sign.',
    why: [
      'All 41 failures return no.stamp.combinations.found',
      'All are Retail Loan Agreement with stamp series 03 (MH, ₹500)',
      'Stock for series 03 reached 0 at 08:01; other series are in stock',
    ],
    fix: ['Buy Maharashtra ₹500 stamps (series 03)', 'Wait for the stock to show as available', 'Retry the 41 failed requests (safe, no duplicates)'],
    timeline: [
      { at: ist(0, 8, 1), text: 'Series 03 stock reaches 0', tone: 'info' },
      { at: ist(0, 8, 2), text: 'First request rejected', tone: 'bad' },
      { at: ist(0, 8, 6), text: 'Detected and grouped', tone: 'info' },
    ],
    detectedAt: ist(0, 8, 6),
    detectedNote: '4 minutes after the first failure',
    firstFailureAt: ist(0, 8, 2),
    actions: ['buy_stamps', 'retry_stamps'],
    affectedLabel: 'failed requests',
  },
  {
    id: 'ISS-3',
    severity: 'High',
    baseStatus: 'Resolved, 118 still to retry',
    title: 'eSign credits ran out yesterday 16:05–17:30',
    stream: 'request',
    kind: 'request_failed',
    who: 'Your team',
    whatHappened:
      'Yesterday between 16:05 and 17:30 the account had no eSign credits, so every request in that window was rejected and no documents were created. Finance recharged at 17:30 and new requests are fine, but the 118 rejected ones were never resent.',
    why: [
      'All 118 failures return esign.credits.insufficient, across all four workflows',
      'Balance hit 0 at 16:05; recharge by finance@kestrelfin.in at 17:30',
      'Average use is 610 credits/day; balance today is 1,140',
    ],
    fix: ['Retry all 118 now: credits are available and retries reuse the idempotency key', 'Top up before the runway drops under 3 days', 'Keep the burn-rate alert on'],
    timeline: [
      { at: ist(-1, 16, 5), text: 'Credit balance reaches 0', tone: 'bad' },
      { at: ist(-1, 16, 9), text: 'Detected and grouped', tone: 'info' },
      { at: ist(-1, 17, 30), text: 'Finance recharges credits', tone: 'good' },
    ],
    detectedAt: ist(-1, 16, 9),
    detectedNote: '4 minutes after the first failure',
    firstFailureAt: ist(-1, 16, 5),
    actions: ['retry_credits', 'buy_credits'],
    affectedLabel: 'failed requests',
  },
  {
    id: 'ISS-4',
    severity: 'Medium',
    baseStatus: 'Open',
    title: 'Nightly batch used an expired API token (02:10–02:40)',
    stream: 'request',
    kind: 'request_failed',
    who: 'Your developers',
    whatHappened:
      'The nightly Dealer Agreement batch sent 52 requests with an API token that had expired, so all of them were rejected. Daytime requests use a different token and are working.',
    why: ['52 × HTTP 401 between 02:10 and 02:40, all Dealer Agreement', 'Token ending …7Qx2 expired 16 Dec 23:59', 'Daytime traffic uses token …K9mB and is unaffected'],
    fix: ['Generate a new token in Settings → API', 'Update the secret in the batch job’s config', 'Tick “Token updated” below, then retry the 52 requests'],
    timeline: [
      { at: ist(-1, 23, 59), text: 'Token …7Qx2 expires', tone: 'info' },
      { at: ist(0, 2, 10), text: 'Batch starts, first 401', tone: 'bad' },
      { at: ist(0, 2, 14), text: 'Detected and grouped', tone: 'info' },
      { at: ist(0, 2, 40), text: 'Batch ends', tone: 'info' },
    ],
    detectedAt: ist(0, 2, 14),
    detectedNote: '4 minutes after the first failure',
    firstFailureAt: ist(0, 2, 10),
    actions: ['copy_token_steps', 'confirm_token', 'retry_token'],
    affectedLabel: 'failed requests',
  },
  {
    id: 'ISS-5',
    severity: 'Medium',
    baseStatus: 'Open',
    title: 'Invites bouncing at meridianmotors.in',
    stream: 'invite',
    kind: 'invite_failed',
    who: "Your team / the signer's IT",
    whatHappened:
      'Every invite email to @meridianmotors.in is being rejected by the dealer’s corporate mail gateway. The documents exist and are waiting, but the dealer’s signers have not seen them, which looks like “sent but not received”.',
    why: ['96 hard bounces, all to @meridianmotors.in (100% of emails to that domain)', 'Bounce: 550 5.7.1 Message rejected by policy', 'Other dealer domains deliver normally'],
    fix: ['Resend these 96 invites by WhatsApp or SMS', 'Send the allow-list instructions to Meridian Motors’ IT'],
    timeline: [
      { at: ist(-1, 15, 4), text: 'First bounce in the window', tone: 'bad' },
      { at: ist(-1, 15, 40), text: 'Domain pattern detected', tone: 'info' },
    ],
    detectedAt: ist(-1, 15, 40),
    detectedNote: 'once 5 bounces from one domain arrived',
    firstFailureAt: ist(-1, 15, 4),
    actions: ['resend_whatsapp', 'copy_allowlist'],
    affectedLabel: 'bounced invites',
  },
  {
    id: 'ISS-6',
    severity: 'Medium',
    baseStatus: 'Leegality investigating',
    title: 'Document creation slow at peak (p95 118s vs 6s usual)',
    stream: 'speed',
    kind: 'stuck',
    who: 'Leegality',
    whatHappened:
      'Between 11:00 and 13:00 document creation slowed down sharply on Leegality’s side. 72 requests from that peak are still processing. Nothing is wrong with your requests; do not resend them, or you may create duplicates.',
    why: ['p95 creation time 118s at 11:00–13:00 vs 6s 7-day baseline', 'All 72 in-progress requests are older than 2 minutes and from the peak', 'Leegality status page: “Elevated document processing latency”'],
    fix: ['No action needed from you: do not resend', 'Subscribe to status updates', 'Pending documents complete automatically'],
    timeline: [
      { at: ist(0, 11, 0), text: 'Latency starts rising', tone: 'bad' },
      { at: ist(0, 11, 12), text: 'Detected: p95 above 30s', tone: 'info' },
      { at: ist(0, 11, 40), text: 'Leegality engineering investigating', tone: 'info' },
    ],
    detectedAt: ist(0, 11, 12),
    detectedNote: '12 minutes after latency rose',
    firstFailureAt: ist(0, 11, 0),
    actions: ['subscribe_status'],
    affectedLabel: 'requests in progress',
  },
  {
    id: 'ISS-7',
    severity: 'Low',
    baseStatus: 'Open',
    title: 'Requests rejected for invalid data',
    stream: 'request',
    kind: 'request_failed',
    who: 'Your developers',
    whatHappened:
      'Some requests had bad data: an invalid email (21), a name with digits or symbols (17), or no signer at all (11). Retrying the same payload will fail again, so these need fixing at source.',
    why: ['21 × invitee email invalid', '17 × signer.reviewer.name.invalid', '11 × simpleWorkFlow.no.payload.invitee'],
    fix: ['Export the list and correct the data in your source system', 'Resend the corrected requests', 'Add validation before calling the API'],
    timeline: [{ at: ist(-1, 15, 22), text: 'First validation error in the window', tone: 'bad' }],
    detectedAt: ist(-1, 15, 22),
    detectedNote: 'as each request failed',
    firstFailureAt: ist(-1, 15, 22),
    actions: ['view_fix_list'],
    affectedLabel: 'rejected requests',
  },
  {
    id: 'ISS-8',
    severity: 'Low',
    baseStatus: 'Open',
    title: 'SMS / WhatsApp not delivered',
    stream: 'invite',
    kind: 'invite_failed',
    who: 'Signer / none',
    whatHappened:
      '90 SMS invites were not delivered by the mobile operator, and 62 numbers were not on WhatsApp (58 of those fell back to SMS and were delivered). These are normal, signer-side failures.',
    why: ['90 × operator DLR: UNDELIV', '62 × WhatsApp 131026 not a WhatsApp user (58 fell back to SMS: delivered)'],
    fix: ['Resend by email where you have the signer’s email'],
    timeline: [{ at: ist(-1, 15, 10), text: 'First undelivered message in the window', tone: 'bad' }],
    detectedAt: ist(-1, 15, 10),
    detectedNote: 'as each delivery report arrived',
    firstFailureAt: ist(-1, 15, 10),
    actions: ['resend_email'],
    affectedLabel: 'undelivered invites',
  },
  {
    id: 'ISS-9',
    severity: 'Low',
    baseStatus: 'Auto-retry safe',
    title: 'Temporary Leegality errors (503)',
    stream: 'request',
    kind: 'request_failed',
    who: 'Leegality',
    whatHappened: '16 requests hit a brief, temporary error on Leegality’s side. Nothing was wrong with them, and a retry is safe.',
    why: ['16 × HTTP 503 spread across the day, no pattern by workflow', 'Retries reuse the idempotency key, so no duplicates'],
    fix: ['Retry the 16 requests', 'Add automatic retry with backoff for 5xx responses'],
    timeline: [{ at: ist(-1, 18, 41), text: 'First 503 in the window', tone: 'bad' }],
    detectedAt: ist(-1, 18, 41),
    detectedNote: 'as each request failed',
    firstFailureAt: ist(-1, 18, 41),
    actions: ['retry_503'],
    affectedLabel: 'failed requests',
  },
];

export const ISSUE_BY_ID = Object.fromEntries(ISSUES.map((i) => [i.id, i])) as Record<string, IssueMeta>;
