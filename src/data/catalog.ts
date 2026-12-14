import type { CauseKey, Kind, Stream } from './types';

export type WhoActs = 'Your team' | 'Your developers' | 'Leegality' | "Signer's IT" | 'None';
export type RetryPolicy =
  | 'safe' // retry any time
  | 'after_condition' // safe once a precondition is met (credits, stamps, token, URL)
  | 'no' // fix the data and resend
  | 'other_channel' // resend on another channel
  | 'fallback' // automatically fell back
  | 'not_needed';

export interface CatalogEntry {
  key: CauseKey;
  code: string;
  assumed?: boolean;
  stream: Stream;
  kind: Kind;
  title: string;
  explanation: string;
  who: WhoActs;
  retry: RetryPolicy;
  retryText: string; // "Retry safe?" column in plain words
  /** Short label for bars / chips. */
  short: string;
  fix: string[];
  httpStatus: number;
}

export const CATALOG: Record<CauseKey, CatalogEntry> = {
  credits: {
    key: 'credits',
    code: 'esign.credits.insufficient',
    assumed: true,
    stream: 'request',
    kind: 'request_failed',
    title: 'You were out of eSign credits',
    explanation: 'The request reached Leegality but no document was created because the account had no eSign credits left to reserve for the invite.',
    who: 'Your team',
    retry: 'after_condition',
    retryText: 'Yes, once credits are added',
    short: 'Out of eSign credits',
    fix: ['Confirm credits were added (recharged 17:30 yesterday)', 'Retry the failed requests — the same idempotency key is reused', 'Turn on the credit-runway alert so this is caught days ahead'],
    httpStatus: 402,
  },
  auth401: {
    key: 'auth401',
    code: 'HTTP 401',
    stream: 'request',
    kind: 'request_failed',
    title: 'API token invalid or expired',
    explanation: 'The X-Auth-Token sent with the request was rejected, so Leegality could not tell which account the request came from.',
    who: 'Your developers',
    retry: 'after_condition',
    retryText: 'After updating the token',
    short: 'API token expired',
    fix: ['Generate a new API token in Leegality → Settings → API', 'Update the secret used by the nightly batch job', 'Retry the failed requests'],
    httpStatus: 401,
  },
  email_invalid: {
    key: 'email_invalid',
    code: 'invitee email invalid',
    stream: 'request',
    kind: 'request_failed',
    title: "Signer's email address isn't valid",
    explanation: 'One of the invitees had an email address that is not in a valid format, so the document was not created.',
    who: 'Your developers',
    retry: 'no',
    retryText: 'No: fix the data and resend',
    short: 'Invalid signer email',
    fix: ['Correct the email in your source system (LOS / HRMS)', 'Resend the request with the corrected payload', 'Add email validation before calling the API'],
    httpStatus: 400,
  },
  reviewer_name: {
    key: 'reviewer_name',
    code: 'signer.reviewer.name.invalid',
    stream: 'request',
    kind: 'request_failed',
    title: "Signer's name has characters we can't accept",
    explanation: 'The signer or reviewer name contained characters (such as digits or symbols) that the API rejects.',
    who: 'Your developers',
    retry: 'no',
    retryText: 'No: fix and resend',
    short: 'Invalid signer name',
    fix: ['Strip digits and special characters from names before sending', 'Resend the corrected request'],
    httpStatus: 400,
  },
  no_invitee: {
    key: 'no_invitee',
    code: 'simpleWorkFlow.no.payload.invitee',
    stream: 'request',
    kind: 'request_failed',
    title: 'No signer was included in the request',
    explanation: 'The request body had no invitees, so there was nobody to send the document to.',
    who: 'Your developers',
    retry: 'no',
    retryText: 'No: fix and resend',
    short: 'No signer in request',
    fix: ['Check why the invitee list was empty in your integration', 'Resend with at least one invitee'],
    httpStatus: 400,
  },
  stamps: {
    key: 'stamps',
    code: 'no.stamp.combinations.found',
    stream: 'request',
    kind: 'request_failed',
    title: 'Not enough stamps in stock for this value',
    explanation: 'The workflow needs a ₹500 Maharashtra e-stamp (series 03) and none are left in your stamp inventory.',
    who: 'Your team',
    retry: 'after_condition',
    retryText: 'After restocking',
    short: 'Stamps out of stock',
    fix: ['Buy Maharashtra ₹500 stamps (series 03) in Leegality → Stamps', 'Wait for the stock to show as available', 'Retry the 41 failed requests'],
    httpStatus: 422,
  },
  http503: {
    key: 'http503',
    code: 'HTTP 503',
    stream: 'request',
    kind: 'request_failed',
    title: "Temporary error on Leegality's side",
    explanation: 'Leegality was briefly unable to process the request. Nothing was wrong with what you sent.',
    who: 'Leegality',
    retry: 'safe',
    retryText: 'Yes',
    short: 'Temporary Leegality error',
    fix: ['Retry — it is safe and will not create duplicates', 'Add automatic retry with backoff for 5xx responses'],
    httpStatus: 503,
  },
  cb404: {
    key: 'cb404',
    code: 'Callback HTTP 404',
    stream: 'callback',
    kind: 'callback_failed',
    title: "Your callback URL wasn't found",
    explanation: 'The document event happened on Leegality, but your server answered 404 when we tried to tell it, so your system never recorded it.',
    who: 'Your team',
    retry: 'after_condition',
    retryText: 'After fixing the URL',
    short: 'Callback URL not found (404)',
    fix: ['Update the webhook URL on in-flight documents to the v2 route', 'Redeliver the failed callbacks', 'Keep old routes alive for 7 days when you change webhook URLs'],
    httpStatus: 404,
  },
  bounce: {
    key: 'bounce',
    code: 'Email hard bounce',
    stream: 'invite',
    kind: 'invite_failed',
    title: "Recipient's mail server rejected the invite",
    explanation: "The signer's company mail gateway refused the email, so the signer never saw the invite.",
    who: "Signer's IT",
    retry: 'other_channel',
    retryText: 'Resend on another channel',
    short: 'Email hard bounce',
    fix: ['Resend these invites by WhatsApp or SMS', "Ask the signer's IT to allow-list Leegality's sending domain"],
    httpStatus: 550,
  },
  sms: {
    key: 'sms',
    code: 'SMS undelivered',
    stream: 'invite',
    kind: 'invite_failed',
    title: "Mobile operator didn't deliver the SMS",
    explanation: 'The SMS left Leegality but the operator reported it as not delivered (phone off, DND or out of coverage).',
    who: 'None',
    retry: 'other_channel',
    retryText: 'Resend on another channel',
    short: 'SMS not delivered',
    fix: ['Resend the invite by email'],
    httpStatus: 0,
  },
  wa: {
    key: 'wa',
    code: 'WhatsApp not registered',
    stream: 'invite',
    kind: 'invite_failed',
    title: "Number isn't on WhatsApp",
    explanation: 'The signer’s number is not registered on WhatsApp, so the invite fell back to SMS where possible.',
    who: 'None',
    retry: 'fallback',
    retryText: 'Falls back to SMS',
    short: 'Not on WhatsApp',
    fix: ['No action if the SMS fallback was delivered', 'Otherwise resend by email'],
    httpStatus: 0,
  },
  gps_warn: {
    key: 'gps_warn',
    code: 'Warning status: 1 · GPS ignored',
    stream: 'request',
    kind: 'partial_success',
    title: 'Created, but your GPS restriction was ignored',
    explanation: 'The document was created, but the GPS restriction you asked for was dropped because the setting is off on the workflow.',
    who: 'Your team',
    retry: 'not_needed',
    retryText: 'Not needed: fix the setting',
    short: 'Warning: GPS ignored',
    fix: ['Turn on “Capture GPS location” in the Offer Letter workflow', 'Future documents will enforce it'],
    httpStatus: 200,
  },
};

export const KIND_LABEL: Record<Kind, string> = {
  request_failed: 'Request failed',
  callback_failed: 'Callback failed',
  partial_success: 'Partial success',
  stuck: 'Stuck',
  invite_failed: 'Invite not delivered',
};

export const KIND_EXPLAIN: Record<Kind, string> = {
  request_failed: 'The document was never created.',
  callback_failed: 'The document exists, but your system never heard about it.',
  partial_success: 'Created, but a setting you asked for was dropped.',
  stuck: 'Still processing on Leegality.',
  invite_failed: 'The document exists, but the signer may not have received the invite.',
};
