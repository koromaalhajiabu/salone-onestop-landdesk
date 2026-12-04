-- Privileged account TOTP MFA enforcement.
-- A user's own verified TOTP factor activates AAL2 checks for that account only.
-- No global switch is enabled, so other administrators are not locked out before
-- they have enrolled and tested their own authenticators.

begin;

create or replace function private.is_privileged_landdesk_user()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.platform_admins pa
    where pa.user_id=(select auth.uid()) and pa.is_active=true and pa.role='platform_super_admin'
  ) or exists (
    select 1 from public.organization_members m
    where m.user_id=(select auth.uid()) and m.role in ('owner','admin')
  );
$function$;

create or replace function private.has_verified_totp_factor()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from auth.mfa_factors f
    where f.user_id=(select auth.uid())
      and f.factor_type='totp'
      and f.status='verified'
  );
$function$;

create or replace function private.privileged_aal2_policy_ok()
returns boolean language sql stable security definer set search_path = ''
as $function$
  select not (
    (select private.is_privileged_landdesk_user())
    and (select private.has_verified_totp_factor())
    and coalesce((select auth.jwt()->>'aal'),'aal1') <> 'aal2'
  );
$function$;

create or replace function private.enforce_privileged_aal2_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if (select auth.uid()) is not null
     and (select private.is_privileged_landdesk_user())
     and (select private.has_verified_totp_factor())
     and coalesce((select auth.jwt()->>'aal'),'aal1') <> 'aal2' then
    raise exception 'Multi-factor authentication is required for this privileged account. Sign in with your authenticator code and retry.'
      using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function public.landdesk_mfa_status()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_privileged boolean; v_verified boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in is required to view account security status.' using errcode='42501';
  end if;
  v_privileged := (select private.is_privileged_landdesk_user());
  v_verified := (select private.has_verified_totp_factor());
  return jsonb_build_object(
    'is_privileged',v_privileged,
    'has_verified_totp',v_verified,
    'database_enforcement',(v_privileged and v_verified)
  );
end;
$function$;

revoke all on function private.is_privileged_landdesk_user() from public, anon;
revoke all on function private.has_verified_totp_factor() from public, anon;
revoke all on function private.privileged_aal2_policy_ok() from public, anon;
revoke all on function private.enforce_privileged_aal2_before_write() from public, anon, authenticated;
grant execute on function private.is_privileged_landdesk_user() to authenticated;
grant execute on function private.has_verified_totp_factor() to authenticated;
grant execute on function private.privileged_aal2_policy_ok() to authenticated;
revoke all on function public.landdesk_mfa_status() from public, anon;
grant execute on function public.landdesk_mfa_status() to authenticated;

do $mfa_policies$
declare r record;
begin
  for r in
    select n.nspname as schema_name,c.relname as table_name
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and c.relrowsecurity=true
  loop
    execute format('drop policy if exists %I on %I.%I',
      'privileged_accounts_require_aal2_when_totp_enrolled',r.schema_name,r.table_name);
    execute format('create policy %I on %I.%I as restrictive for all to authenticated using ((select private.privileged_aal2_policy_ok())) with check ((select private.privileged_aal2_policy_ok()))',
      'privileged_accounts_require_aal2_when_totp_enrolled',r.schema_name,r.table_name);
    execute format('drop trigger if exists %I on %I.%I',
      'privileged_accounts_require_aal2_before_write',r.schema_name,r.table_name);
    execute format('create trigger %I before insert or update or delete on %I.%I for each row execute function private.enforce_privileged_aal2_before_write()',
      'privileged_accounts_require_aal2_before_write',r.schema_name,r.table_name);
  end loop;
end;
$mfa_policies$;

comment on function private.privileged_aal2_policy_ok() is
  'Requires AAL2 for privileged accounts that have a verified TOTP authenticator.';
comment on function private.enforce_privileged_aal2_before_write() is
  'Protects all RLS-enabled public table writes, including SECURITY DEFINER workflow operations.';
comment on function public.landdesk_mfa_status() is
  'Returns the authenticated account MFA status required by the LandDesk security UI.';

commit;
