-- Project operations foundation for LandDesk.
-- Adds project-scoped work, consultation, RAP/LRP commitment, evidence and audit records.
-- This is not a national land registry or a statutory land-decision system.

begin;

create table if not exists public.projects (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete restrict,
 project_code text not null check(length(trim(project_code)) between 2 and 40),
 name text not null check(length(trim(name)) between 3 and 180),
 sector text not null check(sector in ('mining','transport','energy','agriculture','water_sanitation','public_infrastructure','industrial','other')),
 proponent text not null check(length(trim(proponent)) between 2 and 180),
 implementation_unit text not null default '',
 description text not null default '' check(length(description)<=5000),
 districts text[] not null default '{}'::text[],
 communities text[] not null default '{}'::text[],
 start_date date,
 end_date date,
 status text not null default 'planning' check(status in ('planning','active','paused','closed')),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint projects_org_code_unique unique(organization_id,project_code),
 constraint projects_id_org_unique unique(id,organization_id),
 constraint projects_date_range check(end_date is null or start_date is null or end_date>=start_date)
);

create table if not exists public.project_members (
 project_id uuid not null,
 organization_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller','auditor')),
 added_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 primary key(project_id,user_id),
 constraint project_members_project_org_fk foreign key(project_id,organization_id)
  references public.projects(id,organization_id) on delete cascade
);

create table if not exists public.project_work_items (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 reference_code text not null default ('PW-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
 workstream text not null check(workstream in ('land_access','affected_asset','consultation','compensation_followup','rap_action','lrp_action','other')),
 title text not null check(length(trim(title)) between 3 and 180),
 description text not null default '' check(length(description)<=5000),
 priority text not null default 'Normal' check(priority in ('Normal','High','Urgent')),
 status text not null default 'Open' check(status in ('Open','In progress','Waiting for evidence','Completed','On hold','Cancelled')),
 assigned_to uuid,
 due_date date,
 external_reference text not null default '' check(length(external_reference)<=180),
 created_by uuid not null default auth.uid() references auth.users(id),
 updated_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 completed_at timestamptz,
 constraint project_work_items_ref_unique unique(project_id,reference_code),
 constraint project_work_items_id_project_unique unique(id,project_id),
 constraint project_work_items_assignee_fk foreign key(project_id,assigned_to)
  references public.project_members(project_id,user_id)
);

create table if not exists public.consultation_events (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 event_type text not null default 'community_meeting' check(event_type in ('community_meeting','disclosure_session','focus_group','public_notice','follow_up','other')),
 event_date date not null,
 district text not null default '',
 community text not null check(length(trim(community)) between 2 and 180),
 location_description text not null default '' check(length(location_description)<=300),
 languages_used text[] not null default '{}'::text[],
 topic text not null check(length(trim(topic)) between 3 and 300),
 summary text not null check(length(trim(summary)) between 10 and 5000),
 participants_total integer not null default 0 check(participants_total between 0 and 10000),
 follow_up_required boolean not null default false,
 follow_up_summary text not null default '' check(length(follow_up_summary)<=2000),
 linked_work_item_id uuid,
 external_reference text not null default '' check(length(external_reference)<=180),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint consultation_events_id_project_unique unique(id,project_id),
 constraint consultation_events_work_item_fk foreign key(linked_work_item_id,project_id)
  references public.project_work_items(id,project_id)
);

create table if not exists public.resettlement_commitments (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 plan_type text not null check(plan_type in ('RAP','LRP','other')),
 commitment_code text not null check(length(trim(commitment_code)) between 2 and 60),
 title text not null check(length(trim(title)) between 3 and 180),
 description text not null default '' check(length(description)<=5000),
 responsible_party text not null default '' check(length(responsible_party)<=180),
 milestone text not null default '' check(length(milestone)<=180),
 due_date date,
 status text not null default 'Planned' check(status in ('Planned','In progress','Awaiting evidence','Completed','On hold','Cancelled')),
 linked_work_item_id uuid,
 external_approval_reference text not null default '' check(length(external_approval_reference)<=180),
 evidence_reference text not null default '' check(length(evidence_reference)<=300),
 created_by uuid not null default auth.uid() references auth.users(id),
 updated_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 verified_at timestamptz,
 constraint resettlement_commitments_code_unique unique(project_id,commitment_code),
 constraint resettlement_commitments_id_project_unique unique(id,project_id),
 constraint resettlement_commitments_work_item_fk foreign key(linked_work_item_id,project_id)
  references public.project_work_items(id,project_id)
);

create table if not exists public.project_activity (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 actor_user_id uuid references auth.users(id),
 record_type text not null,
 record_id uuid not null,
 action text not null,
 summary text not null default '',
 created_at timestamptz not null default now()
);

create table if not exists public.project_evidence (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 parent_type text not null check(parent_type in ('project','work_item','consultation','commitment')),
 parent_id uuid not null,
 category text not null default 'supporting_record' check(category in ('supporting_record','consultation_record','meeting_minutes','approved_plan_reference','survey_or_asset_reference','approval_reference','completion_evidence','other')),
 storage_path text not null unique,
 original_filename text not null check(length(original_filename) between 1 and 255),
 mime_type text not null check(mime_type in ('application/pdf','image/jpeg','image/png')),
 file_size bigint not null check(file_size between 1 and 10485760),
 notes text not null default '' check(length(notes)<=1200),
 uploaded_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 constraint project_evidence_path_owner_check check(storage_path like project_id::text||'/'||uploaded_by::text||'/%')
);

create index if not exists projects_org_status_idx on public.projects(organization_id,status,updated_at desc);
create index if not exists project_members_user_idx on public.project_members(user_id,project_id);
create index if not exists project_work_items_project_status_due_idx on public.project_work_items(project_id,status,due_date);
create index if not exists project_work_items_assigned_idx on public.project_work_items(assigned_to,status,due_date);
create index if not exists consultation_events_project_date_idx on public.consultation_events(project_id,event_date desc);
create index if not exists resettlement_commitments_project_status_due_idx on public.resettlement_commitments(project_id,status,due_date);
create index if not exists project_activity_project_created_idx on public.project_activity(project_id,created_at desc);
create index if not exists project_evidence_project_created_idx on public.project_evidence(project_id,created_at desc);

create or replace function private.is_project_member(p_project_id uuid,p_roles text[] default null)
returns boolean language sql stable security definer set search_path=''
as $fn$
 select (select auth.uid()) is not null and exists(
  select 1 from public.project_members pm where pm.project_id=p_project_id and pm.user_id=(select auth.uid())
  and (p_roles is null or pm.role=any(p_roles))
 );
$fn$;

create or replace function private.is_workspace_member(p_organization_id uuid,p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $fn$
 select (select auth.uid()) is not null and exists(
  select 1 from public.organization_members om where om.organization_id=p_organization_id and om.user_id=p_user_id
 );
$fn$;

create or replace function private.can_access_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path=''
as $fn$
 select (select auth.uid()) is not null and exists(
  select 1 from public.projects p where p.id=p_project_id
  and (private.has_org_role(p.organization_id,array['owner','admin']::text[]) or private.is_project_member(p.id,null))
 );
$fn$;

create or replace function private.can_project_act(p_project_id uuid,p_roles text[])
returns boolean language sql stable security definer set search_path=''
as $fn$
 select (select auth.uid()) is not null and exists(
  select 1 from public.projects p where p.id=p_project_id
  and (private.has_org_role(p.organization_id,array['owner','admin']::text[]) or private.is_project_member(p.id,p_roles))
 );
$fn$;

create or replace function private.add_project_creator_as_manager()
returns trigger language plpgsql security definer set search_path=''
as $fn$
begin
 insert into public.project_members(project_id,organization_id,user_id,role,added_by)
 values(new.id,new.organization_id,new.created_by,'project_manager',new.created_by)
 on conflict(project_id,user_id) do nothing;
 return new;
end;
$fn$;

create or replace function private.set_project_updated_by()
returns trigger language plpgsql set search_path=''
as $fn$
begin
 new.updated_at:=now();
 if tg_table_name in ('project_work_items','resettlement_commitments') then
  new.updated_by:=(select auth.uid());
 end if;
 if tg_table_name='project_work_items' then
  if new.status='Completed' and old.status is distinct from 'Completed' then new.completed_at:=now();
  elsif new.status<>'Completed' then new.completed_at:=null;
  end if;
 end if;
 return new;
end;
$fn$;

create or replace function private.log_project_operation_activity()
returns trigger language plpgsql security definer set search_path=''
as $fn$
declare v_row jsonb; v_project_id uuid; v_record_id uuid; v_actor uuid; v_type text; v_action text; v_summary text;
begin
 if tg_op='DELETE' then v_row:=to_jsonb(old); else v_row:=to_jsonb(new); end if;
 v_record_id:=(v_row->>'id')::uuid;
 v_type:=case tg_table_name
  when 'projects' then 'project' when 'project_members' then 'team_member'
  when 'project_work_items' then 'work_item' when 'consultation_events' then 'consultation'
  when 'resettlement_commitments' then 'commitment' when 'project_evidence' then 'evidence'
  else tg_table_name end;
 v_project_id:=case when tg_table_name='projects' then (v_row->>'id')::uuid else (v_row->>'project_id')::uuid end;
 v_actor:=(select auth.uid()); v_action:=lower(tg_op); v_summary:=v_type||' '||v_action;
 if tg_table_name='project_work_items' and tg_op='UPDATE' and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
  v_summary:='work item status changed to '||coalesce(to_jsonb(new)->>'status','unknown');
 elsif tg_table_name='resettlement_commitments' and tg_op='UPDATE' and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
  v_summary:='resettlement plan commitment status changed to '||coalesce(to_jsonb(new)->>'status','unknown');
 end if;
 insert into public.project_activity(project_id,actor_user_id,record_type,record_id,action,summary)
 values(v_project_id,v_actor,v_type,v_record_id,v_action,v_summary);
 if tg_op='DELETE' then return old; end if;
 return new;
end;
$fn$;

create or replace function private.validate_project_evidence_parent()
returns trigger language plpgsql security definer set search_path=''
as $fn$
declare v_allowed boolean:=false;
begin
 if new.uploaded_by is distinct from (select auth.uid()) then raise exception 'Evidence uploader must be the signed-in user.'; end if;
 if not private.can_project_act(new.project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller']::text[]) then
  raise exception 'You are not authorised to add evidence to this project.';
 end if;
 if new.parent_type='project' then v_allowed:=new.parent_id=new.project_id;
 elsif new.parent_type='work_item' then select exists(select 1 from public.project_work_items w where w.id=new.parent_id and w.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='consultation' then select exists(select 1 from public.consultation_events c where c.id=new.parent_id and c.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='commitment' then select exists(select 1 from public.resettlement_commitments c where c.id=new.parent_id and c.project_id=new.project_id) into v_allowed;
 end if;
 if not v_allowed then raise exception 'The evidence parent does not belong to this project.'; end if;
 return new;
end;
$fn$;

create or replace function private.can_access_project_storage(p_name text,p_write boolean default false)
returns boolean language plpgsql stable security definer set search_path=''
as $fn$
declare v_parts text[]; v_project_id uuid;
begin
 v_parts:=storage.foldername(p_name);
 if coalesce(array_length(v_parts,1),0)<>2 then return false; end if;
 if v_parts[1]!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 begin v_project_id:=v_parts[1]::uuid; exception when others then return false; end;
 if p_write then return private.can_project_act(v_project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller']::text[]); end if;
 return private.can_access_project(v_project_id);
end;
$fn$;

create or replace function private.storage_project_uuid(p_name text)
returns uuid language plpgsql stable security definer set search_path=''
as $fn$
declare v_parts text[];
begin
 v_parts:=storage.foldername(p_name);
 if coalesce(array_length(v_parts,1),0)<>2 or v_parts[1]!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
 return v_parts[1]::uuid;
exception when others then return null;
end;
$fn$;

create trigger projects_add_creator_manager after insert on public.projects
for each row execute function private.add_project_creator_as_manager();
create trigger projects_updated_at before update on public.projects
for each row execute function private.set_project_updated_by();
create trigger project_work_items_updated_at before update on public.project_work_items
for each row execute function private.set_project_updated_by();
create trigger consultation_events_updated_at before update on public.consultation_events
for each row execute function private.set_project_updated_by();
create trigger resettlement_commitments_updated_at before update on public.resettlement_commitments
for each row execute function private.set_project_updated_by();

create trigger projects_activity_log after insert or update on public.projects
for each row execute function private.log_project_operation_activity();
create trigger project_members_activity_log after insert or delete on public.project_members
for each row execute function private.log_project_operation_activity();
create trigger project_work_items_activity_log after insert or update on public.project_work_items
for each row execute function private.log_project_operation_activity();
create trigger consultation_events_activity_log after insert or update on public.consultation_events
for each row execute function private.log_project_operation_activity();
create trigger resettlement_commitments_activity_log after insert or update on public.resettlement_commitments
for each row execute function private.log_project_operation_activity();
create trigger project_evidence_activity_log after insert or delete on public.project_evidence
for each row execute function private.log_project_operation_activity();
create trigger project_evidence_parent_validation before insert on public.project_evidence
for each row execute function private.validate_project_evidence_parent();

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_work_items enable row level security;
alter table public.consultation_events enable row level security;
alter table public.resettlement_commitments enable row level security;
alter table public.project_activity enable row level security;
alter table public.project_evidence enable row level security;

revoke all on table public.projects,public.project_members,public.project_work_items,public.consultation_events,public.resettlement_commitments,public.project_activity,public.project_evidence from anon,authenticated;
grant select on public.projects,public.project_members,public.project_work_items,public.consultation_events,public.resettlement_commitments,public.project_activity,public.project_evidence to authenticated;
grant insert(organization_id,project_code,name,sector,proponent,implementation_unit,description,districts,communities,start_date,end_date,status) on public.projects to authenticated;
grant update(project_code,name,sector,proponent,implementation_unit,description,districts,communities,start_date,end_date,status) on public.projects to authenticated;
grant insert(project_id,organization_id,user_id,role) on public.project_members to authenticated;
grant delete on public.project_members to authenticated;
grant insert(project_id,reference_code,workstream,title,description,priority,status,assigned_to,due_date,external_reference,created_by) on public.project_work_items to authenticated;
grant update(workstream,title,description,priority,status,assigned_to,due_date,external_reference,updated_by) on public.project_work_items to authenticated;
grant insert(project_id,event_type,event_date,district,community,location_description,languages_used,topic,summary,participants_total,follow_up_required,follow_up_summary,linked_work_item_id,external_reference,recorded_by) on public.consultation_events to authenticated;
grant update(event_type,event_date,district,community,location_description,languages_used,topic,summary,participants_total,follow_up_required,follow_up_summary,linked_work_item_id,external_reference) on public.consultation_events to authenticated;
grant insert(project_id,plan_type,commitment_code,title,description,responsible_party,milestone,due_date,status,linked_work_item_id,external_approval_reference,evidence_reference,created_by) on public.resettlement_commitments to authenticated;
grant update(plan_type,commitment_code,title,description,responsible_party,milestone,due_date,status,linked_work_item_id,external_approval_reference,evidence_reference,updated_by,verified_at) on public.resettlement_commitments to authenticated;
grant insert(project_id,parent_type,parent_id,category,storage_path,original_filename,mime_type,file_size,notes,uploaded_by) on public.project_evidence to authenticated;
grant delete on public.project_evidence to authenticated;

create policy projects_read_project_members on public.projects for select to authenticated using(private.can_access_project(id));
create policy projects_insert_workspace_owner on public.projects for insert to authenticated with check(created_by=(select auth.uid()) and private.has_org_role(organization_id,array['owner','admin']::text[]));
create policy projects_update_project_manager on public.projects for update to authenticated using(private.can_project_act(id,array['project_manager']::text[])) with check(private.can_project_act(id,array['project_manager']::text[]));

create policy project_members_read_project on public.project_members for select to authenticated using(private.can_access_project(project_id));
create policy project_members_insert_project_manager on public.project_members for insert to authenticated with check(
 added_by=(select auth.uid()) and private.is_workspace_member(organization_id,user_id) and
 (private.has_org_role(organization_id,array['owner','admin']::text[]) or (private.is_project_member(project_id,array['project_manager']::text[]) and role<>'project_manager'))
);
create policy project_members_delete_project_manager on public.project_members for delete to authenticated using(
 private.has_org_role(organization_id,array['owner','admin']::text[]) or private.is_project_member(project_id,array['project_manager']::text[])
);

create policy project_work_items_read_project on public.project_work_items for select to authenticated using(private.can_access_project(project_id));
create policy project_work_items_insert_project_team on public.project_work_items for insert to authenticated with check(
 created_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])
 and (assigned_to is null or exists(select 1 from public.project_members pm where pm.project_id=project_work_items.project_id and pm.user_id=project_work_items.assigned_to))
);
create policy project_work_items_update_project_team on public.project_work_items for update to authenticated using(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])) with check(
 private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])
 and (assigned_to is null or exists(select 1 from public.project_members pm where pm.project_id=project_work_items.project_id and pm.user_id=project_work_items.assigned_to))
);

create policy consultation_events_read_project on public.consultation_events for select to authenticated using(private.can_access_project(project_id));
create policy consultation_events_write_project_team on public.consultation_events for insert to authenticated with check(recorded_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[]));
create policy consultation_events_update_project_team on public.consultation_events for update to authenticated using(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])) with check(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[]));

create policy resettlement_commitments_read_project on public.resettlement_commitments for select to authenticated using(private.can_access_project(project_id));
create policy resettlement_commitments_write_project_team on public.resettlement_commitments for insert to authenticated with check(created_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[]));
create policy resettlement_commitments_update_project_team on public.resettlement_commitments for update to authenticated using(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[])) with check(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[]));

create policy project_activity_read_project on public.project_activity for select to authenticated using(private.can_access_project(project_id));
create policy project_evidence_read_project on public.project_evidence for select to authenticated using(private.can_access_project(project_id));
create policy project_evidence_insert_project_team on public.project_evidence for insert to authenticated with check(uploaded_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller']::text[]));
create policy project_evidence_delete_project_manager on public.project_evidence for delete to authenticated using(private.can_access_project(project_id) and (private.can_project_act(project_id,array['project_manager']::text[]) or uploaded_by=(select auth.uid())));

revoke all on function private.is_project_member(uuid,text[]) from public,anon;
revoke all on function private.is_workspace_member(uuid,uuid) from public,anon;
revoke all on function private.can_access_project(uuid) from public,anon;
revoke all on function private.can_project_act(uuid,text[]) from public,anon;
revoke all on function private.add_project_creator_as_manager() from public,anon,authenticated;
revoke all on function private.set_project_updated_by() from public,anon,authenticated;
revoke all on function private.log_project_operation_activity() from public,anon,authenticated;
revoke all on function private.validate_project_evidence_parent() from public,anon,authenticated;
revoke all on function private.can_access_project_storage(text,boolean) from public,anon;
revoke all on function private.storage_project_uuid(text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.is_project_member(uuid,text[]) to authenticated;
grant execute on function private.is_workspace_member(uuid,uuid) to authenticated;
grant execute on function private.can_access_project(uuid) to authenticated;
grant execute on function private.can_project_act(uuid,text[]) to authenticated;
grant execute on function private.can_access_project_storage(text,boolean) to authenticated;
grant execute on function private.storage_project_uuid(text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('landdesk-project-evidence','landdesk-project-evidence',false,10485760,array['application/pdf','image/jpeg','image/png']::text[])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy landdesk_project_evidence_select on storage.objects for select to authenticated
using(bucket_id='landdesk-project-evidence' and private.can_access_project_storage(name,false));
create policy landdesk_project_evidence_insert on storage.objects for insert to authenticated
with check(bucket_id='landdesk-project-evidence' and (storage.foldername(name))[2]=(select auth.uid())::text and private.can_access_project_storage(name,true));
create policy landdesk_project_evidence_delete on storage.objects for delete to authenticated
using(bucket_id='landdesk-project-evidence' and private.can_access_project_storage(name,false) and
 (private.can_project_act(private.storage_project_uuid(name),array['project_manager']::text[]) or (storage.foldername(name))[2]=(select auth.uid())::text));

commit;
