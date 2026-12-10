begin;

create table public.beta_ai_user_daily (
  day date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  calls integer not null check (calls between 1 and 5),
  primary key (day, user_id)
);
create index beta_ai_user_daily_user_id on public.beta_ai_user_daily (user_id);

create table public.beta_ai_budget (
  period text not null check (period in ('day', 'month')),
  starts_on date not null,
  calls integer not null check (calls > 0),
  reserved_micros integer not null check (reserved_micros > 0),
  primary key (period, starts_on)
);

alter table public.beta_ai_user_daily enable row level security;
alter table public.beta_ai_budget enable row level security;
revoke all on public.beta_ai_user_daily, public.beta_ai_budget from public, anon, authenticated;

create function public.bg_reserve_beta_ai_use(p_user_id uuid, p_user_limit integer, p_site_limit integer)
returns table (status text, remaining integer, budget_warning boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  beijing_day date;
  beijing_month date;
  user_limit integer := least(greatest(coalesce(p_user_limit, 5), 1), 5);
  site_limit integer := least(greatest(coalesce(p_site_limit, 100), 1), 100);
  user_calls integer;
  site_calls integer;
  day_spend integer;
  month_spend integer;
  -- Reserve CNY 0.125 and USD 0.025 for each attempted generation.
  day_reserve constant integer := 125000;
  month_reserve constant integer := 25000;
  day_cap constant integer := 5000000;
  month_cap constant integer := 30000000;
begin
  perform 1 from public.profiles where id = p_user_id for key share;
  if not found then
    return query select 'auth_required', -1, false;
    return;
  end if;

  -- Serialize admission across all Beta users. Determine the date after waiting for the lock.
  perform pg_catalog.pg_advisory_xact_lock(481735, 1);
  beijing_day := (pg_catalog.clock_timestamp() at time zone 'Asia/Shanghai')::date;
  beijing_month := date_trunc('month', beijing_day::timestamp)::date;

  select calls into user_calls from public.beta_ai_user_daily where day = beijing_day and user_id = p_user_id;
  user_calls := coalesce(user_calls, 0);
  select calls, reserved_micros into site_calls, day_spend
    from public.beta_ai_budget where period = 'day' and starts_on = beijing_day;
  site_calls := coalesce(site_calls, 0);
  day_spend := coalesce(day_spend, 0);
  select reserved_micros into month_spend
    from public.beta_ai_budget where period = 'month' and starts_on = beijing_month;
  month_spend := coalesce(month_spend, 0);

  if user_calls >= user_limit then
    return query select 'quota_exceeded', 0, false;
  elsif site_calls >= site_limit then
    return query select 'global_quota_exceeded', 0, false;
  elsif day_spend + day_reserve > day_cap then
    return query select 'daily_budget_exceeded', 0, false;
  elsif month_spend + month_reserve > month_cap then
    return query select 'monthly_budget_exceeded', 0, false;
  else
    insert into public.beta_ai_user_daily (day, user_id, calls) values (beijing_day, p_user_id, 1)
      on conflict (day, user_id) do update set calls = public.beta_ai_user_daily.calls + 1;
    insert into public.beta_ai_budget (period, starts_on, calls, reserved_micros)
      values ('day', beijing_day, 1, day_reserve), ('month', beijing_month, 1, month_reserve)
      on conflict (period, starts_on) do update set
        calls = public.beta_ai_budget.calls + 1,
        reserved_micros = public.beta_ai_budget.reserved_micros + excluded.reserved_micros;
    return query select 'allowed', least(user_limit - user_calls - 1, site_limit - site_calls - 1,
      (day_cap - day_spend - day_reserve) / day_reserve,
      (month_cap - month_spend - month_reserve) / month_reserve),
      day_spend + day_reserve >= day_cap * 4 / 5 or month_spend + month_reserve >= month_cap * 4 / 5;
  end if;
end;
$$;

revoke all on function public.bg_reserve_beta_ai_use(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.bg_reserve_beta_ai_use(uuid, integer, integer) to service_role;

commit;
