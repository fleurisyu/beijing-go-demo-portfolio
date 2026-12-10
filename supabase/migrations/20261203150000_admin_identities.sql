begin;

alter table public.profiles
  add column can_review boolean not null default false,
  add column visitor_active boolean not null default true;

-- This non-cascading reference also protects the owner's shared Auth identity.
create table bg_account_private.admin_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references public.profiles(id) on delete restrict
);
-- Set the initial owner privately after validating the deployment account.

create table bg_account_private.admin_grant_history (
  granted_at timestamptz not null default now(),
  granted_by uuid not null,
  granted_to uuid not null
);
revoke all on bg_account_private.admin_owner, bg_account_private.admin_grant_history
  from public, anon, authenticated;

update public.profiles p set can_review=true where role='admin'
  or exists(select 1 from bg_account_private.admin_owner o where o.user_id=p.id);
update public.profiles p set role=case when exists (
  select 1 from public.bg_guide_profiles g where g.id=p.id and g.audit_status='approved'
) then 'guide' else 'visitor' end where role='admin';

create or replace function bg_account_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and (can_review or role='admin'))
$$;

create function public.is_admin_owner() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from bg_account_private.admin_owner where user_id=auth.uid())
$$;

-- First call resolves the verified email. Confirmation must match the same UUID.
create function public.manage_admin_grant(target_email text, confirmed_id uuid default null)
returns table(account_id uuid, email text, display_name text, granted boolean)
language plpgsql security definer set search_path='' as $$
declare target record;
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  select p.id,u.email as address,p.display_name as nickname,(p.can_review or p.role='admin') as already_admin
    into strict target from public.profiles p join auth.users u on u.id=p.id
    where lower(u.email)=lower(btrim(target_email)) and u.email_confirmed_at is not null
    for update of p,u;
  if confirmed_id is not null then
    if confirmed_id <> target.id then raise exception 'Account changed'; end if;
    if not target.already_admin then
      update public.profiles set can_review=true where id=target.id;
      insert into bg_account_private.admin_grant_history(granted_by,granted_to)
      values(auth.uid(),target.id);
    end if;
  end if;
  return query select target.id::uuid,target.address::text,target.nickname::text,
    (confirmed_id is not null or target.already_admin);
end $$;

create function public.change_demo_identity(identity_name text, enable_identity boolean, confirmation text)
returns void language plpgsql security definer set search_path='' as $$
declare who uuid := auth.uid();
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  if enable_identity is null or (not enable_identity and confirmation is distinct from 'DELETE') then
    raise exception 'Confirmation required';
  end if;
  perform 1 from public.profiles where id=who for update;
  if identity_name='visitor' then
    update public.profiles set visitor_active=enable_identity where id=who;
    if not enable_identity then
      delete from public.saved_plans where user_id=who;
      delete from public.guide_requests where user_id=who;
      update public.profiles set bio=default,travel_interests=default,travel_pace=default,
        budget_tier=default,group_type=default where id=who;
    end if;
  elsif identity_name='guide' then
    if enable_identity then
      insert into public.bg_guide_profiles(id) values(who) on conflict(id) do nothing;
    else
      delete from public.bg_guide_profiles where id=who;
      update public.profiles set role='visitor' where id=who;
    end if;
  else raise exception 'Invalid identity';
  end if;
end $$;
revoke all on function public.manage_admin_grant(text,uuid), public.change_demo_identity(text,boolean,text),
  public.is_admin_owner() from public,anon,authenticated;
grant execute on function public.manage_admin_grant(text,uuid), public.change_demo_identity(text,boolean,text),
  public.is_admin_owner() to authenticated;

create policy active_traveler_plans on public.saved_plans as restrictive for all to authenticated
using (exists(select 1 from public.profiles where id=auth.uid() and visitor_active))
with check (exists(select 1 from public.profiles where id=auth.uid() and visitor_active));
create policy active_traveler_requests on public.guide_requests as restrictive for all to authenticated
using (exists(select 1 from public.profiles where id=auth.uid() and visitor_active))
with check (exists(select 1 from public.profiles where id=auth.uid() and visitor_active));
notify pgrst,'reload schema';
commit;
