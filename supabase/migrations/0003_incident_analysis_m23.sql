-- Nigrani AI M2.3 persisted incident analysis.
-- Run after 0001_init.sql and 0002_report_idempotency.sql.
-- This migration is additive and does not edit an applied migration.

alter table public.incident_analyses
  add column if not exists analysis_status text,
  add column if not exists result jsonb,
  add column if not exists incident_category text,
  add column if not exists factual_summary text,
  add column if not exists visual_observations jsonb,
  add column if not exists visible_evidence jsonb,
  add column if not exists confidence_level text,
  add column if not exists requires_human_review boolean,
  add column if not exists prompt_version text,
  add column if not exists schema_version text,
  add column if not exists completed_at timestamptz;

-- Rows created by the earlier schema cannot be reconstructed as the current
-- strict IncidentAnalysisResult. Re-run them through M2.3 on the next request.
update public.incident_analyses
set analysis_status = 'FAILED'
where analysis_status is null;

alter table public.incident_analyses
  alter column analysis_status set default 'FAILED',
  alter column analysis_status set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'incident_analyses_status_check'
      and conrelid = 'public.incident_analyses'::regclass
  ) then
    alter table public.incident_analyses
      add constraint incident_analyses_status_check
      check (analysis_status in ('PROCESSING', 'COMPLETED', 'FAILED'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'incident_analyses_result_object_check'
      and conrelid = 'public.incident_analyses'::regclass
  ) then
    alter table public.incident_analyses
      add constraint incident_analyses_result_object_check
      check (result is null or jsonb_typeof(result) = 'object');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'incident_analyses_category_check'
      and conrelid = 'public.incident_analyses'::regclass
  ) then
    alter table public.incident_analyses
      add constraint incident_analyses_category_check
      check (incident_category is null or incident_category in (
        'garbage_accumulation',
        'suspected_open_waste_burning',
        'visible_smoke_or_haze',
        'sewage_or_stagnant_water',
        'construction_dust_or_debris',
        'other',
        'unclear'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'incident_analyses_confidence_check'
      and conrelid = 'public.incident_analyses'::regclass
  ) then
    alter table public.incident_analyses
      add constraint incident_analyses_confidence_check
      check (confidence_level is null or confidence_level in ('low', 'medium', 'high', 'unknown'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'incident_analyses_human_review_check'
      and conrelid = 'public.incident_analyses'::regclass
  ) then
    alter table public.incident_analyses
      add constraint incident_analyses_human_review_check
      check (requires_human_review is null or requires_human_review is true);
  end if;
end
$$;

create index if not exists incident_analyses_status_idx
  on public.incident_analyses (analysis_status, created_at);

comment on column public.incident_analyses.result is
  'Validated IncidentAnalysisResult JSON; never contains tokens, contact data or prompts';
comment on column public.incident_analyses.prompt_version is
  'Stable backend prompt version identifier, not the prompt text';
comment on column public.incident_analyses.schema_version is
  'Stable backend output schema version identifier';
