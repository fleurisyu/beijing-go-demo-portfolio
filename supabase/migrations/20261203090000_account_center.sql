begin;
alter table public.profiles drop constraint profiles_role_check,
  add constraint profiles_role_check check (role in ('visitor','guide','admin')),
  add column bio text not null default '' check (length(bio) <= 500),
  add column timezone text not null default 'Asia/Shanghai',
  add column travel_interests text[] not null default '{}' check (cardinality(travel_interests) <= 6),
  add column travel_pace text not null default 'balanced' check (travel_pace in ('relaxed','balanced','packed')),
  add column budget_tier text not null default 'medium' check (budget_tier in ('low','medium','high')),
  add column group_type text not null default 'solo' check (group_type in ('solo','couple','family','friends')),
  add column updated_at timestamptz not null default now();

create schema if not exists bg_account_private;
revoke all on schema bg_account_private from public;
grant usage on schema bg_account_private to authenticated, service_role;
create function bg_account_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
$$;
revoke all on function bg_account_private.is_admin() from public;
grant execute on function bg_account_private.is_admin() to authenticated;
create policy profiles_admin_read on public.profiles for select to authenticated
  using ((select bg_account_private.is_admin()));
grant update (bio,timezone,travel_interests,travel_pace,budget_tier,group_type) on public.profiles to authenticated;

create function bg_account_private.touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists(select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Invalid timezone' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger bg_profile_updated before insert or update on public.profiles
for each row execute function bg_account_private.touch_profile();

create table public.bg_guide_profiles (
  id uuid primary key references public.profiles(id) on delete cascade,
  bio text not null default '' check (length(bio) <= 500),
  university text not null default '' check (length(university) <= 100),
  major text not null default '' check (length(major) <= 100),
  grade text not null default '' check (length(grade) <= 40),
  languages jsonb not null default '[]' check (jsonb_typeof(languages)='array' and jsonb_array_length(languages)<=12
    and not jsonb_path_exists(languages,'$[*] ? (@.type() != "object" || !(exists(@.name)) || !(exists(@.level)) || @.name.type() != "string" || @.level.type() != "string")')),
  specialties text[] not null default '{}' check (cardinality(specialties)<=12),
  service_regions text[] not null default '{}' check (cardinality(service_regions)<=20),
  service_items text[] not null default '{}' check (cardinality(service_items)<=20),
  price_per_hour numeric(10,2) check (price_per_hour >= 0),
  price_per_day numeric(10,2) check (price_per_day >= 0),
  availability date[] not null default '{}' check (cardinality(availability)<=120),
  audit_status text not null default 'pending' check (audit_status in ('approved','pending','rejected')),
  rating numeric(3,2) check (rating between 0 and 5),
  review_count integer not null default 0 check (review_count >= 0)
);
alter table public.bg_guide_profiles enable row level security;
revoke all on public.bg_guide_profiles from public,anon,authenticated;
grant select on public.bg_guide_profiles to authenticated;
grant update (bio,university,major,grade,languages,specialties,service_regions,service_items,
  price_per_hour,price_per_day,availability) on public.bg_guide_profiles to authenticated;
grant all on public.bg_guide_profiles to service_role;
create policy bg_guide_own on public.bg_guide_profiles for select to authenticated using
  (id = (select auth.uid()) and exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role='guide'));
create policy bg_guide_admin_read on public.bg_guide_profiles for select to authenticated using ((select bg_account_private.is_admin()));
create policy bg_guide_edit on public.bg_guide_profiles for update to authenticated using
  (id = (select auth.uid()) and exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role='guide'))
  with check (id = (select auth.uid()));
create function bg_account_private.ensure_guide() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.bg_guide_profiles(id) values(new.id) on conflict(id) do nothing;
  return new;
end $$;
create trigger bg_ensure_guide after insert or update of role on public.profiles
for each row when (new.role='guide') execute function bg_account_private.ensure_guide();
insert into public.bg_guide_profiles(id) select id from public.profiles where role='guide';
notify pgrst, 'reload schema';
commit;
