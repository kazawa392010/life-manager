import { describe, expect, it } from 'vitest';
import { checkChallengeAnswer, generateChallenge } from '../src/lib/wakeupChallenge';
import type { WakeUpChallengeDifficulty } from '../src/lib/wakeupChallenge';

const DIFFICULTIES: WakeUpChallengeDifficulty[] = ['easy', 'normal', 'hard'];

describe('generateChallenge', () => {
  it('is deterministic for the same (difficulty, seed) pair', () => {
    for (const difficulty of DIFFICULTIES) {
      const a = generateChallenge(difficulty, '2026-12-19:0');
      const b = generateChallenge(difficulty, '2026-12-19:0');
      expect(a).toEqual(b);
    }
  });

  it('produces a different challenge for a different seed (not guaranteed every time, but true across a sample)', () => {
    const seeds = Array.from({ length: 20 }, (_, i) => `2026-12-19:${i}`);
    const prompts = new Set(seeds.map((s) => generateChallenge('normal', s).prompt));
    expect(prompts.size).toBeGreaterThan(1);
  });

  it('always produces a challenge whose stated answer is self-consistent', () => {
    for (const difficulty of DIFFICULTIES) {
      for (let i = 0; i < 30; i++) {
        const challenge = generateChallenge(difficulty, `seed-${difficulty}-${i}`);
        expect(challenge.answer.length).toBeGreaterThan(0);
        if (challenge.type === 'math') {
          expect(Number.isFinite(Number(challenge.answer))).toBe(true);
        }
        if (challenge.type === 'pattern') {
          expect(challenge.choices).toBeDefined();
          expect(challenge.choices).toContain(challenge.answer);
          expect(new Set(challenge.choices)).toHaveProperty('size', challenge.choices!.length); // no duplicate choices
        }
        if (challenge.type === 'sequence') {
          expect(challenge.answer.split(' ').every((d) => /^[0-9]$/.test(d))).toBe(true);
        }
      }
    }
  });

  it('never produces a pattern challenge with a negative or zero distractor', () => {
    for (let i = 0; i < 30; i++) {
      const challenge = generateChallenge('hard', `pattern-check-${i}`);
      if (challenge.type !== 'pattern') continue;
      for (const choice of challenge.choices ?? []) {
        expect(Number(choice)).toBeGreaterThan(0);
      }
    }
  });
});

describe('checkChallengeAnswer', () => {
  it('matches regardless of surrounding whitespace and case', () => {
    const challenge = generateChallenge('easy', 'fixed-seed');
    expect(checkChallengeAnswer(challenge, challenge.answer)).toBe(true);
    expect(checkChallengeAnswer(challenge, `  ${challenge.answer.toUpperCase()}  `)).toBe(true);
  });

  it('rejects a wrong answer', () => {
    const challenge = generateChallenge('easy', 'fixed-seed-2');
    expect(checkChallengeAnswer(challenge, challenge.answer + '0')).toBe(false);
  });

  it('matches a sequence answer typed with extra internal spaces normalized', () => {
    const challenge = generateChallenge('normal', 'sequence-seed');
    if (challenge.type === 'sequence') {
      const squished = challenge.answer.split(' ').join('   ');
      expect(checkChallengeAnswer(challenge, squished)).toBe(true);
    }
  });
});
