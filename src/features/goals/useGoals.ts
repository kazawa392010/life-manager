import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Goal, GoalMilestone } from '../../types';
import { useAutoRefresh } from '../../lib/useAutoRefresh';

export function useGoals() {
  const { dataClient, user } = useApp();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [milestonesByGoal, setMilestonesByGoal] = useState<Record<string, GoalMilestone[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await dataClient.listGoals(user.id);
      setGoals(list);
      const entries = await Promise.all(
        list.map(async (g) => [g.id, await dataClient.listMilestones(g.id)] as const),
      );
      setMilestonesByGoal(Object.fromEntries(entries));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Pull changes made by the same account on another device.
  useAutoRefresh(refresh);

  async function createGoal(input: Parameters<typeof dataClient.createGoal>[0]) {
    await dataClient.createGoal(input);
    await refresh();
  }
  async function updateGoal(id: string, patch: Partial<Goal>) {
    await dataClient.updateGoal(id, patch);
    await refresh();
  }
  async function deleteGoal(id: string) {
    await dataClient.deleteGoal(id);
    await refresh();
  }
  async function addMilestone(goalId: string, title: string, targetDate: string | null) {
    const order = (milestonesByGoal[goalId]?.length ?? 0) + 1;
    await dataClient.createMilestone({ goalId, title, targetDate, isDone: false, completedAt: null, order });
    await refresh();
  }
  async function toggleMilestone(id: string, isDone: boolean) {
    await dataClient.updateMilestone(id, { isDone });
    await refresh();
  }
  async function deleteMilestone(id: string) {
    await dataClient.deleteMilestone(id);
    await refresh();
  }

  return {
    goals,
    milestonesByGoal,
    loading,
    error,
    refresh,
    createGoal,
    updateGoal,
    deleteGoal,
    addMilestone,
    toggleMilestone,
    deleteMilestone,
  };
}
