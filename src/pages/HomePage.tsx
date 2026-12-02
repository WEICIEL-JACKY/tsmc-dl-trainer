import { useMemo } from 'react';
import { Disclaimer } from '../components/ui';
import { buildDailyPlan } from '../engine/adaptive';
import { cycleCompletion, isCycleComplete, readinessScore } from '../engine/progress';
import { formatTaipei } from '../engine/dates';
import { useStore } from '../state/Store';

export function HomePage() {
  const { state, launch, nextCycle } = useStore();
  const now = useMemo(() => Date.now(), [state.currentCycle, state.currentDay, state.vocab, state.subtypes, state.items, state.interviews]);
  const plan = useMemo(() => buildDailyPlan(state, now), [state, now]);
  const ready = readinessScore(state);
  const done = isCycleComplete(state);
  const answered = state.tallies.english.total + state.tallies.math.total + state.tallies.longword.total + state.tallies.aptitude.total;
  const correct = state.tallies.english.correct + state.tallies.math.correct + state.tallies.longword.correct + state.tallies.aptitude.correct;
  const accuracy = answered ? Math.round((correct / answered) * 100) : 0;
  const running = state.activeSession?.mode === 'daily' && state.activeSession.day === state.currentDay;

  function start() {
    if (state.activeSession && !running && !window.confirm('目前有一份練習還沒做完，要改做今日特訓嗎？')) return;
    if (running) {
      location.hash = '#/session';
      return;
    }
    launch(plan);
  }

  return (
    <div className="stack">
      <section className="hero card">
        <p className="eyebrow">{formatTaipei(Date.now())}</p>
        <div className="hero-row">
          <div>
            <p className="day-kicker">第 {state.currentCycle} 輪</p>
            <h1 className="day-title">{done ? '30 天已完成' : `第 ${state.currentDay} / 30 天`}</h1>
            <p className="muted">連續練習 {state.streak} 天 · 本輪完成 {cycleCompletion(state)}%</p>
          </div>
          <DayRing day={done ? 30 : state.currentDay} />
        </div>
        {done ? (
          <button className="btn-primary" type="button" onClick={nextCycle}>
            開始第 {state.currentCycle + 1} 輪
          </button>
        ) : (
          <button className="btn-primary" type="button" data-testid="start-daily" onClick={start}>
            {running ? '繼續今日特訓' : '開始今日特訓'}
          </button>
        )}
        <p className="muted center">英文 20 · 數學 7 · 長字 5 · 面試 2 · 適性 3。可中途離開，進度會自動儲存。</p>
      </section>

      <section className="stat-grid">
        <article className="card stat">
          <span>連續天數</span>
          <b>{state.streak}</b>
        </article>
        <article className="card stat">
          <span>筆試正確率</span>
          <b>{answered ? `${accuracy}%` : '—'}</b>
        </article>
        <article className="card stat">
          <span>準備度</span>
          <b>{ready.score}</b>
        </article>
      </section>

      <section className="card stack">
        <h2>今日自適應配題原因</h2>
        <ul className="plan-list">
          {plan.reasons.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      {state.lastAnalysis ? (
        <button className="btn-ghost" type="button" onClick={() => (location.hash = '#/analysis')}>
          查看上次分析
        </button>
      ) : null}
      <Disclaimer />
    </div>
  );
}

function DayRing({ day }: { day: number }) {
  const safe = Math.max(0, Math.min(30, day));
  const r = 28;
  const c = 2 * Math.PI * r;
  const dash = (safe / 30) * c;
  return (
    <svg className="day-ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r={r} className="ring-track" />
      <circle cx="36" cy="36" r={r} className="ring-value" strokeDasharray={`${dash} ${c - dash}`} />
      <text x="36" y="40" textAnchor="middle" className="ring-text">
        {safe}
      </text>
    </svg>
  );
}
