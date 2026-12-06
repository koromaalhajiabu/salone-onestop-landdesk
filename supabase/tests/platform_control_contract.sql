-- LandDesk Platform Control Centre database contract.
-- Run with a catalog-inspection role in Supabase SQL Editor.
-- Read-only assertions; no data or control mode changes are made.
DO $$
DECLARE
  v_public_tables integer;
  v_rls_tables integer;
  v_gate_tables integer;
  v_guard_triggers integer;
  v_count integer;
  v_definition text;
BEGIN
  SELECT count(*) INTO v_public_tables
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r';

  SELECT count(*) INTO v_rls_tables
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity;

  IF v_public_tables <> v_rls_tables THEN
    RAISE EXCEPTION 'RLS is not enabled on every public table (% of %).',v_rls_tables,v_public_tables;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r'
      AND has_table_privilege('anon',c.oid,'SELECT')
  ) THEN
    RAISE EXCEPTION 'Anonymous role has direct SELECT access to a public application table.';
  END IF;

  FOREACH v_definition IN ARRAY ARRAY['platform_control_state','platform_user_access','platform_control_audit'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname=v_definition AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Control table public.% is missing or RLS is disabled.',v_definition;
    END IF;
    IF has_table_privilege('anon',format('public.%I',v_definition),'SELECT')
       OR has_table_privilege('authenticated',format('public.%I',v_definition),'SELECT')
       OR has_table_privilege('authenticated',format('public.%I',v_definition),'INSERT')
       OR has_table_privilege('authenticated',format('public.%I',v_definition),'UPDATE')
       OR has_table_privilege('authenticated',format('public.%I',v_definition),'DELETE') THEN
      RAISE EXCEPTION 'Control table public.% has direct client grants.',v_definition;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
      AND tablename=v_definition AND policyname like '%deny_direct%') THEN
      RAISE EXCEPTION 'Control table public.% is missing its direct-client deny policy.',v_definition;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_gate_tables
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity
    AND c.relname NOT IN ('platform_control_state','platform_user_access','platform_control_audit')
    AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='platform_control_read_gate')
    AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='platform_control_insert_gate')
    AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='platform_control_update_gate')
    AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='platform_control_delete_gate');

  IF v_gate_tables <> (v_rls_tables-3) THEN
    RAISE EXCEPTION 'Global system gates are incomplete (% of % app tables).',v_gate_tables,v_rls_tables-3;
  END IF;

  SELECT count(*) INTO v_guard_triggers
  FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND not t.tgisinternal
    AND t.tgname='platform_control_write_guard';
  IF v_guard_triggers <> (v_rls_tables-3) THEN
    RAISE EXCEPTION 'Write-guard triggers are incomplete (% of % app tables).',v_guard_triggers,v_rls_tables-3;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='platform_control_storage_read_gate' AND permissive='RESTRICTIVE')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='platform_control_storage_insert_gate' AND permissive='RESTRICTIVE')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='land_docs_workspace_active_select' AND permissive='RESTRICTIVE')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
      AND policyname='land_docs_workspace_active_insert' AND permissive='RESTRICTIVE') THEN
    RAISE EXCEPTION 'Storage global/workspace control policies are incomplete.';
  END IF;

  IF has_function_privilege('anon','public.platform_get_control_snapshot()','EXECUTE')
     OR has_function_privilege('anon','public.platform_set_system_mode(text,text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_set_workspace_status(uuid,boolean,text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_set_user_access(text,text,text)','EXECUTE')
     OR has_function_privilege('anon','public.platform_get_my_access_state()','EXECUTE') THEN
    RAISE EXCEPTION 'Anonymous role can execute a Platform Control RPC.';
  END IF;

  IF NOT has_function_privilege('authenticated','public.platform_get_control_snapshot()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_set_system_mode(text,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_set_workspace_status(uuid,boolean,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_set_user_access(text,text,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.platform_get_my_access_state()','EXECUTE') THEN
    RAISE EXCEPTION 'Authenticated Platform Control RPC grants are incomplete.';
  END IF;

  SELECT pg_get_functiondef('private.has_org_role(uuid,text[])'::regprocedure) INTO v_definition;
  IF position('o.is_active=true' in replace(v_definition,' ',''))=0 THEN
    RAISE EXCEPTION 'Workspace role helper does not enforce active workspace state.';
  END IF;

  SELECT pg_get_functiondef('private.is_project_member(uuid,text[])'::regprocedure) INTO v_definition;
  IF position('o.is_active=true' in replace(v_definition,' ',''))=0 THEN
    RAISE EXCEPTION 'Project membership helper does not enforce active workspace state.';
  END IF;


  SELECT pg_get_functiondef('private.platform_control_write_guard()'::regprocedure) INTO v_definition;
  IF position('session_userin(''postgres'',''supabase_admin'')' in replace(v_definition,' ',''))=0 THEN
    RAISE EXCEPTION 'Database maintenance bypass for the privileged postgres/supabase_admin session is missing.';
  END IF;

  SELECT pg_get_functiondef('private.set_project_responsibility_updated_by()'::regprocedure) INTO v_definition;
  IF position('new.project_idisdistinctfromold.project_id' in replace(v_definition,' ',''))=0
     OR position('new.created_byisdistinctfromold.created_by' in replace(v_definition,' ',''))=0
     OR position('new.idisdistinctfromold.id' in replace(v_definition,' ',''))=0 THEN
    RAISE EXCEPTION 'Institutional responsibility identity, project assignment or creator immutability guard is missing.';
  END IF;

  IF (SELECT mode FROM public.platform_control_state WHERE singleton=true) NOT IN ('active','read_only','frozen') THEN
    RAISE EXCEPTION 'Platform mode state is invalid.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.platform_control_state WHERE singleton=true) THEN
    RAISE EXCEPTION 'Platform control singleton state is missing.';
  END IF;
END;
$$;

SELECT 'PASS' AS result,
       'Platform Control Centre RLS, workspace gates, trigger guards, RPC grants and private control-table contract passed.' AS detail;
