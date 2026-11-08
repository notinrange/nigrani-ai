-- Nigrani AI M1.7 idempotent report creation.
-- Run after 0001_init.sql in the Supabase SQL Editor.

alter table public.reports
  add column if not exists idempotency_key_hash text,
  add column if not exists idempotency_payload_hash text;

alter table public.reports
  add constraint reports_idempotency_key_hash_format
  check (idempotency_key_hash is null or idempotency_key_hash ~ '^[0-9a-f]{64}$');

alter table public.reports
  add constraint reports_idempotency_payload_hash_format
  check (idempotency_payload_hash is null or idempotency_payload_hash ~ '^[0-9a-f]{64}$');

alter table public.reports
  add constraint reports_idempotency_fields_together
  check (
    (idempotency_key_hash is null and idempotency_payload_hash is null)
    or (idempotency_key_hash is not null and idempotency_payload_hash is not null)
  );

alter table public.reports
  add constraint reports_idempotency_key_hash_unique
  unique (idempotency_key_hash);
