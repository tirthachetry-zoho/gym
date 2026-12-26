-- Kaustav Fitness: gym khata + member portal schema.
--
-- Roles live in public.profiles (owner, staff, member) and every policy checks
-- them through security definer helpers in the private schema. The Data API
-- serves only public, so the helpers are not reachable over /rest/rpc.
--
-- Role rules:
--   anon            public gym info, plans and the public enquiry form (insert)
--   member          own member row, payments, check-ins, progress and plans
--   staff           members, payments, check-ins, plans and fitness assignments
--   owner           everything above plus enquiries, expenses, reports,
--                   settings, team roles and member linking

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.plans (
  id            bigint generated always as identity primary key,
  name          text not null,
  duration_days integer not null check (duration_days between 1 and 3650),
  price         numeric(10,2) not null check (price >= 0),
  description   text,
  active        boolean not null default true,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint plans_name_length check (char_length(btrim(name)) between 1 and 60)
);

create table public.members (
  id                 bigint generated always as identity primary key,
  full_name          text not null,
  phone              text not null,
  email              text,
  gender             text,
  address            text,
  emergency_contact  text,
  notes              text,
  join_date          date not null default current_date,
  plan_id            bigint references public.plans(id) on delete set null,
  plan_name          text,
  plan_amount        numeric(10,2) not null default 0,
  plan_duration_days integer,
  plan_start         date,
  plan_end           date,
  status             text not null default 'active',
  created_by         text default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint members_name_length check (char_length(btrim(full_name)) between 2 and 100),
  constraint members_phone_format check (phone ~ '^[0-9]{10,15}$'),
  constraint members_gender_valid check (gender is null or gender in ('female', 'male', 'other')),
  constraint members_status_valid check (status in ('active', 'inactive')),
  constraint members_email_valid check (email is null or (char_length(email) between 3 and 200 and email like '%_@_%')),
  constraint members_plan_amount_valid check (plan_amount >= 0),
  constraint members_plan_duration_valid check (plan_duration_days is null or plan_duration_days between 1 and 3650)
);

create index members_phone_idx on public.members (phone);
create index members_plan_end_idx on public.members (plan_end);

create table public.profiles (
  user_id               text primary key references auth."user"(id) on delete cascade,
  full_name             text not null default '',
  email                 text,
  role                  text not null default 'member',
  member_id             bigint references public.members(id) on delete set null,
  deletion_requested_at timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint profiles_role_valid check (role in ('owner', 'staff', 'member'))
);

create index profiles_member_idx on public.profiles (member_id);
create index profiles_role_idx on public.profiles (role);

create table public.payments (
  id           bigint generated always as identity primary key,
  member_id    bigint not null references public.members(id) on delete cascade,
  amount       numeric(10,2) not null check (amount > 0),
  method       text not null default 'cash',
  paid_on      date not null default current_date,
  period_start date,
  period_end   date,
  note         text,
  receipt_no   text,
  recorded_by  text default auth.uid(),
  created_at   timestamptz not null default now(),
  constraint payments_method_valid check (method in ('cash', 'upi', 'card', 'other'))
);

create index payments_member_idx on public.payments (member_id);
create index payments_paid_on_idx on public.payments (paid_on);

create table public.checkins (
  id            bigint generated always as identity primary key,
  member_id     bigint not null references public.members(id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  source        text not null default 'front_desk',
  recorded_by   text default auth.uid(),
  constraint checkins_source_valid check (source in ('front_desk', 'self', 'kiosk'))
);

create index checkins_member_idx on public.checkins (member_id);
create index checkins_time_idx on public.checkins (checked_in_at desc);

create table public.expenses (
  id          bigint generated always as identity primary key,
  category    text not null default 'General',
  amount      numeric(10,2) not null check (amount > 0),
  spent_on    date not null default current_date,
  note        text,
  recorded_by text default auth.uid(),
  created_at  timestamptz not null default now(),
  constraint expenses_category_length check (char_length(btrim(category)) between 1 and 60)
);

create index expenses_spent_on_idx on public.expenses (spent_on);

create table public.assignments (
  id         bigint generated always as identity primary key,
  member_id  bigint not null references public.members(id) on delete cascade,
  kind       text not null,
  title      text not null,
  content    text not null default '',
  created_by text default auth.uid(),
  created_at timestamptz not null default now(),
  constraint assignments_kind_valid check (kind in ('workout', 'diet')),
  constraint assignments_title_length check (char_length(btrim(title)) between 2 and 120)
);

create index assignments_member_idx on public.assignments (member_id);

create table public.progress_logs (
  id           bigint generated always as identity primary key,
  member_id    bigint not null references public.members(id) on delete cascade,
  logged_on    date not null default current_date,
  weight_kg    numeric(5,1),
  waist_cm     numeric(5,1),
  body_fat_pct numeric(4,1),
  chest_cm     numeric(5,1),
  height_cm    numeric(5,1),
  notes        text,
  created_by   text default auth.uid(),
  created_at   timestamptz not null default now(),
  constraint progress_weight_valid check (weight_kg is null or weight_kg between 20 and 400),
  constraint progress_waist_valid check (waist_cm is null or waist_cm between 30 and 250),
  constraint progress_bodyfat_valid check (body_fat_pct is null or body_fat_pct between 2 and 70),
  constraint progress_chest_valid check (chest_cm is null or chest_cm between 40 and 250),
  constraint progress_height_valid check (height_cm is null or height_cm between 80 and 250)
);

create index progress_member_idx on public.progress_logs (member_id);

create table public.gym_settings (
  id                smallint primary key default 1,
  gym_name          text not null default 'Kaustav Fitness',
  tagline           text not null default 'Strength for every body.',
  address           text not null default 'Chapakhowa, Sadiya, Assam',
  phone             text not null default '',
  email             text not null default '',
  upi_id            text not null default '',
  upi_name          text not null default 'Kaustav Fitness',
  reminder_template text not null default 'Namaste {name}, this is {gym}. Your membership ended on {end} and Rs {amount} is pending. Please renew at the front desk or pay via UPI. Thank you!',
  updated_at        timestamptz not null default now(),
  constraint gym_settings_single_row check (id = 1)
);

-- The public enquiry form predates the management app: add the workflow
-- fields the owner uses to follow up.
alter table public.enquiries add column status text not null default 'new';
alter table public.enquiries add column follow_up_on date;
alter table public.enquiries add column updated_at timestamptz not null default now();
alter table public.enquiries
  add constraint enquiries_status_valid check (status in ('new', 'contacted', 'joined', 'closed'));

-- ---------------------------------------------------------------------------
-- Helper functions (private schema: not exposed through the Data API)
-- ---------------------------------------------------------------------------

create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.role = 'owner' from public.profiles p where p.user_id = (select auth.uid())),
    false
  )
$$;

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.role in ('owner', 'staff') from public.profiles p where p.user_id = (select auth.uid())),
    false
  )
$$;

create or replace function private.my_member_id() returns bigint
language sql stable security definer set search_path = ''
as $$
  select p.member_id from public.profiles p where p.user_id = (select auth.uid())
$$;

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

-- Never let the last owner be demoted: the gym would lose its administrator.
create or replace function private.guard_last_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'owner' and new.role is distinct from 'owner' then
    if not exists (
      select 1 from public.profiles p where p.role = 'owner' and p.user_id <> old.user_id
    ) then
      raise exception 'At least one owner is required' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on function private.is_owner() from public;
revoke all on function private.is_staff() from public;
revoke all on function private.my_member_id() from public;
revoke all on function private.touch_updated_at() from public;
revoke all on function private.guard_last_owner() from public;
grant execute on function private.is_owner() to authenticated;
grant execute on function private.is_staff() to authenticated;
grant execute on function private.my_member_id() to authenticated;

-- ---------------------------------------------------------------------------
-- Public RPCs callable by signed-in users
-- ---------------------------------------------------------------------------

-- Promote the caller to owner only while the gym has no owner yet. Used once,
-- right after the first account signs up.
create or replace function public.claim_owner() returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid text := (select auth.uid());
begin
  if v_uid is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(48201937);
  if exists (select 1 from public.profiles p where p.role = 'owner') then
    return false;
  end if;
  update public.profiles set role = 'owner' where user_id = v_uid;
  return found;
end
$$;

-- A member (or any signed-in user) asks the owner to erase their data.
create or replace function public.request_account_deletion() returns void
language sql security definer set search_path = ''
as $$
  update public.profiles
  set deletion_requested_at = coalesce(deletion_requested_at, now())
  where user_id = (select auth.uid());
$$;

revoke all on function public.claim_owner() from public;
revoke all on function public.request_account_deletion() from public;
grant execute on function public.claim_owner() to authenticated;
grant execute on function public.request_account_deletion() to authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.gym_settings enable row level security;
alter table public.plans enable row level security;
alter table public.members enable row level security;
alter table public.profiles enable row level security;
alter table public.payments enable row level security;
alter table public.checkins enable row level security;
alter table public.expenses enable row level security;
alter table public.assignments enable row level security;
alter table public.progress_logs enable row level security;
alter table public.enquiries enable row level security;

-- gym_settings: public read (used on receipts and the login page), owner write.
create policy "settings_select_all" on public.gym_settings
  for select to anon, authenticated using (id = 1);
create policy "settings_update_owner" on public.gym_settings
  for update to authenticated using (private.is_owner()) with check (private.is_owner());
grant select on public.gym_settings to anon, authenticated;
grant update (gym_name, tagline, address, phone, email, upi_id, upi_name, reminder_template)
  on public.gym_settings to authenticated;

-- plans: active plans are public; staff manage all plans.
create policy "plans_select_public" on public.plans
  for select to anon using (active);
create policy "plans_select_active_members" on public.plans
  for select to authenticated using (active);
create policy "plans_select_staff" on public.plans
  for select to authenticated using (private.is_staff());
create policy "plans_insert_staff" on public.plans
  for insert to authenticated with check (private.is_staff());
create policy "plans_update_staff" on public.plans
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "plans_delete_staff" on public.plans
  for delete to authenticated using (private.is_staff());
grant select on public.plans to anon, authenticated;
grant insert, update, delete on public.plans to authenticated;

-- profiles: each user reads their own row, owners read and manage every row.
create policy "profiles_select_self_or_owner" on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_owner());
create policy "profiles_insert_self" on public.profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'member'
    and member_id is null
    and deletion_requested_at is null
  );
create policy "profiles_update_owner" on public.profiles
  for update to authenticated using (private.is_owner()) with check (private.is_owner());
grant select on public.profiles to authenticated;
grant insert (user_id, full_name, email) on public.profiles to authenticated;
grant update (full_name, role, member_id, deletion_requested_at) on public.profiles to authenticated;

-- members: staff manage everyone; a member reads only their own record.
create policy "members_select_staff_or_self" on public.members
  for select to authenticated using (private.is_staff() or id = private.my_member_id());
create policy "members_insert_staff" on public.members
  for insert to authenticated with check (private.is_staff());
create policy "members_update_staff" on public.members
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "members_delete_staff" on public.members
  for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.members to authenticated;

-- payments: staff record and correct fees; members see their own receipts.
create policy "payments_select_staff_or_self" on public.payments
  for select to authenticated using (private.is_staff() or member_id = private.my_member_id());
create policy "payments_insert_staff" on public.payments
  for insert to authenticated with check (private.is_staff());
create policy "payments_update_staff" on public.payments
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "payments_delete_staff" on public.payments
  for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.payments to authenticated;

-- checkins: staff record front-desk entries; members may check themselves in.
create policy "checkins_select_staff_or_self" on public.checkins
  for select to authenticated using (private.is_staff() or member_id = private.my_member_id());
create policy "checkins_insert_staff_or_self" on public.checkins
  for insert to authenticated
  with check (
    private.is_staff()
    or (member_id = private.my_member_id() and source = 'self')
  );
create policy "checkins_update_staff" on public.checkins
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "checkins_delete_staff" on public.checkins
  for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.checkins to authenticated;

-- expenses: owner only.
create policy "expenses_select_owner" on public.expenses
  for select to authenticated using (private.is_owner());
create policy "expenses_insert_owner" on public.expenses
  for insert to authenticated with check (private.is_owner());
create policy "expenses_update_owner" on public.expenses
  for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "expenses_delete_owner" on public.expenses
  for delete to authenticated using (private.is_owner());
grant select, insert, update, delete on public.expenses to authenticated;

-- assignments: staff prescribe workouts and diet charts; members read their own.
create policy "assignments_select_staff_or_self" on public.assignments
  for select to authenticated using (private.is_staff() or member_id = private.my_member_id());
create policy "assignments_insert_staff" on public.assignments
  for insert to authenticated with check (private.is_staff());
create policy "assignments_update_staff" on public.assignments
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "assignments_delete_staff" on public.assignments
  for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.assignments to authenticated;

-- progress_logs: staff and the member themselves keep the progress record.
create policy "progress_select_staff_or_self" on public.progress_logs
  for select to authenticated using (private.is_staff() or member_id = private.my_member_id());
create policy "progress_insert_staff_or_self" on public.progress_logs
  for insert to authenticated
  with check (private.is_staff() or member_id = private.my_member_id());
create policy "progress_update_staff_or_self" on public.progress_logs
  for update to authenticated
  using (private.is_staff() or member_id = private.my_member_id())
  with check (private.is_staff() or member_id = private.my_member_id());
create policy "progress_delete_staff_or_self" on public.progress_logs
  for delete to authenticated using (private.is_staff() or member_id = private.my_member_id());
grant select, insert, update, delete on public.progress_logs to authenticated;

-- enquiries: the public insert policy stays; the owner works the follow-up list.
create policy "enquiries_owner_select" on public.enquiries
  for select to authenticated using (private.is_owner());
create policy "enquiries_owner_insert" on public.enquiries
  for insert to authenticated with check (private.is_owner());
create policy "enquiries_owner_update" on public.enquiries
  for update to authenticated using (private.is_owner()) with check (private.is_owner());
create policy "enquiries_owner_delete" on public.enquiries
  for delete to authenticated using (private.is_owner());
grant select, insert, update, delete on public.enquiries to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger members_touch_updated_at
  before update on public.members
  for each row execute function private.touch_updated_at();

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

create trigger gym_settings_touch_updated_at
  before update on public.gym_settings
  for each row execute function private.touch_updated_at();

create trigger enquiries_touch_updated_at
  before update on public.enquiries
  for each row execute function private.touch_updated_at();

create trigger profiles_guard_last_owner
  before update of role on public.profiles
  for each row execute function private.guard_last_owner();

-- ---------------------------------------------------------------------------
-- Seed data: gym settings row and the default membership plans
-- ---------------------------------------------------------------------------

insert into public.gym_settings (id) values (1) on conflict (id) do nothing;

insert into public.plans (name, duration_days, price, description, sort_order) values
  ('Monthly', 30, 1200, 'Full gym access for 30 days.', 1),
  ('Quarterly', 90, 3200, 'Three months of training, billed once.', 2),
  ('Half-yearly', 180, 6000, 'Six months of strength, cardio and classes.', 3),
  ('Annual', 365, 10800, 'Best value: a full year of fitness.', 4);
