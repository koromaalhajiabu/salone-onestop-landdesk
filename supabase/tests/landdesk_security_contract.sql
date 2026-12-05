-- LandDesk read-only security contract checks.
-- Run with a database role that can inspect catalogs (for example, in the Supabase SQL Editor).
-- This script raises an exception if a required baseline is not present. It does not modify data.

DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'projects',
    'project_members',
    'project_work_items',
    'consultation_events',
    'resettlement_commitments',
    'project_evidence',
    'project_activity',
    'project_sites',
    'affected_asset_refs'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = v_table
        AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RLS is not enabled on public.%', v_table;
    END IF;

    IF has_table_privilege('anon', format('public.%I', v_table), 'SELECT') THEN
      RAISE EXCEPTION 'anon has direct SELECT privilege on public.%', v_table;
    END IF;

    IF NOT has_table_privilege('authenticated', format('public.%I', v_table), 'SELECT') THEN
      RAISE EXCEPTION 'authenticated is missing SELECT privilege on public.%', v_table;
    END IF;
  END LOOP;

  IF has_table_privilege('authenticated', 'public.project_evidence', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated still has DELETE privilege on project_evidence';
  END IF;

  IF has_table_privilege('authenticated', 'public.project_activity', 'INSERT')
     OR has_table_privilege('authenticated', 'public.project_activity', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.project_activity', 'DELETE') THEN
    RAISE EXCEPTION 'authenticated can directly mutate project_activity';
  END IF;

  IF EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id IN ('land-service-documents', 'landdesk-project-evidence')
      AND public
  ) THEN
    RAISE EXCEPTION 'A LandDesk document bucket is public';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'land-service-documents' AND public = false
  ) OR NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'landdesk-project-evidence' AND public = false
  ) THEN
    RAISE EXCEPTION 'A required private LandDesk bucket is missing or not private';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'landdesk_mfa_status'
      AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'landdesk_mfa_status must remain SECURITY INVOKER';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private'
      AND p.proname = 'log_project_operation_activity'
      AND p.prosecdef
      AND p.proconfig @> ARRAY['search_path=""']
  ) THEN
    RAISE EXCEPTION 'Project activity trigger function must be SECURITY DEFINER with an empty search_path';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private'
      AND p.proname = 'can_access_project_storage'
      AND p.prosecdef
      AND p.proconfig @> ARRAY['search_path=""']
  ) THEN
    RAISE EXCEPTION 'Project Storage access helper must be SECURITY DEFINER with an empty search_path';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'projects', 'project_members', 'project_work_items', 'consultation_events',
    'resettlement_commitments', 'project_evidence', 'project_sites', 'affected_asset_refs'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = v_table
        AND t.tgname = v_table || '_activity_log'
        AND NOT t.tgisinternal
    ) THEN
      RAISE EXCEPTION 'Activity history trigger is missing on public.%', v_table;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'landdesk_project_evidence_select' AND cmd = 'SELECT'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'landdesk_project_evidence_insert' AND cmd = 'INSERT'
  ) THEN
    RAISE EXCEPTION 'Project evidence Storage read/upload policies are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='workspace_invitations' AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Workspace invitation table is missing or RLS is disabled';
  END IF;
  IF has_table_privilege('anon','public.workspace_invitations','SELECT')
     OR has_table_privilege('authenticated','public.workspace_invitations','SELECT') THEN
    RAISE EXCEPTION 'Workspace invitation table is directly readable';
  END IF;
  IF has_function_privilege('anon','public.accept_workspace_invitation(text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_create_workspace_invitation(uuid,text,text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_revoke_workspace_invitation(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous role can execute an invitation management RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.accept_workspace_invitation(text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_create_workspace_invitation(uuid,text,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_list_workspace_invitations(uuid)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_revoke_workspace_invitation(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated invitation RPC grants are incomplete';
  END IF;
END;
$$;

SELECT
  'PASS' AS result,
  'LandDesk database security contract checks completed.' AS detail;
