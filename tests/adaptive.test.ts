import { describe, expect, it } from 'vitest';
import { sourceLabel } from '../src/data/constants';
import { vocabulary } from '../src/data/dataset';
import {
  allocateSubtypeSlots,
  buildDailyPlan,
  buildMathQuestion,
  computeSubtypeWeights,
  selectDailyVocab,
  spellingMatches,
} from '../src/engine/adaptive';
import { createInitialState, finalizeSession, makeSession, beginSession } from '../src/engine/progress';
import { applySm2, initialSm2 } from '../src/engine/sm2';
import type { VocabItem, VocabProgress } from '../src/types';

function word(partial: Partial<VocabItem> & Pick<VocabItem, 'id' | 'word' | 'sourceType'>): VocabItem {
  return {
    zh: '意思',
    pos: 'n.',
    category: 'general',
    exampleEn: 'example',
    exampleZh: '例句',
    difficulty: 1,
    isLongWord: false,
    sourceNote: '測試',
    ...partial,
  };
}

describe('adaptive engine', () => {
  const now = Date.UTC(2026, 11, 2, 2, 0, 0);

  it('schedules SM-2 reviews deterministically', () => {
    let state = initialSm2(now);
    state = applySm2(state, 5, now);
    expect(state.repetitions).toBe(1);
    expect(state.interval).toBe(1);
    expect(state.easeFactor).toBeGreaterThan(2.5);
    expect(state.nextReviewAt).toBe(now + 86400000);
    const easeAfterFirst = state.easeFactor;
    state = applySm2(state, 5, now);
    expect(state.repetitions).toBe(2);
    expect(state.interval).toBe(6);
    state = applySm2(state, 5, now);
    expect(state.repetitions).toBe(3);
    expect(state.interval).toBeGreaterThan(6);
    const failed = applySm2(state, 0, now);
    expect(failed.repetitions).toBe(0);
    expect(failed.interval).toBe(1);
    expect(failed.easeFactor).toBeLessThan(easeAfterFirst);
    expect(failed.easeFactor).toBeGreaterThanOrEqual(1.3);
    expect(applySm2(initialSm2(now), 5, now)).toEqual(applySm2(initialSm2(now), 5, now));
  });

  it('weights weak math subtypes above strong ones and stays deterministic', () => {
    const weights = computeSubtypeWeights({
      timezone: { correct: 0, wrong: 10, totalMs: 800000, attempts: 10 },
      capacity: { correct: 10, wrong: 0, totalMs: 30000, attempts: 10 },
    });
    const timezone = weights.find((item) => item.id === 'timezone');
    const capacity = weights.find((item) => item.id === 'capacity');
    expect(timezone && capacity && timezone.weight).toBeGreaterThan((capacity?.weight ?? 1) * 2);
    const slots = allocateSubtypeSlots(weights, 7, 0);
    expect(slots).toHaveLength(7);
    expect(slots.filter((id) => id === 'timezone').length).toBeGreaterThan(slots.filter((id) => id === 'capacity').length);
    expect(allocateSubtypeSlots(weights, 7, 0)).toEqual(slots);

    const even = computeSubtypeWeights({});
    const day0 = allocateSubtypeSlots(even, 7, 0);
    const day1 = allocateSubtypeSlots(even, 7, 1);
    expect(new Set(day0).size).toBe(7);
    expect(day0).not.toEqual(day1);
  });

  it('reviews due mistakes before unseen official words, and unseen official before mastered words', () => {
    const due = word({ id: 'due', word: 'alarm', sourceType: 'official', officialNo: 50, zh: '警報' });
    const unseen = word({ id: 'new', word: 'beacon', sourceType: 'official', officialNo: 3, zh: '指標' });
    const mastered = word({ id: 'done', word: 'cabinet', sourceType: 'official', officialNo: 1, zh: '櫃子' });
    const state = createInitialState(now);
    const dueProgress: VocabProgress = {
      familiarity: 20,
      seen: true,
      correct: 0,
      wrong: 3,
      sm2: { interval: 1, easeFactor: 2.1, repetitions: 1, nextReviewAt: now - 1000 },
    };
    const masteredProgress: VocabProgress = {
      familiarity: 96,
      seen: true,
      correct: 8,
      wrong: 0,
      sm2: { interval: 21, easeFactor: 2.6, repetitions: 5, nextReviewAt: now + 10 * 86400000 },
    };
    state.vocab = { due: dueProgress, done: masteredProgress };
    const picked = selectDailyVocab([mastered, unseen, due], state, now, 2).map((item) => item.id);
    expect(picked[0]).toBe('due');
    expect(picked).toContain('new');
    expect(picked).not.toContain('done');
  });

  it('builds a stable daily set with both static and dynamic math', () => {
    const state = createInitialState(now);
    const plan = buildDailyPlan(state, now);
    const count = (subject: string) => plan.questions.filter((item) => item.subject === subject).length;
    expect(count('english')).toBe(20);
    expect(count('math')).toBe(7);
    expect(count('longword')).toBe(5);
    expect(count('interview')).toBe(2);
    expect(count('aptitude')).toBe(3);
    const english = plan.questions.filter((item) => item.subject === 'english');
    expect(english.some((item) => item.sourceType === 'official')).toBe(true);
    expect(english.some((item) => item.sourceType !== 'official')).toBe(true);
    const math = plan.questions.filter((item) => item.subject === 'math');
    expect(math.some((item) => item.bankId.startsWith('dyn-'))).toBe(true);
    expect(math.some((item) => item.bankId.startsWith('math-'))).toBe(true);
    expect(plan.reasons.join('')).toMatch(/官方|動態|不熟|到期/);
    for (const question of plan.questions) {
      expect(['官方參考資料', '公開面試回憶', '系統自編模擬']).toContain(sourceLabel(question.sourceType));
      if (question.options && question.answerIndex !== undefined) {
        expect(new Set(question.options).size).toBe(question.options.length);
        expect(question.options[question.answerIndex]).toBeTruthy();
      }
    }
    const again = buildDailyPlan(state, now);
    expect(again.questions.map((item) => item.prompt)).toEqual(plan.questions.map((item) => item.prompt));

    state.subtypes = {
      timezone: { correct: 0, wrong: 8, totalMs: 700000, attempts: 8 },
      capacity: { correct: 8, wrong: 0, totalMs: 20000, attempts: 8 },
    };
    const weighted = buildDailyPlan(state, now).questions.filter((item) => item.subject === 'math');
    expect(weighted.filter((item) => item.subtype === 'timezone').length).toBeGreaterThan(
      weighted.filter((item) => item.subtype === 'capacity').length,
    );

    const chart = buildMathQuestion('chart_reading', 'dynamic', createInitialState(now), 1, 1, 0, now);
    expect(chart.chartData?.labels.length).toBeGreaterThan(0);
    const staticChart = buildMathQuestion('chart_reading', 'static', createInitialState(now), 1, 1, 1, now);
    expect(staticChart.chartData?.type === 'line' || staticChart.chartData?.type === 'bar' || staticChart.chartData?.type === 'table').toBe(true);
    expect(spellingMatches('  Benzathine   Benzylpenicillin ', ['benzathine benzylpenicillin'])).toBe(true);
    expect(vocabulary.filter((item) => item.category === 'long_word').length).toBe(21);
  });

  it('advances the calendar only after a daily session is finished', () => {
    let state = createInitialState(now);
    const plan = buildDailyPlan(state, now);
    const session = makeSession({ mode: 'daily', questions: plan.questions.slice(0, 1), cycle: 1, day: 1 }, now);
    state = beginSession(state, session, now);
    expect(state.days['1-1'].status).toBe('in_progress');
    state = {
      ...state,
      activeSession: {
        ...state.activeSession!,
        answers: [
          {
            questionId: plan.questions[0].bankId,
            subject: 'english',
            correct: false,
            ms: 4000,
            errorTag: 'vocab:en2zh',
            sourceType: plan.questions[0].sourceType,
            committed: false,
          },
        ],
      },
    };
    state = finalizeSession(state, now + 5000);
    expect(state.currentDay).toBe(2);
    expect(state.days['1-1'].status).toBe('completed');
    expect(state.lastAnalysis?.tomorrowPlan.join('')).toMatch(/明日/);
    expect(state.activeSession).toBeNull();
    const practice = makeSession({ mode: 'free', questions: plan.questions.slice(0, 1), cycle: 1 }, now);
    state = beginSession(state, practice, now);
    state = finalizeSession(state, now + 1000);
    expect(state.currentDay).toBe(2);
  });
});
