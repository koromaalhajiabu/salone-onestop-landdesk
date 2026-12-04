
create or replace function private.platform_assign_workspace_role(
  p_organization_id uuid,
  p_user_email text,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_user_id uuid;
  v_email text;
  v_name text;
  v_workspace_name text;
  v_old_role text;
  v_other_owners integer;
begin
  if v_actor is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required'
      using errcode = '42501';
  end if;

  if p_role is null or p_role not in ('owner','admin','officer','reviewer','auditor') then
    raise exception 'Invalid workspace role'
      using errcode = '22023';
  end if;

  if nullif(trim(p_user_email), '') is null then
    raise exception 'Enter the registered email address'
      using errcode = '22023';
  end if;

  select o.name into v_workspace_name
  from public.organizations o
  where o.id = p_organization_id and o.is_active = true;
  if not found then
    raise exception 'Active workspace not found'
      using errcode = 'P0002';
  end if;

  select u.id, u.email::text, coalesce(p.full_name, '')
  into v_user_id, v_email, v_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where lower(u.email) = lower(trim(p_user_email))
    and u.email_confirmed_at is not null
  limit 1;

  if not found then
    raise exception 'No email-verified account was found. The user must register and verify their email first.'
      using errcode = 'P0002';
  end if;

  select m.role into v_old_role
  from public.organization_members m
  where m.organization_id = p_organization_id
    and m.user_id = v_user_id;

  if v_user_id = v_actor and p_role <> 'owner' then
    raise exception 'Your own workspace owner role cannot be changed from this panel'
      using errcode = '42501';
  end if;

  if v_old_role = 'owner' and p_role <> 'owner' then
    select count(*) into v_other_owners
    from public.organization_members m
    where m.organization_id = p_organization_id
      and m.role = 'owner'
      and m.user_id <> v_user_id;
    if v_other_owners = 0 then
      raise exception 'A workspace must retain at least one owner'
        using errcode = '23514';
    end if;
  end if;

  if v_old_role = p_role then
    return jsonb_build_object(
      'success', true, 'changed', false,
      'workspace', v_workspace_name, 'user_id', v_user_id,
      'email', v_email, 'full_name', v_name,
      'old_role', v_old_role, 'new_role', p_role
    );
  end if;

  insert into public.organization_members(organization_id, user_id, role)
  values (p_organization_id, v_user_id, p_role)
  on conflict (organization_id, user_id)
  do update set role = excluded.role;

  insert into public.platform_admin_audit(
    actor_user_id, organization_id, target_user_id, target_email,
    action, old_role, new_role
  ) values (
    v_actor, p_organization_id, v_user_id, v_email,
    case when v_old_role is null then 'workspace_member_added' else 'workspace_role_changed' end,
    v_old_role, p_role
  );

  return jsonb_build_object(
    'success', true, 'changed', true,
    'workspace', v_workspace_name, 'user_id', v_user_id,
    'email', v_email, 'full_name', v_name,
    'old_role', v_old_role, 'new_role', p_role
  );
end;
$$;
revoke all on function private.platform_assign_workspace_role(uuid,text,text) from public, anon;
grant execute on function private.platform_assign_workspace_role(uuid,text,text) to authenticated;
