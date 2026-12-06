create table if not exists public.project_monitoring_findings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  finding_code text not null,
  review_type text not null check (review_type in ('independent_monitoring','compliance_evidence_review','site_observation','commitment_verification','follow_up_review','other')),
  finding_category text not null check (finding_category in ('environmental_social','land_access_process','resettlement_delivery','consultation_disclosure','livelihood_restoration','evidence_quality','governance','other')),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  finding_summary text not null check (char_length(btrim(finding_summary)) between 10 and 4000),
  severity text not null default 'moderate' check (severity in ('low','moderate','major','critical')),
  assessment text not null check (assessment in ('verified_against_reference','partially_supported','not_supported_by_evidence','unable_to_verify','observation_only')),
  methodology text not null default '',
  source_reference text not null default '',
  evidence_reference text not null default '',
  reviewer_notes text not null default '',
  reviewed_on date not null default current_date,
  reviewer_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  unique(project_id,finding_code),
  check (reviewer_user_id = auth.uid())
);
create table if not exists public.project_corrective_actions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  finding_id uuid not null references public.project_monitoring_findings(id) on delete restrict,
  action_code text not null,
  action_title text not null check (char_length(btrim(action_title)) between 3 and 180),
  action_description text not null check (char_length(btrim(action_description)) between 5 and 3000),
  responsible_party text not null,
  target_date date,
  status text not null default 'open' check (status in ('open','in_progress','awaiting_review','accepted_closed','returned_for_action','on_hold')),
  response_reference text not null default '',
  closure_evidence_reference text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id,action_code),
  check (created_by = auth.uid())
);
alter table public.project_monitoring_findings enable row level security;
alter table public.project_corrective_actions enable row level security;
revoke all on public.project_monitoring_findings, public.project_corrective_actions from anon, authenticated;
grant select,insert on public.project_monitoring_findings to authenticated;
grant select,insert,update on public.project_corrective_actions to authenticated;
create policy project_monitoring_findings_read_project on public.project_monitoring_findings for select to authenticated using (private.can_access_project(project_id));
create policy project_monitoring_findings_insert_independent_reviewer on public.project_monitoring_findings for insert to authenticated with check (reviewer_user_id=(select auth.uid()) and private.can_project_act(project_id,array['auditor']));
create policy project_corrective_actions_read_project on public.project_corrective_actions for select to authenticated using (private.can_access_project(project_id));
create policy project_corrective_actions_insert_project_team on public.project_corrective_actions for insert to authenticated with check (created_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']));
create policy project_corrective_actions_update_project_team on public.project_corrective_actions for update to authenticated using (private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards'])) with check (private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']) and status not in ('accepted_closed','returned_for_action'));
create policy project_corrective_actions_independent_review on public.project_corrective_actions for update to authenticated using (private.can_project_act(project_id,array['auditor']) and status='awaiting_review') with check (private.can_project_act(project_id,array['auditor']) and status in ('accepted_closed','returned_for_action'));
do $$
declare t text;
begin
 foreach t in array array['project_monitoring_findings','project_corrective_actions'] loop
  execute format('create policy platform_control_read_gate on public.%I as restrictive for select to authenticated using (private.platform_control_read_allowed())',t);
  execute format('create policy platform_control_insert_gate on public.%I as restrictive for insert to authenticated with check (private.platform_control_write_allowed())',t);
  execute format('create policy platform_control_update_gate on public.%I as restrictive for update to authenticated using (private.platform_control_write_allowed()) with check (private.platform_control_write_allowed())',t);
  execute format('create policy platform_workspace_scope_read_gate on public.%I as restrictive for select to authenticated using (private.platform_project_read_allowed(project_id))',t);
 end loop;
end $$;
create trigger project_monitoring_findings_activity after insert on public.project_monitoring_findings for each row execute function private.log_project_operation_activity();
create trigger project_corrective_actions_activity after insert or update on public.project_corrective_actions for each row execute function private.log_project_operation_activity();
create trigger project_corrective_actions_updated_at before update on public.project_corrective_actions for each row execute function private.set_project_updated_by();
