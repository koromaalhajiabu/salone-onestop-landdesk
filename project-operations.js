const $ = (selector, root = document) => root.querySelector(selector);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[char]));
const dateLabel = value => value ? new Date(value + (String(value).length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-SL",{year:"numeric",month:"short",day:"numeric"}) : "—";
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
  ["work-items","Work items"],
  ["consultations","Consultations"],
  ["commitments","RAP / LRP commitments"],
  ["evidence","Evidence"],
  ["team","Project team"],
  ["activity","Activity history"]
];

export function createProjectOperations(context) {
  const state = {
    projects: [], activeProject: null, workItems: [], consultations: [],
    commitments: [], members: [], evidence: [], activity: [],
    workspacePeople: [], tab: "work-items", loading: false
  };
  const root = () => $("#project-ops-root");
  const supabase = () => context.getSupabase();
  const user = () => context.getUser();
  const orgId = () => context.getOrgId();
  const workspaceAdmin = () => Boolean(context.canManage());
  const memberRole = () => state.members.find(member => member.user_id === user()?.id)?.role || null;
  const projectCan = roles => workspaceAdmin() || roles.includes(memberRole());
  const canManageTeam = () => workspaceAdmin();
  const canWriteWork = () => projectCan(["project_manager","resettlement_lead","social_safeguards","community_liaison"]);
  const canWriteCommitments = () => projectCan(["project_manager","resettlement_lead","social_safeguards"]);
  const canWriteEvidence = () => projectCan(["project_manager","resettlement_lead","social_safeguards","community_liaison","document_controller"]);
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
      <div class="project-meta-row"><span><b>Location</b> ${escapeHtml(projectLocation(project))}</span><span><b>Start</b> ${dateLabel(project.start_date)}</span><span><b>Target end</b> ${dateLabel(project.end_date)}</span></div>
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

  function renderEvidence() {
    const parentOptions = [
      ["project",state.activeProject.id,"Project record"],
      ...state.workItems.map(item=>["work_item",item.id,`Work item · ${item.reference_code}`]),
      ...state.consultations.map(item=>["consultation",item.id,`Consultation · ${item.topic}`]),
      ...state.commitments.map(item=>["commitment",item.id,`Commitment · ${item.commitment_code}`])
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

  function renderActivity() {
    const rows = state.activity.length ? state.activity.map(item=>`
      <article class="project-activity-row"><span class="project-activity-dot"></span><div><strong>${escapeHtml(item.summary || item.action)}</strong><small>${escapeHtml(item.record_type.replaceAll("_"," "))} · ${dateLabel(item.created_at)}</small></div></article>`).join("") : '<div class="project-empty-list">No project activity has been recorded yet.</div>';
    return `<div class="project-activity-list">${rows}</div>`;
  }

  function renderTab() {
    const panel = $("#project-tab-panel");
    if (!panel) return;
    const renderers = {
      "work-items": renderWorkItems,
      consultations: renderConsultations,
      commitments: renderCommitments,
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
      db.from("consultation_events").select("*").eq("project_id",project.id).order("event_date",{ascending:false}),
      db.from("resettlement_commitments").select("*").eq("project_id",project.id).order("due_date",{ascending:true}),
      db.from("project_evidence").select("*").eq("project_id",project.id).order("created_at",{ascending:false}),
      db.from("project_activity").select("id,record_type,record_id,action,summary,created_at").eq("project_id",project.id).order("created_at",{ascending:false}).limit(100)
    ]);
    const labels = ["project team","work items","consultation records","RAP/LRP commitments","project evidence","activity history"];
    for (let i=0;i<requests.length;i++) {
      if (requests[i].error) throw new Error("Could not load " + labels[i] + ": " + requests[i].error.message);
    }
    const [members,workItems,consultations,commitments,evidence,activity] = requests.map(row=>row.data || []);
    let profiles = [];
    const ids = members.map(row=>row.user_id);
    if (ids.length) {
      const result = await db.from("profiles").select("id,full_name").in("id",ids);
      if (!result.error) profiles = result.data || [];
    }
    const profileNames = new Map(profiles.map(row=>[row.id,row.full_name]));
    state.members = members.map(row=>({...row,full_name:profileNames.get(row.user_id) || ""}));
    state.workItems = workItems;
    state.consultations = consultations;
    state.commitments = commitments;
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
        state.projects=[]; state.activeProject=null; renderWorkspace();
        message("Sign in with an authorised organisation account to use project operations.",true);
        return;
      }
      const {data,error} = await db.from("projects")
        .select("id,organization_id,project_code,name,sector,proponent,implementation_unit,description,districts,communities,start_date,end_date,status,created_at,updated_at")
        .eq("organization_id",orgId()).order("updated_at",{ascending:false});
      if (error) throw error;
      state.projects = data || [];
      const requested = preferredProjectId || state.activeProject?.id;
      state.activeProject = state.projects.find(item=>item.id===requested) || state.projects[0] || null;
      if (state.activeProject) await loadSelectedProject();
      else { state.members=[];state.workItems=[];state.consultations=[];state.commitments=[];state.evidence=[];state.activity=[];state.workspacePeople=[]; }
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
      "project-consultation-form":createConsultation,
      "project-commitment-form":createCommitment,
      "project-member-form":addProjectMember,
      "project-evidence-form":uploadEvidence
    };
    let action = actions[form.id];
    if (!action && form.matches("[data-workitem-status-form]")) action=saveWorkItemStatus;
    if (!action && form.matches("[data-commitment-status-form]")) action=saveCommitmentStatus;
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
      const toggle = event.target.closest("#project-create-toggle,#project-empty-create");
      const cancel = event.target.closest("#project-create-cancel");
      if (cancel) { const form=$("#project-create-form"); if (form) form.hidden=true; }
      if (toggle && workspaceAdmin()) {
        const form=$("#project-create-form");
        if (form) { form.hidden = toggle.id === "project-empty-create" ? false : !form.hidden; if (!form.hidden) form.scrollIntoView({behavior:"smooth",block:"start"}); }
      }
      if (open) {
        state.activeProject=state.projects.find(item=>item.id===open.dataset.projectOpen) || null;
        state.tab="work-items";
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
  }

  return {load,bind};
}
