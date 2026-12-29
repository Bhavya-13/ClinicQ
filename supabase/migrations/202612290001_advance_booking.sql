BEGIN;

-- Next-day booking (per clinic, off by default). Safe to run more than once,
-- and safe for the live site: it only adds columns with defaults.

-- 1. Clinic settings: switch, and the time (IST) booking opens the day before
ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS advance_booking BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS advance_opens_at TIME NOT NULL DEFAULT '18:00';

-- 2. Per session: optional cap on tokens booked the day before (empty = no separate cap)
ALTER TABLE public.clinic_sessions
  ADD COLUMN IF NOT EXISTS max_advance_people INTEGER NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'clinic_sessions_max_advance_people_check'
      AND conrelid = 'public.clinic_sessions'::regclass
  ) THEN
    ALTER TABLE public.clinic_sessions
      ADD CONSTRAINT clinic_sessions_max_advance_people_check
      CHECK (max_advance_people IS NULL OR max_advance_people BETWEEN 1 AND 1000);
  END IF;
END $$;

-- 3. Patients who booked ahead (shown to staff as "Booked ahead")
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS booked_ahead BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Let the demo clinic be deleted: these defaults pointed at the demo clinic.
--    The app always sends clinic_id itself, so nothing relies on them.
ALTER TABLE public.patients ALTER COLUMN clinic_id DROP DEFAULT;
ALTER TABLE public.queues   ALTER COLUMN clinic_id DROP DEFAULT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'clinic_sessions' AND column_name = 'clinic_id'
  ) THEN
    ALTER TABLE public.clinic_sessions ALTER COLUMN clinic_id DROP DEFAULT;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

COMMIT;
