-- Preserve privileged database maintenance/restore sessions under application write guards.
-- Supabase API requests run with session_user=authenticator; SQL Editor/migration
-- sessions run as postgres. Never trust current_user here because SECURITY DEFINER
-- triggers execute with the function owner's effective role.
create or replace function private.platform_control_write_guard()
returns trigger
language plpgsql security definer set search_path=''
as $$
declare
  v_row jsonb;
  v_org_id uuid;
  v_project_id uuid;
  v_application_id uuid;
  v_org_active boolean;
begin
  if session_user in ('postgres','supabase_admin') then
    if TG_OP='DELETE' then return OLD; else return NEW; end if;
  end if;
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
