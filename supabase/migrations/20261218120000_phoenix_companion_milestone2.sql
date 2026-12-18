-- Milestone 2: persist Chapter 16 guided session progress with strict user RLS.

CREATE TABLE IF NOT EXISTS public.companion_guided_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  session_type text NOT NULL CHECK (
    session_type IN ('observer', 'sit_with_uncomfortable', 'guided_meditation', 'journaling')
  ),
  status text NOT NULL CHECK (
    status IN ('active', 'paused', 'completed', 'stopped', 'dropped', 'crisis_exit')
  ),
  step_index integer NOT NULL DEFAULT 0,
  total_steps integer NOT NULL,
  fog_state text CHECK (fog_state IS NULL OR fog_state IN ('good', 'okay', 'foggy', 'wiped')),
  low_load boolean NOT NULL DEFAULT false,
  responses jsonb NOT NULL DEFAULT '[]'::jsonb,
  pending_takeaway text,
  saved_takeaway text,
  takeaway_offered boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.companion_guided_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their guided sessions"
  ON public.companion_guided_sessions FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Allow user-confirmed takeaways in structured memory.
DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'public.companion_memory'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%kind%'
  LOOP
    EXECUTE format('ALTER TABLE public.companion_memory DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.companion_memory
  ADD CONSTRAINT companion_memory_kind_check
  CHECK (kind IN ('fact', 'preference', 'goal', 'win', 'trigger', 'remember', 'intention', 'recap', 'takeaway'));
