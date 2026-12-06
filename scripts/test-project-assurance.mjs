import assert from "node:assert/strict";
import {
  buildProjectAssuranceReport,
  getProjectAssuranceMetrics,
  getProjectReadinessChecks,
  toProjectAssuranceCSV,
  projectRoleHasCapability
} from "../project-assurance.mjs";

const fixture = {
  project: {
    project_code: "TEST-001",
    name: "Synthetic Road Improvement",
    sector: "transport",
    proponent: "Synthetic Project Office",
    implementation_unit: "Test PIU",
    districts: ["Bo"],
    communities: ["Test Community"],
    status: "active"
  },
  members: [
    { user_id: "10000000-0000-0000-0000-000000000001", role: "project_manager", full_name: "Test Manager" },
    { user_id: "20000000-0000-0000-0000-000000000002", role: "resettlement_lead", full_name: "Test Resettlement Lead" }
  ],
  workItems: [
    { id: "w1", reference_code: "WI-001", title: "Overdue action", status: "In progress", assigned_to: "10000000-0000-0000-0000-000000000001", due_date: "2026-12-04" },
    { id: "w2", reference_code: "WI-002", title: "Unassigned action", status: "Open", assigned_to: null, due_date: null },
    { id: "w3", reference_code: "WI-003", title: "Completed action", status: "Completed", assigned_to: "10000000-0000-0000-0000-000000000001", due_date: "2026-12-01" }
  ],
  sites: [
    { id: "s1", site_code: "SITE-001", name: "Test work area", district: "Bo", community: "Test Community", status: "active" }
  ],
  assets: [
    { id: "a1", asset_reference: "ASSET-001", evidence_status: "follow_up_required", asset_category: "crop", impact_type: "temporary_access" },
    { id: "a2", asset_reference: "ASSET-002", evidence_status: "referred_to_authority", asset_category: "structure", impact_type: "other" }
  ],
  consultations: [
    { id: "c1", event_type: "community_meeting", event_date: "2026-12-01", topic: "Road alignment", community: "Test Community", district: "Bo", participants_total: 24, follow_up_required: true, follow_up_summary: "Confirm meeting record" }
  ],
  commitments: [
    { id: "r1", plan_type: "RAP", commitment_code: "RAP-001", title: "Completed commitment", status: "Completed", evidence_reference: "", responsible_party: "Test contractor", due_date: "2026-12-01" },
    { id: "r2", plan_type: "LRP", commitment_code: "LRP-001", title: "Active commitment", status: "In progress", evidence_reference: "", responsible_party: "", due_date: null }
  ],
  responsibilities: [
    { id: "ir1", responsibility_area: "land_access_coordination", responsible_institution: "Synthetic Project Office", responsible_unit: "Test PIU", supporting_institutions: ["Test Survey Unit"], coordination_owner_role: "project_manager", responsibility_summary: "Coordinate project access milestones and referrals.", external_mandate_reference: "TEST-MANDATE-001", target_date: "2026-12-04", coordination_status: "proposed", notes: "Synthetic test record" }
  ],
  evidence: [
    { id: "e1", parent_type: "work_item", parent_id: "w3", category: "completion_evidence", original_filename: "completion.pdf", mime_type: "application/pdf", file_size: 4096, notes: "Synthetic evidence" }
  ],
  activity: [
    { id: "ac1", record_type: "work_item", action: "update", summary: "Synthetic work item updated", created_at: "2026-12-05T08:00:00Z" }
  ]
};

const metrics = getProjectAssuranceMetrics(fixture, "2026-12-05");
assert.equal(metrics.openWorkItems, 2);
assert.equal(metrics.overdueWorkItems, 1);
assert.equal(metrics.workItemsMissingControls, 1);
assert.equal(metrics.openCommitments, 1);
assert.equal(metrics.commitmentsMissingControls, 1);
assert.equal(metrics.completedCommitmentsMissingEvidence, 1);
assert.equal(metrics.consultationFollowUps, 1);
assert.equal(metrics.assetsNeedingFollowUp, 1);
assert.equal(metrics.assetsAwaitingAuthority, 1);
assert.equal(metrics.institutionalResponsibilityCount, 1);
assert.equal(metrics.responsibilityItemsNeedingConfirmation, 1);
assert.equal(metrics.overdueInstitutionalResponsibilities, 1);

const readiness = getProjectReadinessChecks(fixture, "2026-12-05");
assert.equal(readiness.outcome, "Attention required");
assert.ok(readiness.checks.some(item => item.id === "work-accountability" && item.status === "attention"));
assert.ok(readiness.checks.some(item => item.id === "completion-evidence" && item.status === "attention"));
assert.ok(readiness.checks.some(item => item.id === "institutional-responsibilities" && item.status === "review"));

const report = buildProjectAssuranceReport(fixture, new Date("2026-12-05T08:00:00.000Z"));
assert.equal(report.reportType, "LandDesk Project Assurance Snapshot");
assert.equal(report.records.evidence[0].fileName, "completion.pdf");
assert.equal(report.records.institutionalResponsibilities[0].responsibleInstitution, "Synthetic Project Office");
assert.equal("storagePath" in report.records.evidence[0], false);

const csv = toProjectAssuranceCSV(report);
assert.ok(csv.includes("Work item"));
assert.ok(csv.includes("RAP/LRP commitment"));
assert.ok(csv.includes("Readiness check"));
assert.ok(csv.includes("Institutional coordination"));

const formulaFixture = {
  project: fixture.project,
  workItems: [{ id: "w4", reference_code: "WI-004", title: "=HYPERLINK(\"https://example.invalid\",\"bad\")", status: "Open" }]
};
const formulaCsv = toProjectAssuranceCSV(buildProjectAssuranceReport(formulaFixture, new Date("2026-12-05T08:00:00.000Z")));
assert.ok(formulaCsv.includes("'=HYPERLINK"));

assert.equal(projectRoleHasCapability("project_manager", "sites"), true);
assert.equal(projectRoleHasCapability("community_liaison", "sites"), false);
assert.equal(projectRoleHasCapability("community_liaison", "assets"), true);
assert.equal(projectRoleHasCapability("document_controller", "evidence"), true);
assert.equal(projectRoleHasCapability("document_controller", "work"), false);
assert.equal(projectRoleHasCapability("project_manager", "responsibilities"), true);
assert.equal(projectRoleHasCapability("community_liaison", "responsibilities"), false);
assert.equal(projectRoleHasCapability("auditor", "evidence"), false);
assert.equal(projectRoleHasCapability("workspace_admin", "team"), true);

const emptyReadiness = getProjectReadinessChecks({ project: {}, members: [], workItems: [], sites: [], assets: [], consultations: [], commitments: [], evidence: [], activity: [] }, "2026-12-05");
assert.equal(emptyReadiness.outcome, "Attention required");
console.log("Project assurance tests passed: metrics, readiness checks, report sanitisation and CSV formula safety.");
