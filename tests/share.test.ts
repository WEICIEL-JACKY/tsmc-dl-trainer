import { describe, expect, it } from 'vitest';
import { decodePayload, encodePayload } from '../src/engine/codec';
import { buildSharePayload, createInitialState, isAppState, isSharePayload } from '../src/engine/progress';
import type { SyncEnvelope } from '../src/types';

describe('share link and sync code', () => {
  it('round-trips a stats-only payload and leaves transcripts out', async () => {
    const now = Date.UTC(2026, 11, 2, 4, 0, 0);
    const state = createInitialState(now);
    state.streak = 4;
    state.currentDay = 6;
    state.practicedDates = ['2026-12-01', '2026-12-02'];
    state.tallies.english = { correct: 16, total: 20, totalMs: 180000, scoreSum: 1600, scoreN: 20 };
    state.tallies.math = { correct: 4, total: 7, totalMs: 220000, scoreSum: 400, scoreN: 7 };
    state.subtypes.timezone = { correct: 1, wrong: 4, totalMs: 180000, attempts: 5 };
    state.sessions = [
      { id: 'a', mode: 'daily', ts: now - 86400000, date: '2026-12-01', score: 70, durationMs: 1000 },
      { id: 'b', mode: 'daily', ts: now, date: '2026-12-02', score: 80, durationMs: 1000 },
    ];
    state.transcripts = [{ questionId: 'int-001', role: 'supervisor', topic: '自我介紹', turns: [{ prompt: '題目', answer: 'SECRET_TRANSCRIPT_XYZ' }], at: now }];
    state.activeSession = {
      id: 'live',
      mode: 'daily',
      cycle: 1,
      day: 6,
      startedAt: now,
      questions: [],
      index: 0,
      answers: [{ questionId: 'x', subject: 'interview', correct: false, typed: 'SECRET_TRANSCRIPT_XYZ', ms: 1, sourceType: 'simulated' }],
      dwellMs: [],
      focusAt: now,
    };

    const payload = buildSharePayload(state, now);
    expect(isSharePayload(payload)).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('SECRET_TRANSCRIPT_XYZ');
    expect(JSON.stringify(payload)).not.toContain('transcript');
    expect(payload.readinessNote).toMatch(/非官方錄取機率/);
    expect(payload.radar).toHaveLength(5);
    expect(payload.math.length).toBe(8);
    expect(payload.trend7).toHaveLength(7);

    const token = await encodePayload(payload);
    expect(token).toMatch(/^1[A-Za-z0-9_-]+$/);
    const decoded = await decodePayload(token);
    expect(decoded).toEqual(payload);

    const raw = await encodePayload(payload);
    const fallback = `0${raw.slice(1)}`;
    await expect(decodePayload(fallback)).rejects.toThrow();
  });

  it('round-trips a full sync envelope', async () => {
    const now = Date.UTC(2026, 11, 2, 4, 0, 0);
    const state = createInitialState(now);
    state.theme = 'light';
    state.spellMode = 'choice';
    state.streak = 2;
    state.vocab['voc-off-001'] = {
      familiarity: 40,
      seen: true,
      correct: 1,
      wrong: 1,
      sm2: { interval: 1, easeFactor: 2.3, repetitions: 1, nextReviewAt: now + 86400000 },
    };
    const envelope: SyncEnvelope = { type: 'tsmc-sync', v: 1, state };
    const code = await encodePayload(envelope);
    const back = await decodePayload<SyncEnvelope>(code);
    expect(back).toEqual(envelope);
    expect(isAppState(back.state)).toBe(true);
    expect(isAppState({ version: 2 })).toBe(false);

    const plain = new TextEncoder().encode(JSON.stringify({ ok: true, note: '進度' }));
    let binary = '';
    plain.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    const uncompressed = `0${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
    await expect(decodePayload(uncompressed)).resolves.toEqual({ ok: true, note: '進度' });
  });
});
