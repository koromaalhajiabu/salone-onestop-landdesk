# LandDesk project-role permission and acceptance tests

**Status:** Test plan. These scenarios require distinct authenticated test accounts and must be performed by an authorised tester. No result is considered passed until the tester records observed evidence in the Pilot Acceptance & Testing Centre.

## 1. Permission matrix implemented in the application

| Role | Create/update work items | Sites | Asset references | Consultations | RAP/LRP commitments | Upload evidence | Manage project team |
|---|---|---|---|---|---|---|---|
| Project Manager | Yes | Yes | Yes | Yes | Yes | Yes | No in the current interface |
| Resettlement Lead | Yes | Yes | Yes | Yes | Yes | Yes | No |
| Social Safeguards Officer | Yes | Yes | Yes | Yes | Yes | Yes | No |
| Community Liaison | Yes | No | Yes | Yes | No | Yes | No |
| Document Controller | No | No | No | No | No | Yes | No |
| Project Auditor | Read-only | Read-only | Read-only | Read-only | Read-only | Read-only | No |
| Organisation Owner / Administrator | Yes | Yes | Yes | Yes | Yes | Yes | Yes |

This is the current interface permission design. The project workspace loads records through the authenticated Supabase client; database row-level security policies remain the authoritative enforcement mechanism. Hiding a button is not security by itself.

## 2. Manual acceptance scenarios

Each scenario requires a separate test account or controlled project membership. Use fictional project records and harmless dummy documents only.

### Project Manager
- Can create and update work items.
- Can create and update project sites.
- Can create and update affected-asset references.
- Can create and update consultation records.
- Can create and update RAP/LRP commitment statuses.
- Can upload permitted project evidence.
- Cannot manage project membership through the current interface.

### Resettlement Lead
- Can create and update work items, sites, asset references, consultations and RAP/LRP commitments.
- Can upload permitted project evidence.
- Cannot manage project membership.

### Social Safeguards Officer
- Can create and update work items, sites, asset references, consultations and RAP/LRP commitments.
- Can upload permitted project evidence.
- Cannot manage project membership.

### Community Liaison
- Can create and update work items, asset references and consultation records.
- Can upload permitted project evidence.
- Cannot create or update project sites or RAP/LRP commitments.
- Cannot manage project membership.

### Document Controller
- Can upload permitted project evidence.
- Cannot create or update work items, sites, asset references, consultations or RAP/LRP commitments.
- Cannot manage project membership.

### Project Auditor
- Can read permitted project records and activity history.
- Cannot create, update or delete project records.
- Cannot upload or delete evidence or alter project membership.

### Organisation Owner / Administrator
- Can create projects through the owner-guarded database function.
- Can add or remove existing organisation members from a project.
- Can manage project operations through the workspace.

### Cross-project isolation
- A Project A member must not list, read, update or download Project B records or evidence unless the account is separately authorised for Project B.
- Direct-ID queries and direct Storage access must be checked, not just normal navigation.
- Remove or revoke a test user's membership, refresh authentication, then repeat the access test.

## 3. Evidence recording procedure

1. Create at least two synthetic projects in a dedicated test workspace.
2. Create separate accounts for each role. Do not reuse the Owner account as every role.
3. Add only the correct test account to the relevant project with the correct role.
4. Perform each allowed action and each prohibited action.
5. Record the exact observed result, test role, fictional account label and non-sensitive evidence reference in the acceptance centre.
6. Treat unexpected access as a failed test and stop the pilot until investigated.
7. Repeat after changes to RLS policies, role mapping, evidence storage or authentication.

A recorded "Passed" result means a tester observed the stated behaviour; it is not an independent penetration test or Government certification.

## 4. Current environment limitation

At the time this test plan was added, the connected LandDesk organisation has one organisation membership with the Owner role. No distinct Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller or Auditor account was available for live browser testing. The project-role scenarios are therefore added to the test centre but are not marked as passed.

The dashboard's role matrix is a description of intended application capabilities. It does not itself prove that each database policy has been exercised by an account of that role.

## 5. Security acceptance gates

Before a controlled pilot, verify:
- Row-level security on each project-scoped table remains enabled.
- No role can access another project without membership.
- Project Auditor cannot write via direct REST calls or delete evidence.
- Document Controller cannot alter project task/commitment data.
- Community Liaison cannot update site or RAP/LRP commitment records.
- Expired signed file URLs do not remain usable indefinitely.
- File access is restricted by the project membership and appropriate role.
- The organisation Owner/Admin role is separate from Platform Super Admin.
- All role changes and material project changes remain auditable.

Do not add personally identifiable affected-person, household, NIN, bank, valuation or compensation data to role tests.
