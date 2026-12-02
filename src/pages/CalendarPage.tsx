import { useState } from 'react';
import { AnalysisView } from '../components/AnalysisView';
import { Disclaimer } from '../components/ui';
import { dayKey } from '../data/constants';
import { buildDailyPlan } from '../engine/adaptive';
import { isCycleComplete } from '../engine/progress';
import { useStore } from '../state/Store';
import type { DayProgress } from '../types';

export function CalendarPage() {
  const { state, launch, nextCycle } = useStore();
  const [picked, setPicked] = useState<number | null>(null);
  const done = isCycleComplete(state);
  const record: DayProgress | undefined = picked ? state.days[dayKey(state.currentCycle, picked)] : undefined;

  function openDay(day: number) {
    const key = dayKey(state.currentCycle, day);
    const item = state.days[key];
    if (item?.status === 'completed') {
      setPicked(day);
      return;
    }
    if (day !== state.currentDay || done) return;
    if (state.activeSession?.mode === 'daily' && state.activeSession.day === day) {
      location.hash = '#/session';
      return;
    }
    launch(buildDailyPlan(state, Date.now()));
  }

  return (
    <div className="stack">
      <section className="card stack">
        <div className="split">
          <h1>30 天日曆</h1>
          <span className="pill">第 {state.currentCycle} 輪</span>
        </div>
        <p className="muted">點今天可以開始或繼續。完成後可以回來看分數。30 天做完還能開下一輪，不會被鎖住。</p>
        <div className="cal-grid" data-testid="calendar-grid">
          {Array.from({ length: 30 }, (_, index) => {
            const day = index + 1;
            const item = state.days[dayKey(state.currentCycle, day)];
            const status = item?.status === 'completed' ? 'done' : item?.status === 'in_progress' ? 'progress' : 'empty';
            const locked = !done && day > state.currentDay;
            return (
              <button key={day} type="button" className={`cal-cell ${status}`} disabled={locked} onClick={() => openDay(day)}>
                <span>Day {day}</span>
                <small>{status === 'done' ? `${item?.score ?? 0} 分` : status === 'progress' ? '進行中' : locked ? '未開始' : day === state.currentDay ? '今天' : '未開始'}</small>
              </button>
            );
          })}
        </div>
        <div className="legend">
          <span><i className="dot empty" />未開始</span>
          <span><i className="dot progress" />進行中</span>
          <span><i className="dot done" />已完成</span>
        </div>
        {done ? (
          <button className="btn-primary" type="button" onClick={nextCycle}>
            開始第 {state.currentCycle + 1} 輪
          </button>
        ) : null}
      </section>
      {record?.analysis ? (
        <div className="stack">
          <h2>第 {picked} 天的分析</h2>
          <AnalysisView report={record.analysis} />
        </div>
      ) : null}
      <Disclaimer />
    </div>
  );
}
