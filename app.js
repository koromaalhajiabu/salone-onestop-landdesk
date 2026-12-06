const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const cfg = window.SALONE_CONFIG || {};
const connected = /^https:\/\/.+\.supabase\.co$/.test(cfg.supabaseUrl || "") && !!cfg.supabasePublishableKey && !String(cfg.supabasePublishableKey).includes("YOUR_");
let supabase = null;
let supabaseLoadError = null;
async function loadSupabaseClient() {
  if (!connected) return;
  try {
    const modulePromise = import("https://esm.sh/@supabase/supabase-js@2.120.0");
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("The secure sign-in library did not load in time. Check your internet connection or browser content settings, then refresh.")), 12000)
    );
    const { createClient } = await Promise.race([modulePromise, timeoutPromise]);
    supabase = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
  } catch (error) {
    supabaseLoadError = error;
    console.error("Supabase client failed to load:", error);
  }
}
const DEMO_KEY = "landdesk_demo_cases_v1";
const DEMO_AUDIT_KEY = "landdesk_demo_audit_v1";
let currentUser = null;
let isStaff = false;
let canReview = false;
let isPlatformSuperAdmin = false;
let isPrivilegedAccount = false;
let mfaFactors = [];
let mfaEnrollment = null;
let loginMfaFactorId = null;
let loginMfaChallengeId = null;
let platformWorkspaces = [];
let platformControlSnapshot = null;
let demoStaff = false;
let cases = [];
let services = [];
let orgId = null;
let workspaceMemberships = [];
let notificationRows = [];
let assignmentTeam = [];
let assignmentHistory = [];
let authMode = "signin";
let forceAuthScreen = false;
let selectedCase = null;
const pilotAcceptanceScenarios = Object.freeze([
  {key:"applicant-isolation",title:"Applicant record isolation",roles:"Applicant A and Applicant B",group:"Applicant access",expected:"Applicant A can list and open A’s own fictional case. Applicant B cannot see that case in the list and cannot read it by its known record ID.",steps:"Create one fictional case while signed in as Applicant A. Sign out, sign in as Applicant B, then check the normal case list and a direct record lookup using A’s test record ID."},
  {key:"document-isolation",title:"Private document and signed-link isolation",roles:"Applicant A and Applicant B",group:"Document access",expected:"Applicant B cannot read Applicant A’s document metadata, download A’s private Storage object or obtain a valid signed URL for A’s file.",steps:"Upload a harmless dummy PDF to Applicant A’s fictional case. Test metadata access and a fresh signed-URL request from Applicant B. Do not use real identity or land documents."},
  {key:"unassigned-staff",title:"Unassigned staff access is denied",roles:"Unassigned Officer or Reviewer",group:"Staff permissions",expected:"A staff account that is not assigned to the fictional case cannot read the work item or perform project review actions.",steps:"Keep the staff test account outside the case assignment. Attempt to open the known test case and perform an allowed review action."},
  {key:"assigned-officer",title:"Assigned Officer access works within scope",roles:"Assigned Officer",group:"Staff permissions",expected:"An Officer assigned to a case can access only the permitted assigned case and can perform the permitted review workflow actions.",steps:"Assign a fictional case to the Officer test account. Confirm the assigned case is visible and a permitted review action works. Also check that another unassigned case remains unavailable."},
  {key:"auditor-read-only",title:"Auditor is read-only",roles:"Auditor",group:"Read-only controls",expected:"An Auditor can read permitted workspace records and audit history but cannot update case status, upload or review documents, assign cases or record decisions.",steps:"Sign in as the Auditor test account. Verify permitted read views, then attempt each prohibited write operation and confirm it is denied."},
  {key:"supervisor-separation",title:"Supervisor approval separation of duties",roles:"Officer/Reviewer and Owner/Admin",group:"Approval controls",expected:"The user who submitted a recommendation cannot record the decision on that same recommendation. A distinct authorized Owner/Admin can record the decision.",steps:"Submit a recommendation as an Officer or Reviewer. Try to decide it using the same account, then use a separate Owner/Admin account to record the decision."},
  {key:"platform-admin-boundary",title:"Platform Super Admin cannot read applicant case content by role alone",roles:"Platform Super Admin without workspace membership",group:"Platform boundary",expected:"A Platform Super Admin who has no membership in the tested workspace cannot read applicant case contents solely because of platform-level status.",steps:"Use a platform admin test account that is not a workspace member. Attempt to read a fictional case and its document metadata by known IDs. Do not alter membership during the test."},
  {key:"notification-ownership",title:"Notification ownership",roles:"Applicant A and Applicant B",group:"Applicant access",expected:"Each applicant sees and can mark as read only notifications addressed to that same authenticated user.",steps:"Generate one test notification for each applicant. Confirm neither account can list, open or mark the other account’s notification as read."},
  {key:"session-lifecycle",title:"Session and signed-link lifecycle",roles:"Applicant and workspace administrator",group:"Session security",expected:"Logout removes access to protected views; expired signed document links stop working; revoked workspace membership no longer grants workspace access after the session is refreshed.",steps:"Test sign-out, expiry of a short-lived signed URL and membership revocation. Refresh authentication after revocation before checking access."},
  {key:"workspace-isolation",title:"Workspace boundary isolation",roles:"Owner/Admin in Workspace A and Workspace B",group:"Workspace access",expected:"A workspace Owner/Admin can access evidence and business records only for workspaces where that account has an authorized membership, apart from expressly permitted platform administration.",steps:"Use two fictional workspaces and separate role accounts. Try reading a case and acceptance evidence from the other workspace using its known IDs."},
  {key:"project-manager-scope",title:"Project Manager operational permissions",roles:"Project Manager and Workspace Owner/Admin",group:"LandDesk project roles",expected:"A Project Manager can manage project work items, sites, asset references, consultation records, RAP/LRP commitments and permitted project evidence. Project-team membership remains controlled by the workspace Owner/Admin in the application.",steps:"Use a separate Project Manager account. Test each allowed write in a synthetic project, then confirm the team-management controls remain unavailable. Verify an Owner/Admin can manage project membership."},
  {key:"resettlement-lead-scope",title:"Resettlement Lead permissions",roles:"Resettlement Lead",group:"LandDesk project roles",expected:"A Resettlement Lead can manage project work, sites, asset references, consultation records, RAP/LRP commitments and permitted evidence, but cannot manage project membership.",steps:"Sign in as a Resettlement Lead on a synthetic project. Test one create/update action in each permitted area and attempt a prohibited team-membership change."},
  {key:"social-safeguards-scope",title:"Social Safeguards Officer permissions",roles:"Social Safeguards Officer",group:"LandDesk project roles",expected:"A Social Safeguards Officer can manage project work, sites, asset references, consultation records, RAP/LRP commitments and permitted evidence, but cannot manage project membership.",steps:"Sign in as a Social Safeguards Officer. Test one permitted action in each area and verify team-management controls are unavailable."},
  {key:"community-liaison-scope",title:"Community Liaison permission boundaries",roles:"Community Liaison",group:"LandDesk project roles",expected:"A Community Liaison can manage work items, asset references, consultation records and permitted evidence, but cannot update project sites or RAP/LRP commitments.",steps:"Sign in as a Community Liaison. Confirm work, asset and consultation actions are available, then attempt site and commitment changes and confirm they are denied."},
  {key:"document-controller-scope",title:"Document Controller evidence-only permissions",roles:"Document Controller",group:"LandDesk project roles",expected:"A Document Controller can upload permitted project evidence but cannot create or update work items, sites, asset references, consultation records or RAP/LRP commitments.",steps:"Sign in as a Document Controller. Upload a harmless synthetic evidence file and attempt each prohibited operational write."},
  {key:"project-auditor-read-only",title:"LandDesk Project Auditor is read-only",roles:"Project Auditor",group:"LandDesk project roles",expected:"A Project Auditor can view project records and activity history but cannot create, update or delete project records, upload evidence or change team membership.",steps:"Sign in as a project Auditor. Verify the project is readable, then attempt work, site, asset, consultation, commitment, evidence and membership writes."},
  {key:"project-cross-project-isolation",title:"LandDesk project-to-project isolation",roles:"Member of Project A; no membership in Project B",group:"LandDesk project roles",expected:"A user authorised for Project A cannot list, read, update or download Project B records or evidence by using a known ID or storage path.",steps:"Create two synthetic projects. Sign in as a member of Project A only. Attempt direct queries and file access for Project B using known synthetic IDs."},
  {key:"project-owner-admin-controls",title:"Workspace Owner/Admin project controls",roles:"Workspace Owner or Administrator",group:"LandDesk project roles",expected:"An authorised workspace Owner/Admin can register projects and manage project membership, while project decisions remain subject to statutory authority boundaries.",steps:"Sign in as a separate Owner/Admin account. Create a synthetic project, add and remove an existing workspace member, then verify all changes appear in the activity history."},
  {key:"institutional-responsibility-scope",title:"Institutional responsibility role boundaries",roles:"Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and Auditor",group:"Institutional coordination",expected:"Project Managers, Resettlement Leads and Social Safeguards Officers can create and update the responsibility register. Other project roles can read only, and users outside the project cannot see its responsibility records.",steps:"Use separate fictional accounts for each role. Record a synthetic coordination responsibility as each authorised role, then attempt insert/update as Community Liaison, Document Controller and Auditor. Confirm cross-project users cannot query the record. Do not infer institutional mandates; use a synthetic source reference."},
  {key:"portfolio-project-scope",title:"Executive portfolio respects project membership",roles:"Project A member and separate Project B member",group:"Portfolio access isolation",expected:"The portfolio includes only projects and summary rows visible to the current account. A project member cannot see another project’s name, counts or export rows by using a known project ID.",steps:"Create two synthetic projects in one test workspace and assign one account to Project A only. Sign in as that account. Check the portfolio table, CSV and printable report; confirm Project B is absent. Then sign in as the second account and verify only its permitted project rows appear."},
  {key:"responsibility-global-mode-guard",title:"Institutional responsibility register respects platform modes",roles:"Ordinary project member and Platform Super Admin",group:"Global platform controls",expected:"Read-only mode permits authorised reads but blocks responsibility inserts and updates. Frozen mode blocks ordinary reads and writes. Restoring Active mode restores only pre-existing role permissions.",steps:"Use the approved maintenance window and an isolated synthetic project. With a separate ordinary account, test read and write attempts in Read-only, then read/write attempts in Frozen. Restore Active as the Platform Super Admin and confirm normal project role controls. Never perform this test on live operational data."},
  {key:"project-evidence-isolation",title:"Project evidence object and metadata isolation",roles:"Project A member; no membership in Project B",group:"Project evidence security",expected:"A user who is a member of Project A cannot list, read metadata for or download Project B evidence by using a known evidence ID or Storage object path.",steps:"Create harmless PDF evidence in two synthetic projects. Sign in as the Project A-only member. Attempt metadata lookup and object download for Project B using its known IDs and path. Confirm no object content or signed URL is returned."},
  {key:"backup-restore-drill",title:"Database and private-file backup restore drill",roles:"Platform administrator and recovery operator",group:"Recovery readiness",expected:"A database export and separate private Storage export are restored into an isolated environment; record counts, object checksums, access controls, recovery time and the data owner's sign-off are verified.",steps:"Follow the backup and recovery runbook. Restore the database and both private evidence buckets into an isolated project. Verify representative records, object checksums, access policies and signed-link behavior. Record actual recovery time, data-loss window and an evidence reference. Never use production personal or land-title records."},
  {key:"deployment-smoke-test",title:"Release validation and deployed-site smoke test",roles:"Platform administrator / release operator",group:"Deployment assurance",expected:"The frontend validation workflow and GitHub Pages deployment both complete successfully for the same release, and the deployed app loads, authenticates and opens the protected Developer Panel without console errors.",steps:"Check the latest frontend validation and Pages deployment workflows. Confirm they reference the same commit. Open the deployed URL in a clean browser session, sign in, inspect the Developer Panel and readiness centre, and record the deployed commit and test evidence reference."}

]);
let pilotAcceptanceRows = [];
let pilotAcceptanceOrganizationId = null;
let readinessOrganizationId = null;
let projectOperations = null;
let projectOperationsLoadError = null;

async function loadProjectOperations() {
  if (projectOperations) return projectOperations;
  try {
    const moduleUrl = "./project-operations.js";
    const { createProjectOperations } = await import(moduleUrl);
    projectOperations = createProjectOperations({getSupabase:()=>supabase,getUser:()=>currentUser,getOrgId:()=>orgId,canManage:()=>canManageWorkspaceOperations()});
    projectOperations.bind();
    return projectOperations;
  } catch (error) {
    projectOperationsLoadError = error;
    console.error("Project workspace module failed to load:", error);
    const message = $("#project-ops-message");
    if (message) {
      const reason = error instanceof Error && error.message ? error.message : "Unknown module loading error";
      message.textContent = "Project workspace failed to initialise: " + reason + ". Sign-in remains available. Refresh the page after the repair is deployed.";
      message.classList.add("is-error");
    }
    return null;
  }
}

const demoCases = [
  {id:"demo-1",reference_code:"LD-2026-00421",client_name:"Project Liaison A",client_phone:"+232 00 000 001",service_type:"Affected-asset and impact verification",priority:"Normal",district:"Western Area Urban",chiefdom:"Western Area",locality:"Wilberforce",parcel_reference:"DEMO-PROJECT-WORK-018",details:"Project team requests a review of an affected-asset reference and confirmation of outstanding evidence. Fictional training record.",documents:{identity:false,plan:true,deed:false,receipt:true},status:"Under review",created_at:"2026-12-02T09:30:00Z",updated_at:"2026-12-03T11:15:00Z",review_note:"Check whether the external survey or asset reference is recorded before routing."},
  {id:"demo-2",reference_code:"LD-2026-00420",client_name:"Project Liaison B",client_phone:"+232 00 000 002",service_type:"Affected-person case follow-up",priority:"High",district:"Bo",chiefdom:"Kakua",locality:"New London",parcel_reference:"DEMO-PAP-064",details:"Project team requests follow-up on a pseudonymous affected-person reference. No real personal details are included. Fictional training record.",documents:{identity:true,plan:true,deed:true,receipt:false},status:"In progress",created_at:"2026-12-01T13:10:00Z",updated_at:"2026-12-03T08:20:00Z",review_note:"Check the authorised project reference and outstanding follow-up action."},
  {id:"demo-3",reference_code:"LD-2026-00419",client_name:"Project Liaison C",client_phone:"+232 00 000 003",service_type:"RAP and livelihood-restoration action tracking",priority:"Normal",district:"Bombali",chiefdom:"Makari Gbanti",locality:"Makeni",parcel_reference:"DEMO-RAP-006",details:"Project team requests an update against a fictional RAP/LRP action reference. This record does not establish an entitlement or payment. Fictional training record.",documents:{identity:true,plan:false,deed:true,receipt:true},status:"Waiting for documents",created_at:"2026-11-30T10:00:00Z",updated_at:"2026-12-02T15:05:00Z",review_note:"Awaiting the external approval or evidence reference."}
];

function readStore(key, fallback) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } }
function saveDemo() { localStorage.setItem(DEMO_KEY, JSON.stringify(cases)); localStorage.setItem(DEMO_AUDIT_KEY, JSON.stringify(audit)); }
let audit = readStore(DEMO_AUDIT_KEY, [
  {id:"a1",reference_code:"LD-2026-00421",action:"Case moved to Under review",actor:"Demo Officer",at:"2026-12-03T11:15:00Z"},
  {id:"a2",reference_code:"LD-2026-00420",action:"Case assigned for review",actor:"Demo Supervisor",at:"2026-12-03T08:20:00Z"},
  {id:"a3",reference_code:"LD-2026-00419",action:"Additional document requested",actor:"Demo Officer",at:"2026-12-02T15:05:00Z"}
]);

function formatDate(value) { return new Date(value).toLocaleString("en-SL", {dateStyle:"medium", timeStyle:"short"}); }
function statusClass(status) { return String(status || "").toLowerCase().replaceAll(" ", "-"); }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;", "'":"&#39;"}[ch])); }
function makeReference() { return `LD-${new Date().getFullYear()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`; }
function setMessage(selector, text, isError=false) { const el=$(selector); if (!el) return; el.textContent=text; el.classList.toggle("is-error", !!isError); }

function hasWorkspaceRole(organizationId, roles) {
  return workspaceMemberships.some(member => member.organization_id === organizationId && roles.includes(member.role));
}
function canUploadDocumentsForCase(item) {
  return !!currentUser && !!item && (item.applicant_user_id === currentUser.id ||
    hasWorkspaceRole(item.organization_id, ["owner","admin","officer","reviewer"]));
}
function canReviewDocumentsForCase(item) {
  return !!currentUser && !!item && hasWorkspaceRole(item.organization_id, ["owner","admin","officer","reviewer"]);
}
function canManageWorkspaceOperations() {
  return workspaceMemberships.some(member => ["owner","admin"].includes(member.role));
}

function updateChrome() {
  $("#mode-pill").textContent = connected ? "CONNECTED WORKSPACE" : "DEMO MODE";
  $("#connection-state").innerHTML = connected ? "<i class='is-connected'></i> Supabase connected" : "<i></i> Local demo";
  $("#demo-notice").classList.toggle("hidden", connected);
  $("#auth-button").textContent = currentUser ? "Sign out" : "Sign in";
  $("#profile-button").textContent = currentUser ? (currentUser.email || "U").slice(0,2).toUpperCase() : "KL";
  $("#demo-staff-controls").classList.toggle("hidden", connected);
  $("#platform-admin-nav").classList.toggle("hidden", !isPlatformSuperAdmin);
  $("#readiness-centre-nav").classList.toggle("hidden", !isPlatformSuperAdmin);
  $("#security-mfa-nav").classList.toggle("hidden", !isPrivilegedAccount);
  $("#pilot-acceptance-nav").classList.toggle("hidden", !canAccessPilotAcceptanceCentre());
  $("#backup-recovery-nav").classList.toggle("hidden", !canManageWorkspaceOperations());
  $("#case-assignments-nav").classList.add("hidden");
  $("#project-operations-nav").classList.toggle("hidden", !isStaff);
}
function syncAuthGate() {
  const authenticated = Boolean(currentUser) && !forceAuthScreen;
  $("#auth-gate").hidden = authenticated;
  $("#app-shell").hidden = !authenticated;
  $("#skip-link").href = authenticated ? "#app-main" : "#auth-title";
}

function showView(view) {
  const retiredGenericViews = ["new-case","my-cases","documents","notifications","case-assignments","approval-queue","officer-desk","audit","management-dashboard"];
  if (retiredGenericViews.includes(view)) {
    showView(isStaff ? "project-operations" : "overview");
    return;
  }
  $$(".view").forEach(section => section.classList.toggle("active", section.id === `view-${view}`));
  $$(".nav-btn").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  if (view === "platform-admin" && !isPlatformSuperAdmin) { showView("overview"); return; }
  if (view === "readiness-centre" && !isPlatformSuperAdmin) { showView("overview"); return; }
  if (view === "security-mfa" && !isPrivilegedAccount) { showView("overview"); return; }
  if (view === "pilot-acceptance" && !canAccessPilotAcceptanceCentre()) { showView("overview"); return; }
  if (view === "backup-recovery" && !canManageWorkspaceOperations()) { showView("overview"); return; }
  if (view === "case-assignments" && !canManageWorkspaceOperations()) { showView("overview"); return; }
  if (view === "project-operations" && !isStaff) { showView("overview"); return; }
  const label = ({"security-mfa":"Security & MFA","project-operations":"Project assurance",overview:"Overview","new-case":"Register work item","my-cases":"Project work items","documents":"Document centre","notifications":"Notifications","backup-recovery":"Backup & recovery","pilot-acceptance":"Pilot acceptance & testing","case-assignments":"Work assignments","officer-desk":"Project review",audit:"Audit trail","platform-admin":"Platform administration","readiness-centre":"Security & pilot readiness"})[view] || "Overview";
  $("#crumb-label").textContent=label;
  $("#page-title").textContent=({overview:"Project delivery assurance","new-case":"Register a project work item","my-cases":"Project work register","documents":"Secure supporting documents","notifications":"Your notifications","backup-recovery":"Backup & recovery readiness","case-assignments":"Assignment and deadline control","management-dashboard":"Project operations dashboard","project-operations":"Project assurance workspace","approval-queue":"Approval & decisions","officer-desk":"Project review desk","pilot-acceptance":"Pilot acceptance and testing centre","security-mfa":"Account security and MFA",audit:"Accountability and audit trail","readiness-centre":"Security and pilot readiness"})[view] || label;
  if (view === "my-cases") renderCaseTable();
  if (view === "documents") loadDocumentCentre();
  if (view === "notifications") loadNotifications();
  if (view === "officer-desk") renderOfficerDesk();
  if (view === "audit") renderAudit();
  if (view === "backup-recovery") renderBackupReadiness();
  if (view === "case-assignments") loadCaseAssignments();
  if (view === "project-operations") {
    if (projectOperations) projectOperations.load();
    else void loadProjectOperations().then(module => module?.load());
  }
  if (view === "approval-queue") loadApprovalQueue();
  if (view === "platform-admin") loadPlatformWorkspaceMembers();
  if (view === "readiness-centre") loadLandDeskReadinessCentre();
  if (view === "pilot-acceptance") loadPilotAcceptanceCentre();
  if (view === "security-mfa") loadMfaSettings();
  window.scrollTo({top:0,behavior:"smooth"});
}

function caseCard(item) {
  return `<article class="case-row"><div class="case-primary"><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.client_name)}</strong><small>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</small>${item.due_at?`<small class="target-estimate">Target review: ${escapeHtml(formatDate(item.due_at))} (estimate)</small>`:""}</div><div class="case-meta"><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span><small class="muted">${formatDate(item.updated_at)}</small></div><button class="case-open-button" type="button" data-case-id="${escapeHtml(item.id)}">Open work item</button></article>`;
}
function renderOverview() {
  // The overview is now a static project-operations landing page.
  // Project-specific metrics are rendered in the selected project's workspace.
  return;
}
function renderCaseTable() {
  const query=$("#case-search").value.trim().toLowerCase(); const filter=$("#status-filter").value;
  const list=cases.filter(item=>(!filter||item.status===filter) && (!query||[item.reference_code,item.client_name,item.district,item.locality,item.parcel_reference,item.service_type].join(" ").toLowerCase().includes(query)));
  $("#case-table").innerHTML=list.length ? list.map(item=>`<tr><td class="ref">${escapeHtml(item.reference_code)}</td><td><strong>${escapeHtml(item.client_name)}</strong><br><span class="muted">${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</span></td><td>${escapeHtml(item.service_type)}</td><td><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></td><td>${formatDate(item.updated_at)}${item.due_at?`<br><small class="target-estimate">Target: ${escapeHtml(formatDate(item.due_at))}</small>`:""}</td><td><button class="table-action" type="button" data-case-id="${escapeHtml(item.id)}">Open / documents</button></td></tr>`).join("") : `<tr><td colspan="6" class="empty-row"><strong>No project work items found.</strong><br>Register a fictional work item before testing evidence uploads.<br><button class="button button-primary" type="button" data-goto="new-case">Create first test case</button></td></tr>`;
}
function renderOfficerDesk() {
  const allowed=connected ? isStaff : demoStaff;
  if (!allowed) { $("#officer-content").innerHTML=`<div class="empty-state">This account does not have an authorised project-team role in the connected workspace. In the demo, enable the demo review view above.</div>`; return; }
  const statuses=["Submitted","Under review","In progress","Waiting for documents","Completed","Declined"];
  const isManager=canManageWorkspaceOperations();
  const isAuditor=workspaceMemberships.some(member=>member.role==="auditor");
  const queue=connected && !isManager && !isAuditor ? cases.filter(item=>item.assigned_user_id===currentUser?.id) : cases;
  $("#officer-content").innerHTML=`<div class="panel-heading"><div><h3>${isManager?"Workspace review queue":isAuditor?"Audit review queue":"My assigned cases"}</h3><p>${canReview ? "Authorised staff can update the workflow status." : "Auditor access is read-only."} ${!isManager&&!isAuditor?"Only cases assigned to your account appear here.":""}</p></div><span class="status under-review">${queue.length} files</span></div>`+(queue.length?queue.map(item=>`<div class="officer-row"><div><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.client_name)}</strong><small>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}</small><small>${item.due_at?"Target: "+escapeHtml(formatDate(item.due_at)):"No target deadline set"}</small></div><div><small>Current status</small><br><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></div>${canReview ? `<select aria-label="New status for ${escapeHtml(item.reference_code)}" data-status-id="${escapeHtml(item.id)}">${statuses.map(s=>`<option ${s===item.status?"selected":""}>${s}</option>`).join("")}</select><button class="table-action" data-save-status="${escapeHtml(item.id)}">Save</button>` : `<span class="muted">Read only</span><span></span>`}</div>`).join(""):`<div class="empty-state">${isManager||isAuditor?"No project work items are in the review queue.":"No project work items are assigned to your account. Ask a workspace Administrator to assign an item to you."}</div>`);
}

function dateTimeLocalValue(value){
  if(!value)return "";
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return "";
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function isActiveCase(item){return !["Completed","Declined"].includes(item.status);}
function deadlineState(item){
  if(!item.due_at||!isActiveCase(item))return "No deadline";
  const diff=new Date(item.due_at).getTime()-Date.now();
  return diff<0?"Overdue":diff<=24*60*60*1000?"Due within 24 hours":"On track";
}
function renderCaseAssignments(){
  const host=$("#assignments-list");
  if(!host)return;
  const orgCases=cases.filter(item=>item.organization_id===orgId);
  const active=orgCases.filter(isActiveCase);
  const unassigned=active.filter(item=>!item.assigned_user_id);
  const overdue=active.filter(item=>deadlineState(item)==="Overdue");
  const upcoming=active.filter(item=>deadlineState(item)==="Due within 24 hours");
  const workload=assignmentTeam.map(member=>({member,count:active.filter(item=>item.assigned_user_id===member.user_id).length}));
  const summary=`<div class="assignment-metrics">
    <article><span>Active cases</span><strong>${active.length}</strong><small>Open administrative work</small></article>
    <article><span>Unassigned</span><strong>${unassigned.length}</strong><small>Awaiting an Officer or Reviewer</small></article>
    <article><span>Due within 24 hours</span><strong>${upcoming.length}</strong><small>Target dates approaching</small></article>
    <article><span>Overdue</span><strong>${overdue.length}</strong><small>Past target date</small></article>
  </div>`;
  const rosterNotice=assignmentTeam.length?`<p class="assignment-roster-note">${assignmentTeam.length} eligible Officer/Reviewer account(s) are available for assignment.</p>`:`<div class="notice warning"><strong>No eligible Officers or Reviewers have been added.</strong><p>Add verified staff accounts and assign them the Officer or Reviewer workspace role in Platform Control before assigning cases.</p>${isPlatformSuperAdmin?'<button class="button button-outline" type="button" data-goto="platform-admin">Open Platform Control</button>':""}</div>`;
  const cards=active.length?active.map(item=>{
    const current=assignmentTeam.find(member=>member.user_id===item.assigned_user_id);
    const state=deadlineState(item);
    return `<article class="assignment-case-card">
      <div class="assignment-case-heading">
        <div><span class="eyebrow">${escapeHtml(item.reference_code)}</span><h3>${escapeHtml(item.client_name)}</h3><p>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</p></div>
        <span class="assignment-state ${state==="Overdue"?"overdue":state==="Due within 24 hours"?"due-soon":""}">${state}</span>
      </div>
      <div class="assignment-case-meta"><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span><span>${current?"Assigned to "+escapeHtml(current.display_name):item.assigned_user_id?"Assigned account is not in the current eligible roster":"Unassigned"}</span><span>${item.due_at?"Target: "+escapeHtml(formatDate(item.due_at)):"No target deadline"}</span></div>
      <form class="assignment-form" data-assignment-form data-application-id="${escapeHtml(item.id)}">
        <label>Assign to
          <select name="assignee" ${assignmentTeam.length?"":"disabled"} required>
            <option value="">Choose an Officer or Reviewer</option>
            ${assignmentTeam.map(member=>`<option value="${escapeHtml(member.user_id)}" ${member.user_id===item.assigned_user_id?"selected":""}>${escapeHtml(member.display_name)} · ${escapeHtml(member.role)}</option>`).join("")}
          </select>
        </label>
        <label>Target deadline
          <input name="due_at" type="datetime-local" min="${dateTimeLocalValue(new Date(Date.now()+60*60*1000).toISOString())}" value="${dateTimeLocalValue(item.due_at)}">
        </label>
        <label class="assignment-note-field">Internal assignment note
          <input name="note" type="text" maxlength="1000" placeholder="Optional internal instruction (not shown to applicants)">
        </label>
        <button class="button button-primary" type="submit" ${assignmentTeam.length?"":"disabled"}>Save assignment</button>
        <p class="assignment-form-message" role="status"></p>
      </form>
    </article>`;
  }).join(""):'<div class="empty-state">There are no active cases to assign. New applications will appear here.</div>';
  const workloadTable=workload.length?`<div class="panel assignment-workload"><div class="panel-heading"><div><h3>Officer workload</h3><p>Open cases currently assigned to each eligible staff member.</p></div></div><div class="table-wrap"><table><thead><tr><th>Staff member</th><th>Role</th><th>Active cases</th></tr></thead><tbody>${workload.map(row=>`<tr><td>${escapeHtml(row.member.display_name)}</td><td>${escapeHtml(row.member.role)}</td><td><strong>${row.count}</strong></td></tr>`).join("")}</tbody></table></div></div>`:'';
  const historyMarkup=assignmentHistory.length?`<div class="panel assignment-history"><div class="panel-heading"><div><h3>Recent assignment history</h3><p>Restricted to workspace Owners, Administrators and Auditors.</p></div></div><div class="table-wrap"><table><thead><tr><th>Case</th><th>Assigned to</th><th>Changed by</th><th>Target date</th><th>Recorded</th></tr></thead><tbody>${assignmentHistory.map(row=>{const related=orgCases.find(item=>item.id===row.application_id);return `<tr><td>${escapeHtml(related?.reference_code||"Case")}</td><td>${escapeHtml(row.assigned_to_name||"Unassigned")}${row.assigned_to_email?`<br><small class="muted">${escapeHtml(row.assigned_to_email)}</small>`:""}</td><td>${escapeHtml(row.assigned_by_name)}</td><td>${row.due_at?escapeHtml(formatDate(row.due_at)):"—"}</td><td>${escapeHtml(formatDate(row.created_at))}${row.assignment_note?`<br><small class="muted">${escapeHtml(row.assignment_note)}</small>`:""}</td></tr>`}).join("")}</tbody></table></div></div>`:'<div class="panel assignment-history"><div class="empty-state">No assignment changes have been recorded yet.</div></div>';
  host.innerHTML=summary+rosterNotice+workloadTable+`<div class="assignment-case-list">${cards}</div>`+historyMarkup;
}
async function loadCaseAssignments(){
  const host=$("#assignments-list");
  if(!host)return;
  if(!connected||!supabase||!canManageWorkspaceOperations()||!orgId){
    host.innerHTML='<div class="empty-state">Sign in with a workspace Owner or Administrator account to manage assignments.</div>';
    return;
  }
  host.innerHTML='<div class="empty-state">Loading assignments, staff roster and workload…</div>';
  const [teamResult,historyResult]=await Promise.all([
    supabase.rpc("workspace_list_case_assignees",{p_organization_id:orgId}),
    supabase.from("application_assignment_history").select("id,application_id,assigned_to_name,assigned_to_email,assigned_by_name,due_at,assignment_note,created_at").eq("organization_id",orgId).order("created_at",{ascending:false}).limit(75)
  ]);
  if(teamResult.error){
    console.error("Assignment roster:",teamResult.error.message);
    host.innerHTML='<div class="empty-state">The eligible staff roster could not be loaded. Verify the workspace permissions and database migration.</div>';
    return;
  }
  assignmentHistory=historyResult.error?[]:(historyResult.data||[]);
  if(historyResult.error)console.error("Assignment history:",historyResult.error.message);
  assignmentTeam=teamResult.data||[];
  renderCaseAssignments();
}
async function handleAssignmentSubmit(event){
  const form=event.target.closest("[data-assignment-form]");
  if(!form)return;
  event.preventDefault();
  const button=form.querySelector('button[type="submit"]');
  const message=form.querySelector(".assignment-form-message");
  const assignee=form.elements.assignee.value||null;
  const rawDue=form.elements.due_at.value;
  let dueAt=null;
  if(rawDue){
    const parsed=new Date(rawDue);
    if(Number.isNaN(parsed.getTime())||parsed.getTime()<=Date.now()){
      message.textContent="Choose a future target deadline.";
      message.classList.add("error");
      return;
    }
    dueAt=parsed.toISOString();
  }
  if(!assignee&&dueAt){
    message.textContent="Select an Officer or Reviewer before setting a deadline.";
    message.classList.add("error");
    return;
  }
  button.disabled=true;
  message.classList.remove("error");
  message.textContent="Saving assignment…";
  try{
    const {error}=await supabase.rpc("assign_application",{
      p_application_id:form.dataset.applicationId,
      p_assigned_to_user_id:assignee,
      p_due_at:dueAt,
      p_assignment_note:form.elements.note.value.trim()
    });
    if(error)throw error;
    await loadConnectedData();
    await loadCaseAssignments();
  }catch(error){
    message.textContent=error?.message||"The assignment could not be saved.";
    message.classList.add("error");
  }finally{
    button.disabled=false;
  }
}

async function loadApprovalQueue(){
 const host=$("#approval-queue-content"); if(!host)return;
 if(!connected||!supabase||!currentUser){host.innerHTML='<div class="empty-state">Sign in to view approval records.</div>';return;}
 host.innerHTML='<div class="empty-state">Loading approval queue…</div>';
 const {data:recommendations,error:rErr}=await supabase.from("application_recommendations").select("id,application_id,recommendation,rationale,conditions,recommended_by,created_at,applications(reference_code,client_name,service_name,status)").order("created_at",{ascending:false}).limit(100);
 const {data:decisions,error:dErr}=await supabase.from("application_decisions").select("id,application_id,decision,decision_reference,decision_title,decision_body,conditions,approved_by_name,approved_at,applications(reference_code,client_name,service_name)").order("approved_at",{ascending:false}).limit(100);
 if(rErr||dErr){console.error("Approval queue:",rErr||dErr);host.innerHTML='<div class="empty-state">Approval records could not be loaded. Check workspace access and database policies.</div>';return;}
 const recs=recommendations||[], decs=decisions||[];
 const pending=recs.filter(r=>!decs.some(d=>d.application_id===r.application_id));
 const recMarkup=pending.length?pending.map(r=>{
  const app=r.applications||{};
  return `<article class="approval-card"><div class="approval-card-head"><div><span class="eyebrow">${escapeHtml(app.reference_code||"Case")}</span><h3>${escapeHtml(app.client_name||"Applicant")}</h3><p>${escapeHtml(app.service_name||"Project work item")}</p></div><span class="status under-review">Awaiting decision</span></div>
  <p><strong>Recommendation:</strong> ${escapeHtml(r.recommendation.replaceAll("_"," "))}</p><p><strong>Rationale:</strong> ${escapeHtml(r.rationale)}</p>${r.conditions?`<p><strong>Proposed conditions:</strong> ${escapeHtml(r.conditions)}</p>`:""}
  <small>Submitted ${escapeHtml(formatDate(r.created_at))}</small>
  ${canManageWorkspaceOperations()&&r.recommended_by!==currentUser.id?`<form class="decision-form" data-decision-form data-recommendation-id="${escapeHtml(r.id)}" data-application-id="${escapeHtml(r.application_id)}">
   <label>Supervisor decision<select name="decision" required><option value="approved">Approve recommendation</option><option value="declined">Decline request</option><option value="returned_for_review">Return for further review</option><option value="information_required">Request additional information</option></select></label>
   <label>Decision title<input name="title" required maxlength="180" value="Administrative case decision"></label>
   <label>Reason / decision text<textarea name="body" required minlength="20" maxlength="4000" placeholder="Record the reason, scope and next administrative step."></textarea></label>
   <label>Conditions / next steps<textarea name="conditions" maxlength="4000"></textarea></label>
   <button class="button button-primary" type="submit">Record supervisor decision</button><p class="decision-form-message" role="status"></p>
  </form>`:`<p class="muted">A different workspace Owner or Administrator must record the decision. The recommending account cannot approve its own recommendation.</p>`}</article>`;
 }).join(""):'<div class="empty-state">There are no recommendations awaiting a supervisor decision.</div>';
 const decisionMarkup=decs.length?decs.map(d=>`<article class="approval-card"><div class="approval-card-head"><div><span class="eyebrow">${escapeHtml(d.decision_reference)}</span><h3>${escapeHtml(d.decision_title)}</h3><p>${escapeHtml(d.applications?.reference_code||"Case")} · ${escapeHtml(d.applications?.client_name||"Applicant")}</p></div><span class="status ${d.decision==="approved"?"completed":d.decision==="declined"?"declined":"under-review"}">${escapeHtml(d.decision.replaceAll("_"," "))}</span></div><p>${escapeHtml(d.decision_body)}</p>${d.conditions?`<p><strong>Conditions / next steps:</strong> ${escapeHtml(d.conditions)}</p>`:""}<small>Recorded by ${escapeHtml(d.approved_by_name)} · ${escapeHtml(formatDate(d.approved_at))}</small><button class="button button-outline" type="button" data-print-decision="${escapeHtml(d.id)}">Print / Save decision letter as PDF</button></article>`).join(""):'<div class="empty-state">No decisions have been recorded.</div>';
 host.innerHTML=`<div class="panel-heading"><div><h3>Awaiting supervisor decision</h3><p>${pending.length} recommendation(s) awaiting action.</p></div></div><div class="approval-list">${recMarkup}</div><div class="panel-heading approval-section-heading"><div><h3>Recorded decisions</h3><p>Decision history is retained for audit and applicant access.</p></div></div><div class="approval-list">${decisionMarkup}</div>`;
}
async function handleDecisionSubmit(event){
 const form=event.target.closest("[data-decision-form]");if(!form)return;
 event.preventDefault();const button=form.querySelector('button[type="submit"]'),msg=form.querySelector(".decision-form-message");button.disabled=true;msg.textContent="Recording decision…";
 try{
  const {error}=await supabase.rpc("record_application_decision",{p_recommendation_id:form.dataset.recommendationId,p_decision:form.elements.decision.value,p_decision_title:form.elements.title.value.trim(),p_decision_body:form.elements.body.value.trim(),p_conditions:form.elements.conditions.value.trim()});
  if(error)throw error;
  await loadConnectedData();await loadApprovalQueue();msg.textContent="Decision recorded. The applicant has an in-app notification.";
 }catch(error){msg.textContent=error.message||"Decision could not be recorded.";msg.classList.add("error");}
 finally{button.disabled=false;}
}
async function printDecisionLetter(id){
 const {data,error}=await supabase.from("application_decisions").select("*,applications(reference_code,client_name,service_name,district,chiefdom,locality)").eq("id",id).single();
 if(error||!data){alert(error?.message||"Decision letter unavailable.");return;}
 const d=data,a=d.applications||{};
 const w=window.open("","_blank");
 if(!w){alert("Allow pop-ups to print the decision letter.");return;}
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(d.decision_reference)}</title><style>body{font:14px Arial,sans-serif;color:#20382e;max-width:780px;margin:48px auto;padding:0 28px;line-height:1.65}header{border-bottom:3px solid #1f684d;padding-bottom:18px;margin-bottom:30px}h1{font-size:22px;margin:4px 0}h2{font-size:18px;margin-top:34px}.meta{color:#586c61;font-size:12px}.body{white-space:pre-wrap}.notice{border:1px solid #b58b3a;padding:12px;margin-top:35px;font-size:11px;color:#78591f}.sign{margin-top:48px}.foot{border-top:1px solid #ccd6ce;margin-top:45px;padding-top:12px;font-size:10px;color:#66766d}@media print{body{margin:20mm auto}}</style></head><body><header><div><strong>KOROMA LEONE TECH · LANDDESK</strong></div><div class="meta">Project Operations Prototype · Internal workflow record</div></header><div class="meta">Decision reference: ${escapeHtml(d.decision_reference)}<br>Case reference: ${escapeHtml(a.reference_code||"")}<br>Date recorded: ${escapeHtml(formatDate(d.approved_at))}</div><h1>${escapeHtml(d.decision_title)}</h1><p><strong>Applicant:</strong> ${escapeHtml(a.client_name||"")}<br><strong>Service:</strong> ${escapeHtml(a.service_name||"")}<br><strong>Location:</strong> ${escapeHtml([a.district,a.chiefdom,a.locality].filter(Boolean).join(", "))}</p><p><strong>Decision:</strong> ${escapeHtml(d.decision.replaceAll("_"," "))}</p><h2>Reason and administrative direction</h2><div class="body">${escapeHtml(d.decision_body)}</div>${d.conditions?`<h2>Conditions / next steps</h2><div class="body">${escapeHtml(d.conditions)}</div>`:""}<div class="sign"><strong>${escapeHtml(d.approved_by_name)}</strong><br>Recorded supervisor</div><div class="notice"><strong>IMPORTANT STATUS NOTICE</strong><br>This document is generated by a Koroma Leone Tech pilot platform. It is not an official Government of Sierra Leone instrument, land title, ownership determination or statutory decision. It has no legal effect unless formally adopted, authorised and issued by the competent institution.</div><div class="foot">Generated from the LandDesk project-operations prototype. Decision records are retained in the system audit history.</div><script>window.onload=()=>window.print()<\/script></body></html>`);
 w.document.close();
}

function renderAudit() {
  $("#audit-list").innerHTML=audit.slice().sort((a,b)=>new Date(b.at)-new Date(a.at)).map(item=>`<div class="timeline-item"><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.action)}</strong><p>Recorded by ${escapeHtml(item.actor)}</p><small>${formatDate(item.at)}</small></div>`).join("") || `<div class="empty-state">No activity recorded.</div>`;
}
function refreshViews() {
  renderOverview(); renderCaseTable(); renderOfficerDesk(); renderAudit();
  renderNotifications();
  loadDocumentCentre();
}

async function loadDocumentCentre() {
  const host=$("#document-centre-list");
  if(!host)return;
  if(!cases.length) {
    host.innerHTML=`<div class="empty-state"><strong>No project work items are available to this account.</strong><p>Create a fictional project work item to activate its evidence area. No upload action is shown until an item exists.</p><button class="button button-primary" type="button" data-goto="new-case">Create first test case</button></div>`;
    return;
  }
  host.innerHTML='<div class="empty-state">Loading document records…</div>';
  const counts={};
  if(connected && supabase) {
    const ids=cases.map(item=>item.id);
    const {data,error}=await supabase.from("application_documents").select("application_id,status").in("application_id",ids);
    if(error) {
      host.innerHTML='<div class="empty-state">Document records could not be loaded. Your case list remains available; check the workspace access policies.</div>';
      console.error("Document centre:",error.message);
      return;
    }
    (data||[]).forEach(doc=>{
      counts[doc.application_id] ||= {total:0,pending:0,verified:0,rejected:0};
      counts[doc.application_id].total++;
      counts[doc.application_id][doc.status]=(counts[doc.application_id][doc.status]||0)+1;
    });
  }
  host.innerHTML=cases.slice().sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at)).map(item=>{
    const summary=counts[item.id]||{total:0,pending:0,verified:0,rejected:0};
    return `<article class="document-case-card"><div class="document-case-main"><span class="eyebrow">${escapeHtml(item.reference_code)}</span><strong>${escapeHtml(item.client_name)}</strong><small>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</small><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></div><div class="document-case-summary"><strong>${summary.total} file${summary.total===1?"":"s"}</strong><small>${summary.pending} pending · ${summary.verified} verified · ${summary.rejected} rejected</small></div><button class="button button-primary" type="button" data-case-id="${escapeHtml(item.id)}">Manage documents</button></article>`;
  }).join("");
}

function renderNotifications() {
  const host=$("#notifications-list");
  const badge=$("#notifications-count");
  const unread=notificationRows.filter(row=>!row.read_at).length;
  if(badge) { badge.textContent=unread>99?"99+":String(unread); badge.hidden=unread===0; badge.setAttribute("aria-label",unread+" unread notifications"); }
  if(!host)return;
  if(!connected) {
    host.innerHTML='<div class="empty-state">Notifications are available after signing in to the connected workspace.</div>';
    return;
  }
  host.innerHTML=notificationRows.length?notificationRows.map(item=>`<article class="notification-item ${item.read_at?"":"unread"}"><div class="notification-copy"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.message)}</p><small>${formatDate(item.created_at)}</small></div><div class="notification-actions">${item.application_id?`<button class="button button-primary" type="button" data-notification-open="${escapeHtml(item.id)}" data-notification-case="${escapeHtml(item.application_id)}">Open work item</button>`:""}${!item.read_at?`<button class="button button-outline" type="button" data-notification-read="${escapeHtml(item.id)}">Mark read</button>`:""}</div></article>`).join(""):'<div class="empty-state">You have no notifications.</div>';
}
async function loadNotifications() {
  if(!connected||!currentUser||!supabase) { notificationRows=[];renderNotifications();return; }
  const {data,error}=await supabase.from("user_notifications").select("id,organization_id,application_id,notification_type,title,message,read_at,created_at").eq("recipient_user_id",currentUser.id).order("created_at",{ascending:false}).limit(50);
  if(error) { console.error("Notifications:",error.message); notificationRows=[]; }
  else notificationRows=data||[];
  renderNotifications();
}
async function markNotificationRead(id) {
  const {error}=await supabase.from("user_notifications").update({read_at:new Date().toISOString()}).eq("id",id).is("read_at",null);
  if(error)throw error;
  await loadNotifications();
}
async function markAllNotificationsRead() {
  if(!connected||!currentUser)return;
  const {error}=await supabase.from("user_notifications").update({read_at:new Date().toISOString()}).eq("recipient_user_id",currentUser.id).is("read_at",null);
  if(error) { alert("Notifications could not be updated: "+error.message); return; }
  await loadNotifications();
}

function renderBackupReadiness() {
  const host=$("#backup-readiness-content");
  if(!host)return;
  host.innerHTML=`<div class="backup-status-grid"><article><span>Database backup</span><strong>Manual export required</strong><small>Supabase Free does not include automatic database backups.</small></article><article><span>Document files</span><strong>Separate backup required</strong><small>Database exports do not include the private Storage object contents.</small></article><article><span>Restore drill</span><strong>Not yet recorded</strong><small>A test restore must be completed in an isolated project.</small></article></div><div class="notice warning">Do not enter real government, identity or land-title records until the institution approves the hosting, retention and recovery arrangements. Do not store backup files in this public GitHub repository.</div><div class="backup-checklist"><h3>Recovery readiness checklist</h3><p>1. Export the database with the Supabase CLI.</p><p>2. Export every object from the private land-service-documents bucket separately.</p><p>3. Encrypt both exports and store them outside this Supabase project in an institution-approved private location.</p><p>4. Record the export date, file counts, checksums and operator.</p><p>5. Restore both database and object files to an isolated test project, then verify case access and signed links.</p><p>6. Record the actual recovery time and data-loss window, and obtain the data owner's sign-off.</p></div><a class="text-button" href="https://github.com/koromaalhajiabu/salone-onestop-landdesk/blob/main/docs/BACKUP-AND-RECOVERY-RUNBOOK.md" target="_blank" rel="noopener noreferrer">Open the full backup and recovery runbook →</a>`;
}


const DOCUMENT_BUCKET="land-service-documents";
const DOCUMENT_MAX_BYTES=10*1024*1024;
const DOCUMENT_MIME_TYPES=["application/pdf","image/jpeg","image/png"];
async function loadCaseDocuments(applicationId){
 const host=$("#document-list");if(!host||!connected||!supabase)return;
 host.innerHTML='<div class="empty-state">Loading supporting documents…</div>';
 const {data:docs,error}=await supabase.from("application_documents").select("id,application_id,original_filename,mime_type,file_size,status,review_note,created_at,storage_path").eq("application_id",applicationId).order("created_at",{ascending:false});
 if(error){host.innerHTML='<div class="empty-state">Documents could not be loaded. Check access permissions.</div>';console.error(error.message);return;}
 if(!docs?.length){host.innerHTML='<div class="empty-state">No supporting documents have been uploaded for this request.</div>';return;}
 const rows=await Promise.all(docs.map(async doc=>{
  const {data,error}=await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(doc.storage_path,300);
  const url=error?"":data?.signedUrl||"";
  const controls=canReviewDocumentsForCase(selectedCase)?'<div class="document-review-controls"><input id="doc-note-'+escapeHtml(doc.id)+'" maxlength="1000" placeholder="Review note (required for rejection)" aria-label="Review note for '+escapeHtml(doc.original_filename)+'"><button class="button button-outline" type="button" data-doc-verify="'+escapeHtml(doc.id)+'">Verify</button><button class="button button-outline document-reject" type="button" data-doc-reject="'+escapeHtml(doc.id)+'">Reject</button></div>':"";
  return '<article class="document-item"><div class="document-item-main"><strong>'+escapeHtml(doc.original_filename)+'</strong><small>'+escapeHtml(doc.mime_type)+' · '+(Number(doc.file_size)/1024).toFixed(0)+' KB · '+formatDate(doc.created_at)+'</small><span class="status '+(doc.status==="verified"?"completed":doc.status==="rejected"?"declined":"under-review")+'">'+escapeHtml(doc.status)+'</span>'+(doc.review_note?'<p class="document-review-note">'+escapeHtml(doc.review_note)+'</p>':"")+'</div><div class="document-item-actions">'+(url?'<a class="button button-outline" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">Open securely</a>':'<span class="muted">Secure link unavailable</span>')+'</div>'+controls+'</article>';
 }));
 host.innerHTML=rows.join("");
}
async function handleDocumentUpload(event){
 event.preventDefault();if(!connected||!currentUser||!selectedCase)return;
 if(!canUploadDocumentsForCase(selectedCase)){setMessage("#document-action-message","Your account is not allowed to upload to this case.",true);return;}
 const input=$("#document-file"),file=input?.files?.[0];
 if(!file){setMessage("#document-action-message","Choose a PDF, JPEG or PNG file first.",true);return;}
 if(!DOCUMENT_MIME_TYPES.includes(file.type)){setMessage("#document-action-message","Only PDF, JPEG and PNG files are accepted.",true);return;}
 if(file.size<1||file.size>DOCUMENT_MAX_BYTES){setMessage("#document-action-message","The file must be no larger than 10 MB.",true);return;}
 const button=$("#document-upload-button");button.disabled=true;setMessage("#document-action-message","Uploading securely…");
 const ext={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png"}[file.type];
 const path=[selectedCase.organization_id,selectedCase.id,currentUser.id,crypto.randomUUID()+"."+ext].join("/");
 try{
  const {error:uploadError}=await supabase.storage.from(DOCUMENT_BUCKET).upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
  if(uploadError)throw uploadError;
  const {error:metaError}=await supabase.from("application_documents").insert({application_id:selectedCase.id,organization_id:selectedCase.organization_id,uploaded_by:currentUser.id,storage_path:path,original_filename:file.name.slice(0,255),mime_type:file.type,file_size:file.size,status:"pending"});
  if(metaError)throw metaError;
  input.value="";setMessage("#document-action-message","Document uploaded and submitted for review.");
  await loadCaseDocuments(selectedCase.id);await loadConnectedData();
 }catch(error){setMessage("#document-action-message",error.message||"The document could not be uploaded.",true);console.error("Document upload:",error);}
 finally{button.disabled=false;}
}
async function handleDocumentReview(documentId,status){
 if(!connected||!currentUser||!canReviewDocumentsForCase(selectedCase))return;
 const noteInput=$("#doc-note-"+CSS.escape(documentId)),note=noteInput?.value.trim()||"";
 if(status==="rejected"&&!note){setMessage("#document-action-message","Enter a reason before rejecting a document.",true);noteInput?.focus();return;}
 try{
  const {error}=await supabase.from("application_documents").update({status,review_note:note,reviewed_by:currentUser.id,reviewed_at:new Date().toISOString()}).eq("id",documentId);
  if(error)throw error;
  setMessage("#document-action-message","Document review decision recorded.");
  await loadCaseDocuments(selectedCase.id);await loadConnectedData();
 }catch(error){setMessage("#document-action-message",error.message||"The review decision could not be saved.",true);}
}
async function loadCaseActivity(applicationId) {
  const host=$("#case-activity-list");
  if(!host||!connected||!supabase)return;
  host.innerHTML='<div class="empty-state">Loading case history…</div>';
  const {data,error}=await supabase.from("application_events").select("id,action,actor_label,from_status,to_status,note,created_at").eq("application_id",applicationId).order("created_at",{ascending:false}).limit(30);
  if(error){host.innerHTML='<div class="empty-state">Case history is not available to this account.</div>';console.warn("Case activity:",error.message);return;}
  host.innerHTML=data?.length?data.map(event=>`<div class="timeline-item"><strong>${escapeHtml(event.action)}</strong><p>${escapeHtml(event.actor_label||"System")}${event.from_status||event.to_status?" · "+escapeHtml(event.from_status||"")+" → "+escapeHtml(event.to_status||""):""}</p>${event.note?`<p>${escapeHtml(event.note)}</p>`:""}<small>${formatDate(event.created_at)}</small></div>`).join(""):'<div class="empty-state">No case activity has been recorded yet.</div>';
}

async function renderCaseDecisionPanel(applicationId){
 const host=$("#case-decision-panel");if(!host)return;
 const [r,d]=await Promise.all([
  supabase.from("application_recommendations").select("id,recommendation,rationale,created_at,recommended_by").eq("application_id",applicationId).order("created_at",{ascending:false}),
  supabase.from("application_decisions").select("id,decision,decision_reference,decision_title,decision_body,conditions,approved_by_name,approved_at").eq("application_id",applicationId).order("approved_at",{ascending:false})
 ]);
 if(r.error||d.error){host.innerHTML='<p class="muted">Decision history could not be loaded.</p>';return;}
 const recs=r.data||[],decs=d.data||[];
 const recMarkup=recs.map(x=>`<p><strong>${escapeHtml(x.recommendation.replaceAll("_"," "))}</strong> · ${escapeHtml(formatDate(x.created_at))}<br>${escapeHtml(x.rationale)}</p>`).join("")||'<p class="muted">No staff recommendation recorded.</p>';
 const decMarkup=decs.map(x=>`<article class="decision-record"><strong>${escapeHtml(x.decision_title)}</strong><p>${escapeHtml(x.decision_reference)} · ${escapeHtml(x.decision.replaceAll("_"," "))}</p><p>${escapeHtml(x.decision_body)}</p><small>Recorded by ${escapeHtml(x.approved_by_name)} · ${escapeHtml(formatDate(x.approved_at))}</small><button type="button" class="button button-outline" data-print-decision="${escapeHtml(x.id)}">Print / Save PDF</button></article>`).join("")||'<p class="muted">No supervisor decision recorded.</p>';
 const assigned=item=>item.assigned_user_id===currentUser.id;
 const mayRecommend=canReview&&(canManageWorkspaceOperations()||assigned(cases.find(x=>x.id===applicationId)||{}));
 host.innerHTML=`<div class="detail-section">Officer recommendation</div>${mayRecommend?`<form id="recommendation-form" class="recommendation-form" data-recommendation-form data-application-id="${escapeHtml(applicationId)}"><label>Recommendation<select name="recommendation"><option value="approve">Recommend approval</option><option value="decline">Recommend decline</option><option value="request_information">Request additional information</option><option value="further_review">Further review required</option></select></label><label>Rationale<textarea name="rationale" minlength="10" maxlength="4000" required placeholder="Explain the review findings and evidence considered."></textarea></label><label>Proposed conditions / next steps<textarea name="conditions" maxlength="4000"></textarea></label><button class="button button-primary" type="submit">Submit recommendation for supervisor review</button><p class="decision-form-message" role="status"></p></form>`:"<p class='muted'>Only the assigned Officer/Reviewer can submit a recommendation.</p>"}<div class="detail-section">Supervisor decision history</div>${decMarkup}<div class="detail-section">Recommendation history</div>${recMarkup}`;
}
async function handleRecommendationSubmit(event){
 const form=event.target.closest("[data-recommendation-form]");if(!form)return;
 event.preventDefault();const button=form.querySelector('button[type="submit"]'),msg=form.querySelector(".decision-form-message");button.disabled=true;msg.textContent="Submitting recommendation…";
 try{const {error}=await supabase.rpc("submit_application_recommendation",{p_application_id:form.dataset.applicationId,p_recommendation:form.elements.recommendation.value,p_rationale:form.elements.rationale.value.trim(),p_conditions:form.elements.conditions.value.trim()});if(error)throw error;await loadConnectedData();await renderCaseDecisionPanel(form.dataset.applicationId);msg.textContent="Recommendation submitted for separate supervisor review.";}
 catch(error){msg.textContent=error.message||"Recommendation could not be submitted.";msg.classList.add("error");}finally{button.disabled=false;}
}

function openCase(id) {
  const item=cases.find(x=>x.id===id); if(!item) { console.warn("Case not present in the loaded account list:",id); return; }
  selectedCase=item;
  $("#detail-title").textContent=item.reference_code;
  const docs=item.documents||{};
  const progressStages=["Submitted","Under review","In progress","Completed"];
  const progressIndex=item.status==="Waiting for documents"?2:(item.status==="Declined"?-1:progressStages.indexOf(item.status));
  const progressMarkup=`<div class="case-progress" aria-label="Application progress">${progressStages.map((stage,index)=>`<div class="case-progress-step ${item.status==="Declined"?"":index<progressIndex?"done":index===progressIndex?"current":""}"><span>${index+1}</span><small>${stage}</small></div>`).join("")}</div>`+
    (item.status==="Waiting for documents"?'<p class="progress-note">This request is waiting for additional supporting information before processing can continue.</p>':item.status==="Declined"?'<p class="progress-note progress-declined">This request is marked as declined. The recorded review note provides the available reason or next administrative direction.</p>':'');
  const readinessItems=[["Identity document sighted",docs.identity],["Survey / site plan",docs.plan],["Deed / agreement",docs.deed],["Receipt evidence",docs.receipt]];
  const unrecordedItems=readinessItems.filter(([,ready])=>!ready).map(([label])=>label);
  const readinessMarkup=unrecordedItems.length?`<p class="readiness-note">Not yet recorded as available: ${unrecordedItems.map(escapeHtml).join(", ")}.</p>`:'<p class="readiness-note">All listed readiness items are marked as available.</p>';
  const targetDateMarkup=item.due_at?`<p class="progress-note">Current administrative target date: ${escapeHtml(formatDate(item.due_at))}. This is an estimate for workflow planning, not a statutory deadline or guarantee of a decision.</p>`:`<p class="progress-note">No administrative target date has been set for this request.</p>`;
  $("#case-detail-content").innerHTML=`<div class="detail-grid">
    <div class="detail-box"><small>Client</small><strong>${escapeHtml(item.client_name)}</strong></div><div class="detail-box"><small>Contact</small><strong>${escapeHtml(item.client_phone)}</strong></div>
    <div class="detail-box"><small>Service</small><strong>${escapeHtml(item.service_type)}</strong></div><div class="detail-box"><small>Status</small><strong><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></strong></div>
    <div class="detail-box"><small>Location</small><strong>${escapeHtml([item.district,item.chiefdom,item.locality].filter(Boolean).join(" · "))}</strong></div><div class="detail-box"><small>Parcel / file reference</small><strong>${escapeHtml(item.parcel_reference||"Not provided")}</strong></div>
    <div class="detail-box"><small>Priority</small><strong>${escapeHtml(item.priority)}</strong></div><div class="detail-box"><small>Created</small><strong>${formatDate(item.created_at)}</strong></div>
  </div><div class="detail-section">Application progress</div>${progressMarkup}${targetDateMarkup}<div class="detail-section">Request summary</div><div class="detail-note">${escapeHtml(item.details)}</div>
  <div class="detail-section">Document readiness checklist</div><div class="detail-grid">
    <div class="detail-box"><small>Identity document sighted</small><strong>${docs.identity?"Yes":"Not recorded"}</strong></div><div class="detail-box"><small>Survey / site plan</small><strong>${docs.plan?"Available":"Not recorded"}</strong></div>
    <div class="detail-box"><small>Deed / agreement</small><strong>${docs.deed?"Available":"Not recorded"}</strong></div><div class="detail-box"><small>Receipt evidence</small><strong>${docs.receipt?"Available":"Not recorded"}</strong></div>
  </div>${readinessMarkup}<div class="detail-section">Secure supporting documents</div><section class="document-manager" aria-label="Secure supporting documents">${connected ? (canUploadDocumentsForCase(selectedCase) ? '<form id="document-upload-form" class="document-upload-form"><label for="document-file">Upload a supporting document <small>PDF, JPEG or PNG · Maximum 10 MB</small></label><input id="document-file" type="file" accept="application/pdf,image/jpeg,image/png" required><button class="button button-primary" id="document-upload-button" type="submit">Upload document</button></form>' : '<p class="muted">Your account has read-only access to this document area.</p>') : '<p class="muted">Secure document uploads are available in the connected workspace. Demo records do not accept real files.</p>'}<p class="form-message" id="document-action-message" role="status" aria-live="polite"></p><div id="document-list" class="document-list">${connected ? '<div class="empty-state">Loading supporting documents…</div>' : '<div class="empty-state">No live document storage in demo mode.</div>'}</div></section><div id="case-decision-panel" class="case-decision-panel"><div class="empty-state">Loading review and decision history…</div></div><div class="detail-section">Case activity and progress history</div><div id="case-activity-list" class="timeline"><div class="empty-state">Loading case history…</div></div><div class="detail-section">Latest review note</div><div class="detail-note">${escapeHtml(item.review_note||"No review note recorded.")}</div>
  ${(!connected&&demoStaff)||(connected&&canReview)?`<div class="staff-actions"><select id="detail-status">${["Submitted","Under review","In progress","Waiting for documents","Completed","Declined"].map(s=>`<option ${s===item.status?"selected":""}>${s}</option>`).join("")}</select><input id="detail-note" maxlength="500" placeholder="Record the next action or reason"><button class="button button-primary" id="detail-save">Save update</button></div>`:""}
  <p class="warning-text">This record is workflow evidence only. It is not proof of ownership, registered title, survey approval or government clearance.</p>`;
  const dialog=$("#case-dialog");
  if(!dialog.open) {
    if(typeof dialog.showModal==="function") dialog.showModal();
    else dialog.setAttribute("open","");
  }
  if(connected) { loadCaseDocuments(item.id); loadCaseActivity(item.id); }
}


async function showLoginMfaGate(verifiedFactors) {
  forceAuthScreen=true;
  const select=$("#mfa-login-factor");
  select.innerHTML=verifiedFactors.map(factor=>'<option value="'+escapeHtml(factor.id)+'">'+escapeHtml(factor.friendly_name||"Authenticator device")+'</option>').join("");
  loginMfaFactorId=verifiedFactors[0]?.id||null;
  loginMfaChallengeId=null;
  $("#auth-form").classList.add("hidden");
  $("#mfa-login-panel").classList.remove("hidden");
  $("#auth-title").textContent="Verify your sign-in";
  $("#auth-subtitle").textContent="Enter the current code from your registered authenticator to continue.";
  syncAuthGate();
  try { await awaitStage(startLoginMfaChallenge(),"Authenticator challenge"); }
  catch(error) { setMessage("#mfa-login-message",error?.message||"Could not start authenticator verification.",true); }
}

async function startLoginMfaChallenge() {
  const factorId=$("#mfa-login-factor").value||loginMfaFactorId;
  if(!factorId) throw new Error("Choose an enrolled authenticator.");
  loginMfaFactorId=factorId;
  const {data,error}=await supabase.auth.mfa.challenge({factorId});
  if(error) throw error;
  loginMfaChallengeId=data.id;
  $("#mfa-login-code").value="";
  setMessage("#mfa-login-message","Enter the latest six-digit code shown by your authenticator app.");
}

async function submitLoginMfa(event) {
  event.preventDefault();
  const code=$("#mfa-login-code").value.trim();
  if(!/^\d{6,8}$/.test(code)) {
    setMessage("#mfa-login-message","Enter the current code from your authenticator app.",true);
    return;
  }
  if(!loginMfaFactorId||!loginMfaChallengeId) {
    try { await startLoginMfaChallenge(); } catch(error) { setMessage("#mfa-login-message",error.message,true); return; }
  }
  const button=$("#mfa-login-submit");
  button.disabled=true;
  setMessage("#mfa-login-message","Verifying authenticator code…");
  try {
    const {error}=await supabase.auth.mfa.verify({factorId:loginMfaFactorId,challengeId:loginMfaChallengeId,code});
    if(error) throw error;
    forceAuthScreen=false;
    $("#mfa-login-panel").classList.add("hidden");
    $("#auth-form").classList.remove("hidden");
    await loadConnectedData();
  } catch(error) {
    setMessage("#mfa-login-message",error?.message||"The authenticator code could not be verified. Try the newest code.",true);
  } finally {
    button.disabled=false;
  }
}

async function loadMfaSettings() {
  const host=$("#mfa-factors-list");
  if(!host) return;
  if(!currentUser||!isPrivilegedAccount||!supabase) {
    host.innerHTML='<div class="empty-state">This area is restricted to Platform Super Admins and workspace Owners/Administrators.</div>';
    return;
  }
  host.innerHTML='<div class="empty-state">Loading authenticator devices…</div>';
  const [statusResult,factorResult,aalResult]=await Promise.all([
    supabase.rpc("landdesk_mfa_status"),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  ]);
  if(statusResult.error||factorResult.error||aalResult.error) {
    host.innerHTML='<div class="empty-state">Security status could not be loaded. Refresh and try again.</div>';
    return;
  }
  const status=statusResult.data||{};
  mfaFactors=Array.isArray(factorResult.data?.all)?factorResult.data.all:[...(factorResult.data?.totp||[]),...(factorResult.data?.phone||[])];
  const verified=mfaFactors.filter(factor=>factor.status==="verified");
  $("#mfa-account-status").textContent=verified.length
    ?"Authenticator active · "+verified.length+" verified device"+(verified.length===1?"":"s")
    :"Authenticator not enrolled";
  $("#mfa-account-note").textContent=verified.length
    ?"This account has a verified authenticator. Supabase requires AAL2 at sign-in."
    :"No verified authenticator is active. An unfinished setup may not appear in the device list; a fresh setup will generate a new QR code.";
  $("#mfa-enforcement-status").textContent=status.database_enforcement
    ?"Database AAL2 enforcement active for this account"
    :"Database AAL2 enforcement activates after TOTP verification";
  $("#mfa-current-aal").textContent="Current session: "+String(aalResult.data?.currentLevel||"aal1").toUpperCase();
  host.innerHTML=mfaFactors.length?mfaFactors.map(factor=>{
    const isVerified=factor.status==="verified";
    return '<article class="mfa-factor-row"><div><strong>'+escapeHtml(factor.friendly_name||"Authenticator device")+'</strong><small>'+(isVerified?"Verified authenticator":"Pending verification")+' · TOTP</small></div><span class="status '+(isVerified?"completed":"under-review")+'">'+(isVerified?"Active":"Pending")+'</span><button class="table-action" type="button" data-mfa-remove="'+escapeHtml(factor.id)+'">Remove</button></article>';
  }).join(""):'<div class="empty-state">No verified authenticator devices are enrolled. Incomplete setup attempts are not shown in this list.</div>';
  $("#mfa-start-enroll").textContent=verified.length?"Add another authenticator":"Set up an authenticator";
  $("#mfa-start-enroll").disabled=mfaFactors.some(factor=>factor.status==="unverified");
}

async function startMfaEnrollment() {
  if(!isPrivilegedAccount||!currentUser||!supabase) return;
  const button=$("#mfa-start-enroll");
  if(!button) return;
  button.disabled=true;
  let createdFactorId=null;
  setMessage("#mfa-start-message","Starting secure authenticator setup…");
  try {
    // Supabase does not include unverified factors in the normal listFactors()
    // response. Use a unique label so an earlier abandoned setup cannot block
    // the user with mfa_factor_name_conflict.
    const timestamp=new Date().toISOString().replace(/[^0-9]/g,"").slice(0,14);
    const suffix=Math.random().toString(36).slice(2,6).toUpperCase();
    const friendlyName="LandDesk authenticator "+timestamp+"-"+suffix;
    const {data,error}=await supabase.auth.mfa.enroll({factorType:"totp",friendlyName});
    if(error) throw error;
    const factorId=data.id;
    createdFactorId=factorId;
    const {data:challenge,error:challengeError}=await supabase.auth.mfa.challenge({factorId});
    if(challengeError) throw challengeError;
    mfaEnrollment={factorId,challengeId:challenge.id};
    $("#mfa-qr-code").src=data.totp.qr_code;
    $("#mfa-manual-secret").textContent=data.totp.secret;
    $("#mfa-enrollment-panel").classList.remove("hidden");
    $("#mfa-enroll-code").value="";
    setMessage("#mfa-start-message","Authenticator setup is ready. Scan the QR code below, then enter the current code to activate it.");
    setMessage("#mfa-enroll-message","Enter the current code from your authenticator app to activate the device.");
    $("#mfa-enrollment-panel").scrollIntoView({behavior:"smooth",block:"start"});
  } catch(error) {
    if(createdFactorId) {
      try { await supabase.auth.mfa.unenroll({factorId:createdFactorId}); } catch(cleanupError) { console.warn("Pending authenticator cleanup:",cleanupError); }
    }
    const message=error?.code==="mfa_factor_name_conflict"
      ?"An unfinished setup with that device name already exists. Retry; LandDesk will generate a different name."
      :(error?.message||"Authenticator setup could not be started.");
    setMessage("#mfa-start-message",message,true);
    try { await loadMfaSettings(); } catch(refreshError) { console.warn("MFA status refresh failed:",refreshError); }
  } finally {
    button.disabled=false;
  }
}

async function submitMfaEnrollment(event) {
  event.preventDefault();
  if(!mfaEnrollment) {
    setMessage("#mfa-enroll-message","Start authenticator setup before verifying a code.",true);
    return;
  }
  const code=$("#mfa-enroll-code").value.trim();
  if(!/^\d{6,8}$/.test(code)) {
    setMessage("#mfa-enroll-message","Enter the current code from your authenticator app.",true);
    return;
  }
  const button=$("#mfa-enroll-submit");
  button.disabled=true;
  setMessage("#mfa-enroll-message","Verifying and activating the authenticator…");
  try {
    const {error}=await supabase.auth.mfa.verify({factorId:mfaEnrollment.factorId,challengeId:mfaEnrollment.challengeId,code});
    if(error) throw error;
    mfaEnrollment=null;
    $("#mfa-enrollment-panel").classList.add("hidden");
    $("#mfa-qr-code").removeAttribute("src");
    $("#mfa-manual-secret").textContent="";
    setMessage("#mfa-enroll-message","Authenticator verified. AAL2 protection is now active for this privileged account.");
    await loadConnectedData();
    await loadMfaSettings();
  } catch(error) {
    setMessage("#mfa-enroll-message",error?.message||"The authenticator could not be verified. Check the device clock and newest code.",true);
  } finally {
    button.disabled=false;
  }
}

async function removeMfaFactor(factorId) {
  const factor=mfaFactors.find(item=>item.id===factorId);
  if(!factor) return;
  const verified=mfaFactors.filter(item=>item.status==="verified");
  if(factor.status==="unverified") {
    if(!window.confirm("Remove this unfinished authenticator setup? It has not been verified and does not protect your account.")) return;
  } else if(verified.length<=1) {
    if(!window.confirm("This is your last verified authenticator. Removing it will turn off MFA protection for this account. Continue only if you have a recovery plan.")) return;
  } else if(!window.confirm("Remove this authenticator from your account? Make sure another verified authenticator is available.")) return;
  try {
    const {error}=await supabase.auth.mfa.unenroll({factorId});
    if(error) throw error;
    await supabase.auth.refreshSession();
    await loadConnectedData();
    await loadMfaSettings();
  } catch(error) {
    alert("The authenticator could not be removed: "+(error?.message||"Unknown error"));
  }
}

function awaitStage(promise, stage, timeoutMs = 15000) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error(stage + " timed out after " + Math.round(timeoutMs / 1000) + " seconds. Check the connection and retry."));
    }, timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => {
    if (timeoutId) window.clearTimeout(timeoutId);
  });
}

let connectedDataLoadPromise = null;
let authLoadStage = "Preparing secure account access";
function setAuthProgress(message) {
  authLoadStage = String(message || "Preparing secure account access");
  // Keep the latest stage even while the workspace shell is visible. If a
  // later refresh fails and the auth gate is reopened, it must not show stale text.
  setMessage("#auth-message", authLoadStage);
}
function loadConnectedData(sessionOverride = undefined) {
  if (connectedDataLoadPromise) return connectedDataLoadPromise;
  connectedDataLoadPromise = loadConnectedDataOnce(sessionOverride)
    .catch(error => {
      const detail = error?.message || "Unknown startup error";
      console.error("Account initialisation failed during [" + authLoadStage + "]:", error);
      forceAuthScreen = true;
      $("#auth-form").classList.remove("hidden");
      $("#mfa-login-panel").classList.add("hidden");
      updateChrome();
      syncAuthGate();
      setMessage("#auth-message", "Account setup stopped during: " + authLoadStage + ". " + detail + " Your account has not been locked. Retry after checking the connection.", true);
      return null;
    })
    .finally(() => {
      connectedDataLoadPromise = null;
    });
  return connectedDataLoadPromise;
}
async function loadConnectedDataOnce(sessionOverride = undefined) {
  setAuthProgress(
    sessionOverride === undefined
      ? "Restoring your saved session…"
      : sessionOverride
        ? "Checking the signed-in account session…"
        : "No saved session in this browser. Sign in to continue."
  );
  // Use the session event supplied by Supabase during startup, including null.
  // Do not re-enter getSession() while its own initialisation is in progress.
  let session = sessionOverride;
  if (sessionOverride === undefined) {
    const sessionResult = await awaitStage(supabase.auth.getSession(), "Restoring the saved session");
    const {data:{session:storedSession},error:sessionError}=sessionResult;
    if (sessionError) throw sessionError;
    session = storedSession;
  }
  currentUser=session?.user||null;
  if (currentUser) {
    setAuthProgress("Checking platform access permissions…");
    const accessResult = await awaitStage(supabase.rpc("platform_get_my_access_state"), "Platform access verification");
    const {data:platformAccess,error:platformAccessError}=accessResult;
    if (platformAccessError || !platformAccess) {
      forceAuthScreen=true;
      setMessage("#auth-message","Platform access status could not be verified. The workspace is being kept closed. Refresh and try again.",true);
      syncAuthGate();
      return;
    }
    if (!platformAccess.is_platform_super_admin &&
        (platformAccess.user_suspended || platformAccess.mode==="frozen")) {
      await supabase.auth.signOut({scope:"local"});
      currentUser=null;
      forceAuthScreen=false;
      setMessage("#auth-message",
        platformAccess.user_suspended
          ? "This account has been suspended by platform administration. Contact the Platform Super Admin."
          : "LandDesk is temporarily in maintenance mode. Please try again later.",
        true);
      updateChrome();
      syncAuthGate();
      return;
    }
  }
  if (currentUser) {
    setAuthProgress("Checking your account security settings…");
    const securityResult = await awaitStage(supabase.rpc("landdesk_mfa_status"), "Account security verification");
    const {data:securityStatus,error:securityStatusError}=securityResult;
    if (securityStatusError) {
      forceAuthScreen=true;
      $("#auth-form").classList.remove("hidden");
      $("#mfa-login-panel").classList.add("hidden");
      setMessage("#auth-message","Account security could not be verified. The workspace is being kept closed. Refresh and try again.",true);
      syncAuthGate();
      return;
    }
    isPrivilegedAccount=Boolean(securityStatus?.is_privileged);
    setAuthProgress("Verifying your sign-in assurance level…");
    const aalResult = await awaitStage(supabase.auth.mfa.getAuthenticatorAssuranceLevel(), "Sign-in assurance verification");
    const {data:aalData,error:aalError}=aalResult;
    if (aalError) {
      forceAuthScreen=true;
      setMessage("#auth-message","The authenticator session level could not be checked. Refresh and try again.",true);
      syncAuthGate();
      return;
    }
    if (aalData?.nextLevel==="aal2" && aalData?.currentLevel!=="aal2") {
      const factorResult = await awaitStage(supabase.auth.mfa.listFactors(), "Authenticator device lookup");
      const {data:factorData,error:factorError}=factorResult;
      if (factorError) {
        forceAuthScreen=true;
        setMessage("#auth-message","Your registered authenticator could not be loaded: "+factorError.message,true);
        syncAuthGate();
        return;
      }
      const verifiedFactors=(factorData?.totp||[]).filter(factor=>factor.status==="verified");
      if (!verifiedFactors.length) {
        forceAuthScreen=true;
        setMessage("#auth-message","This account needs authenticator recovery before workspace access can continue. Contact the project administrator.",true);
        syncAuthGate();
        return;
      }
      await showLoginMfaGate(verifiedFactors);
      return;
    }
    forceAuthScreen=false;
    $("#mfa-login-panel").classList.add("hidden");
    $("#auth-form").classList.remove("hidden");
  }
  if (!currentUser) {
    cases=[]; isStaff=false; canReview=false; isPlatformSuperAdmin=false; isPrivilegedAccount=false;
    platformWorkspaces=[]; services=[]; orgId=null; workspaceMemberships=[]; notificationRows=[];
    mfaFactors=[]; loginMfaFactorId=null; loginMfaChallengeId=null; mfaEnrollment=null;
    forceAuthScreen=false;
    $("#mfa-login-panel").classList.add("hidden");
    $("#auth-form").classList.remove("hidden");
    updateChrome();
    refreshViews();
    syncAuthGate();
    setMessage("#auth-message", "No saved session in this browser. Enter your registered email address and password to sign in.");
    return;
  }
  const invitationToken = new URLSearchParams(window.location.search).get("invite");
  if (invitationToken) {
    setAuthProgress("Checking your workspace invitation…");
    const {data:invitationResult,error:invitationError}=await awaitStage(supabase.rpc("accept_workspace_invitation",{p_token:invitationToken}),"Workspace invitation verification");
    const cleanUrl=new URL(window.location.href);
    const needsPasswordSetup=cleanUrl.searchParams.get("set_password")==="1";
    cleanUrl.searchParams.delete("invite");cleanUrl.searchParams.delete("set_password");
    window.history.replaceState({},document.title,cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);
    if (invitationError) setMessage("#auth-message","Invitation was not accepted: "+(invitationError.message||"Check the invitation and verified email address."),true);
    else {
      setMessage("#auth-message","Workspace invitation accepted. You now have "+invitationResult.role+" access to "+invitationResult.workspace+".");
      if(needsPasswordSetup){$("#invite-password-dialog").showModal();return;}
    }
  }
  setAuthProgress("Security checks passed. Loading your account permissions…");
  const {data:platformRole,error:platformRoleError}=await awaitStage(supabase.from("platform_admins").select("role").eq("user_id",currentUser.id).eq("is_active",true).maybeSingle(),"Platform role lookup");
  if(platformRoleError) console.warn("Platform role lookup:",platformRoleError.message);
  isPlatformSuperAdmin=platformRole?.role==="platform_super_admin";
  setAuthProgress("Loading your workspace membership…");
  const {data:members,error:memberError}=await awaitStage(supabase.from("organization_members").select("organization_id, role").eq("user_id",currentUser.id),"Workspace membership lookup");
  if(memberError) console.warn("Membership lookup:",memberError.message);
  workspaceMemberships=members||[];
  isStaff=!!members?.some(m=>["owner","admin","officer","reviewer","auditor"].includes(m.role));
  canReview=!!members?.some(m=>["owner","admin","officer","reviewer"].includes(m.role));
  orgId=members?.[0]?.organization_id||null;
  setAuthProgress("Loading workspace services…");
  const {data:svc, error:serviceError}=await awaitStage(supabase.from("service_catalog").select("id, name, organization_id, department_name").eq("is_active",true).order("name"),"Workspace service catalogue lookup");
  if(serviceError) console.warn("Service catalogue:",serviceError.message);
  services=svc||[];
  setAuthProgress("Loading project work items…");
  let query=supabase.from("applications").select("*").order("updated_at",{ascending:false}).limit(200);
  if(!isStaff) query=query.eq("applicant_user_id",currentUser.id);
  const {data,error}=await awaitStage(query,"Project work item lookup");
  if(error){console.error(error);cases=[];setMessage("#form-message","Could not load project work items. Check the database setup and access policies.",true);} else cases=(data||[]).map(row=>({...row, service_type:row.service_name||row.service_type||"Project work item", documents:row.document_checklist||{}}));
  setAuthProgress("Loading workspace activity…");
  const {data:events,error:eventError}=await awaitStage(supabase.from("application_events").select("id, application_id, action, actor_label, created_at, applications(reference_code)").order("created_at",{ascending:false}).limit(100),"Workspace activity lookup");
  audit=eventError?[]:(events||[]).map(ev=>({id:ev.id,reference_code:ev.applications?.reference_code||"Case",action:ev.action,actor:ev.actor_label||"System",at:ev.created_at}));
  updateChrome();refreshViews();syncAuthGate();
  setAuthProgress("Loading your notifications…");
  await awaitStage(loadNotifications(),"Notification loading");
  if(isPlatformSuperAdmin) {
    setAuthProgress("Loading administrator workspace details…");
    await awaitStage(loadPlatformAdminOverview(),"Administrator workspace loading");
  }
}


function platformDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-SL", {year:"numeric",month:"short",day:"numeric"});
}

async function loadPlatformWorkspaceMembers() {
  if (!isPlatformSuperAdmin || !supabase) return;
  const orgId = $("#platform-workspace-select").value;
  if (!orgId) {
    $("#platform-members").innerHTML = '<tr><td colspan="3" class="empty-row">Select a workspace.</td></tr>';
    return;
  }
  $("#platform-members").innerHTML = '<tr><td colspan="3" class="empty-row">Loading members…</td></tr>';
  const {data,error}=await supabase.rpc("platform_list_workspace_members",{p_organization_id:orgId});
  if(error) {
    $("#platform-members").innerHTML = '<tr><td colspan="3" class="empty-row">Could not load this workspace roster.</td></tr>';
    console.error("Platform member list:",error.message);
    return;
  }
  $("#platform-members").innerHTML=(data||[]).length ? data.map(member=>(
    '<tr><td><strong>'+escapeHtml(member.full_name||member.email)+'</strong><br><small class="muted">'+escapeHtml(member.email)+'</small></td><td><span class="status '+(member.role==="owner"?"completed":"under-review")+'">'+escapeHtml(member.role)+'</span></td><td>'+platformDate(member.joined_at)+'</td></tr>'
  )).join("") : '<tr><td colspan="3" class="empty-row">No members assigned yet.</td></tr>';
  await loadPlatformWorkspaceInvitations(orgId);
}

async function loadPlatformWorkspaceInvitations(orgId) {
  const host=$("#platform-invitations"); if(!host||!isPlatformSuperAdmin||!orgId)return;
  host.innerHTML='<tr><td colspan="5" class="empty-row">Loading invitations…</td></tr>';
  const {data,error}=await supabase.rpc("platform_list_workspace_invitations",{p_organization_id:orgId});
  if(error){host.innerHTML='<tr><td colspan="5" class="empty-row">Invitation list unavailable.</td></tr>';console.error("Invitation list:",error.message);return;}
  host.innerHTML=(data||[]).length?(data||[]).map(item=>{
    const state=item.accepted_at?"Accepted":item.revoked_at?"Revoked":new Date(item.expires_at)<=new Date()?"Expired":"Pending";
    const action=state==="Pending"?' <button class="table-action" type="button" data-invite-revoke="'+escapeHtml(item.id)+'">Revoke</button>':"";
    return '<tr><td>'+escapeHtml(item.email)+'</td><td>'+escapeHtml(item.role)+'</td><td>'+platformDate(item.expires_at)+'</td><td>'+escapeHtml(state)+'</td><td>'+action+'</td></tr>';
  }).join(""):'<tr><td colspan="5" class="empty-row">No invitations for this workspace.</td></tr>';
}
async function handlePlatformInviteSubmit(event) {
  event.preventDefault(); if(!isPlatformSuperAdmin)return;
  const orgId=$("#platform-workspace-select").value,email=$("#platform-invite-email").value.trim(),role=$("#platform-invite-role").value;
  if(!orgId||!email||!role){setMessage("#platform-invite-message","Choose a workspace, email and role.",true);return;}
  const button=$("#platform-invite-submit");button.disabled=true;setMessage("#platform-invite-message","Creating secure invitation…");
  $("#platform-invite-link-wrap").classList.add("hidden");
  try{
    const {data,error}=await supabase.functions.invoke("send-workspace-invitation",{body:{organization_id:orgId,email,role}});
    if(error)throw error;
    $("#platform-invite-link").value=data.invitation_url;$("#platform-invite-link-wrap").classList.remove("hidden");
    setMessage("#platform-invite-message",data.email_sent
      ? "Invitation email submitted to "+data.email+". It expires in 7 days. The recipient must use the invited email address."
      : "Invitation created for "+data.email+", but email delivery was not confirmed. "+data.email_delivery_note);
    $("#platform-invite-email").value="";
    await loadPlatformWorkspaceInvitations(orgId);
    await loadPlatformAdminOverview();
  }catch(error){setMessage("#platform-invite-message",error.message||"Invitation could not be created.",true);}
  finally{button.disabled=false;}
}
async function revokeWorkspaceInvitation(id) {
  if(!isPlatformSuperAdmin||!id)return;
  if(!window.confirm("Revoke this unused invitation? The recipient will no longer be able to accept it."))return;
  const {error}=await supabase.rpc("platform_revoke_workspace_invitation",{p_invitation_id:id});
  if(error){setMessage("#platform-invite-message",error.message||"Invitation could not be revoked.",true);return;}
  await loadPlatformWorkspaceInvitations($("#platform-workspace-select").value);
}

async function loadPlatformControls() {
  if (!isPlatformSuperAdmin || !supabase) return;
  const auditHost=$("#platform-control-audit");
  if(auditHost) auditHost.innerHTML='<div class="empty-state">Loading control history…</div>';
  const {data,error}=await supabase.rpc("platform_get_control_snapshot");
  if(error) {
    if(auditHost) auditHost.innerHTML='<div class="empty-state">Control centre unavailable. A verified authenticator and AAL2 session are required.</div>';
    setMessage("#platform-system-message",error.message||"Platform controls could not be loaded.",true);
    return;
  }
  platformControlSnapshot=data||{};
  const mode=platformControlSnapshot.mode||"active";
  const mfaReady=platformControlSnapshot.mfa_ready===true;
  $("#platform-system-submit").disabled=!mfaReady;
  $("#platform-user-control-submit").disabled=!mfaReady;
  setMessage("#platform-system-message",mfaReady?"Authenticator verified. Platform control actions are enabled.":"Platform status is visible, but all control changes are locked until you verify your authenticator and obtain an AAL2 session.",!mfaReady);
  $("#platform-current-mode").textContent=({active:"Active",read_only:"Read-only",frozen:"Frozen"})[mode]||mode;
  $("#platform-current-mode").className="platform-control-mode platform-control-mode-"+mode;
  $("#platform-system-mode").value=mode;
  $("#platform-system-reason").value="";
  const workspaceSelect=$("#platform-control-workspace");
  const previous=workspaceSelect.value;
  const workspaces=platformControlSnapshot.workspaces||[];
  workspaceSelect.innerHTML='<option value="">Choose a workspace</option>'+workspaces.map(o=>
    '<option value="'+escapeHtml(o.id)+'">'+escapeHtml(o.name)+(o.is_active?" · Active":" · Suspended")+'</option>'
  ).join("");
  if(workspaces.some(o=>o.id===previous)) workspaceSelect.value=previous;
  else if(workspaces.length) workspaceSelect.value=workspaces[0].id;
  updatePlatformWorkspaceControlButton();
  const logs=platformControlSnapshot.recent_audit||[];
  auditHost.innerHTML=logs.length?logs.map(item=>{
    const state=Object.keys(item.new_state||{}).map(key=>key.replaceAll("_"," ")+": "+String(item.new_state[key])).join(" · ");
    return '<article class="platform-control-audit-item"><div><strong>'+escapeHtml(item.action.replaceAll("_"," "))+'</strong><small>'+
      escapeHtml(item.actor_email||"Platform administrator")+' · '+escapeHtml(item.scope_type)+
      (item.target_email?" · "+escapeHtml(item.target_email):"")+
      (item.workspace_name?" · "+escapeHtml(item.workspace_name):"")+
      '</small><p>'+escapeHtml(item.reason||"")+'</p></div><div class="platform-control-audit-meta"><span>'+
      escapeHtml(state)+'</span><time>'+escapeHtml(formatDate(item.created_at))+'</time></div></article>';
  }).join(""):'<div class="empty-state">No platform control actions have been recorded.</div>';
  setMessage("#platform-system-message","Control status loaded. Mutations require verified MFA (AAL2).");
}

function updatePlatformWorkspaceControlButton() {
  const select=$("#platform-control-workspace");
  const button=$("#platform-workspace-control-submit");
  const label=$("#platform-workspace-control-label");
  if(!select||!button||!label)return;
  const item=(platformControlSnapshot?.workspaces||[]).find(o=>o.id===select.value);
  if(!item) {
    button.disabled=true;
    button.textContent="Select a workspace";
    label.textContent="Choose a workspace to view its status.";
    return;
  }
  button.disabled=platformControlSnapshot?.mfa_ready!==true;
  button.textContent=platformControlSnapshot?.mfa_ready===true?(item.is_active?"Suspend workspace":"Restore workspace"):"Verify MFA to manage workspaces";
  label.textContent=item.name+" is currently "+(item.is_active?"active.":"suspended.");
}

async function handlePlatformSystemControlSubmit(event) {
  event.preventDefault();
  if(!isPlatformSuperAdmin)return;
  const mode=$("#platform-system-mode").value;
  const reason=$("#platform-system-reason").value.trim();
  if(reason.length<10) {
    setMessage("#platform-system-message","Enter a reason of at least 10 characters.",true);
    return;
  }
  const current=platformControlSnapshot?.mode||"active";
  if(mode===current) {
    setMessage("#platform-system-message","The platform is already in that mode.");
    return;
  }
  const labels={active:"ACTIVE",read_only:"READ-ONLY",frozen:"FROZEN"};
  const detail=mode==="frozen"
    ?"This blocks ordinary users from reading or changing operational records. Your Platform Super Admin account retains recovery access."
    :mode==="read_only"
      ?"This allows authorised users to view records but blocks data changes."
      :"This restores normal read and write access for accounts and workspaces that are active.";
  if(!window.confirm("Change LandDesk to "+labels[mode]+" mode?\n\n"+detail+"\n\nReason: "+reason))return;
  const button=$("#platform-system-submit");
  button.disabled=true;
  setMessage("#platform-system-message","Applying platform mode…");
  try {
    const {error}=await supabase.rpc("platform_set_system_mode",{p_mode:mode,p_reason:reason});
    if(error)throw error;
    setMessage("#platform-system-message","Platform mode changed to "+labels[mode]+".");
    await loadPlatformControls();
  } catch(error) {
    setMessage("#platform-system-message",error.message||"Platform mode could not be changed.",true);
  } finally {
    button.disabled=false;
  }
}

async function handlePlatformWorkspaceControlSubmit(event) {
  event.preventDefault();
  if(!isPlatformSuperAdmin)return;
  const id=$("#platform-control-workspace").value;
  const item=(platformControlSnapshot?.workspaces||[]).find(o=>o.id===id);
  const reason=$("#platform-workspace-control-reason").value.trim();
  if(!item){setMessage("#platform-workspace-control-message","Choose a workspace.",true);return;}
  if(reason.length<10){setMessage("#platform-workspace-control-message","Enter a reason of at least 10 characters.",true);return;}
  const activate=!item.is_active;
  if(!window.confirm((activate?"Restore":"Suspend")+" "+item.name+"? "+(activate?"Its authorised members will regain access.":"Its members will no longer be able to access its workspace records and evidence.")+"\n\nReason: "+reason))return;
  const button=$("#platform-workspace-control-submit");
  button.disabled=true;
  setMessage("#platform-workspace-control-message",activate?"Restoring workspace…":"Suspending workspace…");
  try {
    const {error}=await supabase.rpc("platform_set_workspace_status",{
      p_organization_id:id,p_is_active:activate,p_reason:reason
    });
    if(error)throw error;
    $("#platform-workspace-control-reason").value="";
    setMessage("#platform-workspace-control-message",item.name+" has been "+(activate?"restored.":"suspended."));
    await Promise.all([loadPlatformControls(),loadPlatformAdminOverview()]);
  } catch(error) {
    setMessage("#platform-workspace-control-message",error.message||"Workspace status could not be changed.",true);
  } finally {
    button.disabled=false;
  }
}

async function handlePlatformUserControlSubmit(event) {
  event.preventDefault();
  if(!isPlatformSuperAdmin)return;
  const email=$("#platform-control-user-email").value.trim();
  const action=$("#platform-control-user-action").value;
  const reason=$("#platform-control-user-reason").value.trim();
  if(!email||reason.length<10) {
    setMessage("#platform-user-control-message","Enter a registered email and a reason of at least 10 characters.",true);
    return;
  }
  const suspending=action==="suspend";
  if(!window.confirm((suspending?"Suspend":"Restore")+" access for "+email+"? "+(suspending?"Their workspace access will be blocked and Supabase Auth sign-in/refresh will be banned.":"Their database suspension will be cleared and the Auth ban will be removed.")+"\n\nReason: "+reason))return;
  const button=$("#platform-user-control-submit");
  button.disabled=true;
  setMessage("#platform-user-control-message",suspending?"Suspending account…":"Restoring account…");
  try {
    const {data,error}=await supabase.functions.invoke("platform-user-access",{
      body:{email,action,reason}
    });
    if(error)throw error;
    $("#platform-control-user-reason").value="";
    if(data?.warning) setMessage("#platform-user-control-message","Database status updated, but Auth requires attention: "+data.warning,true);
    else setMessage("#platform-user-control-message",data?.message||"Account access updated.");
    await loadPlatformControls();
  } catch(error) {
    setMessage("#platform-user-control-message",error.message||"Account access could not be changed.",true);
  } finally {
    button.disabled=false;
  }
}

async function loadPlatformAdminOverview() {
  if (!isPlatformSuperAdmin || !supabase) return;
  $("#platform-admin-identity").textContent=currentUser?.email||"Platform owner";
  $("#platform-workspaces").innerHTML='<tr><td colspan="6" class="empty-row">Loading workspaces…</td></tr>';
  const [orgResult,metricsResult,auditResult]=await Promise.all([
    supabase.from("organizations").select("id,name,slug,organization_type,is_active,created_at").order("created_at",{ascending:false}),
    supabase.rpc("platform_get_workspace_metrics"),
    supabase.from("platform_admin_audit").select("id,organization_id,target_email,action,old_role,new_role,created_at").order("created_at",{ascending:false}).limit(20)
  ]);
  const error=orgResult.error||metricsResult.error||auditResult.error;
  if(error) {
    $("#platform-workspaces").innerHTML='<tr><td colspan="6" class="empty-row">Platform data could not be loaded. Check database permissions.</td></tr>';
    setMessage("#platform-role-message",error.message,true);
    console.error("Platform overview:",error.message);
    return;
  }
  const orgs=orgResult.data||[];
  const metrics=metricsResult.data||[];
  platformWorkspaces=orgs;
  const metricMap=Object.fromEntries(metrics.map(row=>[row.organization_id,row]));
  $("#platform-stat-workspaces").textContent=orgs.length;
  $("#platform-stat-members").textContent=metrics.reduce((sum,row)=>sum+Number(row.member_count||0),0);
  $("#platform-stat-cases").textContent=metrics.reduce((sum,row)=>sum+Number(row.case_count||0),0);
  const select=$("#platform-workspace-select");
  const previous=select.value;
  select.innerHTML='<option value="">Choose a workspace</option>'+orgs.map(org=>'<option value="'+escapeHtml(org.id)+'">'+escapeHtml(org.name)+'</option>').join("");
  if(orgs.some(org=>org.id===previous))select.value=previous;
  else if(orgs.length)select.value=orgs[0].id;
  $("#platform-workspaces").innerHTML=orgs.length?orgs.map(org=>(
    '<tr><td><strong>'+escapeHtml(org.name)+'</strong><br><small class="muted">'+escapeHtml(org.slug)+'</small></td>'+
    '<td>'+escapeHtml((org.organization_type||"workspace").replaceAll("_"," "))+'</td>'+
    '<td>'+Number(metricMap[org.id]?.member_count||0)+'</td><td>'+Number(metricMap[org.id]?.case_count||0)+'</td>'+
    '<td><span class="status '+(org.is_active?"completed":"declined")+'">'+(org.is_active?"Active":"Inactive")+'</span></td>'+
    '<td><button class="table-action" type="button" data-platform-open="'+escapeHtml(org.id)+'">Manage</button></td></tr>'
  )).join(""):'<tr><td colspan="6" class="empty-row">No workspaces have been created.</td></tr>';
  const orgNames=Object.fromEntries(orgs.map(o=>[o.id,o.name]));
  const logs=auditResult.data||[];
  $("#platform-audit-list").innerHTML=logs.length?logs.map(item=>(
    '<div class="platform-audit-item"><div><strong>'+escapeHtml(item.action.replaceAll("_"," "))+'</strong><small>'+escapeHtml(item.target_email)+' · '+escapeHtml(orgNames[item.organization_id]||"Workspace")+'</small></div>'+
    '<span class="platform-audit-change">'+escapeHtml(item.old_role||"new")+' → '+escapeHtml(item.new_role||"—")+'</span><time>'+platformDate(item.created_at)+'</time></div>'
  )).join(""):'<div class="empty-state">No platform role changes recorded yet.</div>';
  await loadPlatformWorkspaceMembers();
  await loadPlatformControls();
}


function readinessStatusLabel(status) {
  const labels = {
    passed: "Passed",
    failed: "Failed",
    blocked: "Blocked",
    in_progress: "In progress",
    not_tested: "Not Tested",
    review: "Manual review",
    warning: "Warning"
  };
  return labels[status] || "Not Tested";
}

function readinessScenarioStatus(latestByScenario, keys) {
  const records = keys.map(key => latestByScenario.get(key) || null);
  if (records.some(row => row?.result_status === "failed")) return "failed";
  if (records.some(row => row?.result_status === "blocked")) return "blocked";
  if (records.every(row => row?.result_status === "passed")) return "passed";
  if (records.some(Boolean)) return "in_progress";
  return "not_tested";
}

function readinessCard(title, status, detail, actionHtml = "") {
  return '<article class="readiness-check-card readiness-' + escapeHtml(status) + '">' +
    '<div class="readiness-check-top"><h3>' + escapeHtml(title) + '</h3>' +
    '<span class="readiness-status readiness-status-' + escapeHtml(status) + '">' + readinessStatusLabel(status) + '</span></div>' +
    '<p>' + escapeHtml(detail) + '</p>' + actionHtml + '</article>';
}

function readinessViewButton(view, label) {
  return '<button class="button button-outline readiness-action" type="button" data-readiness-view="' + escapeHtml(view) + '">' + escapeHtml(label) + '</button>';
}

async function fetchReadinessDeployment() {
  const endpoint = "https://api.github.com/repos/koromaalhajiabu/salone-onestop-landdesk/actions/runs?per_page=20";
  const response = await fetch(endpoint, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("GitHub Actions returned HTTP " + response.status + ".");
  const payload = await response.json();
  const runs = payload.workflow_runs || [];
  const pages = runs.find(run => String(run.name || "").toLowerCase().includes("pages build and deployment"));
  const validation = runs.find(run => String(run.name || "").toLowerCase().includes("validate landdesk frontend"));
  if (!pages && !validation) return { status: "not_tested", detail: "No recent Pages deployment or frontend validation run was returned." };
  const formatRun = run => {
    if (!run) return "not found";
    if (run.status !== "completed") return run.status || "unknown";
    return run.conclusion || "completed";
  };
  let status = "in_progress";
  if ((pages && pages.conclusion === "failure") || (validation && validation.conclusion === "failure")) status = "failed";
  else if (pages?.status === "completed" && pages?.conclusion === "success" &&
           validation?.status === "completed" && validation?.conclusion === "success" &&
           pages.head_sha && validation.head_sha && pages.head_sha !== validation.head_sha) status = "blocked";
  else if (pages?.status === "completed" && pages?.conclusion === "success" &&
           validation?.status === "completed" && validation?.conclusion === "success" &&
           pages.head_sha && pages.head_sha === validation.head_sha) status = "passed";
  else if (pages?.status === "completed" && pages?.conclusion !== "success") status = "blocked";
  const detail = "Pages: " + formatRun(pages) + "; frontend validation: " + formatRun(validation) +
    (pages?.head_sha && validation?.head_sha && pages.head_sha !== validation.head_sha
      ? ". The latest runs are for different commits; rerun validation for the deployed commit."
      : pages?.head_sha && validation?.head_sha
        ? ". Both latest runs reference the same commit."
        : ".");
  return {
    status,
    detail,
    pagesUrl: pages?.html_url || "https://github.com/koromaalhajiabu/salone-onestop-landdesk/actions",
    checkedAt: new Date().toISOString()
  };
}

async function loadLandDeskReadinessCentre() {
  const host = $("#readiness-check-grid");
  const select = $("#readiness-workspace-select");
  if (!host || !select) return;
  if (!isPlatformSuperAdmin || !currentUser) {
    host.innerHTML = '<div class="empty-state">This centre is restricted to the authenticated Platform Super Admin.</div>';
    return;
  }
  if (!connected || !supabase) {
    host.innerHTML = '<div class="empty-state">A connected Supabase session is required. Demo-mode checks are not valid security evidence.</div>';
    return;
  }

  host.innerHTML = '<div class="empty-state">Running live checks and loading saved test evidence…</div>';
  $("#readiness-database-table").innerHTML = '<tr><td colspan="4" class="empty-row">Checking database metadata…</td></tr>';
  $("#readiness-last-checked").textContent = "Checks in progress…";

  const orgResult = await supabase.from("organizations").select("id,name").order("name");
  if (orgResult.error) {
    host.innerHTML = '<div class="empty-state">Workspace evidence could not be loaded: ' + escapeHtml(orgResult.error.message) + '</div>';
    $("#readiness-summary").textContent = "Readiness is undetermined because the workspace evidence register is unavailable.";
    return;
  }
  const organizations = orgResult.data || [];
  const previous = readinessOrganizationId;
  if (!organizations.some(org => org.id === readinessOrganizationId)) {
    readinessOrganizationId = organizations.find(org => org.id === orgId)?.id || organizations[0]?.id || null;
  }
  select.innerHTML = organizations.length
    ? organizations.map(org => '<option value="' + escapeHtml(org.id) + '">' + escapeHtml(org.name || "Workspace") + '</option>').join("")
    : '<option value="">No workspace available</option>';
  if (readinessOrganizationId) select.value = readinessOrganizationId;
  if (previous && readinessOrganizationId !== previous) select.value = readinessOrganizationId;

  const [snapshotResult, mfaResult, factorResult, aalResult, testsResult, deploymentResult] = await Promise.all([
    supabase.rpc("landdesk_readiness_snapshot"),
    supabase.rpc("landdesk_mfa_status"),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    readinessOrganizationId
      ? supabase.from("pilot_acceptance_test_results")
          .select("scenario_key,scenario_title,result_status,tested_at,tested_role,evidence_reference")
          .eq("organization_id", readinessOrganizationId)
          .order("tested_at", { ascending: false }).limit(250)
      : Promise.resolve({ data: [], error: null }),
    fetchReadinessDeployment().catch(error => ({ status: "blocked", detail: error.message || "GitHub Actions could not be checked." }))
  ]);

  const snapshot = snapshotResult.data || {};
  const tableRows = snapshot.project_tables || [];
  const expectedTableNames = [
    "projects","project_members","project_work_items","consultation_events",
    "resettlement_commitments","project_evidence","project_activity","project_sites",
    "affected_asset_refs","project_institutional_responsibilities"
  ];
  const tableMap = new Map(tableRows.map(row => [row.table_name, row]));
  const tableAuditPassed = expectedTableNames.every(name => {
    const row = tableMap.get(name);
    return row && row.exists === true && row.rls_enabled === true && Number(row.policy_count) > 0;
  });
  const noPublicDefiners = Number(snapshot.public_security_definer_count) === 0;
  let databaseStatus = "passed";
  let databaseDetail = "All ten project tables exist, have RLS enabled and have at least one policy. No SECURITY DEFINER function was found in the public schema.";
  if (snapshotResult.error) {
    databaseStatus = "blocked";
    databaseDetail = "The authenticated database snapshot failed: " + snapshotResult.error.message;
  } else if (!tableAuditPassed || !noPublicDefiners) {
    databaseStatus = "failed";
    databaseDetail = "The database metadata check found a missing table, disabled RLS, a table without policies or a public SECURITY DEFINER function. Review the table below.";
  }

  const testRows = testsResult.data || [];
  const latestByScenario = new Map();
  testRows.forEach(row => {
    if (!latestByScenario.has(row.scenario_key)) latestByScenario.set(row.scenario_key, row);
  });
  const roleKeys = [
    "project-manager-scope","resettlement-lead-scope","social-safeguards-scope",
    "community-liaison-scope","document-controller-scope","project-auditor-read-only",
    "project-owner-admin-controls","institutional-responsibility-scope"
  ];
  const roleStatus = testsResult.error ? "blocked" : readinessScenarioStatus(latestByScenario, roleKeys);
  const roleEvidenceCount = roleKeys.filter(key => latestByScenario.get(key)?.result_status === "passed").length;
  const isolationKeys = ["workspace-isolation","project-cross-project-isolation","portfolio-project-scope"];
  const isolationStatus = testsResult.error ? "blocked" : readinessScenarioStatus(latestByScenario, isolationKeys);
  const isolationCount = isolationKeys.filter(key => latestByScenario.get(key)?.result_status === "passed").length;
  const documentKeys = ["document-isolation","project-evidence-isolation"];
  const documentStatus = testsResult.error ? "blocked" : readinessScenarioStatus(latestByScenario, documentKeys);
  const documentCount = documentKeys.filter(key => latestByScenario.get(key)?.result_status === "passed").length;
  const backupStatus = testsResult.error ? "blocked" : readinessScenarioStatus(latestByScenario, ["backup-restore-drill"]);

  const factors = factorResult.data?.totp || [];
  const verifiedFactors = factors.filter(factor => factor.status === "verified");
  const currentAal = aalResult.data?.currentLevel || "aal1";
  let mfaStatus = "blocked";
  let mfaDetail = "MFA status could not be verified. Reopen Security & MFA and check the authenticated session.";
  if (mfaResult.error || factorResult.error || aalResult.error) {
    mfaDetail = "Live MFA inspection failed: " + (mfaResult.error?.message || factorResult.error?.message || aalResult.error?.message || "unknown error");
  } else if (!mfaResult.data?.database_enforcement || verifiedFactors.length === 0) {
    mfaDetail = "No verified TOTP authenticator is enforcing AAL2 for this privileged account. Enrol and verify an authenticator before pilot approval.";
  } else if (currentAal !== "aal2") {
    mfaStatus = "in_progress";
    mfaDetail = "A verified authenticator exists, but this session is currently " + currentAal.toUpperCase() + ". Re-authenticate at AAL2 to confirm enforcement.";
  } else {
    mfaStatus = "passed";
    mfaDetail = "A verified TOTP authenticator is present and the current privileged session is AAL2.";
  }

  const deployment = deploymentResult || { status: "blocked", detail: "GitHub deployment status could not be checked." };
  if (testsResult.error) console.error("Readiness test evidence:", testsResult.error.message);
  const cards = [
    readinessCard("Database access-control baseline", databaseStatus, databaseDetail),
    readinessCard("Project role permissions", roleStatus, testsResult.error ? "Pilot test evidence is unavailable: " + testsResult.error.message : roleEvidenceCount + " of " + roleKeys.length + " required role scenarios have a latest Passed result.", readinessViewButton("pilot-acceptance","Open role test register")),
    readinessCard("Workspace and project isolation", isolationStatus, testsResult.error ? "Isolation evidence is unavailable: " + testsResult.error.message : isolationCount + " of " + isolationKeys.length + " required isolation scenarios have a latest Passed result.", readinessViewButton("pilot-acceptance","Open isolation tests")),
    readinessCard("Private document and evidence security", documentStatus, testsResult.error ? "Document evidence is unavailable: " + testsResult.error.message : documentCount + " of " + documentKeys.length + " required document scenarios have a latest Passed result.", readinessViewButton("pilot-acceptance","Open document tests")),
    readinessCard("Privileged multi-factor authentication", mfaStatus, mfaDetail, readinessViewButton("security-mfa","Open Security & MFA")),
    readinessCard("Database and file recovery drill", backupStatus, backupStatus === "passed" ? "The latest recorded database and Storage restore drill passed." : "No successful isolated restore drill is recorded for this workspace. Follow the recovery runbook and save the evidence.", '<a class="readiness-action-link" href="https://github.com/koromaalhajiabu/salone-onestop-landdesk/blob/main/docs/BACKUP-AND-RECOVERY-RUNBOOK.md" target="_blank" rel="noopener noreferrer">Open recovery runbook</a>'),
    readinessCard("GitHub validation and Pages deployment", deployment.status, deployment.detail, '<a class="readiness-action-link" href="https://github.com/koromaalhajiabu/salone-onestop-landdesk/actions" target="_blank" rel="noopener noreferrer">Open deployment history</a>'),
    readinessCard("Private Storage configuration", "review", "Last administrator-level database review on 05 Dec 2026 confirmed both evidence buckets were private, limited to 10 MB and restricted to PDF, JPEG and PNG. The signed-in browser cannot independently inspect bucket administration metadata; re-check it in the Supabase dashboard before each pilot.", '<a class="readiness-action-link" href="https://supabase.com/dashboard/project/pytfjomehpdmryetxtlo/storage/buckets" target="_blank" rel="noopener noreferrer">Review Storage buckets</a>'),
    readinessCard("Supabase Auth security advisory", "warning", "The latest Supabase Security Advisor review on 05 Dec 2026 reported leaked-password protection disabled. This is a configuration warning, not a passed application test. Review the project Auth security settings and the plan availability.", '<a class="readiness-action-link" href="https://supabase.com/dashboard/project/pytfjomehpdmryetxtlo" target="_blank" rel="noopener noreferrer">Open Supabase project</a>')
  ];
  host.innerHTML = cards.join("");

  const passedCount = cards.filter(card => card.includes("readiness-status-passed")).length;
  const failedCount = cards.filter(card => card.includes("readiness-status-failed") || card.includes("readiness-status-blocked")).length;
  const remainingCount = cards.length - passedCount - failedCount;
  const gatePassed = cards.every(card => card.includes("readiness-status-passed"));
  $("#readiness-summary").innerHTML =
    '<div class="readiness-gate ' + (gatePassed ? "readiness-gate-pass" : "readiness-gate-hold") + '">' +
      '<strong>' + (gatePassed ? "Pilot gate: evidence complete" : "Pilot gate: not ready for controlled institutional use") + '</strong>' +
      '<span>' + (gatePassed ? "All displayed checks have a latest Passed status." : "Unresolved security, evidence or recovery checks remain. Do not treat this dashboard as statutory approval or production certification.") + '</span>' +
    '</div>' +
    '<div class="readiness-counts"><span><b>' + passedCount + '</b> Passed</span><span><b>' + failedCount + '</b> Failed / Blocked</span><span><b>' + remainingCount + '</b> Not complete / Review</span></div>';

  $("#readiness-database-table").innerHTML = tableRows.length
    ? tableRows.map(row => {
        const state = !row.exists ? "Missing" : !row.rls_enabled ? "RLS disabled" : Number(row.policy_count) < 1 ? "No policies" : "RLS on";
        const good = row.exists && row.rls_enabled && Number(row.policy_count) > 0;
        return '<tr><td><strong>' + escapeHtml(row.table_name) + '</strong></td><td>' + (row.exists ? "Yes" : "No") + '</td><td>' + (row.rls_enabled ? "Enabled" : "Disabled") + '</td><td><span class="readiness-mini-state ' + (good ? "good" : "bad") + '">' + escapeHtml(state) + '</span> · ' + Number(row.policy_count || 0) + ' policy/policies</td></tr>';
      }).join("")
    : '<tr><td colspan="4" class="empty-row">' + escapeHtml(snapshotResult.error?.message || "No table metadata was returned.") + '</td></tr>';

  const checkedAt = snapshot.checked_at || new Date().toISOString();
  const deployChecked = deployment.checkedAt ? " · GitHub checked " + formatDate(deployment.checkedAt) : "";
  $("#readiness-last-checked").textContent = "Database snapshot: " + formatDate(checkedAt) + deployChecked;
}

async function handlePlatformRoleSubmit(event) {
  event.preventDefault();
  if (!isPlatformSuperAdmin) return;
  const organizationId=$("#platform-workspace-select").value;
  const email=$("#platform-user-email").value.trim();
  const role=$("#platform-user-role").value;
  if(!organizationId||!email||!role) {
    setMessage("#platform-role-message","Choose a workspace, enter a registered email and select a role.",true);
    return;
  }
  const button=$("#platform-assign-button");
  button.disabled=true;
  setMessage("#platform-role-message","Saving workspace access…");
  try {
    const {data,error}=await supabase.rpc("platform_assign_workspace_role",{
      p_organization_id:organizationId,p_user_email:email,p_role:role
    });
    if(error)throw error;
    setMessage("#platform-role-message",(data?.full_name||data?.email||email)+" now has the "+role+" role in "+(data?.workspace||"the selected workspace")+".");
    $("#platform-user-email").value="";
    await loadPlatformAdminOverview();
  } catch(error) {
    setMessage("#platform-role-message",error.message||"Workspace access could not be saved.",true);
  } finally {
    button.disabled=false;
  }
}

async function createCase(form) {
  const data=new FormData(form); const docs={identity:data.has("doc_identity"),plan:data.has("doc_plan"),deed:data.has("doc_deed"),receipt:data.has("doc_receipt")};
  const payload={client_name:String(data.get("client_name")).trim(),client_phone:String(data.get("client_phone")).trim(),service_type:String(data.get("service_type")),priority:String(data.get("priority")),district:String(data.get("district")).trim(),chiefdom:String(data.get("chiefdom")).trim(),locality:String(data.get("locality")).trim(),parcel_reference:String(data.get("parcel_reference")).trim(),details:String(data.get("details")).trim(),documents:docs};
  if(!payload.client_name||!payload.client_phone||!payload.service_type||!payload.district||!payload.locality||payload.details.length<15||!data.has("consent")) throw new Error("Please complete the required fields and consent checkbox.");
  if(connected){
    if(!currentUser) throw new Error("Sign in or create an account before submitting a connected case.");
    const service=services.find(s=>s.name===payload.service_type);
    if(!service) throw new Error("This service is not currently offered in the connected workspace. Ask the workspace owner to configure the service catalogue.");
    const insert={organization_id:service.organization_id,service_id:service.id,applicant_user_id:currentUser.id,client_name:payload.client_name,client_phone:payload.client_phone,service_name:payload.service_type,priority:payload.priority,district:payload.district,chiefdom:payload.chiefdom,locality:payload.locality,parcel_reference:payload.parcel_reference||null,details:payload.details,document_checklist:docs,status:"Submitted"};
    const {data:row,error}=await supabase.from("applications").insert(insert).select("*").single();
    if(error) throw error;
    await loadConnectedData();
    return row.reference_code;
  }
  const now=new Date().toISOString(); const row={id:`demo-${Date.now()}`,reference_code:makeReference(),...payload,status:"Submitted",created_at:now,updated_at:now,review_note:""};
  cases.unshift(row);audit.unshift({id:`audit-${Date.now()}`,reference_code:row.reference_code,action:"Case created",actor:"Demo User",at:now});saveDemo();refreshViews();return row.reference_code;
}

async function updateCaseStatus(id,status,note="") {
  if(connected){
    if(!canReview) throw new Error("Your account is not authorized to update case status.");
    const {error}=await supabase.from("applications").update({status,review_note:note}).eq("id",id);
    if(error) throw error;
    await loadConnectedData(); return;
  }
  if(!demoStaff) throw new Error("Enable demo officer view first.");
  const item=cases.find(x=>x.id===id);if(!item) return;
  item.status=status;item.review_note=note;item.updated_at=new Date().toISOString();
  audit.unshift({id:`audit-${Date.now()}`,reference_code:item.reference_code,action:`Status changed to ${status}${note?`: ${note}`:""}`,actor:"Demo Officer",at:item.updated_at});saveDemo();refreshViews();
}

let authSubmitInProgress = false;
async function handleAuthSubmit(event) {
  event.preventDefault();
  if (authSubmitInProgress) return;
  const form = event.currentTarget;
  if (!form.reportValidity()) {
    const emailInput = $("#auth-email");
    const passwordInput = $("#auth-password");
    if (emailInput && !emailInput.value.trim()) {
      setMessage("#auth-message", "Enter the email address registered to your account.", true);
      emailInput.focus();
    } else if (emailInput && !emailInput.validity.valid) {
      setMessage("#auth-message", "Use your full registered email address, for example name@example.com. Account names are not accepted here.", true);
      emailInput.focus();
    } else if (passwordInput && !passwordInput.value) {
      setMessage("#auth-message", "Enter your account password.", true);
      passwordInput.focus();
    } else if (passwordInput && !passwordInput.validity.valid) {
      setMessage("#auth-message", "Check the password length and try again.", true);
      passwordInput.focus();
    } else {
      setMessage("#auth-message", "Check the highlighted account details and try again.", true);
    }
    return;
  }
  const data = new FormData(form);
  const email = String(data.get("email") || "").trim().toLowerCase();
  const password = String(data.get("password") || "");
  const submit = $("#auth-submit");
  const originalSubmitLabel = submit.textContent;
  authSubmitInProgress = true;
  submit.disabled = true;
  submit.textContent = "Signing in…";
  setMessage("#auth-message", "Processing…");
  try {
    if (!connected || !supabase) throw new Error("Account access is not configured. Please contact the workspace administrator.");
    if (authMode === "reset") {
      if (!email) throw new Error("Enter your account email address first.");
      const redirectTo = new URL("./", window.location.href).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setMessage("#auth-message", "If an account exists for this address, a password reset link will be sent. Check your inbox and spam folder.");
      return;
    }
    if (authMode === "recovery") {
      if (password.length < 12) throw new Error("Your new password must contain at least 12 characters.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      currentUser = null;
      forceAuthScreen = false;
      setAuthMode("signin");
      syncAuthGate();
      setMessage("#auth-message", "Password updated. Sign in using your new password.");
      return;
    }
    if (!email || !password) throw new Error("Enter both your email address and password.");
    if (authMode === "signup") {
      const fullName = String(data.get("full_name") || "").trim();
      if (!fullName) throw new Error("Enter your full name.");
      if (password.length < 12) throw new Error("Your password must contain at least 12 characters.");
      const signupRedirect = new URL(window.location.href);
      signupRedirect.hash = "";
      const invitationToken = new URLSearchParams(window.location.search).get("invite");
      if (invitationToken) signupRedirect.searchParams.set("invite", invitationToken);
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName }, emailRedirectTo: signupRedirect.toString() }
      });
      if (error) throw error;
      if (result.session) {
        forceAuthScreen = false;
        await loadConnectedData();
      } else {
        setAuthMode("signin");
        setMessage("#auth-message", "Account created. Check your email to confirm the address, then sign in.");
      }
    } else {
      const { data: signInResult, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      forceAuthScreen = false;
      setMessage("#auth-message", "Credentials accepted. Checking account security and loading your workspace…");
      const workspaceLoadTimeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Your credentials were accepted, but workspace loading is taking too long. Your account has not been locked. Refresh the page once and try again; if it repeats, report this message to the administrator.")), 20000)
      );
      await Promise.race([loadConnectedData(signInResult?.session || null), workspaceLoadTimeout]);
    }
  } catch (error) {
    let message = error?.message || "Authentication could not be completed.";
    if (/invalid login credentials/i.test(message)) {
      message = "Email or password is incorrect. Check the details, or use Forgot password to reset your password.";
    }
    setMessage("#auth-message", message, true);
  } finally {
    authSubmitInProgress = false;
    submit.disabled = false;
    submit.textContent = originalSubmitLabel;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  const isReset = mode === "reset";
  const isRecovery = mode === "recovery";
  $("#auth-title").textContent = isSignup ? "Create your account" : isReset ? "Reset your password" : isRecovery ? "Choose a new password" : "Sign in to LandDesk";
  $("#auth-subtitle").textContent = isSignup
    ? "Create an account to access the LandDesk project assurance workspace."
    : isReset
      ? "Enter your account email and we will send a secure reset link."
      : isRecovery
        ? "Choose a new password for your LandDesk account."
        : "Enter your registered account details to continue to the LandDesk project workspace.";
  $("#name-field").classList.toggle("hidden", !isSignup);
  $("#auth-full-name").required = isSignup;
  $("#email-field").classList.toggle("hidden", isRecovery);
  $("#password-field-label").classList.toggle("hidden", isReset);
  $("#forgot-password").classList.toggle("hidden", mode !== "signin");
  $("#auth-switch-prompt").textContent = isSignup ? "Already registered?" : isReset ? "Remember your password?" : "New to LandDesk?";
  $("#auth-mode-toggle").textContent = isSignup || isReset || isRecovery ? "Back to sign in" : "Create an account";
  $("#auth-message").textContent = "";
  $("#auth-email").required = !isRecovery;
  $("#auth-password").required = !isReset;
  // The 12-character minimum is a *new-password* policy (sign-up, and the
  // "choose a new password" recovery step). It must not be applied when
  // simply signing in: an existing account's password may predate this
  // policy and be shorter, and native HTML validation would otherwise block
  // that correct password from ever being submitted, locking the user out.
  $("#auth-password").minLength = isSignup || isRecovery ? 12 : 0;
  $("#auth-password").autocomplete = isSignup || isRecovery ? "new-password" : "current-password";
  $("#password-label-text").textContent = isRecovery ? "New password" : "Password";
  $("#auth-password").placeholder = isRecovery ? "Create a new password" : "Enter your password";
  $("#auth-mode-toggle").classList.toggle("hidden", isRecovery);
  $("#auth-submit").textContent = isSignup ? "Create account" : isReset ? "Send reset link" : isRecovery ? "Update password" : "Sign in";
  $("#toggle-password").setAttribute("aria-pressed", "false");
  $("#toggle-password").setAttribute("aria-label", "Show password");
  $("#toggle-password").textContent = "Show";
  $("#auth-password").type = "password";
}
function exportCsv(){const rows=[["Reference","Client","Phone","Service","District","Chiefdom","Locality","Status","Priority","Created"],...cases.map(x=>[x.reference_code,x.client_name,x.client_phone,x.service_type,x.district,x.chiefdom,x.locality,x.status,x.priority,x.created_at])];const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="salone-onestop-service-register.csv";a.click();URL.revokeObjectURL(url);}


function canAccessPilotAcceptanceCentre() {
  return Boolean(currentUser) && (isPlatformSuperAdmin || canManageWorkspaceOperations());
}

function acceptanceStatusLabel(status) {
  return status === "not-run" ? "Not run" : status.charAt(0).toUpperCase() + status.slice(1);
}

function renderPilotAcceptanceCentre() {
  const latestByScenario = new Map();
  pilotAcceptanceRows.forEach(row => { if (!latestByScenario.has(row.scenario_key)) latestByScenario.set(row.scenario_key, row); });
  const latestRows = [...latestByScenario.values()];
  $("#pilot-test-total").textContent = pilotAcceptanceScenarios.length;
  $("#pilot-test-passed").textContent = latestRows.filter(row => row.result_status === "passed").length;
  $("#pilot-test-failed").textContent = latestRows.filter(row => row.result_status === "failed").length;
  $("#pilot-test-not-run").textContent = pilotAcceptanceScenarios.length - latestRows.length;

  $("#pilot-test-scenarios").innerHTML = pilotAcceptanceScenarios.map(scenario => {
    const latest = latestByScenario.get(scenario.key);
    const status = latest?.result_status || "not-run";
    const runInfo = latest
      ? '<small>Latest run: ' + escapeHtml(formatDate(latest.tested_at)) + ' · ' + escapeHtml(latest.tested_role) + '</small>'
      : '<small>No test result has been recorded.</small>';
    return '<article class="acceptance-scenario-card">' +
      '<div class="acceptance-card-top"><span class="acceptance-group">' + escapeHtml(scenario.group) + '</span><span class="acceptance-result acceptance-result-' + status + '">' + acceptanceStatusLabel(status) + '</span></div>' +
      '<h3>' + escapeHtml(scenario.title) + '</h3><p class="acceptance-expected-copy">' + escapeHtml(scenario.expected) + '</p>' +
      '<p class="acceptance-role-copy"><strong>Required role(s):</strong> ' + escapeHtml(scenario.roles) + '</p>' + runInfo +
      (latest?.result_status === "failed" ? '<p class="acceptance-failure-note">Latest outcome requires investigation.</p>' : '') +
      '<button class="button button-outline acceptance-record-button" type="button" data-pilot-test-key="' + escapeHtml(scenario.key) + '">Record ' + (latest ? 'another result' : 'test result') + '</button></article>';
  }).join("");

  $("#pilot-test-history").innerHTML = pilotAcceptanceRows.length
    ? pilotAcceptanceRows.map(row => '<tr><td><strong>' + escapeHtml(row.scenario_title) + '</strong></td>' +
        '<td>' + escapeHtml(row.tested_role) + (row.test_account_label ? '<br><small class="muted">' + escapeHtml(row.test_account_label) + '</small>' : '') + '</td>' +
        '<td><span class="acceptance-result acceptance-result-' + escapeHtml(row.result_status) + '">' + acceptanceStatusLabel(row.result_status) + '</span></td>' +
        '<td>' + escapeHtml(formatDate(row.tested_at)) + '</td><td>' + (row.evidence_reference ? escapeHtml(row.evidence_reference) : '—') + '</td></tr>').join("")
    : '<tr><td colspan="5" class="empty-row">No test evidence has been recorded for this workspace. All scenarios remain Not run.</td></tr>';
}

async function loadPilotAcceptanceResults() {
  const status = $("#pilot-test-load-state");
  const history = $("#pilot-test-history");
  if (!pilotAcceptanceOrganizationId) {
    pilotAcceptanceRows = [];
    renderPilotAcceptanceCentre();
    status.textContent = "Choose an authorized workspace to view its test evidence.";
    return;
  }
  status.textContent = "Loading append-only test evidence…";
  history.innerHTML = '<tr><td colspan="5" class="empty-row">Loading test history…</td></tr>';
  const { data, error } = await supabase.from("pilot_acceptance_test_results")
    .select("id,scenario_key,scenario_title,tested_role,test_account_label,expected_result,actual_result,result_status,evidence_reference,notes,tested_at")
    .eq("organization_id", pilotAcceptanceOrganizationId).order("tested_at", { ascending: false }).limit(120);
  if (error) {
    pilotAcceptanceRows = [];
    renderPilotAcceptanceCentre();
    status.textContent = "Evidence could not be loaded: " + error.message;
    return;
  }
  pilotAcceptanceRows = data || [];
  status.textContent = "Showing " + pilotAcceptanceRows.length + " saved result(s). Results are immutable in this application.";
  renderPilotAcceptanceCentre();
}

async function loadPilotAcceptanceCentre() {
  const host = $("#pilot-test-scenarios");
  if (!canAccessPilotAcceptanceCentre()) {
    host.innerHTML = '<div class="empty-state">This section is restricted to platform super admins and workspace Owners/Admins.</div>';
    return;
  }
  if (!connected || !supabase) {
    host.innerHTML = '<div class="empty-state">The acceptance evidence register requires a connected Supabase session. Demo-mode records are not saved as test evidence.</div>';
    return;
  }
  host.innerHTML = '<div class="empty-state">Loading acceptance scenarios…</div>';
  const workspaceSelect = $("#pilot-test-workspace");
  const allowedIds = [...new Set(workspaceMemberships.filter(member => ["owner", "admin"].includes(member.role)).map(member => member.organization_id))];
  let orgQuery = supabase.from("organizations").select("id,name").order("name");
  if (!isPlatformSuperAdmin) {
    if (!allowedIds.length) {
      workspaceSelect.innerHTML = '<option value="">No Owner/Admin workspace membership</option>';
      host.innerHTML = '<div class="empty-state">An Owner or Admin workspace membership is required to run or inspect acceptance tests.</div>';
      return;
    }
    orgQuery = orgQuery.in("id", allowedIds);
  }
  const { data: orgRows, error: orgError } = await orgQuery;
  if (orgError) {
    workspaceSelect.innerHTML = '<option value="">Workspace list unavailable</option>';
    host.innerHTML = '<div class="empty-state">Authorized workspace list could not be loaded: ' + escapeHtml(orgError.message) + '</div>';
    return;
  }
  const organizations = orgRows || [];
  if (!organizations.length) {
    workspaceSelect.innerHTML = '<option value="">No authorized workspace</option>';
    host.innerHTML = '<div class="empty-state">No workspace is available to this account for pilot acceptance testing.</div>';
    return;
  }
  workspaceSelect.innerHTML = organizations.map(org => '<option value="' + escapeHtml(org.id) + '">' + escapeHtml(org.name || "Workspace") + '</option>').join("");
  if (!organizations.some(org => org.id === pilotAcceptanceOrganizationId)) {
    pilotAcceptanceOrganizationId = organizations.find(org => org.id === orgId)?.id || organizations[0].id;
  }
  workspaceSelect.value = pilotAcceptanceOrganizationId;
  await loadPilotAcceptanceResults();
}

function openPilotAcceptanceDialog(scenarioKey) {
  if (!canAccessPilotAcceptanceCentre() || !pilotAcceptanceOrganizationId) return;
  const scenario = pilotAcceptanceScenarios.find(item => item.key === scenarioKey);
  if (!scenario) return;
  const form = $("#pilot-test-form");
  form.reset();
  form.elements.scenario_key.value = scenario.key;
  form.elements.scenario_title.value = scenario.title;
  form.elements.expected_result.value = scenario.expected;
  form.elements.tested_role.value = scenario.roles;
  $("#pilot-test-dialog-title").textContent = scenario.title;
  $("#pilot-test-expected").textContent = scenario.expected + " " + scenario.steps;
  $("#pilot-test-form-message").textContent = "";
  const dialog = $("#pilot-test-dialog");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function closePilotAcceptanceDialog() {
  const dialog = $("#pilot-test-dialog");
  if (dialog.close) dialog.close();
  else dialog.removeAttribute("open");
}

async function submitPilotAcceptanceResult(event) {
  event.preventDefault();
  if (!canAccessPilotAcceptanceCentre() || !pilotAcceptanceOrganizationId || !connected || !supabase) {
    setMessage("#pilot-test-form-message", "Your account does not have permission to save this test result.", true);
    return;
  }
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const payload = {
    organization_id: pilotAcceptanceOrganizationId,
    scenario_key: form.elements.scenario_key.value,
    scenario_title: form.elements.scenario_title.value,
    tested_role: form.elements.tested_role.value.trim(),
    test_account_label: form.elements.test_account_label.value.trim() || null,
    expected_result: form.elements.expected_result.value,
    actual_result: form.elements.actual_result.value.trim(),
    result_status: form.elements.result_status.value,
    evidence_reference: form.elements.evidence_reference.value.trim() || null,
    notes: form.elements.notes.value.trim() || null
  };
  if (!payload.tested_role || !payload.actual_result) {
    setMessage("#pilot-test-form-message", "Enter the tested role and the actual result observed.", true);
    return;
  }
  submit.disabled = true;
  setMessage("#pilot-test-form-message", "Saving immutable test evidence…");
  const { error } = await supabase.from("pilot_acceptance_test_results").insert(payload);
  submit.disabled = false;
  if (error) {
    setMessage("#pilot-test-form-message", "Evidence was not saved: " + error.message, true);
    return;
  }
  closePilotAcceptanceDialog();
  await loadPilotAcceptanceResults();
}

function bindEvents(){
  // Bind sign-in first so optional panel setup cannot leave the login form inert.
  const authForm = $("#auth-form");
  if (authForm && !authForm.dataset.authHandlerBound) {
    // Native form submission handles both button clicks and Enter; do not submit twice.
    authForm.addEventListener("submit", handleAuthSubmit);
    authForm.dataset.authHandlerBound = "true";
  }
  $$(".nav-btn").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
  document.addEventListener("click",event=>{
    const goto=event.target.closest("[data-goto]");
    if(goto){showView(goto.dataset.goto);return;}
    const target=event.target.closest("[data-case-id]");
    if(target)openCase(target.dataset.caseId);
  });
  $("#case-dialog").addEventListener("submit",event=>{if(event.target.id==="document-upload-form")handleDocumentUpload(event);});
  $("#case-dialog").addEventListener("click",event=>{const v=event.target.closest("[data-doc-verify]"),r=event.target.closest("[data-doc-reject]");if(v)handleDocumentReview(v.dataset.docVerify,"verified");if(r)handleDocumentReview(r.dataset.docReject,"rejected");});
  $("#case-form").addEventListener("submit",async event=>{event.preventDefault();const button=$("#case-form button[type=submit]");button.disabled=true;setMessage("#form-message","Registering project work item…");try{const ref=await createCase(event.currentTarget);event.currentTarget.reset();setMessage("#form-message",`Project work item registered. Reference: ${ref}`);showView("my-cases");}catch(error){setMessage("#form-message",error.message||"Could not register the project work item.",true);}finally{button.disabled=false;}});
  $("#case-search").addEventListener("input",renderCaseTable);$("#status-filter").addEventListener("change",renderCaseTable);
  $("#pilot-test-refresh").addEventListener("click",loadPilotAcceptanceCentre);
  $("#pilot-test-workspace").addEventListener("change",event=>{pilotAcceptanceOrganizationId=event.currentTarget.value;loadPilotAcceptanceResults();});
  $("#pilot-test-scenarios").addEventListener("click",event=>{const button=event.target.closest("[data-pilot-test-key]");if(button)openPilotAcceptanceDialog(button.dataset.pilotTestKey);});
  $("#pilot-test-form").addEventListener("submit",submitPilotAcceptanceResult);
  $("#mfa-login-form").addEventListener("submit",submitLoginMfa);
  $("#mfa-login-resend").addEventListener("click",async()=>{try{await startLoginMfaChallenge();}catch(error){setMessage("#mfa-login-message",error.message,true);}});
  $("#mfa-login-factor").addEventListener("change",async event=>{loginMfaFactorId=event.currentTarget.value;try{await startLoginMfaChallenge();}catch(error){setMessage("#mfa-login-message",error.message,true);}});
  $("#mfa-start-enroll").addEventListener("click",startMfaEnrollment);
  $("#mfa-enroll-form").addEventListener("submit",submitMfaEnrollment);
  $("#mfa-cancel-enroll").addEventListener("click",()=>{$("#mfa-enrollment-panel").classList.add("hidden");mfaEnrollment=null;$("#mfa-qr-code").removeAttribute("src");$("#mfa-manual-secret").textContent="";});
  $("#mfa-factors-list").addEventListener("click",event=>{const button=event.target.closest("[data-mfa-remove]");if(button)removeMfaFactor(button.dataset.mfaRemove);});
  $("#close-pilot-test-dialog").addEventListener("click",closePilotAcceptanceDialog);
  $("#cancel-pilot-test").addEventListener("click",closePilotAcceptanceDialog);
  $("#notifications-mark-all").addEventListener("click",markAllNotificationsRead);
  $("#assignments-list").addEventListener("submit",handleAssignmentSubmit);
  $("#case-dialog").addEventListener("submit",handleRecommendationSubmit);
  $("#approval-queue-content").addEventListener("submit",handleDecisionSubmit);
  document.addEventListener("click",event=>{const print=event.target.closest("[data-print-decision]");if(print)printDecisionLetter(print.dataset.printDecision);});
  $("#notifications-list").addEventListener("click",async event=>{
    const open=event.target.closest("[data-notification-open]");
    const read=event.target.closest("[data-notification-read]");
    try{
      if(open){const id=open.dataset.notificationOpen,caseId=open.dataset.notificationCase;await markNotificationRead(id);openCase(caseId);}
      else if(read) await markNotificationRead(read.dataset.notificationRead);
    }catch(error){alert(error.message||"Notification action could not be completed.");}
  });
  $("#readiness-refresh").addEventListener("click",loadLandDeskReadinessCentre);
  $("#readiness-workspace-select").addEventListener("change",event=>{readinessOrganizationId=event.currentTarget.value;loadLandDeskReadinessCentre();});
  $("#readiness-check-grid").addEventListener("click",event=>{
    const button=event.target.closest("[data-readiness-view]");
    if(!button)return;
    if(button.dataset.readinessView==="pilot-acceptance" && readinessOrganizationId) pilotAcceptanceOrganizationId=readinessOrganizationId;
    showView(button.dataset.readinessView);
  });
  $("#invite-password-form").addEventListener("submit",async event=>{
    event.preventDefault();
    const password=$("#invite-new-password").value;
    const confirmPassword=$("#invite-confirm-password").value;
    if(password.length<12){setMessage("#invite-password-message","Use at least 12 characters.",true);return;}
    if(password!==confirmPassword){setMessage("#invite-password-message","The passwords do not match.",true);return;}
    const button=$("#invite-password-submit");button.disabled=true;
    try{
      const {error}=await supabase.auth.updateUser({password});
      if(error)throw error;
      $("#invite-password-dialog").close();
      $("#invite-password-form").reset();
      setMessage("#auth-message","Password set. Loading your authorised workspace…");
      await loadConnectedData();
    }catch(error){setMessage("#invite-password-message",error.message||"Password could not be set.",true);}
    finally{button.disabled=false;}
  });
    $("#platform-role-form").addEventListener("submit",handlePlatformRoleSubmit);
    $("#platform-system-control-form").addEventListener("submit",handlePlatformSystemControlSubmit);
    $("#platform-workspace-control-form").addEventListener("submit",handlePlatformWorkspaceControlSubmit);
    $("#platform-control-workspace").addEventListener("change",updatePlatformWorkspaceControlButton);
    $("#platform-user-control-form").addEventListener("submit",handlePlatformUserControlSubmit);
    $("#platform-control-refresh").addEventListener("click",loadPlatformControls);
  $("#platform-invite-form").addEventListener("submit",handlePlatformInviteSubmit);
  $("#platform-invite-copy").addEventListener("click",async()=>{
    const input=$("#platform-invite-link");
    try{await navigator.clipboard.writeText(input.value);setMessage("#platform-invite-message","Invitation link copied.");}
    catch(error){input.focus();input.select();setMessage("#platform-invite-message","Select and copy the invitation link manually.");}
  });
  $("#platform-invitations").addEventListener("click",event=>{
    const button=event.target.closest("[data-invite-revoke]");
    if(button)revokeWorkspaceInvitation(button.dataset.inviteRevoke);
  });
  $("#platform-workspace-select").addEventListener("change",event=>loadPlatformWorkspaceInvitations(event.currentTarget.value));
  $("#platform-workspace-select").addEventListener("change",loadPlatformWorkspaceMembers);
  $("#platform-workspaces").addEventListener("click",event=>{
    const button=event.target.closest("[data-platform-open]");
    if(!button)return;
    $("#platform-workspace-select").value=button.dataset.platformOpen;
    loadPlatformWorkspaceMembers();
    $("#platform-user-email").focus();
  });
  $("#auth-button").addEventListener("click", async () => {
    if (!currentUser || !supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) { alert(error.message); return; }
    currentUser = null;
    forceAuthScreen = false;
    await loadConnectedData();
    setAuthMode("signin");
  });
  $("#auth-mode-toggle").addEventListener("click", () => setAuthMode(authMode === "signin" ? "signup" : "signin"));
  $("#forgot-password").addEventListener("click", () => setAuthMode("reset"));
  $("#toggle-password").addEventListener("click", () => {
    const input = $("#auth-password");
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    $("#toggle-password").textContent = visible ? "Hide" : "Show";
    $("#toggle-password").setAttribute("aria-label", visible ? "Hide password" : "Show password");
    $("#toggle-password").setAttribute("aria-pressed", String(visible));
  });
  $("#demo-role-toggle").addEventListener("click",()=>{demoStaff=!demoStaff;canReview=demoStaff;$("#demo-role-toggle").textContent=demoStaff?"Disable demo officer view":"Enable demo officer view";renderOfficerDesk();});
  $("#officer-content").addEventListener("click",async event=>{const btn=event.target.closest("[data-save-status]");if(!btn)return;const id=btn.dataset.saveStatus;const status=$(`[data-status-id="${CSS.escape(id)}"]`).value;try{await updateCaseStatus(id,status);renderOfficerDesk();}catch(error){alert(error.message);}});
  $("#case-dialog").addEventListener("click",async event=>{if(event.target.id==="detail-save"){try{await updateCaseStatus(selectedCase.id,$("#detail-status").value,$("#detail-note").value.trim());$("#case-dialog").close();}catch(error){alert(error.message);}}});
  $("#close-case-dialog").addEventListener("click",()=>{const dialog=$("#case-dialog");if(dialog.close)dialog.close();else dialog.removeAttribute("open");});
  $("#export-csv").addEventListener("click",exportCsv);
}

async function init() {
  // The authentication path must not depend on optional project-workspace modules.
  const authForm = $("#auth-form");
  if (authForm && !authForm.dataset.authHandlerBound) {
    authForm.addEventListener("submit", handleAuthSubmit);
    authForm.dataset.authHandlerBound = "true";
  }
  setAuthMode("signin");

  // Bind the remaining interface defensively. An unrelated panel error must not
  // disable sign-in or prevent the Supabase client from loading.
  try { bindEvents(); }
  catch (error) { console.error("Non-authentication interface setup failed:", error); }

  // Load project operations independently after the sign-in controls are live.
  void loadProjectOperations();
  await loadSupabaseClient();
  if (connected && supabase) {
    let initialSessionSeen = false;
    let resolveInitialSession;
    const initialSessionSignal = new Promise(resolve => { resolveInitialSession = resolve; });
    const initialSessionTimer = window.setTimeout(() => resolveInitialSession(false), 18000);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        currentUser = session?.user || null;
        forceAuthScreen = true;
        setAuthMode("recovery");
        syncAuthGate();
        return;
      }

      if (event === "INITIAL_SESSION") {
        initialSessionSeen = true;
        window.clearTimeout(initialSessionTimer);
        resolveInitialSession(true);
        // Consume Supabase's restored session directly, rather than invoking
        // getSession() again during the initial auth bootstrap.
        setTimeout(() => loadConnectedData(session || null), 0);
        return;
      }

      if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") return;

      if (event === "SIGNED_OUT") {
        currentUser = null;
        forceAuthScreen = false;
        setTimeout(() => loadConnectedData(null), 0);
        return;
      }

      if (event === "SIGNED_IN") {
        if (session?.user?.id && currentUser?.id === session.user.id && !forceAuthScreen) return;
        setTimeout(() => loadConnectedData(session || null), 0);
      }
    });

    const receivedInitialSession = await initialSessionSignal;
    if (!receivedInitialSession && !initialSessionSeen) {
      setAuthProgress("Supabase did not finish restoring the saved session.");
      setMessage("#auth-message",
        "Supabase Auth did not complete its initial session check within 18 seconds. The workspace remains closed. Check the network connection and retry; your account and MFA settings have not been changed.",
        true);
    }
  } else {
    updateChrome();
    syncAuthGate();
    setMessage("#auth-message", supabaseLoadError?.message || "Account access is not connected. Check the app configuration and refresh the page.", true);
    const state = $("#connection-state");
    if (state) state.innerHTML = "<i class='is-error'></i> Sign-in service unavailable";
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(err => console.warn("Service worker:", err));
  }
}
init().catch(error=>{console.error("Application startup failed:",error);setMessage("#auth-message","The application could not finish loading. Refresh the page and try again. If this continues, contact the platform administrator.",true);const state=$("#connection-state");if(state)state.innerHTML="<i class='is-error'></i> Setup issue";});
