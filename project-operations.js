import { buildProjectAssuranceReport, getProjectAssuranceMetrics, getProjectReadinessChecks, PROJECT_ROLE_PERMISSIONS, projectRoleHasCapability, toProjectAssuranceCSV } from "./project-assurance.mjs";

const $ = (selector, root = document) => root.querySelector(selector);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[char]));
const dateLabel = value => value ? new Date(value + (String(value).length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-SL",{year:"numeric",month:"short",day:"numeric"}) : "—";
// Rounds to the nearest 5% step so progress bars can use a fixed CSS width/height
// utility class (styles.css .pw-N / .ph-N) instead of an inline "style" attribute,
// which keeps the page compatible with a strict style-src Content-Security-Policy.
const pctClass = (value, prefix = "pw") => prefix + "-" + Math.max(0, Math.min(100, Math.round((Number(value) || 0) / 5) * 5));
const WORKSTREAMS = [
  ["land_access","Project land-access coordination"],
  ["affected_asset","Affected-asset and impact verification"],
  ["consultation","Consultation and disclosure follow-up"],
  ["compensation_followup","Compensation progress follow-up"],
  ["rap_action","RAP action tracking"],
  ["lrp_action","Livelihood-restoration action tracking"],
  ["other","Other project work"]
];
const WORK_STATUSES = ["Open","In progress","Waiting for evidence","Completed","On hold","Cancelled"];
const RESPONSIBILITY_AREAS = [
  ["land_access_coordination","Land-access coordination"],["survey_and_mapping_referral","Survey and mapping referral"],
  ["environmental_social_safeguards","Environmental and social safeguards"],["resettlement_planning","Resettlement planning"],
  ["consultation_and_disclosure","Consultation and disclosure"],["valuation_reference_coordination","Valuation-reference coordination"],
  ["grievance_referral_coordination","Grievance referral coordination"],["construction_interface","Construction interface"],
  ["monitoring_and_reporting","Monitoring and reporting"],["other","Other"]
];
const RESPONSIBILITY_STATUSES = ["proposed","confirmed","active","completed","referred","on_hold"];
const COMMITMENT_STATUSES = ["Planned","In progress","Awaiting evidence","Completed","On hold","Cancelled"];
const MEMBER_ROLES = [
  ["project_manager","Project Manager"],
  ["resettlement_lead","Resettlement Lead"],
  ["social_safeguards","Social Safeguards Officer"],
  ["community_liaison","Community Liaison"],
  ["document_controller","Document Controller"],
  ["auditor","Auditor (read-only)"]
];
const TABS = [
  ["assurance","Assurance dashboard"],
  ["readiness","Readiness review"],
  ["work-items","Work items"],
  ["sites","Project sites"],
  ["assets","Asset references"],
  ["consultations","Consultations"],
  ["commitments","RAP / LRP commitments"],
  ["compensation","Compensation progress"],
  ["monitoring","Independent monitoring & verification"],
  ["responsibilities","Institutional responsibility matrix"],
  ["risks","Risk and issue register"],
  ["evidence","Evidence"],
  ["team","Project team"],
  ["activity","Activity history"]
];

export function createProjectOperations(context) {
  const state = {
    projects: [], activeProject: null, workItems: [], sites: [], assets: [], consultations: [],
    commitments: [], compensation: [], monitoringFindings: [], correctiveActions: [], responsibilities: [], risks: [], members: [], evidence: [], activity: [],
    workspacePeople: [], portfolio: [], tab: "assurance", loading: false
  };
  const root = () => $("#project-ops-root");
  const supabase = () => context.getSupabase();
  const user = () => context.getUser();
  const orgId = () => context.getOrgId();
  const workspaceAdmin = () => Boolean(context.canManage());
  const memberRole = () => state.members.find(member => member.user_id === user()?.id)?.role || null;
  const projectCan = capability => projectRoleHasCapability(memberRole(), capability, workspaceAdmin());
  const canManageTeam = () => workspaceAdmin();
  const canWriteWork = () => projectCan("work");
  const canWriteSites = () => projectCan("sites");
  const canWriteAssets = () => projectCan("assets");
  const canWriteCommitments = () => projectCan("commitments");
  const canWriteCompensation = () => projectCan("commitments");
  const canWriteResponsibilities = () => projectCan("responsibilities");
  const canWriteRisks = () => projectCan("work");
  const canWriteEvidence = () => projectCan("evidence");
  const host = () => root();

  function message(text, isError = false) {
    const node = $("#project-ops-message");
    if (!node) return;
    node.textContent = text || "";
    node.classList.toggle("error", Boolean(isError));
    node.classList.toggle("success", Boolean(text) && !isError);
  }

  function projectLocation(project) {
    const parts = [...(project.districts || []), ...(project.communities || [])].filter(Boolean);
    return parts.length ? parts.join(" · ") : "Location not recorded";
  }

  function renderProjectList() {
    const list = $("#project-list");
    if (!list) return;
    if (!state.projects.length) {
      list.innerHTML = '<div class="project-empty-list"><strong>No projects registered.</strong><p>Create a project workspace to begin organising its land-access and resettlement work.</p></div>';
      return;
    }
    list.innerHTML = state.projects.map(project => `
      <button class="project-list-card ${state.activeProject?.id === project.id ? "active" : ""}" type="button" data-project-open="${escapeHtml(project.id)}">
        <span class="project-list-code">${escapeHtml(project.project_code)}</span>
        <strong>${escapeHtml(project.name)}</strong>
        <small>${escapeHtml(projectLocation(project))}</small>
        <span class="project-state-chip">${escapeHtml(project.status.replaceAll("_"," "))}</span>
      </button>`).join("");
  }

  function renderEmptyWorkspace() {
    const empty = $("#project-ops-empty");
    const workspace = $("#project-workspace");
    if (!empty || !workspace) return;
    const hasProjects = state.projects.length > 0;
    empty.hidden = hasProjects;
    workspace.hidden = !hasProjects;
    if (!hasProjects) {
      empty.innerHTML = `
        <div class="project-empty-icon">＋</div>
        <h3>Start with a project</h3>
        <p>Register a development project first. Its work items, consultations, commitments, team and evidence will remain separated from other projects.</p>
        ${workspaceAdmin() ? '<button class="button button-primary" type="button" id="project-empty-create">Register first project</button>' : '<small>Ask your workspace Owner or Administrator to register the first project.</small>'}
      `;
    }
  }

  function renderProjectHeader() {
    const project = state.activeProject;
    const header = $("#project-workspace-header");
    if (!project || !header) return;
    const openItems = state.workItems.filter(item => !["Completed","Cancelled"].includes(item.status)).length;
    const followups = state.consultations.filter(item => item.follow_up_required).length;
    const openCommitments = state.commitments.filter(item => !["Completed","Cancelled"].includes(item.status)).length;
    header.innerHTML = `
      <div class="project-title-row">
        <div><span class="eyebrow">${escapeHtml(project.project_code)} · ${escapeHtml(project.sector.replaceAll("_"," "))}</span><h2>${escapeHtml(project.name)}</h2><p>${escapeHtml(project.proponent)} ${project.implementation_unit ? "· " + escapeHtml(project.implementation_unit) : ""}</p></div>
        <span class="project-state-chip">${escapeHtml(project.status.replaceAll("_"," "))}</span>
      </div>
      <p class="project-description">${escapeHtml(project.description || "No project description has been added.")}</p>
      <div class="project-meta-row"><span><b>Location</b> ${escapeHtml(projectLocation(project))}</span><span><b>Sites</b> ${state.sites.length}</span><span><b>Asset references</b> ${state.assets.length}</span><span><b>Start</b> ${dateLabel(project.start_date)}</span><span><b>Target end</b> ${dateLabel(project.end_date)}</span></div>
      <div class="project-kpi-row">
        <div><strong>${state.workItems.length}</strong><small>Total work items</small><b>${openItems} open</b></div>
        <div><strong>${state.consultations.length}</strong><small>Consultation records</small><b>${followups} follow-ups flagged</b></div>
        <div><strong>${state.commitments.length}</strong><small>RAP / LRP commitments</small><b>${openCommitments} open</b></div>
        <div><strong>${state.evidence.length}</strong><small>Evidence files</small><b>Private project records</b></div>
      </div>`;
  }

  function renderTabs() {
    const bar = $("#project-tab-bar");
    if (!bar) return;
    bar.innerHTML = TABS.map(([key,label]) => `
      <button type="button" class="project-tab ${state.tab === key ? "active" : ""}" data-project-tab="${key}">${label}</button>`).join("");
  }

  function renderWorkItems() {
    const options = state.members.map(member => `<option value="${escapeHtml(member.user_id)}">${escapeHtml(member.full_name || member.email_label || member.user_id.slice(0,8))} · ${escapeHtml(member.role.replaceAll("_"," "))}</option>`).join("");
    const form = canWriteWork() ? `
      <form id="project-work-item-form" class="project-form">
        <div class="project-form-heading"><h3>Add a project work item</h3><p>Assign an operational action and monitor its status. This does not create a statutory decision.</p></div>
        <div class="project-form-grid">
          <label>Workstream<select name="workstream" required>${WORKSTREAMS.map(([value,label])=>`<option value="${value}">${label}</option>`).join("")}</select></label>
          <label>Priority<select name="priority"><option>Normal</option><option>High</option><option>Urgent</option></select></label>
          <label class="project-grid-wide">Work item title<input name="title" required maxlength="180" placeholder="e.g. Confirm outstanding asset evidence"></label>
          <label>Description<textarea name="description" rows="2" maxlength="5000" placeholder="Describe the action and expected evidence."></textarea></label>
          <label>Assign to<select name="assigned_to"><option value="">Unassigned</option>${options}</select></label>
          <label>Internal due date<input name="due_date" type="date"></label>
          <label>External reference <span class="optional">(optional)</span><input name="external_reference" maxlength="180" placeholder="Approved project or authority reference"></label>
        </div>
        <button class="button button-primary" type="submit">Add work item</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role is read-only for work-item creation and updates.</div>';
    const cards = state.workItems.length ? state.workItems.map(item => `
      <article class="project-record-card">
        <div class="project-record-top"><span class="eyebrow">${escapeHtml(item.reference_code)} · ${escapeHtml(WORKSTREAMS.find(x=>x[0]===item.workstream)?.[1] || item.workstream)}</span><span class="status ${item.status.toLowerCase().replaceAll(" ","-")}">${escapeHtml(item.status)}</span></div>
        <h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.description || "No additional description.")}</p>
        <div class="project-record-meta"><span>Assigned: ${escapeHtml(state.members.find(m=>m.user_id===item.assigned_to)?.full_name || (item.assigned_to ? "Project member" : "Unassigned"))}</span><span>Due: ${dateLabel(item.due_date)}</span><span>Priority: ${escapeHtml(item.priority)}</span></div>
        ${canWriteWork() ? `<form class="project-status-form" data-workitem-status-form data-record-id="${escapeHtml(item.id)}"><label>Update status<select name="status">${WORK_STATUSES.map(status=>`<option ${status===item.status?"selected":""}>${status}</option>`).join("")}</select></label><button class="button button-outline" type="submit">Save status</button></form>` : ""}
      </article>`).join("") : '<div class="project-empty-list"><strong>No work items yet.</strong><p>Add the first project action above.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }

  function renderConsultations() {
    const form = canWriteWork() ? `
      <form id="project-consultation-form" class="project-form">
        <div class="project-form-heading"><h3>Record a consultation or disclosure event</h3><p>Record event-level information and aggregate attendance only. Do not enter attendee names, NINs or personal complaint narratives.</p></div>
        <div class="project-form-grid">
          <label>Event type<select name="event_type"><option value="community_meeting">Community meeting</option><option value="disclosure_session">Disclosure session</option><option value="focus_group">Focus group</option><option value="public_notice">Public notice</option><option value="follow_up">Follow-up meeting</option><option value="other">Other</option></select></label>
          <label>Event date<input name="event_date" type="date" required></label>
          <label>District<input name="district" maxlength="120" placeholder="District"></label>
          <label>Community / locality<input name="community" required maxlength="180" placeholder="Community or locality"></label>
          <label>Meeting location<input name="location_description" maxlength="300" placeholder="General location only"></label>
          <label>Languages used<input name="languages_used" maxlength="250" placeholder="e.g. Krio, Mende"></label>
          <label>Topic<input name="topic" required maxlength="300" placeholder="Consultation topic or disclosed matter"></label>
          <label>Aggregate participant count<input name="participants_total" type="number" min="0" max="10000" value="0"></label>
          <label class="project-grid-wide">Summary<textarea name="summary" required minlength="10" maxlength="5000" rows="3" placeholder="Summarise information shared, issues raised at group level and agreed next steps. Avoid identifying individuals."></textarea></label>
          <label class="project-grid-check"><input type="checkbox" name="follow_up_required"> Follow-up is required</label>
          <label>Follow-up summary<input name="follow_up_summary" maxlength="2000" placeholder="Action required (optional)"></label>
          <label>External reference<input name="external_reference" maxlength="180" placeholder="Minutes / project reference"></label>
        </div>
        <button class="button button-primary" type="submit">Save consultation record</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role is read-only for consultation records.</div>';
    const cards = state.consultations.length ? state.consultations.map(item => `
      <article class="project-record-card">
        <div class="project-record-top"><span class="eyebrow">${escapeHtml(item.event_type.replaceAll("_"," "))} · ${dateLabel(item.event_date)}</span><span class="project-state-chip">${item.follow_up_required ? "Follow-up required" : "Recorded"}</span></div>
        <h4>${escapeHtml(item.topic)}</h4><p>${escapeHtml(item.summary)}</p>
        <div class="project-record-meta"><span>${escapeHtml(item.community)}${item.district ? ", " + escapeHtml(item.district) : ""}</span><span>${Number(item.participants_total || 0)} participants (aggregate)</span><span>${escapeHtml((item.languages_used || []).join(", ") || "Languages not recorded")}</span></div>
        ${item.follow_up_summary ? `<small class="project-followup-note">Follow-up: ${escapeHtml(item.follow_up_summary)}</small>` : ""}
      </article>`).join("") : '<div class="project-empty-list"><strong>No consultation events recorded.</strong><p>Use this register for event-level records and follow-up, not a replacement grievance channel.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }

  function renderCommitments() {
    const form = canWriteCommitments() ? `
      <form id="project-commitment-form" class="project-form">
        <div class="project-form-heading"><h3>Add a RAP / LRP commitment</h3><p>Track an approved plan commitment and its evidence. LandDesk does not approve the plan or determine legal entitlements.</p></div>
        <div class="project-form-grid">
          <label>Plan type<select name="plan_type"><option value="RAP">Resettlement Action Plan (RAP)</option><option value="LRP">Livelihood Restoration Plan (LRP)</option><option value="other">Other approved project plan</option></select></label>
          <label>Commitment code<input name="commitment_code" required maxlength="60" placeholder="e.g. RAP-001"></label>
          <label class="project-grid-wide">Commitment title<input name="title" required maxlength="180" placeholder="Describe the approved commitment"></label>
          <label>Description<textarea name="description" rows="2" maxlength="5000" placeholder="Project implementation action and expected evidence"></textarea></label>
          <label>Responsible party<input name="responsible_party" maxlength="180" placeholder="Team, contractor or responsible organisation"></label>
          <label>Milestone<input name="milestone" maxlength="180" placeholder="Plan milestone"></label>
          <label>Internal due date<input name="due_date" type="date"></label>
          <label>Status<select name="status">${COMMITMENT_STATUSES.map(status=>`<option>${status}</option>`).join("")}</select></label>
          <label>External approval reference<input name="external_approval_reference" maxlength="180" placeholder="Authorised approval reference"></label>
          <label>Evidence reference<input name="evidence_reference" maxlength="300" placeholder="Evidence or document reference"></label>
        </div>
        <button class="button button-primary" type="submit">Save plan commitment</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role is read-only for RAP / LRP commitment management.</div>';
    const cards = state.commitments.length ? state.commitments.map(item => `
      <article class="project-record-card">
        <div class="project-record-top"><span class="eyebrow">${escapeHtml(item.plan_type)} · ${escapeHtml(item.commitment_code)}</span><span class="status ${item.status.toLowerCase().replaceAll(" ","-")}">${escapeHtml(item.status)}</span></div>
        <h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.description || "No additional detail.")}</p>
        <div class="project-record-meta"><span>Responsible: ${escapeHtml(item.responsible_party || "Not assigned")}</span><span>Milestone: ${escapeHtml(item.milestone || "Not recorded")}</span><span>Due: ${dateLabel(item.due_date)}</span></div>
        <div class="project-record-meta"><span>External approval: ${escapeHtml(item.external_approval_reference || "Not recorded")}</span><span>Evidence: ${escapeHtml(item.evidence_reference || "Not recorded")}</span></div>
        ${canWriteCommitments() ? `<form class="project-status-form" data-commitment-status-form data-record-id="${escapeHtml(item.id)}"><label>Update progress<select name="status">${COMMITMENT_STATUSES.map(status=>`<option ${status===item.status?"selected":""}>${status}</option>`).join("")}</select></label><button class="button button-outline" type="submit">Save status</button></form>` : ""}
      </article>`).join("") : '<div class="project-empty-list"><strong>No plan commitments yet.</strong><p>Add commitments from an approved project RAP or LRP. Draft rules must not be treated as binding requirements.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }


  function exportCompensationCSV() {
    const columns=["record_code","compensation_category","title","plan_type","approval_reference","funding_source","currency_code","approved_aggregate_amount","reported_aggregate_paid_amount","aggregate_cases_count","reported_completed_cases_count","funding_status","delivery_status","responsible_party","target_date","external_payment_batch_reference","reconciliation_reference","evidence_reference"];
    const quote=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
    const rows=[columns.join(","),...state.compensation.map(row=>columns.map(key=>quote(row[key])).join(","))];
    const code=String(state.activeProject?.project_code||"project").replace(/[^a-z0-9_-]/gi,"-");
    downloadReportFile("landdesk-"+code+"-compensation-progress.csv",rows.join("\r\n"),"text/csv;charset=utf-8");
    message("Compensation progress CSV exported. Treat it as a project-confidential record.");
  }

  function renderCompensation() {
    const money=(amount,currency)=>new Intl.NumberFormat("en-SL",{style:"currency",currency:currency||"SLE",maximumFractionDigits:2}).format(Number(amount||0));
    const form=canWriteCompensation()?'<form id="project-compensation-form" class="project-form"><div class="project-form-heading"><h3>Register compensation progress batch</h3><p>Use approved plan and institutional batch references. Enter project-level aggregate figures only. Never enter beneficiary names, NINs, household details, bank details or individual entitlements.</p></div><div class="project-form-grid"><label>Tracking reference<input name="record_code" required maxlength="60" placeholder="e.g. COMP-001"></label><label>Category<select name="compensation_category"><option value="land_access">Land access</option><option value="structure">Structures</option><option value="crop_tree">Crops and trees</option><option value="livelihood_restoration">Livelihood restoration</option><option value="relocation_support">Relocation support</option><option value="community_asset">Community assets</option><option value="other">Other</option></select></label><label class="project-grid-wide">Title<input name="title" required maxlength="180"></label><label class="project-grid-wide">Description<textarea name="description" required minlength="5" maxlength="3000"></textarea></label><label>Approved plan<select name="plan_type"><option value="RAP">RAP</option><option value="LRP">LRP</option><option value="other">Other</option></select></label><label>Approval reference<input name="approval_reference" required maxlength="180"></label><label>Funding source<input name="funding_source" required maxlength="180"></label><label>Currency<select name="currency_code"><option value="SLE">SLE</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option></select></label><label>Approved aggregate amount<input name="approved_aggregate_amount" type="number" min="0" step="0.01" required value="0"></label><label>Reported aggregate paid amount<input name="reported_aggregate_paid_amount" type="number" min="0" step="0.01" required value="0"></label><label>Aggregate cases in batch<input name="aggregate_cases_count" type="number" min="0" step="1" required value="0"></label><label>Reported completed cases<input name="reported_completed_cases_count" type="number" min="0" step="1" required value="0"></label><label>Funding status<select name="funding_status"><option value="not_confirmed">Not confirmed</option><option value="requested">Requested</option><option value="partially_available">Partially available</option><option value="available">Available</option><option value="delayed">Delayed</option><option value="not_applicable">Not applicable</option></select></label><label>Delivery status<select name="delivery_status"><option value="planned">Planned</option><option value="verification_pending">Verification pending</option><option value="ready_for_payment">Ready for payment</option><option value="payment_in_progress">Payment in progress</option><option value="reported_completed">Reported completed</option><option value="reconciliation_pending">Reconciliation pending</option><option value="reconciled">Reconciled</option><option value="on_hold">On hold</option></select></label><label>Responsible party<input name="responsible_party" required maxlength="180"></label><label>Target date<input name="target_date" type="date"></label><label>External payment batch reference<input name="external_payment_batch_reference" maxlength="180"></label><label>Reconciliation reference<input name="reconciliation_reference" maxlength="180"></label><label>Evidence reference<input name="evidence_reference" maxlength="300"></label><label class="project-grid-wide">Notes<textarea name="notes" maxlength="2000"></textarea></label></div><button class="button button-primary" type="submit">Save compensation progress</button></form>':'<div class="notice info project-inline-notice">Your project role is read-only for compensation progress.</div>';
    const totals=state.compensation.reduce((a,r)=>{a.approved+=Number(r.approved_aggregate_amount||0);a.paid+=Number(r.reported_aggregate_paid_amount||0);a.cases+=Number(r.aggregate_cases_count||0);a.completed+=Number(r.reported_completed_cases_count||0);return a;},{approved:0,paid:0,cases:0,completed:0});
    const cards=state.compensation.length?state.compensation.map(r=>'<article class="project-record-card"><div class="project-record-top"><span class="eyebrow">'+escapeHtml(r.record_code)+' · '+escapeHtml(r.compensation_category.replaceAll("_"," "))+'</span><span class="status">'+escapeHtml(r.delivery_status.replaceAll("_"," "))+'</span></div><h4>'+escapeHtml(r.title)+'</h4><p>'+escapeHtml(r.description)+'</p><div class="project-record-meta"><span>Approved aggregate: '+escapeHtml(money(r.approved_aggregate_amount,r.currency_code))+'</span><span>Reported paid: '+escapeHtml(money(r.reported_aggregate_paid_amount,r.currency_code))+'</span><span>Cases reported complete: '+Number(r.reported_completed_cases_count)+' / '+Number(r.aggregate_cases_count)+'</span><span>Funding: '+escapeHtml(r.funding_status.replaceAll("_"," "))+'</span><span>Target: '+dateLabel(r.target_date)+'</span></div><div class="project-record-meta"><span>Approval: '+escapeHtml(r.approval_reference)+'</span><span>Payment batch: '+escapeHtml(r.external_payment_batch_reference||"—")+'</span><span>Reconciliation: '+escapeHtml(r.reconciliation_reference||"—")+'</span></div><p>Responsible: '+escapeHtml(r.responsible_party)+' · Evidence: '+escapeHtml(r.evidence_reference||"—")+'</p>'+(canWriteCompensation()?'<form class="project-status-form" data-compensation-status-form data-record-id="'+escapeHtml(r.id)+'"><label>Reported aggregate paid<input name="reported_aggregate_paid_amount" type="number" min="0" max="'+Number(r.approved_aggregate_amount)+'" step="0.01" value="'+Number(r.reported_aggregate_paid_amount)+'"></label><label>Reported completed cases<input name="reported_completed_cases_count" type="number" min="0" max="'+Number(r.aggregate_cases_count)+'" step="1" value="'+Number(r.reported_completed_cases_count)+'"></label><label>Funding status<select name="funding_status">'+["not_confirmed","requested","partially_available","available","delayed","not_applicable"].map(v=>'<option value="'+v+'" '+(v===r.funding_status?'selected':'')+'>'+v.replaceAll("_"," ")+'</option>').join("")+'</select></label><label>Delivery status<select name="delivery_status">'+["planned","verification_pending","ready_for_payment","payment_in_progress","reported_completed","reconciliation_pending","reconciled","on_hold"].map(v=>'<option value="'+v+'" '+(v===r.delivery_status?'selected':'')+'>'+v.replaceAll("_"," ")+'</option>').join("")+'</select></label><label>Reconciliation reference<input name="reconciliation_reference" maxlength="180" value="'+escapeHtml(r.reconciliation_reference||"")+'"></label><button class="button button-outline" type="submit">Update progress</button></form>':'')+'</article>').join(""):'<div class="project-empty-list"><strong>No compensation progress batches recorded.</strong><p>Only create a batch when there is an authorised project plan and traceable external reference.</p></div>';
    const currencyTotals={};state.compensation.forEach(r=>{const c=r.currency_code||"SLE";currencyTotals[c]??={approved:0,paid:0};currencyTotals[c].approved+=Number(r.approved_aggregate_amount||0);currencyTotals[c].paid+=Number(r.reported_aggregate_paid_amount||0);});
    const currencySummary=Object.entries(currencyTotals).map(([c,v])=>'<div class="project-record-meta"><span>'+escapeHtml(c)+' approved aggregate: '+escapeHtml(money(v.approved,c))+'</span><span>'+escapeHtml(c)+' reported paid: '+escapeHtml(money(v.paid,c))+'</span></div>').join("");
    const summary='<div class="project-assurance-metrics">'+assuranceMetricCard("Tracking batches",state.compensation.length,"Project-level records","neutral")+assuranceMetricCard("Reported completed cases",totals.completed,totals.cases+" aggregate cases","neutral")+'</div>'+currencySummary;
    return '<div class="project-assurance-toolbar"><div><span class="eyebrow">FINANCIAL DELIVERY MONITORING</span><h3>Compensation and funding progress</h3><p>Figures are project-level aggregates as entered by authorised staff. They are not independently verified payment confirmations.</p></div><div class="project-report-actions"><button class="button button-outline" type="button" data-compensation-export>Export CSV</button></div></div>'+summary+form+'<div class="project-record-list">'+cards+'</div><div class="notice warning">LandDesk does not calculate or determine individual entitlements, validate beneficiary identity, approve compensation, instruct financial institutions or authorise payments. Verify all figures against the competent institution’s official financial and payment records.</div>';
  }

  function renderSites() {
    const form = canWriteSites() ? `
      <form id="project-site-form" class="project-form">
        <div class="project-form-heading"><h3>Register a project site or work area</h3><p>Use district, chiefdom, community and approved external map references only. This is not a cadastral parcel or boundary register.</p></div>
        <div class="project-form-grid">
          <label>Site code<input name="site_code" required maxlength="60" placeholder="e.g. SITE-001"></label>
          <label>Site name<input name="name" required maxlength="180" placeholder="Project site or work area name"></label>
          <label>Site type<select name="site_type"><option value="construction_footprint">Construction footprint</option><option value="access_corridor">Access corridor</option><option value="easement_reference">Easement reference</option><option value="resettlement_site_reference">Resettlement site reference</option><option value="borrow_pit_quarry">Borrow pit / quarry</option><option value="other">Other</option></select></label>
          <label>District<input name="district" maxlength="120" placeholder="District"></label>
          <label>Chiefdom<input name="chiefdom" maxlength="120" placeholder="Chiefdom"></label>
          <label>Community / locality<input name="community" maxlength="180" placeholder="Community or locality"></label>
          <label>General location description<input name="location_description" maxlength="500" placeholder="Non-sensitive administrative location"></label>
          <label>External site reference<input name="external_site_reference" maxlength="180" placeholder="Approved project / authority reference"></label>
          <label>External map reference<input name="external_map_reference" maxlength="300" placeholder="Approved map sheet or map reference"></label>
          <label>Status<select name="status"><option value="planning">Planning</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="closed">Closed</option></select></label>
          <label class="project-grid-wide">Description<textarea name="description" rows="2" maxlength="2000" placeholder="Describe the project work area without recording legal boundary claims."></textarea></label>
        </div>
        <button class="button button-primary" type="submit">Save project site</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role is read-only for project-site records.</div>';
    const cards = state.sites.length ? state.sites.map(site => `
      <article class="project-record-card">
        <div class="project-record-top"><span class="eyebrow">${escapeHtml(site.site_code)} · ${escapeHtml(site.site_type.replaceAll("_"," "))}</span><span class="project-state-chip">${escapeHtml(site.status)}</span></div>
        <h4>${escapeHtml(site.name)}</h4>
        <p>${escapeHtml(site.description || site.location_description || "No site description recorded.")}</p>
        <div class="project-record-meta"><span>${escapeHtml([site.district,site.chiefdom,site.community].filter(Boolean).join(" · ") || "Administrative location not recorded")}</span><span>External site ref: ${escapeHtml(site.external_site_reference || "—")}</span><span>Map ref: ${escapeHtml(site.external_map_reference || "—")}</span></div>
        ${canWriteSites() ? `<form class="project-status-form" data-site-status-form data-record-id="${escapeHtml(site.id)}"><label>Update site status<select name="status">${["planning","active","inactive","closed"].map(status=>`<option value="${status}" ${status===site.status?"selected":""}>${status}</option>`).join("")}</select></label><button class="button button-outline" type="submit">Save status</button></form>` : ""}
      </article>`).join("") : '<div class="project-empty-list"><strong>No project sites recorded.</strong><p>Register approved project work areas and administrative location references here. Do not enter title boundaries or private landowner details.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }

  function renderAssets() {
    const siteOptions = state.sites.map(site=>`<option value="${escapeHtml(site.id)}">${escapeHtml(site.site_code)} · ${escapeHtml(site.name)}</option>`).join("");
    const form = canWriteAssets() ? `
      <form id="project-asset-form" class="project-form">
        <div class="project-form-heading"><h3>Add an affected-asset reference</h3><p>Use a project-generated reference only. Do not enter a person's name, NIN, household details, asset value or compensation amount.</p></div>
        <div class="project-form-grid">
          <label>Asset reference<input name="asset_reference" required maxlength="80" placeholder="e.g. AST-001"></label>
          <label>Project site<select name="site_id"><option value="">Not linked to a registered site</option>${siteOptions}</select></label>
          <label>Asset category<select name="asset_category"><option value="structure">Structure</option><option value="crop">Crop</option><option value="tree">Tree</option><option value="business_activity">Business activity</option><option value="land_use">Land use reference</option><option value="community_infrastructure">Community infrastructure</option><option value="other">Other</option></select></label>
          <label>Impact type<select name="impact_type"><option value="temporary_access">Temporary access</option><option value="permanent_acquisition_reference">Permanent acquisition reference</option><option value="physical_displacement_reference">Physical displacement reference</option><option value="economic_displacement_reference">Economic displacement reference</option><option value="access_restriction">Access restriction</option><option value="other">Other</option></select></label>
          <label>District<input name="district" maxlength="120" placeholder="District"></label>
          <label>Community / locality<input name="community" maxlength="180" placeholder="Community or locality"></label>
          <label>External survey reference<input name="external_survey_reference" maxlength="180" placeholder="Approved survey / field record ID"></label>
          <label>External valuation reference<input name="external_valuation_reference" maxlength="180" placeholder="Approved valuation reference only"></label>
          <label>External land-record reference<input name="external_land_record_reference" maxlength="180" placeholder="Official record number, if authorised"></label>
          <label>Evidence status<select name="evidence_status"><option value="identified">Identified</option><option value="evidence_requested">Evidence requested</option><option value="external_reference_recorded">External reference recorded</option><option value="referred_to_authority">Referred to authority</option><option value="follow_up_required">Follow-up required</option></select></label>
          <label class="project-grid-wide">Non-sensitive asset description<textarea name="description" rows="2" maxlength="2000" placeholder="Describe the category and project impact reference. Avoid names, personal details and valuation amounts."></textarea></label>
          <label class="project-grid-wide">Follow-up note<input name="follow_up_note" maxlength="1000" placeholder="Next evidence action or external reference needed"></label>
        </div>
        <button class="button button-primary" type="submit">Save asset reference</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role is read-only for affected-asset references.</div>';
    const cards = state.assets.length ? state.assets.map(asset=>`
      <article class="project-record-card">
        <div class="project-record-top"><span class="eyebrow">${escapeHtml(asset.asset_reference)} · ${escapeHtml(asset.asset_category.replaceAll("_"," "))}</span><span class="project-state-chip">${escapeHtml(asset.evidence_status.replaceAll("_"," "))}</span></div>
        <h4>${escapeHtml(asset.impact_type.replaceAll("_"," "))}</h4>
        <p>${escapeHtml(asset.description || "No non-sensitive description recorded.")}</p>
        <div class="project-record-meta"><span>Site: ${escapeHtml(state.sites.find(site=>site.id===asset.site_id)?.name || "Not linked")}</span><span>Location: ${escapeHtml([asset.district,asset.community].filter(Boolean).join(" · ") || "Not recorded")}</span></div>
        <div class="project-record-meta"><span>Survey ref: ${escapeHtml(asset.external_survey_reference || "—")}</span><span>Valuation ref: ${escapeHtml(asset.external_valuation_reference || "—")}</span><span>Land record ref: ${escapeHtml(asset.external_land_record_reference || "—")}</span></div>
        ${asset.follow_up_note ? `<small class="project-followup-note">Follow-up: ${escapeHtml(asset.follow_up_note)}</small>` : ""}
        ${canWriteAssets() ? `<form class="project-status-form" data-asset-status-form data-record-id="${escapeHtml(asset.id)}"><label>Update evidence status<select name="evidence_status">${["identified","evidence_requested","external_reference_recorded","referred_to_authority","follow_up_required","archived"].map(status=>`<option value="${status}" ${status===asset.evidence_status?"selected":""}>${status.replaceAll("_"," ")}</option>`).join("")}</select></label><button class="button button-outline" type="submit">Save status</button></form>` : ""}
      </article>`).join("") : '<div class="project-empty-list"><strong>No asset references recorded.</strong><p>Use a project-generated reference and link authorised external survey or valuation records. LandDesk does not verify legal title or calculate compensation.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }

  function renderEvidence() {
    const parentOptions = [
      ["project",state.activeProject.id,"Project record"],
      ...state.workItems.map(item=>["work_item",item.id,`Work item · ${item.reference_code}`]),
      ...state.consultations.map(item=>["consultation",item.id,`Consultation · ${item.topic}`]),
      ...state.commitments.map(item=>["commitment",item.id,`Commitment · ${item.commitment_code}`]),
      ...state.sites.map(item=>["project_site",item.id,`Site · ${item.site_code}`]),
      ...state.assets.map(item=>["affected_asset",item.id,`Asset · ${item.asset_reference}`])
    ];
    const form = canWriteEvidence() ? `
      <form id="project-evidence-form" class="project-form">
        <div class="project-form-heading"><h3>Add private project evidence</h3><p>PDF, JPEG or PNG only, up to 10 MB. Store only approved project records; do not upload NINs, biometric data or unrestricted household files.</p></div>
        <div class="project-form-grid">
          <label>Attach to<select name="parent_key">${parentOptions.map(([type,id,label])=>`<option value="${type}:${id}">${escapeHtml(label)}</option>`).join("")}</select></label>
          <label>Evidence category<select name="category"><option value="supporting_record">Supporting record</option><option value="consultation_record">Consultation record</option><option value="meeting_minutes">Meeting minutes</option><option value="approved_plan_reference">Approved plan reference</option><option value="survey_or_asset_reference">Survey / asset reference</option><option value="approval_reference">Approval reference</option><option value="completion_evidence">Completion evidence</option><option value="other">Other</option></select></label>
          <label class="project-grid-wide">File<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label>
          <label class="project-grid-wide">Non-sensitive note<textarea name="notes" rows="2" maxlength="1200" placeholder="Describe the evidence without including unnecessary personal information."></textarea></label>
        </div>
        <button class="button button-primary" type="submit">Upload private evidence</button>
      </form>` : '<div class="notice info project-inline-notice">Your project role cannot upload evidence. Ask a project manager or document controller.</div>';
    const cards = state.evidence.length ? state.evidence.map(item => `
      <article class="project-record-card project-evidence-card">
        <div><span class="eyebrow">${escapeHtml(item.category.replaceAll("_"," "))}</span><h4>${escapeHtml(item.original_filename)}</h4><p>${escapeHtml(item.notes || "No note added.")}</p><small>${dateLabel(item.created_at)} · ${(Number(item.file_size)/1024).toFixed(0)} KB</small></div>
        <a class="button button-outline" href="${escapeHtml(item.signed_url || "#")}" target="_blank" rel="noopener noreferrer" ${item.signed_url ? "" : "aria-disabled=\"true\""}>Open file</a>
      </article>`).join("") : '<div class="project-empty-list"><strong>No evidence files uploaded.</strong><p>Files are kept in private storage and access is limited by project membership.</p></div>';
    return form + `<div class="project-record-list">${cards}</div>`;
  }

  function renderTeam() {
    const currentIds = new Set(state.members.map(member=>member.user_id));
    const available = state.workspacePeople.filter(person=>!currentIds.has(person.user_id));
    const form = canManageTeam() ? `
      <form id="project-member-form" class="project-form">
        <div class="project-form-heading"><h3>Add a project team member</h3><p>Only verified accounts already in this organisation can be assigned to this project.</p></div>
        <div class="project-form-grid">
          <label>Organisation member<select name="user_id" required>${available.map(person=>`<option value="${escapeHtml(person.user_id)}">${escapeHtml(person.full_name || person.email_label || person.user_id.slice(0,8))}</option>`).join("")}</select></label>
          <label>Project role<select name="role">${MEMBER_ROLES.map(([value,label])=>`<option value="${value}">${label}</option>`).join("")}</select></label>
        </div>
        <button class="button button-primary" type="submit" ${available.length ? "" : "disabled"}>Add member</button>
      </form>` : '<div class="notice info project-inline-notice">Only the organisation Owner or Administrator can add existing organisation members to this project.</div>';
    const cards = state.members.length ? state.members.map(member => `
      <article class="project-member-row"><div class="project-member-avatar">${escapeHtml((member.full_name || "U").trim().slice(0,1).toUpperCase())}</div><div><strong>${escapeHtml(member.full_name || "Project member")}</strong><small>${escapeHtml(member.user_id.slice(0,8))} · ${escapeHtml(member.role.replaceAll("_"," "))}</small></div>${member.user_id===user()?.id?'<span class="project-state-chip">You</span>':canManageTeam()? `<button class="table-action" type="button" data-project-member-remove="${escapeHtml(member.user_id)}">Remove</button>` : ""}</article>`).join("") : '<div class="project-empty-list">No project members have been added.</div>';
    return form + `<div class="project-member-list">${cards}</div>`;
  }


  function renderMonitoringCentre() {
    const reviewer = memberRole() === "auditor";
    const teamWriter = canWriteCommitments();
    const findingsForm = reviewer ? '<form id="project-monitoring-finding-form" class="project-form"><div class="project-form-heading"><h3>Record independent monitoring finding</h3><p>Record the review method, source references and evidence assessment. This is a reviewer assessment, not a guarantee of authenticity or a statutory compliance decision.</p></div><div class="project-form-grid"><label>Finding reference<input name="finding_code" required maxlength="50" placeholder="IM-001"></label><label>Review type<select name="review_type"><option value="independent_monitoring">Independent monitoring</option><option value="compliance_evidence_review">Compliance evidence review</option><option value="site_observation">Site observation</option><option value="commitment_verification">Commitment verification</option><option value="follow_up_review">Follow-up review</option><option value="other">Other</option></select></label><label>Category<select name="finding_category"><option value="environmental_social">Environmental / social</option><option value="land_access_process">Land access process</option><option value="resettlement_delivery">Resettlement delivery</option><option value="consultation_disclosure">Consultation / disclosure</option><option value="livelihood_restoration">Livelihood restoration</option><option value="evidence_quality">Evidence quality</option><option value="governance">Governance</option><option value="other">Other</option></select></label><label>Severity<select name="severity"><option value="low">Low</option><option value="moderate" selected>Moderate</option><option value="major">Major</option><option value="critical">Critical</option></select></label><label class="project-grid-wide">Finding title<input name="title" required maxlength="180"></label><label class="project-grid-wide">Finding summary<textarea name="finding_summary" required minlength="10" maxlength="4000" rows="3" placeholder="Describe the observation and the reference checked. Do not include names, NINs, household details or individual entitlements."></textarea></label><label>Evidence assessment<select name="assessment"><option value="verified_against_reference">Supported against cited reference</option><option value="partially_supported">Partially supported</option><option value="not_supported_by_evidence">Not supported by evidence reviewed</option><option value="unable_to_verify">Unable to verify</option><option value="observation_only">Observation only</option></select></label><label>Review date<input type="date" name="reviewed_on" required value="2026-12-06"></label><label>Methodology / sample<input name="methodology" maxlength="1200" placeholder="Review approach and scope"></label><label>Source reference<input name="source_reference" maxlength="240" placeholder="Approved plan, report or external reference"></label><label>Evidence reference<input name="evidence_reference" maxlength="300" placeholder="Existing evidence ID or external reference"></label><label class="project-grid-wide">Reviewer notes<textarea name="reviewer_notes" maxlength="1800" rows="2"></textarea></label></div><button class="button button-primary" type="submit">Submit independent finding</button></form>' : '<div class="notice info project-inline-notice">Only a project member assigned the Auditor (read-only) role can submit independent review findings. Project team members cannot create or edit reviewer findings.</div>';
    const findingCards = state.monitoringFindings.length ? state.monitoringFindings.map(f => '<article class="project-record-card"><div class="project-record-top"><span class="eyebrow">'+escapeHtml(f.finding_code)+' · '+escapeHtml(f.review_type.replaceAll("_"," "))+'</span><span class="status">'+escapeHtml(f.severity.toUpperCase())+'</span></div><h4>'+escapeHtml(f.title)+'</h4><p>'+escapeHtml(f.finding_summary)+'</p><div class="project-record-meta"><span>Assessment: '+escapeHtml(f.assessment.replaceAll("_"," "))+'</span><span>Category: '+escapeHtml(f.finding_category.replaceAll("_"," "))+'</span><span>Reviewed: '+dateLabel(f.reviewed_on)+'</span></div><div class="project-record-meta"><span>Source: '+escapeHtml(f.source_reference||"—")+'</span><span>Evidence: '+escapeHtml(f.evidence_reference||"—")+'</span></div><p>Method: '+escapeHtml(f.methodology||"Not recorded")+'</p><small class="project-followup-note">Reviewer record is immutable after submission. Evidence assessment reflects the reviewer’s recorded assessment only.</small></article>').join("") : '<div class="project-empty-list"><strong>No monitoring findings recorded.</strong><p>Independent reviewers can submit a finding after checking an authorised source or project evidence reference.</p></div>';
    const actionForm = teamWriter ? '<form id="project-corrective-action-form" class="project-form"><div class="project-form-heading"><h3>Register corrective action</h3><p>Project team response to a recorded finding. The independent reviewer controls acceptance or return after the action is submitted for review.</p></div><div class="project-form-grid"><label>Linked finding<select name="finding_id" required><option value="">Select finding</option>'+state.monitoringFindings.map(f=>'<option value="'+escapeHtml(f.id)+'">'+escapeHtml(f.finding_code+' · '+f.title)+'</option>').join("")+'</select></label><label>Action reference<input name="action_code" required maxlength="50" placeholder="CA-001"></label><label class="project-grid-wide">Action title<input name="action_title" required maxlength="180"></label><label class="project-grid-wide">Action description<textarea name="action_description" required minlength="5" maxlength="3000" rows="3"></textarea></label><label>Responsible party<input name="responsible_party" required maxlength="180"></label><label>Target date<input name="target_date" type="date"></label></div><button class="button button-primary" type="submit" '+(state.monitoringFindings.length?'':'disabled')+'>Save corrective action</button></form>' : '';
    const actionCards = state.correctiveActions.length ? state.correctiveActions.map(a => {
      const finding=state.monitoringFindings.find(f=>f.id===a.finding_id);
      const teamForm=teamWriter && !["accepted_closed","returned_for_action"].includes(a.status) ? '<form class="project-status-form" data-corrective-action-status-form data-record-id="'+escapeHtml(a.id)+'"><label>Progress status<select name="status">'+["open","in_progress","awaiting_review","on_hold"].map(v=>'<option value="'+v+'" '+(v===a.status?'selected':'')+'>'+v.replaceAll("_"," ")+'</option>').join("")+'</select></label><label>Response reference<input name="response_reference" maxlength="240" value="'+escapeHtml(a.response_reference||"")+'"></label><label>Closure evidence reference<input name="closure_evidence_reference" maxlength="300" value="'+escapeHtml(a.closure_evidence_reference||"")+'"></label><button class="button button-outline" type="submit">Update action</button></form>' : '';
      const reviewForm=reviewer && a.status==="awaiting_review" ? '<form class="project-status-form" data-corrective-action-review-form data-record-id="'+escapeHtml(a.id)+'"><label>Independent review decision<select name="status"><option value="accepted_closed">Accept closure</option><option value="returned_for_action">Return for further action</option></select></label><button class="button button-outline" type="submit">Record review decision</button></form>' : '';
      return '<article class="project-record-card"><div class="project-record-top"><span class="eyebrow">'+escapeHtml(a.action_code)+' · '+escapeHtml(finding?.finding_code||"Finding")+'</span><span class="status">'+escapeHtml(a.status.replaceAll("_"," "))+'</span></div><h4>'+escapeHtml(a.action_title)+'</h4><p>'+escapeHtml(a.action_description)+'</p><div class="project-record-meta"><span>Responsible: '+escapeHtml(a.responsible_party)+'</span><span>Target: '+dateLabel(a.target_date)+'</span><span>Response: '+escapeHtml(a.response_reference||"—")+'</span><span>Closure evidence: '+escapeHtml(a.closure_evidence_reference||"—")+'</span></div>'+teamForm+reviewForm+'</article>';
    }).join("") : '<div class="project-empty-list">No corrective actions have been registered.</div>';
    return '<div class="project-assurance-toolbar"><div><span class="eyebrow">INDEPENDENT OVERSIGHT · EVIDENCE REVIEW</span><h3>Monitoring, verification and compliance evidence</h3><p>Separate reviewer findings from project-team responses, with independent closure review.</p></div></div><div class="notice warning">Use project references and non-personal evidence metadata only. Do not enter beneficiary names, NINs, household details, bank information, personal grievance narratives or individual entitlements. LandDesk does not certify legal compliance, evidence authenticity, land ownership or statutory approvals.</div>'+findingsForm+'<section class="project-assurance-panel"><div class="project-assurance-panel-heading"><div><h3>Independent monitoring findings</h3><p>Submitted by project members assigned the Auditor (read-only) role.</p></div><span class="project-assurance-count">'+state.monitoringFindings.length+' findings</span></div><div class="project-record-list">'+findingCards+'</div></section>'+actionForm+'<section class="project-assurance-panel"><div class="project-assurance-panel-heading"><div><h3>Corrective action tracker</h3><p>Project team response and independent reviewer closure decision.</p></div><span class="project-assurance-count">'+state.correctiveActions.length+' actions</span></div><div class="project-record-list">'+actionCards+'</div></section>';
  }

  function renderRisks() {
    const owners=state.members.map(m=>'<option value="'+escapeHtml(m.user_id)+'">'+escapeHtml(m.full_name||m.user_id.slice(0,8))+'</option>').join("");
    const form=canWriteRisks()?'<form id="project-risk-form" class="project-form"><div class="project-form-heading"><h3>Register a project risk or issue</h3><p>Track delivery risks and mitigation actions. Do not enter sensitive personal information.</p></div><div class="project-form-grid"><label>Reference<input name="risk_code" required maxlength="40" placeholder="RISK-001"></label><label>Category<select name="category"><option value="land_access">Land access</option><option value="schedule">Schedule / delivery</option><option value="environmental_social">Environmental / social</option><option value="consultation">Consultation</option><option value="resettlement">Resettlement</option><option value="institutional">Institutional</option><option value="financial">Financial</option><option value="legal_referral">Legal / referral</option><option value="security">Security</option><option value="other">Other</option></select></label><label class="project-grid-wide">Title<input name="title" required maxlength="180"></label><label class="project-grid-wide">Description<textarea name="description" required minlength="10" maxlength="4000"></textarea></label><label>Severity<select name="inherent_rating"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label>Project owner<select name="owner_user_id"><option value="">Unassigned</option>'+owners+'</select></label><label class="project-grid-wide">Mitigation action<textarea name="mitigation_action" required minlength="5" maxlength="3000"></textarea></label><label>Target date<input type="date" name="due_date"></label><label>External reference<input name="external_reference" maxlength="240"></label></div><button class="button button-primary" type="submit">Save risk / issue</button></form>':'<div class="notice info">Your project role is read-only for risk management.</div>';
    const cards=state.risks.length?state.risks.map(r=>'<article class="project-record-card"><div class="project-record-top"><span class="eyebrow">'+escapeHtml(r.risk_code)+' · '+escapeHtml(r.category.replaceAll("_"," "))+'</span><span class="status">'+escapeHtml(r.inherent_rating.toUpperCase())+'</span></div><h4>'+escapeHtml(r.title)+'</h4><p>'+escapeHtml(r.description)+'</p><div class="project-record-meta"><span>Owner: '+escapeHtml(state.members.find(m=>m.user_id===r.owner_user_id)?.full_name||(r.owner_user_id?"Project member":"Unassigned"))+'</span><span>Target: '+dateLabel(r.due_date)+'</span><span>Residual: '+escapeHtml(r.residual_rating||"Not assessed")+'</span><span>Status: '+escapeHtml(r.status)+'</span></div><p>Mitigation: '+escapeHtml(r.mitigation_action)+'</p>'+(canWriteRisks()?'<form class="project-status-form" data-risk-status-form data-record-id="'+escapeHtml(r.id)+'"><label>Status<select name="status">'+["open","mitigating","monitoring","accepted","closed"].map(v=>'<option '+(v===r.status?'selected':'')+'>'+v+'</option>').join("")+'</select></label><label>Residual rating<select name="residual_rating"><option value="">Not assessed</option>'+["low","medium","high","critical"].map(v=>'<option '+(v===r.residual_rating?'selected':'')+'>'+v+'</option>').join("")+'</select></label><button class="button button-outline" type="submit">Update risk</button></form>':'')+'</article>').join(""):'<div class="project-empty-list"><strong>No risks or issues registered.</strong><p>Add a record when a documented delivery concern needs monitoring.</p></div>';
    return form+'<div class="project-record-list">'+cards+'</div>';
  }

  function renderActivity() {
    const rows = state.activity.length ? state.activity.map(item=>`
      <article class="project-activity-row"><span class="project-activity-dot"></span><div><strong>${escapeHtml(item.summary || item.action)}</strong><small>${escapeHtml(item.record_type.replaceAll("_"," "))} · ${dateLabel(item.created_at)}</small></div></article>`).join("") : '<div class="project-empty-list">No project activity has been recorded yet.</div>';
    return `<div class="project-activity-list">${rows}</div>`;
  }

  function renderResponsibilities() {
    const areaOptions = RESPONSIBILITY_AREAS.map(([value,label])=>'<option value="' + value + '">' + escapeHtml(label) + '</option>').join("");
    const ownerOptions = [["project_manager","Project Manager"],["resettlement_lead","Resettlement Lead"],["social_safeguards","Social Safeguards Officer"],["community_liaison","Community Liaison"],["document_controller","Document Controller"]].map(([value,label])=>'<option value="' + value + '">' + label + '</option>').join("");
    const form = canWriteResponsibilities() ? `
      <form id="project-responsibility-form" class="project-form">
        <div class="project-form-heading"><h3>Record an institutional coordination responsibility</h3><p>Use an approved project document or written coordination record. This register does not delegate statutory powers or prove institutional acceptance.</p></div>
        <div class="project-form-grid">
          <label>Responsibility area<select name="responsibility_area" required>${areaOptions}</select></label>
          <label>Coordination status<select name="coordination_status"><option value="proposed">Proposed</option><option value="confirmed">Confirmed for project coordination</option><option value="active">Active</option><option value="referred">Referred</option><option value="on_hold">On hold</option><option value="completed">Completed</option></select></label>
          <label>Responsible institution<input name="responsible_institution" required maxlength="180" placeholder="Use the name stated in the source document"></label>
          <label>Responsible unit<input name="responsible_unit" maxlength="180" placeholder="Department, unit or PIU"></label>
          <label>Supporting institutions<input name="supporting_institutions" maxlength="900" placeholder="Comma-separated; maximum 12"></label>
          <label>Project coordination owner<select name="coordination_owner_role" required>${ownerOptions}</select></label>
          <label>Internal target date<input type="date" name="target_date"></label>
          <label>External mandate / agreement reference<input name="external_mandate_reference" maxlength="240" placeholder="Reference only"></label>
          <label class="project-grid-wide">Responsibility summary<textarea name="responsibility_summary" required minlength="5" maxlength="1800" rows="3" placeholder="Describe the project coordination activity and expected handoff."></textarea></label>
          <label class="project-grid-wide">Notes<textarea name="notes" maxlength="1200" rows="2" placeholder="Non-sensitive coordination notes"></textarea></label>
        </div>
        <button class="button button-primary" type="submit">Save responsibility</button>
      </form>` : '<div class="notice info project-inline-notice">Your role is read-only for this register. Project Managers, Resettlement Leads and Social Safeguards Officers can maintain it.</div>';
    const cards = state.responsibilities.length ? state.responsibilities.map(item=>{
      const area = RESPONSIBILITY_AREAS.find(row=>row[0]===item.responsibility_area)?.[1] || item.responsibility_area;
      const status = String(item.coordination_status || "proposed").replaceAll("_"," ");
      return '<article class="project-record-card project-responsibility-card">' +
        '<div class="project-record-top"><span class="eyebrow">' + escapeHtml(area) + '</span><span class="project-state-chip">' + escapeHtml(status) + '</span></div>' +
        '<h4>' + escapeHtml(item.responsible_institution) + '</h4><p>' + escapeHtml(item.responsibility_summary) + '</p>' +
        '<div class="project-record-meta"><span>Unit: ' + escapeHtml(item.responsible_unit || "Not recorded") + '</span><span>Coordination owner: ' + escapeHtml(roleLabel(item.coordination_owner_role)) + '</span><span>Target: ' + dateLabel(item.target_date) + '</span></div>' +
        '<div class="project-record-meta"><span>Supporting institutions: ' + escapeHtml((item.supporting_institutions || []).join(", ") || "None recorded") + '</span><span>External reference: ' + escapeHtml(item.external_mandate_reference || "Not recorded") + '</span></div>' +
        (item.notes ? '<small class="project-followup-note">' + escapeHtml(item.notes) + '</small>' : '') +
        (canWriteResponsibilities() ? '<form class="project-status-form" data-responsibility-status-form data-record-id="' + escapeHtml(item.id) + '"><label>Update coordination status<select name="coordination_status">' + RESPONSIBILITY_STATUSES.map(value=>'<option value="' + value + '" ' + (value===item.coordination_status?'selected':'') + '>' + escapeHtml(value.replaceAll("_"," ")) + '</option>').join("") + '</select></label><button class="button button-outline" type="submit">Save status</button></form>' : '') +
        '<p class="project-assurance-footnote">Coordination status is not statutory approval or proof that the named institution accepted a mandate.</p></article>';
    }).join("") : '<div class="project-empty-list"><strong>No institutional responsibilities recorded.</strong><p>Start from an approved project document, terms of reference or written coordination agreement. Do not infer statutory responsibility from this form.</p></div>';
    return form + '<div class="project-record-list">' + cards + '</div>';
  }

  function renderPortfolio() {
    const metricsHost=$("#project-portfolio-metrics");
    const rowsHost=$("#project-portfolio-rows");
    const note=$("#project-portfolio-note");
    if(!metricsHost||!rowsHost)return;
    const rows=state.portfolio || [];
    const totals=rows.reduce((acc,row)=>{
      acc.projects++;acc.openWork+=row.openWork;acc.overdueWork+=row.overdueWork;
      acc.openCommitments+=row.openCommitments;acc.overdueCommitments+=row.overdueCommitments;
      acc.consultationFollowUps+=row.consultationFollowUps;acc.assetFollowUps+=row.assetFollowUps;acc.responsibilityFollowUps+=row.responsibilityFollowUps;
      return acc;
    },{projects:0,openWork:0,overdueWork:0,openCommitments:0,overdueCommitments:0,consultationFollowUps:0,assetFollowUps:0,responsibilityFollowUps:0});
    const card=(label,value,description,tone)=>'<article class="project-assurance-metric '+tone+'"><span>'+escapeHtml(label)+'</span><strong>'+value+'</strong><small>'+escapeHtml(description)+'</small></article>';
    metricsHost.innerHTML=[
      card("Visible projects",totals.projects,"Projects available to this account","neutral"),
      card("Open work items",totals.openWork,"Across visible projects","neutral"),
      card("Overdue work items",totals.overdueWork,"Past internal target dates","attention"),
      card("Open RAP / LRP commitments",totals.openCommitments,"Across visible projects","neutral"),
      card("Overdue commitments",totals.overdueCommitments,"Past internal target dates","attention"),
      card("Consultation follow-ups",totals.consultationFollowUps,"Flagged project follow-ups","review"),
      card("Asset follow-ups",totals.assetFollowUps,"Asset references awaiting evidence or follow-up","review"),
      card("Responsibility follow-ups",totals.responsibilityFollowUps,"Proposed, referred, on hold or overdue","review")
    ].join("");
    rowsHost.innerHTML=rows.length?rows.map(row=>'<tr><td><button class="table-action" type="button" data-portfolio-project="' + escapeHtml(row.id) + '">' + escapeHtml(row.project_code) + '</button><br><strong>' + escapeHtml(row.name) + '</strong></td><td>' + escapeHtml(String(row.status||"").replaceAll("_"," ")) + '</td><td>' + row.openWork + '</td><td>' + row.overdueWork + '</td><td>' + row.openCommitments + '</td><td>' + row.overdueCommitments + '</td><td>' + row.consultationFollowUps + '</td><td>' + row.assetFollowUps + '</td><td>' + row.responsibilityCount + '</td><td>' + row.responsibilityFollowUps + '</td></tr>').join(""):'<tr><td colspan="10" class="empty-row">No visible projects. Register a project or check workspace permissions.</td></tr>';
    if(note)note.textContent="Scope: "+rows.length+" project(s) visible to your current workspace account. Metrics come from project rows permitted by database policies; they are operational tracking indicators, not statutory or independently verified findings.";
  }

  async function loadPortfolio() {
    const ids=state.projects.map(project=>project.id);
    if(!supabase()||!ids.length){state.portfolio=[];renderPortfolio();return;}
    const db=supabase();
    const results=await Promise.all([
      db.from("project_work_items").select("project_id,status,due_date").in("project_id",ids),
      db.from("resettlement_commitments").select("project_id,status,due_date").in("project_id",ids),
      db.from("consultation_events").select("project_id,follow_up_required").in("project_id",ids),
      db.from("affected_asset_refs").select("project_id,evidence_status").in("project_id",ids),
      db.from("project_institutional_responsibilities").select("project_id,coordination_status,target_date").in("project_id",ids)
    ]);
    const labels=["portfolio work items","portfolio commitments","portfolio consultations","portfolio asset references","portfolio responsibilities"];
    for(let i=0;i<results.length;i++)if(results[i].error)throw new Error("Could not load "+labels[i]+": "+results[i].error.message);
    const [work,commitments,consultations,assets,responsibilities]=results.map(result=>result.data||[]);
    const today=new Date().toISOString().slice(0,10);
    const open=status=>!["completed","cancelled"].includes(String(status||"").toLowerCase());
    state.portfolio=state.projects.map(project=>{
      const w=work.filter(item=>item.project_id===project.id),c=commitments.filter(item=>item.project_id===project.id);
      const q=consultations.filter(item=>item.project_id===project.id),a=assets.filter(item=>item.project_id===project.id),r=responsibilities.filter(item=>item.project_id===project.id);
      const overdue=(item)=>item.due_date&&item.due_date<today&&open(item.status);
      return {
        id:project.id,project_code:project.project_code,name:project.name,status:project.status,
        openWork:w.filter(item=>open(item.status)).length,overdueWork:w.filter(overdue).length,
        openCommitments:c.filter(item=>open(item.status)).length,overdueCommitments:c.filter(overdue).length,
        consultationFollowUps:q.filter(item=>item.follow_up_required).length,
        assetFollowUps:a.filter(item=>["identified","evidence_requested","follow_up_required"].includes(item.evidence_status)).length,
        responsibilityCount:r.length,
        responsibilityFollowUps:r.filter(item=>["proposed","referred","on_hold"].includes(item.coordination_status)).length+
          r.filter(item=>item.target_date&&item.target_date<today&&item.coordination_status!=="completed").length
      };
    });
    renderPortfolio();
  }

  function exportPortfolioCSV() {
    const header=["Project code","Project name","Project status","Open work items","Overdue work items","Open RAP/LRP commitments","Overdue commitments","Consultation follow-ups","Asset follow-ups","Institutional responsibilities","Responsibility follow-ups"];
    const rows=portfolioRows();
    const cell=value=>{let text=String(value??"");if(/^[\s\u0000-\u001f]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
    const csv=[header,...rows.map(row=>[row.project_code,row.name,row.status,row.openWork,row.overdueWork,row.openCommitments,row.overdueCommitments,row.consultationFollowUps,row.assetFollowUps,row.responsibilityCount,row.responsibilityFollowUps])].map(row=>row.map(cell).join(",")).join("\r\n");
    downloadReportFile("landdesk-visible-project-portfolio-"+new Date().toISOString().slice(0,10)+".csv",csv,"text/csv;charset=utf-8");
  }

  function printPortfolioReport() {
    const printWindow=window.open("","_blank");
    if(!printWindow)throw new Error("Your browser blocked the portfolio report window. Allow pop-ups for this site and try again.");
    printWindow.addEventListener("load",()=>{printWindow.focus();printWindow.print();},{once:true});
    const rows=portfolioRows().map(row=>'<tr><td>'+escapeHtml(row.project_code)+'</td><td>'+escapeHtml(row.name)+'</td><td>'+escapeHtml(row.status)+'</td><td>'+row.openWork+'</td><td>'+row.overdueWork+'</td><td>'+row.openCommitments+'</td><td>'+row.overdueCommitments+'</td><td>'+row.consultationFollowUps+'</td><td>'+row.assetFollowUps+'</td><td>'+row.responsibilityCount+'</td><td>'+row.responsibilityFollowUps+'</td></tr>').join("");
    printWindow.document.open();
    printWindow.document.write('<!doctype html><html><head><meta charset="utf-8"><title>LandDesk project portfolio</title><style>body{font:12px Arial,sans-serif;margin:24px;color:#24382f}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{padding:7px;border:1px solid #ccd7d1;text-align:left}th{background:#eef3ef}.note{margin:15px 0;line-height:1.5}</style></head><body><h1>LandDesk — Visible Project Portfolio</h1><p>Generated '+new Date().toLocaleString("en-SL")+'</p><table><thead><tr><th>Code</th><th>Project</th><th>Status</th><th>Open work</th><th>Overdue work</th><th>Open commitments</th><th>Overdue commitments</th><th>Consultation follow-ups</th><th>Asset follow-ups</th><th>Responsibilities</th><th>Coordination follow-ups</th></tr></thead><tbody>'+(rows||'<tr><td colspan="11">No visible projects.</td></tr>')+'</tbody></table><p class="note">Only projects visible to the signed-in account are included. These indicators are not statutory findings, independent performance verification or Government-wide statistics.</p></body></html>');
    printWindow.document.close();
  }



  function assuranceBundle() {
    return {
      project: state.activeProject,
      workItems: state.workItems,
      sites: state.sites,
      assets: state.assets,
      consultations: state.consultations,
      commitments: state.commitments,
      responsibilities: state.responsibilities,
      evidence: state.evidence,
      members: state.members,
      activity: state.activity
    };
  }

  function assuranceMetricCard(label, value, note, tone) {
    return '<article class="project-assurance-metric ' + escapeHtml(tone || "neutral") + '">' +
      '<span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong>' +
      '<small>' + escapeHtml(note) + '</small></article>';
  }

  function assuranceProgress(label, completed, total) {
    const percent = total ? Math.round((completed / total) * 100) : 0;
    return '<div class="project-assurance-progress-row"><div><span>' + escapeHtml(label) +
      '</span><b>' + (total ? percent + "%" : "No records") + '</b></div>' +
      '<div class="project-assurance-progress-track"><span class="' + pctClass(percent, "pw") + '"></span></div>' +
      '<small>' + completed + ' of ' + total + ' recorded as completed</small></div>';
  }

  function roleLabel(role) {
    const labels = {
      project_manager: "Project Manager",
      resettlement_lead: "Resettlement Lead",
      social_safeguards: "Social Safeguards Officer",
      community_liaison: "Community Liaison",
      document_controller: "Document Controller",
      auditor: "Auditor — read-only"
    };
    return labels[role] || String(role || "No project role").replaceAll("_", " ");
  }

  function renderProjectRoleMatrix() {
    const capabilityLabels = { work: "Work items", sites: "Project sites", assets: "Asset references", consultations: "Consultations", commitments: "RAP/LRP commitments", evidence: "Project evidence", responsibilities: "Institutional coordination", all: "All project operations" };
    const rows = PROJECT_ROLE_PERMISSIONS.map(item => [
      item.label,
      item.capabilities.length ? item.capabilities.map(capability => capabilityLabels[capability] || capability).join(", ") : "Read authorised project records and activity history.",
      item.limits
    ]);
    const current = workspaceAdmin() ? "Organisation Owner / Administrator" : roleLabel(memberRole());
    return '<section class="project-assurance-panel project-role-matrix">' +
      '<div class="project-assurance-panel-heading"><div><h3>Project role permissions</h3>' +
      '<p>Reference matrix for the permissions enforced by the current project workspace.</p></div>' +
      '<span class="project-current-role">Your scope: ' + escapeHtml(current) + '</span></div>' +
      '<div class="project-assurance-table-wrap"><table class="project-assurance-table"><thead><tr><th>Role</th><th>Can do</th><th>Limits</th></tr></thead><tbody>' +
      rows.map(row => '<tr><th>' + escapeHtml(row[0]) + '</th><td>' + escapeHtml(row[1]) + '</td><td>' + escapeHtml(row[2]) + '</td></tr>').join("") +
      '</tbody></table></div>' +
      '<p class="project-assurance-footnote">The matrix is a summary of application permissions, not a substitute for live testing with separate authenticated accounts. Database row-level security remains the enforcement layer.</p>' +
      '</section>';
  }

  function buildProjectAssuranceScorecard() {
    const today = new Date().toISOString().slice(0, 10);
    const readiness = getProjectReadinessChecks(assuranceBundle());
    const open = status => !["closed", "accepted_closed", "completed", "cancelled"].includes(String(status || "").toLowerCase());
    const overdue = (date, status) => Boolean(date && String(date).slice(0, 10) < today && open(status));
    const highRisks = state.risks.filter(row => ["high", "critical"].includes(String(row.inherent_rating || "").toLowerCase()) && open(row.status));
    const openRisks = state.risks.filter(row => open(row.status));
    const overdueRisks = state.risks.filter(row => overdue(row.due_date, row.status));
    const seriousFindings = state.monitoringFindings.filter(row => ["major", "critical"].includes(String(row.severity || "").toLowerCase()));
    const unresolvedFindingIds = new Set(state.correctiveActions.filter(row => row.status !== "accepted_closed").map(row => row.finding_id));
    const unresolvedSeriousFindings = seriousFindings.filter(row => unresolvedFindingIds.has(row.id) || !state.correctiveActions.some(action => action.finding_id === row.id && action.status === "accepted_closed"));
    const openActions = state.correctiveActions.filter(row => open(row.status));
    const overdueActions = state.correctiveActions.filter(row => overdue(row.target_date, row.status));
    const delayedCompensation = state.compensation.filter(row => ["delayed"].includes(row.funding_status) || ["on_hold", "reconciliation_pending"].includes(row.delivery_status));
    const compensationNeedsReview = state.compensation.filter(row => ["not_confirmed", "requested", "partially_available"].includes(row.funding_status) || ["verification_pending", "ready_for_payment", "payment_in_progress"].includes(row.delivery_status));
    const deliveryExceptions = readiness.checks.filter(row => row.status === "attention").length;
    const reviewExceptions = readiness.checks.filter(row => row.status === "review").length;
    const coverageGaps = [];
    if (!state.risks.length) coverageGaps.push("No risk records are available; risk exposure has not been assessed in LandDesk.");
    if (!state.monitoringFindings.length) coverageGaps.push("No independent monitoring findings are recorded.");
    if (!state.compensation.length) coverageGaps.push("No aggregate compensation progress records are available; confirm whether this module applies.");
    if (readiness.notAssessedCount) coverageGaps.push(readiness.notAssessedCount + " existing readiness check(s) are not assessed.");
    let outcome = "Ready for Review";
    if (highRisks.length || unresolvedSeriousFindings.length || overdueActions.length || deliveryExceptions) outcome = "Not Ready";
    else if (reviewExceptions || coverageGaps.length || openRisks.length || openActions.length || delayedCompensation.length || compensationNeedsReview.length) outcome = "Needs Attention";
    return {
      generatedAt: new Date().toISOString(), asOf: today, outcome, readiness,
      rows: [
        {area:"Project setup and team",status: readiness.checks.find(row=>row.id==="project-profile")?.status==="pass" && readiness.checks.find(row=>row.id==="project-team")?.status==="pass" ? "Recorded" : "Needs review",detail:"Project profile and role coverage checks."},
        {area:"Delivery and commitments",status: deliveryExceptions ? "Not Ready" : (readiness.checks.some(row=>["work-accountability","rap-lrp-commitments"].includes(row.id) && row.status==="review") ? "Needs review" : "Recorded"),detail: readiness.checks.filter(row=>["work-accountability","rap-lrp-commitments"].includes(row.id)).map(row=>row.detail).join(" ")},
        {area:"Risk register",status: !state.risks.length ? "Not assessed" : highRisks.length ? "Not Ready" : overdueRisks.length || openRisks.length ? "Needs review" : "Recorded",detail: state.risks.length+" risk record(s); "+highRisks.length+" open high/critical; "+overdueRisks.length+" overdue."},
        {area:"Compensation progress",status: !state.compensation.length ? "Not assessed" : delayedCompensation.length ? "Not Ready" : compensationNeedsReview.length ? "Needs review" : "Recorded",detail: state.compensation.length+" aggregate record(s); "+delayedCompensation.length+" delayed/on hold; "+compensationNeedsReview.length+" awaiting funding or delivery follow-up."},
        {area:"Independent monitoring",status: !state.monitoringFindings.length ? "Not assessed" : unresolvedSeriousFindings.length ? "Not Ready" : seriousFindings.length ? "Needs review" : "Recorded",detail: state.monitoringFindings.length+" finding(s); "+unresolvedSeriousFindings.length+" major/critical finding(s) without accepted corrective-action closure."},
        {area:"Corrective actions",status: overdueActions.length ? "Not Ready" : openActions.length ? "Needs review" : state.correctiveActions.length ? "Recorded" : "Not assessed",detail: openActions.length+" open action(s); "+overdueActions.length+" overdue."},
        {area:"Evidence and records",status: readiness.checks.find(row=>row.id==="completion-evidence")?.status==="attention" ? "Needs review" : state.evidence.length ? "Recorded" : "Not assessed",detail: state.evidence.length+" evidence file(s) in the current authorised project snapshot."}
      ],
      coverageGaps,
      counts:{highRisks:highRisks.length,openRisks:openRisks.length,overdueRisks:overdueRisks.length,unresolvedSeriousFindings:unresolvedSeriousFindings.length,openActions:openActions.length,overdueActions:overdueActions.length,delayedCompensation:delayedCompensation.length,compensationNeedsReview:compensationNeedsReview.length}
    };
  }

  function renderProjectAssuranceScorecard() {
    const scorecard = buildProjectAssuranceScorecard();
    const tone = scorecard.outcome === "Not Ready" ? "attention" : scorecard.outcome === "Needs Attention" ? "review" : "neutral";
    const rows = scorecard.rows.map(row => '<article class="project-scorecard-row"><div><strong>'+escapeHtml(row.area)+'</strong><p>'+escapeHtml(row.detail)+'</p></div><span class="project-scorecard-status '+(row.status==="Not Ready"?"attention":row.status==="Needs review"||row.status==="Not assessed"?"review":"neutral")+'">'+escapeHtml(row.status)+'</span></article>').join("");
    const gaps = scorecard.coverageGaps.length ? '<ul class="project-scorecard-gaps">'+scorecard.coverageGaps.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul>' : '<p class="project-assurance-footnote">All scorecard coverage areas have recorded information. Confirm source records before relying on this snapshot.</p>';
    return '<section class="project-scorecard '+tone+'"><div class="project-scorecard-heading"><div><span class="eyebrow">PROJECT-LEVEL ASSURANCE GATE</span><h3>Project Assurance Scorecard</h3><p>Rule-based operational screening across delivery, risks, compensation, monitoring and evidence.</p></div><div class="project-scorecard-outcome"><small>Current status · '+escapeHtml(dateLabel(scorecard.asOf))+'</small><strong>'+escapeHtml(scorecard.outcome)+'</strong></div></div><div class="project-scorecard-grid">'+rows+'</div><div class="project-scorecard-coverage"><strong>Coverage gaps and review limitations</strong>'+gaps+'</div><div class="project-scorecard-actions"><button class="button button-outline" type="button" data-scorecard-export="csv">Export scorecard CSV</button><button class="button button-outline" type="button" data-project-tab="readiness">Open detailed readiness review</button><button class="button button-outline" type="button" data-project-tab="risks">Open risk register</button><button class="button button-outline" type="button" data-project-tab="compensation">Open compensation progress</button><button class="button button-primary" type="button" data-project-tab="monitoring">Open monitoring centre</button></div><p class="project-scorecard-disclaimer">This is an operational screening indicator based only on records visible to the signed-in user. “Ready for Review” is not project approval, statutory compliance, legal clearance, proof of compensation payment or confirmation of land rights. Missing information is not evidence that no risk exists.</p></section>';
  }

  function exportProjectScorecardCSV() {
    const scorecard = buildProjectAssuranceScorecard();
    const rows = [["Generated at",scorecard.generatedAt],["Overall status",scorecard.outcome],["Area","Status","Detail"],...scorecard.rows.map(row=>[row.area,row.status,row.detail]),["Coverage gaps",scorecard.coverageGaps.join(" | ")]];
    const csv = rows.map(row=>row.map(value=>'"'+String(value ?? "").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    downloadReportFile(safeReportName(state.activeProject?.project_code || "project","assurance-scorecard.csv"),csv,"text/csv;charset=utf-8");
    message("Project assurance scorecard exported. Treat it as a dated operational snapshot.");
  }

  function renderAssuranceDashboard() {
    const bundle = assuranceBundle();
    const metrics = getProjectAssuranceMetrics(bundle);
    const readiness = getProjectReadinessChecks(bundle);
    const outstandingActions = [];

    state.workItems.filter(item => item.due_date && item.due_date < metrics.asOf && !["Completed", "Cancelled"].includes(item.status))
      .forEach(item => outstandingActions.push({
        title: "Overdue work item: " + item.title,
        detail: item.reference_code + " · Due " + dateLabel(item.due_date),
        kind: "attention"
      }));
    state.workItems.filter(item => !["Completed", "Cancelled"].includes(item.status) && (!item.assigned_to || !item.due_date))
      .forEach(item => outstandingActions.push({
        title: "Work item needs an owner or due date: " + item.title,
        detail: item.reference_code + (item.assigned_to ? " · Due date missing" : " · Unassigned"),
        kind: "review"
      }));
    state.commitments.filter(item => item.due_date && item.due_date < metrics.asOf && !["Completed", "Cancelled"].includes(item.status))
      .forEach(item => outstandingActions.push({
        title: "Overdue plan commitment: " + item.title,
        detail: item.commitment_code + " · Due " + dateLabel(item.due_date),
        kind: "attention"
      }));
    state.commitments.filter(item => item.status === "Completed" && !String(item.evidence_reference || "").trim() &&
      !state.evidence.some(file => file.parent_type === "commitment" && file.parent_id === item.id))
      .forEach(item => outstandingActions.push({
        title: "Completed commitment needs evidence: " + item.title,
        detail: item.commitment_code + " · No evidence reference or linked file",
        kind: "attention"
      }));
    state.consultations.filter(item => item.follow_up_required)
      .forEach(item => outstandingActions.push({
        title: "Consultation follow-up flagged: " + item.topic,
        detail: item.community + " · " + dateLabel(item.event_date),
        kind: "review"
      }));
    state.assets.filter(item => ["identified", "evidence_requested", "follow_up_required"].includes(item.evidence_status))
      .forEach(item => outstandingActions.push({
        title: "Asset reference needs evidence follow-up: " + item.asset_reference,
        detail: item.evidence_status.replaceAll("_", " ") + " · " + [item.district, item.community].filter(Boolean).join(" · "),
        kind: "review"
      }));
    state.assets.filter(item => item.evidence_status === "referred_to_authority")
      .forEach(item => outstandingActions.push({
        title: "External authority response may be pending: " + item.asset_reference,
        detail: "Referred to authority · Confirm the response in the official source system",
        kind: "review"
      }));

    const queueMarkup = outstandingActions.length
      ? outstandingActions.slice(0, 10).map(item =>
        '<article class="project-assurance-queue-item ' + item.kind + '"><i></i><div><strong>' +
        escapeHtml(item.title) + '</strong><small>' + escapeHtml(item.detail) + '</small></div></article>'
      ).join("")
      : '<div class="project-empty-list"><strong>No current exceptions were identified by these checks.</strong><p>This is a snapshot of recorded data only. It does not establish legal or statutory readiness.</p></div>';

    return '<div class="project-assurance-toolbar"><div><span class="eyebrow">PROJECT PERFORMANCE SNAPSHOT</span>' +
      '<h3>Assurance dashboard</h3><p>Indicators are calculated from the records available to your account as of ' + escapeHtml(dateLabel(metrics.asOf)) + '.</p></div>' +
      '<div class="project-report-actions"><button class="button button-outline" type="button" data-assurance-export="csv">Export CSV</button>' +
      '<button class="button button-outline" type="button" data-assurance-export="json">Download JSON</button>' +
      '<button class="button button-primary" type="button" data-assurance-export="print">Print report</button></div></div>' +
      renderProjectAssuranceScorecard() +\n      '<div class="project-assurance-metrics">' +
      assuranceMetricCard("Open work items", metrics.openWorkItems, metrics.workItemCount + " total work items", "neutral") +
      assuranceMetricCard("Overdue work items", metrics.overdueWorkItems, "Open items past their internal due date", metrics.overdueWorkItems ? "attention" : "neutral") +
      assuranceMetricCard("Open RAP / LRP commitments", metrics.openCommitments, metrics.commitmentCount + " total commitments", "neutral") +
      assuranceMetricCard("Overdue commitments", metrics.overdueCommitments, "Open commitments past their due date", metrics.overdueCommitments ? "attention" : "neutral") +
      assuranceMetricCard("Consultation follow-ups", metrics.consultationFollowUps, metrics.consultationCount + " event records", metrics.consultationFollowUps ? "review" : "neutral") +
      assuranceMetricCard("Asset references needing follow-up", metrics.assetsNeedingFollowUp, metrics.assetReferenceCount + " total references", metrics.assetsNeedingFollowUp ? "review" : "neutral") +
      assuranceMetricCard("Evidence files", metrics.evidenceFileCount, (metrics.evidenceBytes / 1024).toFixed(0) + " KB stored", "neutral") +
      assuranceMetricCard("Institutional responsibilities", metrics.institutionalResponsibilityCount, metrics.responsibilityItemsNeedingConfirmation + " needing coordination follow-up", metrics.responsibilityItemsNeedingConfirmation ? "review" : "neutral") +
      assuranceMetricCard("Overdue responsibility actions", metrics.overdueInstitutionalResponsibilities, "Past internal coordination target date", metrics.overdueInstitutionalResponsibilities ? "attention" : "neutral") +
      assuranceMetricCard("External referrals", metrics.assetsAwaitingAuthority, "References currently marked as referred", metrics.assetsAwaitingAuthority ? "review" : "neutral") +
      '</div>' +
      '<div class="project-assurance-columns"><section class="project-assurance-panel"><div class="project-assurance-panel-heading"><div><h3>Priority attention queue</h3>' +
      '<p>Items generated from current work, commitment and follow-up statuses.</p></div><span class="project-assurance-count">' + outstandingActions.length + ' items</span></div>' +
      '<div class="project-assurance-queue">' + queueMarkup + '</div></section>' +
      '<section class="project-assurance-panel"><div class="project-assurance-panel-heading"><div><h3>Completion indicators</h3><p>Operational progress only; not independent verification.</p></div></div>' +
      assuranceProgress("Work items", metrics.completedWorkItems, metrics.workItemCount) +
      assuranceProgress("RAP / LRP commitments", metrics.completedCommitments, metrics.commitmentCount) +
      '<div class="project-assurance-mini-summary"><span><b>' + metrics.siteCount + '</b> sites</span><span><b>' + metrics.assetReferenceCount + '</b> asset references</span><span><b>' + metrics.teamMemberCount + '</b> team members</span><span><b>' + metrics.activityCount + '</b> recent activity entries</span></div>' +
      '<button class="button button-outline project-readiness-link" type="button" data-project-tab="readiness">Open project readiness review</button><button class="button button-primary project-readiness-link" type="button" data-project-tab="monitoring">Open independent monitoring &amp; verification</button></section></div>' +
      renderProjectRoleMatrix() +
      '<p class="project-assurance-disclaimer">This dashboard is an internal management snapshot from records visible to your account. It is not a statutory approval, legal determination, title record, official valuation, compensation decision or Government clearance.</p>';
  }

  function renderReadinessReview() {
    const report = buildProjectAssuranceReport(assuranceBundle());
    const result = report.readiness;
    const labels = { pass: "Recorded", attention: "Attention required", review: "Review recommended", not_assessed: "Not assessed" };
    const rows = result.checks.map(item =>
      '<article class="project-readiness-check ' + item.status + '"><div class="project-readiness-check-top"><div>' +
      '<small>' + escapeHtml(item.group) + '</small><h4>' + escapeHtml(item.title) + '</h4></div>' +
      '<span class="project-readiness-status ' + item.status + '">' + escapeHtml(labels[item.status] || item.status) + '</span></div>' +
      '<p>' + escapeHtml(item.detail) + '</p></article>'
    ).join("");
    return '<div class="project-assurance-toolbar"><div><span class="eyebrow">INTERNAL PROJECT CONTROL</span>' +
      '<h3>Project readiness review</h3><p>Rule-based checks on the current project snapshot; no legal decision is made here.</p></div>' +
      '<div class="project-report-actions"><button class="button button-outline" type="button" data-assurance-export="csv">Export CSV</button>' +
      '<button class="button button-outline" type="button" data-assurance-export="json">Download JSON</button>' +
      '<button class="button button-primary" type="button" data-assurance-export="print">Print review</button></div></div>' +
      '<section class="project-readiness-summary ' + (result.attentionCount ? "attention" : result.reviewCount ? "review" : "neutral") + '">' +
      '<div><span>Current review outcome</span><strong>' + escapeHtml(result.outcome) + '</strong><small>As of ' + escapeHtml(dateLabel(result.generatedAsOf)) + '</small></div>' +
      '<div class="project-readiness-summary-counts"><span><b>' + result.attentionCount + '</b> attention</span><span><b>' + result.reviewCount + '</b> review</span><span><b>' + result.notAssessedCount + '</b> not assessed</span></div></section>' +
      '<div class="project-readiness-checks">' + rows + '</div>' +
      '<div class="notice warning project-readiness-disclaimer"><b>IMPORTANT:</b> This is an internal project-management checklist generated from available records. It does not certify legal compliance, confirm title or ownership, approve a resettlement plan, determine compensation, clear a project or replace any competent authority.</div>';
  }

  function safeReportName(projectCode, suffix) {
    const code = String(projectCode || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return "landdesk-" + (code || "project") + "-assurance-" + suffix;
  }

  function downloadReportFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printAssuranceReport(report) {
    const printWindow = window.open("", "_blank");
    if (!printWindow) throw new Error("Your browser blocked the report window. Allow pop-ups for this site and try again.");
    printWindow.addEventListener("load", () => { printWindow.focus(); printWindow.print(); }, { once: true });
    const readinessRows = report.readiness.checks.map(item =>
      '<tr><td>' + escapeHtml(item.group) + '</td><td>' + escapeHtml(item.title) + '</td><td>' +
      escapeHtml(item.status.replaceAll("_", " ")) + '</td><td>' + escapeHtml(item.detail) + '</td></tr>'
    ).join("");
    const workRows = report.records.workItems.map(item =>
      '<tr><td>' + escapeHtml(item.referenceCode) + '</td><td>' + escapeHtml(item.title) + '</td><td>' +
      escapeHtml(item.status) + '</td><td>' + escapeHtml(item.assignedUser || "Unassigned") + '</td><td>' +
      escapeHtml(dateLabel(item.dueDate)) + '</td></tr>'
    ).join("");
    const commitmentRows = report.records.commitments.map(item =>
      '<tr><td>' + escapeHtml(item.commitmentCode) + '</td><td>' + escapeHtml(item.title) + '</td><td>' +
      escapeHtml(item.status) + '</td><td>' + escapeHtml(item.responsibleParty || "Not recorded") + '</td><td>' +
      escapeHtml(dateLabel(item.dueDate)) + '</td></tr>'
    ).join("");
    const siteRows = report.records.sites.map(item =>
      '<tr><td>' + escapeHtml(item.siteCode) + '</td><td>' + escapeHtml(item.name) + '</td><td>' +
      escapeHtml(item.siteType) + '</td><td>' + escapeHtml([item.district, item.chiefdom, item.community].filter(Boolean).join(" · ")) +
      '</td><td>' + escapeHtml(item.status) + '</td><td>' + escapeHtml(item.externalSiteReference || item.externalMapReference) + '</td></tr>'
    ).join("");
    const assetRows = report.records.assetReferences.map(item =>
      '<tr><td>' + escapeHtml(item.assetReference) + '</td><td>' + escapeHtml(item.assetCategory) + '</td><td>' +
      escapeHtml(item.impactType) + '</td><td>' + escapeHtml(item.evidenceStatus) + '</td><td>' +
      escapeHtml([item.district, item.community].filter(Boolean).join(" · ")) + '</td><td>' +
      escapeHtml([item.externalSurveyReference, item.externalValuationReference, item.externalLandRecordReference].filter(Boolean).join(" | ")) + '</td></tr>'
    ).join("");
    const consultationRows = report.records.consultations.map(item =>
      '<tr><td>' + escapeHtml(dateLabel(item.eventDate)) + '</td><td>' + escapeHtml(item.eventType) + '</td><td>' +
      escapeHtml(item.topic) + '</td><td>' + escapeHtml(item.community) + '</td><td>' + item.participantsTotal +
      '</td><td>' + escapeHtml(item.followUpRequired ? "Follow-up required" : "Recorded") + '</td></tr>'
    ).join("");
    const responsibilityRows = (report.records.institutionalResponsibilities || []).map(item =>
      '<tr><td>' + escapeHtml(item.responsibilityArea) + '</td><td>' + escapeHtml(item.responsibleInstitution) + '</td><td>' + escapeHtml(item.responsibleUnit || "Not recorded") + '</td><td>' + escapeHtml(item.coordinationOwnerRole) + '</td><td>' + escapeHtml(item.coordinationStatus) + '</td><td>' + escapeHtml(dateLabel(item.targetDate)) + '</td><td>' + escapeHtml(item.externalMandateReference || "Not recorded") + '</td></tr>'
    ).join("");
    const evidenceRows = report.records.evidence.map(item =>
      '<tr><td>' + escapeHtml(item.fileName) + '</td><td>' + escapeHtml(item.category) + '</td><td>' +
      escapeHtml(item.parentType) + '</td><td>' + escapeHtml((Number(item.fileSize) / 1024).toFixed(0) + " KB") + '</td><td>' +
      escapeHtml(dateLabel(item.createdAt)) + '</td></tr>'
    ).join("");
    const activityRows = report.records.activity.slice(0, 25).map(item =>
      '<tr><td>' + escapeHtml(dateLabel(item.createdAt)) + '</td><td>' + escapeHtml(item.recordType) + '</td><td>' +
      escapeHtml(item.action) + '</td><td>' + escapeHtml(item.summary) + '</td></tr>'
    ).join("");
    const title = escapeHtml(report.project.projectCode + " · " + report.project.name);
    const content = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LandDesk assurance report</title>' +
      '<style>body{font:13px Arial,sans-serif;color:#1c3129;margin:28px}h1,h2{color:#174b3d}h1{font-size:22px}h2{font-size:15px;margin:24px 0 8px}.muted{color:#617269}table{width:100%;border-collapse:collapse;margin:8px 0 18px}th,td{text-align:left;vertical-align:top;padding:8px;border:1px solid #d8e1dc;font-size:11px}th{background:#eef3ef}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.kpis div{border:1px solid #d8e1dc;padding:10px}.kpis b{display:block;font-size:18px;color:#174b3d}.notice{border:1px solid #cfaa5b;padding:10px;margin:16px 0;line-height:1.5}.small{font-size:10px}@media print{body{margin:12mm}button{display:none}.kpis{grid-template-columns:repeat(4,1fr)}}@media(max-width:700px){.kpis{grid-template-columns:repeat(2,1fr)}}@page{size:A4;margin:12mm}</style></head><body>' +
      '<h1>LandDesk — Project Assurance Report</h1><p class="muted">' + title + '</p><p class="small">Generated ' + escapeHtml(new Date(report.generatedAt).toLocaleString("en-SL")) + ' · Reporting date ' + escapeHtml(report.asOf) + '</p>' +
      '<div class="kpis"><div><b>' + report.metrics.openWorkItems + '</b>Open work items</div><div><b>' + report.metrics.overdueWorkItems + '</b>Overdue work items</div><div><b>' + report.metrics.openCommitments + '</b>Open RAP/LRP commitments</div><div><b>' + report.metrics.overdueCommitments + '</b>Overdue commitments</div><div><b>' + report.metrics.consultationFollowUps + '</b>Consultation follow-ups</div><div><b>' + report.metrics.assetsNeedingFollowUp + '</b>Asset references needing follow-up</div><div><b>' + report.metrics.evidenceFileCount + '</b>Evidence files</div><div><b>' + report.metrics.assetsAwaitingAuthority + '</b>External referrals</div></div>' +
      '<h2>Internal readiness outcome: ' + escapeHtml(report.readiness.outcome) + '</h2>' +
      '<table><thead><tr><th>Control area</th><th>Check</th><th>Status</th><th>Finding</th></tr></thead><tbody>' + readinessRows + '</tbody></table>' +
      '<h2>Work items</h2><table><thead><tr><th>Reference</th><th>Action</th><th>Status</th><th>Assigned account</th><th>Due</th></tr></thead><tbody>' + (workRows || '<tr><td colspan="5">No work items recorded.</td></tr>') + '</tbody></table>' +
      '<h2>Project sites</h2><table><thead><tr><th>Site code</th><th>Name</th><th>Type</th><th>Administrative locality</th><th>Status</th><th>External map/site ref</th></tr></thead><tbody>' + (siteRows || '<tr><td colspan="6">No site references recorded.</td></tr>') + '</tbody></table>' +
      '<h2>Affected-asset references</h2><table><thead><tr><th>Reference</th><th>Category</th><th>Impact</th><th>Evidence status</th><th>Locality</th><th>External references</th></tr></thead><tbody>' + (assetRows || '<tr><td colspan="6">No asset references recorded.</td></tr>') + '</tbody></table>' +
      '<h2>Consultation and disclosure events</h2><table><thead><tr><th>Date</th><th>Event</th><th>Topic</th><th>Community</th><th>Aggregate participants</th><th>Follow-up</th></tr></thead><tbody>' + (consultationRows || '<tr><td colspan="6">No consultation events recorded.</td></tr>') + '</tbody></table>' +
      '<h2>Institutional responsibility coordination</h2><table><thead><tr><th>Area</th><th>Institution</th><th>Unit</th><th>Project coordination owner</th><th>Status</th><th>Target date</th><th>External reference</th></tr></thead><tbody>' + (responsibilityRows || '<tr><td colspan="7">No institutional coordination records.</td></tr>') + '</tbody></table>' +
      '<p class="small muted">The coordination matrix is not a statutory delegation, mandate determination or evidence of institutional acceptance.</p>' +
      '<h2>Evidence register</h2><table><thead><tr><th>File</th><th>Category</th><th>Parent</th><th>Size</th><th>Recorded</th></tr></thead><tbody>' + (evidenceRows || '<tr><td colspan="5">No evidence files recorded.</td></tr>') + '</tbody></table>' +
      '<h2>Recent activity (up to 25 entries)</h2><table><thead><tr><th>Date</th><th>Record</th><th>Action</th><th>Summary</th></tr></thead><tbody>' + (activityRows || '<tr><td colspan="4">No activity entries recorded.</td></tr>') + '</tbody></table>' +
      '<div class="notice"><b>Scope:</b> ' + escapeHtml(report.disclaimer) + '</div><p class="small muted">Generated from project records visible to the signed-in user. This report is a snapshot and may exclude records beyond the current activity-history retrieval limit. Confirm underlying records in the authorised project workspace before relying on this report.</p>' +
      '</body></html>';
    printWindow.document.open();
    printWindow.document.write(content);
    printWindow.document.close();
  }

  function exportAssuranceReport(format) {
    if (!state.activeProject) throw new Error("Open a project before exporting its report.");
    const report = buildProjectAssuranceReport(assuranceBundle());
    if (format === "json") {
      downloadReportFile(safeReportName(report.project.projectCode, "report.json"), JSON.stringify(report, null, 2), "application/json;charset=utf-8");
    } else if (format === "csv") {
      downloadReportFile(safeReportName(report.project.projectCode, "records.csv"), toProjectAssuranceCSV(report), "text/csv;charset=utf-8");
    } else if (format === "print") {
      printAssuranceReport(report);
    } else {
      throw new Error("Unsupported report format.");
    }
    message("Project assurance report prepared. Handle exported files under your organisation's records policy.");
  }

  function renderTab() {
    const panel = $("#project-tab-panel");
    if (!panel) return;
    const renderers = {
      assurance: renderAssuranceDashboard,
      readiness: renderReadinessReview,
      "work-items": renderWorkItems,
      sites: renderSites,
      assets: renderAssets,
      consultations: renderConsultations,
      commitments: renderCommitments,
      compensation: renderCompensation,
      monitoring: renderMonitoringCentre,
      responsibilities: renderResponsibilities,
      risks: renderRisks,
      evidence: renderEvidence,
      team: renderTeam,
      activity: renderActivity
    };
    panel.innerHTML = (renderers[state.tab] || renderWorkItems)();
  }

  function renderWorkspace() {
    const createToggle = $("#project-create-toggle");
    if (createToggle) createToggle.hidden = !workspaceAdmin();
    renderProjectList();
    renderEmptyWorkspace();
    if (!state.activeProject) return;
    renderProjectHeader();
    renderTabs();
    renderTab();
  }

  async function loadWorkspacePeople() {
    if (!workspaceAdmin() || !orgId()) { state.workspacePeople = []; return; }
    const { data, error } = await supabase().from("organization_members").select("user_id,role").eq("organization_id",orgId());
    if (error) { console.warn("Could not load organisation members for project assignment:",error.message); state.workspacePeople=[]; return; }
    const ids = (data || []).map(row=>row.user_id);
    let profiles = [];
    if (ids.length) {
      const result = await supabase().from("profiles").select("id,full_name").in("id",ids);
      if (!result.error) profiles = result.data || [];
    }
    const lookup = new Map(profiles.map(row=>[row.id,row.full_name]));
    state.workspacePeople = (data || []).map(row=>({user_id:row.user_id,role:row.role,full_name:lookup.get(row.user_id) || ""}));
  }

  async function loadSelectedProject() {
    const project = state.activeProject;
    if (!project) return;
    const db = supabase();
    const requests = await Promise.all([
      db.from("project_members").select("project_id,user_id,role,created_at").eq("project_id",project.id),
      db.from("project_work_items").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_sites").select("*").eq("project_id",project.id).order("name",{ascending:true}),
      db.from("affected_asset_refs").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("consultation_events").select("*").eq("project_id",project.id).order("event_date",{ascending:false}),
      db.from("resettlement_commitments").select("*").eq("project_id",project.id).order("due_date",{ascending:true}),
      db.from("project_compensation_tracking").select("*").eq("project_id",project.id).order("target_date",{ascending:true}),
      db.from("project_monitoring_findings").select("*").eq("project_id",project.id).order("reviewed_on",{ascending:false}),
      db.from("project_corrective_actions").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_institutional_responsibilities").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_risks").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_evidence").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_activity").select("id,record_type,record_id,action,summary,created_at").eq("project_id",project.id).order("created_at",{ascending:false}).limit(100)
    ]);
    const labels = ["project team","work items","project sites","affected-asset references","consultation records","RAP/LRP commitments","compensation progress","independent monitoring findings","corrective actions","institutional responsibilities","risk register","project evidence","activity history"];
    for (let i=0;i<requests.length;i++) {
      if (requests[i].error) throw new Error("Could not load " + labels[i] + ": " + requests[i].error.message);
    }
    const [members,workItems,sites,assets,consultations,commitments,compensation,monitoringFindings,correctiveActions,responsibilities,risks,evidence,activity] = requests.map(row=>row.data || []);
    let profiles = [];
    const ids = members.map(row=>row.user_id);
    if (ids.length) {
      const result = await db.from("profiles").select("id,full_name").in("id",ids);
      if (!result.error) profiles = result.data || [];
    }
    const profileNames = new Map(profiles.map(row=>[row.id,row.full_name]));
    state.members = members.map(row=>({...row,full_name:profileNames.get(row.user_id) || ""}));
    state.workItems = workItems;
    state.sites = sites;
    state.assets = assets;
    state.consultations = consultations;
    state.commitments = commitments;
    state.compensation = compensation;
    state.monitoringFindings = monitoringFindings;
    state.correctiveActions = correctiveActions;
    state.responsibilities = responsibilities;
    state.risks = risks;
    state.evidence = evidence;
    state.activity = activity;
    for (const file of state.evidence) {
      const signed = await db.storage.from("landdesk-project-evidence").createSignedUrl(file.storage_path,300);
      file.signed_url = signed.error ? "" : signed.data?.signedUrl || "";
    }
    await loadWorkspacePeople();
  }

  async function load(preferredProjectId = null) {
    if (state.loading) return;
    state.loading = true;
    message("Loading project workspaces…");
    try {
      const db = supabase();
      if (!db || !user() || !orgId()) {
        state.projects=[]; state.activeProject=null; state.portfolio=[]; state.responsibilities=[]; renderPortfolio(); renderWorkspace();
        message("Sign in with an authorised organisation account to use project assurance.",true);
        return;
      }
      const {data,error} = await db.from("projects")
        .select("id,organization_id,project_code,name,sector,proponent,implementation_unit,description,districts,communities,start_date,end_date,status,created_at,updated_at")
        .eq("organization_id",orgId()).order("updated_at",{ascending:false});
      if (error) throw error;
      state.projects = data || [];
      const requested = preferredProjectId || state.activeProject?.id;
      state.activeProject = state.projects.find(item=>item.id===requested) || state.projects[0] || null;
      await loadPortfolio();
      if (state.activeProject) await loadSelectedProject();
      else { state.members=[];state.workItems=[];state.sites=[];state.assets=[];state.consultations=[];state.commitments=[];state.responsibilities=[];state.evidence=[];state.activity=[];state.workspacePeople=[]; }
      renderPortfolio();
      renderWorkspace();
      message(state.projects.length ? "" : "No project registered yet. Create the first project to start using this workspace.");
    } catch (error) {
      console.error("Project operations:",error);
      message(error.message || "Project operations could not be loaded.",true);
    } finally { state.loading=false; }
  }

  async function createProject(form) {
    if (!workspaceAdmin()) throw new Error("Only the organisation Owner or Administrator can register a project.");
    const data = new FormData(form);
    const payload = {
      organization_id:orgId(),
      project_code:String(data.get("project_code")||"").trim().toUpperCase(),
      name:String(data.get("name")||"").trim(),
      sector:String(data.get("sector")||"other"),
      proponent:String(data.get("proponent")||"").trim(),
      implementation_unit:String(data.get("implementation_unit")||"").trim(),
      description:String(data.get("description")||"").trim(),
      districts:String(data.get("districts")||"").split(",").map(x=>x.trim()).filter(Boolean),
      communities:String(data.get("communities")||"").split(",").map(x=>x.trim()).filter(Boolean),
      start_date:String(data.get("start_date")||"") || null,
      end_date:String(data.get("end_date")||"") || null,
      status:"planning"
    };
    if (!payload.project_code || !payload.name || !payload.proponent) throw new Error("Project code, project name and proponent are required.");
    const {data:createdId,error} = await supabase().rpc("create_project",{
      p_organization_id:payload.organization_id,
      p_project_code:payload.project_code,
      p_name:payload.name,
      p_sector:payload.sector,
      p_proponent:payload.proponent,
      p_implementation_unit:payload.implementation_unit,
      p_description:payload.description,
      p_districts:payload.districts,
      p_communities:payload.communities,
      p_start_date:payload.start_date,
      p_end_date:payload.end_date
    });
    if (error) throw error;
    form.reset();
    $("#project-create-form").hidden = true;
    await load(createdId);
    message("Project registered. Your account has been added as its Project Manager.");
  }


  async function createSite(form) {
    if (!canWriteSites()) throw new Error("Your project role cannot register project sites.");
    const data = new FormData(form);
    const payload = {
      project_id:state.activeProject.id,
      site_code:String(data.get("site_code")||"").trim().toUpperCase(),
      name:String(data.get("name")||"").trim(),
      site_type:String(data.get("site_type")||"other"),
      district:String(data.get("district")||"").trim(),
      chiefdom:String(data.get("chiefdom")||"").trim(),
      community:String(data.get("community")||"").trim(),
      location_description:String(data.get("location_description")||"").trim(),
      external_site_reference:String(data.get("external_site_reference")||"").trim(),
      external_map_reference:String(data.get("external_map_reference")||"").trim(),
      description:String(data.get("description")||"").trim(),
      status:String(data.get("status")||"planning")
    };
    if (!payload.site_code || !payload.name) throw new Error("Site code and site name are required.");
    const {error} = await supabase().from("project_sites").insert(payload);
    if (error) throw error;
    form.reset();
    await load(state.activeProject.id);
    state.tab="sites";renderTabs();renderTab();
    message("Project site registered.");
  }

  async function saveSiteStatus(form) {
    if (!canWriteSites()) throw new Error("Your project role cannot update project-site status.");
    const id=form.dataset.recordId;
    const status=new FormData(form).get("status");
    const {error}=await supabase().from("project_sites").update({status}).eq("id",id).eq("project_id",state.activeProject.id);
    if(error) throw error;
    await load(state.activeProject.id);
    state.tab="sites";renderTabs();renderTab();
    message("Project-site status updated.");
  }

  async function createAssetReference(form) {
    if (!canWriteAssets()) throw new Error("Your project role cannot add affected-asset references.");
    const data=new FormData(form);
    const payload={
      project_id:state.activeProject.id,
      site_id:String(data.get("site_id")||"") || null,
      asset_reference:String(data.get("asset_reference")||"").trim().toUpperCase(),
      asset_category:String(data.get("asset_category")||"other"),
      impact_type:String(data.get("impact_type")||"other"),
      description:String(data.get("description")||"").trim(),
      district:String(data.get("district")||"").trim(),
      community:String(data.get("community")||"").trim(),
      external_survey_reference:String(data.get("external_survey_reference")||"").trim(),
      external_valuation_reference:String(data.get("external_valuation_reference")||"").trim(),
      external_land_record_reference:String(data.get("external_land_record_reference")||"").trim(),
      evidence_status:String(data.get("evidence_status")||"identified"),
      follow_up_note:String(data.get("follow_up_note")||"").trim()
    };
    if(!payload.asset_reference) throw new Error("Enter a project-generated asset reference.");
    const {error}=await supabase().from("affected_asset_refs").insert(payload);
    if(error) throw error;
    form.reset();
    await load(state.activeProject.id);
    state.tab="assets";renderTabs();renderTab();
    message("Affected-asset reference saved.");
  }

  async function saveAssetEvidenceStatus(form) {
    if (!canWriteAssets()) throw new Error("Your project role cannot update asset-reference status.");
    const id=form.dataset.recordId;
    const evidence_status=new FormData(form).get("evidence_status");
    const {error}=await supabase().from("affected_asset_refs").update({evidence_status}).eq("id",id).eq("project_id",state.activeProject.id);
    if(error) throw error;
    await load(state.activeProject.id);
    state.tab="assets";renderTabs();renderTab();
    message("Asset evidence status updated.");
  }

  async function createWorkItem(form) {
    if (!canWriteWork()) throw new Error("Your project role cannot create work items.");
    const data = new FormData(form);
    const payload = {
      project_id:state.activeProject.id,
      workstream:String(data.get("workstream")),
      title:String(data.get("title")||"").trim(),
      description:String(data.get("description")||"").trim(),
      priority:String(data.get("priority")||"Normal"),
      status:"Open",
      assigned_to:String(data.get("assigned_to")||"") || null,
      due_date:String(data.get("due_date")||"") || null,
      external_reference:String(data.get("external_reference")||"").trim()
    };
    if (!payload.title) throw new Error("Enter a work item title.");
    const {error} = await supabase().from("project_work_items").insert(payload);
    if (error) throw error;
    form.reset();
    await load(state.activeProject.id);
    message("Project work item created.");
  }

  async function saveWorkItemStatus(form) {
    if (!canWriteWork()) throw new Error("Your project role cannot update work items.");
    const id = form.dataset.recordId;
    const status = new FormData(form).get("status");
    const {error} = await supabase().from("project_work_items").update({status}).eq("id",id).eq("project_id",state.activeProject.id);
    if (error) throw error;
    await load(state.activeProject.id);
    message("Work item status updated.");
  }

  async function createConsultation(form) {
    if (!canWriteWork()) throw new Error("Your project role cannot create consultation records.");
    const data = new FormData(form);
    const payload = {
      project_id:state.activeProject.id,
      event_type:String(data.get("event_type")),
      event_date:String(data.get("event_date")),
      district:String(data.get("district")||"").trim(),
      community:String(data.get("community")||"").trim(),
      location_description:String(data.get("location_description")||"").trim(),
      languages_used:String(data.get("languages_used")||"").split(",").map(x=>x.trim()).filter(Boolean),
      topic:String(data.get("topic")||"").trim(),
      summary:String(data.get("summary")||"").trim(),
      participants_total:Number(data.get("participants_total")||0),
      follow_up_required:data.has("follow_up_required"),
      follow_up_summary:String(data.get("follow_up_summary")||"").trim(),
      external_reference:String(data.get("external_reference")||"").trim()
    };
    if (!payload.event_date || !payload.community || !payload.topic || payload.summary.length < 10) throw new Error("Complete the event date, community, topic and summary.");
    const {error} = await supabase().from("consultation_events").insert(payload);
    if (error) throw error;
    form.reset();
    await load(state.activeProject.id);
    message("Consultation record saved.");
  }

  async function createCommitment(form) {
    if (!canWriteCommitments()) throw new Error("Your project role cannot create plan commitments.");
    const data = new FormData(form);
    const payload = {
      project_id:state.activeProject.id,
      plan_type:String(data.get("plan_type")),
      commitment_code:String(data.get("commitment_code")||"").trim().toUpperCase(),
      title:String(data.get("title")||"").trim(),
      description:String(data.get("description")||"").trim(),
      responsible_party:String(data.get("responsible_party")||"").trim(),
      milestone:String(data.get("milestone")||"").trim(),
      due_date:String(data.get("due_date")||"") || null,
      status:String(data.get("status")||"Planned"),
      external_approval_reference:String(data.get("external_approval_reference")||"").trim(),
      evidence_reference:String(data.get("evidence_reference")||"").trim()
    };
    if (!payload.commitment_code || !payload.title) throw new Error("Commitment code and title are required.");
    const {error} = await supabase().from("resettlement_commitments").insert(payload);
    if (error) throw error;
    form.reset();
    await load(state.activeProject.id);
    message("RAP / LRP commitment saved.");
  }

  async function saveCommitmentStatus(form) {
    if (!canWriteCommitments()) throw new Error("Your project role cannot update plan commitments.");
    const id = form.dataset.recordId;
    const status = new FormData(form).get("status");
    const {error} = await supabase().from("resettlement_commitments").update({status}).eq("id",id).eq("project_id",state.activeProject.id);
    if (error) throw error;
    await load(state.activeProject.id);
    message("Commitment progress updated.");
  }

  async function createResponsibility(form) {
    if (!canWriteResponsibilities()) throw new Error("Your project role cannot maintain institutional responsibility records.");
    const data=new FormData(form);
    const payload={
      project_id:state.activeProject.id,
      responsibility_area:String(data.get("responsibility_area")||"other"),
      responsible_institution:String(data.get("responsible_institution")||"").trim(),
      responsible_unit:String(data.get("responsible_unit")||"").trim(),
      supporting_institutions:String(data.get("supporting_institutions")||"").split(",").map(value=>value.trim()).filter(Boolean).slice(0,12),
      coordination_owner_role:String(data.get("coordination_owner_role")||"project_manager"),
      responsibility_summary:String(data.get("responsibility_summary")||"").trim(),
      external_mandate_reference:String(data.get("external_mandate_reference")||"").trim(),
      target_date:String(data.get("target_date")||"")||null,
      coordination_status:String(data.get("coordination_status")||"proposed"),
      notes:String(data.get("notes")||"").trim()
    };
    if(payload.responsible_institution.length<2||payload.responsibility_summary.length<5)throw new Error("Enter the responsible institution and a responsibility summary.");
    if(payload.supporting_institutions.some(value=>value.length>180))throw new Error("Each supporting institution must be 180 characters or fewer.");
    const {error}=await supabase().from("project_institutional_responsibilities").insert(payload);
    if(error)throw error;
    form.reset();
    await load(state.activeProject.id);
    state.tab="responsibilities";renderTabs();renderTab();
    message("Institutional coordination responsibility recorded.");
  }

  async function saveResponsibilityStatus(form) {
    if(!canWriteResponsibilities())throw new Error("Your project role cannot update institutional coordination status.");
    const id=form.dataset.recordId;
    const coordination_status=String(new FormData(form).get("coordination_status")||"proposed");
    const {error}=await supabase().from("project_institutional_responsibilities").update({coordination_status}).eq("id",id).eq("project_id",state.activeProject.id);
    if(error)throw error;
    await load(state.activeProject.id);
    state.tab="responsibilities";renderTabs();renderTab();
    message("Institutional coordination status updated.");
  }

  async function createCompensation(form) {
    if(!canWriteCompensation())throw new Error("Your project role cannot maintain compensation progress.");
    const d=new FormData(form);
    const p={project_id:state.activeProject.id,record_code:String(d.get("record_code")||"").trim().toUpperCase(),compensation_category:String(d.get("compensation_category")||"other"),title:String(d.get("title")||"").trim(),description:String(d.get("description")||"").trim(),plan_type:String(d.get("plan_type")||"RAP"),approval_reference:String(d.get("approval_reference")||"").trim(),funding_source:String(d.get("funding_source")||"").trim(),currency_code:String(d.get("currency_code")||"SLE"),approved_aggregate_amount:Number(d.get("approved_aggregate_amount")||0),reported_aggregate_paid_amount:Number(d.get("reported_aggregate_paid_amount")||0),aggregate_cases_count:Number(d.get("aggregate_cases_count")||0),reported_completed_cases_count:Number(d.get("reported_completed_cases_count")||0),funding_status:String(d.get("funding_status")||"not_confirmed"),delivery_status:String(d.get("delivery_status")||"planned"),responsible_party:String(d.get("responsible_party")||"").trim(),target_date:String(d.get("target_date")||"")||null,external_payment_batch_reference:String(d.get("external_payment_batch_reference")||"").trim(),reconciliation_reference:String(d.get("reconciliation_reference")||"").trim(),evidence_reference:String(d.get("evidence_reference")||"").trim(),notes:String(d.get("notes")||"").trim(),created_by:user().id};
    if(!p.record_code||p.title.length<3||p.description.length<5||!p.approval_reference||!p.funding_source||!p.responsible_party)throw new Error("Complete the required project references and responsible party.");
    if(p.approved_aggregate_amount<0||p.reported_aggregate_paid_amount<0||p.reported_aggregate_paid_amount>p.approved_aggregate_amount||p.reported_completed_cases_count>p.aggregate_cases_count)throw new Error("Reported aggregate figures cannot exceed the approved amount or total aggregate cases.");
    const {error}=await supabase().from("project_compensation_tracking").insert(p);if(error)throw error;
    form.reset();await load(state.activeProject.id);state.tab="compensation";renderTabs();renderTab();message("Compensation progress batch recorded.");
  }

  async function saveCompensationStatus(form) {
    if(!canWriteCompensation())throw new Error("Your project role cannot update compensation progress.");
    const d=new FormData(form),record=state.compensation.find(r=>r.id===form.dataset.recordId);
    if(!record)throw new Error("Compensation tracking record not found.");
    const payload={reported_aggregate_paid_amount:Number(d.get("reported_aggregate_paid_amount")||0),reported_completed_cases_count:Number(d.get("reported_completed_cases_count")||0),funding_status:String(d.get("funding_status")||record.funding_status),delivery_status:String(d.get("delivery_status")||record.delivery_status),reconciliation_reference:String(d.get("reconciliation_reference")||"").trim()};
    if(payload.reported_aggregate_paid_amount<0||payload.reported_aggregate_paid_amount>Number(record.approved_aggregate_amount)||payload.reported_completed_cases_count<0||payload.reported_completed_cases_count>Number(record.aggregate_cases_count))throw new Error("Reported progress exceeds the approved aggregate limits.");
    const {error}=await supabase().from("project_compensation_tracking").update(payload).eq("id",record.id).eq("project_id",state.activeProject.id);if(error)throw error;
    await load(state.activeProject.id);state.tab="compensation";renderTabs();renderTab();message("Compensation progress updated.");
  }


  async function createMonitoringFinding(form) {
    if(memberRole()!=="auditor")throw new Error("Only an assigned project Auditor can submit independent monitoring findings.");
    const d=new FormData(form);
    const p={project_id:state.activeProject.id,finding_code:String(d.get("finding_code")||"").trim().toUpperCase(),review_type:String(d.get("review_type")||"other"),finding_category:String(d.get("finding_category")||"other"),title:String(d.get("title")||"").trim(),finding_summary:String(d.get("finding_summary")||"").trim(),severity:String(d.get("severity")||"moderate"),assessment:String(d.get("assessment")||"unable_to_verify"),methodology:String(d.get("methodology")||"").trim(),source_reference:String(d.get("source_reference")||"").trim(),evidence_reference:String(d.get("evidence_reference")||"").trim(),reviewer_notes:String(d.get("reviewer_notes")||"").trim(),reviewed_on:String(d.get("reviewed_on")||""),reviewer_user_id:user().id};
    if(!p.finding_code||p.title.length<3||p.finding_summary.length<10||!p.reviewed_on)throw new Error("Complete the finding reference, title, summary and review date.");
    const {error}=await supabase().from("project_monitoring_findings").insert(p);if(error)throw error;
    form.reset();await load(state.activeProject.id);state.tab="monitoring";renderTabs();renderTab();message("Independent monitoring finding submitted. It cannot be edited by the submitting reviewer.");
  }
  async function createCorrectiveAction(form) {
    if(!canWriteCommitments())throw new Error("Your project role cannot register corrective actions.");
    const d=new FormData(form);
    const p={project_id:state.activeProject.id,finding_id:String(d.get("finding_id")||""),action_code:String(d.get("action_code")||"").trim().toUpperCase(),action_title:String(d.get("action_title")||"").trim(),action_description:String(d.get("action_description")||"").trim(),responsible_party:String(d.get("responsible_party")||"").trim(),target_date:String(d.get("target_date")||"")||null,created_by:user().id};
    if(!p.finding_id||!p.action_code||p.action_title.length<3||p.action_description.length<5||!p.responsible_party)throw new Error("Complete the finding link, action reference, title, description and responsible party.");
    const {error}=await supabase().from("project_corrective_actions").insert(p);if(error)throw error;
    form.reset();await load(state.activeProject.id);state.tab="monitoring";renderTabs();renderTab();message("Corrective action registered for project-team follow-up.");
  }
  async function saveCorrectiveActionStatus(form) {
    if(!canWriteCommitments())throw new Error("Your project role cannot update corrective actions.");
    const d=new FormData(form),payload={status:String(d.get("status")||"open"),response_reference:String(d.get("response_reference")||"").trim(),closure_evidence_reference:String(d.get("closure_evidence_reference")||"").trim()};
    const {error}=await supabase().from("project_corrective_actions").update(payload).eq("id",form.dataset.recordId).eq("project_id",state.activeProject.id);if(error)throw error;
    await load(state.activeProject.id);state.tab="monitoring";renderTabs();renderTab();message("Corrective action progress updated; independent reviewer acceptance is still required.");
  }
  async function reviewCorrectiveAction(form) {
    if(memberRole()!=="auditor")throw new Error("Only the assigned independent Auditor can review corrective-action closure.");
    const status=String(new FormData(form).get("status")||"");
    if(!["accepted_closed","returned_for_action"].includes(status))throw new Error("Select a valid independent review decision.");
    const {error}=await supabase().from("project_corrective_actions").update({status}).eq("id",form.dataset.recordId).eq("project_id",state.activeProject.id).eq("status","awaiting_review");if(error)throw error;
    await load(state.activeProject.id);state.tab="monitoring";renderTabs();renderTab();message("Independent corrective-action review decision recorded.");
  }

  async function createRisk(form) {
    if(!canWriteRisks())throw new Error("Your project role cannot maintain risks and issues.");
    const d=new FormData(form);
    const p={project_id:state.activeProject.id,risk_code:String(d.get("risk_code")||"").trim().toUpperCase(),category:String(d.get("category")||"other"),title:String(d.get("title")||"").trim(),description:String(d.get("description")||"").trim(),inherent_rating:String(d.get("inherent_rating")||"medium").toLowerCase(),mitigation_action:String(d.get("mitigation_action")||"").trim(),owner_user_id:String(d.get("owner_user_id")||"")||null,due_date:String(d.get("due_date")||"")||null,external_reference:String(d.get("external_reference")||"").trim(),created_by:user().id};
    if(!p.risk_code||p.title.length<3||p.description.length<10||p.mitigation_action.length<5)throw new Error("Complete the reference, title, description and mitigation action.");
    const {error}=await supabase().from("project_risks").insert(p);if(error)throw error;
    form.reset();await load(state.activeProject.id);state.tab="risks";renderTabs();renderTab();message("Project risk / issue recorded.");
  }

  async function saveRiskStatus(form) {
    if(!canWriteRisks())throw new Error("Your project role cannot update risks and issues.");
    const d=new FormData(form),p={status:String(d.get("status")||"open"),residual_rating:String(d.get("residual_rating")||"")||null};
    const {error}=await supabase().from("project_risks").update(p).eq("id",form.dataset.recordId).eq("project_id",state.activeProject.id);if(error)throw error;
    await load(state.activeProject.id);state.tab="risks";renderTabs();renderTab();message("Risk status updated.");
  }

  async function addProjectMember(form) {
    if (!canManageTeam()) throw new Error("Only the organisation Owner or Administrator can add project members.");
    const data = new FormData(form);
    const payload = {project_id:state.activeProject.id,organization_id:orgId(),user_id:String(data.get("user_id")),role:String(data.get("role"))};
    if (!payload.user_id) throw new Error("Select an organisation member.");
    const {error} = await supabase().from("project_members").insert(payload);
    if (error) throw error;
    await load(state.activeProject.id);
    message("Project team member added.");
  }

  async function removeProjectMember(userId) {
    if (!canManageTeam()) throw new Error("Only the organisation Owner or Administrator can remove project members.");
    if (userId===user()?.id) throw new Error("You cannot remove your own Project Manager membership here.");
    const {error} = await supabase().from("project_members").delete().eq("project_id",state.activeProject.id).eq("user_id",userId);
    if (error) throw error;
    await load(state.activeProject.id);
    message("Project team member removed.");
  }

  async function uploadEvidence(form) {
    if (!canWriteEvidence()) throw new Error("Your project role cannot upload evidence.");
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || !file.size) throw new Error("Choose a file to upload.");
    if (!["application/pdf","image/jpeg","image/png"].includes(file.type)) throw new Error("Only PDF, JPEG and PNG files are accepted.");
    if (file.size>10*1024*1024) throw new Error("The file exceeds the 10 MB limit.");
    const [parentType,parentId] = String(data.get("parent_key")||"").split(":");
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"_").slice(-150) || "evidence";
    const nonce = window.crypto?.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2,10);
    const path = `${state.activeProject.id}/${user().id}/${nonce}-${safeName}`;
    const storage = supabase().storage.from("landdesk-project-evidence");
    const upload = await storage.upload(path,file,{contentType:file.type,upsert:false});
    if (upload.error) throw upload.error;
    const record = {
      project_id:state.activeProject.id,parent_type:parentType,parent_id:parentId,
      category:String(data.get("category")||"supporting_record"),storage_path:path,
      original_filename:file.name.slice(0,255),mime_type:file.type,file_size:file.size,
      notes:String(data.get("notes")||"").trim(),uploaded_by:user().id
    };
    const {error} = await supabase().from("project_evidence").insert(record);
    if (error) {
      await storage.remove([path]);
      throw error;
    }
    await load(state.activeProject.id);
    state.tab="evidence";
    renderTabs();renderTab();
    message("Private project evidence uploaded.");
  }

  async function handleSubmit(event) {
    const form = event.target;
    const actions = {
      "project-create-form":createProject,
      "project-work-item-form":createWorkItem,
      "project-site-form":createSite,
      "project-asset-form":createAssetReference,
      "project-consultation-form":createConsultation,
      "project-commitment-form":createCommitment,
      "project-compensation-form":createCompensation,
      "project-monitoring-finding-form":createMonitoringFinding,
      "project-corrective-action-form":createCorrectiveAction,
      "project-responsibility-form":createResponsibility,
      "project-risk-form":createRisk,
      "project-member-form":addProjectMember,
      "project-evidence-form":uploadEvidence
    };
    let action = actions[form.id];
    if (!action && form.matches("[data-workitem-status-form]")) action=saveWorkItemStatus;
    if (!action && form.matches("[data-site-status-form]")) action=saveSiteStatus;
    if (!action && form.matches("[data-asset-status-form]")) action=saveAssetEvidenceStatus;
    if (!action && form.matches("[data-commitment-status-form]")) action=saveCommitmentStatus;
    if (!action && form.matches("[data-compensation-status-form]")) action=saveCompensationStatus;
    if (!action && form.matches("[data-responsibility-status-form]")) action=saveResponsibilityStatus;
    if (!action && form.matches("[data-risk-status-form]")) action=saveRiskStatus;
    if (!action && form.matches("[data-corrective-action-status-form]")) action=saveCorrectiveActionStatus;
    if (!action && form.matches("[data-corrective-action-review-form]")) action=reviewCorrectiveAction;
    if (!action) return;
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled=true;
    message("Saving project record…");
    try { await action(form); }
    catch (error) {
      console.error("Project operation failed:",error);
      message(error.message || "The project record could not be saved.",true);
    } finally { if (submit) submit.disabled=false; }
  }

  function bind() {
    const rootNode = root();
    if (!rootNode || rootNode.dataset.projectOpsBound==="true") return;
    rootNode.dataset.projectOpsBound="true";
    rootNode.addEventListener("click",async event=>{
      const open = event.target.closest("[data-project-open]");
      const tab = event.target.closest("[data-project-tab]");
      const remove = event.target.closest("[data-project-member-remove]");
      const assuranceExport = event.target.closest("[data-assurance-export]");\n      const scorecardExport = event.target.closest("[data-scorecard-export]");
      const compensationExport = event.target.closest("[data-compensation-export]");
      const toggle = event.target.closest("#project-create-toggle,#project-empty-create");
      const cancel = event.target.closest("#project-create-cancel");
      const portfolioProject = event.target.closest("[data-portfolio-project]");
      const portfolioAction = event.target.closest("[data-portfolio-action]");
      if (portfolioProject) {
        state.activeProject=state.projects.find(item=>item.id===portfolioProject.dataset.portfolioProject)||null;
        state.tab="assurance";
        await load(state.activeProject?.id);
        return;
      }
      if (portfolioAction) {
        try {
          if(portfolioAction.dataset.portfolioAction==="refresh"){await load();message("Project portfolio refreshed.");}
          else if(portfolioAction.dataset.portfolioAction==="csv")exportPortfolioCSV();
          else if(portfolioAction.dataset.portfolioAction==="print")printPortfolioReport();
        } catch(error){message(error.message||"Portfolio action failed.",true);}
        return;
      }
      if (cancel) { const form=$("#project-create-form"); if (form) form.hidden=true; }
      if (compensationExport) { try { exportCompensationCSV(); } catch(error) { message(error.message||"CSV export failed.",true); } return; }
      if (scorecardExport) { try { exportProjectScorecardCSV(); } catch(error) { message(error.message || "Scorecard export failed.",true); } return; }\n      if (assuranceExport) {
        try { exportAssuranceReport(assuranceExport.dataset.assuranceExport); }
        catch (error) { message(error.message || "The report could not be generated.", true); }
        return;
      }
      if (toggle && workspaceAdmin()) {
        const form=$("#project-create-form");
        if (form) { form.hidden = toggle.id === "project-empty-create" ? false : !form.hidden; if (!form.hidden) form.scrollIntoView({behavior:"smooth",block:"start"}); }
      }
      if (open) {
        state.activeProject=state.projects.find(item=>item.id===open.dataset.projectOpen) || null;
        state.tab="assurance";
        await load(state.activeProject?.id);
      }
      if (tab) {
        state.tab=tab.dataset.projectTab;
        renderTabs();renderTab();
      }
      if (remove) {
        try { await removeProjectMember(remove.dataset.projectMemberRemove); }
        catch (error) { message(error.message,true); }
      }
    });
    rootNode.addEventListener("submit",handleSubmit);
    const portfolioRoot=$("#project-portfolio-panel");
    if(portfolioRoot && portfolioRoot.dataset.portfolioBound!=="true"){
      portfolioRoot.dataset.portfolioBound="true";
      portfolioRoot.addEventListener("click",async event=>{
        const action=event.target.closest("[data-portfolio-action]");
        const open=event.target.closest("[data-portfolio-project]");
        if(open){
          state.activeProject=state.projects.find(item=>item.id===open.dataset.portfolioProject)||null;
          state.tab="assurance";
          await load(state.activeProject?.id);
          return;
        }
        if(action){
          try{
            if(action.dataset.portfolioAction==="refresh"){await load();message("Project portfolio refreshed.");}
            else if(action.dataset.portfolioAction==="csv")exportPortfolioCSV();
            else if(action.dataset.portfolioAction==="print")printPortfolioReport();
          }catch(error){message(error.message||"Portfolio action failed.",true);}
        }
      });
    }
  }

  function portfolioRows(){return state.portfolio || [];}

  return {load,bind};
}
