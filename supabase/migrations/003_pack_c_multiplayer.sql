-- Setsunan University Winter Program 2027 Interactive Trip Hub
-- Migration: 003_pack_c_multiplayer
-- Adds realtime 12-student multiplayer tables:
--   1. public.w27_group_splits (shared bills & GCash settle-up)
--   2. public.w27_checkins (opt-in Kansai map classmate presence with auto-expiry)
-- 100% idempotent — safe to paste and re-run in Supabase SQL Editor (0 Security Advisor errors).

-- 1. Shared Group Expenses / Splitwise Ledger
CREATE TABLE IF NOT EXISTS public.w27_group_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
  paid_by_name text NOT NULL CHECK (char_length(trim(paid_by_name)) BETWEEN 1 AND 80),
  amount_jpy numeric(10, 2) NOT NULL CHECK (amount_jpy > 0),
  participants text[] NOT NULL CHECK (array_length(participants, 1) BETWEEN 1 AND 20),
  spent_date text,
  notes text,
  is_settled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_w27_group_splits_created_at
  ON public.w27_group_splits (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_w27_group_splits_created_by
  ON public.w27_group_splits (created_by);

ALTER TABLE public.w27_group_splits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.w27_group_splits FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_group_splits TO authenticated;

DROP POLICY IF EXISTS w27_group_splits_select_member ON public.w27_group_splits;
DROP POLICY IF EXISTS w27_group_splits_insert_member ON public.w27_group_splits;
DROP POLICY IF EXISTS w27_group_splits_update_member ON public.w27_group_splits;
DROP POLICY IF EXISTS w27_group_splits_delete_own ON public.w27_group_splits;

CREATE POLICY w27_group_splits_select_member
  ON public.w27_group_splits
  FOR SELECT
  TO authenticated
  USING ((select public.w27_is_group_member()));

CREATE POLICY w27_group_splits_insert_member
  ON public.w27_group_splits
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND created_by = (select auth.uid())
    AND char_length(trim(title)) BETWEEN 1 AND 120
    AND char_length(trim(paid_by_name)) BETWEEN 1 AND 80
    AND amount_jpy > 0
    AND array_length(participants, 1) BETWEEN 1 AND 20
  );

CREATE POLICY w27_group_splits_update_member
  ON public.w27_group_splits
  FOR UPDATE
  TO authenticated
  USING ((select public.w27_is_group_member()))
  WITH CHECK (
    (select public.w27_is_group_member())
    AND char_length(trim(title)) BETWEEN 1 AND 120
    AND char_length(trim(paid_by_name)) BETWEEN 1 AND 80
    AND amount_jpy > 0
    AND array_length(participants, 1) BETWEEN 1 AND 20
  );

CREATE POLICY w27_group_splits_delete_own
  ON public.w27_group_splits
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND created_by = (select auth.uid())
  );

-- 2. Opt-in Kansai Map Classmate Check-Ins (auto-expiring presence)
CREATE TABLE IF NOT EXISTS public.w27_checkins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
  node_id text NOT NULL CHECK (char_length(trim(node_id)) BETWEEN 1 AND 40),
  note text CHECK (note IS NULL OR char_length(note) <= 120),
  open_to_join boolean NOT NULL DEFAULT true,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

DROP TRIGGER IF EXISTS trg_w27_checkins_updated_at ON public.w27_checkins;
CREATE TRIGGER trg_w27_checkins_updated_at
  BEFORE UPDATE ON public.w27_checkins
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_set_updated_at();

CREATE INDEX IF NOT EXISTS idx_w27_checkins_expires_at
  ON public.w27_checkins (expires_at DESC);

ALTER TABLE public.w27_checkins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.w27_checkins FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_checkins TO authenticated;

DROP POLICY IF EXISTS w27_checkins_select_member ON public.w27_checkins;
DROP POLICY IF EXISTS w27_checkins_insert_own ON public.w27_checkins;
DROP POLICY IF EXISTS w27_checkins_update_own ON public.w27_checkins;
DROP POLICY IF EXISTS w27_checkins_delete_own ON public.w27_checkins;

CREATE POLICY w27_checkins_select_member
  ON public.w27_checkins
  FOR SELECT
  TO authenticated
  USING ((select public.w27_is_group_member()));

CREATE POLICY w27_checkins_insert_own
  ON public.w27_checkins
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND user_id = (select auth.uid())
    AND char_length(trim(display_name)) BETWEEN 1 AND 80
    AND char_length(trim(node_id)) BETWEEN 1 AND 40
    AND (note IS NULL OR char_length(note) <= 120)
  );

CREATE POLICY w27_checkins_update_own
  ON public.w27_checkins
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND user_id = (select auth.uid())
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND user_id = (select auth.uid())
    AND char_length(trim(display_name)) BETWEEN 1 AND 80
    AND char_length(trim(node_id)) BETWEEN 1 AND 40
    AND (note IS NULL OR char_length(note) <= 120)
  );

CREATE POLICY w27_checkins_delete_own
  ON public.w27_checkins
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND user_id = (select auth.uid())
  );

-- 3. Enable Supabase Realtime on both Pack C multiplayer tables
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'w27_group_splits'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.w27_group_splits;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'w27_checkins'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.w27_checkins;
  END IF;
END
$$;
