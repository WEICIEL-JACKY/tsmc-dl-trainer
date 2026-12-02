import { useEffect, useState } from 'react';

export type RouteName = 'home' | 'calendar' | 'practice' | 'interview' | 'dashboard' | 'session' | 'analysis';

export function parseHash(hash = typeof location === 'undefined' ? '' : location.hash): RouteName {
  const path = (hash.replace(/^#/, '') || '/').split('?')[0];
  if (path.startsWith('/session')) return 'session';
  if (path.startsWith('/analysis')) return 'analysis';
  if (path.startsWith('/calendar')) return 'calendar';
  if (path.startsWith('/practice')) return 'practice';
  if (path.startsWith('/interview')) return 'interview';
  if (path.startsWith('/dashboard')) return 'dashboard';
  return 'home';
}

export function hrefFor(route: RouteName): string {
  if (route === 'home') return '#/';
  return `#/${route}`;
}

export function useRoute(): RouteName {
  const [route, setRoute] = useState<RouteName>(() => parseHash());
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
