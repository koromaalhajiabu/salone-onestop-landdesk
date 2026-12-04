-- Extend privileged TOTP AAL2 protection to private Storage object metadata.
begin;

drop policy if exists privileged_accounts_require_aal2_when_totp_enrolled on storage.objects;
create policy privileged_accounts_require_aal2_when_totp_enrolled
on storage.objects as restrictive for all to authenticated
using ((select private.privileged_aal2_policy_ok()))
with check ((select private.privileged_aal2_policy_ok()));

drop trigger if exists privileged_accounts_require_aal2_before_write on storage.objects;
create trigger privileged_accounts_require_aal2_before_write
before insert or update or delete on storage.objects
for each row execute function private.enforce_privileged_aal2_before_write();

comment on policy privileged_accounts_require_aal2_when_totp_enrolled on storage.objects is
  'Requires AAL2 for privileged accounts that have a verified TOTP authenticator when accessing private Storage objects.';

commit;
