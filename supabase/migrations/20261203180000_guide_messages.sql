begin;

-- 游客给导游的留言：只有导游本人可读
create table if not exists public.guide_messages (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 10 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists guide_messages_guide_idx
  on public.guide_messages (guide_id, created_at desc);

alter table public.guide_messages enable row level security;
revoke all on public.guide_messages from public, anon, authenticated;
grant select on public.guide_messages to authenticated;
grant insert (guide_id, sender_id, body) on public.guide_messages to authenticated;
grant update (read_at) on public.guide_messages to authenticated;

drop policy if exists guide_messages_insert on public.guide_messages;
create policy guide_messages_insert on public.guide_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and guide_id <> (select auth.uid())
    and exists (
      select 1 from public.bg_guide_profiles g
      where g.id = guide_id and g.audit_status = 'approved'
    )
  );

drop policy if exists guide_messages_own on public.guide_messages;
create policy guide_messages_own on public.guide_messages for select to authenticated
  using (guide_id = (select auth.uid()));

drop policy if exists guide_messages_read on public.guide_messages;
create policy guide_messages_read on public.guide_messages for update to authenticated
  using (guide_id = (select auth.uid())) with check (guide_id = (select auth.uid()));

create or replace function public.list_guide_messages()
returns table (id uuid, body text, created_at timestamptz, read_at timestamptz, sender_name text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.body, m.created_at, m.read_at,
         coalesce(nullif(p.display_name, ''), '游客')
  from public.guide_messages m
  left join public.profiles p on p.id = m.sender_id
  where m.guide_id = (select auth.uid())
  order by m.created_at desc;
$$;

revoke all on function public.list_guide_messages() from public, anon;
grant execute on function public.list_guide_messages() to authenticated;

notify pgrst, 'reload schema';
commit;
