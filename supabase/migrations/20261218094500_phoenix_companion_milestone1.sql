-- Milestone 1: close clinician self-assign, add verification, companion memory, check-ins, alert email log.

-- 1. Close the self-assigned clinician role loophole.
DROP POLICY IF EXISTS "Users can self-claim clinician role" ON public.user_roles;

-- Authenticated users still cannot INSERT roles. Grants happen only via service_role
-- after admin approval or a single-use verification code.

-- 2. Clinician verification
CREATE TABLE IF NOT EXISTS public.clinician_verifications (
  user_id uuid PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  method text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  verified_by uuid,
  notes text
);

ALTER TABLE public.clinician_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their own clinician verification"
  ON public.clinician_verifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users request their own clinician verification"
  ON public.clinician_verifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

CREATE POLICY "Admins update clinician verification"
  ON public.clinician_verifications FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.clinician_verification_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  used_at timestamptz,
  used_by uuid
);

ALTER TABLE public.clinician_verification_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage verification codes"
  ON public.clinician_verification_codes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.is_verified_clinician(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'clinician')
    AND EXISTS (
      SELECT 1 FROM public.clinician_verifications
      WHERE user_id = _user_id AND status = 'verified'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.is_verified_clinician(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_verified_clinician(uuid) TO authenticated;

-- Existing self-enrolled clinicians must be re-verified. Do not auto-approve.
INSERT INTO public.clinician_verifications (user_id, status, method, notes)
SELECT ur.user_id, 'pending', 'legacy_review', 'Existing clinician role held for admin review'
FROM public.user_roles ur
WHERE ur.role = 'clinician'
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_linked_clinician(_patient_id uuid, _clinician_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patient_clinician_links
    WHERE patient_id = _patient_id
      AND clinician_id = _clinician_id
      AND status = 'active'
  ) AND public.is_verified_clinician(_clinician_id)
$$;

-- 3. Companion daily head check-in. No streaks.
CREATE TABLE IF NOT EXISTS public.companion_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  check_date date NOT NULL DEFAULT (timezone('Australia/Brisbane', now()))::date,
  fog_state text NOT NULL CHECK (fog_state IN ('good', 'okay', 'foggy', 'wiped')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, check_date)
);

ALTER TABLE public.companion_checkins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their companion checkins"
  ON public.companion_checkins FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Structured companion memory. Schema is week-in-review friendly.
CREATE TABLE IF NOT EXISTS public.companion_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('fact', 'preference', 'goal', 'win', 'trigger', 'remember', 'intention', 'recap')),
  content text NOT NULL,
  source text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

ALTER TABLE public.companion_memory ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS companion_memory_user_kind_idx
  ON public.companion_memory (user_id, kind, created_at DESC);

CREATE POLICY "Users manage their companion memory"
  ON public.companion_memory FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Alert email rate-limit log. No transcript stored here.
CREATE TABLE IF NOT EXISTS public.companion_alert_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  clinician_id uuid NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.companion_alert_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view alert email log"
  ON public.companion_alert_emails FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
