import { ShareLoader } from './pages/ShareReport';
import { Shell } from './App';
import { StoreProvider } from './state/Store';

export function App() {
  const share = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('share');
  if (share) return <ShareLoader token={share} />;
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
