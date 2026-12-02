import { useState } from 'react';
import { MeterList, RadarChart, TrendChart } from '../components/Charts';
import { Disclaimer } from '../components/ui';
import { SUBJECT_LABEL, SUBJECTS } from '../data/constants';
import { encodePayload } from '../engine/codec';
import { buildSharePayload, cycleCompletion, readinessScore, topErrors, trendPoints, weakAndStrong } from '../engine/progress';
import { buildTomorrowPlan } from '../engine/adaptive';
import { useStore } from '../state/Store';

export function DashboardPage() {
  const { state } = useStore();
  const now = Date.now();
  const ready = readinessScore(state);
  const areas = weakAndStrong(state);
  const trend7 = trendPoints(state, 7, now);
  const trend30 = trendPoints(state, 30, now);
  const radar = SUBJECTS.map((subject) => (state.tallies[subject].scoreN ? Math.round(state.tallies[subject].scoreSum / state.tallies[subject].scoreN) : 0));
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const payload = buildSharePayload(state, Date.now());
      const token = await encodePayload(payload);
      const url = `${location.origin}${import.meta.env.BASE_URL}?share=${token}`;
      setLink(url);
      setCopied('');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('已複製，可以直接貼到 LINE。');
    } catch {
      setCopied('這個瀏覽器不能自動複製，請手動選取上方連結。');
    }
  }

  const subjectRows = SUBJECTS.map((subject) => ({
    label: SUBJECT_LABEL[subject],
    value: state.tallies[subject].total ? Math.round((state.tallies[subject].correct / state.tallies[subject].total) * 100) : null,
  }));
  const mathRows = buildSharePayload(state, now).math.map((item) => ({ label: item.label, value: item.accuracy }));
  const errors = topErrors(state);
  const tomorrow = buildTomorrowPlan(state, now);

  return (
    <div className="stack">
      <section className="stat-grid">
        <article className="card stat"><span>累積練習天數</span><b>{state.practicedDates.length}</b></article>
        <article className="card stat"><span>30 天完成率</span><b>{cycleCompletion(state)}%</b></article>
        <article className="card stat"><span>連續天數</span><b>{state.streak}</b></article>
      </section>
      <section className="card stack">
        <h2>面試準備度 {ready.score}</h2>
        <div className="meter">
          <svg viewBox="0 0 100 8" className="meter-svg" aria-hidden="true">
            <rect width="100" height="8" rx="4" className="meter-track" />
            <rect width={ready.score} height="8" rx="4" fill="#0d9488" />
          </svg>
        </div>
        <p className="readiness-note" data-testid="readiness-note">{ready.note}</p>
      </section>
      <section className="card stack">
        <h2>五項能力</h2>
        <RadarChart values={radar} labels={SUBJECTS.map((subject) => SUBJECT_LABEL[subject])} />
      </section>
      <section className="card stack">
        <h2>各科正確率</h2>
        <MeterList rows={subjectRows} />
      </section>
      <section className="card stack">
        <h2>7 日趨勢</h2>
        <TrendChart points={trend7} label="近七日分數" />
      </section>
      <section className="card stack">
        <h2>30 日趨勢</h2>
        <TrendChart points={trend30} label="近三十日分數" />
      </section>
      <section className="card stack">
        <h2>數學 8 大細類</h2>
        <MeterList rows={mathRows} />
      </section>
      <section className="card stack">
        <h2>強項與弱項</h2>
        <p>強項：{areas.strong.length ? areas.strong.join('、') : '再多練幾題才會顯示。'}</p>
        <p>弱項：{areas.weak.length ? areas.weak.join('、') : '目前沒有明顯弱項。'}</p>
      </section>
      <section className="card stack">
        <h2>常見錯誤</h2>
        {errors.length ? (
          <ul className="plain-list">
            {errors.map((item) => (
              <li key={item.label}><span>{item.label}</span><span>{item.count}</span></li>
            ))}
          </ul>
        ) : <p>還沒有累積錯誤。</p>}
      </section>
      <section className="card stack">
        <h2>明日學習計畫</h2>
        <ul className="plan-list">{tomorrow.map((line) => <li key={line}>{line}</li>)}</ul>
      </section>
      <section className="card stack">
        <h2>進度分享給 Jacky</h2>
        <p className="muted">只包含學習統計、強弱項與準備度，不含面試逐字稿或個人個資。對方打開連結只會看到唯讀報告，不會改到他手機裡的練習紀錄。</p>
        <button className="btn-primary" type="button" data-testid="share-button" onClick={share} disabled={busy}>
          {busy ? '產生中…' : '產生進度分享連結給 Jacky'}
        </button>
        {link ? (
          <>
            <input data-testid="share-link" className="field break-anywhere" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
            <button className="btn-ghost" type="button" onClick={copy}>複製 LINE 分享連結</button>
            {copied ? <p>{copied}</p> : null}
          </>
        ) : null}
      </section>
      <Disclaimer />
    </div>
  );
}
