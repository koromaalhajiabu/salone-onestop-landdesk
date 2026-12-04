-- Hardening for internal database routines.
-- Preserve only explicitly granted authenticated/service roles; trigger routines
-- remain callable by their owners through the database trigger mechanism.

begin;

revoke execute on all functions in schema private from public;

grant execute on function private.assign_application(uuid, uuid, timestamptz, text) to authenticated;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;
grant execute on function private.is_platform_super_admin() to authenticated;
grant execute on function private.platform_assign_workspace_role(uuid, text, text) to authenticated;
grant execute on function private.platform_get_workspace_metrics() to authenticated;
grant execute on function private.platform_list_workspace_members(uuid) to authenticated;
grant execute on function private.record_application_decision(uuid, text, text, text, text) to authenticated, service_role;
grant execute on function private.submit_application_recommendation(uuid, text, text, text) to authenticated, service_role;
grant execute on function private.workspace_list_case_assignees(uuid) to authenticated;

commit;
