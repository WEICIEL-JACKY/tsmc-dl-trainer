import { useEffect, useRef, useState } from 'react';
import { DataChart } from '../components/Charts';
import { Disclaimer, SourceBadge } from '../components/ui';
import { getInterview } from '../data/dataset';
import { spellingMatches } from '../engine/adaptive';
import { evaluateInterview } from '../engine/interviewCoach';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { useStore } from '../state/Store';
import type { SessionAnswer, SessionMode, SessionQuestion, Subject } from '../types';

function deferred(mode: SessionMode, subject: Subject): boolean {
  if (subject === 'longword' || subject === 'interview') return false;
  return mode === 'timed' || mode === 'fullmock';
}

export function SessionPage() {
  const { state, patchSession, commitAnswer, stageAnswer, finish, setSpellMode, abandon } = useStore();
  const session = state.activeSession;
  const [now, setNow] = useState(() => Date.now());
  const [draft, setDraft] = useState('');
  const timedOut = useRef(false);
  const voice = useVoiceInput();
  const voiceBase = useRef('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    setDraft('');
    voice.stop();
  }, [session?.index, session?.id]);

  useEffect(() => {
    if (!session?.deadlineAt || timedOut.current) return;
    if (now < session.deadlineAt) return;
    timedOut.current = true;
    finish('timeout');
  }, [now, session?.deadlineAt, finish]);

  useEffect(() => {
    if (!session) return;
    const question = session.questions[session.index];
    if (!question || question.subject !== 'longword' || session.answers[session.index] || session.memoryUnlockAt) return;
    const unlock = Date.now() + (question.memorizeMs || 6000);
    patchSession((current) => (current.memoryUnlockAt ? current : { ...current, memoryUnlockAt: unlock }));
  }, [session?.id, session?.index, session?.memoryUnlockAt, session?.answers, patchSession]);

  if (!session) {
    return (
      <section className="card stack">
        <h1>目前沒有進行中的練習</h1>
        <button className="btn-primary" type="button" onClick={() => (location.hash = '#/')}>回今日特訓</button>
      </section>
    );
  }

  const question = session.questions[session.index];
  if (!question) {
    return (
      <section className="card stack">
        <h1>這份練習沒有題目</h1>
        <button className="btn-primary" type="button" onClick={() => { abandon(); location.hash = '#/practice'; }}>返回專練</button>
      </section>
    );
  }
  const live = session;
  const answer = live.answers[live.index];
  const hold = deferred(session.mode, question.subject);
  const locked = !hold && Boolean(answer);
  const remain = session.deadlineAt ? Math.max(0, session.deadlineAt - now) : null;
  const memorizing = question.subject === 'longword' && !answer && (session.memoryUnlockAt ?? Infinity) > now;

  function elapsed() {
    return (live.dwellMs[live.index] || 0) + (Date.now() - live.focusAt);
  }

  function move(next: number) {
    const delta = Date.now() - live.focusAt;
    patchSession((current) => {
      const dwellMs = [...current.dwellMs];
      dwellMs[current.index] = (dwellMs[current.index] || 0) + Math.max(0, delta);
      return { ...current, dwellMs, index: Math.max(0, Math.min(current.questions.length - 1, next)), focusAt: Date.now(), memoryUnlockAt: undefined };
    });
  }

  function errorTag(q: SessionQuestion, correct: boolean, blank = false): string | undefined {
    if (correct) return undefined;
    if (blank) return 'blank';
    if (q.subject === 'math' && q.subtype) return `math:${q.subtype}`;
    if (q.subject === 'english') return `vocab:${q.direction || 'en2zh'}`;
    if (q.subject === 'longword') return 'spelling';
    if (q.subject === 'aptitude') return `concept:${q.keyConcept || '觀念'}`;
    return undefined;
  }

  function pack(q: SessionQuestion, correct: boolean, extra: Partial<SessionAnswer> = {}): SessionAnswer {
    return {
      questionId: q.bankId,
      subject: q.subject,
      subtype: q.subtype,
      correct,
      ms: elapsed(),
      sourceType: q.sourceType,
      errorTag: errorTag(q, correct),
      ...extra,
    };
  }

  function choose(index: number) {
    if (!question.options) return;
    const correct = index === question.answerIndex;
    const next = pack(question, correct, { selectedIndex: index });
    if (hold) stageAnswer(live.index, next);
    else if (!answer) commitAnswer(live.index, next);
  }

  function submitSpelling() {
    if (answer) return;
    const correct = spellingMatches(draft, question.accept || [question.longWord || '']);
    commitAnswer(live.index, pack(question, correct, { typed: draft }));
  }

  function submitInterview() {
    if (answer || !draft.trim()) return;
    const interview = getInterview(question.interviewId || question.bankId);
    const evaluation = interview ? evaluateInterview(interview, draft.trim()) : null;
    const overall = evaluation?.overall ?? 0;
    commitAnswer(
      live.index,
      pack(question, overall >= 6, {
        typed: draft.trim(),
        interviewOverall: overall,
        interviewDims: evaluation?.dimensions.map((item) => item.score),
      }),
    );
  }

  function submitExam(fill: 'blank' | 'timeout' = 'blank') {
    const delta = Date.now() - live.focusAt;
    patchSession((current) => {
      const dwellMs = [...current.dwellMs];
      dwellMs[current.index] = (dwellMs[current.index] || 0) + Math.max(0, delta);
      const answers = current.answers.map((item, index) => (item && !item.committed ? { ...item, ms: Math.max(item.ms, dwellMs[index] || 0) } : item));
      return { ...current, dwellMs, answers, focusAt: Date.now() };
    });
    finish(fill);
  }

  const letters = ['A', 'B', 'C', 'D', 'E'];
  const countdown = memorizing ? Math.max(1, Math.ceil(((session.memoryUnlockAt || now) - now) / 1000)) : 0;

  return (
    <div className="stack" data-testid="session">
      {remain !== null ? (
        <div className={remain < 60000 ? 'timer danger' : 'timer'} data-testid="timer">
          剩餘 {String(Math.floor(remain / 60000)).padStart(2, '0')}:{String(Math.floor((remain % 60000) / 1000)).padStart(2, '0')}
        </div>
      ) : null}
      <div className="split">
        <p className="muted">第 {session.index + 1} / {session.questions.length} 題</p>
        <button className="btn-text" type="button" onClick={() => (location.hash = session.mode === 'daily' ? '#/' : '#/practice')}>離開</button>
      </div>
      {(session.mode === 'timed' || session.mode === 'fullmock') ? (
        <div className="jump-grid" data-testid="jump-grid">
          {session.questions.map((item, index) => (
            <button key={item.uid} type="button" className={index === session.index ? 'jump on' : session.answers[index] ? 'jump done' : 'jump'} onClick={() => move(index)}>
              {index + 1}
            </button>
          ))}
        </div>
      ) : null}
      <article className="card stack" data-testid="question-card">
        <div className="split">
          <SourceBadge source={question.sourceType} />
          {question.hint ? <span className="pill">{question.hint}</span> : null}
        </div>
        {question.subject === 'longword' && memorizing ? (
          <div className="memory-box">
            <p className="eyebrow">先看 {Math.round((question.memorizeMs || 6000) / 1000)} 秒，等一下要默寫</p>
            <p className="memory-word break-anywhere">{question.longWord}</p>
            {question.chunks ? <p className="muted">{question.chunks}</p> : null}
            <p className="countdown">{countdown}</p>
            <button className="btn-ghost" type="button" onClick={() => patchSession((current) => ({ ...current, memoryUnlockAt: Date.now() }))}>我記住了</button>
          </div>
        ) : (
          <>
            <h1 className="q-title break-anywhere">{question.subject === 'longword' ? `請拼出：${question.hint}` : question.prompt}</h1>
            {question.chartData ? <DataChart data={question.chartData} /> : null}
            {question.subject === 'longword' ? (
              <div className="stack">
                <div className="chips">
                  <button type="button" className={state.spellMode === 'type' ? 'chip on' : 'chip'} onClick={() => setSpellMode('type')}>拼寫模式</button>
                  <button type="button" className={state.spellMode === 'choice' ? 'chip on' : 'chip'} onClick={() => setSpellMode('choice')}>精準選字模式</button>
                </div>
                {state.spellMode === 'type' ? (
                  <>
                    <input className="field spell" value={draft} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" lang="en" placeholder="輸入完整拼法" onChange={(event) => setDraft(event.target.value)} disabled={locked} />
                    {locked ? null : <button className="btn-primary" type="button" onClick={submitSpelling}>送出拼法</button>}
                  </>
                ) : (
                  <div className="stack tight">
                    {question.options?.map((option, index) => (
                      <button key={option} type="button" className={optionClass(index, question, answer, locked || Boolean(answer))} disabled={locked} onClick={() => choose(index)}>
                        <b>{letters[index]}</b><span className="break-anywhere">{option}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : question.subject === 'interview' ? (
              <div className="stack">
                {answer ? null : (
                  <>
                    <textarea className="field area" value={draft} placeholder="用自己的話回答" onChange={(event) => setDraft(event.target.value)} />
                    {voice.supported ? (
                      <button className={voice.listening ? 'btn-warn' : 'btn-ghost'} type="button" onClick={() => (voice.listening ? voice.stop() : (voiceBase.current = draft, voice.start((spoken) => setDraft(`${voiceBase.current}${spoken}`))))}>
                        {voice.listening ? '停止語音' : '語音輸入（中文）'}
                      </button>
                    ) : <p className="muted">這個瀏覽器不支援語音輸入，請改用打字。</p>}
                    <button className="btn-primary" type="button" onClick={submitInterview}>送出回答</button>
                  </>
                )}
                {answer ? <InterviewMini question={question} answer={answer} /> : null}
              </div>
            ) : (
              <div className="stack tight">
                {question.options?.map((option, index) => (
                  <button key={`${question.uid}-${option}`} type="button" data-testid="option" className={optionClass(index, question, answer, locked)} disabled={locked} onClick={() => choose(index)}>
                    <b>{letters[index]}</b><span className="break-anywhere">{option}</span>
                  </button>
                ))}
              </div>
            )}
            {locked && question.explanation ? <p className="explain" data-testid="explanation">{question.explanation}</p> : null}
            {locked && question.subject === 'longword' ? <p className="explain">正確拼法：{question.longWord}</p> : null}
          </>
        )}
        <details>
          <summary>查看出處</summary>
          <p className="muted break-anywhere">{question.sourceNote}</p>
        </details>
      </article>
      <div className="stack">
        {!hold && locked && session.index < session.questions.length - 1 ? (
          <button className="btn-primary" type="button" onClick={() => move(session.index + 1)}>下一題</button>
        ) : null}
        {!hold && locked && session.index === session.questions.length - 1 ? (
          <button className="btn-primary" type="button" data-testid="finish-session" onClick={() => finish()}>看分析</button>
        ) : null}
        {hold ? (
          <button className="btn-primary" type="button" onClick={() => (session.index < session.questions.length - 1 ? move(session.index + 1) : submitExam('blank'))}>
            {session.index < session.questions.length - 1 ? '下一題' : '交卷並看分析'}
          </button>
        ) : null}
        {session.mode === 'timed' ? (
          <button className="btn-ghost" type="button" onClick={() => submitExam('blank')}>提前交卷</button>
        ) : null}
      </div>
      <Disclaimer />
    </div>
  );
}

function optionClass(index: number, question: SessionQuestion, answer: SessionAnswer | null, locked: boolean): string {
  const picked = answer?.selectedIndex === index;
  if (!locked) return picked ? 'option picked' : 'option';
  if (index === question.answerIndex) return 'option correct';
  if (picked) return 'option wrong';
  return 'option';
}

function InterviewMini({ question, answer }: { question: SessionQuestion; answer: SessionAnswer }) {
  const interview = getInterview(question.interviewId || question.bankId);
  const evaluation = interview && answer.typed ? evaluateInterview(interview, answer.typed) : null;
  if (!evaluation) return <p>已送出。</p>;
  const weak = [...evaluation.dimensions].sort((a, b) => a.score - b.score).slice(0, 3);
  return (
    <div className="stack">
      <p className="score-inline">這題 {evaluation.overall} / 10</p>
      <p>{evaluation.summary}</p>
      <ul className="plain-list">{weak.map((item) => <li key={item.id}><span>{item.label}</span><span>{item.score}</span></li>)}</ul>
      <p className="template-note">{evaluation.templateNote}</p>
      <p className="muted">想被追問，請到「面試教練」把這題練完。</p>
    </div>
  );
}
