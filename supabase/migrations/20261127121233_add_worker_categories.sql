-- Categories are shared with the public attendance form, while edits remain admin-only.
create table public.worker_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.worker_categories enable row level security;
grant select on public.worker_categories to anon, authenticated;
grant insert, update, delete on public.worker_categories to authenticated;

create policy worker_categories_read_active
  on public.worker_categories for select
  to anon, authenticated
  using (is_active);

create policy worker_categories_admin_manage
  on public.worker_categories for all
  to authenticated
  using (is_admin())
  with check (is_admin());

alter table public.attendance
  add column worker_category_id uuid references public.worker_categories(id) on delete set null,
  add column worker_category_name text;

alter table public.attendance_events
  add column worker_category_name text;

create index attendance_worker_category_id_idx
  on public.attendance(worker_category_id);

insert into public.worker_categories (name, description)
values
  ('Tukang', 'Pekerja dengan keterampilan pertukangan.'),
  ('Buruh', 'Pekerja umum di lokasi proyek.')
on conflict (name) do nothing;
