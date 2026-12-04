-- LandDesk read-only security invariants.
-- Run in the Supabase SQL Editor or through a trusted database connection.
-- This file contains SELECT-only checks; it creates no data and changes no schema.
-- These checks inspect grants and policy definitions. They do not replace live
-- two-account browser tests or an independent penetration test.

with checks as (
  select
    'All application tables have RLS enabled'::text as check_name,
    not exists (
      select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r','p')
        and not c.relispartition and c.relrowsecurity = false
    ) as passed,
    'Every public application table is checked for RLS.'::text as detail

  union all
  select
    'Anonymous role has no direct table privileges',
    not exists (
      select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind in ('r','p')
        and (has_table_privilege('anon',c.oid,'SELECT')
          or has_table_privilege('anon',c.oid,'INSERT')
          or has_table_privilege('anon',c.oid,'UPDATE')
          or has_table_privilege('anon',c.oid,'DELETE'))
    ),
    'No anon SELECT/INSERT/UPDATE/DELETE grants on public application tables.'

  union all
  select
    'Private functions have no PUBLIC execution grant',
    not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
      where n.nspname='private' and a.grantee=0 and a.privilege_type='EXECUTE'
    ),
    'Default PUBLIC EXECUTE has been revoked from private routines.'

  union all
  select
    'Private functions cannot be executed by anon',
    not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='private' and has_function_privilege('anon',p.oid,'EXECUTE')
    ) and not has_schema_privilege('anon','private','USAGE'),
    'Anonymous users have neither private-schema usage nor function execution.'

  union all
  select
    'Security-definer functions pin an empty search_path',
    not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='private' and p.prosecdef
        and not coalesce(p.proconfig @> array['search_path=""']::text[],false)
    ),
    'All private SECURITY DEFINER functions use search_path = empty.'

  union all
  select
    'Public RPC functions are not executable by anon',
    not exists (
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and has_function_privilege('anon',p.oid,'EXECUTE')
    ),
    'Public wrapper functions are not anonymous endpoints.'

  union all
  select
    'Application read policy scopes applicants and assigned staff',
    exists (
      select 1 from pg_policies
      where schemaname='public' and tablename='applications'
        and policyname='applications_read_applicant_or_staff'
        and qual ilike '%applicant_user_id%'
        and qual ilike '%assigned_user_id%'
        and qual ilike '%has_org_role%'
    ),
    'Applicant ownership and assigned-staff role predicates are present.'

  union all
  select
    'Document read policy scopes case access',
    exists (
      select 1 from pg_policies
      where schemaname='public' and tablename='application_documents'
        and policyname='application_documents_read_applicant_or_staff'
        and qual ilike '%applicant_user_id%'
        and qual ilike '%assigned_user_id%'
        and qual ilike '%has_org_role%'
    ),
    'Document metadata access is tied to the parent case and staff role.'

  union all
  select
    'Land document bucket is private',
    exists (
      select 1 from storage.buckets
      where id='land-service-documents' and public=false
        and file_size_limit <= 10485760
        and allowed_mime_types @> array['application/pdf','image/jpeg','image/png']::text[]
    ),
    'The case document bucket is private and limited to PDF/JPEG/PNG up to 10 MB.'

  union all
  select
    'Storage object policies exclude anon and public roles',
    not exists (
      select 1 from pg_policies
      where schemaname='storage' and tablename='objects'
        and roles && array['anon','public']::name[]
    ),
    'Storage object policies are not granted to anon or PUBLIC.'

  union all
  select
    'Application updates are limited to workflow fields',
    has_column_privilege('authenticated','public.applications','status','UPDATE')
      and has_column_privilege('authenticated','public.applications','review_note','UPDATE')
      and not has_column_privilege('authenticated','public.applications','applicant_user_id','UPDATE')
      and not has_column_privilege('authenticated','public.applications','organization_id','UPDATE')
      and not has_column_privilege('authenticated','public.applications','service_id','UPDATE')
      and not has_column_privilege('authenticated','public.applications','reference_code','UPDATE'),
    'Authenticated users can update status/notes but not ownership, workspace, service or reference fields.'

  union all
  select
    'Document updates preserve file identity and location',
    has_column_privilege('authenticated','public.application_documents','status','UPDATE')
      and has_column_privilege('authenticated','public.application_documents','review_note','UPDATE')
      and has_column_privilege('authenticated','public.application_documents','reviewed_by','UPDATE')
      and has_column_privilege('authenticated','public.application_documents','reviewed_at','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','storage_path','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','application_id','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','organization_id','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','uploaded_by','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','mime_type','UPDATE')
      and not has_column_privilege('authenticated','public.application_documents','file_size','UPDATE'),
    'Review status fields are writable; original document identity and storage path are not.'

  union all
  select
    'Decision, recommendation and audit tables reject direct writes',
    not exists (
      select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public'
        and c.relname in ('application_decisions','application_recommendations','application_events','application_assignment_history')
        and (
          has_table_privilege('authenticated',c.oid,'INSERT')
          or has_table_privilege('authenticated',c.oid,'UPDATE')
          or has_table_privilege('authenticated',c.oid,'DELETE')
        )
    ),
    'These records are written through validated server routines or database triggers.'

  union all
  select
    'Supervisor decision function blocks self-approval',
    exists (
      select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='private' and p.proname='record_application_decision'
        and lower(pg_get_functiondef(p.oid)) like '%v_rec.recommended_by=(select auth.uid())%'
    ),
    'The decision function checks that approver and recommender are different users.'

  union all
  select
    'Pilot acceptance evidence has RLS enabled',
    exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname='pilot_acceptance_test_results' and c.relrowsecurity=true),
    'The manual test evidence register is protected by row-level security.'

  union all
  select
    'Pilot acceptance evidence grants are append-only',
    has_table_privilege('authenticated','public.pilot_acceptance_test_results','SELECT')
      and has_table_privilege('authenticated','public.pilot_acceptance_test_results','INSERT')
      and not has_table_privilege('authenticated','public.pilot_acceptance_test_results','UPDATE')
      and not has_table_privilege('authenticated','public.pilot_acceptance_test_results','DELETE')
      and not has_table_privilege('anon','public.pilot_acceptance_test_results','SELECT')
      and not has_table_privilege('anon','public.pilot_acceptance_test_results','INSERT'),
    'Authenticated users may read/insert within policy scope; no authenticated update/delete or anonymous table access.'

  union all
  select
    'Pilot acceptance policies restrict evidence to platform admins or workspace managers',
    exists (select 1 from pg_policies where schemaname='public' and tablename='pilot_acceptance_test_results'
      and policyname='pilot_acceptance_test_results_select_authorized_managers'
      and qual ilike '%is_platform_super_admin%' and qual ilike '%has_org_role%')
    and exists (select 1 from pg_policies where schemaname='public' and tablename='pilot_acceptance_test_results'
      and policyname='pilot_acceptance_test_results_insert_authorized_managers'
      and with_check ilike '%is_platform_super_admin%' and with_check ilike '%has_org_role%' and with_check ilike '%tested_by%'),
    'Read and insert require platform super admin or Owner/Admin membership in the record workspace.'

  union all
  select
    'Every RLS table has the privileged AAL2 restrictive policy',
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and c.relrowsecurity=true)
    =
    (select count(*) from pg_policies p
      where p.schemaname='public'
        and p.policyname='privileged_accounts_require_aal2_when_totp_enrolled'
        and p.permissive='RESTRICTIVE'),
    'All RLS-enabled application tables enforce account-level MFA when a privileged user has a verified factor.'

  union all
  select
    'Every RLS table has the privileged MFA write guard',
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and c.relrowsecurity=true)
    =
    (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and not t.tgisinternal
        and t.tgname='privileged_accounts_require_aal2_before_write'),
    'Database triggers also guard writes executed through SECURITY DEFINER workflow routines.'

  union all
  select
    'Private Storage access has the privileged AAL2 restrictive policy',
    exists (select 1 from pg_policies
      where schemaname='storage' and tablename='objects'
        and policyname='privileged_accounts_require_aal2_when_totp_enrolled'
        and permissive='RESTRICTIVE'),
    'Authenticated object access and object writes require AAL2 after the privileged account enrolls TOTP.'

  union all
  select
    'Private Storage writes have the privileged MFA guard',
    exists (select 1 from pg_trigger t
      join pg_class c on c.oid=t.tgrelid
      join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='storage' and c.relname='objects'
        and not t.tgisinternal and t.tgname='privileged_accounts_require_aal2_before_write'),
    'Storage object creation, changes and deletion have an additional database write guard.'

  union all
  select
    'TOTP factor lookup is restricted to verified factors',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='private' and p.proname='has_verified_totp_factor'
        and p.prosecdef and lower(pg_get_functiondef(p.oid)) like '%auth.mfa_factors%'
        and lower(pg_get_functiondef(p.oid)) like '%status%verified%'),
    'Only verified TOTP factors activate the database AAL2 gate.'

  union all
  select
    'MFA status RPC is authenticated-only',
    has_function_privilege('authenticated','public.landdesk_mfa_status()','EXECUTE')
      and not has_function_privilege('anon','public.landdesk_mfa_status()','EXECUTE'),
    'The account security status function cannot be called by anonymous users.'

)
select check_name, passed, detail
from checks
order by check_name;
