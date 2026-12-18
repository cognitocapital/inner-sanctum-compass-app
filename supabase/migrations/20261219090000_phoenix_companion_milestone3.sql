-- Milestone 3: opt-in reminders and gentle memory follow-ups.
-- Reminders stay off until the person explicitly opts in. No streaks.

CREATE TABLE IF NOT EXISTS public.companion_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (
    kind IN ('daily_checkin', 'guided_session', 'memory_followup', 'custom')
  ),
  label text NOT NULL,
  session_id text,
  memory_id text,
  time_of_day text NOT NULL CHECK (time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  timezone text NOT NULL DEFAULT 'Australia/Brisbane',
  days_of_week smallint[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}',
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email')),
  opted_in boolean NOT NULL DEFAULT false,
  paused_until timestamptz,
  last_triggered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT companion_reminders_days_of_week_check CHECK (
    days_of_week <@ ARRAY[0, 1, 2, 3, 4, 5, 6]::smallint[]
    AND cardinality(days_of_week) >= 1
  )
);

ALTER TABLE public.companion_reminders ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS companion_reminders_user_opted_idx
  ON public.companion_reminders (user_id, opted_in, time_of_day);

CREATE POLICY "Users manage their companion reminders"
  ON public.companion_reminders FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.companion_reminder_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid NOT NULL REFERENCES public.companion_reminders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email')),
  status text NOT NULL CHECK (
    status IN ('due', 'sent', 'dismissed', 'completed', 'snoozed', 'skipped')
  ),
  delivered_at timestamptz NOT NULL DEFAULT now(),
  acted_at timestamptz,
  snoozed_until timestamptz
);

ALTER TABLE public.companion_reminder_deliveries ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS companion_reminder_deliveries_user_day_idx
  ON public.companion_reminder_deliveries (user_id, reminder_id, delivered_at DESC);

CREATE POLICY "Users manage their companion reminder deliveries"
  ON public.companion_reminder_deliveries FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
