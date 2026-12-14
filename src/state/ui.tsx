import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export interface Toast { id: number; title: string; body?: string; tone?: 'ok' | 'info' | 'warn'; }

interface UiCtx {
  eventId: string | null;
  issueId: string | null;
  openEvent: (id: string | null) => void;
  openIssue: (id: string | null) => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

const Ctx = createContext<UiCtx | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [eventId, setEventId] = useState<string | null>(null);
  const [issueId, setIssueId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++seq.current;
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
    setTimeout(() => dismiss(id), 5200);
  }, [dismiss]);
  const value = useMemo(() => ({ eventId, issueId, openEvent: setEventId, openIssue: setIssueId, toasts, toast, dismiss }), [eventId, issueId, toasts, toast, dismiss]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUi() {
  const c = useContext(Ctx);
  if (!c) throw new Error('UiProvider missing');
  return c;
}
