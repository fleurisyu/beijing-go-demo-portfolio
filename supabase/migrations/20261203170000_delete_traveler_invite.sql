begin;
create function public.delete_traveler_invite(invite_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin_owner() then raise insufficient_privilege; end if;
  delete from bg_account_private.traveler_invites where id=invite_id;
  return found;
end $$;
revoke all on function public.delete_traveler_invite(uuid) from public, anon, authenticated;
grant execute on function public.delete_traveler_invite(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
