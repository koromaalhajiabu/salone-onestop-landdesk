-- Service-role writes are held during global read-only/frozen mode.
create or replace function private.platform_control_write_allowed()
returns boolean language sql stable security definer set search_path=''
as $$
  select (coalesce((select auth.jwt()->>'role'),'')='service_role'
          and (select private.platform_system_mode())='active')
    or ((select auth.uid()) is not null and (
      (select private.is_platform_super_admin())
      or (not (select private.platform_user_is_suspended((select auth.uid())))
          and (select private.platform_system_mode())='active')
    ));
$$;

create or replace function private.platform_control_write_guard()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_row jsonb; v_org_id uuid; v_project_id uuid; v_application_id uuid; v_org_active boolean;
begin
  if (select private.is_platform_super_admin()) then
    if TG_OP='DELETE' then return OLD; else return NEW; end if;
  end if;
  if not (select private.platform_control_write_allowed()) then
    raise exception 'Platform is in read-only or frozen mode, or this account is suspended.' using errcode='42501';
  end if;
  if TG_OP='DELETE' then v_row:=to_jsonb(OLD); else v_row:=to_jsonb(NEW); end if;
  if nullif(v_row->>'organization_id','') is not null then v_org_id:=(v_row->>'organization_id')::uuid;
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

create or replace function private.platform_storage_workspace_active(p_name text)
returns boolean language plpgsql stable security definer set search_path=''
as $$
declare v_parts text[]; v_org_id uuid;
begin
  if (select private.is_platform_super_admin()) then return true; end if;
  v_parts:=storage.foldername(p_name);
  if coalesce(array_length(v_parts,1),0)<>3 then return false; end if;
  if v_parts[1]!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  begin v_org_id:=v_parts[1]::uuid; exception when others then return false; end;
  return exists(select 1 from public.organizations o where o.id=v_org_id and o.is_active=true);
end;
$$;
revoke all on function private.platform_storage_workspace_active(text) from public,anon;
grant execute on function private.platform_storage_workspace_active(text) to authenticated,service_role;

drop policy if exists platform_control_state_deny_direct on public.platform_control_state;
create policy platform_control_state_deny_direct on public.platform_control_state
  as restrictive for all to anon,authenticated using(false) with check(false);
drop policy if exists platform_user_access_deny_direct on public.platform_user_access;
create policy platform_user_access_deny_direct on public.platform_user_access
  as restrictive for all to anon,authenticated using(false) with check(false);
drop policy if exists platform_control_audit_deny_direct on public.platform_control_audit;
create policy platform_control_audit_deny_direct on public.platform_control_audit
  as restrictive for all to anon,authenticated using(false) with check(false);

drop policy if exists land_docs_workspace_active_select on storage.objects;
create policy land_docs_workspace_active_select on storage.objects as restrictive for select to authenticated
  using(bucket_id<>'land-service-documents' or private.platform_storage_workspace_active(name));
drop policy if exists land_docs_workspace_active_insert on storage.objects;
create policy land_docs_workspace_active_insert on storage.objects as restrictive for insert to authenticated
  with check(bucket_id<>'land-service-documents' or private.platform_storage_workspace_active(name));
