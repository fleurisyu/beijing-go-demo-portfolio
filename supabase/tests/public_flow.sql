-- Transaction-only smoke check; use on the dedicated production project.
begin;
do $$
declare visitor uuid:=gen_random_uuid(); guide uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 plan uuid; booking uuid; own_photos integer; review_count_result integer;
begin
 insert into auth.users(id,email,email_confirmed_at) values
 (visitor,visitor||'@example.invalid',now()),(guide,guide||'@example.invalid',now()),(stranger,stranger||'@example.invalid',now());
 perform set_config('request.jwt.claim.sub',visitor::text,true);
 if not public.ensure_public_traveler() then raise exception 'profile creation failed'; end if;
 insert into public.profiles(id,email) values(guide,guide||'@example.invalid'),(stranger,stranger||'@example.invalid');
 insert into public.bg_guide_profiles(id,audit_status) values(guide,'approved');
 set local role authenticated;
 insert into public.saved_plans(user_id,plan_json) values(visitor,'{}') returning id into plan;
 insert into public.route_photos values(plan,1,'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJQBOgCHwAP7+4gAA');
 select count(*) into own_photos from public.route_photos where plan_id=plan;
 if own_photos<>1 then raise exception 'own photo missing'; end if;
 booking:=public.request_service(guide,(now() at time zone 'Asia/Shanghai')::date,'Campus walk');
 if public.progress_service(booking,'accepted') then raise exception 'traveler accepted own booking'; end if;
 begin
   insert into public.service_reviews values(booking,5,'premature');
   raise exception 'early review accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',stranger::text,true);
 if exists(select 1 from public.route_photos where plan_id=plan) or exists(select 1 from public.service_orders where id=booking) then raise exception 'private record visible'; end if;
 perform set_config('request.jwt.claim.sub',guide::text,true);
 if not public.progress_service(booking,'accepted') or not public.progress_service(booking,'served') then raise exception 'guide transition failed'; end if;
 perform set_config('request.jwt.claim.sub',visitor::text,true);
 if not public.progress_service(booking,'completed') then raise exception 'completion failed'; end if;
 insert into public.service_reviews(order_id,stars,comment) values(booking,4,'Walk feedback');
 select count(*) into review_count_result from public.guide_feedback(guide) where stars=4;
 if review_count_result<>1 then raise exception 'rating invisible'; end if;
 begin
   insert into public.service_reviews(order_id,stars,comment) values(booking,5,'duplicate');
   raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 reset role;
end $$;
rollback;

