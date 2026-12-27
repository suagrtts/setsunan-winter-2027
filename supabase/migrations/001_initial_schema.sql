-- Setsunan University Winter Program 2027 Interactive Trip Hub
-- Migration: 001_initial_schema (applied as w27_initial_schema on nkpuuxfgkgjnavzfuyie)
-- Cleanly namespaced (w27_*) tables, indexes, strict RLS policies, and Realtime publication.

-- 1. Shared updated_at trigger helper (immutable search_path for Supabase Security Advisor)
CREATE OR REPLACE FUNCTION public.w27_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- 2. User profiles (flight schedule & cohort display profile)
CREATE TABLE IF NOT EXISTS public.w27_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  university text NOT NULL DEFAULT 'CIT-U',
  avatar_color text NOT NULL DEFAULT '#1F7A5A',
  arrival_flight text,
  arrival_time text,
  departure_flight text,
  departure_time text,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TRIGGER trg_w27_profiles_updated_at
  BEFORE UPDATE ON public.w27_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_set_updated_at();

ALTER TABLE public.w27_profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_profiles TO authenticated;

CREATE POLICY w27_profiles_select_own
  ON public.w27_profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY w27_profiles_insert_own
  ON public.w27_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY w27_profiles_update_own
  ON public.w27_profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY w27_profiles_delete_own
  ON public.w27_profiles
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = id);

-- 3. Pre-departure & readiness checklist items
CREATE TABLE IF NOT EXISTS public.w27_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_key text NOT NULL,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  due_date text,
  is_done boolean NOT NULL DEFAULT false,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT uq_w27_checklist_items_user_item UNIQUE (user_id, item_key)
);

CREATE TRIGGER trg_w27_checklist_items_updated_at
  BEFORE UPDATE ON public.w27_checklist_items
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_set_updated_at();

ALTER TABLE public.w27_checklist_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_checklist_items TO authenticated;

CREATE POLICY w27_checklist_items_select_own
  ON public.w27_checklist_items
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY w27_checklist_items_insert_own
  ON public.w27_checklist_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_checklist_items_update_own
  ON public.w27_checklist_items
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_checklist_items_delete_own
  ON public.w27_checklist_items
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4. Winter packing checklist items with luggage weight tracking
CREATE TABLE IF NOT EXISTS public.w27_packing_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Winter Layering',
  weight_g integer NOT NULL DEFAULT 0 CHECK (weight_g >= 0 AND weight_g <= 50000),
  is_packed boolean NOT NULL DEFAULT false,
  is_essential boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_w27_packing_items_user_id
  ON public.w27_packing_items (user_id);

ALTER TABLE public.w27_packing_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_packing_items TO authenticated;

CREATE POLICY w27_packing_items_select_own
  ON public.w27_packing_items
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY w27_packing_items_insert_own
  ON public.w27_packing_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_packing_items_update_own
  ON public.w27_packing_items
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_packing_items_delete_own
  ON public.w27_packing_items
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 5. Trip expenses tracker (JPY + FX rate to PHP)
CREATE TABLE IF NOT EXISTS public.w27_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'Food',
  amount_jpy numeric(10, 2) NOT NULL DEFAULT 0 CHECK (amount_jpy >= 0),
  fx_rate numeric(6, 4) NOT NULL DEFAULT 0.3900 CHECK (fx_rate > 0),
  spent_date text,
  payment_method text NOT NULL DEFAULT 'Cash',
  notes text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_w27_expenses_user_created
  ON public.w27_expenses (user_id, created_at DESC);

ALTER TABLE public.w27_expenses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_expenses TO authenticated;

CREATE POLICY w27_expenses_select_own
  ON public.w27_expenses
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY w27_expenses_insert_own
  ON public.w27_expenses
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_expenses_update_own
  ON public.w27_expenses
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_expenses_delete_own
  ON public.w27_expenses
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 6. Personal per-day itinerary notes
CREATE TABLE IF NOT EXISTS public.w27_day_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_day text NOT NULL,
  title text NOT NULL,
  time_slot text,
  location text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_w27_day_notes_user_day
  ON public.w27_day_notes (user_id, trip_day);

ALTER TABLE public.w27_day_notes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_day_notes TO authenticated;

CREATE POLICY w27_day_notes_select_own
  ON public.w27_day_notes
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY w27_day_notes_insert_own
  ON public.w27_day_notes
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_day_notes_update_own
  ON public.w27_day_notes
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY w27_day_notes_delete_own
  ON public.w27_day_notes
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 7. Live cohort polls (e.g., Sunday Jan 24 Free Day poll)
-- Authenticated users vote with voter_id = auth.uid()::text (strictly protected).
-- Unauthenticated guests can vote live using a browser-generated voter_id prefixed with 'guest_' (min 14 chars).
CREATE TABLE IF NOT EXISTS public.w27_cohort_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_key text NOT NULL CHECK (char_length(trim(poll_key)) BETWEEN 1 AND 64),
  option_key text NOT NULL CHECK (char_length(trim(option_key)) BETWEEN 1 AND 64),
  voter_id text NOT NULL CHECK (char_length(trim(voter_id)) BETWEEN 8 AND 128),
  voter_name text NOT NULL DEFAULT 'CIT-U Student' CHECK (char_length(trim(voter_name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT uq_w27_cohort_votes_poll_voter UNIQUE (poll_key, voter_id)
);

ALTER TABLE public.w27_cohort_votes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_cohort_votes TO anon, authenticated;

CREATE POLICY w27_cohort_votes_select_public
  ON public.w27_cohort_votes
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY w27_cohort_votes_insert_scoped
  ON public.w27_cohort_votes
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(poll_key)) BETWEEN 1 AND 64
    AND char_length(trim(option_key)) BETWEEN 1 AND 64
    AND char_length(trim(voter_name)) BETWEEN 1 AND 80
    AND (
      ((select auth.uid()) IS NOT NULL AND voter_id = ((select auth.uid())::text))
      OR (voter_id LIKE 'guest_%' AND char_length(voter_id) BETWEEN 14 AND 128)
    )
  );

CREATE POLICY w27_cohort_votes_update_scoped
  ON public.w27_cohort_votes
  FOR UPDATE
  TO anon, authenticated
  USING (
    ((select auth.uid()) IS NOT NULL AND voter_id = ((select auth.uid())::text))
    OR (voter_id LIKE 'guest_%' AND char_length(voter_id) BETWEEN 14 AND 128)
  )
  WITH CHECK (
    char_length(trim(poll_key)) BETWEEN 1 AND 64
    AND char_length(trim(option_key)) BETWEEN 1 AND 64
    AND char_length(trim(voter_name)) BETWEEN 1 AND 80
    AND (
      ((select auth.uid()) IS NOT NULL AND voter_id = ((select auth.uid())::text))
      OR (voter_id LIKE 'guest_%' AND char_length(voter_id) BETWEEN 14 AND 128)
    )
  );

CREATE POLICY w27_cohort_votes_delete_scoped
  ON public.w27_cohort_votes
  FOR DELETE
  TO anon, authenticated
  USING (
    ((select auth.uid()) IS NOT NULL AND voter_id = ((select auth.uid())::text))
    OR (voter_id LIKE 'guest_%' AND char_length(voter_id) BETWEEN 14 AND 128)
  );

-- 8. Real-time CIT-U cohort message board
-- Public read for all visitors; authenticated insert/update/delete strictly scoped to author_id = auth.uid().
CREATE TABLE IF NOT EXISTS public.w27_cohort_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL CHECK (char_length(trim(author_name)) BETWEEN 1 AND 80),
  tag text NOT NULL DEFAULT 'General' CHECK (char_length(trim(tag)) BETWEEN 1 AND 32),
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 1000),
  flight_info text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_w27_cohort_messages_author_id
  ON public.w27_cohort_messages (author_id);

CREATE INDEX IF NOT EXISTS idx_w27_cohort_messages_created_at
  ON public.w27_cohort_messages (created_at DESC);

ALTER TABLE public.w27_cohort_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.w27_cohort_messages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_cohort_messages TO authenticated;

CREATE POLICY w27_cohort_messages_select_public
  ON public.w27_cohort_messages
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY w27_cohort_messages_insert_auth
  ON public.w27_cohort_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = (select auth.uid())
    AND char_length(trim(author_name)) BETWEEN 1 AND 80
    AND char_length(trim(tag)) BETWEEN 1 AND 32
    AND char_length(trim(body)) BETWEEN 1 AND 1000
  );

CREATE POLICY w27_cohort_messages_update_own
  ON public.w27_cohort_messages
  FOR UPDATE
  TO authenticated
  USING (author_id = (select auth.uid()))
  WITH CHECK (
    author_id = (select auth.uid())
    AND char_length(trim(author_name)) BETWEEN 1 AND 80
    AND char_length(trim(tag)) BETWEEN 1 AND 32
    AND char_length(trim(body)) BETWEEN 1 AND 1000
  );

CREATE POLICY w27_cohort_messages_delete_own
  ON public.w27_cohort_messages
  FOR DELETE
  TO authenticated
  USING (author_id = (select auth.uid()));

-- 9. Enable Supabase Realtime for live cohort polls & messages
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'w27_cohort_votes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.w27_cohort_votes;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'w27_cohort_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.w27_cohort_messages;
  END IF;
END
$$;
