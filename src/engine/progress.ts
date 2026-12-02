import { dayKey, itemKey, READINESS_DISCLAIMER, SUBJECT_LABEL, SUBJECTS } from '../data/constants';
import { SUBTYPE_LABEL } from '../data/constants';
import { vocabulary } from '../data/dataset';
import { buildTomorrowPlan, computeSubtypeWeights, subtypeLabel } from './adaptive';
import { isYesterday, shiftDate, taipeiDate } from './dates';
import { applySm2, initialSm2, nextFamiliarity, qualityFromResult } from './sm2';
import type { InterviewEvaluation } from './interviewCoach';
import type {
  ActiveSession,
  AnalysisReport,
  AppState,
  ItemProgress,
  SectionScore,
  SessionAnswer,
  SessionQuestion,
  SessionSummary,
  SharePayload,
  Subject,
  SubtypeProgress,
  Tally,
  ThemeMode,
  VocabProgress,
} from '../types';

export function emptyTally(): Tally {
  return { correct: 0, total: 0, totalMs: 0, scoreSum: 0, scoreN: 0 };
}

export function createInitialState(now = Date.now()): AppState {
  return {
    version: 1,
    theme: 'dark',
    spellMode: 'type',
    createdAt: now,
    currentCycle: 1,
    currentDay: 1,
    streak: 0,
    lastActiveDate: '',
    practicedDates: [],
    days: {},
    vocab: {},
    items: {},
    subtypes: {},
    interviews: {},
    tallies: {
      english: emptyTally(),
      math: emptyTally(),
      longword: emptyTally(),
      aptitude: emptyTally(),
      interview: emptyTally(),
    },
    sessions: [],
    activeSession: null,
    lastAnalysis: null,
    transcripts: [],
  };
}

export function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object') return false;
  const state = value as AppState;
  return (
    state.version === 1 &&
    !!state.vocab &&
    !!state.items &&
    !!state.tallies &&
    !!state.tallies.english &&
    typeof state.currentDay === 'number' &&
    state.currentDay >= 1 &&
    state.currentDay <= 30 &&
    typeof state.currentCycle === 'number' &&
    state.currentCycle >= 1
  );
}

function blankVocab(now: number): VocabProgress {
  return { familiarity: 0, seen: false, correct: 0, wrong: 0, sm2: initialSm2(now) };
}

function blankItem(now: number): ItemProgress {
  return { correct: 0, wrong: 0, totalMs: 0, attempts: 0, sm2: initialSm2(now), errorTags: {} };
}

export function nextStreak(lastActiveDate: string, today: string, streak: number): number {
  if (lastActiveDate === today) return Math.max(streak, 1);
  if (isYesterday(lastActiveDate, today)) return streak + 1;
  return 1;
}

function bumpPractice(state: AppState, now: number): AppState {
  const today = taipeiDate(now);
  const streak = nextStreak(state.lastActiveDate, today, state.streak);
  const practicedDates = state.practicedDates.includes(today) ? state.practicedDates : [...state.practicedDates, today];
  return { ...state, streak, lastActiveDate: today, practicedDates };
}

function addTally(tally: Tally, correct: boolean, ms: number, score?: number): Tally {
  return {
    correct: tally.correct + (correct ? 1 : 0),
    total: tally.total + 1,
    totalMs: tally.totalMs + Math.max(0, ms),
    scoreSum: tally.scoreSum + (score ?? (correct ? 100 : 0)),
    scoreN: tally.scoreN + 1,
  };
}

export function applyCommittedAnswer(state: AppState, question: SessionQuestion, answer: SessionAnswer, now: number): AppState {
  const quality = qualityFromResult(answer.correct, answer.ms, answer.errorTag === 'timeout' || answer.errorTag === 'blank');
  let next: AppState = {
    ...state,
    tallies: { ...state.tallies, [answer.subject]: addTally(state.tallies[answer.subject], answer.correct, answer.ms, answer.subject === 'interview' ? (answer.interviewOverall ?? 0) * 10 : undefined) },
  };

  if (question.subject === 'english' || question.subject === 'longword') {
    const prev = next.vocab[question.bankId] ?? blankVocab(now);
    const vocab: VocabProgress = {
      ...prev,
      seen: true,
      correct: prev.correct + (answer.correct ? 1 : 0),
      wrong: prev.wrong + (answer.correct ? 0 : 1),
      familiarity: nextFamiliarity(prev.familiarity, quality),
      sm2: applySm2(prev.seen ? prev.sm2 : initialSm2(now), quality, now),
      lastWrongDirection: !answer.correct && question.direction ? question.direction : prev.lastWrongDirection,
    };
    next = { ...next, vocab: { ...next.vocab, [question.bankId]: vocab } };
  }

  if (question.subject === 'math' || question.subject === 'aptitude') {
    const key = itemKey(question.subject, question.bankId);
    const prev = next.items[key] ?? blankItem(now);
    const errorTags = { ...prev.errorTags };
    if (!answer.correct && answer.errorTag) errorTags[answer.errorTag] = (errorTags[answer.errorTag] ?? 0) + 1;
    const item: ItemProgress = {
      correct: prev.correct + (answer.correct ? 1 : 0),
      wrong: prev.wrong + (answer.correct ? 0 : 1),
      totalMs: prev.totalMs + Math.max(0, answer.ms),
      attempts: prev.attempts + 1,
      sm2: applySm2(prev.attempts ? prev.sm2 : initialSm2(now), quality, now),
      errorTags,
      lastCorrect: answer.correct,
      label: question.prompt.slice(0, 42),
    };
    next = { ...next, items: { ...next.items, [key]: item } };
  }

  if (question.subject === 'math' && question.subtype) {
    const prev = next.subtypes[question.subtype] ?? { correct: 0, wrong: 0, totalMs: 0, attempts: 0 };
    const subtype: SubtypeProgress = {
      correct: prev.correct + (answer.correct ? 1 : 0),
      wrong: prev.wrong + (answer.correct ? 0 : 1),
      totalMs: prev.totalMs + Math.max(0, answer.ms),
      attempts: prev.attempts + 1,
    };
    next = { ...next, subtypes: { ...next.subtypes, [question.subtype]: subtype } };
  }

  if (question.subject === 'interview' && answer.interviewDims && answer.interviewDims.length === 9) {
    const prev = next.interviews[question.bankId];
    const attempts = (prev?.attempts ?? 0) + 1;
    const dimensionAvg = answer.interviewDims.map((score, index) => {
      const old = prev?.dimensionAvg?.[index] ?? 0;
      const n = prev?.attempts ?? 0;
      return (old * n + score) / attempts;
    });
    const lowFlags = { ...(prev?.lowFlags ?? {}) };
    answer.interviewDims.forEach((score, index) => {
      if (score < 5) {
        const id = ['relevance', 'logic', 'motivation', 'stability', 'shift', 'sop', 'teamwork', 'exception', 'evidence'][index];
        lowFlags[id] = (lowFlags[id] ?? 0) + 1;
      }
    });
    next = {
      ...next,
      interviews: {
        ...next.interviews,
        [question.bankId]: {
          attempts,
          lastOverall: answer.interviewOverall ?? 0,
          bestOverall: Math.max(prev?.bestOverall ?? 0, answer.interviewOverall ?? 0),
          dimensionAvg,
          lowFlags,
        },
      },
    };
  }

  return next;
}

export function makeSession(
  partial: Pick<ActiveSession, 'mode' | 'questions' | 'cycle' | 'day'> & { timedMs?: number },
  now: number,
): ActiveSession {
  return {
    id: `ses-${now.toString(36)}-${partial.questions.length}`,
    mode: partial.mode,
    cycle: partial.cycle,
    day: partial.day,
    startedAt: now,
    deadlineAt: partial.timedMs ? now + partial.timedMs : undefined,
    questions: partial.questions,
    index: 0,
    answers: partial.questions.map(() => null),
    dwellMs: partial.questions.map(() => 0),
    focusAt: now,
  };
}

export function beginSession(state: AppState, session: ActiveSession, now: number): AppState {
  const days = { ...state.days };
  if (session.mode === 'daily' && session.day) {
    const key = dayKey(session.cycle, session.day);
    if (!days[key] || days[key].status !== 'completed') {
      days[key] = { cycle: session.cycle, day: session.day, status: 'in_progress', startedAt: now };
    }
  }
  return { ...state, activeSession: session, days };
}

function sectionScores(questions: SessionQuestion[], answers: (SessionAnswer | null)[]): SectionScore[] {
  const ids: Subject[] = ['english', 'math', 'longword', 'aptitude', 'interview'];
  const sections: SectionScore[] = [];
  for (const id of ids) {
    const pairs = questions.map((question, index) => ({ question, answer: answers[index] })).filter((pair) => pair.question.subject === id);
    if (!pairs.length) continue;
    if (id === 'interview') {
      const scored = pairs.filter((pair) => pair.answer);
      const avg = scored.length ? scored.reduce((sum, pair) => sum + (pair.answer?.interviewOverall ?? 0), 0) / scored.length : 0;
      const correct = scored.filter((pair) => (pair.answer?.interviewOverall ?? 0) >= 6).length;
      sections.push({ id, label: SUBJECT_LABEL[id], correct, total: pairs.length, score: Math.round(avg * 10) });
    } else {
      const correct = pairs.filter((pair) => pair.answer?.correct).length;
      sections.push({ id, label: SUBJECT_LABEL[id], correct, total: pairs.length, score: Math.round((correct / pairs.length) * 100) });
    }
  }
  return sections;
}

const SECTION_WEIGHT: Record<string, number> = { english: 0.34, math: 0.24, longword: 0.14, aptitude: 0.12, interview: 0.16 };

function overallFrom(sections: SectionScore[]): number {
  let weight = 0;
  let score = 0;
  for (const section of sections) {
    const w = SECTION_WEIGHT[section.id] ?? 0.1;
    weight += w;
    score += section.score * w;
  }
  if (!weight) return 0;
  return Math.round(score / weight);
}

function repeatMistakes(state: AppState, questions: SessionQuestion[], answers: (SessionAnswer | null)[]) {
  const rows: { id: string; label: string; count: number }[] = [];
  questions.forEach((question, index) => {
    const answer = answers[index];
    if (!answer || answer.correct) return;
    let count = 1;
    if (question.subject === 'english' || question.subject === 'longword') count = state.vocab[question.bankId]?.wrong ?? 1;
    else count = state.items[itemKey(question.subject, question.bankId)]?.wrong ?? 1;
    if (count >= 2) rows.push({ id: question.bankId, label: question.prompt.slice(0, 36), count });
  });
  const map = new Map<string, { id: string; label: string; count: number }>();
  for (const row of rows) {
    const prev = map.get(row.id);
    if (!prev || row.count > prev.count) map.set(row.id, row);
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 5);
}

export function buildAnalysis(state: AppState, session: ActiveSession, now: number): AnalysisReport {
  const sections = sectionScores(session.questions, session.answers);
  const written = session.questions
    .map((question, index) => ({ question, answer: session.answers[index] }))
    .filter((pair) => pair.question.subject === 'english' || pair.question.subject === 'math');
  const msList = written.map((pair) => pair.answer?.ms ?? 0).filter((ms) => ms > 0);
  const avgMs = msList.length ? Math.round(msList.reduce((a, b) => a + b, 0) / msList.length) : 0;
  const targetMs = written.length ? Math.round((20 * 60 * 1000) / written.length) : 0;
  let paceNote = '這份練習沒有計入英文與數學的配速。';
  if (written.length && avgMs) {
    const avgSec = Math.round(avgMs / 1000);
    const targetSec = Math.round(targetMs / 1000);
    paceNote =
      avgMs <= targetMs
        ? `英文與數學平均每題 ${avgSec} 秒，沒有慢過 20 分鐘模擬的目標（每題約 ${targetSec} 秒）。`
        : `英文與數學平均每題 ${avgSec} 秒，比 20 分鐘目標（每題約 ${targetSec} 秒）慢了 ${avgSec - targetSec} 秒。明日會多排你花比較久的數學細類。`;
  }
  const weights = computeSubtypeWeights(state.subtypes)
    .filter((item) => item.accuracy !== null)
    .sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1) || b.weight - a.weight);
  const weakSubtypes = (weights.length ? weights : computeSubtypeWeights(state.subtypes))
    .slice(0, 3)
    .map((item) => ({ id: item.id, label: item.label, accuracy: item.accuracy === null ? 0 : Math.round(item.accuracy * 100) }));
  const totalMs = session.answers.reduce((sum, answer) => sum + (answer?.ms ?? 0), 0);
  return {
    overall: overallFrom(sections),
    sections,
    avgMs,
    targetMs,
    paceNote,
    weakSubtypes,
    repeatMistakes: repeatMistakes(state, session.questions, session.answers),
    tomorrowPlan: buildTomorrowPlan(state, now),
    totalMs,
    mode: session.mode,
    finishedAt: now,
  };
}

export function fillBlanks(session: ActiveSession, reason: 'timeout' | 'blank'): ActiveSession {
  const answers = session.questions.map((question, index) => {
    if (session.answers[index]) return session.answers[index];
    return {
      questionId: question.bankId,
      subject: question.subject,
      subtype: question.subtype,
      correct: false,
      ms: session.dwellMs[index] || 0,
      errorTag: reason,
      sourceType: question.sourceType,
      interviewOverall: question.subject === 'interview' ? 0 : undefined,
      interviewDims: question.subject === 'interview' ? [0, 0, 0, 0, 0, 0, 0, 0, 0] : undefined,
      committed: false,
    } satisfies SessionAnswer;
  });
  return { ...session, answers };
}

export function finalizeSession(state: AppState, now: number, fill?: 'timeout' | 'blank'): AppState {
  if (!state.activeSession) return state;
  let session = fill ? fillBlanks(state.activeSession, fill) : state.activeSession;
  let next = state;
  session.questions.forEach((question, index) => {
    const answer = session.answers[index];
    if (!answer || answer.committed) return;
    next = applyCommittedAnswer(next, question, answer, now);
    const answers = [...session.answers];
    answers[index] = { ...answer, committed: true };
    session = { ...session, answers };
  });
  const analysis = buildAnalysis(next, session, now);
  next = bumpPractice(next, now);
  const summary: SessionSummary = {
    id: session.id,
    mode: session.mode,
    ts: now,
    date: taipeiDate(now),
    score: analysis.overall,
    durationMs: Math.max(0, now - session.startedAt),
  };
  const sessions = [...next.sessions, summary].slice(-180);
  const days = { ...next.days };
  let currentDay = next.currentDay;
  if (session.mode === 'daily' && session.day && session.day === next.currentDay) {
    days[dayKey(session.cycle, session.day)] = {
      cycle: session.cycle,
      day: session.day,
      status: 'completed',
      startedAt: session.startedAt,
      completedAt: now,
      score: analysis.overall,
      analysis,
    };
    if (currentDay < 30) currentDay += 1;
  }
  return { ...next, days, currentDay, sessions, activeSession: null, lastAnalysis: analysis };
}

export function applyInterviewPractice(state: AppState, questionId: string, evaluation: InterviewEvaluation, now: number, countPractice: boolean): AppState {
  const dims = evaluation.dimensions.map((dim) => dim.score);
  const answer: SessionAnswer = {
    questionId,
    subject: 'interview',
    correct: evaluation.overall >= 6,
    ms: 0,
    sourceType: 'simulated',
    interviewOverall: evaluation.overall,
    interviewDims: dims,
  };
  const faux: SessionQuestion = {
    uid: questionId,
    bankId: questionId,
    subject: 'interview',
    sourceType: 'community_recall',
    sourceNote: '',
    prompt: questionId,
  };
  let next = applyCommittedAnswer(state, faux, answer, now);
  if (evaluation.flags.length) {
    const prev = next.interviews[questionId];
    if (prev) {
      const lowFlags = { ...prev.lowFlags };
      for (const flag of evaluation.flags) lowFlags[flag.id] = (lowFlags[flag.id] ?? 0) + 1;
      next = { ...next, interviews: { ...next.interviews, [questionId]: { ...prev, lowFlags } } };
    }
  }
  if (!countPractice) return next;
  next = bumpPractice(next, now);
  const summary: SessionSummary = {
    id: `coach-${now.toString(36)}`,
    mode: 'interview',
    ts: now,
    date: taipeiDate(now),
    score: Math.round(evaluation.overall * 10),
    durationMs: 0,
  };
  return { ...next, sessions: [...next.sessions, summary].slice(-180) };
}

export function rateVocabCard(state: AppState, vocabId: string, quality: number, now: number): AppState {
  const prev = state.vocab[vocabId] ?? blankVocab(now);
  const progress: VocabProgress = {
    ...prev,
    seen: true,
    familiarity: nextFamiliarity(prev.familiarity, quality),
    sm2: applySm2(prev.seen ? prev.sm2 : initialSm2(now), quality, now),
    wrong: prev.wrong + (quality < 3 ? 1 : 0),
    correct: prev.correct + (quality >= 3 ? 1 : 0),
  };
  return { ...state, vocab: { ...state.vocab, [vocabId]: progress } };
}

export function startNextCycle(state: AppState): AppState {
  return { ...state, currentCycle: state.currentCycle + 1, currentDay: 1 };
}

export function accuracyOf(tally: Tally): number | null {
  if (!tally.total) return null;
  return tally.correct / tally.total;
}

export function radarValues(state: AppState): number[] {
  return SUBJECTS.map((subject) => {
    const tally = state.tallies[subject];
    if (!tally.scoreN) return 0;
    return Math.round(tally.scoreSum / tally.scoreN);
  });
}

export function readinessScore(state: AppState): { score: number; note: string } {
  const values = SUBJECTS.map((subject) => {
    const tally = state.tallies[subject];
    if (!tally.scoreN) return null;
    return tally.scoreSum / tally.scoreN;
  });
  const weights = [0.22, 0.22, 0.16, 0.15, 0.25];
  let acc = 0;
  let weight = 0;
  values.forEach((value, index) => {
    if (value === null) return;
    acc += value * weights[index];
    weight += weights[index];
  });
  if (!weight) return { score: 0, note: `還沒有練習紀錄。${READINESS_DISCLAIMER}` };
  const coverage = Math.min(1, state.practicedDates.length / 12);
  let score = Math.round((acc / weight) * 0.9 + coverage * 100 * 0.1);
  let note = READINESS_DISCLAIMER;
  if (values[4] === null) {
    score = Math.min(score, 60);
    note = `尚未累積面試練習，準備度先以筆試估算，上限 60。${READINESS_DISCLAIMER}`;
  }
  return { score: Math.max(0, Math.min(100, score)), note };
}

export function cycleCompletion(state: AppState): number {
  let done = 0;
  for (let day = 1; day <= 30; day++) {
    if (state.days[dayKey(state.currentCycle, day)]?.status === 'completed') done += 1;
  }
  return Math.round((done / 30) * 100);
}

export function isCycleComplete(state: AppState): boolean {
  return state.days[dayKey(state.currentCycle, 30)]?.status === 'completed';
}

export function trendPoints(state: AppState, days: number, now: number): { date: string; score: number | null }[] {
  const today = taipeiDate(now);
  const byDate = new Map<string, number[]>();
  for (const session of state.sessions) {
    const list = byDate.get(session.date) ?? [];
    list.push(session.score);
    byDate.set(session.date, list);
  }
  const points: { date: string; score: number | null }[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = shiftDate(today, -offset);
    const list = byDate.get(date);
    points.push({ date: date.slice(5), score: list ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null });
  }
  return points;
}

export function weakAndStrong(state: AppState): { weak: string[]; strong: string[] } {
  const weak: string[] = [];
  const strong: string[] = [];
  for (const subject of SUBJECTS) {
    const tally = state.tallies[subject];
    if (tally.total < 3) continue;
    const acc = tally.correct / tally.total;
    if (acc < 0.7) weak.push(`${SUBJECT_LABEL[subject]} ${Math.round(acc * 100)}%`);
    if (acc >= 0.85) strong.push(`${SUBJECT_LABEL[subject]} ${Math.round(acc * 100)}%`);
  }
  const weights = computeSubtypeWeights(state.subtypes).filter((item) => item.accuracy !== null && (state.subtypes[item.id]?.attempts ?? 0) >= 2);
  for (const item of [...weights].sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1)).slice(0, 2)) {
    if ((item.accuracy ?? 1) < 0.75) weak.push(`${item.label} ${Math.round((item.accuracy ?? 0) * 100)}%`);
  }
  for (const item of [...weights].sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0)).slice(0, 2)) {
    if ((item.accuracy ?? 0) >= 0.85) strong.push(`${item.label} ${Math.round((item.accuracy ?? 0) * 100)}%`);
  }
  return { weak: weak.slice(0, 5), strong: strong.slice(0, 5) };
}

export function topErrors(state: AppState): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  const add = (label: string, count: number) => counts.set(label, (counts.get(label) ?? 0) + count);
  for (const progress of Object.values(state.vocab)) {
    if (progress.wrong > 0) add('英文或長字答錯', progress.wrong);
  }
  for (const progress of Object.values(state.items)) {
    for (const [tag, count] of Object.entries(progress.errorTags)) add(errorLabel(tag), count);
  }
  for (const progress of Object.values(state.interviews)) {
    for (const [tag, count] of Object.entries(progress.lowFlags)) add(flagLabel(tag), count);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
}

function errorLabel(tag: string): string {
  if (tag.startsWith('math:')) return subtypeLabel(tag.slice(5));
  if (tag.startsWith('concept:')) return tag.slice(8);
  if (tag.startsWith('vocab:')) return tag.endsWith('zh2en') ? '中翻英' : '英翻中';
  if (tag === 'spelling') return '長字拼寫';
  if (tag === 'timeout') return '逾時未答';
  if (tag === 'blank') return '未作答';
  return tag;
}

function flagLabel(id: string): string {
  const map: Record<string, string> = {
    badmouth: '面試抱怨前雇主',
    shift_hesitation: '輪班意願猶豫',
    vague: '面試回答太空',
    salary: '過度強調薪資',
    leave_soon: '穩定性不足',
    refuse_sop: 'SOP 觀念薄弱',
    invented_fab: '廠務經歷風險',
    relevance: '切題度不足',
    logic: '邏輯表達不足',
    motivation: '轉職動機不足',
    stability: '穩定性不足',
    shift: '輪班意願不足',
    sop: 'SOP 觀念不足',
    teamwork: '團隊合作不足',
    exception: '異常處理不足',
    evidence: '缺乏真實案例',
  };
  return map[id] || id;
}

export function buildSharePayload(state: AppState, now: number): SharePayload {
  const ready = readinessScore(state);
  const areas = weakAndStrong(state);
  return {
    type: 'tsmc-share',
    v: 1,
    at: now,
    cycle: state.currentCycle,
    day: isCycleComplete(state) ? 30 : state.currentDay,
    streak: state.streak,
    practicedDays: state.practicedDates.length,
    cycleCompletion: cycleCompletion(state),
    subjects: SUBJECTS.map((id) => ({
      id,
      label: SUBJECT_LABEL[id],
      accuracy: state.tallies[id].total ? Math.round((state.tallies[id].correct / state.tallies[id].total) * 100) : null,
    })),
    radar: radarValues(state),
    radarLabels: SUBJECTS.map((id) => SUBJECT_LABEL[id]),
    trend7: trendPoints(state, 7, now),
    weak: areas.weak,
    strong: areas.strong,
    readiness: ready.score,
    readinessNote: READINESS_DISCLAIMER,
    math: computeSubtypeWeights(state.subtypes).map((item) => ({
      id: item.id,
      label: item.label || SUBTYPE_LABEL[item.id],
      accuracy: item.accuracy === null ? null : Math.round(item.accuracy * 100),
    })),
    tomorrow: buildTomorrowPlan(state, now),
  };
}

export function isSharePayload(value: unknown): value is SharePayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as SharePayload;
  return payload.type === 'tsmc-share' && payload.v === 1 && Array.isArray(payload.radar) && typeof payload.readiness === 'number';
}

export function setTheme(state: AppState, theme: ThemeMode): AppState {
  return { ...state, theme };
}

export function vocabSeenCount(state: AppState): number {
  return Object.values(state.vocab).filter((item) => item.seen).length;
}

export function familiarCount(state: AppState): number {
  return vocabulary.filter((item) => (state.vocab[item.id]?.familiarity ?? 0) >= 80).length;
}

