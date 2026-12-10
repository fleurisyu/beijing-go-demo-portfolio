begin;

-- Existing applications have no recorded submission time.
alter table public.bg_guide_profiles add column submitted_at timestamptz;
alter table public.bg_guide_profiles alter column submitted_at set default now();

create function public.review_guide_application(application_id uuid, decision text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not bg_account_private.is_admin() then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if decision is null or decision not in ('approved', 'rejected') then
    raise exception 'Invalid decision' using errcode = '22023';
  end if;
  update public.bg_guide_profiles g
     set audit_status = decision
   where g.id = application_id and g.audit_status = 'pending'
     and exists (select 1 from public.profiles p where p.id = g.id and p.role = 'visitor');
  return found;
end
$$;
revoke all on function public.review_guide_application(uuid, text) from public, anon, authenticated;
grant execute on function public.review_guide_application(uuid, text) to authenticated;
notify pgrst, 'reload schema';
commit;
