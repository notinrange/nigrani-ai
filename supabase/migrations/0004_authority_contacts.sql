-- 0004: authority contacts table (replaces routing destinations in .env),
-- report jurisdiction fields, and generic submission channels.
-- Run once in the Supabase SQL Editor. Safe to re-run.

-- 1. Authority contacts ---------------------------------------------------------------
-- One row per official channel of an authority. Only rows with active = true are ever
-- offered to residents, and a row can only be active once it has a verified date.
-- state_code: ISO 3166-2:IN subdivision code without the "IN-" prefix (DL, GJ, PB, HR, BR...)
--             or 'IN' for national authorities.
-- city:       null = applies to the whole state; otherwise the city/municipal area name.
-- categories: incident categories this contact handles; empty array = any category.
-- value:      email address for EMAIL, https URL for every other channel.
-- handle:     X / Instagram username without '@', used only to tag in a resident's post.
create table if not exists public.authority_contacts (
  id uuid primary key default gen_random_uuid(),
  state_code text not null check (state_code ~ '^[A-Z]{2}$'),
  city text check (city is null or length(btrim(city)) between 1 and 100),
  authority_name text not null check (length(btrim(authority_name)) between 2 and 150),
  channel_type text not null check (channel_type in ('EMAIL', 'PORTAL', 'X', 'FACEBOOK', 'INSTAGRAM')),
  value text not null check (length(value) between 3 and 500),
  handle text check (handle is null or handle ~ '^[A-Za-z0-9_.]{1,50}$'),
  categories text[] not null default '{}',
  priority integer not null default 100,
  source_url text not null check (source_url ~ '^https://'),
  verified_at timestamptz,
  active boolean not null default false,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint authority_contacts_active_needs_verification check (not active or verified_at is not null),
  constraint authority_contacts_email_value check (
    channel_type <> 'EMAIL' or value ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
  ),
  constraint authority_contacts_url_value check (channel_type = 'EMAIL' or value ~ '^https://'),
  constraint authority_contacts_categories check (
    categories <@ array[
      'garbage_accumulation', 'suspected_open_waste_burning', 'visible_smoke_or_haze',
      'sewage_or_stagnant_water', 'construction_dust_or_debris', 'other', 'unclear'
    ]::text[]
  )
);

create unique index if not exists authority_contacts_unique_channel
  on public.authority_contacts (state_code, coalesce(lower(city), ''), lower(authority_name), channel_type, lower(value));
create index if not exists authority_contacts_lookup_idx
  on public.authority_contacts (state_code, active);

-- Backend-only: RLS on with no policies, so only the server secret key can read/write.
alter table public.authority_contacts enable row level security;

-- 2. Report jurisdiction ----------------------------------------------------------------
alter table public.reports add column if not exists state_code text;
alter table public.reports add column if not exists city text;
alter table public.reports drop constraint if exists reports_state_code_format;
alter table public.reports add constraint reports_state_code_format
  check (state_code is null or state_code ~ '^[A-Z]{2}$');
alter table public.reports drop constraint if exists reports_city_length;
alter table public.reports add constraint reports_city_length
  check (city is null or length(btrim(city)) between 1 and 100);

-- 3. Submissions: generic channels linked to a contact -------------------------------------
alter table public.report_submissions
  add column if not exists authority_contact_id uuid references public.authority_contacts(id) on delete set null;
alter table public.report_submissions add column if not exists authority_name text;

alter table public.report_submissions drop constraint if exists report_submissions_channel_check;
alter table public.report_submissions add constraint report_submissions_channel_check check (channel in (
  'EMAIL', 'PORTAL', 'SOCIAL_X', 'SOCIAL_FACEBOOK', 'SOCIAL_INSTAGRAM',
  -- legacy values kept so existing rows stay valid
  'CPCB_EMAIL', 'MCD_GUIDED', 'CM_JANSUNWAI_GUIDED', 'CPCB_SOCIAL_X', 'CPCB_SOCIAL_FACEBOOK'
));

-- 4. Seed: Delhi contacts supplied by the owner from official sources (2026-12-19) ---------
-- MCD details from https://mcdonline.nic.in/portal. The MCD web portal is not seeded as a
-- complaint channel because complaints cannot be submitted there.
insert into public.authority_contacts
  (state_code, city, authority_name, channel_type, value, handle, categories, priority, source_url, verified_at, active, notes)
values
  ('DL', null, 'Municipal Corporation of Delhi (MCD)', 'EMAIL', 'support-mcd@mcd.nic.in', null,
   array['garbage_accumulation'], 10, 'https://mcdonline.nic.in/portal', '2026-12-19', true,
   'Listed on the MCD portal. Owner to confirm it accepts civic complaints (may be portal support).'),
  ('DL', null, 'Municipal Corporation of Delhi (MCD)', 'X', 'https://x.com/MCD_Delhi', 'MCD_Delhi',
   array['garbage_accumulation'], 10, 'https://mcdonline.nic.in/portal', '2026-12-19', true, null),
  ('DL', null, 'Municipal Corporation of Delhi (MCD)', 'FACEBOOK', 'https://www.facebook.com/off.MCD', null,
   array['garbage_accumulation'], 10, 'https://mcdonline.nic.in/portal', '2026-12-19', true, null),
  ('DL', null, 'Municipal Corporation of Delhi (MCD)', 'INSTAGRAM', 'https://www.instagram.com/mcd_delhi', 'mcd_delhi',
   array['garbage_accumulation'], 10, 'https://mcdonline.nic.in/portal', '2026-12-19', true, null),
  ('DL', null, 'CM Jan Sunwai (Delhi)', 'PORTAL', 'https://cmjansunwai.delhi.gov.in/onlineComplaint', null,
   array['sewage_or_stagnant_water', 'construction_dust_or_debris', 'other'], 50,
   'https://cmjansunwai.delhi.gov.in/onlineComplaint', '2026-12-19', true,
   'Guided portal: resident logs in and submits there.')
on conflict do nothing;
