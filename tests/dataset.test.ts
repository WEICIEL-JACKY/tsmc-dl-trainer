import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sourceLabel } from '../src/data/constants';
import { aptitudeQuestions, dataset, dynamicRules, interviewQuestions, staticMath, vocabulary } from '../src/data/dataset';
import { generate } from '../src/engine/mathEngine';
import type { SourceType } from '../src/types';

const reference = new Function(
  `${readFileSync(new URL('../seed-data/math_engine_reference.js', import.meta.url), 'utf8').replace(
    'module.exports={generate,clock,mulberry32};',
    'return {generate,clock,mulberry32};',
  )}`,
)() as { generate: typeof generate };

const SOURCES: SourceType[] = ['official', 'community_recall', 'simulated'];

describe('dataset integrity', () => {
  it('loads the verified bank with source badges', () => {
    expect(vocabulary).toHaveLength(368);
    expect(vocabulary.filter((item) => item.sourceType === 'official')).toHaveLength(288);
    expect(vocabulary.filter((item) => item.category === 'long_word')).toHaveLength(21);
    expect(vocabulary.filter((item) => item.isLongWord)).toHaveLength(30);
    expect(staticMath).toHaveLength(66);
    expect(dynamicRules).toHaveLength(28);
    expect(aptitudeQuestions).toHaveLength(59);
    expect(aptitudeQuestions.filter((item) => item.category === 'aptitude')).toHaveLength(25);
    expect(aptitudeQuestions.filter((item) => item.category === 'semiconductor')).toHaveLength(34);
    expect(interviewQuestions).toHaveLength(33);
    expect(interviewQuestions.filter((item) => item.role === 'supervisor')).toHaveLength(24);
    expect(interviewQuestions.filter((item) => item.role === 'hr')).toHaveLength(9);

    const subtypeCounts: Record<string, number> = {};
    for (const question of staticMath) subtypeCounts[question.subtype] = (subtypeCounts[question.subtype] ?? 0) + 1;
    expect(subtypeCounts).toMatchObject({
      capacity: 8,
      percentage: 9,
      defect_rate: 8,
      average: 8,
      speed: 8,
      timezone: 8,
      xy_coord: 8,
      chart_reading: 9,
    });

    const banks = [vocabulary, staticMath, dynamicRules, aptitudeQuestions, interviewQuestions];
    for (const bank of banks) {
      for (const item of bank) {
        expect(SOURCES).toContain(item.sourceType);
        const label = sourceLabel(item.sourceType);
        expect(['官方參考資料', '公開面試回憶', '系統自編模擬']).toContain(label);
        expect(label).not.toMatch(/官方考題|官方測驗|錄取標準/);
        expect((item.sourceNote || '').length).toBeGreaterThan(0);
      }
    }
    expect(staticMath.every((item) => item.sourceType !== 'official')).toBe(true);
    expect(dynamicRules.every((item) => item.sourceType === 'simulated')).toBe(true);
    expect(aptitudeQuestions.every((item) => item.sourceType !== 'official')).toBe(true);
    expect(interviewQuestions.every((item) => item.sourceType !== 'official')).toBe(true);
    expect(staticMath.filter((item) => item.chartData).length).toBeGreaterThanOrEqual(9);
    expect(dataset.meta.limitations.join('')).toMatch(/不是台積電官方/);
  });

  it('matches the reference generator for every dynamic rule', () => {
    for (const rule of dynamicRules) {
      for (const seed of [1, 7, 42, 99, 2026]) {
        const ours = generate(rule, seed);
        const theirs = reference.generate(rule, seed);
        expect(ours).toEqual(theirs);
        expect(new Set(ours.options).size).toBe(4);
        expect(ours.answerIndex).toBeGreaterThanOrEqual(0);
        expect(ours.question.includes('{')).toBe(false);
        if (rule.chart) {
          expect(ours.chartData?.labels.length).toBe(ours.chartData?.values?.length);
        }
      }
    }
  });
});
