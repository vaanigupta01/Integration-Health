import type { WorkflowId } from './constants';

export type Stream = 'request' | 'callback' | 'invite';
export type Status = 'succeeded' | 'failed' | 'in_progress' | 'warning' | 'retrying' | 'dropped';
export type Env = 'production' | 'sandbox';
export type RangeKey = '24h' | '7d' | '30d';

export type CauseKey =
  | 'credits'
  | 'auth401'
  | 'email_invalid'
  | 'reviewer_name'
  | 'no_invitee'
  | 'stamps'
  | 'http503'
  | 'cb404'
  | 'bounce'
  | 'sms'
  | 'wa'
  | 'gps_warn';

/** The four kinds of "missing transaction", plus invite delivery. */
export type Kind = 'request_failed' | 'callback_failed' | 'partial_success' | 'stuck' | 'invite_failed';

export interface Attempt {
  at: number;
  code: string; // e.g. "404", "200", "401"
  ok: boolean;
  note?: string;
  scheduled?: boolean; // future attempt
}

export interface EventRow {
  id: string;
  stream: Stream;
  ts: number;
  workflow: WorkflowId;
  status: Status;
  cause?: CauseKey;
  issueId?: string;
  requestId?: string;
  documentId?: string;
  irn: string;
  signerName: string;
  signerEmail: string;
  signerPhone: string;
  attempts: Attempt[];
  channel?: 'email' | 'sms' | 'whatsapp';
  eventType?: 'invitee.signed' | 'document.completed' | 'invitee.rejected';
  callbackUrl?: string;
  durationMs?: number;
  note?: string;
  /** Set when a human action in the demo changed this row. */
  actionNote?: string;
}

export interface DocumentRec {
  id: string;
  workflow: WorkflowId;
  sentAt: number;
  callbackUrl: string;
  completed: boolean;
}

export interface DayAgg {
  dayStart: number;
  requests: number;
  reqSucceeded: number;
  reqFailed: number;
  callbacks: number;
  cbDelivered: number;
  cbFailed: number;
  invites: number;
  invDelivered: number;
  invFailed: number;
  p95s: number;
}

export interface Dataset {
  env: Env;
  rows: EventRow[];
  documents: DocumentRec[];
  /** Aggregate-only history before the detailed 24h window, oldest first. */
  history: DayAgg[];
}
