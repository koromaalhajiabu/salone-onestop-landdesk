-- LandDesk core schema for Supabase Postgres.
-- This is a workflow/case register, not a legal land-title registry.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  organization_type text not null default 'professional_office',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','officer','reviewer','auditor')),
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);

create table if not exists public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  code text not null,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id,code),
  unique (organization_id,name),
  unique (id,organization_id)
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('LD-' || to_char(now(),'YYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text),1,6))),
  organization_id uuid not null references public.organizations(id),
  service_id uuid not null references public.service_catalog(id),
  service_name text not null,
  applicant_user_id uuid not null references auth.users(id),
  client_name text not null check (length(client_name) between 2 and 120),
  client_phone text not null check (length(client_phone) between 5 and 30),
  priority text not null default 'Normal' check (priority in ('Normal','High','Urgent')),
  district text not null,
  chiefdom text not null default '',
  locality text not null,
  parcel_reference text,
  details text not null check (length(details) between 15 and 2500),
  document_checklist jsonb not null default '{"identity":false,"plan":false,"deed":false,"receipt":false}'::jsonb,
  status text not null default 'Submitted' check (status in ('Submitted','Under review','In progress','Waiting for documents','Completed','Declined')),
  review_note text not null default '',
  assigned_user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_service_org_match foreign key (service_id,organization_id)
    references public.service_catalog(id,organization_id)
);

create table if not exists public.application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  organization_id uuid not null references public.organizations(id),
  actor_user_id uuid references auth.users(id),
  actor_label text not null default 'System',
  action text not null,
  from_status text,
  to_status text,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists applications_applicant_created_idx on public.applications(applicant_user_id,created_at desc);
create index if not exists applications_org_status_updated_idx on public.applications(organization_id,status,updated_at desc);
create index if not exists application_events_app_created_idx on public.application_events(application_id,created_at desc);
create index if not exists service_catalog_active_idx on public.service_catalog(is_active,name);

-- Private role-check helper. It reads the membership table as its owner to avoid RLS recursion.
create or replace function private.has_org_role(p_org_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.role = any(p_roles)
  );
$$;
revoke all on function private.has_org_role(uuid,text[]) from public, anon;
grant execute on function private.has_org_role(uuid,text[]) to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

create or replace function private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id,full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_profile_for_new_user() from public, anon, authenticated;

drop trigger if exists auth_user_profile_created on auth.users;
create trigger auth_user_profile_created after insert on auth.users
for each row execute function private.create_profile_for_new_user();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function private.set_updated_at();
drop trigger if exists applications_updated_at on public.applications;
create trigger applications_updated_at before update on public.applications
for each row execute function private.set_updated_at();

create or replace function private.log_application_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text;
  v_action text;
  v_from text;
  v_to text;
  v_note text;
begin
  select coalesce(nullif(p.full_name,''),'Authenticated user') into v_actor
  from public.profiles p where p.id = (select auth.uid());
  if tg_op = 'INSERT' then
    v_action := 'Case submitted';
    v_from := null;
    v_to := new.status;
    v_note := '';
  else
    v_action := 'Case updated';
    v_from := old.status;
    v_to := new.status;
    v_note := coalesce(new.review_note,'');
    if old.status is distinct from new.status then
      v_action := 'Status changed';
    end if;
  end if;
  insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,from_status,to_status,note)
  values (new.id,new.organization_id,(select auth.uid()),coalesce(v_actor,'System'),v_action,v_from,v_to,v_note);
  return new;
end;
$$;
revoke all on function private.log_application_event() from public, anon, authenticated;

drop trigger if exists applications_audit_event on public.applications;
create trigger applications_audit_event after insert or update on public.applications
for each row execute function private.log_application_event();

-- Demo tenant: replace this with a paying customer's organization after onboarding.
insert into public.organizations(name,slug,organization_type)
values ('Koroma Leone Tech LandDesk Pilot','klt-landdesk-pilot','professional_office')
on conflict (slug) do nothing;
insert into public.service_catalog(organization_id,code,name,description)
select o.id, v.code, v.name, v.description
from public.organizations o
cross join (values
  ('FILE-REVIEW','Land document file review','Organize a file and record professional review steps.'),
  ('SURVEY-COORD','Survey and boundary coordination','Track survey coordination and outstanding items.'),
  ('LAND-ENQUIRY','Land enquiry preparation','Prepare an enquiry file for authorized search or professional advice.'),
  ('TRANSFER-ADMIN','Transfer file administration','Track administrative steps for a proposed transfer file.'),
  ('LEASE-ADMIN','Lease and tenancy file management','Manage lease and tenancy documentation workflow.'),
  ('CUSTOMARY-DOCS','Customary land documentation support','Track documentation support requests without adjudicating rights.'),
  ('OTHER','Other land-service request','Track another authorized land-related service request.')
) as v(code,name,description)
where o.slug='klt-landdesk-pilot'
on conflict (organization_id,code) do nothing;

-- Lock down every exposed table and re-grant only the operations used by the app.
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.service_catalog enable row level security;
alter table public.applications enable row level security;
alter table public.application_events enable row level security;

revoke all on table public.profiles,public.organizations,public.organization_members,public.service_catalog,public.applications,public.application_events from anon,authenticated;
grant select,update on table public.profiles to authenticated;
grant select on table public.organizations to authenticated;
grant select on table public.organization_members to authenticated;
grant select on table public.service_catalog to authenticated;
grant select on table public.applications to authenticated;
grant insert (organization_id,service_id,service_name,applicant_user_id,client_name,client_phone,priority,district,chiefdom,locality,parcel_reference,details,document_checklist,status) on table public.applications to authenticated;
grant update (status,review_note,assigned_user_id) on table public.applications to authenticated;
grant select on table public.application_events to authenticated;

drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists organizations_read_members on public.organizations;
create policy organizations_read_members on public.organizations for select to authenticated
using (private.has_org_role(id,array['owner','admin','officer','reviewer','auditor']));

drop policy if exists members_read_self_or_admin on public.organization_members;
create policy members_read_self_or_admin on public.organization_members for select to authenticated
using (user_id = (select auth.uid()) or private.has_org_role(organization_id,array['owner','admin']));
-- Membership changes are provisioned through trusted SQL by the workspace owner; no client write grant is given.

drop policy if exists service_catalog_read_active on public.service_catalog;
create policy service_catalog_read_active on public.service_catalog for select to authenticated using (is_active = true);

drop policy if exists applications_read_applicant_or_staff on public.applications;
create policy applications_read_applicant_or_staff on public.applications for select to authenticated
using (applicant_user_id = (select auth.uid()) or private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor']));
drop policy if exists applications_insert_self on public.applications;
create policy applications_insert_self on public.applications for insert to authenticated
with check (
  applicant_user_id = (select auth.uid())
  and status = 'Submitted'
  and exists (
    select 1 from public.service_catalog s
    where s.id = public.applications.service_id and s.organization_id = public.applications.organization_id and s.is_active = true
  )
);
drop policy if exists applications_update_staff on public.applications;
create policy applications_update_staff on public.applications for update to authenticated
using (private.has_org_role(organization_id,array['owner','admin','officer','reviewer']))
with check (private.has_org_role(organization_id,array['owner','admin','officer','reviewer']));

drop policy if exists events_read_applicant_or_staff on public.application_events;
create policy events_read_applicant_or_staff on public.application_events for select to authenticated
using (
  private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor'])
  or exists (select 1 from public.applications a where a.id = application_id and a.applicant_user_id = (select auth.uid()))
);

-- No client-side DELETE or direct event INSERT/UPDATE/DELETE grants are provided.
