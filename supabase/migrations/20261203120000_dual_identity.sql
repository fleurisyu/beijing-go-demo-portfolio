begin;

-- 首次登录是否已选择身份（游客 / 导游）
alter table public.profiles add column if not exists onboarded boolean not null default false;
grant update (onboarded) on public.profiles to authenticated;

-- 允许本人提交导游申请：只能写业务字段，审核状态由默认值与运营维护
grant insert (id, bio, university, major, grade, languages, specialties,
  service_regions, service_items, price_per_hour, price_per_day, availability)
  on public.bg_guide_profiles to authenticated;

drop policy if exists bg_guide_apply on public.bg_guide_profiles;
create policy bg_guide_apply on public.bg_guide_profiles for insert to authenticated
  with check (id = (select auth.uid()) and audit_status = 'pending');

-- 申请期间本人可以读取、修改自己的资料（含 pending / rejected）
drop policy if exists bg_guide_own on public.bg_guide_profiles;
create policy bg_guide_own on public.bg_guide_profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists bg_guide_edit on public.bg_guide_profiles;
create policy bg_guide_edit on public.bg_guide_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 审核通过后自动升级为导游
create or replace function bg_account_private.promote_approved_guide() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set role = 'guide'
  where id = new.id and role = 'visitor';
  return new;
end $$;
revoke all on function bg_account_private.promote_approved_guide() from public;

drop trigger if exists bg_guide_approved on public.bg_guide_profiles;
create trigger bg_guide_approved
after update of audit_status on public.bg_guide_profiles
for each row when (new.audit_status = 'approved')
execute function bg_account_private.promote_approved_guide();

notify pgrst, 'reload schema';
commit;
