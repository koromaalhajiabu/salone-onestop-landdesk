create or replace function public.landdesk_mfa_status()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_privileged boolean;
  v_verified boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in is required to view account security status.'
      using errcode = '42501';
  end if;

  v_privileged := (select private.is_privileged_landdesk_user());
  v_verified := (select private.has_verified_totp_factor());

  return jsonb_build_object(
    'is_privileged', v_privileged,
    'has_verified_totp', v_verified,
    'database_enforcement', (v_privileged and v_verified)
  );
end;
$function$;

revoke all on function public.landdesk_mfa_status() from public;
revoke all on function public.landdesk_mfa_status() from anon;
grant execute on function public.landdesk_mfa_status() to authenticated;
