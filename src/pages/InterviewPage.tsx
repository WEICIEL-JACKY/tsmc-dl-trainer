import { useMemo, useRef, useState } from 'react';
import { Disclaimer, SourceBadge } from '../components/ui';
import { interviewQuestions } from '../data/dataset';
import { DIMENSIONS, evaluateInterview, type InterviewEvaluation } from '../engine/interviewCoach';
import { selectInterview } from '../engine/adaptive';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { useStore } from '../state/Store';
import type { InterviewQuestion } from '../types';

export function InterviewPage() {
  const { state, coach, saveTranscript } = useStore();
  const [role, setRole] = useState<'all' | 'supervisor' | 'hr'>('all');
  const [active, setActive] = useState<InterviewQuestion | null>(null);
  const ranked = useMemo(() => selectInterview(interviewQuestions, state, interviewQuestions.length), [state]);
  const list = ranked.filter((item) => role === 'all' || item.role === role);

  return (
    <div className="stack">
      {active ? (
        <Coach
          question={active}
          onClose={(turns) => {
            if (turns.length) {
              saveTranscript({ questionId: active.id, role: active.role, topic: active.topic, turns, at: Date.now() });
            }
            setActive(null);
          }}
          onScore={(evaluation, countPractice) => coach(active.id, evaluation, countPractice)}
        />
      ) : (
        <>
          <section className="card stack">
            <h1>面試教練</h1>
            <p className="muted">模擬高雄 F22／台南廠製造主管與 HR。可以打字，也可以用中文語音。評分在手機裡完成，不需要 API 金鑰。</p>
            <div className="chips">
              {([['all', '全部'], ['supervisor', '主管'], ['hr', 'HR']] as const).map(([id, label]) => (
                <button key={id} type="button" className={role === id ? 'chip on' : 'chip'} onClick={() => setRole(id)}>{label}</button>
              ))}
            </div>
          </section>
          <div className="stack">
            {list.map((item) => {
              const progress = state.interviews[item.id];
              return (
                <button key={item.id} className="mode-card" type="button" onClick={() => setActive(item)}>
                  <span className="split">
                    <SourceBadge source={item.sourceType} />
                    <small>{progress ? `最近 ${progress.lastOverall.toFixed(1)}` : '尚未練習'}</small>
                  </span>
                  <b>{item.role === 'hr' ? 'HR' : '主管'} · {item.topic}</b>
                  <span className="break-anywhere">{item.question}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <Disclaimer />
    </div>
  );
}

function Coach({
  question,
  onClose,
  onScore,
}: {
  question: InterviewQuestion;
  onClose: (turns: { prompt: string; answer: string }[]) => void;
  onScore: (evaluation: InterviewEvaluation, countPractice: boolean) => void;
}) {
  const voice = useVoiceInput();
  const [step, setStep] = useState(0);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<'ask' | 'review'>('ask');
  const [evaluation, setEvaluation] = useState<InterviewEvaluation | null>(null);
  const turns = useRef<{ prompt: string; answer: string }[]>([]);
  const base = useRef('');
  const prompt = step === 0 ? question.question : followUps[step - 1] || question.question;

  function submit() {
    const text = draft.trim();
    if (!text) return;
    const result = evaluateInterview(question, text);
    if (step === 0) setFollowUps(result.followUps);
    onScore(result, step === 0);
    turns.current.push({ prompt, answer: text });
    setEvaluation(result);
    setPhase('review');
    voice.stop();
  }

  function next() {
    const upcoming = step + 1;
    if (upcoming > followUps.length) {
      onClose(turns.current);
      return;
    }
    setStep(upcoming);
    setDraft('');
    setEvaluation(null);
    setPhase('ask');
  }

  return (
    <section className="card stack" data-testid="interview-coach">
      <div className="split">
        <SourceBadge source={question.sourceType} />
        <button className="btn-text" type="button" onClick={() => onClose(turns.current)}>離開</button>
      </div>
      <p className="eyebrow">{question.role === 'hr' ? 'HR' : '製造主管'} · {question.topic} · {step === 0 ? '主題目' : `追問 ${step}/${followUps.length}`}</p>
      <h1 className="q-title break-anywhere">{prompt}</h1>
      {phase === 'ask' ? (
        <>
          <textarea className="field area" value={draft} placeholder="用自己的話說，不要背範本。" onChange={(event) => setDraft(event.target.value)} />
          {voice.supported ? (
            <button className={voice.listening ? 'btn-warn' : 'btn-ghost'} type="button" onClick={() => (voice.listening ? voice.stop() : (base.current = draft, voice.start((spoken) => setDraft(`${base.current}${spoken}`))))}>
              {voice.listening ? '停止語音' : '語音輸入（中文）'}
            </button>
          ) : (
            <p className="muted">這個瀏覽器不支援中文語音輸入（LINE 內建瀏覽器常會這樣）。請直接打字，不影響評分。</p>
          )}
          <button className="btn-primary" type="button" onClick={submit}>送出回答</button>
        </>
      ) : evaluation ? (
        <EvaluationCard evaluation={evaluation} done={step + 1 > followUps.length} onNext={next} />
      ) : null}
      <details>
        <summary>這題主管在聽什麼</summary>
        <p>{question.evaluatorFocus}</p>
        <p className="muted break-anywhere">{question.sourceNote}</p>
      </details>
    </section>
  );
}

function EvaluationCard({ evaluation, done, onNext }: { evaluation: InterviewEvaluation; done: boolean; onNext: () => void }) {
  return (
    <div className="stack">
      <p className="score-inline">總分 {evaluation.overall} / 10</p>
      <p>{evaluation.summary}</p>
      <div className="stack tight">
        {evaluation.dimensions.map((dim) => (
          <div key={dim.id}>
            <div className="split"><span>{dim.label}</span><b>{dim.score}</b></div>
            <svg viewBox="0 0 100 6" className="meter-svg" aria-hidden="true">
              <rect width="100" height="6" rx="3" className="meter-track" />
              <rect width={dim.score * 10} height="6" rx="3" fill="#0d9488" />
            </svg>
            <p className="muted tiny">{dim.comment}</p>
          </div>
        ))}
      </div>
      {evaluation.flags.length ? (
        <div className="callout bad">
          <b>要注意</b>
          {evaluation.flags.map((flag) => (
            <p key={flag.id}><b>{flag.label}。</b>{flag.detail}</p>
          ))}
        </div>
      ) : null}
      {evaluation.strengths.length ? (
        <div className="callout good">
          <b>轉得過去的強項</b>
          {evaluation.strengths.map((item) => (
            <p key={item.id}><b>{item.label}。</b>{item.detail}</p>
          ))}
        </div>
      ) : null}
      <div>
        <b>可以怎麼改</b>
        <ul className="plan-list">{evaluation.suggestions.map((line) => <li key={line}>{line}</li>)}</ul>
      </div>
      <div className="template-box">
        <p className="template-note">{evaluation.templateNote}</p>
        <p className="muted tiny">這個範本只示範結構和語氣。裡面的事實都要換成你自己的經歷，系統不會替你編故事。</p>
        <p className="prewrap">{evaluation.template}</p>
      </div>
      <p className="muted tiny">九個面向：{DIMENSIONS.map((item) => item.label).join('、')}</p>
      <button className="btn-primary" type="button" onClick={onNext}>{done ? '完成本題' : '回答追問'}</button>
    </div>
  );
}
