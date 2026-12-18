-- Milestone 5: Ice Bath Companion session log.
-- Cold exposure remains gated by the existing Frost Safety Quiz.
-- This table stores session records only; it never grants clearance.

CREATE TABLE IF NOT EXISTS public.companion_cold_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tier text NOT NULL CHECK (
    tier IN ('cool_shower', 'cold_shower', 'plunge_entry', 'steady_plunge')
  ),
  target_seconds integer NOT NULL CHECK (target_seconds >= 30 AND target_seconds <= 180),
  actual_seconds integer NOT NULL DEFAULT 0 CHECK (actual_seconds >= 0 AND actual_seconds <= 180),
  water_temp_c numeric,
  head_state text CHECK (
    head_state IS NULL OR head_state IN ('good', 'okay', 'foggy', 'wiped')
  ),
  status text NOT NULL CHECK (
    status IN ('completed', 'stopped_early', 'aborted_symptom', 'skipped_foggy')
  ),
  stop_reason text,
  warmup_confirmed boolean NOT NULL DEFAULT false,
  takeaway text,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.companion_cold_sessions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS companion_cold_sessions_user_idx
  ON public.companion_cold_sessions (user_id, created_at DESC);

CREATE POLICY "Users manage their cold sessions"
  ON public.companion_cold_sessions FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
