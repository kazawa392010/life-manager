-- ===========================================================================
-- Row Level Security — run AFTER supabase/migrations/0001_init.sql.
-- Every table holding personal data: owner can read/write their own rows
-- only. NOT YET RUN against a live project — verify before production use.
-- ===========================================================================

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.tasks enable row level security;
alter table public.task_occurrences enable row level security;
alter table public.task_evidence enable row level security;
alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;
alter table public.motivation_profiles enable row level security;
alter table public.motivation_images enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.wake_up_logs enable row level security;
alter table public.activity_logs enable row level security;
alter table public.analytics_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.scheduler_state enable row level security;

-- profiles --------------------------------------------------------------
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_upsert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);

-- user_preferences --------------------------------------------------------
create policy "prefs_select_own" on public.user_preferences for select using (auth.uid() = user_id);
create policy "prefs_insert_own" on public.user_preferences for insert with check (auth.uid() = user_id);
create policy "prefs_update_own" on public.user_preferences for update using (auth.uid() = user_id);

-- tasks ---------------------------------------------------------------------
create policy "tasks_select_own" on public.tasks for select using (auth.uid() = user_id);
create policy "tasks_insert_own" on public.tasks for insert with check (auth.uid() = user_id);
create policy "tasks_update_own" on public.tasks for update using (auth.uid() = user_id);
create policy "tasks_delete_own" on public.tasks for delete using (auth.uid() = user_id);

-- task_occurrences ------------------------------------------------------
create policy "occurrences_select_own" on public.task_occurrences for select using (auth.uid() = user_id);
create policy "occurrences_insert_own" on public.task_occurrences for insert with check (auth.uid() = user_id);
create policy "occurrences_update_own" on public.task_occurrences for update using (auth.uid() = user_id);
create policy "occurrences_delete_own" on public.task_occurrences for delete using (auth.uid() = user_id);

-- task_evidence -----------------------------------------------------------
create policy "evidence_select_own" on public.task_evidence for select using (auth.uid() = user_id);
create policy "evidence_insert_own" on public.task_evidence for insert with check (auth.uid() = user_id);
create policy "evidence_delete_own" on public.task_evidence for delete using (auth.uid() = user_id);

-- goals -----------------------------------------------------------------
create policy "goals_select_own" on public.goals for select using (auth.uid() = user_id);
create policy "goals_insert_own" on public.goals for insert with check (auth.uid() = user_id);
create policy "goals_update_own" on public.goals for update using (auth.uid() = user_id);
create policy "goals_delete_own" on public.goals for delete using (auth.uid() = user_id);

-- goal_milestones (ownership checked via parent goal) ------------------
create policy "milestones_select_own" on public.goal_milestones for select
  using (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = auth.uid()));
create policy "milestones_insert_own" on public.goal_milestones for insert
  with check (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = auth.uid()));
create policy "milestones_update_own" on public.goal_milestones for update
  using (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = auth.uid()));
create policy "milestones_delete_own" on public.goal_milestones for delete
  using (exists (select 1 from public.goals g where g.id = goal_id and g.user_id = auth.uid()));

-- motivation_profiles -----------------------------------------------------
create policy "motivation_profile_select_own" on public.motivation_profiles for select using (auth.uid() = user_id);
create policy "motivation_profile_insert_own" on public.motivation_profiles for insert with check (auth.uid() = user_id);
create policy "motivation_profile_update_own" on public.motivation_profiles for update using (auth.uid() = user_id);

-- motivation_images ---------------------------------------------------------
create policy "motivation_images_select_own" on public.motivation_images for select using (auth.uid() = user_id);
create policy "motivation_images_insert_own" on public.motivation_images for insert with check (auth.uid() = user_id);
create policy "motivation_images_update_own" on public.motivation_images for update using (auth.uid() = user_id);
create policy "motivation_images_delete_own" on public.motivation_images for delete using (auth.uid() = user_id);

-- daily_checkins --------------------------------------------------------
create policy "checkins_select_own" on public.daily_checkins for select using (auth.uid() = user_id);
create policy "checkins_insert_own" on public.daily_checkins for insert with check (auth.uid() = user_id);
create policy "checkins_update_own" on public.daily_checkins for update using (auth.uid() = user_id);

-- wake_up_logs ------------------------------------------------------------
create policy "wakeup_select_own" on public.wake_up_logs for select using (auth.uid() = user_id);
create policy "wakeup_insert_own" on public.wake_up_logs for insert with check (auth.uid() = user_id);
create policy "wakeup_update_own" on public.wake_up_logs for update using (auth.uid() = user_id);
-- Phase 4: needed by DataClient.deleteAllUserData ("xóa dữ liệu cá nhân").
create policy "wakeup_delete_own" on public.wake_up_logs for delete using (auth.uid() = user_id);

-- activity_logs (insert-only from client; no update/delete) -----------------
create policy "activity_select_own" on public.activity_logs for select using (auth.uid() = user_id);
create policy "activity_insert_own" on public.activity_logs for insert with check (auth.uid() = user_id);

-- analytics_reports — the client writes its own snapshots (feature_phase4
-- "lưu snapshot báo cáo phân tích"): AI summaries are generated client-side
-- by the Phase 2 assistant from data the client already computed, there is
-- no backend job writing these rows, so insert_own is correct here. --
create policy "reports_select_own" on public.analytics_reports for select using (auth.uid() = user_id);
create policy "reports_insert_own" on public.analytics_reports for insert with check (auth.uid() = user_id);
-- Phase 4: needed by DataClient.deleteAllUserData.
create policy "reports_delete_own" on public.analytics_reports for delete using (auth.uid() = user_id);

-- notifications -----------------------------------------------------------
create policy "notifications_select_own" on public.notifications for select using (auth.uid() = user_id);
create policy "notifications_update_own" on public.notifications for update using (auth.uid() = user_id);
-- Phase 4: needed by DataClient.deleteAllUserData.
create policy "notifications_delete_own" on public.notifications for delete using (auth.uid() = user_id);

-- push_subscriptions --------------------------------------------------------
create policy "push_subs_select_own" on public.push_subscriptions for select using (auth.uid() = user_id);
create policy "push_subs_insert_own" on public.push_subscriptions for insert with check (auth.uid() = user_id);
create policy "push_subs_update_own" on public.push_subscriptions for update using (auth.uid() = user_id);
create policy "push_subs_delete_own" on public.push_subscriptions for delete using (auth.uid() = user_id);

-- scheduler_state (Phase 4) -------------------------------------------------
-- Deliberately NO policies. RLS is enabled with an empty policy set, which
-- in Postgres/Supabase means NO row is visible or writable to the `anon` or
-- `authenticated` roles — only the service role (which bypasses RLS
-- entirely) can touch it. That's exactly right: this table holds no user
-- data, only notify-scheduled.ts's own pagination cursor, which no
-- end-user request should ever read or write.
