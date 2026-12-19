-- 0005: optional resident accounts (Supabase Auth, Google sign-in), D-011.
-- Run once in the Supabase SQL Editor after 0004. Safe to re-run.
-- Reports created while signed in are linked to the user; anonymous reports keep user_id null.

alter table public.reports
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists reports_user_created_idx
  on public.reports (user_id, created_at desc)
  where user_id is not null;
