import { describe, expect, it } from 'vitest';
import { interviewQuestions } from '../src/data/dataset';
import { DIMENSIONS, evaluateInterview } from '../src/engine/interviewCoach';

const GOOD = `我想轉到高雄廠當技術員，是因為希望有一份可以長期穩定做的工作，我也願意從零開始學。我可以接受輪班，包含夜班，已經和家人討論過，他們支持。過去十年我在建設與物流公司做會計行政，每天核對單據和數字，一定照流程走。如果發現異常，我會先停下來、保留現場、立刻回報組長。有一次對帳差了三千元，我逐筆核對後找到漏記的運費，再跟跨部門同事一起把流程改好。我沒有廠務經驗，但我願意照 SOP 把每個步驟學會。`;

const BAD = '前公司很爛，主管很差，我受不了。夜班我不太想上，家人也反對。薪水最重要。';

describe('interview coach', () => {
  const question = interviewQuestions.find((item) => item.topic === '輪班適應') ?? interviewQuestions[0];

  it('scores all 9 dimensions and catches red flags', () => {
    const good = evaluateInterview(question, GOOD);
    const bad = evaluateInterview(question, BAD);
    const vague = evaluateInterview(question, '還好。');

    expect(good.dimensions.map((item) => item.id)).toEqual(DIMENSIONS.map((item) => item.id));
    expect(bad.dimensions).toHaveLength(9);
    for (const dim of [...good.dimensions, ...bad.dimensions]) {
      expect(dim.score).toBeGreaterThanOrEqual(0);
      expect(dim.score).toBeLessThanOrEqual(10);
    }
    expect(good.overall).toBeGreaterThan(bad.overall);
    expect(good.dimensions.find((item) => item.id === 'shift')!.score).toBeGreaterThanOrEqual(7);
    expect(bad.dimensions.find((item) => item.id === 'shift')!.score).toBeLessThanOrEqual(4);
    expect(bad.flags.map((flag) => flag.id)).toEqual(expect.arrayContaining(['badmouth', 'shift_hesitation', 'salary']));
    expect(vague.flags.map((flag) => flag.id)).toContain('vague');
    expect(good.strengths.map((item) => item.label).join('')).toMatch(/核對|SOP|跨部門|輪班/);
    expect(good.templateNote).toBe('範本參考，請換成自己的真實經歷');
    expect(good.template).toContain('真實');
    expect(good.followUps.length).toBeGreaterThanOrEqual(2);
    expect(good.followUps.length).toBeLessThanOrEqual(3);
    expect(bad.followUps.length).toBeGreaterThanOrEqual(2);
    expect(bad.followUps.length).toBeLessThanOrEqual(3);
    expect(good.suggestions.length).toBeGreaterThanOrEqual(3);
  });
});
