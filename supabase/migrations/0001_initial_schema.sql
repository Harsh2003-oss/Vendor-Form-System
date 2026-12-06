-- Vendor Assessment Dashboard - Initial Database Schema & Security
-- Run this migration in your Supabase SQL Editor or via Supabase CLI.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Admins table (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically create an admins record whenever a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_admin_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.admins (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'Admin'), '@', 1))
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_admin_user();

-- 2. Forms table
CREATE TABLE IF NOT EXISTS public.forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.admins(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  share_token TEXT UNIQUE,
  draft_version INTEGER NOT NULL DEFAULT 1 CHECK (draft_version >= 1),
  published_version INTEGER CHECK (published_version IS NULL OR published_version >= 1),
  max_marks NUMERIC(10, 2) NOT NULL DEFAULT 0,
  expected_vendor_emails TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forms_admin_id ON public.forms(admin_id);
CREATE INDEX IF NOT EXISTS idx_forms_share_token ON public.forms(share_token);

-- 3. Questions table (versioned by form_version to preserve published snapshots)
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  form_version INTEGER NOT NULL DEFAULT 1 CHECK (form_version >= 1),
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL CHECK (question_type IN ('mcq', 'yes_no', 'dropdown', 'short_text', 'long_text')),
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  max_marks NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_questions_form_version ON public.questions(form_id, form_version, sort_order);

-- 4. Options table (stores scoring marks securely, never exposed to anon)
CREATE TABLE IF NOT EXISTS public.options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  marks NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (marks >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_options_question_id ON public.options(question_id, sort_order);

-- 5. Submissions table
CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  form_version INTEGER NOT NULL DEFAULT 1,
  vendor_company_name TEXT NOT NULL,
  vendor_contact_person TEXT NOT NULL,
  vendor_email TEXT NOT NULL,
  total_obtained_marks NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_possible_marks NUMERIC(10, 2) NOT NULL DEFAULT 0,
  percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_form_id ON public.submissions(form_id, submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_submissions_unique_vendor_per_form
  ON public.submissions (form_id, LOWER(vendor_email));

-- 6. Answers table
CREATE TABLE IF NOT EXISTS public.answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  option_id UUID REFERENCES public.options(id) ON DELETE SET NULL,
  answer_text TEXT NOT NULL DEFAULT '',
  marks_obtained NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_marks NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_answers_submission_id ON public.answers(submission_id);
CREATE INDEX IF NOT EXISTS idx_answers_question_id ON public.answers(question_id);

-- Updated_at trigger for forms
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_forms_updated_at ON public.forms;
CREATE TRIGGER trg_forms_updated_at
  BEFORE UPDATE ON public.forms
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;

-- Admins: users can read/insert/update only their own admin row
DROP POLICY IF EXISTS "Admins can view own profile" ON public.admins;
CREATE POLICY "Admins can view own profile"
  ON public.admins FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can insert own profile" ON public.admins;
CREATE POLICY "Admins can insert own profile"
  ON public.admins FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can update own profile" ON public.admins;
CREATE POLICY "Admins can update own profile"
  ON public.admins FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Forms: only owning authenticated admin
DROP POLICY IF EXISTS "Admins manage own forms" ON public.forms;
CREATE POLICY "Admins manage own forms"
  ON public.forms FOR ALL
  TO authenticated
  USING (admin_id = auth.uid())
  WITH CHECK (admin_id = auth.uid());

-- Questions: only owning authenticated admin via form ownership
DROP POLICY IF EXISTS "Admins manage questions of own forms" ON public.questions;
CREATE POLICY "Admins manage questions of own forms"
  ON public.questions FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.forms f
      WHERE f.id = questions.form_id AND f.admin_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.forms f
      WHERE f.id = questions.form_id AND f.admin_id = auth.uid()
    )
  );

-- Options: only owning authenticated admin via question -> form ownership
DROP POLICY IF EXISTS "Admins manage options of own forms" ON public.options;
CREATE POLICY "Admins manage options of own forms"
  ON public.options FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.questions q
      JOIN public.forms f ON f.id = q.form_id
      WHERE q.id = options.question_id AND f.admin_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.questions q
      JOIN public.forms f ON f.id = q.form_id
      WHERE q.id = options.question_id AND f.admin_id = auth.uid()
    )
  );

-- Submissions: owning admin can view and delete; no direct anon/client inserts
DROP POLICY IF EXISTS "Admins view submissions of own forms" ON public.submissions;
CREATE POLICY "Admins view submissions of own forms"
  ON public.submissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.forms f
      WHERE f.id = submissions.form_id AND f.admin_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins delete submissions of own forms" ON public.submissions;
CREATE POLICY "Admins delete submissions of own forms"
  ON public.submissions FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.forms f
      WHERE f.id = submissions.form_id AND f.admin_id = auth.uid()
    )
  );

-- Answers: owning admin can view; no direct anon/client inserts
DROP POLICY IF EXISTS "Admins view answers of own forms" ON public.answers;
CREATE POLICY "Admins view answers of own forms"
  ON public.answers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.submissions s
      JOIN public.forms f ON f.id = s.form_id
      WHERE s.id = answers.submission_id AND f.admin_id = auth.uid()
    )
  );

-- Explicitly revoke direct anon table privileges as defense-in-depth
REVOKE ALL ON public.admins FROM anon;
REVOKE ALL ON public.forms FROM anon;
REVOKE ALL ON public.questions FROM anon;
REVOKE ALL ON public.options FROM anon;
REVOKE ALL ON public.submissions FROM anon;
REVOKE ALL ON public.answers FROM anon;

-- ============================================================================
-- SECURE PUBLIC RPCs (NEVER EXPOSE MARKS; SERVER-SIDE SCORING)
-- ============================================================================

-- 1. Retrieve published form & questions/options WITHOUT marks
CREATE OR REPLACE FUNCTION public.get_public_form(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_form public.forms%ROWTYPE;
  v_questions JSONB;
BEGIN
  IF p_token IS NULL OR LENGTH(TRIM(p_token)) = 0 THEN
    RAISE EXCEPTION 'INVALID_TOKEN: Form link token is required.';
  END IF;

  SELECT *
  INTO v_form
  FROM public.forms
  WHERE share_token = TRIM(p_token)
    AND status = 'published'
    AND published_version IS NOT NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORM_NOT_FOUND: This assessment form does not exist or is no longer published.';
  END IF;

  SELECT COALESCE(
    JSONB_AGG(
      JSONB_BUILD_OBJECT(
        'id', q.id,
        'question_text', q.question_text,
        'question_type', q.question_type,
        'is_required', q.is_required,
        'sort_order', q.sort_order,
        'options', COALESCE((
          SELECT JSONB_AGG(
            JSONB_BUILD_OBJECT(
              'id', o.id,
              'label', o.label,
              'sort_order', o.sort_order
            )
            ORDER BY o.sort_order ASC, o.created_at ASC
          )
          FROM public.options o
          WHERE o.question_id = q.id
        ), '[]'::JSONB)
      )
      ORDER BY q.sort_order ASC, q.created_at ASC
    ),
    '[]'::JSONB
  )
  INTO v_questions
  FROM public.questions q
  WHERE q.form_id = v_form.id
    AND q.form_version = v_form.published_version;

  RETURN JSONB_BUILD_OBJECT(
    'form', JSONB_BUILD_OBJECT(
      'id', v_form.id,
      'title', v_form.title,
      'description', v_form.description,
      'share_token', v_form.share_token
    ),
    'questions', v_questions
  );
END;
$$;

-- 2. Submit vendor assessment & compute scores strictly on the server
CREATE OR REPLACE FUNCTION public.submit_vendor_assessment(
  p_token TEXT,
  p_vendor_company_name TEXT,
  p_vendor_contact_person TEXT,
  p_vendor_email TEXT,
  p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_form public.forms%ROWTYPE;
  v_clean_company TEXT := TRIM(COALESCE(p_vendor_company_name, ''));
  v_clean_contact TEXT := TRIM(COALESCE(p_vendor_contact_person, ''));
  v_clean_email TEXT := LOWER(TRIM(COALESCE(p_vendor_email, '')));
  v_existing_id UUID;
  v_submission_id UUID;
  v_total_obtained NUMERIC(10, 2) := 0;
  v_max_possible NUMERIC(10, 2) := 0;
  v_percentage NUMERIC(5, 2) := 0;
  v_q RECORD;
  v_ans JSONB;
  v_opt public.options%ROWTYPE;
  v_q_max NUMERIC(10, 2);
  v_ans_text TEXT;
  v_ans_option_id UUID;
  v_marks NUMERIC(10, 2);
BEGIN
  IF p_token IS NULL OR LENGTH(TRIM(p_token)) = 0 THEN
    RAISE EXCEPTION 'INVALID_TOKEN: Assessment token is required.';
  END IF;

  IF v_clean_company = '' OR v_clean_contact = '' OR v_clean_email = '' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Vendor company name, contact person, and email are required.';
  END IF;

  IF v_clean_email !~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: Please provide a valid vendor email address.';
  END IF;

  SELECT *
  INTO v_form
  FROM public.forms
  WHERE share_token = TRIM(p_token)
    AND status = 'published'
    AND published_version IS NOT NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORM_NOT_FOUND: This assessment form is unavailable or unpublished.';
  END IF;

  -- Prevent duplicate submissions from the same vendor email on this form
  SELECT id
  INTO v_existing_id
  FROM public.submissions
  WHERE form_id = v_form.id
    AND LOWER(vendor_email) = v_clean_email
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RAISE EXCEPTION 'DUPLICATE_SUBMISSION: A response has already been submitted with this vendor email address.';
  END IF;

  -- Create submission placeholder (updated after scoring all answers in same transaction)
  INSERT INTO public.submissions (
    form_id,
    form_version,
    vendor_company_name,
    vendor_contact_person,
    vendor_email,
    total_obtained_marks,
    max_possible_marks,
    percentage
  )
  VALUES (
    v_form.id,
    v_form.published_version,
    v_clean_company,
    v_clean_contact,
    v_clean_email,
    0,
    0,
    0
  )
  RETURNING id INTO v_submission_id;

  FOR v_q IN
    SELECT *
    FROM public.questions
    WHERE form_id = v_form.id
      AND form_version = v_form.published_version
    ORDER BY sort_order ASC, created_at ASC
  LOOP
    -- Find matching answer object in p_answers array
    SELECT elem
    INTO v_ans
    FROM JSONB_ARRAY_ELEMENTS(COALESCE(p_answers, '[]'::JSONB)) AS elem
    WHERE elem->>'question_id' = v_q.id::TEXT
    LIMIT 1;

    v_marks := 0;
    v_ans_option_id := NULL;
    v_ans_text := '';

    IF v_q.question_type IN ('mcq', 'yes_no', 'dropdown') THEN
      SELECT COALESCE(MAX(marks), 0)
      INTO v_q_max
      FROM public.options
      WHERE question_id = v_q.id;

      IF v_ans IS NOT NULL AND NULLIF(TRIM(COALESCE(v_ans->>'option_id', '')), '') IS NOT NULL THEN
        v_ans_option_id := (v_ans->>'option_id')::UUID;
        SELECT *
        INTO v_opt
        FROM public.options
        WHERE id = v_ans_option_id
          AND question_id = v_q.id
        LIMIT 1;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'VALIDATION_ERROR: Invalid option selected for question "%".', v_q.question_text;
        END IF;

        v_ans_text := v_opt.label;
        v_marks := v_opt.marks;
      ELSE
        IF v_q.is_required THEN
          RAISE EXCEPTION 'VALIDATION_ERROR: Question "%" is required.', v_q.question_text;
        END IF;
      END IF;
    ELSE
      -- Text questions are qualitative (0 marks)
      v_q_max := 0;
      v_ans_text := TRIM(COALESCE(v_ans->>'answer_text', ''));
      IF v_q.is_required AND v_ans_text = '' THEN
        RAISE EXCEPTION 'VALIDATION_ERROR: Question "%" is required.', v_q.question_text;
      END IF;
    END IF;

    v_total_obtained := v_total_obtained + v_marks;
    v_max_possible := v_max_possible + v_q_max;

    INSERT INTO public.answers (
      submission_id,
      question_id,
      option_id,
      answer_text,
      marks_obtained,
      max_marks
    )
    VALUES (
      v_submission_id,
      v_q.id,
      v_ans_option_id,
      v_ans_text,
      v_marks,
      v_q_max
    );
  END LOOP;

  IF v_max_possible > 0 THEN
    v_percentage := ROUND((v_total_obtained / v_max_possible) * 100.0, 2);
  ELSE
    v_percentage := 0;
  END IF;

  UPDATE public.submissions
  SET
    total_obtained_marks = v_total_obtained,
    max_possible_marks = v_max_possible,
    percentage = v_percentage
  WHERE id = v_submission_id;

  -- Return only safe confirmation data (never return scores to the vendor)
  RETURN JSONB_BUILD_OBJECT(
    'success', TRUE,
    'submission_id', v_submission_id,
    'submitted_at', NOW()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_form(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_vendor_assessment(TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

