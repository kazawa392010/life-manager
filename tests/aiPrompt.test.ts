import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '../src/lib/ai/prompt';
import { ALLOWED_AI_ACTIONS } from '../src/types';
import type { AiContextSnapshot } from '../src/lib/ai/context';

function emptyContext(): AiContextSnapshot {
  return {
    today: '2026-12-19',
    timezone: 'Asia/Ho_Chi_Minh',
    tasks: [],
    occurrences: [],
    goals: [],
    motivation: null,
    metrics7d: {
      totalTasks: 0,
      completedTasks: 0,
      notCompletedTasks: 0,
      skippedTasks: 0,
      completionRate: 0,
      postponeCount: 0,
      overdueCount: 0,
      dailyCompletionCounts: [],
      weeklyStabilityScore: 0,
      goalProgressAverage: 0,
      wakeUpConfirmRate: null,
    },
  };
}

describe('buildSystemPrompt', () => {
  it('names every allowed action type so the model knows its boundaries', () => {
    const prompt = buildSystemPrompt(emptyContext());
    for (const action of ALLOWED_AI_ACTIONS) {
      expect(prompt).toContain(action);
    }
  });

  it('embeds the context snapshot as JSON so the model can read it', () => {
    const context = emptyContext();
    context.today = '2026-12-19';
    const prompt = buildSystemPrompt(context);
    expect(prompt).toContain('"today":"2026-12-19"');
  });

  it('instructs JSON-only output', () => {
    const prompt = buildSystemPrompt(emptyContext());
    expect(prompt).toMatch(/JSON/);
    expect(prompt).toContain('"reply"');
    expect(prompt).toContain('"actions"');
  });
});
