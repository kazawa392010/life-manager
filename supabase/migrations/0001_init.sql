-- ===========================================================================
-- Hành Trình (Life Manager) — initial schema
--
-- NOT YET RUN against a live project from this environment (no Supabase
-- project/credentials exist here) — see PROJECT_STATUS.md "Chưa kiểm thử".
-- Written carefully against current Supabase/Postgres conventions, but run
-- it against a throwaway project first and verify before production use.
--
-- Run via: Supabase SQL editor, or `supabase db push` with the Supabase CLI.
-- Apply supabase/policies/rls.sql and supabase/policies/storage.sql after
-- this file.
-- ===========================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth.users row, created by the app on sign-up.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_preferences
-- ---------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  color_mode text not null default 'dark' check (color_mode in ('dark', 'light')),
  theme text not null default 'ocean' check (theme in ('ocean', 'sky', 'cosmos', 'forest', 'custom')),
  custom_background jsonb,
  daily_review_time text not null default '21:30',
  wake_up jsonb not null default '{
    "enabled": false,
    "expectedTime": "06:30",
    "confirmWindowMinutes": 30,
    "challengeEnabled": false,
    "challengeDifficulty": "easy",
    "snoozeAllowed": true
  }'::jsonb,
  notification_prefs jsonb not null default '{
    "masterEnabled": true,
    "quietHoursStart": "22:30",
    "quietHoursEnd": "07:00",
    "categories": {}
  }'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- tasks — templates. task_occurrences hold per-day instances (see below);
-- a task row is NEVER a single day's work by itself.
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  kind text not null check (kind in ('one_off', 'daily', 'weekly', 'custom_days', 'date_range')),
  scheduled_date date,
  start_time text,
  end_time text,
  estimated_duration_minutes integer,
  due_date date,
  recurrence jsonb not null default '{}'::jsonb,
  notification jsonb not null default '{"enabled": false}'::jsonb,
  requires_evidence boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tasks_user on public.tasks (user_id) where not is_archived;

-- ---------------------------------------------------------------------------
-- task_occurrences — one row per (task, calendar date). The unique
-- constraint is what prevents duplicate records for recurring tasks.
-- ---------------------------------------------------------------------------
create table if not exists public.task_occurrences (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'completed', 'skipped', 'postponed')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  actual_start timestamptz,
  actual_end timestamptz,
  note text not null default '',
  evidence_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, occurrence_date)
);
create index if not exists idx_occurrences_user_date on public.task_occurrences (user_id, occurrence_date);

-- ---------------------------------------------------------------------------
-- task_evidence — metadata only; binary photos live in Supabase Storage
-- bucket "task-evidence" (private — see supabase/policies/storage.sql).
-- ---------------------------------------------------------------------------
create table if not exists public.task_evidence (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null references public.task_occurrences (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null,
  mime_type text not null,
  size_bytes integer not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_evidence_occurrence on public.task_evidence (occurrence_id);

-- ---------------------------------------------------------------------------
-- goals + goal_milestones
-- ---------------------------------------------------------------------------
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  reason text not null default '',
  timeframe text not null default 'medium' check (timeframe in ('short', 'medium', 'long')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned', 'overdue')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  remind_daily boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_goals_user on public.goals (user_id);

create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null,
  target_date date,
  is_done boolean not null default false,
  completed_at timestamptz,
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_milestones_goal on public.goal_milestones (goal_id);

-- ---------------------------------------------------------------------------
-- motivation_profiles + motivation_images
-- ---------------------------------------------------------------------------
create table if not exists public.motivation_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ultimate_dream text not null default '',
  who_i_want_to_become text not null default '',
  biggest_goal text not null default '',
  reasons_to_keep_going text not null default '',
  core_values text not null default '',
  reminders_to_self text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.motivation_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null,
  caption text not null default '',
  position_x numeric not null default 20,
  position_y numeric not null default 20,
  width integer not null default 220,
  height integer not null default 220,
  z_index integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_motivation_images_user on public.motivation_images (user_id);

-- ---------------------------------------------------------------------------
-- daily_checkins
-- ---------------------------------------------------------------------------
create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  checkin_date date not null,
  total_planned integer not null default 0,
  total_completed integer not null default 0,
  total_not_completed integer not null default 0,
  total_skipped integer not null default 0,
  completion_rate numeric not null default 0,
  no_task_completed boolean not null default false,
  highlights text not null default '',
  personal_note text not null default '',
  entries jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

-- ---------------------------------------------------------------------------
-- wake_up_logs
-- ---------------------------------------------------------------------------
create table if not exists public.wake_up_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  expected_time timestamptz not null,
  confirmed_at timestamptz,
  challenge_passed boolean,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

-- ---------------------------------------------------------------------------
-- activity_logs — lightweight audit trail for AI actions (ai_action_security)
-- ---------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null default 'user' check (source in ('user', 'ai', 'system')),
  action text not null,
  entity_type text,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_logs_user on public.activity_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- analytics_reports
-- ---------------------------------------------------------------------------
create table if not exists public.analytics_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_start date not null,
  period_end date not null,
  generated_at timestamptz not null default now(),
  metrics jsonb not null,
  ai_summary text
);
create index if not exists idx_analytics_reports_user on public.analytics_reports (user_id, period_end desc);

-- ---------------------------------------------------------------------------
-- notifications + push_subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  title text not null,
  body text not null default '',
  related_entity_id uuid,
  is_read boolean not null default false,
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sent', 'failed')),
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists idx_notifications_user on public.notifications (user_id, created_at desc);

-- Internal to netlify/functions/notify-scheduled.ts (Phase 4 — cursor-based
-- pagination across its USER_BATCH_LIMIT-sized batches of user_preferences
-- rows). Holds no user data, only that function's own watermark; see the
-- "no policies" comment in rls.sql for why RLS is enabled with none.
create table if not exists public.scheduler_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  created_at timestamptz not null default now(),
  expired_at timestamptz
);
create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- RPC: ensure_task_occurrences
--
-- Idempotent server-side occurrence generator, mirroring the logic in
-- src/lib/recurrence.ts (kept intentionally simple here — complex recurrence
-- matching stays in application code and calls this RPC only for the
-- one_off/daily fast paths most commonly needed server-side; the frontend's
-- ensureAndListOccurrences is the source of truth for weekly/custom_days/
-- date_range generation when a user has the app open). A full reimplementation
-- of recurrence.ts in SQL is deferred — see PROJECT_STATUS.md — because
-- duplicating recurrence logic in two languages is itself a correctness risk;
-- Phase 2 should instead expose this via a Netlify scheduled function calling
-- the same TypeScript recurrence engine with the service-role key.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_task_occurrences(
  p_user_id uuid,
  p_start_date date,
  p_end_date date
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  t record;
  d date;
begin
  if p_user_id <> auth.uid() then
    raise exception 'Không có quyền tạo lịch cho người dùng khác.';
  end if;

  for t in
    select * from public.tasks
    where user_id = p_user_id and not is_archived
  loop
    if t.kind = 'one_off' then
      if t.scheduled_date is not null
         and t.scheduled_date between p_start_date and p_end_date then
        insert into public.task_occurrences (
          task_id, user_id, occurrence_date, status, priority,
          scheduled_start, scheduled_end, evidence_required
        )
        values (
          t.id, p_user_id, t.scheduled_date, 'pending', t.priority,
          case when t.start_time is not null then (t.scheduled_date::text || 'T' || t.start_time || ':00')::timestamptz end,
          case when t.end_time is not null then (t.scheduled_date::text || 'T' || t.end_time || ':00')::timestamptz end,
          t.requires_evidence
        )
        on conflict (task_id, occurrence_date) do nothing;
      end if;

    elsif t.kind = 'daily' then
      d := greatest(p_start_date, t.created_at::date);
      while d <= p_end_date loop
        insert into public.task_occurrences (
          task_id, user_id, occurrence_date, status, priority,
          scheduled_start, scheduled_end, evidence_required
        )
        values (
          t.id, p_user_id, d, 'pending', t.priority,
          case when t.start_time is not null then (d::text || 'T' || t.start_time || ':00')::timestamptz end,
          case when t.end_time is not null then (d::text || 'T' || t.end_time || ':00')::timestamptz end,
          t.requires_evidence
        )
        on conflict (task_id, occurrence_date) do nothing;
        d := d + 1;
      end loop;

    elsif t.kind in ('weekly', 'custom_days') then
      d := greatest(p_start_date, t.created_at::date);
      while d <= p_end_date loop
        if (t.recurrence -> 'daysOfWeek') is not null
           and (t.recurrence -> 'daysOfWeek') @> to_jsonb(extract(dow from d)::int) then
          insert into public.task_occurrences (
            task_id, user_id, occurrence_date, status, priority,
            scheduled_start, scheduled_end, evidence_required
          )
          values (
            t.id, p_user_id, d, 'pending', t.priority,
            case when t.start_time is not null then (d::text || 'T' || t.start_time || ':00')::timestamptz end,
            case when t.end_time is not null then (d::text || 'T' || t.end_time || ':00')::timestamptz end,
            t.requires_evidence
          )
          on conflict (task_id, occurrence_date) do nothing;
        end if;
        d := d + 1;
      end loop;

    elsif t.kind = 'date_range' then
      if (t.recurrence ->> 'rangeStart') is not null and (t.recurrence ->> 'rangeEnd') is not null then
        d := greatest(p_start_date, (t.recurrence ->> 'rangeStart')::date);
        while d <= least(p_end_date, (t.recurrence ->> 'rangeEnd')::date) loop
          insert into public.task_occurrences (
            task_id, user_id, occurrence_date, status, priority,
            scheduled_start, scheduled_end, evidence_required
          )
          values (
            t.id, p_user_id, d, 'pending', t.priority,
            case when t.start_time is not null then (d::text || 'T' || t.start_time || ':00')::timestamptz end,
            case when t.end_time is not null then (d::text || 'T' || t.end_time || ':00')::timestamptz end,
            t.requires_evidence
          )
          on conflict (task_id, occurrence_date) do nothing;
          d := d + 1;
        end loop;
      end if;
    end if;
  end loop;
end;
$$;
