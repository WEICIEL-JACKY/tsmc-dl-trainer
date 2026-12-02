import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { THEME_KEY } from '../data/constants';
import { loadState, saveState } from '../engine/storage';
import {
  applyCommittedAnswer,
  applyInterviewPractice,
  beginSession,
  createInitialState,
  finalizeSession,
  makeSession,
  rateVocabCard,
  startNextCycle,
} from '../engine/progress';
import type { InterviewEvaluation } from '../engine/interviewCoach';
import type { ActiveSession, AppState, SessionAnswer, ThemeMode, TranscriptEntry } from '../types';
import type { BuiltSession } from '../engine/adaptive';

interface StoreValue {
  state: AppState;
  setTheme: (theme: ThemeMode) => void;
  setSpellMode: (mode: AppState['spellMode']) => void;
  launch: (built: BuiltSession, timedMs?: number) => void;
  patchSession: (update: (session: ActiveSession) => ActiveSession) => void;
  commitAnswer: (index: number, answer: SessionAnswer) => void;
  stageAnswer: (index: number, answer: SessionAnswer) => void;
  finish: (fill?: 'timeout' | 'blank') => void;
  abandon: () => void;
  nextCycle: () => void;
  replaceState: (next: AppState) => void;
  reset: () => void;
  coach: (questionId: string, evaluation: InterviewEvaluation, countPractice: boolean) => void;
  rate: (vocabId: string, quality: number) => void;
  saveTranscript: (entry: TranscriptEntry) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'light' ? '#f8fafc' : '#0f172a');
    try {
      localStorage.setItem(THEME_KEY, state.theme);
    } catch {
      /* ignore private mode */
    }
    saveState(state);
  }, [state]);

  const setTheme = useCallback((theme: ThemeMode) => {
    document.documentElement.dataset.theme = theme;
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const setSpellMode = useCallback((spellMode: AppState['spellMode']) => {
    setState((prev) => ({ ...prev, spellMode }));
  }, []);

  const launch = useCallback((built: BuiltSession, timedMs?: number) => {
    const now = Date.now();
    const session = makeSession({ mode: built.mode, questions: built.questions, cycle: built.cycle, day: built.day, timedMs }, now);
    setState((prev) => beginSession(prev, session, now));
    location.hash = '#/session';
  }, []);

  const patchSession = useCallback((update: (session: ActiveSession) => ActiveSession) => {
    setState((prev) => (prev.activeSession ? { ...prev, activeSession: update(prev.activeSession) } : prev));
  }, []);

  const commitAnswer = useCallback((index: number, answer: SessionAnswer) => {
    const now = Date.now();
    setState((prev) => {
      const session = prev.activeSession;
      if (!session || session.answers[index]?.committed) return prev;
      const question = session.questions[index];
      const next = applyCommittedAnswer(prev, question, answer, now);
      const answers = [...(next.activeSession?.answers ?? session.answers)];
      answers[index] = { ...answer, committed: true };
      return { ...next, activeSession: { ...(next.activeSession ?? session), answers } };
    });
  }, []);

  const stageAnswer = useCallback((index: number, answer: SessionAnswer) => {
    setState((prev) => {
      const session = prev.activeSession;
      if (!session || session.answers[index]?.committed) return prev;
      const answers = [...session.answers];
      answers[index] = { ...answer, committed: false };
      return { ...prev, activeSession: { ...session, answers } };
    });
  }, []);

  const finish = useCallback((fill?: 'timeout' | 'blank') => {
    setState((prev) => finalizeSession(prev, Date.now(), fill));
    location.hash = '#/analysis';
  }, []);
  const abandon = useCallback(() => {
    setState((prev) => ({ ...prev, activeSession: null }));
  }, []);

  const nextCycle = useCallback(() => setState((prev) => startNextCycle(prev)), []);
  const replaceState = useCallback((next: AppState) => {
    document.documentElement.dataset.theme = next.theme;
    setState(next);
  }, []);
  const reset = useCallback(() => setState(createInitialState()), []);
  const coach = useCallback((questionId: string, evaluation: InterviewEvaluation, countPractice: boolean) => {
    setState((prev) => applyInterviewPractice(prev, questionId, evaluation, Date.now(), countPractice));
  }, []);
  const rate = useCallback((vocabId: string, quality: number) => {
    setState((prev) => rateVocabCard(prev, vocabId, quality, Date.now()));
  }, []);
  const saveTranscript = useCallback((entry: TranscriptEntry) => {
    setState((prev) => ({ ...prev, transcripts: [...prev.transcripts, entry].slice(-40) }));
  }, []);

  const value = useMemo<StoreValue>(
    () => ({ state, setTheme, setSpellMode, launch, patchSession, commitAnswer, stageAnswer, finish, abandon, nextCycle, replaceState, reset, coach, rate, saveTranscript }),
    [state, setTheme, setSpellMode, launch, patchSession, commitAnswer, stageAnswer, finish, abandon, nextCycle, replaceState, reset, coach, rate, saveTranscript],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('store missing');
  return value;
}
