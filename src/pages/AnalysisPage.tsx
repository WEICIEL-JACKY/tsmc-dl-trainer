import { AnalysisView } from '../components/AnalysisView';
import { Disclaimer } from '../components/ui';
import { useStore } from '../state/Store';

export function AnalysisPage() {
  const { state } = useStore();
  if (!state.lastAnalysis) {
    return (
      <div className="stack">
        <section className="card stack">
          <h1>還沒有分析</h1>
          <p>完成一次今日特訓或模擬考後，這裡會列出分數、節奏、弱點和明日調整。</p>
          <button className="btn-primary" type="button" onClick={() => (location.hash = '#/')}>
            回今日特訓
          </button>
        </section>
      </div>
    );
  }
  return (
    <div className="stack">
      <AnalysisView report={state.lastAnalysis} />
      <button className="btn-primary" type="button" onClick={() => (location.hash = '#/')}>
        回今日特訓
      </button>
      <Disclaimer />
    </div>
  );
}
