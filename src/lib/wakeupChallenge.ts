// ===========================================================================
// feature_6_advanced_wake_up — the "thử thách nhỏ" (small challenge) that can
// gate wake-up confirmation: a math problem, a short memory sequence, or a
// pattern-recognition puzzle. Pure and deterministic given a seed, so this
// has no dependency on Math.random() — trivial to unit test exhaustively,
// and it lets the UI regenerate the SAME challenge on an accidental re-render
// (seed = today's date) while still producing a genuinely new one on retry
// (seed includes the attempt count).
// ===========================================================================

export type WakeUpChallengeType = 'math' | 'sequence' | 'pattern';
export type WakeUpChallengeDifficulty = 'easy' | 'normal' | 'hard';

export interface WakeUpChallenge {
  type: WakeUpChallengeType;
  /** Vietnamese instructions shown to the user. */
  prompt: string;
  /** Present only for the pattern challenge — a short multiple-choice list. */
  choices?: string[];
  /** Expected answer; compare with `checkChallengeAnswer`, never directly. */
  answer: string;
}

/** mulberry32 — a tiny, dependency-free seeded PRNG. Not cryptographic (and
 * doesn't need to be: this only needs to be unpredictable to a half-asleep
 * human, not secure), but fully deterministic for a given numeric seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function randomInt(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

function pickType(difficulty: WakeUpChallengeDifficulty, rand: () => number): WakeUpChallengeType {
  const types: WakeUpChallengeType[] =
    difficulty === 'easy' ? ['math', 'pattern'] : ['math', 'sequence', 'pattern'];
  return types[randomInt(rand, 0, types.length - 1)];
}

function generateMath(difficulty: WakeUpChallengeDifficulty, rand: () => number): WakeUpChallenge {
  if (difficulty === 'easy') {
    const a = randomInt(rand, 2, 20);
    const b = randomInt(rand, 2, 20);
    return { type: 'math', prompt: `${a} + ${b} = ?`, answer: String(a + b) };
  }
  if (difficulty === 'normal') {
    const a = randomInt(rand, 2, 12);
    const b = randomInt(rand, 2, 12);
    return { type: 'math', prompt: `${a} × ${b} = ?`, answer: String(a * b) };
  }
  const a = randomInt(rand, 2, 12);
  const b = randomInt(rand, 2, 12);
  const c = randomInt(rand, 2, 20);
  return { type: 'math', prompt: `(${a} × ${b}) + ${c} = ?`, answer: String(a * b + c) };
}

function generateSequence(difficulty: WakeUpChallengeDifficulty, rand: () => number): WakeUpChallenge {
  const length = difficulty === 'normal' ? 4 : 5;
  const digits = Array.from({ length }, () => randomInt(rand, 0, 9));
  return {
    type: 'sequence',
    prompt: `Ghi nhớ dãy số sau, sau đó nhập lại đúng thứ tự: ${digits.join(' ')}`,
    answer: digits.join(' '),
  };
}

function generatePattern(difficulty: WakeUpChallengeDifficulty, rand: () => number): WakeUpChallenge {
  const step = difficulty === 'easy' ? randomInt(rand, 2, 5) : difficulty === 'normal' ? randomInt(rand, 3, 9) : randomInt(rand, 2, 4);
  const start = randomInt(rand, 1, 10);
  const isMultiplicative = difficulty === 'hard';
  const terms: number[] = [start];
  for (let i = 0; i < 3; i++) {
    terms.push(isMultiplicative ? terms[terms.length - 1] * step : terms[terms.length - 1] + step);
  }
  const answerValue = isMultiplicative ? terms[terms.length - 1] * step : terms[terms.length - 1] + step;
  const distractors = new Set<number>();
  while (distractors.size < 3) {
    const delta = randomInt(rand, -step * 2 || -2, step * 2 || 2) || 1;
    const candidate = answerValue + delta;
    if (candidate !== answerValue && candidate > 0) distractors.add(candidate);
  }
  const choices = shuffle([answerValue, ...distractors], rand).map(String);
  return {
    type: 'pattern',
    prompt: `Số tiếp theo trong dãy "${terms.join(', ')}, ?" là gì?`,
    choices,
    answer: String(answerValue),
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(rand, 0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Deterministic given (difficulty, seed) — callers typically seed with
 * `${todayISODate}:${attemptNumber}` so a retry gets a fresh challenge while
 * an accidental re-render of the same attempt does not. */
export function generateChallenge(difficulty: WakeUpChallengeDifficulty, seed: string): WakeUpChallenge {
  const rand = mulberry32(hashSeed(seed));
  const type = pickType(difficulty, rand);
  if (type === 'math') return generateMath(difficulty, rand);
  if (type === 'sequence') return generateSequence(difficulty, rand);
  return generatePattern(difficulty, rand);
}

export function checkChallengeAnswer(challenge: WakeUpChallenge, rawAnswer: string): boolean {
  return rawAnswer.trim().toLowerCase().replace(/\s+/g, ' ') === challenge.answer.trim().toLowerCase().replace(/\s+/g, ' ');
}
