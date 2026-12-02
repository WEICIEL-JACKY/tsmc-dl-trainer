import { useEffect, useState } from 'react';
import { Settings } from './components/Settings';
import { Mark } from './components/ui';
import { AnalysisPage } from './pages/AnalysisPage';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { HomePage } from './pages/HomePage';
import { InterviewPage } from './pages/InterviewPage';
import { PracticePage } from './pages/PracticePage';
import { SessionPage } from './pages/SessionPage';
import { hrefFor, useRoute, type RouteName } from './router';
import { useStore } from './state/Store';

export function Shell() {
  const route = useRoute();
  const { state, setTheme } = useStore();
  const [settings, setSettings] = useState(false);
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) setKeyboard(true);
    };
    const onBlur = () => setKeyboard(false);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    return () => {
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const showNav = route !== 'session' && !keyboard;
  const title = route === 'session' ? '練習中' : route === 'analysis' ? '分析' : '技術員應徵特訓';

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand">
          <Mark />
          <div>
            <strong>{title}</strong>
            <p className="eyebrow">第 {state.currentCycle} 輪 · Day {state.currentDay}</p>
          </div>
        </div>
        <div className="icon-row">
          <button className="icon-btn" type="button" data-testid="theme-toggle" aria-label={state.theme === 'dark' ? '切換淺色' : '切換深色'} onClick={() => setTheme(state.theme === 'dark' ? 'light' : 'dark')}>
            {state.theme === 'dark' ? '淺' : '深'}
          </button>
          <button className="icon-btn" type="button" data-testid="settings-open" aria-label="設定" onClick={() => setSettings(true)}>
            設
          </button>
        </div>
      </header>
      <main className={showNav ? 'page with-nav' : 'page'}>
        {route === 'home' && <HomePage />}
        {route === 'calendar' && <CalendarPage />}
        {route === 'practice' && <PracticePage />}
        {route === 'interview' && <InterviewPage />}
        {route === 'dashboard' && <DashboardPage />}
        {route === 'session' && <SessionPage />}
        {route === 'analysis' && <AnalysisPage />}
      </main>
      {showNav ? <BottomNav route={route} /> : null}
      {settings ? <Settings onClose={() => setSettings(false)} /> : null}
    </div>
  );
}

function BottomNav({ route }: { route: RouteName }) {
  const tabs: { id: RouteName; label: string; test: string }[] = [
    { id: 'home', label: '今日特訓', test: 'tab-home' },
    { id: 'calendar', label: '30天日曆', test: 'tab-calendar' },
    { id: 'practice', label: '模擬與專練', test: 'tab-practice' },
    { id: 'interview', label: '面試教練', test: 'tab-interview' },
    { id: 'dashboard', label: '儀表板', test: 'tab-dashboard' },
  ];
  return (
    <nav className="bottom-nav" data-testid="bottom-nav" aria-label="主要功能">
      {tabs.map((tab) => (
        <a key={tab.id} href={hrefFor(tab.id)} data-testid={tab.test} className={route === tab.id ? 'nav-link on' : 'nav-link'} aria-current={route === tab.id ? 'page' : undefined}>
          <NavIcon name={tab.id} />
          <span>{tab.label}</span>
        </a>
      ))}
    </nav>
  );
}

function NavIcon({ name }: { name: RouteName }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true as const };
  if (name === 'calendar') return <svg {...common}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></svg>;
  if (name === 'practice') return <svg {...common}><path d="M5 19V5h9l5 5v9H5z" /><path d="M14 5v5h5" /></svg>;
  if (name === 'interview') return <svg {...common}><circle cx="12" cy="8" r="3" /><path d="M5 19c1.5-3 3.5-4.5 7-4.5S17.5 16 19 19" /></svg>;
  if (name === 'dashboard') return <svg {...common}><path d="M5 19V10M12 19V5M19 19v-7" /></svg>;
  return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
}
