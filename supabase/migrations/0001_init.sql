-- Nigrani AI M0.4 initial schema.
-- Run this file in the Supabase SQL Editor as the project owner.
-- The application uses the backend-only Supabase secret key; no public policies are created.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  access_token_hash text not null,
  status text not null default 'RECEIVED'
    check (status in ('RECEIVED', 'ANALYSIS_PENDING', 'ANALYSIS_READY', 'NEEDS_REVIEW', 'DRAFT_READY', 'CLOSED')),
  category text
    check (category is null or category in (
      'OPEN_WASTE_BURNING_SUSPECTED',
      'VISIBLE_SMOKE_UNCLEAR_SOURCE',
      'GARBAGE_ACCUMULATION',
      'OVERFLOWING_BIN',
      'OTHER_WASTE_INCIDENT',
      'UNCERTAIN'
    )),
  user_description text not null,
  resident_description text,
  locality text not null,
  landmark text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  image_storage_key text not null,
  image_mime_type text not null check (image_mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  image_size_bytes bigint not null check (image_size_bytes > 0 and image_size_bytes <= 8388608),
  contact_name text,
  contact_email text,
  contact_phone text,
  include_contact_in_complaint boolean not null default false,
  consent_ai_processing_at timestamptz not null,
  consent_private_handoff_at timestamptz,
  consent_public_sharing_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint reports_coordinates_together check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null)
  ),
  constraint reports_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint reports_longitude_range check (longitude is null or longitude between -180 and 180)
);

create table if not exists public.incident_analyses (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.reports(id) on delete cascade,
  provider text not null check (provider in ('mock', 'adk_gemini')),
  model_name text,
  incident_type text not null check (incident_type in (
    'OPEN_WASTE_BURNING_SUSPECTED',
    'VISIBLE_SMOKE_UNCLEAR_SOURCE',
    'GARBAGE_ACCUMULATION',
    'OVERFLOWING_BIN',
    'OTHER_WASTE_INCIDENT',
    'UNCERTAIN'
  )),
  observations jsonb not null check (jsonb_typeof(observations) = 'array'),
  uncertainties jsonb not null check (jsonb_typeof(uncertainties) = 'array'),
  confidence_band text not null check (confidence_band in ('LOW', 'MEDIUM', 'HIGH', 'UNKNOWN')),
  suggested_route text not null,
  raw_provider_output_redacted jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.report_submissions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  channel text not null check (channel in (
    'CPCB_EMAIL',
    'MCD_GUIDED',
    'CM_JANSUNWAI_GUIDED',
    'CPCB_SOCIAL_X',
    'CPCB_SOCIAL_FACEBOOK'
  )),
  status text not null check (status in (
    'DRAFT_READY',
    'USER_APPROVED',
    'COMPOSE_OPENED',
    'PORTAL_OPENED',
    'COPIED',
    'USER_CONFIRMED_SENT',
    'USER_CONFIRMED_SUBMITTED',
    'SOCIAL_READY',
    'MANUALLY_PUBLISHED',
    'ACKNOWLEDGED',
    'RESOLVED',
    'CANCELLED'
  )),
  recipient_or_url text,
  subject text,
  body text not null,
  post_url text,
  acknowledgement_reference text,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  event_type text not null,
  channel text,
  message_safe text not null,
  metadata_safe jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata_safe) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists reports_created_at_idx
  on public.reports (created_at desc);
create index if not exists reports_status_created_at_idx
  on public.reports (status, created_at desc);
create index if not exists incident_analyses_report_id_idx
  on public.incident_analyses (report_id);
create index if not exists report_submissions_report_created_at_idx
  on public.report_submissions (report_id, created_at desc);
create index if not exists report_events_report_created_at_idx
  on public.report_events (report_id, created_at asc);

drop trigger if exists reports_set_updated_at on public.reports;
create trigger reports_set_updated_at
before update on public.reports
for each row execute function public.set_updated_at();

drop trigger if exists report_submissions_set_updated_at on public.report_submissions;
create trigger report_submissions_set_updated_at
before update on public.report_submissions
for each row execute function public.set_updated_at();

alter table public.reports enable row level security;
alter table public.incident_analyses enable row level security;
alter table public.report_submissions enable row level security;
alter table public.report_events enable row level security;

-- Explicitly remove Data API table privileges from browser roles for this MVP.
revoke all on table public.reports from anon, authenticated;
revoke all on table public.incident_analyses from anon, authenticated;
revoke all on table public.report_submissions from anon, authenticated;
revoke all on table public.report_events from anon, authenticated;

-- Private evidence bucket. No storage.objects policies are created here.
-- The backend secret key performs storage operations server-side.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'incident-evidence',
  'incident-evidence',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Verify in the dashboard after running:
-- 1. Tables above show RLS enabled.
-- 2. Storage > incident-evidence shows Private.
-- 3. Storage Policies has no public read/write policy for this bucket.
