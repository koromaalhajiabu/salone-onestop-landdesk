drop policy if exists project_corrective_actions_update_project_team on public.project_corrective_actions;
drop policy if exists project_corrective_actions_independent_review on public.project_corrective_actions;
create policy project_corrective_actions_update_scoped on public.project_corrective_actions for update to authenticated
using (
  private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards'])
  or (private.can_project_act(project_id,array['auditor']) and status='awaiting_review')
)
with check (
  (private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']) and status not in ('accepted_closed','returned_for_action'))
  or (private.can_project_act(project_id,array['auditor']) and status in ('accepted_closed','returned_for_action'))
);
create index if not exists project_monitoring_findings_project_reviewed_idx on public.project_monitoring_findings(project_id,reviewed_on desc);
create index if not exists project_monitoring_findings_reviewer_idx on public.project_monitoring_findings(reviewer_user_id);
create index if not exists project_corrective_actions_finding_idx on public.project_corrective_actions(finding_id);
create index if not exists project_corrective_actions_created_by_idx on public.project_corrective_actions(created_by);
create index if not exists project_corrective_actions_updated_by_idx on public.project_corrective_actions(updated_by);
