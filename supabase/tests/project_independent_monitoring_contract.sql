-- Contract checks for independent monitoring, verification and corrective action separation.
do $$
declare
  v_rls boolean;
  v_anon boolean;
  v_update boolean;
  v_delete boolean;
  v_findings_triggers integer;
  v_action_triggers integer;
begin
  select relrowsecurity,has_table_privilege('anon',oid,'SELECT')
    into v_rls,v_anon from pg_class where oid='public.project_monitoring_findings'::regclass;
  if not v_rls or v_anon then raise exception 'Findings RLS or anon isolation failed'; end if;
  select has_table_privilege('authenticated','public.project_monitoring_findings','UPDATE'),
         has_table_privilege('authenticated','public.project_monitoring_findings','DELETE')
    into v_update,v_delete;
  if v_update or v_delete then raise exception 'Reviewer findings must be immutable after submission'; end if;
  select count(*) into v_findings_triggers from pg_trigger where tgrelid='public.project_monitoring_findings'::regclass and not tgisinternal;
  select count(*) into v_action_triggers from pg_trigger where tgrelid='public.project_corrective_actions'::regclass and not tgisinternal;
  if v_findings_triggers < 1 or v_action_triggers < 2 then raise exception 'Audit or updated-at triggers missing'; end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename in ('project_monitoring_findings','project_corrective_actions') and policyname in ('platform_control_read_gate','platform_control_insert_gate','platform_control_update_gate','platform_workspace_scope_read_gate') and permissive<>'RESTRICTIVE') then raise exception 'Platform gates must be restrictive'; end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='project_monitoring_findings' and policyname='project_monitoring_findings_insert_independent_reviewer') then raise exception 'Independent reviewer insert policy missing'; end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='project_corrective_actions' and policyname='project_corrective_actions_independent_review') then raise exception 'Independent closure review policy missing'; end if;
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name in ('project_monitoring_findings','project_corrective_actions') and column_name in ('beneficiary_name','nin','national_id','bank_account','account_number','individual_entitlement','individual_amount')) then raise exception 'Sensitive individual data columns must not be present'; end if;
end $$;
select 'PASS — independent reviewer separation, immutable findings, corrective-action closure controls, project RLS, restrictive platform gates and audit triggers verified.' as result;
