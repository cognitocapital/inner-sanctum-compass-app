-- Milestone 4: consent-based appointment summaries.
-- Survivors prepare personal notes for their own appointment.
-- Clinicians can read a summary only after explicit review, share, and a verified active link.

CREATE TABLE IF NOT EXISTS public.companion_appointment_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  period_days integer NOT NULL DEFAULT 14 CHECK (period_days IN (7, 14, 30)),
  title text NOT NULL,
  summary_markdown text NOT NULL,
  edited_by_user boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  shared_with_clinician_id uuid,
  shared_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.companion_appointment_summaries ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS companion_appointment_summaries_user_idx
  ON public.companion_appointment_summaries (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS companion_appointment_summaries_shared_idx
  ON public.companion_appointment_summaries (shared_with_clinician_id, shared_at DESC)
  WHERE revoked_at IS NULL;

CREATE POLICY "Users manage their appointment summaries"
  ON public.companion_appointment_summaries FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Linked clinicians may SELECT only a reviewed, currently shared, unrevoked summary,
-- and only when Milestone 1 verified-clinician rules still hold.
CREATE POLICY "Verified linked clinicians read shared appointment summaries"
  ON public.companion_appointment_summaries FOR SELECT TO authenticated
  USING (
    shared_with_clinician_id = auth.uid()
    AND reviewed_at IS NOT NULL
    AND shared_at IS NOT NULL
    AND revoked_at IS NULL
    AND public.is_linked_clinician(user_id, auth.uid())
    AND public.is_verified_clinician(auth.uid())
  );
