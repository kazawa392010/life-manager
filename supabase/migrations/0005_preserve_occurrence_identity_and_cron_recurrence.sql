-- Keep original occurrence identity independent from its rescheduled display date.
alter table public.task_occurrences
  add column if not exists source_occurrence_date date;

update public.task_occurrences
   set source_occurrence_date = occurrence_date
 where source_occurrence_date is null;

alter table public.task_occurrences
  alter column source_occurrence_date set not null;

alter table public.task_occurrences
  drop constraint if exists task_occurrences_task_id_occurrence_date_key;

alter table public.task_occurrences
  add constraint task_occurrences_task_id_source_occurrence_date_key
  unique (task_id, source_occurrence_date);

create index if not exists idx_occurrences_user_source_date
  on public.task_occurrences (user_id, source_occurrence_date);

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

    new.source_occurrence_date := new.occurrence_date;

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

  if new.source_occurrence_date is distinct from old.source_occurrence_date then
    raise exception 'Ngày gốc của lượt công việc không thể thay đổi sau khi tạo.'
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
        on conflict do nothing;
      end if;

    elsif t.kind = 'daily' then
      d := greatest(p_start_date, t.created_at::date);
      while d <= least(p_end_date, coalesce((t.recurrence ->> 'recurrenceEndDate')::date, p_end_date)) loop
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
        on conflict do nothing;
        d := d + 1;
      end loop;

    elsif t.kind in ('weekly', 'custom_days') then
      d := greatest(p_start_date, t.created_at::date);
      while d <= least(p_end_date, coalesce((t.recurrence ->> 'recurrenceEndDate')::date, p_end_date)) loop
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
          on conflict do nothing;
        end if;
        d := d + 1;
      end loop;

    elsif t.kind = 'date_range' then
      if (t.recurrence ->> 'rangeStart') is not null and (t.recurrence ->> 'rangeEnd') is not null then
        d := greatest(p_start_date, (t.recurrence ->> 'rangeStart')::date);
        while d <= least(p_end_date, (t.recurrence ->> 'rangeEnd')::date, coalesce((t.recurrence ->> 'recurrenceEndDate')::date, p_end_date)) loop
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
          on conflict do nothing;
          d := d + 1;
        end loop;
      end if;
    end if;
  end loop;
end;
$$;
