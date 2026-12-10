begin;

-- 价格改成区间：新增最低/最高四列
alter table public.bg_guide_profiles
  add column if not exists price_per_hour_min numeric(10,2) check (price_per_hour_min >= 0),
  add column if not exists price_per_hour_max numeric(10,2) check (price_per_hour_max >= 0),
  add column if not exists price_per_day_min numeric(10,2) check (price_per_day_min >= 0),
  add column if not exists price_per_day_max numeric(10,2) check (price_per_day_max >= 0);

-- 把旧的单值迁到区间，然后删除旧列（可重复执行）
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bg_guide_profiles' and column_name = 'price_per_hour'
  ) then
    update public.bg_guide_profiles
      set price_per_hour_min = coalesce(price_per_hour_min, price_per_hour),
          price_per_hour_max = coalesce(price_per_hour_max, price_per_hour),
          price_per_day_min = coalesce(price_per_day_min, price_per_day),
          price_per_day_max = coalesce(price_per_day_max, price_per_day);
    alter table public.bg_guide_profiles drop column price_per_hour, drop column price_per_day;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bg_guide_price_range' and conrelid = 'public.bg_guide_profiles'::regclass
  ) then
    alter table public.bg_guide_profiles add constraint bg_guide_price_range check (
      (price_per_hour_min is null or price_per_hour_max is null or price_per_hour_max >= price_per_hour_min) and
      (price_per_day_min is null or price_per_day_max is null or price_per_day_max >= price_per_day_min)
    );
  end if;
end $$;

-- 本人可写这些新字段
grant insert (id, bio, university, major, grade, languages, specialties,
  service_regions, service_items, price_per_hour_min, price_per_hour_max,
  price_per_day_min, price_per_day_max, availability)
  on public.bg_guide_profiles to authenticated;
grant update (bio, university, major, grade, languages, specialties, service_regions, service_items,
  price_per_hour_min, price_per_hour_max, price_per_day_min, price_per_day_max, availability)
  on public.bg_guide_profiles to authenticated;

-- 公开导游摘要（返回类型变了，先删后建）
drop function if exists public.list_public_guides();
create function public.list_public_guides()
returns table (
  id uuid,
  display_name text,
  bio text,
  university text,
  major text,
  grade text,
  languages jsonb,
  specialties text[],
  service_regions text[],
  price_per_hour_min numeric,
  price_per_hour_max numeric,
  price_per_day_min numeric,
  price_per_day_max numeric,
  availability date[],
  rating numeric,
  review_count integer
)
language sql stable security definer set search_path = '' as $$
  select g.id, p.display_name, g.bio, g.university, g.major, g.grade,
         g.languages, g.specialties, g.service_regions,
         g.price_per_hour_min, g.price_per_hour_max,
         g.price_per_day_min, g.price_per_day_max,
         g.availability, g.rating, g.review_count
  from public.bg_guide_profiles g
  join public.profiles p on p.id = g.id
  where g.audit_status = 'approved'
  order by g.rating desc nulls last, p.display_name;
$$;

revoke all on function public.list_public_guides() from public;
grant execute on function public.list_public_guides() to authenticated;

notify pgrst, 'reload schema';
commit;
