-- A retry uses the same primary key as the original submission.
-- Existing owner RLS policies still constrain each insert.
grant insert (id) on public.saved_plans, public.guide_requests, public.feedback to authenticated;
