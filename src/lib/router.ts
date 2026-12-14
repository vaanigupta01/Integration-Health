import { useEffect, useState } from 'react';

export type Page = 'overview' | 'activity' | 'alerts' | 'about';
export interface Route { page: Page; params: URLSearchParams; }

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const page = (['overview', 'activity', 'alerts', 'about'] as Page[]).includes(path as Page) ? (path as Page) : 'overview';
  return { page, params: new URLSearchParams(query) };
}

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(page: Page, params?: Record<string, string | string[] | undefined>) {
  const q = new URLSearchParams();
  if (params) for (const [k, v] of Object.entries(params)) {
    if (v === undefined || (Array.isArray(v) && !v.length) || v === '') continue;
    q.set(k, Array.isArray(v) ? v.join(',') : v);
  }
  const s = q.toString();
  window.location.hash = `/${page}${s ? `?${s}` : ''}`;
}
