-- ClinicQ: owner-entered Google Maps link for each clinic.
-- Safe for the live site: it only adds one empty (nullable) column.
BEGIN;

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS maps_url TEXT NULL;

NOTIFY pgrst, 'reload schema';

COMMIT;
