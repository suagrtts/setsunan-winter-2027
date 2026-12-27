-- Setsunan University Winter Program 2027 Interactive Trip Hub
-- Migration: 002_require_auth_rls (live on nkpuuxfgkgjnavzfuyie — 0 Security Advisor errors)
-- Removes all anon access on w27_cohort_votes & w27_cohort_messages and enforces
-- server-verified group membership via public.w27_memberships + public.w27_is_group_member()
-- + public.w27_join_group(p_code text) without referencing user_metadata in RLS.

-- 1. Server-controlled group membership table
CREATE TABLE IF NOT EXISTS public.w27_memberships (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  approved_via text NOT NULL DEFAULT 'invite_code',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.w27_memberships ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.w27_memberships FROM anon;
GRANT SELECT ON public.w27_memberships TO authenticated;

DROP POLICY IF EXISTS w27_memberships_select_own ON public.w27_memberships;
CREATE POLICY w27_memberships_select_own
  ON public.w27_memberships
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 2. Group membership predicate (SECURITY INVOKER, immutable search_path)
CREATE OR REPLACE FUNCTION public.w27_is_group_member()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    (select auth.uid()) IS NOT NULL
    AND (
      lower(coalesce((select auth.jwt()) ->> 'email', '')) LIKE '%@cit.edu'
      OR EXISTS (
        SELECT 1
        FROM public.w27_memberships m
        WHERE m.user_id = (select auth.uid())
      )
    );
$$;

GRANT EXECUTE ON FUNCTION public.w27_is_group_member() TO authenticated;

-- 3. Server-side group join RPC (SECURITY DEFINER, immutable search_path)
-- Auto-approves @cit.edu emails or verifies group passcode 'WINTER2027'.
CREATE OR REPLACE FUNCTION public.w27_join_group(p_code text DEFAULT '')
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (select auth.uid());
  v_email text := lower(coalesce((select auth.jwt()) ->> 'email', ''));
  v_code text := upper(trim(coalesce(p_code, '')));
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  IF v_email LIKE '%@cit.edu' THEN
    INSERT INTO public.w27_memberships (user_id, approved_via)
    VALUES (v_uid, 'cit_edu_email')
    ON CONFLICT (user_id) DO NOTHING;
    RETURN true;
  END IF;

  IF v_code = 'WINTER2027' THEN
    INSERT INTO public.w27_memberships (user_id, approved_via)
    VALUES (v_uid, 'invite_code')
    ON CONFLICT (user_id) DO NOTHING;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.w27_join_group(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.w27_join_group(text) TO authenticated;

-- 4. Lock down w27_cohort_votes (authenticated group members only)
REVOKE ALL ON public.w27_cohort_votes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_cohort_votes TO authenticated;

DROP POLICY IF EXISTS w27_cohort_votes_select_public ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_insert_scoped ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_update_scoped ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_delete_scoped ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_select_auth ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_insert_auth ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_update_auth ON public.w27_cohort_votes;
DROP POLICY IF EXISTS w27_cohort_votes_delete_auth ON public.w27_cohort_votes;

CREATE POLICY w27_cohort_votes_select_auth
  ON public.w27_cohort_votes
  FOR SELECT
  TO authenticated
  USING (public.w27_is_group_member());

CREATE POLICY w27_cohort_votes_insert_auth
  ON public.w27_cohort_votes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.w27_is_group_member()
    AND voter_id = ((select auth.uid())::text)
    AND char_length(trim(poll_key)) BETWEEN 1 AND 64
    AND char_length(trim(option_key)) BETWEEN 1 AND 64
    AND char_length(trim(voter_name)) BETWEEN 1 AND 80
  );

CREATE POLICY w27_cohort_votes_update_auth
  ON public.w27_cohort_votes
  FOR UPDATE
  TO authenticated
  USING (
    public.w27_is_group_member()
    AND voter_id = ((select auth.uid())::text)
  )
  WITH CHECK (
    public.w27_is_group_member()
    AND voter_id = ((select auth.uid())::text)
    AND char_length(trim(poll_key)) BETWEEN 1 AND 64
    AND char_length(trim(option_key)) BETWEEN 1 AND 64
    AND char_length(trim(voter_name)) BETWEEN 1 AND 80
  );

CREATE POLICY w27_cohort_votes_delete_auth
  ON public.w27_cohort_votes
  FOR DELETE
  TO authenticated
  USING (
    public.w27_is_group_member()
    AND voter_id = ((select auth.uid())::text)
  );

-- 5. Lock down w27_cohort_messages (authenticated group members only)
REVOKE ALL ON public.w27_cohort_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.w27_cohort_messages TO authenticated;

DROP POLICY IF EXISTS w27_cohort_messages_select_public ON public.w27_cohort_messages;
DROP POLICY IF EXISTS w27_cohort_messages_insert_auth ON public.w27_cohort_messages;
DROP POLICY IF EXISTS w27_cohort_messages_update_own ON public.w27_cohort_messages;
DROP POLICY IF EXISTS w27_cohort_messages_delete_own ON public.w27_cohort_messages;
DROP POLICY IF EXISTS w27_cohort_messages_select_auth ON public.w27_cohort_messages;

CREATE POLICY w27_cohort_messages_select_auth
  ON public.w27_cohort_messages
  FOR SELECT
  TO authenticated
  USING (public.w27_is_group_member());

CREATE POLICY w27_cohort_messages_insert_auth
  ON public.w27_cohort_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.w27_is_group_member()
    AND author_id = (select auth.uid())
    AND char_length(trim(author_name)) BETWEEN 1 AND 80
    AND char_length(trim(tag)) BETWEEN 1 AND 32
    AND char_length(trim(body)) BETWEEN 1 AND 1000
  );

CREATE POLICY w27_cohort_messages_update_own
  ON public.w27_cohort_messages
  FOR UPDATE
  TO authenticated
  USING (
    public.w27_is_group_member()
    AND author_id = (select auth.uid())
  )
  WITH CHECK (
    public.w27_is_group_member()
    AND author_id = (select auth.uid())
    AND char_length(trim(author_name)) BETWEEN 1 AND 80
    AND char_length(trim(tag)) BETWEEN 1 AND 32
    AND char_length(trim(body)) BETWEEN 1 AND 1000
  );

CREATE POLICY w27_cohort_messages_delete_own
  ON public.w27_cohort_messages
  FOR DELETE
  TO authenticated
  USING (
    public.w27_is_group_member()
    AND author_id = (select auth.uid())
  );
