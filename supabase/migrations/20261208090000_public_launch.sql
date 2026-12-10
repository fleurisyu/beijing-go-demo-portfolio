begin;
-- Apply only to the new production project, after the baseline migrations.
create function public.ensure_public_traveler() returns boolean
language plpgsql security definer set search_path='' as $$
declare who uuid := auth.uid(); address text;
begin
  select email into address from auth.users where id=who and email_confirmed_at is not null;
  if address is null then return false; end if;
  insert into public.profiles(id,email,role,onboarded) values(who,address,'visitor',false)
    on conflict(id) do nothing;
  return true;
end $$;
revoke all on function public.ensure_public_traveler() from public,anon;
grant execute on function public.ensure_public_traveler() to authenticated;

-- Bounded, private photos. Deleting a plan/account also removes its photos.
create table public.route_photos (
  plan_id uuid not null references public.saved_plans(id) on delete cascade,
  slot smallint not null check(slot between 1 and 3),
  image text not null check(length(image) between 32 and 660000 and image ~ '^data:image/webp;base64,UklGR[A-Za-z0-9+/]+=*$'),
  primary key(plan_id,slot)
);
alter table public.route_photos enable row level security;
revoke all on public.route_photos from public,anon,authenticated;
grant select,insert,delete on public.route_photos to authenticated;
create policy route_photo_owner on public.route_photos for all to authenticated
using (exists(select 1 from public.saved_plans p where p.id=plan_id and p.user_id=(select auth.uid())))
with check (exists(select 1 from public.saved_plans p where p.id=plan_id and p.user_id=(select auth.uid())));

create table public.service_orders (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid not null references public.profiles(id) on delete cascade,
  guide_id uuid not null references public.bg_guide_profiles(id) on delete cascade,
  visit_date date not null, route text not null check(length(trim(route)) between 1 and 180),
  status text not null default 'requested' check(status in ('requested','accepted','served','completed','cancelled')),
  created_at timestamptz not null default now(),
  check(traveler_id <> guide_id)
);
create unique index one_active_service on public.service_orders(traveler_id,guide_id,visit_date)
where status <> 'cancelled';
create index service_orders_guide on public.service_orders(guide_id,created_at desc);
create index service_orders_traveler on public.service_orders(traveler_id,created_at desc);
alter table public.service_orders enable row level security;
revoke all on public.service_orders from public,anon,authenticated;
grant select on public.service_orders to authenticated;
create policy order_participants on public.service_orders for select to authenticated
using ((select auth.uid()) in (traveler_id,guide_id));
create function public.request_service(g uuid,d date,itinerary text) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if auth.uid() is null or g=auth.uid() or d<(now() at time zone 'Asia/Shanghai')::date or not exists(
  select 1 from public.bg_guide_profiles where id=g and audit_status='approved'
 ) then raise exception 'Invalid booking'; end if;
 insert into public.service_orders(traveler_id,guide_id,visit_date,route) values(auth.uid(),g,d,trim(itinerary)) returning id into new_id;
 return new_id;
end $$;
create function public.progress_service(o uuid, next_status text) returns boolean
language sql security definer set search_path='' as $$
 with changed as (
 update public.service_orders set status=next_status where id=o and (
 (guide_id=auth.uid() and status='requested' and next_status='accepted') or
 (auth.uid() in (traveler_id,guide_id) and status='requested' and next_status='cancelled') or
 (guide_id=auth.uid() and status='accepted' and next_status='served' and visit_date<=(now() at time zone 'Asia/Shanghai')::date) or
 (traveler_id=auth.uid() and status='served' and next_status='completed')
 ) returning id) select exists(select 1 from changed)
$$;
create table public.service_reviews (
 order_id uuid primary key references public.service_orders(id) on delete cascade,
 stars smallint not null check(stars between 1 and 5),
 comment text not null check(length(trim(comment)) between 1 and 500),
 created_at timestamptz not null default now()
);
alter table public.service_reviews enable row level security;
revoke all on public.service_reviews from public,anon,authenticated;
grant select, insert on public.service_reviews to authenticated;
create policy verified_review on public.service_reviews for insert to authenticated with check(
 exists(select 1 from public.service_orders o where o.id=order_id and o.traveler_id=(select auth.uid()) and o.status='completed')
);
create policy participant_review on public.service_reviews for select to authenticated using(
 exists(select 1 from public.service_orders o where o.id=order_id and (select auth.uid()) in(o.traveler_id,o.guide_id))
);
create function public.guide_feedback(g uuid) returns table(stars smallint,comment text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.stars,r.comment,r.created_at from public.service_reviews r join public.service_orders o on o.id=r.order_id
 join public.bg_guide_profiles p on p.id=o.guide_id where p.id=g and p.audit_status='approved'
 order by r.created_at desc limit 20
$$;
revoke all on function public.request_service(uuid,date,text),public.progress_service(uuid,text),public.guide_feedback(uuid) from public,anon;
grant execute on function public.request_service(uuid,date,text),public.progress_service(uuid,text),public.guide_feedback(uuid) to authenticated;
create or replace function public.list_public_guides()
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
         g.availability, stats.rating, stats.count
  from public.bg_guide_profiles g
  join public.profiles p on p.id = g.id
  cross join lateral (select round(avg(r.stars),2) as rating, count(*)::integer as count
    from public.service_orders o join public.service_reviews r on r.order_id=o.id where o.guide_id=g.id) stats
  where g.audit_status = 'approved'
  order by stats.rating desc nulls last, p.display_name;
$$;


notify pgrst,'reload schema';
commit;

