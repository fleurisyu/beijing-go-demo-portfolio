begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null default '' check (char_length(display_name) <= 24),
  locale text not null default 'en' check (locale in ('en', 'zh')),
  role text not null default 'visitor' check (role = 'visitor'),
  created_at timestamptz not null default now()
);

create table public.saved_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_json jsonb not null check (jsonb_typeof(plan_json) = 'object'),
  created_at timestamptz not null default now()
);

create table public.guide_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  guide_id text check (guide_id is null or char_length(btrim(guide_id)) between 1 and 64),
  trip_json jsonb not null check (jsonb_typeof(trip_json) = 'object'),
  contact text not null check (char_length(btrim(contact)) between 1 and 320),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create index saved_plans_user_created_idx on public.saved_plans (user_id, created_at desc);
create index guide_requests_user_created_idx on public.guide_requests (user_id, created_at desc);
create index feedback_user_created_idx on public.feedback (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.saved_plans enable row level security;
alter table public.guide_requests enable row level security;
alter table public.feedback enable row level security;

revoke all on public.profiles, public.saved_plans, public.guide_requests, public.feedback
  from public, anon, authenticated;
grant select on public.profiles, public.saved_plans, public.guide_requests, public.feedback
  to authenticated;
grant update (display_name, locale) on public.profiles to authenticated;
grant insert (user_id, plan_json), update (plan_json), delete on public.saved_plans to authenticated;
grant insert (user_id, guide_id, trip_json, contact) on public.guide_requests to authenticated;
grant insert (user_id, message) on public.feedback to authenticated;
grant all on public.profiles, public.saved_plans, public.guide_requests, public.feedback to service_role;

create policy profiles_select_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy saved_plans_select_own on public.saved_plans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy saved_plans_insert_own on public.saved_plans for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy saved_plans_update_own on public.saved_plans for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy saved_plans_delete_own on public.saved_plans for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy guide_requests_select_own on public.guide_requests for select to authenticated
  using ((select auth.uid()) = user_id);
create policy guide_requests_insert_own on public.guide_requests for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy feedback_select_own on public.feedback for select to authenticated
  using ((select auth.uid()) = user_id);
create policy feedback_insert_own on public.feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- The operator enrolls each Beta visitor by creating a profile for the
-- invited Auth user. Existing Auth users do not gain Beta access automatically.

commit;
