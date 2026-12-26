// ===========================================================================
// feature_6_advanced_wake_up — confirming wake-up for today, optionally
// gated behind a small challenge (src/lib/wakeupChallenge.ts).
// ===========================================================================

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { WakeUpLog } from '../../types';
import { combineDateTimeInTimezone, minutesBetweenHHMM, timeHHMMInTimezone, todayISODate } from '../../lib/dates';
import { checkChallengeAnswer, generateChallenge, type WakeUpChallenge } from '../../lib/wakeupChallenge';

export function useWakeUp() {
  const { dataClient, user, preferences } = useApp();
  const [log, setLog] = useState<WakeUpLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [lastWrongAnswer, setLastWrongAnswer] = useState(false);

  const tz = preferences?.timezone;
  const today = todayISODate(tz);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setLog(await dataClient.getWakeUpLogForDate(user.id, today));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user, today]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // `isDue` below is derived from `new Date()` at render time, which React
  // has no reason to re-run on its own — this tick forces a re-render every
  // minute so the banner/modal actually appears/disappears as time passes,
  // not just when something else happens to cause a re-render.
  const [, setClockTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setClockTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const wakeUp = preferences?.wakeUp;
  const nowHHMM = tz ? timeHHMMInTimezone(new Date(), tz) : null;

  // "Due" = enabled, not yet confirmed today, and the expected time has
  // arrived (and we're still inside the confirm window — past it, the task
  // list's own overdue styling takes over rather than nagging forever).
  const isDue =
    !!wakeUp?.enabled &&
    !log?.confirmedAt &&
    nowHHMM !== null &&
    minutesBetweenHHMM(wakeUp.expectedTime, nowHHMM) >= 0 &&
    minutesBetweenHHMM(wakeUp.expectedTime, nowHHMM) <= wakeUp.confirmWindowMinutes;

  const challenge: WakeUpChallenge | null =
    wakeUp?.challengeEnabled && tz ? generateChallenge(wakeUp.challengeDifficulty, `${today}:${attempt}`) : null;

  const confirm = useCallback(
    async (answer?: string) => {
      if (!user || !wakeUp || !tz) return { ok: false as const };
      let challengePassed: boolean | null = null;
      if (wakeUp.challengeEnabled && challenge) {
        challengePassed = checkChallengeAnswer(challenge, answer ?? '');
        if (!challengePassed) {
          setLastWrongAnswer(true);
          setAttempt((a) => a + 1); // fresh challenge for the retry
          return { ok: false as const };
        }
      }
      setLastWrongAnswer(false);
      const saved = await dataClient.saveWakeUpLog({
        userId: user.id,
        logDate: today,
        expectedTime: combineDateTimeInTimezone(today, wakeUp.expectedTime, tz),
        confirmedAt: new Date().toISOString(),
        challengePassed,
        attempts: (log?.attempts ?? 0) + attempt + 1,
      });
      setLog(saved);
      return { ok: true as const };
    },
    [dataClient, user, wakeUp, tz, today, challenge, log, attempt],
  );

  const snooze = useCallback(() => {
    setLastWrongAnswer(false);
  }, []);

  return {
    loading,
    isDue,
    log,
    challenge,
    lastWrongAnswer,
    snoozeAllowed: !!wakeUp?.snoozeAllowed,
    confirm,
    snooze,
    refresh,
  };
}
