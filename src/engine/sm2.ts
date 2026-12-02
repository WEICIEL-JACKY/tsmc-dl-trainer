import type { Sm2State } from '../types';

const DAY = 86400000;

export function initialSm2(now: number): Sm2State {
  return { interval: 0, easeFactor: 2.5, repetitions: 0, nextReviewAt: now };
}

/** Classic SM-2. Quality is an integer 0–5. Below 3 resets the streak. */
export function applySm2(prev: Sm2State, quality: number, now: number): Sm2State {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  let ease = prev.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ease < 1.3) ease = 1.3;
  let repetitions = prev.repetitions;
  let interval = prev.interval;
  if (q < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions <= 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.max(1, Math.round(interval * prev.easeFactor));
    repetitions += 1;
  }
  return {
    interval,
    easeFactor: Math.round(ease * 100) / 100,
    repetitions,
    nextReviewAt: now + interval * DAY,
  };
}

export function qualityFromResult(correct: boolean, ms: number, skipped = false): number {
  if (skipped) return 0;
  if (!correct) return 1;
  if (ms <= 8000) return 5;
  if (ms <= 20000) return 4;
  return 3;
}

export function nextFamiliarity(prev: number, quality: number): number {
  if (quality >= 5) return Math.min(100, prev + 18);
  if (quality === 4) return Math.min(100, prev + 12);
  if (quality === 3) return Math.min(100, prev + 8);
  if (quality === 2) return Math.max(0, prev - 8);
  if (quality <= 0) return Math.max(0, prev - 18);
  return Math.max(0, prev - 15);
}
