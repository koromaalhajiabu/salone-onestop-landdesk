-- LandDesk compensation progress contract checks. Run in Supabase SQL Editor.
do $$
declare
  v_rls boolean;
  v_anon_select boolean;
  v_policy_count integer;
  v_trigger_count integer;
  v_columns text[];
begin
  select c.relrowsecurity,has_table_privilege('anon',c.oid,'SELECT')
    into v_rls,v_anon_select
  from pg_class c where c.oid='public.project_compensation_tracking'::regclass;
  if not v_rls then raise exception 'RLS is not enabled'; end if;
  if v_anon_select then raise exception 'anon can SELECT compensation tracking'; end if;
  select count(*) into v_policy_count from pg_policies where schemaname='public' and tablename='project_compensation_tracking';
  if v_policy_count < 7 then raise exception 'Expected project, platform and workspace policies'; end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename in ('project_compensation_tracking','project_risks') and policyname in ('platform_control_read_gate','platform_control_insert_gate','platform_control_update_gate','platform_workspace_scope_read_gate') and permissive<>'RESTRICTIVE') then
    raise exception 'Platform control and workspace gates must be restrictive on compensation and risk registers';
  end if;
  select count(*) into v_trigger_count from pg_trigger where tgrelid='public.project_compensation_tracking'::regclass and not tgisinternal;
  if v_trigger_count < 3 then raise exception 'Expected platform write guard, activity log and updated-at triggers'; end if;
  select array_agg(column_name::text) into v_columns from information_schema.columns where table_schema='public' and table_name='project_compensation_tracking';
  if v_columns && array['beneficiary_name','nin','national_id','bank_account','account_number','individual_entitlement','individual_amount'] then
    raise exception 'Individual beneficiary or payment identifiers must not be stored in this table';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='project_compensation_tracking' and policyname='project_compensation_update_project_team' and cmd='UPDATE') then
    raise exception 'Project-team update policy is missing';
  end if;
end $$;
select 'PASS — compensation tracking RLS, project-role policies, platform gates, audit triggers and aggregate-only schema checks passed.' as result;
