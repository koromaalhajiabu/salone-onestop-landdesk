create table if not exists public.project_compensation_tracking (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  record_code text not null,
  compensation_category text not null check (compensation_category in ('land_access','structure','crop_tree','livelihood_restoration','relocation_support','community_asset','other')),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  description text not null check (char_length(btrim(description)) between 5 and 3000),
  plan_type text not null default 'RAP' check (plan_type in ('RAP','LRP','other')),
  approval_reference text not null,
  funding_source text not null,
  currency_code text not null check (currency_code in ('SLE','USD','EUR','GBP')),
  approved_aggregate_amount numeric(18,2) not null default 0 check (approved_aggregate_amount >= 0),
  reported_aggregate_paid_amount numeric(18,2) not null default 0 check (reported_aggregate_paid_amount >= 0 and reported_aggregate_paid_amount <= approved_aggregate_amount),
  aggregate_cases_count integer not null default 0 check (aggregate_cases_count >= 0),
  reported_completed_cases_count integer not null default 0 check (reported_completed_cases_count >= 0 and reported_completed_cases_count <= aggregate_cases_count),
  funding_status text not null default 'not_confirmed' check (funding_status in ('not_confirmed','requested','partially_available','available','delayed','not_applicable')),
  delivery_status text not null default 'planned' check (delivery_status in ('planned','verification_pending','ready_for_payment','payment_in_progress','reported_completed','reconciliation_pending','reconciled','on_hold')),
  responsible_party text not null,
  target_date date,
  external_payment_batch_reference text not null default '',
  reconciliation_reference text not null default '',
  evidence_reference text not null default '',
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id,record_code)
);
alter table public.project_compensation_tracking enable row level security;
revoke all on public.project_compensation_tracking from anon, authenticated;
grant select,insert,update on public.project_compensation_tracking to authenticated;
drop policy if exists project_compensation_read_project on public.project_compensation_tracking;
create policy project_compensation_read_project on public.project_compensation_tracking for select to authenticated using (private.can_access_project(project_id));
drop policy if exists project_compensation_insert_project_team on public.project_compensation_tracking;
create policy project_compensation_insert_project_team on public.project_compensation_tracking for insert to authenticated with check (created_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']));
drop policy if exists project_compensation_update_project_team on public.project_compensation_tracking;
create policy project_compensation_update_project_team on public.project_compensation_tracking for update to authenticated using (private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards'])) with check (private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']));
drop policy if exists platform_control_read_gate on public.project_compensation_tracking;
create policy platform_control_read_gate on public.project_compensation_tracking for select to authenticated using (private.platform_control_read_allowed());
drop policy if exists platform_control_insert_gate on public.project_compensation_tracking;
create policy platform_control_insert_gate on public.project_compensation_tracking for insert to authenticated with check (private.platform_control_write_allowed());
drop policy if exists platform_control_update_gate on public.project_compensation_tracking;
create policy platform_control_update_gate on public.project_compensation_tracking for update to authenticated using (private.platform_control_write_allowed()) with check (private.platform_control_write_allowed());
drop policy if exists platform_workspace_scope_read_gate on public.project_compensation_tracking;
create policy platform_workspace_scope_read_gate on public.project_compensation_tracking for select to authenticated using (private.platform_project_read_allowed(project_id));
drop trigger if exists platform_control_write_guard on public.project_compensation_tracking;
create trigger platform_control_write_guard before insert or update or delete on public.project_compensation_tracking for each row execute function private.platform_control_write_guard();
drop trigger if exists project_compensation_activity_log on public.project_compensation_tracking;
create trigger project_compensation_activity_log after insert or update on public.project_compensation_tracking for each row execute function private.log_project_operation_activity();
drop trigger if exists project_compensation_updated_at on public.project_compensation_tracking;
create trigger project_compensation_updated_at before update on public.project_compensation_tracking for each row execute function private.set_project_updated_by();
