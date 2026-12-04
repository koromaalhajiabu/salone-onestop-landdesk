-- LandDesk Platform Super Admin control plane.
-- Customer workspace roles remain distinct from platform administration.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'platform_super_admin' check (role = 'platform_super_admin'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.platform_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  target_email text not null,
  action text not null,
  old_role text,
  new_role text,
  created_at timestamptz not null default now()
);
create index if not exists platform_admin_audit_created_idx on public.platform_admin_audit(created_at desc);
create index if not exists platform_admin_audit_org_created_idx on public.platform_admin_audit(organization_id,created_at desc);

alter table public.platform_admins enable row level security;
alter table public.platform_admin_audit enable row level security;
revoke all on table public.platform_admins,public.platform_admin_audit from anon,authenticated;
grant select on table public.platform_admins,public.platform_admin_audit to authenticated;

create or replace function private.is_platform_super_admin()
returns boolean language sql stable security definer set search_path=''
as $$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id=(select auth.uid())
      and pa.is_active=true and pa.role='platform_super_admin'
  );
$$;
revoke all on function private.is_platform_super_admin() from public,anon;
grant execute on function private.is_platform_super_admin() to authenticated;

drop policy if exists platform_admins_read_self_or_admin on public.platform_admins;
create policy platform_admins_read_self_or_admin on public.platform_admins
for select to authenticated using (
  user_id=(select auth.uid()) or (select private.is_platform_super_admin())
);
drop policy if exists platform_admin_audit_read_admin on public.platform_admin_audit;
create policy platform_admin_audit_read_admin on public.platform_admin_audit
for select to authenticated using ((select private.is_platform_super_admin()));

drop policy if exists organizations_read_members on public.organizations;
create policy organizations_read_members on public.organizations
for select to authenticated using (
  private.has_org_role(id,array['owner','admin','officer','reviewer','auditor'])
  or (select private.is_platform_super_admin())
);
drop policy if exists members_read_self_or_admin on public.organization_members;
create policy members_read_self_or_admin on public.organization_members
for select to authenticated using (
  user_id=(select auth.uid())
  or private.has_org_role(organization_id,array['owner','admin'])
  or (select private.is_platform_super_admin())
);
drop policy if exists service_catalog_read_active on public.service_catalog;
create policy service_catalog_read_active on public.service_catalog
for select to authenticated using (is_active=true or (select private.is_platform_super_admin()));
drop policy if exists applications_read_applicant_or_staff on public.applications;
create policy applications_read_applicant_or_staff on public.applications
for select to authenticated using (
  applicant_user_id=(select auth.uid())
  or private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor'])
  or (select private.is_platform_super_admin())
);
drop policy if exists events_read_applicant_or_staff on public.application_events;
create policy events_read_applicant_or_staff on public.application_events
for select to authenticated using (
  private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor'])
  or (select private.is_platform_super_admin())
  or exists(select 1 from public.applications a
    where a.id=application_id and a.applicant_user_id=(select auth.uid()))
);

create or replace function private.platform_list_workspace_members(p_organization_id uuid)
returns table(user_id uuid,email text,full_name text,role text,joined_at timestamptz)
language plpgsql stable security definer set search_path=''
as $$
begin
  if (select auth.uid()) is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required' using errcode='42501';
  end if;
  if not exists(select 1 from public.organizations o where o.id=p_organization_id) then
    raise exception 'Workspace not found' using errcode='P0002';
  end if;
  return query
    select u.id,u.email::text,coalesce(p.full_name,''),m.role,m.created_at
    from public.organization_members m
    join auth.users u on u.id=m.user_id
    left join public.profiles p on p.id=m.user_id
    where m.organization_id=p_organization_id
    order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end,
      lower(coalesce(p.full_name,u.email));
end;
$$;
revoke all on function private.platform_list_workspace_members(uuid) from public,anon;
grant execute on function private.platform_list_workspace_members(uuid) to authenticated;

create or replace function public.platform_list_workspace_members(p_organization_id uuid)
returns table(user_id uuid,email text,full_name text,role text,joined_at timestamptz)
language sql stable security invoker set search_path=''
as $$ select * from private.platform_list_workspace_members(p_organization_id); $$;
revoke all on function public.platform_list_workspace_members(uuid) from public,anon;
grant execute on function public.platform_list_workspace_members(uuid) to authenticated;

create or replace function private.platform_assign_workspace_role(
  p_organization_id uuid,p_user_email text,p_role text
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_actor uuid:=(select auth.uid());
  v_user_id uuid;
  v_email text;
  v_name text;
  v_workspace_name text;
  v_old_role text;
  v_other_owners integer;
begin
  if v_actor is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required' using errcode='42501';
  end if;
  if p_role not in ('owner','admin','officer','reviewer','auditor') then
    raise exception 'Invalid workspace role' using errcode='22023';
  end if;
  if nullif(trim(p_user_email),'') is null then
    raise exception 'Enter the registered email address' using errcode='22023';
  end if;
  select o.name into v_workspace_name from public.organizations o
    where o.id=p_organization_id and o.is_active=true;
  if not found then raise exception 'Active workspace not found' using errcode='P0002'; end if;
  select u.id,u.email::text,coalesce(p.full_name,'')
    into v_user_id,v_email,v_name
    from auth.users u left join public.profiles p on p.id=u.id
    where lower(u.email)=lower(trim(p_user_email)) limit 1;
  if not found then
    raise exception 'No registered account was found for that email. The user must register first.'
      using errcode='P0002';
  end if;
  select m.role into v_old_role from public.organization_members m
    where m.organization_id=p_organization_id and m.user_id=v_user_id;
  if v_user_id=v_actor and p_role<>'owner' then
    raise exception 'Your own workspace owner role cannot be changed from this panel' using errcode='42501';
  end if;
  if v_old_role='owner' and p_role<>'owner' then
    select count(*) into v_other_owners from public.organization_members m
      where m.organization_id=p_organization_id and m.role='owner' and m.user_id<>v_user_id;
    if v_other_owners=0 then
      raise exception 'A workspace must retain at least one owner' using errcode='23514';
    end if;
  end if;
  insert into public.organization_members(organization_id,user_id,role)
    values(p_organization_id,v_user_id,p_role)
    on conflict(organization_id,user_id) do update set role=excluded.role;
  insert into public.platform_admin_audit(
    actor_user_id,organization_id,target_user_id,target_email,action,old_role,new_role
  ) values(
    v_actor,p_organization_id,v_user_id,v_email,
    case when v_old_role is null then 'workspace_member_added' else 'workspace_role_changed' end,
    v_old_role,p_role
  );
  return jsonb_build_object(
    'success',true,'workspace',v_workspace_name,'user_id',v_user_id,
    'email',v_email,'full_name',v_name,'old_role',v_old_role,'new_role',p_role
  );
end;
$$;
revoke all on function private.platform_assign_workspace_role(uuid,text,text) from public,anon;
grant execute on function private.platform_assign_workspace_role(uuid,text,text) to authenticated;

create or replace function public.platform_assign_workspace_role(
  p_organization_id uuid,p_user_email text,p_role text
) returns jsonb language sql security invoker set search_path=''
as $$ select private.platform_assign_workspace_role(p_organization_id,p_user_email,p_role); $$;
revoke all on function public.platform_assign_workspace_role(uuid,text,text) from public,anon;
grant execute on function public.platform_assign_workspace_role(uuid,text,text) to authenticated;
