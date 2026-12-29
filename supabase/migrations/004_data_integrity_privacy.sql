-- Setsunan University Winter Program 2027 Interactive Trip Hub
-- Migration: 004_data_integrity_privacy
-- Singularity Data Integrity & Per-User Privacy Hardening:
--   A. Lock all personal tables + memberships strictly to verified group members & own user_id
--   B. Immutable ownership BEFORE UPDATE triggers across all 10 tables
--   C. Tamper-proof w27_group_splits creator-only edits + w27_set_group_split_settled() audit RPC
--   D. Server-enforced w27_checkins expiry visibility + 12h max TTL constraint
--   E. Bounded CHECK constraints across expenses, packing, day notes, checklist, profiles, splits
--   F. Strictly-private cross-device vault table public.w27_user_private_state (non-Realtime)
--   G. Live server-side w27_privacy_audit() & safe right-to-erasure w27_wipe_my_personal_data() RPCs
-- 100% idempotent — safe to paste and re-run in Supabase SQL Editor (0 Security Advisor errors).

-- ============================================================================
-- F (created first so A/B/G can reference it cleanly): Strictly-Private Vault
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.w27_user_private_state (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  state_json jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (
      pg_catalog.jsonb_typeof(state_json) = 'object'
      AND pg_catalog.octet_length(state_json::text) <= 524288
    ),
  state_version integer NOT NULL DEFAULT 1 CHECK (state_version >= 1),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

DROP TRIGGER IF EXISTS trg_w27_user_private_state_updated_at ON public.w27_user_private_state;
CREATE TRIGGER trg_w27_user_private_state_updated_at
  BEFORE UPDATE ON public.w27_user_private_state
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_set_updated_at();

ALTER TABLE public.w27_user_private_state ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.w27_user_private_state FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_user_private_state TO authenticated;

DROP POLICY IF EXISTS w27_user_private_state_select_own ON public.w27_user_private_state;
DROP POLICY IF EXISTS w27_user_private_state_insert_own ON public.w27_user_private_state;
DROP POLICY IF EXISTS w27_user_private_state_update_own ON public.w27_user_private_state;
DROP POLICY IF EXISTS w27_user_private_state_delete_own ON public.w27_user_private_state;

CREATE POLICY w27_user_private_state_select_own
  ON public.w27_user_private_state
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_user_private_state_insert_own
  ON public.w27_user_private_state
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_user_private_state_update_own
  ON public.w27_user_private_state
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_user_private_state_delete_own
  ON public.w27_user_private_state
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

-- ============================================================================
-- A. Lock all 5 existing personal tables + w27_memberships to verified members
-- ============================================================================

-- 1) w27_profiles
REVOKE ALL ON public.w27_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_profiles TO authenticated;
ALTER TABLE public.w27_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_profiles_select_own ON public.w27_profiles;
DROP POLICY IF EXISTS w27_profiles_insert_own ON public.w27_profiles;
DROP POLICY IF EXISTS w27_profiles_update_own ON public.w27_profiles;
DROP POLICY IF EXISTS w27_profiles_delete_own ON public.w27_profiles;

CREATE POLICY w27_profiles_select_own
  ON public.w27_profiles
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = id
  );

CREATE POLICY w27_profiles_insert_own
  ON public.w27_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = id
  );

CREATE POLICY w27_profiles_update_own
  ON public.w27_profiles
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = id
  );

CREATE POLICY w27_profiles_delete_own
  ON public.w27_profiles
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = id
  );

-- 2) w27_checklist_items
REVOKE ALL ON public.w27_checklist_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_checklist_items TO authenticated;
ALTER TABLE public.w27_checklist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_checklist_items_select_own ON public.w27_checklist_items;
DROP POLICY IF EXISTS w27_checklist_items_insert_own ON public.w27_checklist_items;
DROP POLICY IF EXISTS w27_checklist_items_update_own ON public.w27_checklist_items;
DROP POLICY IF EXISTS w27_checklist_items_delete_own ON public.w27_checklist_items;

CREATE POLICY w27_checklist_items_select_own
  ON public.w27_checklist_items
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_checklist_items_insert_own
  ON public.w27_checklist_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_checklist_items_update_own
  ON public.w27_checklist_items
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_checklist_items_delete_own
  ON public.w27_checklist_items
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

-- 3) w27_packing_items
REVOKE ALL ON public.w27_packing_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_packing_items TO authenticated;
ALTER TABLE public.w27_packing_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_packing_items_select_own ON public.w27_packing_items;
DROP POLICY IF EXISTS w27_packing_items_insert_own ON public.w27_packing_items;
DROP POLICY IF EXISTS w27_packing_items_update_own ON public.w27_packing_items;
DROP POLICY IF EXISTS w27_packing_items_delete_own ON public.w27_packing_items;

CREATE POLICY w27_packing_items_select_own
  ON public.w27_packing_items
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_packing_items_insert_own
  ON public.w27_packing_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_packing_items_update_own
  ON public.w27_packing_items
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_packing_items_delete_own
  ON public.w27_packing_items
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

-- 4) w27_expenses
REVOKE ALL ON public.w27_expenses FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_expenses TO authenticated;
ALTER TABLE public.w27_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_expenses_select_own ON public.w27_expenses;
DROP POLICY IF EXISTS w27_expenses_insert_own ON public.w27_expenses;
DROP POLICY IF EXISTS w27_expenses_update_own ON public.w27_expenses;
DROP POLICY IF EXISTS w27_expenses_delete_own ON public.w27_expenses;

CREATE POLICY w27_expenses_select_own
  ON public.w27_expenses
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_expenses_insert_own
  ON public.w27_expenses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_expenses_update_own
  ON public.w27_expenses
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_expenses_delete_own
  ON public.w27_expenses
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

-- 5) w27_day_notes
REVOKE ALL ON public.w27_day_notes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_day_notes TO authenticated;
ALTER TABLE public.w27_day_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_day_notes_select_own ON public.w27_day_notes;
DROP POLICY IF EXISTS w27_day_notes_insert_own ON public.w27_day_notes;
DROP POLICY IF EXISTS w27_day_notes_update_own ON public.w27_day_notes;
DROP POLICY IF EXISTS w27_day_notes_delete_own ON public.w27_day_notes;

CREATE POLICY w27_day_notes_select_own
  ON public.w27_day_notes
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_day_notes_insert_own
  ON public.w27_day_notes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_day_notes_update_own
  ON public.w27_day_notes
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

CREATE POLICY w27_day_notes_delete_own
  ON public.w27_day_notes
  FOR DELETE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (select auth.uid()) = user_id
  );

-- 6) w27_memberships (read-only for own user_id; writes strictly via SECURITY DEFINER w27_join_group)
REVOKE ALL ON public.w27_memberships FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.w27_memberships FROM authenticated;
GRANT SELECT ON public.w27_memberships TO authenticated;
ALTER TABLE public.w27_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS w27_memberships_select_own ON public.w27_memberships;
CREATE POLICY w27_memberships_select_own
  ON public.w27_memberships
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Ensure NO personal tables are published in supabase_realtime
DO $$
DECLARE
  v_table text;
  v_private_tables text[] := ARRAY[
    'w27_profiles',
    'w27_checklist_items',
    'w27_packing_items',
    'w27_expenses',
    'w27_day_notes',
    'w27_memberships',
    'w27_user_private_state'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_private_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_catalog.pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE pg_catalog.format(
        'ALTER PUBLICATION supabase_realtime DROP TABLE public.%I',
        v_table
      );
    END IF;
  END LOOP;
END
$$;

-- ============================================================================
-- B. Immutable Ownership BEFORE UPDATE Triggers across all 10 tables
-- ============================================================================
CREATE OR REPLACE FUNCTION public.w27_prevent_owner_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_col text := TG_ARGV[0];
  v_old text;
  v_new text;
BEGIN
  IF v_col IS NULL OR v_col = '' THEN
    RAISE EXCEPTION 'w27_prevent_owner_change requires an owner column argument';
  END IF;

  v_old := pg_catalog.to_jsonb(OLD) ->> v_col;
  v_new := pg_catalog.to_jsonb(NEW) ->> v_col;

  IF v_old IS DISTINCT FROM v_new THEN
    RAISE EXCEPTION 'Owner column "%" on table "%.%" is immutable',
      v_col, TG_TABLE_SCHEMA, TG_TABLE_NAME
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_w27_profiles_immutable_owner ON public.w27_profiles;
CREATE TRIGGER trg_w27_profiles_immutable_owner
  BEFORE UPDATE ON public.w27_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('id');

DROP TRIGGER IF EXISTS trg_w27_checklist_items_immutable_owner ON public.w27_checklist_items;
CREATE TRIGGER trg_w27_checklist_items_immutable_owner
  BEFORE UPDATE ON public.w27_checklist_items
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_packing_items_immutable_owner ON public.w27_packing_items;
CREATE TRIGGER trg_w27_packing_items_immutable_owner
  BEFORE UPDATE ON public.w27_packing_items
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_expenses_immutable_owner ON public.w27_expenses;
CREATE TRIGGER trg_w27_expenses_immutable_owner
  BEFORE UPDATE ON public.w27_expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_day_notes_immutable_owner ON public.w27_day_notes;
CREATE TRIGGER trg_w27_day_notes_immutable_owner
  BEFORE UPDATE ON public.w27_day_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_checkins_immutable_owner ON public.w27_checkins;
CREATE TRIGGER trg_w27_checkins_immutable_owner
  BEFORE UPDATE ON public.w27_checkins
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_user_private_state_immutable_owner ON public.w27_user_private_state;
CREATE TRIGGER trg_w27_user_private_state_immutable_owner
  BEFORE UPDATE ON public.w27_user_private_state
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('user_id');

DROP TRIGGER IF EXISTS trg_w27_cohort_messages_immutable_owner ON public.w27_cohort_messages;
CREATE TRIGGER trg_w27_cohort_messages_immutable_owner
  BEFORE UPDATE ON public.w27_cohort_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('author_id');

DROP TRIGGER IF EXISTS trg_w27_cohort_votes_immutable_owner ON public.w27_cohort_votes;
CREATE TRIGGER trg_w27_cohort_votes_immutable_owner
  BEFORE UPDATE ON public.w27_cohort_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('voter_id');

DROP TRIGGER IF EXISTS trg_w27_group_splits_immutable_owner ON public.w27_group_splits;
CREATE TRIGGER trg_w27_group_splits_immutable_owner
  BEFORE UPDATE ON public.w27_group_splits
  FOR EACH ROW
  EXECUTE FUNCTION public.w27_prevent_owner_change('created_by');

-- ============================================================================
-- C. Fix w27_group_splits Tampering Vulnerability + Audit Trail + Safe RPC
-- ============================================================================
ALTER TABLE public.w27_group_splits
  ADD COLUMN IF NOT EXISTS settled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.w27_group_splits
  ADD COLUMN IF NOT EXISTS settled_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_w27_group_splits_settled_by
  ON public.w27_group_splits (settled_by);

DROP POLICY IF EXISTS w27_group_splits_update_member ON public.w27_group_splits;
DROP POLICY IF EXISTS w27_group_splits_update_own ON public.w27_group_splits;

CREATE POLICY w27_group_splits_update_own
  ON public.w27_group_splits
  FOR UPDATE
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND created_by = (select auth.uid())
  )
  WITH CHECK (
    (select public.w27_is_group_member())
    AND created_by = (select auth.uid())
    AND pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 120
    AND pg_catalog.char_length(pg_catalog.btrim(paid_by_name)) BETWEEN 1 AND 80
    AND amount_jpy > 0
    AND amount_jpy <= 10000000
    AND pg_catalog.array_length(participants, 1) BETWEEN 1 AND 20
    AND (notes IS NULL OR pg_catalog.char_length(notes) <= 500)
  );

CREATE OR REPLACE FUNCTION public.w27_set_group_split_settled(
  p_split_id uuid,
  p_settled boolean
)
RETURNS public.w27_group_splits
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_settled boolean := COALESCE(p_settled, false);
  v_row public.w27_group_splits;
BEGIN
  IF v_uid IS NULL OR NOT public.w27_is_group_member() THEN
    RAISE EXCEPTION 'Unauthorized: verified group membership required'
      USING ERRCODE = '42501';
  END IF;

  IF p_split_id IS NULL THEN
    RAISE EXCEPTION 'p_split_id is required'
      USING ERRCODE = '22004';
  END IF;

  UPDATE public.w27_group_splits
  SET
    is_settled = v_settled,
    settled_by = CASE WHEN v_settled THEN v_uid ELSE NULL END,
    settled_at = CASE WHEN v_settled THEN pg_catalog.now() ELSE NULL END
  WHERE id = p_split_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Group split % not found', p_split_id
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.w27_set_group_split_settled(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.w27_set_group_split_settled(uuid, boolean) TO authenticated;

-- ============================================================================
-- D. Fix w27_checkins Stale Location Leak + Max 12h TTL
-- ============================================================================
DROP POLICY IF EXISTS w27_checkins_select_member ON public.w27_checkins;
CREATE POLICY w27_checkins_select_member
  ON public.w27_checkins
  FOR SELECT
  TO authenticated
  USING (
    (select public.w27_is_group_member())
    AND (
      user_id = (select auth.uid())
      OR expires_at > pg_catalog.now()
    )
  );

-- Clamp any existing rows exceeding 12h TTL before adding CHECK constraint
UPDATE public.w27_checkins
SET expires_at = updated_at + interval '12 hours'
WHERE expires_at > updated_at + interval '12 hours';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_checkins_max_ttl'
      AND conrelid = 'public.w27_checkins'::regclass
  ) THEN
    ALTER TABLE public.w27_checkins
      ADD CONSTRAINT chk_w27_checkins_max_ttl
      CHECK (expires_at <= updated_at + interval '12 hours');
  END IF;
END
$$;

-- ============================================================================
-- E. Data Integrity Bounds (idempotent CHECK constraints)
-- ============================================================================

-- Sanitize any existing outlier values safely before adding strict constraints
UPDATE public.w27_expenses
SET
  amount_jpy = LEAST(GREATEST(amount_jpy, 0), 10000000),
  fx_rate = LEAST(GREATEST(fx_rate, 0.0500), 5.0000),
  title = COALESCE(NULLIF(pg_catalog.left(pg_catalog.btrim(title), 160), ''), 'Expense'),
  notes = CASE WHEN notes IS NOT NULL THEN pg_catalog.left(notes, 500) ELSE NULL END
WHERE amount_jpy > 10000000
   OR fx_rate < 0.05
   OR fx_rate > 5.0
   OR pg_catalog.char_length(pg_catalog.btrim(title)) NOT BETWEEN 1 AND 160
   OR (notes IS NOT NULL AND pg_catalog.char_length(notes) > 500);

UPDATE public.w27_packing_items
SET title = COALESCE(NULLIF(pg_catalog.left(pg_catalog.btrim(title), 160), ''), 'Item')
WHERE pg_catalog.char_length(pg_catalog.btrim(title)) NOT BETWEEN 1 AND 160;

UPDATE public.w27_day_notes
SET
  title = COALESCE(NULLIF(pg_catalog.left(pg_catalog.btrim(title), 160), ''), 'Note'),
  notes = CASE WHEN notes IS NOT NULL THEN pg_catalog.left(notes, 2000) ELSE NULL END
WHERE pg_catalog.char_length(pg_catalog.btrim(title)) NOT BETWEEN 1 AND 160
   OR (notes IS NOT NULL AND pg_catalog.char_length(notes) > 2000);

UPDATE public.w27_checklist_items
SET notes = pg_catalog.left(notes, 1000)
WHERE notes IS NOT NULL AND pg_catalog.char_length(notes) > 1000;

UPDATE public.w27_profiles
SET
  display_name = pg_catalog.left(display_name, 80),
  university = pg_catalog.left(university, 80)
WHERE pg_catalog.char_length(display_name) > 80
   OR pg_catalog.char_length(university) > 80;

UPDATE public.w27_group_splits
SET
  amount_jpy = LEAST(amount_jpy, 10000000),
  notes = CASE WHEN notes IS NOT NULL THEN pg_catalog.left(notes, 500) ELSE NULL END
WHERE amount_jpy > 10000000
   OR (notes IS NOT NULL AND pg_catalog.char_length(notes) > 500);

DO $$
BEGIN
  -- w27_expenses
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_expenses_amount_max'
      AND conrelid = 'public.w27_expenses'::regclass
  ) THEN
    ALTER TABLE public.w27_expenses
      ADD CONSTRAINT chk_w27_expenses_amount_max
      CHECK (amount_jpy <= 10000000);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_expenses_fx_bounds'
      AND conrelid = 'public.w27_expenses'::regclass
  ) THEN
    ALTER TABLE public.w27_expenses
      ADD CONSTRAINT chk_w27_expenses_fx_bounds
      CHECK (fx_rate BETWEEN 0.05 AND 5.0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_expenses_title_len'
      AND conrelid = 'public.w27_expenses'::regclass
  ) THEN
    ALTER TABLE public.w27_expenses
      ADD CONSTRAINT chk_w27_expenses_title_len
      CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 160);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_expenses_notes_len'
      AND conrelid = 'public.w27_expenses'::regclass
  ) THEN
    ALTER TABLE public.w27_expenses
      ADD CONSTRAINT chk_w27_expenses_notes_len
      CHECK (notes IS NULL OR pg_catalog.char_length(notes) <= 500);
  END IF;

  -- w27_packing_items
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_packing_items_title_len'
      AND conrelid = 'public.w27_packing_items'::regclass
  ) THEN
    ALTER TABLE public.w27_packing_items
      ADD CONSTRAINT chk_w27_packing_items_title_len
      CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 160);
  END IF;

  -- w27_day_notes
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_day_notes_title_len'
      AND conrelid = 'public.w27_day_notes'::regclass
  ) THEN
    ALTER TABLE public.w27_day_notes
      ADD CONSTRAINT chk_w27_day_notes_title_len
      CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) BETWEEN 1 AND 160);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_day_notes_notes_len'
      AND conrelid = 'public.w27_day_notes'::regclass
  ) THEN
    ALTER TABLE public.w27_day_notes
      ADD CONSTRAINT chk_w27_day_notes_notes_len
      CHECK (notes IS NULL OR pg_catalog.char_length(notes) <= 2000);
  END IF;

  -- w27_checklist_items
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_checklist_items_notes_len'
      AND conrelid = 'public.w27_checklist_items'::regclass
  ) THEN
    ALTER TABLE public.w27_checklist_items
      ADD CONSTRAINT chk_w27_checklist_items_notes_len
      CHECK (notes IS NULL OR pg_catalog.char_length(notes) <= 1000);
  END IF;

  -- w27_profiles
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_profiles_display_name_len'
      AND conrelid = 'public.w27_profiles'::regclass
  ) THEN
    ALTER TABLE public.w27_profiles
      ADD CONSTRAINT chk_w27_profiles_display_name_len
      CHECK (pg_catalog.char_length(display_name) <= 80);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_profiles_university_len'
      AND conrelid = 'public.w27_profiles'::regclass
  ) THEN
    ALTER TABLE public.w27_profiles
      ADD CONSTRAINT chk_w27_profiles_university_len
      CHECK (pg_catalog.char_length(university) <= 80);
  END IF;

  -- w27_group_splits
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_group_splits_amount_max'
      AND conrelid = 'public.w27_group_splits'::regclass
  ) THEN
    ALTER TABLE public.w27_group_splits
      ADD CONSTRAINT chk_w27_group_splits_amount_max
      CHECK (amount_jpy <= 10000000);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'chk_w27_group_splits_notes_len'
      AND conrelid = 'public.w27_group_splits'::regclass
  ) THEN
    ALTER TABLE public.w27_group_splits
      ADD CONSTRAINT chk_w27_group_splits_notes_len
      CHECK (notes IS NULL OR pg_catalog.char_length(notes) <= 500);
  END IF;
END
$$;

-- ============================================================================
-- G. Live Server-Side Integrity Self-Test & Right-to-Erasure RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION public.w27_privacy_audit()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_member boolean := public.w27_is_group_member();
  v_foreign_profiles integer := 0;
  v_foreign_checklist integer := 0;
  v_foreign_packing integer := 0;
  v_foreign_expenses integer := 0;
  v_foreign_day_notes integer := 0;
  v_foreign_private_state integer := 0;
  v_foreign_memberships integer := 0;
  v_own_profile integer := 0;
  v_own_checklist integer := 0;
  v_own_packing integer := 0;
  v_own_expenses integer := 0;
  v_own_day_notes integer := 0;
  v_own_private_state integer := 0;
  v_own_active_checkin integer := 0;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT count(*)::integer INTO v_foreign_profiles
      FROM public.w27_profiles WHERE id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_checklist
      FROM public.w27_checklist_items WHERE user_id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_packing
      FROM public.w27_packing_items WHERE user_id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_expenses
      FROM public.w27_expenses WHERE user_id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_day_notes
      FROM public.w27_day_notes WHERE user_id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_private_state
      FROM public.w27_user_private_state WHERE user_id <> v_uid;
    SELECT count(*)::integer INTO v_foreign_memberships
      FROM public.w27_memberships WHERE user_id <> v_uid;

    SELECT count(*)::integer INTO v_own_profile
      FROM public.w27_profiles WHERE id = v_uid;
    SELECT count(*)::integer INTO v_own_checklist
      FROM public.w27_checklist_items WHERE user_id = v_uid;
    SELECT count(*)::integer INTO v_own_packing
      FROM public.w27_packing_items WHERE user_id = v_uid;
    SELECT count(*)::integer INTO v_own_expenses
      FROM public.w27_expenses WHERE user_id = v_uid;
    SELECT count(*)::integer INTO v_own_day_notes
      FROM public.w27_day_notes WHERE user_id = v_uid;
    SELECT count(*)::integer INTO v_own_private_state
      FROM public.w27_user_private_state WHERE user_id = v_uid;
    SELECT count(*)::integer INTO v_own_active_checkin
      FROM public.w27_checkins
      WHERE user_id = v_uid AND expires_at > pg_catalog.now();
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'authenticated', v_uid IS NOT NULL,
    'is_group_member', COALESCE(v_member, false),
    'user_id', COALESCE(v_uid::text, ''),
    'migration_004_active', true,
    'foreign_rows_visible', pg_catalog.jsonb_build_object(
      'profiles', v_foreign_profiles,
      'checklist', v_foreign_checklist,
      'packing', v_foreign_packing,
      'expenses', v_foreign_expenses,
      'day_notes', v_foreign_day_notes,
      'private_state', v_foreign_private_state,
      'memberships', v_foreign_memberships
    ),
    'own_row_counts', pg_catalog.jsonb_build_object(
      'profile', v_own_profile,
      'checklist', v_own_checklist,
      'packing', v_own_packing,
      'expenses', v_own_expenses,
      'day_notes', v_own_day_notes,
      'private_state', v_own_private_state,
      'active_checkin', v_own_active_checkin
    ),
    'checked_at', pg_catalog.now()::text
  );
END;
$$;

REVOKE ALL ON FUNCTION public.w27_privacy_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.w27_privacy_audit() TO authenticated;

CREATE OR REPLACE FUNCTION public.w27_wipe_my_personal_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_del_checklist integer := 0;
  v_del_packing integer := 0;
  v_del_expenses integer := 0;
  v_del_day_notes integer := 0;
  v_del_private_state integer := 0;
  v_del_checkins integer := 0;
  v_profiles_reset integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.w27_is_group_member() THEN
    RAISE EXCEPTION 'Unauthorized: verified group membership required'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.w27_checklist_items WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_checklist = ROW_COUNT;

  DELETE FROM public.w27_packing_items WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_packing = ROW_COUNT;

  DELETE FROM public.w27_expenses WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_expenses = ROW_COUNT;

  DELETE FROM public.w27_day_notes WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_day_notes = ROW_COUNT;

  DELETE FROM public.w27_user_private_state WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_private_state = ROW_COUNT;

  DELETE FROM public.w27_checkins WHERE user_id = v_uid;
  GET DIAGNOSTICS v_del_checkins = ROW_COUNT;

  UPDATE public.w27_profiles
  SET
    arrival_flight = NULL,
    arrival_time = NULL,
    departure_flight = NULL,
    departure_time = NULL
  WHERE id = v_uid;
  GET DIAGNOSTICS v_profiles_reset = ROW_COUNT;

  RETURN pg_catalog.jsonb_build_object(
    'deleted', pg_catalog.jsonb_build_object(
      'checklist', v_del_checklist,
      'packing', v_del_packing,
      'expenses', v_del_expenses,
      'day_notes', v_del_day_notes,
      'private_state', v_del_private_state,
      'checkins', v_del_checkins
    ),
    'flights_cleared', v_profiles_reset > 0,
    'wiped_at', pg_catalog.now()::text
  );
END;
$$;

REVOKE ALL ON FUNCTION public.w27_wipe_my_personal_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.w27_wipe_my_personal_data() TO authenticated;
