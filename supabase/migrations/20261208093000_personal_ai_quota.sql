begin;
create function public.reserve_my_plan(p_user_limit integer,p_site_limit integer)
returns table(status text,remaining integer,budget_warning boolean)
language sql security definer set search_path='' as $$
 select * from public.bg_reserve_beta_ai_use((select auth.uid()),p_user_limit,p_site_limit)
$$;
revoke all on function public.reserve_my_plan(integer,integer) from public,anon;
grant execute on function public.reserve_my_plan(integer,integer) to authenticated;
notify pgrst,'reload schema';
commit;

