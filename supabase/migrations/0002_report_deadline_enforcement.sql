-- Enforce the reporting cutoff for task outcomes on the database side.
-- The app's client checks provide immediate feedback; this trigger is the
-- authoritative barrier for all authenticated update paths.
create or replace function public.enforce_task_report_deadline()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_deadline text;
  v_timezone text;
  v_local_now timestamp without time zone;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status not in ('completed', 'skipped', 'postponed')
     or old.status not in ('pending', 'in_progress') then
    return new;
  end if;

  select t.recurrence ->> 'dailyDueTime'
    into v_deadline
    from public.tasks t
   where t.id = new.task_id
     and t.user_id = new.user_id;

  -- Previous-day occurrences close at midnight; same-day cutoffs are optional.
  select coalesce(p.timezone, 'Asia/Ho_Chi_Minh')
    into v_timezone
    from public.user_preferences p
   where p.user_id = new.user_id;
  v_timezone := coalesce(v_timezone, 'Asia/Ho_Chi_Minh');

  v_local_now := timezone(v_timezone, now());

  if new.occurrence_date < v_local_now::date
     or (
       new.occurrence_date = v_local_now::date
       and v_deadline ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       and v_local_now::time >= v_deadline::time
     ) then
    if v_deadline ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Đã hết hạn báo cáo. Thời hạn báo cáo là %; hệ thống không nhận kết quả sau thời điểm này.', v_deadline
        using errcode = '22023';
    else
      raise exception 'Đã hết hạn báo cáo cho ngày thực hiện này. Hệ thống không nhận kết quả sau khi ngày kết thúc.'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists task_occurrences_report_deadline_guard on public.task_occurrences;

create trigger task_occurrences_report_deadline_guard
before update of status on public.task_occurrences
for each row
execute function public.enforce_task_report_deadline();
