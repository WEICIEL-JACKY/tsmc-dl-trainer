import { itemKey, MATH_SUBTYPES, SUBTYPE_LABEL } from '../data/constants';
import { aptitudeQuestions, dynamicRules, interviewQuestions, staticMath, vocabulary } from '../data/dataset';
import { generateStable, hashSeed, mulberry32 } from './mathEngine';
import type {
  AppState,
  AptitudeQuestion,
  ChartData,
  InterviewQuestion,
  MathSubtype,
  SessionMode,
  SessionQuestion,
  SourceType,
  StaticMathQuestion,
  SubtypeProgress,
  VocabDirection,
  VocabItem,
  VocabProgress,
} from '../types';

export interface SubtypeWeight {
  id: MathSubtype;
  label: string;
  weight: number;
  accuracy: number | null;
  avgMs: number | null;
}

export function computeSubtypeWeights(subtypes: Record<string, SubtypeProgress | undefined>): SubtypeWeight[] {
  return MATH_SUBTYPES.map((meta) => {
    const stat = subtypes[meta.id];
    if (!stat || stat.attempts <= 0) {
      return { id: meta.id, label: meta.label, weight: 1.4, accuracy: null, avgMs: null };
    }
    const accuracy = stat.correct / stat.attempts;
    const avgMs = stat.totalMs / stat.attempts;
    const slow = Math.min(1.6, avgMs / 45000);
    const weight = (1 - accuracy) * 3 + slow * 0.8 + 0.25;
    return { id: meta.id, label: meta.label, weight, accuracy, avgMs };
  });
}

/**
 * Deterministic Hamilton allocation.
 * Similar weights rotate which subtype is left out.
 * A clearly weak subtype receives more slots than a strong one, capped at 2 (or 3 when asking for more than 8).
 */
export function allocateSubtypeSlots(weights: SubtypeWeight[], count: number, dayIndex: number): MathSubtype[] {
  const cap = weights.length <= 2 ? count : count <= 8 ? 2 : 3;
  const total = weights.reduce((sum, item) => sum + item.weight, 0) || 1;
  const rows = weights.map((item, index) => {
    const raw = (item.weight / total) * count;
    const base = Math.min(cap, Math.floor(raw));
    return { id: item.id, index, base, frac: raw - Math.floor(raw), weight: item.weight };
  });
  let used = rows.reduce((sum, row) => sum + row.base, 0);
  const order = [...rows].sort((a, b) => {
    if (b.frac !== a.frac) return b.frac - a.frac;
    if (b.weight !== a.weight) return b.weight - a.weight;
    const ar = (a.index + dayIndex) % weights.length;
    const br = (b.index + dayIndex) % weights.length;
    return ar - br;
  });
  let guard = 0;
  while (used < count && guard < 20) {
    let added = false;
    for (const row of order) {
      if (used >= count) break;
      if (row.base >= cap) continue;
      row.base += 1;
      used += 1;
      added = true;
    }
    if (!added) break;
    guard += 1;
  }
  const left = rows.map((row) => ({ id: row.id, n: row.base }));
  const out: MathSubtype[] = [];
  while (out.length < count) {
    let progressed = false;
    for (const row of left) {
      if (out.length >= count) break;
      if (row.n > 0) {
        out.push(row.id);
        row.n -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return out;
}

function shuffle<T>(items: T[], rnd: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function compareVocab(a: VocabItem, b: VocabItem, vocab: Record<string, VocabProgress>): number {
  const pa = vocab[a.id];
  const pb = vocab[b.id];
  const fa = pa?.familiarity ?? 0;
  const fb = pb?.familiarity ?? 0;
  if (fa !== fb) return fa - fb;
  const wa = (pa?.wrong ?? 0) - (pa?.correct ?? 0);
  const wb = (pb?.wrong ?? 0) - (pb?.correct ?? 0);
  if (wa !== wb) return wb - wa;
  const la = a.word.replace(/\s/g, '').length;
  const lb = b.word.replace(/\s/g, '').length;
  if (la !== lb) return la - lb;
  const oa = a.officialNo ?? 9999;
  const ob = b.officialNo ?? 9999;
  if (oa !== ob) return oa - ob;
  return a.id.localeCompare(b.id);
}

function isMistakeVocab(progress: VocabProgress | undefined, now: number): boolean {
  if (!progress?.seen) return false;
  if (progress.wrong > progress.correct) return true;
  return progress.sm2.nextReviewAt <= now && progress.familiarity < 50 && progress.wrong > 0;
}

function isDueReview(progress: VocabProgress | undefined, now: number): boolean {
  if (!progress?.seen || isMistakeVocab(progress, now)) return false;
  return progress.sm2.nextReviewAt <= now;
}

export function selectDailyVocab(list: VocabItem[], state: AppState, now: number, count: number): VocabItem[] {
  const pool = list.filter((item) => item.category !== 'long_word');
  const sorted = [...pool].sort((a, b) => compareVocab(a, b, state.vocab));
  const used = new Set<string>();
  const take = (pred: (item: VocabItem) => boolean, limit: number) => {
    const picked: VocabItem[] = [];
    for (const item of sorted) {
      if (picked.length >= limit || used.size >= count) break;
      if (used.has(item.id) || !pred(item)) continue;
      used.add(item.id);
      picked.push(item);
    }
    return picked;
  };
  const official = (item: VocabItem) => item.sourceType === 'official';
  const extra = (item: VocabItem) => item.sourceType !== 'official';
  const mistakes = take((item) => isMistakeVocab(state.vocab[item.id], now), Math.min(6, count));
  const extras = take((item) => extra(item) && (!state.vocab[item.id]?.seen || isMistakeVocab(state.vocab[item.id], now) || isDueReview(state.vocab[item.id], now) || (state.vocab[item.id]?.familiarity ?? 0) < 80), Math.min(4, count - used.size));
  const due = take((item) => isDueReview(state.vocab[item.id], now), Math.min(4, count - used.size));
  const unseenOfficial = take((item) => official(item) && !state.vocab[item.id]?.seen, count - used.size);
  const filler = take(() => true, count - used.size);
  return [...mistakes, ...extras, ...due, ...unseenOfficial, ...filler].slice(0, count);
}

export function selectLongWords(list: VocabItem[], state: AppState, now: number, count: number): VocabItem[] {
  const pool = list.filter((item) => item.category === 'long_word' || item.isLongWord);
  return [...pool]
    .sort((a, b) => {
      const score = (item: VocabItem) => {
        const progress = state.vocab[item.id];
        let value = 100 - (progress?.familiarity ?? 0);
        if (!progress?.seen) value += 500;
        if (progress && progress.sm2.nextReviewAt <= now && progress.wrong > 0) value += 800;
        if ((progress?.familiarity ?? 0) < 50) value += 200;
        if (item.category === 'long_word') value += 120;
        return value;
      };
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
      return compareVocab(a, b, state.vocab);
    })
    .slice(0, count);
}

export function selectInterview(list: InterviewQuestion[], state: AppState, count: number): InterviewQuestion[] {
  const sorted = [...list].sort((a, b) => {
    const sa = interviewNeed(state, a.id);
    const sb = interviewNeed(state, b.id);
    if (sb !== sa) return sb - sa;
    return a.id.localeCompare(b.id);
  });
  const picked: InterviewQuestion[] = [];
  const take = (pred: (q: InterviewQuestion) => boolean) => {
    const found = sorted.find((item) => !picked.includes(item) && pred(item));
    if (found) picked.push(found);
  };
  if (count >= 2) {
    take((item) => item.role === 'supervisor');
    take((item) => item.role === 'hr');
  }
  for (const item of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, count);
}

function interviewNeed(state: AppState, id: string): number {
  const progress = state.interviews[id];
  if (!progress || progress.attempts <= 0) return 1000;
  return (10 - progress.lastOverall) * 50 + Math.max(0, 8 - progress.attempts);
}

export function selectAptitude(list: AptitudeQuestion[], state: AppState, count: number, now: number): AptitudeQuestion[] {
  const rank = (item: AptitudeQuestion) => {
    const progress = state.items[itemKey('aptitude', item.id)];
    if (!progress || progress.attempts <= 0) return 1000;
    const accuracy = progress.correct / progress.attempts;
    const due = progress.sm2.nextReviewAt <= now && progress.wrong > 0 ? 300 : 0;
    return due + (1 - accuracy) * 200 + progress.wrong * 10;
  };
  const sorted = [...list].sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id));
  const picked: AptitudeQuestion[] = [];
  const take = (category: string) => {
    const found = sorted.find((item) => !picked.includes(item) && item.category === category);
    if (found) picked.push(found);
  };
  if (count >= 2) {
    const aptNeed = sorted.filter((item) => item.category === 'aptitude').reduce((m, item) => Math.max(m, rank(item)), 0);
    const semiNeed = sorted.filter((item) => item.category === 'semiconductor').reduce((m, item) => Math.max(m, rank(item)), 0);
    if (semiNeed >= aptNeed) {
      take('semiconductor');
      take('aptitude');
    } else {
      take('aptitude');
      take('semiconductor');
    }
  }
  for (const item of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, count);
}

function distractorTexts(correct: string, pool: string[], seed: number): string[] {
  const unique = pool.filter((item) => item && item !== correct);
  const rnd = mulberry32(seed);
  const order = shuffle(unique, rnd);
  const picked: string[] = [];
  for (const item of order) {
    if (picked.length >= 3) break;
    if (!picked.includes(item)) picked.push(item);
  }
  let n = 1;
  while (picked.length < 3) {
    const filler = `（其他解釋 ${n}）`;
    if (filler !== correct) picked.push(filler);
    n += 1;
  }
  return picked;
}

export function buildEnglishQuestion(item: VocabItem, pool: VocabItem[], direction: VocabDirection, salt: number): SessionQuestion {
  const correct = direction === 'en2zh' ? item.zh : item.word;
  const same = pool.filter((other) => other.id !== item.id && other.category === item.category);
  const rest = pool.filter((other) => other.id !== item.id && other.category !== item.category && other.category !== 'long_word');
  const texts = [...same, ...rest].map((other) => (direction === 'en2zh' ? other.zh : other.word));
  const options = shuffle([correct, ...distractorTexts(correct, texts, hashSeed(item.id, direction, salt, 'opt'))], mulberry32(hashSeed(item.id, direction, salt, 'shuffle')));
  return {
    uid: `english:${item.id}:${direction}:${salt}`,
    bankId: item.id,
    subject: 'english',
    sourceType: item.sourceType,
    sourceNote: item.sourceNote,
    prompt: direction === 'en2zh' ? `「${item.word}」的中文意思是？` : `「${item.zh}」的英文是？`,
    hint: item.pos,
    options,
    answerIndex: options.indexOf(correct),
    explanation: direction === 'en2zh' ? `${item.word}（${item.pos}）是「${item.zh}」。${item.exampleZh}` : `「${item.zh}」的英文是 ${item.word}。${item.exampleEn}`,
    direction,
  };
}

function misspell(word: string, variant: number): string {
  const chars = Array.from(word);
  const letterIdx = chars.map((ch, i) => (/[A-Za-z]/.test(ch) ? i : -1)).filter((i) => i >= 0);
  if (letterIdx.length < 4) return `${word}e`;
  const mode = variant % 4;
  if (mode === 0) {
    const pos = letterIdx[1 + (variant % (letterIdx.length - 2))];
    const next = letterIdx[letterIdx.indexOf(pos) + 1] ?? pos + 1;
    if (chars[next]) [chars[pos], chars[next]] = [chars[next], chars[pos]];
  } else if (mode === 1) {
    const pos = letterIdx[1 + (variant % (letterIdx.length - 2))];
    chars.splice(pos, 1);
  } else if (mode === 2) {
    const pos = letterIdx[variant % letterIdx.length];
    chars.splice(pos, 0, chars[pos]);
  } else {
    const vowels = 'aeiou';
    for (const pos of letterIdx) {
      const vi = vowels.indexOf(chars[pos].toLowerCase());
      if (vi >= 0) {
        const repl = vowels[(vi + 1 + variant) % vowels.length];
        chars[pos] = chars[pos] === chars[pos].toLowerCase() ? repl : repl.toUpperCase();
        break;
      }
    }
  }
  return chars.join('');
}

export function memorizeMs(word: string): number {
  const n = word.replace(/\s/g, '').length;
  if (n >= 20) return 8000;
  if (n >= 12) return 6500;
  return 5000;
}

export function buildLongQuestion(item: VocabItem, peers: VocabItem[], salt: number): SessionQuestion {
  const correct = item.word;
  const wrong = new Set<string>();
  for (let variant = 0; variant < 12 && wrong.size < 3; variant++) {
    const text = misspell(correct, salt + variant * 3);
    if (text.toLowerCase() !== correct.toLowerCase()) wrong.add(text);
  }
  for (const peer of peers) {
    if (wrong.size >= 3) break;
    if (peer.id !== item.id) wrong.add(peer.word);
  }
  const options = shuffle([correct, ...Array.from(wrong).slice(0, 3)], mulberry32(hashSeed(item.id, 'long', salt)));
  const accept = [item.word, item.alt].filter((value): value is string => Boolean(value));
  return {
    uid: `longword:${item.id}:${salt}`,
    bankId: item.id,
    subject: 'longword',
    sourceType: item.sourceType,
    sourceNote: item.sourceNote,
    prompt: `請拼出這個單字：${item.zh}`,
    hint: item.zh,
    longWord: item.word,
    chunks: item.chunks,
    memorizeMs: memorizeMs(item.word),
    options,
    answerIndex: options.indexOf(correct),
    accept,
    explanation: `正確拼法是 ${item.word}${item.chunks ? `（${item.chunks}）` : ''}。${item.exampleZh}`,
  };
}

function staticRank(question: StaticMathQuestion, state: AppState, now: number): number {
  const progress = state.items[itemKey('math', question.id)];
  if (!progress || progress.attempts <= 0) return 1000 + (question.sourceType === 'community_recall' ? 40 : 0);
  const due = progress.sm2.nextReviewAt <= now && progress.wrong > 0;
  if (due) return 1600 + progress.wrong * 10;
  if (progress.lastCorrect === false) return 900 + progress.wrong * 10;
  return 20 + progress.wrong;
}

export function buildMathQuestion(
  subtype: MathSubtype,
  prefer: 'static' | 'dynamic',
  state: AppState,
  cycle: number,
  day: number,
  slot: number,
  now: number,
): SessionQuestion {
  const statics = staticMath
    .filter((item) => item.subtype === subtype)
    .sort((a, b) => staticRank(b, state, now) - staticRank(a, state, now) || a.id.localeCompare(b.id));
  const rules = dynamicRules
    .filter((item) => item.subtype === subtype)
    .sort((a, b) => {
      const pa = state.items[itemKey('math', a.id)];
      const pb = state.items[itemKey('math', b.id)];
      const accA = pa && pa.attempts ? pa.correct / pa.attempts : -1;
      const accB = pb && pb.attempts ? pb.correct / pb.attempts : -1;
      if (accA !== accB) return accA - accB;
      return a.id.localeCompare(b.id);
    });
  const useStatic = prefer === 'static' || rules.length === 0;
  if (useStatic && statics[0]) return staticToQuestion(statics[0], slot);
  const rule = rules[(day + slot) % rules.length];
  const attempts = state.items[itemKey('math', rule.id)]?.attempts ?? 0;
  const seed = hashSeed('dyn', cycle, day, rule.id, slot, attempts);
  const generated = generateStable(rule, seed);
  return {
    uid: `math:${rule.id}:${seed}`,
    bankId: rule.id,
    subject: 'math',
    subtype,
    sourceType: 'simulated' as SourceType,
    sourceNote: rule.sourceNote || '依公開考型做成可變化數字的模擬題，不是官方考題。',
    prompt: generated.question,
    options: generated.options,
    answerIndex: generated.answerIndex,
    explanation: generated.explanation,
    chartData: generated.chartData,
  };
}

function staticToQuestion(question: StaticMathQuestion, slot: number): SessionQuestion {
  return {
    uid: `math:${question.id}:${slot}`,
    bankId: question.id,
    subject: 'math',
    subtype: question.subtype,
    sourceType: question.sourceType,
    sourceNote: question.sourceNote,
    prompt: question.question,
    options: question.options,
    answerIndex: question.answerIndex,
    explanation: question.explanation,
    chartData: question.chartData as ChartData | undefined,
  };
}

function planMath(state: AppState, cycle: number, day: number, count: number, now: number): SessionQuestion[] {
  const weights = computeSubtypeWeights(state.subtypes);
  const slots = allocateSubtypeSlots(weights, count, day + cycle * 3);
  const seen = new Map<string, number>();
  const draft = slots.map((subtype) => {
    const n = seen.get(subtype) ?? 0;
    seen.set(subtype, n + 1);
    return { subtype, prefer: n === 0 ? 'static' as const : 'dynamic' as const };
  });
  let dynamicCount = draft.filter((item) => item.prefer === 'dynamic').length;
  for (let i = draft.length - 1; i >= 0 && dynamicCount < Math.min(3, count); i--) {
    if (draft[i].prefer === 'static') {
      draft[i].prefer = 'dynamic';
      dynamicCount += 1;
    }
  }
  let staticCount = draft.filter((item) => item.prefer === 'static').length;
  const staticFloor = Math.min(2, count);
  for (let i = 0; i < draft.length && staticCount < staticFloor; i++) {
    if (draft[i].prefer === 'dynamic') {
      draft[i].prefer = 'static';
      staticCount += 1;
    }
  }
  return draft.map((item, index) => buildMathQuestion(item.subtype, item.prefer, state, cycle, day, index, now));
}

function englishDirection(item: VocabItem, index: number, state: AppState): VocabDirection {
  if (state.vocab[item.id]?.lastWrongDirection) return state.vocab[item.id].lastWrongDirection as VocabDirection;
  return index % 2 === 0 ? 'en2zh' : 'zh2en';
}

function describeEnglish(picked: VocabItem[], state: AppState, now: number): string {
  let dueWeak = 0;
  let unseenOfficial = 0;
  let extra = 0;
  for (const item of picked) {
    const progress = state.vocab[item.id];
    if (isMistakeVocab(progress, now)) dueWeak += 1;
    else if (item.sourceType === 'official' && !progress?.seen) unseenOfficial += 1;
    if (item.sourceType !== 'official') extra += 1;
  }
  const bits: string[] = [];
  if (dueWeak) bits.push(`${dueWeak} 個到期或不熟的錯字`);
  if (unseenOfficial) bits.push(`${unseenOfficial} 個還沒練過的官方單字`);
  if (extra) bits.push(`${extra} 題題庫外常考字`);
  if (!bits.length) bits.push('熟悉度較低、或間隔複習到期的單字');
  return `英文 ${picked.length} 題會先排${bits.join('、')}，熟悉的字不會搶位子。`;
}

function describeMath(questions: SessionQuestion[], state: AppState): string {
  const weights = computeSubtypeWeights(state.subtypes).sort((a, b) => b.weight - a.weight);
  const inSet = new Set(questions.map((item) => item.subtype).filter(Boolean) as MathSubtype[]);
  const focus = weights.filter((item) => inSet.has(item.id)).slice(0, 2).map((item) => item.label);
  const dynamicN = questions.filter((item) => item.bankId.startsWith('dyn-')).length;
  const staticN = questions.length - dynamicN;
  return `數學 ${questions.length} 題依正確率與作答速度加重「${focus.join('、') || '各細類'}」，其中靜態題 ${staticN} 題、動態變數題 ${dynamicN} 題。`;
}

export function buildTomorrowPlan(state: AppState, now: number): string[] {
  const weights = computeSubtypeWeights(state.subtypes).sort((a, b) => b.weight - a.weight);
  const weak = weights.slice(0, 2).map((item) => item.label);
  const dueVocab = vocabulary.filter((item) => isMistakeVocab(state.vocab[item.id], now)).length;
  const unseenOfficial = vocabulary.filter((item) => item.sourceType === 'official' && item.category !== 'long_word' && !state.vocab[item.id]?.seen).length;
  const interview = selectInterview(interviewQuestions, state, 2);
  const interviewText = interview.map((item) => `${item.role === 'hr' ? 'HR' : '主管'}・${item.topic}`).join('、');
  return [
    `明日數學會加重「${weak[0]}」與「${weak[1]}」，因為這兩類目前正確率較低或作答較慢。`,
    dueVocab
      ? `明日英文會優先複習 ${dueVocab} 個已到期、還不熟的錯字，再補還沒練過的官方單字（還剩 ${unseenOfficial} 個）。`
      : `明日英文會先排還沒練過的官方單字（還剩 ${unseenOfficial} 個），已經熟的字不會重複占位子。`,
    '明日長字會挑熟悉度最低、或間隔複習到期的超長單字，先看 5 到 8 秒再默寫。',
    `明日面試會安排${interviewText}，優先還沒練過或分數較低的主題。`,
    '明日適性與半導體會先出錯題和還沒做過的觀念。',
  ];
}

function interviewToQuestion(item: InterviewQuestion, salt: number): SessionQuestion {
  return {
    uid: `interview:${item.id}:${salt}`,
    bankId: item.id,
    subject: 'interview',
    sourceType: item.sourceType,
    sourceNote: item.sourceNote,
    prompt: item.question,
    hint: `${item.role === 'hr' ? 'HR' : '主管'}・${item.topic}`,
    interviewId: item.id,
    explanation: item.evaluatorFocus,
  };
}

function aptitudeToQuestion(item: AptitudeQuestion, salt: number): SessionQuestion {
  return {
    uid: `aptitude:${item.id}:${salt}`,
    bankId: item.id,
    subject: 'aptitude',
    sourceType: item.sourceType,
    sourceNote: item.sourceNote,
    prompt: item.question,
    options: item.options,
    answerIndex: item.answerIndex,
    explanation: `${item.explanation}${item.keyConcept ? `（觀念：${item.keyConcept}）` : ''}`,
    keyConcept: item.keyConcept,
  };
}

export interface BuiltSession {
  mode: SessionMode;
  cycle: number;
  day?: number;
  questions: SessionQuestion[];
  reasons: string[];
}

export function buildDailyPlan(state: AppState, now: number): BuiltSession {
  const cycle = state.currentCycle;
  const day = state.currentDay;
  const salt = hashSeed('daily', cycle, day);
  const englishItems = selectDailyVocab(vocabulary, state, now, 20);
  const english = englishItems.map((item, index) => buildEnglishQuestion(item, vocabulary, englishDirection(item, index, state), salt + index));
  const math = planMath(state, cycle, day, 7, now);
  const longs = selectLongWords(vocabulary, state, now, 5).map((item, index) => buildLongQuestion(item, vocabulary, salt + index));
  const interviews = selectInterview(interviewQuestions, state, 2).map((item, index) => interviewToQuestion(item, salt + index));
  const apt = selectAptitude(aptitudeQuestions, state, 3, now).map((item, index) => aptitudeToQuestion(item, salt + index));
  const reasons = [
    `今天是第 ${cycle} 輪的第 ${day} 天。配題完全依你這台裝置上的作答紀錄，沒有連網、也沒有隨機抽籤。`,
    describeEnglish(englishItems, state, now),
    describeMath(math, state),
    '長字 5 題從超長單字裡挑最不熟或已到期的，先顯示單字記憶，再隱藏讓你拼。',
    `面試 2 題：${interviews.map((item) => item.hint).join('、')}。`,
    '適性與半導體 3 題優先錯題與還沒做過的觀念。',
  ];
  return { mode: 'daily', cycle, day, questions: [...english, ...math, ...longs, ...interviews, ...apt], reasons };
}

export function buildTimedPlan(state: AppState, now: number): BuiltSession {
  const salt = hashSeed('timed', state.currentCycle, state.currentDay, state.sessions.length);
  const englishItems = selectDailyVocab(vocabulary, state, now, 20);
  const english = englishItems.map((item, index) => buildEnglishQuestion(item, vocabulary, englishDirection(item, index, state), salt + index));
  const math = planMath(state, state.currentCycle, state.currentDay + 11, 10, now);
  return {
    mode: 'timed',
    cycle: state.currentCycle,
    questions: [...english, ...math],
    reasons: ['20 分鐘模擬考：英文 20 題加數學 10 題。時間到會自動交卷。配題仍依弱項加重，不是固定卷。'],
  };
}

export function buildFullMock(state: AppState, now: number): BuiltSession {
  const salt = hashSeed('full', state.currentCycle, state.sessions.length, now % 86400000);
  const daily = buildDailyPlan(state, now);
  const questions = daily.questions.map((question, index) => ({ ...question, uid: `${question.uid}:full:${salt}:${index}` }));
  return {
    mode: 'fullmock',
    cycle: state.currentCycle,
    questions,
    reasons: ['完整模擬含筆試、長字記憶、適性與半導體、面試。筆試先作答，長字與面試答完會立刻給回饋。'],
  };
}

export interface FreeFilter {
  subjects: Array<'english' | 'math' | 'longword' | 'aptitude' | 'interview'>;
  subtypes: MathSubtype[];
  count: number;
}

export function buildFreePlan(state: AppState, filter: FreeFilter, now: number): BuiltSession {
  const subjects = filter.subjects.length ? filter.subjects : (['english'] as FreeFilter['subjects']);
  const count = Math.max(1, Math.min(30, filter.count || 10));
  const each = Math.max(1, Math.ceil(count / subjects.length));
  const salt = hashSeed('free', now, subjects.join(','), filter.subtypes.join(','));
  const questions: SessionQuestion[] = [];
  for (const subject of subjects) {
    if (subject === 'english') {
      selectDailyVocab(vocabulary, state, now, each).forEach((item, index) => {
        questions.push(buildEnglishQuestion(item, vocabulary, englishDirection(item, index, state), salt + index));
      });
    } else if (subject === 'longword') {
      selectLongWords(vocabulary, state, now, each).forEach((item, index) => questions.push(buildLongQuestion(item, vocabulary, salt + index)));
    } else if (subject === 'interview') {
      selectInterview(interviewQuestions, state, each).forEach((item, index) => questions.push(interviewToQuestion(item, salt + index)));
    } else if (subject === 'aptitude') {
      selectAptitude(aptitudeQuestions, state, each, now).forEach((item, index) => questions.push(aptitudeToQuestion(item, salt + index)));
    } else if (subject === 'math') {
      const allowed = filter.subtypes.length ? filter.subtypes : MATH_SUBTYPES.map((item) => item.id);
      const weights = computeSubtypeWeights(state.subtypes).filter((item) => allowed.includes(item.id));
      const slots = allocateSubtypeSlots(weights.length ? weights : computeSubtypeWeights({}), each, state.currentDay);
      slots.forEach((subtype, index) => {
        questions.push(buildMathQuestion(subtype, index % 2 === 0 ? 'static' : 'dynamic', state, state.currentCycle, state.currentDay, index + 3, now));
      });
    }
  }
  return {
    mode: 'free',
    cycle: state.currentCycle,
    questions: questions.slice(0, subjects.length === 1 ? count : questions.length),
    reasons: ['自由練習依你勾的科目出題，不計入 30 天進度，但會計入熟練度與錯題。'],
  };
}

export function buildReviewPlan(state: AppState, now: number): BuiltSession {
  interface Candidate {
    score: number;
    id: string;
    kind: 'english' | 'math' | 'longword' | 'aptitude';
  }
  const candidates: Candidate[] = [];
  for (const item of vocabulary) {
    if (item.category === 'long_word') continue;
    const progress = state.vocab[item.id];
    if (!progress?.seen || progress.wrong <= 0) continue;
    const due = progress.sm2.nextReviewAt <= now ? 1000 : 0;
    if (!due && progress.familiarity >= 80 && progress.correct > progress.wrong) continue;
    candidates.push({ score: due + progress.wrong * 30 + (100 - progress.familiarity), id: item.id, kind: 'english' });
  }
  for (const item of vocabulary) {
    if (!(item.category === 'long_word' || item.isLongWord)) continue;
    const progress = state.vocab[item.id];
    if (!progress?.seen || progress.wrong <= 0) continue;
    const due = progress.sm2.nextReviewAt <= now ? 1000 : 0;
    candidates.push({ score: due + progress.wrong * 40 + (100 - progress.familiarity), id: item.id, kind: 'longword' });
  }
  for (const [key, progress] of Object.entries(state.items)) {
    if (progress.wrong <= 0) continue;
    const due = progress.sm2.nextReviewAt <= now ? 900 : 0;
    if (!due && progress.correct > progress.wrong * 2) continue;
    const [kind, id] = key.split(':');
    if (kind === 'math') candidates.push({ score: due + progress.wrong * 25, id, kind: 'math' });
    if (kind === 'aptitude') candidates.push({ score: due + progress.wrong * 25, id, kind: 'aptitude' });
  }
  candidates.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const questions: SessionQuestion[] = [];
  const salt = hashSeed('review', now, candidates.length);
  for (const candidate of candidates) {
    if (questions.length >= 20) break;
    if (candidate.kind === 'english') {
      const item = vocabulary.find((vocab) => vocab.id === candidate.id);
      if (!item) continue;
      const direction = state.vocab[item.id]?.lastWrongDirection || 'en2zh';
      questions.push(buildEnglishQuestion(item, vocabulary, direction, salt + questions.length));
    } else if (candidate.kind === 'longword') {
      const item = vocabulary.find((vocab) => vocab.id === candidate.id);
      if (!item) continue;
      questions.push(buildLongQuestion(item, vocabulary, salt + questions.length));
    } else if (candidate.kind === 'math') {
      const stat = staticMath.find((question) => question.id === candidate.id);
      if (stat) {
        questions.push(staticToQuestion(stat, questions.length));
        continue;
      }
      const rule = dynamicRules.find((item) => item.id === candidate.id);
      if (!rule) continue;
      const seed = hashSeed('review-dyn', rule.id, state.items[itemKey('math', rule.id)]?.attempts ?? 0, questions.length);
      const generated = generateStable(rule, seed);
      questions.push({
        uid: `math:${rule.id}:${seed}`,
        bankId: rule.id,
        subject: 'math',
        subtype: rule.subtype,
        sourceType: 'simulated',
        sourceNote: rule.sourceNote || '錯題重練時用同一題型換一組數字。',
        prompt: generated.question,
        options: generated.options,
        answerIndex: generated.answerIndex,
        explanation: generated.explanation,
        chartData: generated.chartData,
      });
    } else if (candidate.kind === 'aptitude') {
      const item = aptitudeQuestions.find((question) => question.id === candidate.id);
      if (item) questions.push(aptitudeToQuestion(item, salt));
    }
  }
  return {
    mode: 'review',
    cycle: state.currentCycle,
    questions,
    reasons: questions.length
      ? ['錯題重練依間隔複習到期時間與錯誤次數排序，越常錯、越久沒複習的越前面。']
      : ['目前沒有待複習的錯題。先完成一次今日特訓，答錯的題會進到這裡。'],
  };
}

export function subtypeLabel(id: string): string {
  return SUBTYPE_LABEL[id as MathSubtype] || id;
}

export function normalizeSpelling(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function spellingMatches(input: string, accept: string[]): boolean {
  const norm = normalizeSpelling(input);
  return accept.some((item) => normalizeSpelling(item) === norm);
}

