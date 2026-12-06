export const PROJECT_ROLE_PERMISSIONS = Object.freeze([
  { role: "project_manager", label: "Project Manager", capabilities: ["work", "sites", "assets", "consultations", "commitments", "evidence", "responsibilities"], limits: "No project team administration in the current interface." },
  { role: "resettlement_lead", label: "Resettlement Lead", capabilities: ["work", "sites", "assets", "consultations", "commitments", "evidence", "responsibilities"], limits: "Cannot manage project membership." },
  { role: "social_safeguards", label: "Social Safeguards Officer", capabilities: ["work", "sites", "assets", "consultations", "commitments", "evidence", "responsibilities"], limits: "Cannot manage project membership." },
  { role: "community_liaison", label: "Community Liaison", capabilities: ["work", "assets", "consultations", "evidence"], limits: "Cannot update sites or RAP/LRP commitments; cannot manage membership." },
  { role: "document_controller", label: "Document Controller", capabilities: ["evidence"], limits: "Evidence access only; no operational record writes." },
  { role: "auditor", label: "Auditor — read-only", capabilities: [], limits: "Can read permitted records and activity history; cannot write or upload." },
  { role: "workspace_admin", label: "Organisation Owner / Administrator", capabilities: ["all"], limits: "Workspace operations only; no statutory land decision authority." }
]);

export function projectRoleHasCapability(role, capability, workspaceAdmin = false) {
  if (workspaceAdmin || role === "workspace_admin") return true;
  const entry = PROJECT_ROLE_PERMISSIONS.find(item => item.role === role);
  return Boolean(entry && (entry.capabilities.includes("all") || entry.capabilities.includes(capability)));
}

const CLOSED_STATUSES = new Set(["Completed", "Cancelled"]);
const PENDING_ASSET_STATUSES = new Set(["identified", "evidence_requested", "follow_up_required"]);

function list(value) {
  return Array.isArray(value) ? value : [];
}

function dateKey(value) {
  if (value instanceof Date) {
    const pad = part => String(part).padStart(2, "0");
    return value.getFullYear() + "-" + pad(value.getMonth() + 1) + "-" + pad(value.getDate());
  }
  return String(value || "").slice(0, 10);
}

function hasLinkedEvidence(evidence, parentType, parentId) {
  return list(evidence).some(item => item.parent_type === parentType && item.parent_id === parentId);
}

function isOpen(status) {
  return !CLOSED_STATUSES.has(String(status || ""));
}

function isOverdue(dueDate, status, asOf) {
  return Boolean(dueDate) && String(dueDate).slice(0, 10) < asOf && isOpen(status);
}

function check(id, group, title, status, count, detail) {
  return { id, group, title, status, count, detail };
}

export function getProjectAssuranceMetrics(bundle = {}, asOf = new Date()) {
  const workItems = list(bundle.workItems);
  const commitments = list(bundle.commitments);
  const assets = list(bundle.assets);
  const consultations = list(bundle.consultations);
  const evidence = list(bundle.evidence);
  const sites = list(bundle.sites);
  const members = list(bundle.members);
  const responsibilities = list(bundle.responsibilities);
  const today = dateKey(asOf);

  const openWorkItems = workItems.filter(item => isOpen(item.status));
  const overdueWorkItems = openWorkItems.filter(item => isOverdue(item.due_date, item.status, today));
  const workItemsMissingControls = openWorkItems.filter(item => !item.assigned_to || !item.due_date);
  const completedWorkItems = workItems.filter(item => item.status === "Completed");

  const openCommitments = commitments.filter(item => isOpen(item.status));
  const overdueCommitments = openCommitments.filter(item => isOverdue(item.due_date, item.status, today));
  const commitmentsMissingControls = openCommitments.filter(item => !String(item.responsible_party || "").trim() || !item.due_date);
  const completedCommitments = commitments.filter(item => item.status === "Completed");
  const completedCommitmentsMissingEvidence = completedCommitments.filter(item =>
    !String(item.evidence_reference || "").trim() && !hasLinkedEvidence(evidence, "commitment", item.id)
  );

  const consultationsWithFollowUp = consultations.filter(item => item.follow_up_required);
  const assetsNeedingFollowUp = assets.filter(item => PENDING_ASSET_STATUSES.has(item.evidence_status));
  const assetsAwaitingAuthority = assets.filter(item => item.evidence_status === "referred_to_authority");
  const assetsWithExternalReference = assets.filter(item => item.evidence_status === "external_reference_recorded");

  return {
    asOf: today,
    projectCount: list(bundle.projects).length || (bundle.project ? 1 : 0),
    siteCount: sites.length,
    assetReferenceCount: assets.length,
    evidenceFileCount: evidence.length,
    evidenceBytes: evidence.reduce((total, item) => total + (Number(item.file_size) || 0), 0),
    teamMemberCount: members.length,
    workItemCount: workItems.length,
    openWorkItems: openWorkItems.length,
    overdueWorkItems: overdueWorkItems.length,
    workItemsMissingControls: workItemsMissingControls.length,
    completedWorkItems: completedWorkItems.length,
    workCompletionPercent: workItems.length ? Math.round((completedWorkItems.length / workItems.length) * 100) : null,
    commitmentCount: commitments.length,
    openCommitments: openCommitments.length,
    overdueCommitments: overdueCommitments.length,
    commitmentsMissingControls: commitmentsMissingControls.length,
    completedCommitments: completedCommitments.length,
    completedCommitmentsMissingEvidence: completedCommitmentsMissingEvidence.length,
    commitmentCompletionPercent: commitments.length ? Math.round((completedCommitments.length / commitments.length) * 100) : null,
    consultationCount: consultations.length,
    consultationFollowUps: consultationsWithFollowUp.length,
    assetsNeedingFollowUp: assetsNeedingFollowUp.length,
    assetsAwaitingAuthority: assetsAwaitingAuthority.length,
    assetsWithExternalReference: assetsWithExternalReference.length,
    activityCount: list(bundle.activity).length,
    institutionalResponsibilityCount: responsibilities.length,
    responsibilityItemsNeedingConfirmation: responsibilities.filter(item => ["proposed", "referred", "on_hold"].includes(item.coordination_status)).length,
    overdueInstitutionalResponsibilities: responsibilities.filter(item => item.target_date && String(item.target_date).slice(0, 10) < today && item.coordination_status !== "completed").length
  };
}

export function getProjectReadinessChecks(bundle = {}, asOf = new Date()) {
  const project = bundle.project || {};
  const workItems = list(bundle.workItems);
  const sites = list(bundle.sites);
  const assets = list(bundle.assets);
  const consultations = list(bundle.consultations);
  const commitments = list(bundle.commitments);
  const members = list(bundle.members);
  const activity = list(bundle.activity);
  const responsibilities = list(bundle.responsibilities);
  const metrics = getProjectAssuranceMetrics(bundle, asOf);

  const hasManager = members.some(member => member.role === "project_manager");
  const hasResettlementLead = members.some(member => member.role === "resettlement_lead");
  const hasSafeguardsOfficer = members.some(member => member.role === "social_safeguards");
  const technicalTeamPresent = hasResettlementLead || hasSafeguardsOfficer;

  const siteLocationGaps = sites.filter(site =>
    !String(site.district || "").trim() && !String(site.chiefdom || "").trim() && !String(site.community || "").trim()
  );

  const pendingAssets = assets.filter(asset => PENDING_ASSET_STATUSES.has(asset.evidence_status));
  const referredAssets = assets.filter(asset => asset.evidence_status === "referred_to_authority");

  const checks = [];

  const missingProjectFields = ["project_code", "name", "proponent"].filter(field => !String(project[field] || "").trim());
  checks.push(check(
    "project-profile", "Project governance", "Project profile",
    missingProjectFields.length ? "attention" : "pass",
    missingProjectFields.length,
    missingProjectFields.length
      ? "Complete the project fields: " + missingProjectFields.join(", ") + "."
      : "Project code, name and proponent are recorded."
  ));

  checks.push(check(
    "project-team", "Project governance", "Project team coverage",
    !hasManager ? "attention" : !technicalTeamPresent ? "review" : "pass",
    Number(!hasManager) + Number(!technicalTeamPresent),
    !hasManager
      ? "No Project Manager role is recorded. Confirm the responsible project manager."
      : !technicalTeamPresent
        ? "No Resettlement Lead or Social Safeguards Officer is recorded. Confirm whether either role is required for this project."
        : "A Project Manager and a resettlement or safeguards lead are recorded."
  ));

  const workControls = metrics.workItemsMissingControls;
  const workProblems = workControls + metrics.overdueWorkItems;
  checks.push(check(
    "work-accountability", "Delivery control", "Work-item accountability",
    workProblems ? "attention" : workItems.length ? "pass" : "not_assessed",
    workProblems,
    workProblems
      ? workControls + " open work item(s) lack an assignee or due date; " + metrics.overdueWorkItems + " open work item(s) are overdue."
      : workItems.length
        ? "Open work items have an assignee and due date, with no overdue item recorded."
        : "No project work items have been recorded yet."
  ));

  checks.push(check(
    "project-sites", "Project records", "Project-site references",
    !sites.length ? "not_assessed" : siteLocationGaps.length ? "review" : "pass",
    siteLocationGaps.length,
    !sites.length
      ? "No site references are recorded. Confirm whether this project requires site-level tracking."
      : siteLocationGaps.length
        ? siteLocationGaps.length + " site reference(s) need an administrative locality."
        : sites.length + " project-site reference(s) have an administrative locality recorded."
  ));

  checks.push(check(
    "asset-references", "Project records", "Affected-asset reference follow-up",
    !assets.length ? "not_assessed" : pendingAssets.length ? "attention" : referredAssets.length ? "review" : "pass",
    pendingAssets.length + referredAssets.length,
    !assets.length
      ? "No affected-asset references are recorded. Confirm whether an asset-impact register is required for this project."
      : pendingAssets.length
        ? pendingAssets.length + " asset reference(s) are identified, awaiting evidence or marked for follow-up."
        : referredAssets.length
          ? referredAssets.length + " asset reference(s) have been referred to an authority; an external response may still be pending."
          : "No asset references are currently marked for evidence follow-up."
  ));

  checks.push(check(
    "consultation-follow-up", "Community engagement", "Consultation follow-ups",
    !consultations.length ? "not_assessed" : metrics.consultationFollowUps ? "review" : "pass",
    metrics.consultationFollowUps,
    !consultations.length
      ? "No consultation events are recorded. Confirm the consultation and disclosure requirements for this project."
      : metrics.consultationFollowUps
        ? metrics.consultationFollowUps + " consultation event(s) are flagged for follow-up. Confirm the actions are tracked and assigned."
        : "Consultation events are recorded with no follow-up flags."
  ));

  const commitmentIssues = metrics.commitmentsMissingControls + metrics.overdueCommitments;
  checks.push(check(
    "rap-lrp-commitments", "Resettlement delivery", "RAP / LRP commitment control",
    !commitments.length ? "not_assessed" : commitmentIssues ? "attention" : "pass",
    commitmentIssues,
    !commitments.length
      ? "No RAP/LRP commitments are recorded. Confirm whether an approved plan and commitment register apply."
      : commitmentIssues
        ? metrics.commitmentsMissingControls + " open commitment(s) lack a responsible party or due date; " + metrics.overdueCommitments + " open commitment(s) are overdue."
        : "Open commitments have a responsible party and due date, with no overdue commitment recorded."
  ));

  const missingCompletionEvidence = metrics.completedCommitmentsMissingEvidence;
  checks.push(check(
    "completion-evidence", "Evidence assurance", "Completed commitment evidence",
    !metrics.completedCommitments ? "not_assessed" : missingCompletionEvidence ? "attention" : "pass",
    missingCompletionEvidence,
    !metrics.completedCommitments
      ? "No completed commitment is available for evidence review."
      : missingCompletionEvidence
        ? missingCompletionEvidence + " completed commitment(s) have neither an evidence reference nor a linked evidence file."
        : "Completed commitments have an evidence reference or a linked project evidence file."
  ));

  checks.push(check(
    "activity-history", "Evidence assurance", "Project activity history",
    !activity.length ? "not_assessed" : "pass",
    activity.length,
    !activity.length
      ? "No activity entries are available in the current snapshot. Confirm audit history after project operations begin."
      : activity.length + " activity event(s) are available in the current snapshot."
  ));

  const responsibilityFollowUps = responsibilities.filter(item => ["proposed", "referred", "on_hold"].includes(item.coordination_status));
  const overdueResponsibilities = responsibilities.filter(item => item.target_date && String(item.target_date).slice(0, 10) < metrics.asOf && item.coordination_status !== "completed");
  checks.push(check(
    "institutional-responsibilities", "Institutional coordination", "Institutional responsibility coverage",
    !responsibilities.length ? "not_assessed" : responsibilityFollowUps.length || overdueResponsibilities.length ? "review" : "pass",
    responsibilityFollowUps.length + overdueResponsibilities.length,
    !responsibilities.length
      ? "No institutional coordination responsibilities have been recorded. Confirm which organisations and units need to coordinate on this project."
      : responsibilityFollowUps.length || overdueResponsibilities.length
        ? responsibilityFollowUps.length + " responsibility item(s) remain proposed, referred or on hold; " + overdueResponsibilities.length + " item(s) are past their coordination target date."
        : responsibilities.length + " responsibility item(s) are recorded with no outstanding coordination status or overdue target date. Confirm the underlying mandate references with the issuing institutions."
  ));

  const attentionCount = checks.filter(item => item.status === "attention").length;
  const reviewCount = checks.filter(item => item.status === "review").length;
  const assessedCount = checks.filter(item => item.status === "pass" || item.status === "attention" || item.status === "review").length;
  const outcome = attentionCount
    ? "Attention required"
    : reviewCount
      ? "Review recommended"
      : assessedCount
        ? "No recorded exceptions"
        : "Insufficient records";

  return {
    generatedAsOf: metrics.asOf,
    outcome,
    attentionCount,
    reviewCount,
    notAssessedCount: checks.filter(item => item.status === "not_assessed").length,
    checks
  };
}

function shortId(value) {
  return value ? String(value).slice(0, 8) : "";
}

export function buildProjectAssuranceReport(bundle = {}, generatedAt = new Date()) {
  const project = bundle.project || {};
  const metrics = getProjectAssuranceMetrics(bundle, generatedAt);
  const readiness = getProjectReadinessChecks(bundle, generatedAt);
  const members = list(bundle.members);

  return {
    reportType: "LandDesk Project Assurance Snapshot",
    reportVersion: "1.1",
    generatedAt: generatedAt instanceof Date ? generatedAt.toISOString() : String(generatedAt),
    asOf: metrics.asOf,
    disclaimer: "Internal project-management snapshot only. Not a statutory approval, legal determination, title record, valuation, compensation decision or Government clearance.",
    project: {
      projectCode: project.project_code || "",
      name: project.name || "",
      sector: project.sector || "",
      proponent: project.proponent || "",
      implementationUnit: project.implementation_unit || "",
      districts: list(project.districts),
      communities: list(project.communities),
      startDate: project.start_date || "",
      targetEndDate: project.end_date || "",
      status: project.status || ""
    },
    metrics,
    readiness,
    records: {
      workItems: list(bundle.workItems).map(item => ({
        id: item.id, referenceCode: item.reference_code, workstream: item.workstream,
        title: item.title, description: item.description, priority: item.priority,
        status: item.status, assignedUser: shortId(item.assigned_to),
        dueDate: item.due_date || "", externalReference: item.external_reference || "",
        createdAt: item.created_at, updatedAt: item.updated_at
      })),
      sites: list(bundle.sites).map(item => ({
        id: item.id, siteCode: item.site_code, name: item.name, siteType: item.site_type,
        district: item.district, chiefdom: item.chiefdom, community: item.community,
        externalSiteReference: item.external_site_reference, externalMapReference: item.external_map_reference,
        status: item.status
      })),
      assetReferences: list(bundle.assets).map(item => ({
        id: item.id, assetReference: item.asset_reference, assetCategory: item.asset_category,
        impactType: item.impact_type, district: item.district, community: item.community,
        evidenceStatus: item.evidence_status, externalSurveyReference: item.external_survey_reference,
        externalValuationReference: item.external_valuation_reference,
        externalLandRecordReference: item.external_land_record_reference,
        followUpNote: item.follow_up_note
      })),
      consultations: list(bundle.consultations).map(item => ({
        id: item.id, eventType: item.event_type, eventDate: item.event_date,
        district: item.district, community: item.community, languagesUsed: list(item.languages_used),
        topic: item.topic, participantsTotal: Number(item.participants_total) || 0,
        followUpRequired: Boolean(item.follow_up_required), followUpSummary: item.follow_up_summary || "",
        externalReference: item.external_reference || ""
      })),
      commitments: list(bundle.commitments).map(item => ({
        id: item.id, planType: item.plan_type, commitmentCode: item.commitment_code,
        title: item.title, description: item.description, responsibleParty: item.responsible_party,
        milestone: item.milestone, dueDate: item.due_date || "", status: item.status,
        externalApprovalReference: item.external_approval_reference,
        evidenceReference: item.evidence_reference
      })),
      evidence: list(bundle.evidence).map(item => ({
        id: item.id, parentType: item.parent_type, parentId: item.parent_id,
        category: item.category, fileName: item.original_filename, mimeType: item.mime_type,
        fileSize: Number(item.file_size) || 0, notes: item.notes || "", createdAt: item.created_at
      })),
      institutionalResponsibilities: list(bundle.responsibilities).map(item => ({
        id: item.id,
        responsibilityArea: item.responsibility_area,
        responsibleInstitution: item.responsible_institution,
        responsibleUnit: item.responsible_unit || "",
        supportingInstitutions: list(item.supporting_institutions),
        coordinationOwnerRole: item.coordination_owner_role,
        responsibilitySummary: item.responsibility_summary,
        externalMandateReference: item.external_mandate_reference || "",
        targetDate: item.target_date || "",
        coordinationStatus: item.coordination_status,
        notes: item.notes || ""
      })),
      team: members.map(member => ({
        accountReference: shortId(member.user_id), role: member.role,
        memberName: member.full_name || ""
      })),
      activity: list(bundle.activity).map(item => ({
        recordType: item.record_type, action: item.action,
        summary: item.summary || "", createdAt: item.created_at
      }))
    }
  };
}

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function toProjectAssuranceCSV(report) {
  const rows = [[
    "Record type", "Reference", "Title / topic", "Status",
    "Responsible party / account", "Due or event date", "External / evidence reference",
    "Details", "Recorded at"
  ]];
  const project = report.project || {};
  rows.push(["Project", project.projectCode, project.name, project.status, project.proponent,
    project.targetEndDate, "", "Sector: " + project.sector + "; Districts: " + list(project.districts).join("; ") +
    "; Communities: " + list(project.communities).join("; "), report.generatedAt]);

  for (const item of list(report.records?.workItems)) {
    rows.push(["Work item", item.referenceCode, item.title, item.status, item.assignedUser,
      item.dueDate, item.externalReference, item.description, item.createdAt]);
  }
  for (const item of list(report.records?.sites)) {
    rows.push(["Project site", item.siteCode, item.name, item.status, "",
      "", item.externalSiteReference || item.externalMapReference,
      [item.district, item.chiefdom, item.community, item.siteType].filter(Boolean).join(" · "), ""]);
  }
  for (const item of list(report.records?.assetReferences)) {
    rows.push(["Asset reference", item.assetReference, item.impactType, item.evidenceStatus, "",
      "", [item.externalSurveyReference, item.externalValuationReference, item.externalLandRecordReference].filter(Boolean).join(" | "),
      [item.assetCategory, item.district, item.community, item.followUpNote].filter(Boolean).join(" · "), ""]);
  }
  for (const item of list(report.records?.consultations)) {
    rows.push(["Consultation", item.eventType, item.topic, item.followUpRequired ? "Follow-up required" : "Recorded", "",
      item.eventDate, item.externalReference,
      "Community: " + item.community + "; District: " + item.district + "; Aggregate participants: " + item.participantsTotal +
      "; Follow-up: " + item.followUpSummary, ""]);
  }
  for (const item of list(report.records?.commitments)) {
    rows.push(["RAP/LRP commitment", item.commitmentCode, item.title, item.status, item.responsibleParty,
      item.dueDate, [item.externalApprovalReference, item.evidenceReference].filter(Boolean).join(" | "),
      [item.planType, item.milestone, item.description].filter(Boolean).join(" · "), ""]);
  }
  for (const item of list(report.records?.evidence)) {
    rows.push(["Evidence file", item.fileName, item.category, "Stored", "",
      item.createdAt, item.parentType + ":" + item.parentId, item.notes, item.createdAt]);
  }
  for (const item of list(report.records?.institutionalResponsibilities)) {
    rows.push(["Institutional coordination", item.responsibilityArea, item.responsibilitySummary,
      item.coordinationStatus, item.responsibleInstitution + (item.responsibleUnit ? " · " + item.responsibleUnit : ""),
      item.targetDate, item.externalMandateReference,
      "Owner role: " + item.coordinationOwnerRole + "; Supporting institutions: " + list(item.supportingInstitutions).join("; ") + "; Notes: " + item.notes, ""]);
  }
  for (const item of list(report.records?.team)) {
    rows.push(["Team member", item.accountReference, item.memberName, item.role, item.accountReference, "", "", "", ""]);
  }
  for (const item of list(report.records?.activity)) {
    rows.push(["Activity", item.recordType, item.summary, item.action, "",
      item.createdAt, "", "", item.createdAt]);
  }
  for (const item of list(report.readiness?.checks)) {
    rows.push(["Readiness check", item.id, item.title, item.status, "",
      report.asOf, "", item.detail, report.generatedAt]);
  }

  return rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}
