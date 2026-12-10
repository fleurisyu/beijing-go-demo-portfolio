begin;
create table bg_account_private.traveler_invites (
  id uuid primary key default gen_random_uuid(),
  digest bytea unique not null,
  suffix text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  reserved_email bytea,
  revoked_at timestamptz,
  used_at timestamptz
);
alter table bg_account_private.traveler_invites enable row level security;
revoke all on bg_account_private.traveler_invites from public,anon,authenticated;
create index traveler_invites_email on bg_account_private.traveler_invites(reserved_email)
  where used_at is null and revoked_at is null;

create function public.issue_traveler_invite() returns text
language plpgsql security definer set search_path='' as $$
declare token text := replace(gen_random_uuid()::text,'-','');
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  insert into bg_account_private.traveler_invites(digest,suffix)
    values(sha256(convert_to(token,'UTF8')),right(token,6));
  return token;
end $$;

create function public.list_traveler_invites()
returns table(id uuid,suffix text,created_at timestamptz,expires_at timestamptz,state text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  return query select i.id,i.suffix,i.created_at,i.expires_at,case
    when i.used_at is not null then 'used' when i.revoked_at is not null then 'revoked'
    when i.expires_at<=now() then 'expired' when i.reserved_email is not null then 'reserved'
    else 'ready' end from bg_account_private.traveler_invites i
    order by (i.used_at is null and i.revoked_at is null and i.expires_at>now()) desc,i.created_at desc;
end $$;

create function public.revoke_traveler_invite(invite_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  update bg_account_private.traveler_invites set revoked_at=now(), reserved_email=null where id=invite_id
    and revoked_at is null and used_at is null and expires_at>now();
  return found;
end $$;

-- Called only by the registration function. A delivery failure can retry for the same address.
create function public.reserve_traveler_invite(invite_code text,address text) returns text
language plpgsql security definer set search_path='' as $$
declare email_key text := lower(btrim(address));
begin
  perform 1 from bg_account_private.traveler_invites
    where digest=sha256(convert_to(lower(invite_code),'UTF8'))
      and used_at is null and revoked_at is null and expires_at>now()
      and (reserved_email is null or reserved_email=sha256(convert_to(email_key,'UTF8'))) for update;
  if not found then return 'invalid'; end if;
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id where lower(u.email)=email_key) then
    update bg_account_private.traveler_invites set reserved_email=sha256(convert_to(email_key,'UTF8'))
      where digest=sha256(convert_to(lower(invite_code),'UTF8'));
  end if;
  if exists(select 1 from auth.users u where lower(u.email)=email_key and u.email_confirmed_at is not null)
    then return 'login'; end if;
  if exists(select 1 from auth.users u where lower(u.email)=email_key) then return 'confirm'; end if;
  return 'create';
end $$;

-- Called after OTP login. Both the UID and verified email come from Auth.
create function public.complete_traveler_invite() returns boolean
language plpgsql security definer set search_path='' as $$
declare who uuid := auth.uid(); email_key text; ticket uuid;
begin
  select lower(email) into email_key from auth.users
    where id=who and email_confirmed_at is not null for update;
  if email_key is null then return false; end if;
  if exists(select 1 from public.profiles where id=who) then return true; end if;
  select id into ticket from bg_account_private.traveler_invites
    where reserved_email=sha256(convert_to(email_key,'UTF8')) and revoked_at is null and used_at is null and expires_at>now()
    order by created_at,id limit 1 for update;
  if ticket is null then return false; end if;
  insert into public.profiles(id,email,role,onboarded) values(who,email_key,'visitor',true);
  update bg_account_private.traveler_invites set used_at=now(), reserved_email=null where id=ticket;
  return true;
end $$;

revoke all on function public.issue_traveler_invite(),public.list_traveler_invites(),
  public.revoke_traveler_invite(uuid),public.complete_traveler_invite(),
  public.reserve_traveler_invite(text,text) from public,anon,authenticated;
grant execute on function public.issue_traveler_invite(),public.list_traveler_invites(),
  public.revoke_traveler_invite(uuid),public.complete_traveler_invite() to authenticated;
grant execute on function public.reserve_traveler_invite(text,text) to service_role;
notify pgrst,'reload schema';
commit;
