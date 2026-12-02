import { useMemo, useState } from 'react';
import { Disclaimer, SourceBadge } from '../components/ui';
import { CATEGORY_LABEL, MATH_SUBTYPES } from '../data/constants';
import { vocabulary } from '../data/dataset';
import { buildFreePlan, buildFullMock, buildReviewPlan, buildTimedPlan, type FreeFilter } from '../engine/adaptive';
import { speakEnglish } from '../hooks/useVoiceInput';
import { useStore } from '../state/Store';
import type { MathSubtype, VocabItem } from '../types';

type Mode = 'menu' | 'free' | 'cards';
type CardFilter = 'official' | 'extra' | 'long' | 'weak';

export function PracticePage() {
  const { state, launch, rate } = useStore();
  const [mode, setMode] = useState<Mode>('menu');
  const [subjects, setSubjects] = useState<FreeFilter['subjects']>(['english', 'math']);
  const [subtypes, setSubtypes] = useState<MathSubtype[]>([]);
  const [count, setCount] = useState(10);
  const [note, setNote] = useState('');

  function begin(kind: 'timed' | 'review' | 'full' | 'free') {
    if (state.activeSession && !window.confirm('目前有一份練習還沒做完，要改做新的嗎？')) return;
    const now = Date.now();
    if (kind === 'timed') launch(buildTimedPlan(state, now), 20 * 60 * 1000);
    else if (kind === 'review') {
      const plan = buildReviewPlan(state, now);
      if (!plan.questions.length) {
        setNote(plan.reasons[0]);
        return;
      }
      launch(plan);
    } else if (kind === 'full') launch(buildFullMock(state, now));
    else launch(buildFreePlan(state, { subjects, subtypes, count }, now));
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h1>模擬與專練</h1>
        <p className="muted">限時模擬、自由練習、錯題、單字卡和完整模擬都算進熟練度。只有「今日特訓」會推進 30 天日曆。</p>
        {note ? <p>{note}</p> : null}
      </section>
      {mode === 'menu' ? (
        <div className="stack">
          <button className="mode-card" type="button" data-testid="mode-timed" onClick={() => begin('timed')}>
            <b>20 分鐘限時模擬考</b>
            <span>英文 20 題＋數學 10 題。上方倒數，可跳題，時間到自動交卷。</span>
          </button>
          <button className="mode-card" type="button" data-testid="mode-free" onClick={() => setMode('free')}>
            <b>不限時自由練習</b>
            <span>自己選科目，數學還可以勾 8 大細類。</span>
          </button>
          <button className="mode-card" type="button" data-testid="mode-review" onClick={() => begin('review')}>
            <b>錯題重練模式</b>
            <span>依間隔複習，先出到期、又常錯的題。</span>
          </button>
          <button className="mode-card" type="button" data-testid="mode-cards" onClick={() => setMode('cards')}>
            <b>單字強化／閃卡</b>
            <span>官方 288 字、題庫外、超長單字、不熟單字。可聽美式發音。</span>
          </button>
          <button className="mode-card" type="button" data-testid="mode-full" onClick={() => begin('full')}>
            <b>完整模擬考</b>
            <span>筆試、長字記憶、適性半導體、面試一次走完。</span>
          </button>
        </div>
      ) : null}
      {mode === 'free' ? (
        <FreePanel
          subjects={subjects}
          subtypes={subtypes}
          count={count}
          onSubjects={setSubjects}
          onSubtypes={setSubtypes}
          onCount={setCount}
          onBack={() => setMode('menu')}
          onStart={() => begin('free')}
        />
      ) : null}
      {mode === 'cards' ? <Flashcards onBack={() => setMode('menu')} rate={rate} vocabState={state.vocab} /> : null}
      <Disclaimer />
    </div>
  );
}

function FreePanel(props: {
  subjects: FreeFilter['subjects'];
  subtypes: MathSubtype[];
  count: number;
  onSubjects: (value: FreeFilter['subjects']) => void;
  onSubtypes: (value: MathSubtype[]) => void;
  onCount: (value: number) => void;
  onBack: () => void;
  onStart: () => void;
}) {
  const options: { id: FreeFilter['subjects'][number]; label: string }[] = [
    { id: 'english', label: '英文' },
    { id: 'math', label: '數學' },
    { id: 'longword', label: '長字' },
    { id: 'aptitude', label: '適性半導體' },
    { id: 'interview', label: '面試' },
  ];
  function toggleSubject(id: FreeFilter['subjects'][number]) {
    const has = props.subjects.includes(id);
    const next = has ? props.subjects.filter((item) => item !== id) : [...props.subjects, id];
    props.onSubjects(next.length ? next : [id]);
  }
  function toggleSubtype(id: MathSubtype) {
    const has = props.subtypes.includes(id);
    props.onSubtypes(has ? props.subtypes.filter((item) => item !== id) : [...props.subtypes, id]);
  }
  return (
    <section className="card stack">
      <h2>自由練習</h2>
      <div className="chips">
        {options.map((item) => (
          <button key={item.id} type="button" className={props.subjects.includes(item.id) ? 'chip on' : 'chip'} onClick={() => toggleSubject(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {props.subjects.includes('math') ? (
        <div className="chips">
          {MATH_SUBTYPES.map((item) => (
            <button key={item.id} type="button" data-testid={`subtype-${item.id}`} className={props.subtypes.includes(item.id) ? 'chip on' : 'chip'} onClick={() => toggleSubtype(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="chips">
        {[5, 10, 20].map((n) => (
          <button key={n} type="button" className={props.count === n ? 'chip on' : 'chip'} onClick={() => props.onCount(n)}>
            {n} 題
          </button>
        ))}
      </div>
      <button className="btn-primary" type="button" data-testid="start-free" onClick={props.onStart}>
        開始練習
      </button>
      <button className="btn-ghost" type="button" onClick={props.onBack}>
        返回
      </button>
    </section>
  );
}

function Flashcards({ onBack, rate, vocabState }: { onBack: () => void; rate: (id: string, quality: number) => void; vocabState: Record<string, { familiarity: number; seen: boolean }> }) {
  const [filter, setFilter] = useState<CardFilter>('official');
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [speakNote, setSpeakNote] = useState('');
  const deck = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = vocabulary.filter((item) => {
      if (filter === 'official') return item.sourceType === 'official';
      if (filter === 'extra') return item.sourceType !== 'official' && item.category !== 'long_word';
      if (filter === 'long') return item.category === 'long_word' || item.isLongWord;
      const progress = vocabState[item.id];
      return progress?.seen && progress.familiarity < 60;
    });
    if (filter === 'weak' && list.length === 0) list = vocabulary.filter((item) => item.sourceType === 'official').slice(0, 40);
    if (q) list = list.filter((item) => item.word.toLowerCase().includes(q) || item.zh.includes(query.trim()));
    return list;
  }, [filter, query, vocabState]);
  const card = deck[index] ?? null;

  function grade(quality: number, item: VocabItem) {
    rate(item.id, quality);
    setFlipped(false);
    setIndex((value) => (deck.length ? (value + 1) % deck.length : 0));
  }

  return (
    <section className="card stack">
      <div className="split">
        <h2>單字閃卡</h2>
        <button className="btn-text" type="button" onClick={onBack}>返回</button>
      </div>
      <div className="chips">
        {([
          ['official', '官方 288 字'],
          ['extra', '題庫外'],
          ['long', '超長單字'],
          ['weak', '不熟單字'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={filter === id ? 'chip on' : 'chip'} onClick={() => { setFilter(id); setIndex(0); setFlipped(false); }}>
            {label}
          </button>
        ))}
      </div>
      <input className="field" value={query} placeholder="搜尋單字或中文" onChange={(event) => { setQuery(event.target.value); setIndex(0); }} />
      {filter === 'weak' && Object.values(vocabState).every((item) => !item.seen) ? <p className="muted">還沒有熟練度，先從官方單字開始標記。</p> : null}
      {card ? (
        <div className="stack">
          <button className="flash-card" type="button" onClick={() => setFlipped((value) => !value)}>
            <SourceBadge source={card.sourceType} />
            {flipped ? (
              <>
                <strong className="break-anywhere">{card.zh}</strong>
                <span className="muted">{card.pos} · {CATEGORY_LABEL[card.category] || card.category}</span>
                <span className="break-anywhere">{card.exampleZh}</span>
              </>
            ) : (
              <>
                <strong className="word-xl break-anywhere">{card.word}</strong>
                <span className="muted">{card.pos}{card.chunks ? ` · ${card.chunks}` : ''}</span>
                <span className="muted">點一下看中文</span>
              </>
            )}
          </button>
          <div className="split">
            <button className="btn-ghost" type="button" onClick={() => setSpeakNote(speakEnglish(card.word) ? '播放美式發音' : '這台裝置無法朗讀')}>
              發音
            </button>
            <span className="muted">{Math.min(index + 1, deck.length)} / {deck.length}</span>
          </div>
          {speakNote ? <p className="muted">{speakNote}</p> : null}
          <div className="grade-row">
            <button type="button" className="btn-warn" onClick={() => grade(1, card)}>不熟</button>
            <button type="button" className="btn-ghost" onClick={() => grade(3, card)}>普通</button>
            <button type="button" className="btn-primary slim" onClick={() => grade(5, card)}>記得</button>
          </div>
          <p className="muted tiny">熟悉度 {vocabState[card.id]?.familiarity ?? 0}</p>
        </div>
      ) : (
        <p>這個篩選沒有單字。</p>
      )}
    </section>
  );
}
