import { useEffect, useState } from 'react';
import { MeterList, RadarChart, TrendChart } from '../components/Charts';
import { Disclaimer, Mark } from '../components/ui';
import { decodePayload } from '../engine/codec';
import { formatTaipei } from '../engine/dates';
import { isSharePayload } from '../engine/progress';
import type { SharePayload } from '../types';

export function ShareLoader({ token }: { token: string }) {
  const [payload, setPayload] = useState<SharePayload | 'invalid' | 'loading'>('loading');
  useEffect(() => {
    let alive = true;
    decodePayload(token)
      .then((value) => {
        if (!alive) return;
        setPayload(isSharePayload(value) ? value : 'invalid');
      })
      .catch(() => {
        if (alive) setPayload('invalid');
      });
    return () => {
      alive = false;
    };
  }, [token]);

  if (payload === 'loading') return <p className="pad">正在讀取分享報告…</p>;
  if (payload === 'invalid') {
    return (
      <main className="page">
        <section className="card stack">
          <h1>這份分享連結讀不到</h1>
          <p>連結可能不完整。請請對方重新產生一次。</p>
          <button className="btn-primary" type="button" onClick={leaveShare}>返回我的練習</button>
        </section>
      </main>
    );
  }
  return <ShareReport payload={payload} />;
}

export function leaveShare() {
  const url = `${location.pathname}${location.hash || '#/'}`;
  location.replace(url);
}

export function ShareReport({ payload }: { payload: SharePayload }) {
  return (
    <main className="page share-page">
      <header className="topbar">
        <Mark />
        <div>
          <p className="eyebrow">唯讀報告</p>
          <strong>宛慈學習進度檢視報告</strong>
        </div>
      </header>
      <div className="stack">
        <section className="card stack">
          <p className="muted">{formatTaipei(payload.at)} 產出</p>
          <h1>準備度 {payload.readiness}</h1>
          <p className="readiness-note" data-testid="readiness-note">{payload.readinessNote}</p>
          <div className="stat-grid">
            <article className="stat"><span>第幾輪</span><b>{payload.cycle}</b></article>
            <article className="stat"><span>進度天數</span><b>{payload.day}/30</b></article>
            <article className="stat"><span>連續</span><b>{payload.streak}</b></article>
            <article className="stat"><span>練習天數</span><b>{payload.practicedDays}</b></article>
            <article className="stat"><span>本輪完成</span><b>{payload.cycleCompletion}%</b></article>
          </div>
        </section>
        <section className="card stack">
          <h2>五項能力</h2>
          <RadarChart values={payload.radar} labels={payload.radarLabels} />
        </section>
        <section className="card stack">
          <h2>近 7 日</h2>
          <TrendChart points={payload.trend7} label="近七日分數" />
        </section>
        <section className="card stack">
          <h2>各科正確率</h2>
          <MeterList rows={payload.subjects.map((item) => ({ label: item.label, value: item.accuracy }))} />
        </section>
        <section className="card stack">
          <h2>數學細類</h2>
          <MeterList rows={payload.math.map((item) => ({ label: item.label, value: item.accuracy }))} />
        </section>
        <section className="card stack">
          <p>強項：{payload.strong.length ? payload.strong.join('、') : '尚無'}</p>
          <p>弱項：{payload.weak.length ? payload.weak.join('、') : '尚無'}</p>
        </section>
        <section className="card stack">
          <h2>下一步練習</h2>
          <ul className="plan-list">{payload.tomorrow.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
        <p className="muted">這份報告只含學習統計、強弱項與準備度，不含面試逐字稿或個人個資。</p>
        <button className="btn-primary" type="button" onClick={leaveShare}>返回我的練習</button>
        <Disclaimer />
      </div>
    </main>
  );
}
