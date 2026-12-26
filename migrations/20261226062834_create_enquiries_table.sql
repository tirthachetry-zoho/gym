-- Sadiya Gym & Fitness: public enquiry form table.
-- Signed-out visitors (anon role) may only INSERT validated rows.
-- There are no select, update or delete grants for anon, so enquiries can only
-- be read by the gym owner through `aws amplifygen3 db query` (admin role).

create table public.enquiries (
  id             bigint generated always as identity primary key,
  name           text not null,
  phone          text not null,
  interest       text not null default 'General enquiry',
  preferred_time text not null default 'flexible',
  message        text,
  created_at     timestamptz not null default now(),
  constraint enquiries_name_length check (char_length(btrim(name)) between 2 and 100),
  constraint enquiries_phone_format check (phone ~ '^[0-9]{10,15}$'),
  constraint enquiries_interest_length check (char_length(btrim(interest)) between 1 and 80),
  constraint enquiries_preferred_time_valid check (preferred_time in ('morning', 'evening', 'flexible')),
  constraint enquiries_message_length check (message is null or char_length(message) <= 1000)
);

alter table public.enquiries enable row level security;

-- One policy per operation: only INSERT, only for anon, only valid values.
create policy "enquiries_public_insert" on public.enquiries
  for insert
  to anon
  with check (
    char_length(btrim(name)) between 2 and 100
    and phone ~ '^[0-9]{10,15}$'
    and char_length(btrim(interest)) between 1 and 80
    and preferred_time in ('morning', 'evening', 'flexible')
    and (message is null or char_length(message) <= 1000)
  );

grant insert on public.enquiries to anon;
grant usage on sequence public.enquiries_id_seq to anon;
