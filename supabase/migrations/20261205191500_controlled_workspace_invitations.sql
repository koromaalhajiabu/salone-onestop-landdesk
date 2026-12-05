-- Controlled workspace invitations for LandDesk.
-- Tokens are single-use, short-lived, email-bound and stored only as hashes.
begin;
create table if not exists public.workspace_invitations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 email text not null check(length(trim(email)) between 5 and 254),
 role text not null check(role in ('owner','admin','officer','reviewer','auditor')),
 token_hash bytea not null unique,
 invited_by uuid not null references auth.users(id),
 expires_at timestamptz not null default (now()+interval '7 days'),
 accepted_at timestamptz, accepted_by uuid references auth.users(id),
 revoked_at timestamptz, created_at timestamptz not null default now(),
 constraint workspace_invitations_expiry check(expires_at>created_at)
);
create index if not exists workspace_invitations_org_created_idx on public.workspace_invitations(organization_id,created_at desc);
create index if not exists workspace_invitations_email_idx on public.workspace_invitations(lower(email),expires_at desc) where accepted_at is null and revoked_at is null;
alter table public.workspace_invitations enable row level security;
revoke all on table public.workspace_invitations from public,anon,authenticated;

create or replace function private.platform_create_workspace_invitation(p_organization_id uuid,p_email text,p_role text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=(select auth.uid()); v_email text:=lower(trim(p_email)); v_token text:=encode(extensions.gen_random_bytes(32),'hex'); v_org_name text; v_invitation_id uuid; v_expiry timestamptz;
begin
 if v_actor is null or not (select private.is_platform_super_admin()) then raise exception 'Platform Super Admin permission required' using errcode='42501'; end if;
 if position('@' in v_email)<2 or position('.' in split_part(v_email,'@',2))<2 or length(v_email)>254 then raise exception 'Enter a valid email address' using errcode='22023'; end if;
 if p_role not in ('owner','admin','officer','reviewer','auditor') then raise exception 'Invalid workspace role' using errcode='22023'; end if;
 select name into v_org_name from public.organizations where id=p_organization_id and is_active=true;
 if not found then raise exception 'Active workspace not found' using errcode='P0002'; end if;
 update public.workspace_invitations set revoked_at=now() where organization_id=p_organization_id and lower(email)=v_email and accepted_at is null and revoked_at is null;
 insert into public.workspace_invitations(organization_id,email,role,token_hash,invited_by,expires_at)
 values(p_organization_id,v_email,p_role,extensions.digest(convert_to(v_token,'UTF8'),'sha256'),v_actor,now()+interval '7 days')
 returning id,expires_at into v_invitation_id,v_expiry;
 insert into public.platform_admin_audit(actor_user_id,organization_id,target_email,action,old_role,new_role)
 values(v_actor,p_organization_id,v_email,'workspace_invitation_created',null,p_role);
 return jsonb_build_object('success',true,'invitation_id',v_invitation_id,'email',v_email,'role',p_role,'workspace',v_org_name,'expires_at',v_expiry,'token',v_token);
end;
$$;
revoke all on function private.platform_create_workspace_invitation(uuid,text,text) from public,anon;
grant execute on function private.platform_create_workspace_invitation(uuid,text,text) to authenticated;
create or replace function public.platform_create_workspace_invitation(p_organization_id uuid,p_email text,p_role text)
returns jsonb language sql security invoker set search_path=''
as $$ select private.platform_create_workspace_invitation(p_organization_id,p_email,p_role); $$;
revoke all on function public.platform_create_workspace_invitation(uuid,text,text) from public,anon;
grant execute on function public.platform_create_workspace_invitation(uuid,text,text) to authenticated;

create or replace function private.accept_workspace_invitation(p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=(select auth.uid()); v_email text; v_role text; v_org uuid; v_org_name text; v_invitation_id uuid;
begin
 if v_actor is null then raise exception 'Sign in before accepting this invitation' using errcode='42501'; end if;
 if nullif(p_token,'') is null or length(p_token)<32 or length(p_token)>128 then raise exception 'Invitation link is invalid' using errcode='22023'; end if;
 select lower(u.email),i.role,i.organization_id,o.name,i.id into v_email,v_role,v_org,v_org_name,v_invitation_id
 from public.workspace_invitations i join auth.users u on u.id=v_actor join public.organizations o on o.id=i.organization_id and o.is_active=true
 where i.token_hash=extensions.digest(convert_to(p_token,'UTF8'),'sha256') and i.accepted_at is null and i.revoked_at is null and i.expires_at>now()
 and lower(i.email)=lower(u.email) and u.email_confirmed_at is not null for update of i;
 if not found then raise exception 'Invitation is invalid, expired, already used, or does not match your verified email address' using errcode='P0002'; end if;
 insert into public.organization_members(organization_id,user_id,role) values(v_org,v_actor,v_role)
 on conflict(organization_id,user_id) do update set role=excluded.role;
 update public.workspace_invitations set accepted_at=now(),accepted_by=v_actor where id=v_invitation_id;
 insert into public.platform_admin_audit(actor_user_id,organization_id,target_user_id,target_email,action,old_role,new_role)
 values(v_actor,v_org,v_actor,v_email,'workspace_invitation_accepted',null,v_role);
 return jsonb_build_object('success',true,'workspace',v_org_name,'role',v_role);
end;
$$;
revoke all on function private.accept_workspace_invitation(text) from public,anon;
grant execute on function private.accept_workspace_invitation(text) to authenticated;
create or replace function public.accept_workspace_invitation(p_token text)
returns jsonb language sql security invoker set search_path=''
as $$ select private.accept_workspace_invitation(p_token); $$;
revoke all on function public.accept_workspace_invitation(text) from public,anon;
grant execute on function public.accept_workspace_invitation(text) to authenticated;

create or replace function private.platform_list_workspace_invitations(p_organization_id uuid)
returns table(id uuid,email text,role text,expires_at timestamptz,accepted_at timestamptz,revoked_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $$
begin
 if (select auth.uid()) is null or not (select private.is_platform_super_admin()) then raise exception 'Platform Super Admin permission required' using errcode='42501'; end if;
 return query select i.id,i.email,i.role,i.expires_at,i.accepted_at,i.revoked_at,i.created_at from public.workspace_invitations i where i.organization_id=p_organization_id order by i.created_at desc limit 50;
end;
$$;
revoke all on function private.platform_list_workspace_invitations(uuid) from public,anon;
grant execute on function private.platform_list_workspace_invitations(uuid) to authenticated;
create or replace function public.platform_list_workspace_invitations(p_organization_id uuid)
returns table(id uuid,email text,role text,expires_at timestamptz,accepted_at timestamptz,revoked_at timestamptz,created_at timestamptz)
language sql stable security invoker set search_path=''
as $$ select * from private.platform_list_workspace_invitations(p_organization_id); $$;
revoke all on function public.platform_list_workspace_invitations(uuid) from public,anon;
grant execute on function public.platform_list_workspace_invitations(uuid) to authenticated;

create or replace function private.platform_revoke_workspace_invitation(p_invitation_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=(select auth.uid()); v_org uuid; v_email text; v_role text;
begin
 if v_actor is null or not (select private.is_platform_super_admin()) then raise exception 'Platform Super Admin permission required' using errcode='42501'; end if;
 update public.workspace_invitations set revoked_at=now() where id=p_invitation_id and accepted_at is null and revoked_at is null returning organization_id,email,role into v_org,v_email,v_role;
 if not found then return false; end if;
 insert into public.platform_admin_audit(actor_user_id,organization_id,target_email,action,old_role,new_role) values(v_actor,v_org,v_email,'workspace_invitation_revoked',v_role,null);
 return true;
end;
$$;
revoke all on function private.platform_revoke_workspace_invitation(uuid) from public,anon;
grant execute on function private.platform_revoke_workspace_invitation(uuid) to authenticated;
create or replace function public.platform_revoke_workspace_invitation(p_invitation_id uuid)
returns boolean language sql security invoker set search_path=''
as $$ select private.platform_revoke_workspace_invitation(p_invitation_id); $$;
revoke all on function public.platform_revoke_workspace_invitation(uuid) from public,anon;
grant execute on function public.platform_revoke_workspace_invitation(uuid) to authenticated;
commit;