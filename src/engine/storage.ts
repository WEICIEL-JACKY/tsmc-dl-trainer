import { STORAGE_KEY, THEME_KEY } from '../data/constants';
import { createInitialState, isAppState } from './progress';
import type { AppState } from '../types';

export function loadState(): AppState {
  const base = createInitialState();
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const theme = localStorage.getItem(THEME_KEY);
      return theme === 'light' || theme === 'dark' ? { ...base, theme } : base;
    }
    const parsed = JSON.parse(raw) as AppState;
    if (!isAppState(parsed)) return base;
    return {
      ...base,
      ...parsed,
      tallies: { ...base.tallies, ...parsed.tallies },
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      spellMode: parsed.spellMode === 'choice' ? 'choice' : 'type',
      activeSession: parsed.activeSession ?? null,
      lastAnalysis: parsed.lastAnalysis ?? null,
      transcripts: parsed.transcripts ?? [],
      sessions: parsed.sessions ?? [],
      practicedDates: parsed.practicedDates ?? [],
    };
  } catch {
    return base;
  }
}

export function saveState(state: AppState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(THEME_KEY, state.theme);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, transcripts: [], activeSession: state.activeSession ? { ...state.activeSession, answers: state.activeSession.answers.map((answer) => (answer ? { ...answer, typed: undefined } : answer)) } : null }));
    } catch {
      /* the device refused to store more progress */
    }
  }
}
