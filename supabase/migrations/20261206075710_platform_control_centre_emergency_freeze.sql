-- Platform Control Centre: system mode, workspace suspension, user suspension and RLS enforcement.
create table if not exists public.platform_control_state (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'active' check (mode in ('active','read_only','frozen')),
  reason text not null default 'Initial platform state',
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
insert into public.platform_control_state(singleton,mode,reason)
values(true,'active','Initial platform state') on conflict(singleton) do nothing;

create table if not exists public.platform_user_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check(status in ('active','suspended')),
  reason text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create table if not exists public.platform_control_audit (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check(action in ('system_mode_changed','workspace_suspended','workspace_restored','user_suspended','user_restored')),
  scope_type text not null check(scope_type in ('system','workspace','user')),
  organization_id uuid references public.organizations(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  target_email text,
  old_state jsonb not null default '{}'::jsonb,
  new_state jsonb not null default '{}'::jsonb,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists platform_control_audit_created_idx on public.platform_control_audit(created_at desc);
create index if not exists platform_user_access_status_idx on public.platform_user_access(status,changed_at desc);
alter table public.platform_control_state enable row level security;
alter table public.platform_user_access enable row level security;
alter table public.platform_control_audit enable row level security;
revoke all on table public.platform_control_state,public.platform_user_access,public.platform_control_audit from public,anon,authenticated;

create or replace function private.platform_system_mode()
returns text language sql stable security definer set search_path=''
as $$ select coalesce((select s.mode from public.platform_control_state s where s.singleton=true),'active'); $$;

create or replace function private.platform_user_is_suspended(p_user_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.platform_user_access a where a.user_id=p_user_id and a.status='suspended'); $$;

create or replace function private.platform_control_read_allowed()
returns boolean language sql stable security definer set search_path=''
as $$
  select coalesce((select auth.jwt()->>'role'),'')='service_role'
    or ((select auth.uid()) is not null and (
      (select private.is_platform_super_admin())
      or (not (select private.platform_user_is_suspended((select auth.uid())))
          and (select private.platform_system_mode()) <> 'frozen')
    ));
$$;

create or replace function private.platform_control_write_allowed()
returns boolean language sql stable security definer set search_path=''
as $$
  select coalesce((select auth.jwt()->>'role'),'')='service_role'
    or ((select auth.uid()) is not null and (
      (select private.is_platform_super_admin())
      or (not (select private.platform_user_is_suspended((select auth.uid())))
          and (select private.platform_system_mode())='active')
    ));
$$;

create or replace function private.platform_workspace_read_allowed(p_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select p_organization_id is null
    or (select private.is_platform_super_admin())
    or exists(select 1 from public.organizations o where o.id=p_organization_id and o.is_active=true);
$$;

create or replace function private.platform_project_read_allowed(p_project_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select (select private.is_platform_super_admin())
    or exists(select 1 from public.projects p join public.organizations o on o.id=p.organization_id
              where p.id=p_project_id and o.is_active=true);
$$;

create or replace function private.platform_application_read_allowed(p_application_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select (select private.is_platform_super_admin())
    or exists(select 1 from public.applications a join public.organizations o on o.id=a.organization_id
              where a.id=p_application_id and o.is_active=true);
$$;

create or replace function private.platform_assert_control_actor()
returns uuid language plpgsql stable security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required' using errcode='42501';
  end if;
  if not (select private.has_verified_totp_factor())
     or coalesce((select auth.jwt()->>'aal'),'aal1') <> 'aal2' then
    raise exception 'A verified authenticator and an AAL2 session are required to change platform controls.'
      using errcode='42501';
  end if;
  return v_actor;
end;
$$;

create or replace function private.platform_control_write_guard()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_row jsonb; v_org_id uuid; v_project_id uuid; v_application_id uuid; v_org_active boolean;
begin
  if (select private.is_platform_super_admin())
     or coalesce((select auth.jwt()->>'role'),'')='service_role' then
    if TG_OP='DELETE' then return OLD; else return NEW; end if;
  end if;
  if not (select private.platform_control_write_allowed()) then
    raise exception 'Platform is in read-only or frozen mode, or this account is suspended.' using errcode='42501';
  end if;
  if TG_OP='DELETE' then v_row:=to_jsonb(OLD); else v_row:=to_jsonb(NEW); end if;
  if nullif(v_row->>'organization_id','') is not null then
    v_org_id:=(v_row->>'organization_id')::uuid;
  elsif nullif(v_row->>'project_id','') is not null then
    v_project_id:=(v_row->>'project_id')::uuid;
    select p.organization_id into v_org_id from public.projects p where p.id=v_project_id;
  elsif nullif(v_row->>'application_id','') is not null then
    v_application_id:=(v_row->>'application_id')::uuid;
    select a.organization_id into v_org_id from public.applications a where a.id=v_application_id;
  end if;
  if v_org_id is not null then
    select o.is_active into v_org_active from public.organizations o where o.id=v_org_id;
    if coalesce(v_org_active,false)=false then
      raise exception 'This workspace is suspended. Contact the Platform Super Admin.' using errcode='42501';
    end if;
  end if;
  if TG_OP='DELETE' then return OLD; else return NEW; end if;
end;
$$;

create or replace function private.has_org_role(p_org_id uuid,p_roles text[])
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(select 1 from public.organization_members m
    join public.organizations o on o.id=m.organization_id
    where m.organization_id=p_org_id and m.user_id=(select auth.uid())
      and m.role=any(p_roles) and o.is_active=true);
$$;

create or replace function private.is_project_member(p_project_id uuid,p_roles text[] default null::text[])
returns boolean language sql stable security definer set search_path=''
as $$
  select (select auth.uid()) is not null and exists(
    select 1 from public.project_members pm
    join public.projects p on p.id=pm.project_id
    join public.organizations o on o.id=p.organization_id
    where pm.project_id=p_project_id and pm.user_id=(select auth.uid())
      and (p_roles is null or pm.role=any(p_roles)) and o.is_active=true
  );
$$;

create or replace function private.can_access_project_storage(p_name text,p_write boolean default false)
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare v_parts text[]; v_project_id uuid; v_workspace_active boolean;
begin
  if p_write and not (select private.platform_control_write_allowed()) then return false; end if;
  if not p_write and not (select private.platform_control_read_allowed()) then return false; end if;
  v_parts:=storage.foldername(p_name);
  if coalesce(array_length(v_parts,1),0)<>2 then return false; end if;
  if v_parts[1]!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  begin v_project_id:=v_parts[1]::uuid; exception when others then return false; end;
  select o.is_active into v_workspace_active from public.projects p
    join public.organizations o on o.id=p.organization_id where p.id=v_project_id;
  if coalesce(v_workspace_active,false)=false then return false; end if;
  if p_write then return private.can_project_act(v_project_id,array['project_manager','resettlement_lead','social_safeguards','community_liaison','document_controller']::text[]); end if;
  return private.can_access_project(v_project_id);
end;
$$;

create or replace function private.platform_set_system_mode(p_mode text,p_reason text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid; v_old public.platform_control_state%rowtype; v_new public.platform_control_state%rowtype;
begin
  v_actor:=private.platform_assert_control_actor();
  if p_mode not in ('active','read_only','frozen') then raise exception 'Choose Active, Read-only or Frozen mode.' using errcode='22023'; end if;
  if length(trim(coalesce(p_reason,'')))<10 or length(trim(p_reason))>500 then raise exception 'Enter a reason between 10 and 500 characters.' using errcode='22023'; end if;
  select * into v_old from public.platform_control_state where singleton=true for update;
  update public.platform_control_state set mode=p_mode,reason=trim(p_reason),changed_by=v_actor,changed_at=now()
    where singleton=true returning * into v_new;
  insert into public.platform_control_audit(actor_user_id,action,scope_type,old_state,new_state,reason)
  values(v_actor,'system_mode_changed','system',jsonb_build_object('mode',v_old.mode),
    jsonb_build_object('mode',v_new.mode,'changed_at',v_new.changed_at),trim(p_reason));
  return jsonb_build_object('mode',v_new.mode,'reason',v_new.reason,'changed_at',v_new.changed_at);
end;
$$;

create or replace function private.platform_set_workspace_status(p_organization_id uuid,p_is_active boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid; v_org public.organizations%rowtype;
begin
  v_actor:=private.platform_assert_control_actor();
  if length(trim(coalesce(p_reason,'')))<10 or length(trim(p_reason))>500 then raise exception 'Enter a reason between 10 and 500 characters.' using errcode='22023'; end if;
  select * into v_org from public.organizations where id=p_organization_id for update;
  if not found then raise exception 'Workspace not found.' using errcode='P0002'; end if;
  if v_org.is_active is distinct from p_is_active then
    update public.organizations set is_active=p_is_active where id=p_organization_id;
    insert into public.platform_control_audit(actor_user_id,action,scope_type,organization_id,old_state,new_state,reason)
    values(v_actor,case when p_is_active then 'workspace_restored' else 'workspace_suspended' end,
      'workspace',p_organization_id,jsonb_build_object('is_active',v_org.is_active),
      jsonb_build_object('is_active',p_is_active),trim(p_reason));
  end if;
  return jsonb_build_object('organization_id',p_organization_id,'name',v_org.name,'is_active',p_is_active);
end;
$$;

create or replace function private.platform_set_user_access(p_email text,p_status text,p_reason text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid; v_user_id uuid; v_email text; v_old_status text;
begin
  v_actor:=private.platform_assert_control_actor();
  if p_status not in ('active','suspended') then raise exception 'Choose Active or Suspended for the account.' using errcode='22023'; end if;
  if length(trim(coalesce(p_reason,'')))<10 or length(trim(p_reason))>500 then raise exception 'Enter a reason between 10 and 500 characters.' using errcode='22023'; end if;
  if nullif(trim(coalesce(p_email,'')),'') is null then raise exception 'Enter the registered account email.' using errcode='22023'; end if;
  select u.id,u.email::text into v_user_id,v_email from auth.users u
    where lower(u.email)=lower(trim(p_email)) limit 1;
  if not found then raise exception 'No registered account was found for that email.' using errcode='P0002'; end if;
  if v_user_id=v_actor then raise exception 'You cannot suspend or modify your own Platform Super Admin account here.' using errcode='42501'; end if;
  if exists(select 1 from public.platform_admins pa where pa.user_id=v_user_id) then
    raise exception 'Platform administrator accounts are protected from this user-suspension control.' using errcode='42501';
  end if;
  select a.status into v_old_status from public.platform_user_access a where a.user_id=v_user_id;
  insert into public.platform_user_access(user_id,status,reason,changed_by,changed_at)
  values(v_user_id,p_status,trim(p_reason),v_actor,now())
  on conflict(user_id) do update set status=excluded.status,reason=excluded.reason,
    changed_by=excluded.changed_by,changed_at=excluded.changed_at;
  insert into public.platform_control_audit(actor_user_id,action,scope_type,target_user_id,target_email,old_state,new_state,reason)
  values(v_actor,case when p_status='suspended' then 'user_suspended' else 'user_restored' end,'user',
    v_user_id,v_email,jsonb_build_object('status',coalesce(v_old_status,'active')),
    jsonb_build_object('status',p_status),trim(p_reason));
  return jsonb_build_object('user_id',v_user_id,'email',v_email,'status',p_status,'previous_status',coalesce(v_old_status,'active'));
end;
$$;

create or replace function private.platform_get_control_snapshot()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_actor uuid; v_result jsonb;
begin
  v_actor:=private.platform_assert_control_actor();
  select jsonb_build_object(
    'mode',s.mode,'reason',s.reason,'changed_at',s.changed_at,
    'changed_by',coalesce(u.email,'Platform administrator'),
    'workspaces',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.id,'name',o.name,'slug',o.slug,'is_active',o.is_active,
      'member_count',(select count(*) from public.organization_members m where m.organization_id=o.id)
    ) order by o.name) from public.organizations o),'[]'::jsonb),
    'recent_audit',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'action',a.action,'scope_type',a.scope_type,
      'organization_id',a.organization_id,'workspace_name',o.name,
      'target_user_id',a.target_user_id,'target_email',a.target_email,
      'old_state',a.old_state,'new_state',a.new_state,'reason',a.reason,
      'created_at',a.created_at,'actor_email',coalesce(au.email,'System')
    ) order by a.created_at desc)
    from (select * from public.platform_control_audit order by created_at desc limit 30) a
    left join public.organizations o on o.id=a.organization_id
    left join auth.users au on au.id=a.actor_user_id),'[]'::jsonb)
  ) into v_result
  from public.platform_control_state s left join auth.users u on u.id=s.changed_by
  where s.singleton=true;
  return coalesce(v_result,'{}'::jsonb);
end;
$$;

create or replace function private.platform_get_my_access_state()
returns jsonb language sql stable security definer set search_path=''
as $$
  select jsonb_build_object('authenticated',(select auth.uid()) is not null,
    'is_platform_super_admin',(select private.is_platform_super_admin()),
    'user_suspended',(select private.platform_user_is_suspended((select auth.uid()))),
    'mode',(select private.platform_system_mode()));
$$;

create or replace function public.platform_get_control_snapshot()
returns jsonb language sql stable security invoker set search_path=''
as $$ select private.platform_get_control_snapshot(); $$;
create or replace function public.platform_set_system_mode(p_mode text,p_reason text)
returns jsonb language sql security invoker set search_path=''
as $$ select private.platform_set_system_mode(p_mode,p_reason); $$;
create or replace function public.platform_set_workspace_status(p_organization_id uuid,p_is_active boolean,p_reason text)
returns jsonb language sql security invoker set search_path=''
as $$ select private.platform_set_workspace_status(p_organization_id,p_is_active,p_reason); $$;
create or replace function public.platform_set_user_access(p_email text,p_status text,p_reason text)
returns jsonb language sql security invoker set search_path=''
as $$ select private.platform_set_user_access(p_email,p_status,p_reason); $$;
create or replace function public.platform_get_my_access_state()
returns jsonb language sql stable security invoker set search_path=''
as $$ select private.platform_get_my_access_state(); $$;

revoke all on function private.platform_system_mode() from public,anon;
revoke all on function private.platform_user_is_suspended(uuid) from public,anon;
revoke all on function private.platform_control_read_allowed() from public,anon;
revoke all on function private.platform_control_write_allowed() from public,anon;
revoke all on function private.platform_workspace_read_allowed(uuid) from public,anon;
revoke all on function private.platform_project_read_allowed(uuid) from public,anon;
revoke all on function private.platform_application_read_allowed(uuid) from public,anon;
revoke all on function private.platform_assert_control_actor() from public,anon;
revoke all on function private.platform_control_write_guard() from public,anon;
revoke all on function private.platform_set_system_mode(text,text) from public,anon;
revoke all on function private.platform_set_workspace_status(uuid,boolean,text) from public,anon;
revoke all on function private.platform_set_user_access(text,text,text) from public,anon;
revoke all on function private.platform_get_control_snapshot() from public,anon;
revoke all on function private.platform_get_my_access_state() from public,anon;
grant execute on function private.platform_system_mode() to authenticated,service_role;
grant execute on function private.platform_user_is_suspended(uuid) to authenticated,service_role;
grant execute on function private.platform_control_read_allowed() to authenticated,service_role;
grant execute on function private.platform_control_write_allowed() to authenticated,service_role;
grant execute on function private.platform_workspace_read_allowed(uuid) to authenticated,service_role;
grant execute on function private.platform_project_read_allowed(uuid) to authenticated,service_role;
grant execute on function private.platform_application_read_allowed(uuid) to authenticated,service_role;
grant execute on function private.platform_assert_control_actor() to authenticated;
grant execute on function private.platform_control_write_guard() to authenticated,service_role;
grant execute on function private.platform_set_system_mode(text,text) to authenticated;
grant execute on function private.platform_set_workspace_status(uuid,boolean,text) to authenticated;
grant execute on function private.platform_set_user_access(text,text,text) to authenticated;
grant execute on function private.platform_get_control_snapshot() to authenticated;
grant execute on function private.platform_get_my_access_state() to authenticated;

revoke all on function public.platform_get_control_snapshot() from public,anon;
revoke all on function public.platform_set_system_mode(text,text) from public,anon;
revoke all on function public.platform_set_workspace_status(uuid,boolean,text) from public,anon;
revoke all on function public.platform_set_user_access(text,text,text) from public,anon;
revoke all on function public.platform_get_my_access_state() from public,anon;
grant execute on function public.platform_get_control_snapshot() to authenticated;
grant execute on function public.platform_set_system_mode(text,text) to authenticated;
grant execute on function public.platform_set_workspace_status(uuid,boolean,text) to authenticated;
grant execute on function public.platform_set_user_access(text,text,text) to authenticated;
grant execute on function public.platform_get_my_access_state() to authenticated;

do $$
declare r record; has_org boolean; has_project boolean; has_application boolean;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and c.relrowsecurity=true
      and c.relname not in ('platform_control_state','platform_user_access','platform_control_audit')
  loop
    execute format('drop policy if exists platform_control_read_gate on public.%I',r.relname);
    execute format('create policy platform_control_read_gate on public.%I as restrictive for select to authenticated using (private.platform_control_read_allowed())',r.relname);
    execute format('drop policy if exists platform_control_insert_gate on public.%I',r.relname);
    execute format('create policy platform_control_insert_gate on public.%I as restrictive for insert to authenticated with check (private.platform_control_write_allowed())',r.relname);
    execute format('drop policy if exists platform_control_update_gate on public.%I',r.relname);
    execute format('create policy platform_control_update_gate on public.%I as restrictive for update to authenticated using (private.platform_control_write_allowed()) with check (private.platform_control_write_allowed())',r.relname);
    execute format('drop policy if exists platform_control_delete_gate on public.%I',r.relname);
    execute format('create policy platform_control_delete_gate on public.%I as restrictive for delete to authenticated using (private.platform_control_write_allowed())',r.relname);

    select exists(select 1 from pg_attribute where attrelid=format('public.%I',r.relname)::regclass and attname='organization_id' and not attisdropped),
      exists(select 1 from pg_attribute where attrelid=format('public.%I',r.relname)::regclass and attname='project_id' and not attisdropped),
      exists(select 1 from pg_attribute where attrelid=format('public.%I',r.relname)::regclass and attname='application_id' and not attisdropped)
    into has_org,has_project,has_application;
    if has_org then
      execute format('drop policy if exists platform_workspace_scope_read_gate on public.%I',r.relname);
      execute format('create policy platform_workspace_scope_read_gate on public.%I as restrictive for select to authenticated using (private.platform_workspace_read_allowed(organization_id))',r.relname);
    elsif has_project then
      execute format('drop policy if exists platform_workspace_scope_read_gate on public.%I',r.relname);
      execute format('create policy platform_workspace_scope_read_gate on public.%I as restrictive for select to authenticated using (private.platform_project_read_allowed(project_id))',r.relname);
    elsif has_application then
      execute format('drop policy if exists platform_workspace_scope_read_gate on public.%I',r.relname);
      execute format('create policy platform_workspace_scope_read_gate on public.%I as restrictive for select to authenticated using (private.platform_application_read_allowed(application_id))',r.relname);
    end if;
    if not exists(select 1 from pg_trigger where tgrelid=format('public.%I',r.relname)::regclass and tgname='platform_control_write_guard') then
      execute format('create trigger platform_control_write_guard before insert or update or delete on public.%I for each row execute function private.platform_control_write_guard()',r.relname);
    end if;
  end loop;
end;
$$;

drop policy if exists platform_control_storage_read_gate on storage.objects;
create policy platform_control_storage_read_gate on storage.objects as restrictive for select to authenticated
  using(private.platform_control_read_allowed());
drop policy if exists platform_control_storage_insert_gate on storage.objects;
create policy platform_control_storage_insert_gate on storage.objects as restrictive for insert to authenticated
  with check(private.platform_control_write_allowed());
drop policy if exists platform_control_storage_update_gate on storage.objects;
create policy platform_control_storage_update_gate on storage.objects as restrictive for update to authenticated
  using(private.platform_control_write_allowed()) with check(private.platform_control_write_allowed());
drop policy if exists platform_control_storage_delete_gate on storage.objects;
create policy platform_control_storage_delete_gate on storage.objects as restrictive for delete to authenticated
  using(private.platform_control_write_allowed());
