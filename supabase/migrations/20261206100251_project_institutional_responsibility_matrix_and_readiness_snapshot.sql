-- Project-scoped institutional responsibility coordination register.
-- Coordination aid only; it does not delegate statutory powers or certify institutional acceptance.
begin;

create table public.project_institutional_responsibilities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  responsibility_area text not null check (responsibility_area in (
    'land_access_coordination','survey_and_mapping_referral',
    'environmental_social_safeguards','resettlement_planning',
    'consultation_and_disclosure','valuation_reference_coordination',
    'grievance_referral_coordination','construction_interface',
    'monitoring_and_reporting','other'
  )),
  responsible_institution text not null check (char_length(trim(responsible_institution)) between 2 and 180),
  responsible_unit text not null default '' check (char_length(responsible_unit) <= 180),
  supporting_institutions text[] not null default '{}'::text[]
    check (cardinality(supporting_institutions) <= 12),
  coordination_owner_role text not null default 'project_manager'
    check (coordination_owner_role in (
      'project_manager','resettlement_lead','social_safeguards',
      'community_liaison','document_controller'
    )),
  responsibility_summary text not null
    check (char_length(trim(responsibility_summary)) between 5 and 1800),
  external_mandate_reference text not null default ''
    check (char_length(external_mandate_reference) <= 240),
  target_date date,
  coordination_status text not null default 'proposed'
    check (coordination_status in ('proposed','confirmed','active','completed','referred','on_hold')),
  notes text not null default '' check (char_length(notes) <= 1200),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_institutional_responsibilities_project_idx
  on public.project_institutional_responsibilities(project_id, coordination_status, target_date);

alter table public.project_institutional_responsibilities enable row level security;
revoke all on table public.project_institutional_responsibilities from public, anon, authenticated;
grant select, insert, update on table public.project_institutional_responsibilities to authenticated;

create policy project_institutional_responsibilities_read
  on public.project_institutional_responsibilities for select to authenticated
  using (private.can_access_project(project_id));

create policy project_institutional_responsibilities_insert
  on public.project_institutional_responsibilities for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards']::text[])
  );

create policy project_institutional_responsibilities_update
  on public.project_institutional_responsibilities for update to authenticated
  using (private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards']::text[]))
  with check (private.can_project_act(project_id, array['project_manager','resettlement_lead','social_safeguards']::text[]));

create policy platform_control_read_gate
  on public.project_institutional_responsibilities as restrictive for select to authenticated
  using (private.platform_control_read_allowed());
create policy platform_control_insert_gate
  on public.project_institutional_responsibilities as restrictive for insert to authenticated
  with check (private.platform_control_write_allowed());
create policy platform_control_update_gate
  on public.project_institutional_responsibilities as restrictive for update to authenticated
  using (private.platform_control_read_allowed())
  with check (private.platform_control_write_allowed());
create policy platform_control_delete_gate
  on public.project_institutional_responsibilities as restrictive for delete to authenticated
  using (private.platform_control_write_allowed());

create or replace function private.set_project_responsibility_updated_by()
returns trigger language plpgsql set search_path=''
as $fn$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$fn$;
revoke all on function private.set_project_responsibility_updated_by() from public, anon;
grant execute on function private.set_project_responsibility_updated_by() to authenticated, service_role;

create trigger project_institutional_responsibilities_updated_at
  before update on public.project_institutional_responsibilities
  for each row execute function private.set_project_responsibility_updated_by();

create trigger project_institutional_responsibilities_activity_log
  after insert or update on public.project_institutional_responsibilities
  for each row execute function private.log_project_operation_activity();

create trigger platform_control_write_guard
  before insert or update on public.project_institutional_responsibilities
  for each row execute function private.platform_control_write_guard();

create or replace function public.landdesk_readiness_snapshot()
returns jsonb
language plpgsql
stable
set search_path=''
as $function$
declare
  v_project_tables jsonb;
  v_public_security_definer_count integer;
begin
  if auth.uid() is null or not coalesce(private.is_privileged_landdesk_user(), false) then
    raise exception 'Platform administrator access is required for the LandDesk readiness snapshot'
      using errcode = '42501';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'table_name', expected.table_name,
        'exists', (c.oid is not null),
        'rls_enabled', coalesce(c.relrowsecurity, false),
        'policy_count', coalesce(policy_counts.policy_count, 0)
      ) order by expected.table_name
    ),
    '[]'::jsonb
  )
  into v_project_tables
  from (values
    ('projects'),('project_members'),('project_work_items'),
    ('consultation_events'),('resettlement_commitments'),
    ('project_evidence'),('project_activity'),('project_sites'),
    ('affected_asset_refs'),('project_institutional_responsibilities')
  ) as expected(table_name)
  left join pg_catalog.pg_class c
    on c.relname = expected.table_name
   and c.relnamespace = 'public'::pg_catalog.regnamespace
   and c.relkind = 'r'
  left join lateral (
    select pg_catalog.count(*)::integer as policy_count
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = expected.table_name
  ) policy_counts on true;

  select pg_catalog.count(*)::integer
  into v_public_security_definer_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef = true;

  return pg_catalog.jsonb_build_object(
    'checked_at', pg_catalog.now(),
    'project_tables', v_project_tables,
    'public_security_definer_count', v_public_security_definer_count
  );
end;
$function$;

comment on table public.project_institutional_responsibilities is
  'Project-scoped coordination register for recorded institutional responsibilities. It is not a statutory delegation, mandate register or authority determination.';
comment on column public.project_institutional_responsibilities.coordination_status is
  'Project-team coordination status only; confirmed does not mean statutory approval or institutional acceptance.';
comment on column public.project_institutional_responsibilities.external_mandate_reference is
  'Non-sensitive reference to an externally issued mandate or written coordination source; the authoritative record remains with its issuing institution.';

commit;
