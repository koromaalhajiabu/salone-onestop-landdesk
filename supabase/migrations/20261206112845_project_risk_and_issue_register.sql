create table public.project_risks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  risk_code text not null,
  category text not null check (category in ('land_access','schedule','environmental_social','consultation','resettlement','institutional','financial','legal_referral','security','other')),
  title text not null check (char_length(btrim(title)) between 3 and 180),
  description text not null check (char_length(btrim(description)) between 10 and 4000),
  inherent_rating text not null default 'medium' check (inherent_rating in ('low','medium','high','critical')),
  mitigation_action text not null check (char_length(btrim(mitigation_action)) between 5 and 3000),
  owner_user_id uuid references auth.users(id) on delete set null,
  due_date date,
  status text not null default 'open' check (status in ('open','mitigating','monitoring','accepted','closed')),
  residual_rating text check (residual_rating is null or residual_rating in ('low','medium','high','critical')),
  external_reference text,
  created_by uuid not null default auth.uid() references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id,risk_code)
);
alter table public.project_risks enable row level security;
revoke all on public.project_risks from anon, authenticated;
grant select,insert,update on public.project_risks to authenticated;
create policy project_risks_read_project on public.project_risks for select to authenticated using (private.can_access_project(project_id));
create policy project_risks_insert_project_team on public.project_risks for insert to authenticated with check (
  created_by=(select auth.uid()) and private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards','community_liaison']) and
  (owner_user_id is null or exists(select 1 from public.project_members pm where pm.project_id=project_risks.project_id and pm.user_id=project_risks.owner_user_id))
);
create policy project_risks_update_project_team on public.project_risks for update to authenticated using (
  private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards','community_liaison'])
) with check (
  private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards','community_liaison']) and
  (owner_user_id is null or exists(select 1 from public.project_members pm where pm.project_id=project_risks.project_id and pm.user_id=project_risks.owner_user_id))
);
create policy platform_control_read_gate on public.project_risks for select to authenticated using (private.platform_control_read_allowed());
create policy platform_control_insert_gate on public.project_risks for insert to authenticated with check (private.platform_control_write_allowed());
create policy platform_control_update_gate on public.project_risks for update to authenticated using (private.platform_control_write_allowed()) with check (private.platform_control_write_allowed());
create policy platform_workspace_scope_read_gate on public.project_risks for select to authenticated using (private.platform_project_read_allowed(project_id));
create trigger platform_control_write_guard before insert or update or delete on public.project_risks for each row execute function private.platform_control_write_guard();
create trigger project_risks_activity_log after insert or update on public.project_risks for each row execute function private.log_project_operation_activity();
create trigger project_risks_updated_at before update on public.project_risks for each row execute function private.set_project_updated_by();
