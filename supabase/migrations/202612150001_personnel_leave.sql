begin;
-- NULL preserves unknown legacy information; never backfill a fictional start/balance.
alter table public.employees
  add column start_date date,
  add column leave_tracking_start date,
  add column leave_opening_balance numeric(10,2),
  add constraint employees_leave_opening_pair check (
    (leave_tracking_start is null and leave_opening_balance is null) or
    (leave_tracking_start is not null and leave_opening_balance is not null
      and leave_opening_balance >= 0 and mod(leave_opening_balance,0.5)=0
      and extract(day from leave_tracking_start)=1
      and (start_date is null or leave_tracking_start >= date_trunc('month',start_date)::date))
  );
alter table public.absences
  add column duration text not null default 'full'
  constraint absences_duration_check check (duration in ('full','half'));
-- Allocation is computed chronologically from intent, never persisted as stale balances.
-- Existing (employee_id,date) uniqueness and FK RESTRICT are unchanged.
create function public.check_absence_employment_date() returns trigger
language plpgsql set search_path = '' as $$
declare employee_start date;
begin
  select start_date into employee_start from public.employees where id=new.employee_id for update;
  if employee_start is not null and new.date < employee_start then
    raise exception 'absence_before_start_date' using errcode='P0001';
  end if;
  return new;
end;
$$;
create trigger absences_employment_date before insert or update on public.absences
for each row execute function public.check_absence_employment_date();
create function public.check_employee_history_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.start_date is not null and exists (
    select 1 from public.absences where employee_id=new.id and date<new.start_date
  ) then
    raise exception 'start_date_after_existing_absence' using errcode='P0001';
  end if;
  return new;
end;
$$;
create trigger employees_history_dates before update of start_date on public.employees
for each row execute function public.check_employee_history_dates();
commit;
