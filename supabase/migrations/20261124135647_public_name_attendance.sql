-- Public attendance records use the name entered by the employee instead of an Auth account.
-- Existing authenticated attendance remains linked by employee_id and is not changed.
alter table public.attendance
  alter column employee_id drop not null,
  add column if not exists employee_name text,
  add column if not exists employee_name_normalized text;

alter table public.attendance_events
  alter column employee_id drop not null,
  add column if not exists employee_name text;

alter table public.attendance
  add constraint attendance_public_name_required
  check (employee_id is not null or (employee_name is not null and employee_name_normalized is not null));

alter table public.attendance_events
  add constraint attendance_event_public_name_required
  check (employee_id is not null or employee_name is not null);

create unique index if not exists attendance_public_name_date_key
  on public.attendance (employee_name_normalized, work_date)
  where employee_id is null;

create index if not exists attendance_public_name_date_lookup
  on public.attendance (employee_name_normalized, work_date desc)
  where employee_id is null;
