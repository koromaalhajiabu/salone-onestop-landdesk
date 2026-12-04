-- Append-only, workspace-scoped manual evidence for role-based pilot acceptance tests.
begin;
create table public.pilot_acceptance_test_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  scenario_key text not null check (char_length(trim(scenario_key)) between 2 and 80),
  scenario_title text not null check (char_length(trim(scenario_title)) between 2 and 180),
  tested_role text not null check (char_length(trim(tested_role)) between 2 and 120),
  test_account_label text check (test_account_label is null or char_length(test_account_label) <= 80),
  expected_result text not null check (char_length(trim(expected_result)) between 2 and 1200),
  actual_result text not null check (char_length(trim(actual_result)) between 2 and 2500),
  result_status text not null check (result_status in ('passed','failed','blocked')),
  evidence_reference text check (evidence_reference is null or char_length(evidence_reference) <= 400),
  notes text check (notes is null or char_length(notes) <= 1200),
  tested_at timestamptz not null default now(),
  tested_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint pilot_acceptance_test_results_tester_matches_session check (tested_by = auth.uid())
);
create index pilot_acceptance_test_results_org_tested_at_idx on public.pilot_acceptance_test_results (organization_id, tested_at desc);
create index pilot_acceptance_test_results_scenario_idx on public.pilot_acceptance_test_results (organization_id, scenario_key, tested_at desc);
alter table public.pilot_acceptance_test_results enable row level security;
revoke all on table public.pilot_acceptance_test_results from public, anon, authenticated;
grant select, insert on table public.pilot_acceptance_test_results to authenticated;
create policy pilot_acceptance_test_results_select_authorized_managers
  on public.pilot_acceptance_test_results for select to authenticated
  using ((select private.is_platform_super_admin()) or (select private.has_org_role(organization_id, array['owner','admin']::text[])));
create policy pilot_acceptance_test_results_insert_authorized_managers
  on public.pilot_acceptance_test_results for insert to authenticated
  with check (tested_by = (select auth.uid()) and ((select private.is_platform_super_admin()) or (select private.has_org_role(organization_id, array['owner','admin']::text[]))));
comment on table public.pilot_acceptance_test_results is 'Append-only, manually recorded pilot acceptance test evidence. Not an automated security test result or certification.';
comment on column public.pilot_acceptance_test_results.evidence_reference is 'Reference to non-sensitive evidence only. Do not store identity documents, deeds, passwords, recovery codes or private applicant data.';
commit;
