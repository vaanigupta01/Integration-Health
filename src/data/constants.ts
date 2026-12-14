// Fixed "now" for the whole demo: 2026-12-17 15:00 IST (UTC+05:30) = 09:30 UTC.
export const NOW = Date.UTC(2026, 11, 17, 9, 30, 0);
export const IST_OFFSET_MIN = 330;
export const HOUR = 3_600_000;
export const MIN = 60_000;
export const DAY = 24 * HOUR;

/** Timestamp for an IST wall-clock time. dayOffset 0 = 17 Dec 2026 (today), -1 = yesterday. */
export function ist(dayOffset: number, h: number, m = 0, s = 0): number {
  return Date.UTC(2026, 11, 17 + dayOffset, h, m, s) - IST_OFFSET_MIN * MIN;
}

export const WINDOW_START_24H = NOW - DAY;

export const ACCOUNT = {
  name: 'Kestrel Finance Ltd',
  short: 'Kestrel Finance',
  kind: 'NBFC',
};

export type WorkflowId = 'retail_loan' | 'dealer' | 'offer_letter' | 'vendor_nda';

export interface Workflow {
  id: WorkflowId;
  name: string;
  department: string;
  profileId: string;
  share: number;
}

export const WORKFLOWS: Workflow[] = [
  { id: 'retail_loan', name: 'Retail Loan Agreement', department: 'Retail Lending', profileId: 'pR7kLm2Qx', share: 0.52 },
  { id: 'dealer', name: 'Dealer Agreement', department: 'Dealer Ops', profileId: 'pD4nVa8Tz', share: 0.18 },
  { id: 'offer_letter', name: 'Offer Letter', department: 'HR', profileId: 'pH9sOf3Lw', share: 0.17 },
  { id: 'vendor_nda', name: 'Vendor NDA', department: 'Procurement', profileId: 'pP2vNd6Kc', share: 0.13 },
];

export const WF: Record<WorkflowId, Workflow> = Object.fromEntries(WORKFLOWS.map((w) => [w.id, w])) as Record<WorkflowId, Workflow>;

export const OLD_WEBHOOK = 'https://api.kestrelfin.in/hooks/leegality';
export const NEW_WEBHOOK = 'https://api.kestrelfin.in/v2/hooks/leegality';
export const ERROR_WEBHOOK = 'https://api.kestrelfin.in/hooks/leegality/error';
export const OTHER_WEBHOOK: Record<WorkflowId, string> = {
  retail_loan: OLD_WEBHOOK,
  dealer: 'https://dealers.kestrelfin.in/esign/callback',
  offer_letter: 'https://hr.kestrelfin.in/api/leegality/webhook',
  vendor_nda: 'https://procure.kestrelfin.in/hooks/esign',
};

export const URL_CHANGE = {
  at: ist(0, 9, 14),
  by: 'r.mehta@kestrelfin.in',
  role: 'Admin',
  deployAt: ist(0, 9, 15),
  firstFailure: ist(0, 9, 15, 8),
  detectedAt: ist(0, 9, 19),
};

export const CREDITS = {
  balance: 1140,
  /** eSign credits used per day over the last 7 days (sums to 4,270 → avg 610). */
  dailyUse7d: [588, 624, 597, 641, 605, 579, 636],
  reserved: 420,
  pendingInvites: 236,
  lastRechargeAt: ist(-1, 17, 30),
  lastRechargeBy: 'finance@kestrelfin.in',
  lastPurchase: 5000,
};

export const SPEED = {
  baselineP95s: 6,
  peakStart: ist(0, 11, 0),
  peakEnd: ist(0, 13, 0),
};

export const API_ENDPOINT = 'https://app1.leegality.com/api/v3.0/sign/request';
