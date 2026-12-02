import type { AnalysisReport } from '../types';

const MODE_LABEL: Record<string, string> = {
  daily: '今日特訓',
  timed: '20 分鐘模擬考',
  free: '自由練習',
  review: '錯題重練',
  fullmock: '完整模擬考',
  interview: '面試教練',
};

export function AnalysisView({ report }: { report: AnalysisReport }) {
  return (
    <div className="stack" data-testid="analysis">
      <section className="card score-hero">
        <p className="eyebrow">{MODE_LABEL[report.mode] || '練習'}結果</p>
        <p className="score-num">{report.overall}</p>
        <p className="muted">綜合分數（滿分 100）</p>
      </section>
      <section className="card stack">
        <h2>分數拆解</h2>
        {report.sections.map((section) => (
          <div key={section.id} className="split">
            <span>{section.label}</span>
            <b>
              {section.id === 'interview' ? `${section.score} 分` : `${section.correct}/${section.total}`}
              <small> {section.score}%</small>
            </b>
          </div>
        ))}
      </section>
      <section className="card stack">
        <h2>作答節奏</h2>
        <p>{report.paceNote}</p>
        {report.targetMs > 0 ? <p className="muted">這次英文與數學合計花了 {Math.round(report.totalMs / 1000)} 秒。</p> : null}
      </section>
      <section className="card stack">
        <h2>比較弱的數學細類</h2>
        <ul className="plain-list">
          {report.weakSubtypes.map((item) => (
            <li key={item.id}>
              {item.label}
              <span>{item.accuracy}%</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stack">
        <h2>重複錯題</h2>
        {report.repeatMistakes.length ? (
          <ul className="plain-list">
            {report.repeatMistakes.map((item) => (
              <li key={item.id}>
                <span className="break-anywhere">{item.label}</span>
                <span>錯 {item.count} 次</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>這次沒有重複犯的舊錯。</p>
        )}
      </section>
      <section className="card stack">
        <h2>明日自動調整計畫</h2>
        <ul className="plan-list">
          {report.tomorrowPlan.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
