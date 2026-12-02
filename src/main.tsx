import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './AppRoot';
import './index.css';

class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : '畫面發生錯誤' };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="page">
          <section className="card stack">
            <h1>畫面暫時打不開</h1>
            <p>請重新整理。練習紀錄仍留在這台裝置。</p>
            <button className="btn-primary" type="button" onClick={() => location.reload()}>重新整理</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<Boundary><App /></Boundary>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}
