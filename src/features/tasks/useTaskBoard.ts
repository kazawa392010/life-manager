import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Task, TaskOccurrence } from '../../types';
import { todayISODate, addDaysISO } from '../../lib/dates';
import { useAutoRefresh } from '../../lib/useAutoRefresh';

export interface OccurrenceWithTask extends TaskOccurrence {
  task: Task;
}

/** Loads tasks + occurrences for a rolling window around today (default: 60
 * days back for history, 60 days forward for upcoming recurring instances)
 * and exposes the mutation actions the UI needs. One hook, reused by Today,
 * Tasks and Checkin pages so they always see consistent, freshly-generated
 * occurrences. */
export function useTaskBoard(daysBack = 60, daysForward = 60) {
  const { dataClient, user, preferences } = useApp();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [occurrences, setOccurrences] = useState<TaskOccurrence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const tz = preferences?.timezone;

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const today = todayISODate(tz);
      const start = addDaysISO(today, -daysBack);
      const end = addDaysISO(today, daysForward);
      const [t, occ] = await Promise.all([
        dataClient.listTasks(user.id),
        dataClient.ensureAndListOccurrences(user.id, start, end),
      ]);
      setTasks(t);
      setOccurrences(occ);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user, tz, daysBack, daysForward]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Re-fetch when another device changes tasks or occurrences.
  useAutoRefresh(refresh);

  const withTask = useCallback(
    (occ: TaskOccurrence): OccurrenceWithTask | null => {
      const task = tasks.find((t) => t.id === occ.taskId);
      return task ? { ...occ, task } : null;
    },
    [tasks],
  );

  const occurrencesWithTask: OccurrenceWithTask[] = occurrences
    .map(withTask)
    .filter((o): o is OccurrenceWithTask => o !== null);

  async function createTask(input: Parameters<typeof dataClient.createTask>[0]): Promise<Task> {
    // Return the row returned by the data client. Supabase's implementation
    // uses INSERT ... SELECT ... SINGLE, so callers can confirm persistence.
    const created = await dataClient.createTask(input);
    await refresh();
    return created;
  }
  async function updateTask(id: string, patch: Partial<Task>) {
    const updated = await dataClient.updateTask(id, patch);
    await refresh();
    return updated;
  }
  async function deleteTask(id: string) {
    await dataClient.deleteTask(id);
    await refresh();
  }
  async function duplicateTask(id: string) {
    await dataClient.duplicateTask(id);
    await refresh();
  }
  async function updateOccurrence(id: string, patch: Partial<TaskOccurrence>) {
    await dataClient.updateOccurrence(id, patch);
    await refresh();
  }
  async function rescheduleOccurrence(id: string, newDateISO: string) {
    const updated = await dataClient.rescheduleOccurrence(id, newDateISO);
    await refresh();
    return updated;
  }

  return {
    tasks,
    occurrences,
    occurrencesWithTask,
    loading,
    error,
    refresh,
    createTask,
    updateTask,
    deleteTask,
    duplicateTask,
    updateOccurrence,
    rescheduleOccurrence,
  };
}
