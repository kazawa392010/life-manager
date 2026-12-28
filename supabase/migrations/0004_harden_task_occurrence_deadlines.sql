-- Freeze the per-occurrence reporting cutoff and close every write path
-- that could turn an expired occurrence into a completed/skipped report.
alter table public.task_occurrences
  add column if not exists report_deadline time without time zone;

update public.task_occurrences o
   set report_deadline = case
     when (t.recurrence ->> 'dailyDueTime') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       then (t.recurrence ->> 'dailyDueTime')::time
     else null
   end
  from public.tasks t
 where t.id = o.task_id
   and t.user_id = o.user_id;

create or replace function public.enforce_task_report_deadline()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
declare
  v_timezone text;
  v_local_now timestamp without time zone;
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'pending' then
      raise exception 'Lượt công việc mới phải bắt đầu ở trạng thái chưa thực hiện.'
        using errcode = '22023';
    end if;

    select case
      when (t.recurrence ->> 'dailyDueTime') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        then (t.recurrence ->> 'dailyDueTime')::time
      else null
    end
      into new.report_deadline
      from public.tasks t
     where t.id = new.task_id
       and t.user_id = new.user_id;

    if not found then
      raise exception 'Không tìm thấy mẫu công việc thuộc tài khoản này.'
        using errcode = '22023';
    end if;
    return new;
  end if;

  if new.task_id is distinct from old.task_id
     or new.user_id is distinct from old.user_id then
    raise exception 'Không thể chuyển lượt công việc sang mẫu hoặc tài khoản khác.'
      using errcode = '22023';
  end if;

  if new.report_deadline is distinct from old.report_deadline then
    raise exception 'Hạn báo cáo của lượt công việc không thể thay đổi sau khi tạo.'
      using errcode = '22023';
  end if;

  if new.occurrence_date is distinct from old.occurrence_date then
    if new.occurrence_date > old.occurrence_date
       and new.status = 'postponed'
       and old.status in ('pending', 'in_progress', 'postponed') then
      return new;
    end if;
    raise exception 'Chỉ được dời lượt công việc sang ngày sau bằng thao tác hoãn lịch.'
      using errcode = '22023';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status in ('completed', 'skipped') then
    raise exception 'Lượt công việc đã chốt kết quả và không thể thay đổi trạng thái.'
      using errcode = '22023';
  end if;

  if new.status not in ('completed', 'skipped', 'postponed')
     or old.status not in ('pending', 'in_progress', 'postponed') then
    return new;
  end if;

  select coalesce(p.timezone, 'Asia/Ho_Chi_Minh')
    into v_timezone
    from public.user_preferences p
   where p.user_id = old.user_id;
  v_timezone := coalesce(v_timezone, 'Asia/Ho_Chi_Minh');

  if not exists (select 1 from pg_timezone_names z where z.name = v_timezone) then
    v_timezone := 'Asia/Ho_Chi_Minh';
  end if;

  v_local_now := timezone(v_timezone, now());

  if new.occurrence_date < v_local_now::date
     or (
       new.occurrence_date = v_local_now::date
       and new.report_deadline is not null
       and v_local_now::time >= new.report_deadline
     ) then
    if new.report_deadline is not null then
      raise exception 'Đã hết hạn báo cáo. Thời hạn báo cáo là %; hệ thống không nhận kết quả sau thời điểm này.',
        to_char(new.report_deadline, 'HH24:MI')
        using errcode = '22023';
    else
      raise exception 'Đã hết hạn báo cáo cho ngày thực hiện này. Hệ thống không nhận kết quả sau khi ngày kết thúc.'
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists task_occurrences_report_deadline_guard on public.task_occurrences;
create trigger task_occurrences_report_deadline_guard
before insert or update on public.task_occurrences
for each row
execute function public.enforce_task_report_deadline();
