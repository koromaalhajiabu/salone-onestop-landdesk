-- Project-site and affected-asset reference tracking for LandDesk.
-- References only: no owner identities, household data, valuation amounts,
-- compensation determinations, legal parcel geometry or title decisions.

begin;

create table if not exists public.project_sites (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 site_code text not null check(length(trim(site_code)) between 2 and 60),
 name text not null check(length(trim(name)) between 2 and 180),
 site_type text not null check(site_type in ('construction_footprint','access_corridor','easement_reference','resettlement_site_reference','borrow_pit_quarry','other')),
 district text not null default '' check(length(district)<=120),
 chiefdom text not null default '' check(length(chiefdom)<=120),
 community text not null default '' check(length(community)<=180),
 location_description text not null default '' check(length(location_description)<=500),
 external_site_reference text not null default '' check(length(external_site_reference)<=180),
 external_map_reference text not null default '' check(length(external_map_reference)<=300),
 description text not null default '' check(length(description)<=2000),
 status text not null default 'planning' check(status in ('planning','active','inactive','closed')),
 created_by uuid not null default auth.uid() references auth.users(id),
 updated_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint project_sites_code_unique unique(project_id,site_code),
 constraint project_sites_id_project_unique unique(id,project_id)
);

create table if not exists public.affected_asset_refs (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete restrict,
 site_id uuid,
 asset_reference text not null check(length(trim(asset_reference)) between 3 and 80),
 asset_category text not null check(asset_category in ('structure','crop','tree','business_activity','land_use','community_infrastructure','other')),
 impact_type text not null check(impact_type in ('temporary_access','permanent_acquisition_reference','physical_displacement_reference','economic_displacement_reference','access_restriction','other')),
 description text not null default '' check(length(description)<=2000),
 district text not null default '' check(length(district)<=120),
 community text not null default '' check(length(community)<=180),
 external_survey_reference text not null default '' check(length(external_survey_reference)<=180),
 external_valuation_reference text not null default '' check(length(external_valuation_reference)<=180),
 external_land_record_reference text not null default '' check(length(external_land_record_reference)<=180),
 evidence_status text not null default 'identified' check(evidence_status in ('identified','evidence_requested','external_reference_recorded','referred_to_authority','follow_up_required','archived')),
 follow_up_note text not null default '' check(length(follow_up_note)<=1000),
 created_by uuid not null default auth.uid() references auth.users(id),
 updated_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint affected_asset_refs_code_unique unique(project_id,asset_reference),
 constraint affected_asset_refs_site_project_fk foreign key(site_id,project_id)
  references public.project_sites(id,project_id)
);

create index if not exists project_sites_project_status_idx on public.project_sites(project_id,status,name);
create index if not exists affected_asset_refs_project_status_idx on public.affected_asset_refs(project_id,evidence_status,asset_reference);
create index if not exists affected_asset_refs_site_idx on public.affected_asset_refs(site_id) where site_id is not null;

create or replace function private.set_project_updated_by()
returns trigger language plpgsql set search_path=''
as $fn$
begin
 new.updated_at:=now();
 if tg_table_name in ('project_work_items','resettlement_commitments','project_sites','affected_asset_refs') then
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
declare
 v_row jsonb; v_project_id uuid; v_record_id uuid; v_actor uuid;
 v_type text; v_action text; v_summary text;
begin
 if tg_op='DELETE' then v_row:=to_jsonb(old); else v_row:=to_jsonb(new); end if;
 v_type:=case tg_table_name
  when 'projects' then 'project'
  when 'project_members' then 'team_member'
  when 'project_work_items' then 'work_item'
  when 'consultation_events' then 'consultation'
  when 'resettlement_commitments' then 'commitment'
  when 'project_evidence' then 'evidence'
  when 'project_sites' then 'project_site'
  when 'affected_asset_refs' then 'affected_asset_reference'
  else tg_table_name end;
 v_record_id:=case when tg_table_name='project_members' then (v_row->>'user_id')::uuid else (v_row->>'id')::uuid end;
 v_project_id:=case when tg_table_name='projects' then (v_row->>'id')::uuid else (v_row->>'project_id')::uuid end;
 v_actor:=(select auth.uid()); v_action:=lower(tg_op); v_summary:=v_type||' '||v_action;
 if tg_table_name='project_work_items' and tg_op='UPDATE'
    and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
  v_summary:='work item status changed to '||coalesce(to_jsonb(new)->>'status','unknown');
 elsif tg_table_name='resettlement_commitments' and tg_op='UPDATE'
    and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
  v_summary:='resettlement plan commitment status changed to '||coalesce(to_jsonb(new)->>'status','unknown');
 elsif tg_table_name='project_sites' and tg_op='UPDATE'
    and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
  v_summary:='project site status changed to '||coalesce(to_jsonb(new)->>'status','unknown');
 elsif tg_table_name='affected_asset_refs' and tg_op='UPDATE'
    and (to_jsonb(new)->>'evidence_status') is distinct from (to_jsonb(old)->>'evidence_status') then
  v_summary:='affected-asset reference evidence status changed to '||coalesce(to_jsonb(new)->>'evidence_status','unknown');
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
 if new.uploaded_by is distinct from (select auth.uid()) then
  raise exception 'Evidence uploader must be the signed-in user.';
 end if;
 if not private.can_project_act(new.project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller']::text[]) then
  raise exception 'You are not authorised to add evidence to this project.';
 end if;
 if new.parent_type='project' then v_allowed:=new.parent_id=new.project_id;
 elsif new.parent_type='work_item' then
  select exists(select 1 from public.project_work_items w where w.id=new.parent_id and w.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='consultation' then
  select exists(select 1 from public.consultation_events c where c.id=new.parent_id and c.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='commitment' then
  select exists(select 1 from public.resettlement_commitments c where c.id=new.parent_id and c.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='project_site' then
  select exists(select 1 from public.project_sites s where s.id=new.parent_id and s.project_id=new.project_id) into v_allowed;
 elsif new.parent_type='affected_asset' then
  select exists(select 1 from public.affected_asset_refs a where a.id=new.parent_id and a.project_id=new.project_id) into v_allowed;
 end if;
 if not v_allowed then raise exception 'The evidence parent does not belong to this project.'; end if;
 return new;
end;
$fn$;

drop trigger if exists project_sites_updated_at on public.project_sites;
create trigger project_sites_updated_at before update on public.project_sites for each row execute function private.set_project_updated_by();
drop trigger if exists affected_asset_refs_updated_at on public.affected_asset_refs;
create trigger affected_asset_refs_updated_at before update on public.affected_asset_refs for each row execute function private.set_project_updated_by();
drop trigger if exists project_sites_activity_log on public.project_sites;
create trigger project_sites_activity_log after insert or update on public.project_sites for each row execute function private.log_project_operation_activity();
drop trigger if exists affected_asset_refs_activity_log on public.affected_asset_refs;
create trigger affected_asset_refs_activity_log after insert or update on public.affected_asset_refs for each row execute function private.log_project_operation_activity();

alter table public.project_sites enable row level security;
alter table public.affected_asset_refs enable row level security;
revoke all on table public.project_sites,public.affected_asset_refs from anon,authenticated;
grant select on public.project_sites,public.affected_asset_refs to authenticated;
grant insert(project_id,site_code,name,site_type,district,chiefdom,community,location_description,external_site_reference,external_map_reference,description,status) on public.project_sites to authenticated;
grant update(site_code,name,site_type,district,chiefdom,community,location_description,external_site_reference,external_map_reference,description,status) on public.project_sites to authenticated;
grant insert(project_id,site_id,asset_reference,asset_category,impact_type,description,district,community,external_survey_reference,external_valuation_reference,external_land_record_reference,evidence_status,follow_up_note) on public.affected_asset_refs to authenticated;
grant update(site_id,asset_reference,asset_category,impact_type,description,district,community,external_survey_reference,external_valuation_reference,external_land_record_reference,evidence_status,follow_up_note) on public.affected_asset_refs to authenticated;

create policy project_sites_read_project on public.project_sites for select to authenticated using(private.can_access_project(project_id));
create policy project_sites_insert_project_team on public.project_sites for insert to authenticated with check (
 created_by=(select auth.uid()) and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[])
);
create policy project_sites_update_project_team on public.project_sites for update to authenticated
using(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[]))
with check(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards']::text[]));

create policy affected_asset_refs_read_project on public.affected_asset_refs for select to authenticated using(private.can_access_project(project_id));
create policy affected_asset_refs_insert_project_team on public.affected_asset_refs for insert to authenticated with check (
 created_by=(select auth.uid())
 and private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])
 and (site_id is null or exists(select 1 from public.project_sites s where s.id=site_id and s.project_id=affected_asset_refs.project_id))
);
create policy affected_asset_refs_update_project_team on public.affected_asset_refs for update to authenticated
using(private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[]))
with check (
 private.can_project_act(project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison']::text[])
 and (site_id is null or exists(select 1 from public.project_sites s where s.id=site_id and s.project_id=affected_asset_refs.project_id))
);

alter table public.project_evidence drop constraint if exists project_evidence_parent_type_check;
alter table public.project_evidence add constraint project_evidence_parent_type_check
check(parent_type in ('project','work_item','consultation','commitment','project_site','affected_asset'));

revoke all on function private.set_project_updated_by() from public,anon,authenticated;
revoke all on function private.log_project_operation_activity() from public,anon,authenticated;
revoke all on function private.validate_project_evidence_parent() from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_access_project(uuid) to authenticated;
grant execute on function private.can_project_act(uuid,text[]) to authenticated;

commit;
