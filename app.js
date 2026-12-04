const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const cfg = window.SALONE_CONFIG || {};
const connected = /^https:\/\/.+\.supabase\.co$/.test(cfg.supabaseUrl || "") && !!cfg.supabasePublishableKey && !String(cfg.supabasePublishableKey).includes("YOUR_");
let supabase = null;
if (connected) {
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.58.0");
  supabase = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
}
const DEMO_KEY = "landdesk_demo_cases_v1";
const DEMO_AUDIT_KEY = "landdesk_demo_audit_v1";
let currentUser = null;
let isStaff = false;
let canReview = false;
let isPlatformSuperAdmin = false;
let platformWorkspaces = [];
let demoStaff = false;
let cases = [];
let services = [];
let orgId = null;
let authMode = "signin";
let forceAuthScreen = false;
let selectedCase = null;

const demoCases = [
  {id:"demo-1",reference_code:"LD-2026-00421",client_name:"Mariama Conteh",client_phone:"+232 76 000 101",service_type:"Survey and boundary coordination",priority:"Normal",district:"Western Area Urban",chiefdom:"Western Area",locality:"Wilberforce",parcel_reference:"DEMO-PARCEL-018",details:"Client requests coordination of an existing survey file and confirmation of the next administrative steps. Fictional training record.",documents:{identity:false,plan:true,deed:false,receipt:true},status:"Under review",created_at:"2026-12-02T09:30:00Z",updated_at:"2026-12-03T11:15:00Z",review_note:"Check whether the survey plan reference is legible before routing."},
  {id:"demo-2",reference_code:"LD-2026-00420",client_name:"Ibrahim Kamara",client_phone:"+232 77 000 202",service_type:"Land document file review",priority:"High",district:"Bo",chiefdom:"Kakua",locality:"New London",parcel_reference:"DEMO-FILE-064",details:"Request to organize copies of documents for a professional review. Fictional training record.",documents:{identity:true,plan:true,deed:true,receipt:false},status:"In progress",created_at:"2026-12-01T13:10:00Z",updated_at:"2026-12-03T08:20:00Z",review_note:"File assigned for document checklist review."},
  {id:"demo-3",reference_code:"LD-2026-00419",client_name:"Abdul Sesay",client_phone:"+232 78 000 303",service_type:"Transfer file administration",priority:"Normal",district:"Bombali",chiefdom:"Makari Gbanti",locality:"Makeni",parcel_reference:"DEMO-TRANSFER-006",details:"Administrative tracking request for a transfer file. No ownership conclusion is made by this record.",documents:{identity:true,plan:false,deed:true,receipt:true},status:"Waiting for documents",created_at:"2026-11-30T10:00:00Z",updated_at:"2026-12-02T15:05:00Z",review_note:"Awaiting additional survey document."}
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
function setMessage(selector, text, isError=false) { const el=$(selector); if (!el) return; el.textContent=text; el.style.color=isError ? "#a93832" : "#1d5b4f"; }

function updateChrome() {
  $("#mode-pill").textContent = connected ? "CONNECTED WORKSPACE" : "DEMO MODE";
  $("#connection-state").innerHTML = connected ? "<i style='background:#279764'></i> Supabase connected" : "<i></i> Local demo";
  $("#demo-notice").classList.toggle("hidden", connected);
  $("#auth-button").textContent = currentUser ? "Sign out" : "Sign in";
  $("#profile-button").textContent = currentUser ? (currentUser.email || "U").slice(0,2).toUpperCase() : "KL";
  $("#demo-staff-controls").classList.toggle("hidden", connected);
  $("#platform-admin-nav").classList.toggle("hidden", !isPlatformSuperAdmin);
}
function syncAuthGate() {
  const authenticated = Boolean(currentUser) && !forceAuthScreen;
  $("#auth-gate").hidden = authenticated;
  $("#app-shell").hidden = !authenticated;
}

function showView(view) {
  $$(".view").forEach(section => section.classList.toggle("active", section.id === `view-${view}`));
  $$(".nav-btn").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  if (view === "platform-admin" && !isPlatformSuperAdmin) { showView("overview"); return; }
  const label = ({overview:"Overview","new-case":"New case","my-cases":"Case files","officer-desk":"Officer desk",audit:"Activity log","platform-admin":"Platform administration",pricing:"Business model"})[view] || "Overview";
  $("#crumb-label").textContent=label;
  $("#page-title").textContent=({overview:"Land case operations","new-case":"Open a new case","my-cases":"Case register","officer-desk":"Officer desk",audit:"Activity log",pricing:"Business model"})[view] || label;
  if (view === "my-cases") renderCaseTable();
  if (view === "officer-desk") renderOfficerDesk();
  if (view === "audit") renderAudit();
  if (view === "platform-admin") loadPlatformWorkspaceMembers();
  window.scrollTo({top:0,behavior:"smooth"});
}

function caseCard(item) {
  return `<div class="case-row" data-case-id="${escapeHtml(item.id)}"><div class="case-primary"><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.client_name)}</strong><small>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</small></div><div class="case-meta"><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span><small class="muted">${formatDate(item.updated_at)}</small></div></div>`;
}
function renderOverview() {
  $("#stat-total").textContent=cases.length;
  $("#stat-review").textContent=cases.filter(x=>["Submitted","Under review"].includes(x.status)).length;
  $("#stat-progress").textContent=cases.filter(x=>["In progress","Waiting for documents"].includes(x.status)).length;
  $("#stat-complete").textContent=cases.filter(x=>["Completed"].includes(x.status)).length;
  $("#recent-cases").innerHTML=cases.slice().sort((a,b)=>new Date(b.updated_at)-new Date(a.updated_at)).slice(0,5).map(caseCard).join("") || `<div class="empty-state">No case files yet. Open the first case to start the register.</div>`;
}
function renderCaseTable() {
  const query=$("#case-search").value.trim().toLowerCase(); const filter=$("#status-filter").value;
  const list=cases.filter(item=>(!filter||item.status===filter) && (!query||[item.reference_code,item.client_name,item.district,item.locality,item.parcel_reference,item.service_type].join(" ").toLowerCase().includes(query)));
  $("#case-table").innerHTML=list.length ? list.map(item=>`<tr><td class="ref">${escapeHtml(item.reference_code)}</td><td><strong>${escapeHtml(item.client_name)}</strong><br><span class="muted">${escapeHtml(item.district)}, ${escapeHtml(item.locality)}</span></td><td>${escapeHtml(item.service_type)}</td><td><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></td><td>${formatDate(item.updated_at)}</td><td><button class="table-action" data-case-id="${escapeHtml(item.id)}">Open</button></td></tr>`).join("") : `<tr><td colspan="6" class="empty-row">No matching case files.</td></tr>`;
}
function renderOfficerDesk() {
  const allowed=connected ? isStaff : demoStaff;
  if (!allowed) { $("#officer-content").innerHTML=`<div class="empty-state">This account does not have an officer role in the connected organization. In the demo, enable the demo officer view above.</div>`; return; }
  const statuses=["Submitted","Under review","In progress","Waiting for documents","Completed","Declined"];
  $("#officer-content").innerHTML=`<div class="panel-heading"><div><h3>Review queue</h3><p>${canReview ? "Authorized staff can update the workflow status." : "Auditor access is read-only."}</p></div><span class="status under-review">${cases.length} files</span></div>`+(cases.length?cases.map(item=>`<div class="officer-row"><div><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.client_name)}</strong><small>${escapeHtml(item.service_type)} · ${escapeHtml(item.district)}</small></div><div><small>Current status</small><br><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></div>${canReview ? `<select aria-label="New status for ${escapeHtml(item.reference_code)}" data-status-id="${escapeHtml(item.id)}">${statuses.map(s=>`<option ${s===item.status?"selected":""}>${s}</option>`).join("")}</select><button class="table-action" data-save-status="${escapeHtml(item.id)}">Save</button>` : `<span class="muted">Read only</span><span></span>`}</div>`).join(""):`<div class="empty-state">No cases in the queue.</div>`);
}
function renderAudit() {
  $("#audit-list").innerHTML=audit.slice().sort((a,b)=>new Date(b.at)-new Date(a.at)).map(item=>`<div class="timeline-item"><strong>${escapeHtml(item.reference_code)} · ${escapeHtml(item.action)}</strong><p>Recorded by ${escapeHtml(item.actor)}</p><small>${formatDate(item.at)}</small></div>`).join("") || `<div class="empty-state">No activity recorded.</div>`;
}
function refreshViews() { renderOverview(); renderCaseTable(); renderOfficerDesk(); renderAudit(); }

function openCase(id) {
  const item=cases.find(x=>x.id===id); if(!item) return;
  selectedCase=item;
  $("#detail-title").textContent=item.reference_code;
  const docs=item.documents||{};
  $("#case-detail-content").innerHTML=`<div class="detail-grid">
    <div class="detail-box"><small>Client</small><strong>${escapeHtml(item.client_name)}</strong></div><div class="detail-box"><small>Contact</small><strong>${escapeHtml(item.client_phone)}</strong></div>
    <div class="detail-box"><small>Service</small><strong>${escapeHtml(item.service_type)}</strong></div><div class="detail-box"><small>Status</small><strong><span class="status ${statusClass(item.status)}">${escapeHtml(item.status)}</span></strong></div>
    <div class="detail-box"><small>Location</small><strong>${escapeHtml([item.district,item.chiefdom,item.locality].filter(Boolean).join(" · "))}</strong></div><div class="detail-box"><small>Parcel / file reference</small><strong>${escapeHtml(item.parcel_reference||"Not provided")}</strong></div>
    <div class="detail-box"><small>Priority</small><strong>${escapeHtml(item.priority)}</strong></div><div class="detail-box"><small>Created</small><strong>${formatDate(item.created_at)}</strong></div>
  </div><div class="detail-section">Request summary</div><div class="detail-note">${escapeHtml(item.details)}</div>
  <div class="detail-section">Document readiness checklist</div><div class="detail-grid">
    <div class="detail-box"><small>Identity document sighted</small><strong>${docs.identity?"Yes":"Not recorded"}</strong></div><div class="detail-box"><small>Survey / site plan</small><strong>${docs.plan?"Available":"Not recorded"}</strong></div>
    <div class="detail-box"><small>Deed / agreement</small><strong>${docs.deed?"Available":"Not recorded"}</strong></div><div class="detail-box"><small>Receipt evidence</small><strong>${docs.receipt?"Available":"Not recorded"}</strong></div>
  </div><div class="detail-section">Latest review note</div><div class="detail-note">${escapeHtml(item.review_note||"No review note recorded.")}</div>
  ${(!connected&&demoStaff)||(connected&&canReview)?`<div class="staff-actions"><select id="detail-status">${["Submitted","Under review","In progress","Waiting for documents","Completed","Declined"].map(s=>`<option ${s===item.status?"selected":""}>${s}</option>`).join("")}</select><input id="detail-note" maxlength="500" placeholder="Record the next action or reason"><button class="button button-primary" id="detail-save">Save update</button></div>`:""}
  <p class="warning-text">This record is workflow evidence only. It is not proof of ownership, registered title, survey approval or government clearance.</p>`;
  $("#case-dialog").showModal();
}

async function loadConnectedData() {
  const {data:{session}}=await supabase.auth.getSession(); currentUser=session?.user||null;
  if (!currentUser) { cases=[]; isStaff=false; canReview=false; isPlatformSuperAdmin=false; platformWorkspaces=[]; services=[]; orgId=null; updateChrome(); refreshViews(); syncAuthGate(); return; }
  const {data:platformRole,error:platformRoleError}=await supabase.from("platform_admins").select("role").eq("user_id",currentUser.id).eq("is_active",true).maybeSingle();
  if(platformRoleError) console.warn("Platform role lookup:",platformRoleError.message);
  isPlatformSuperAdmin=platformRole?.role==="platform_super_admin";
  const {data:members,error:memberError}=await supabase.from("organization_members").select("organization_id, role").eq("user_id",currentUser.id);
  if(memberError) console.warn("Membership lookup:",memberError.message);
  isStaff=!!members?.some(m=>["owner","admin","officer","reviewer","auditor"].includes(m.role));
  canReview=!!members?.some(m=>["owner","admin","officer","reviewer"].includes(m.role));
  orgId=members?.[0]?.organization_id||null;
  const {data:svc, error:serviceError}=await supabase.from("service_catalog").select("id, name, organization_id").eq("is_active",true).order("name");
  if(serviceError) console.warn("Service catalogue:",serviceError.message);
  services=svc||[];
  let query=supabase.from("applications").select("*").order("updated_at",{ascending:false}).limit(200);
  if(!isStaff) query=query.eq("applicant_user_id",currentUser.id);
  const {data,error}=await query;
  if(error){console.error(error);cases=[];setMessage("#form-message","Could not load your cases. Check the migration and database policies.",true);} else cases=(data||[]).map(row=>({...row, service_type:row.service_name||row.service_type||"Land service", documents:row.document_checklist||{}}));
  const {data:events,error:eventError}=await supabase.from("application_events").select("id, application_id, action, actor_label, created_at, applications(reference_code)").order("created_at",{ascending:false}).limit(100);
  audit=eventError?[]:(events||[]).map(ev=>({id:ev.id,reference_code:ev.applications?.reference_code||"Case",action:ev.action,actor:ev.actor_label||"System",at:ev.created_at}));
  updateChrome();refreshViews();syncAuthGate();
  if(isPlatformSuperAdmin) await loadPlatformAdminOverview();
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
}

async function loadPlatformAdminOverview() {
  if (!isPlatformSuperAdmin || !supabase) return;
  $("#platform-admin-identity").textContent=currentUser?.email||"Platform owner";
  $("#platform-workspaces").innerHTML='<tr><td colspan="6" class="empty-row">Loading workspaces…</td></tr>';
  const [orgResult,memberResult,caseResult,auditResult]=await Promise.all([
    supabase.from("organizations").select("id,name,slug,organization_type,is_active,created_at").order("created_at",{ascending:false}),
    supabase.from("organization_members").select("organization_id,user_id"),
    supabase.from("applications").select("organization_id"),
    supabase.from("platform_admin_audit").select("id,organization_id,target_email,action,old_role,new_role,created_at").order("created_at",{ascending:false}).limit(20)
  ]);
  const error=orgResult.error||memberResult.error||caseResult.error||auditResult.error;
  if(error) {
    $("#platform-workspaces").innerHTML='<tr><td colspan="6" class="empty-row">Platform data could not be loaded. Check database permissions.</td></tr>';
    setMessage("#platform-role-message",error.message,true);
    console.error("Platform overview:",error.message);
    return;
  }
  const orgs=orgResult.data||[];
  const memberRows=memberResult.data||[];
  const caseRows=caseResult.data||[];
  platformWorkspaces=orgs;
  const memberCounts={},caseCounts={};
  orgs.forEach(org=>{memberCounts[org.id]=0;caseCounts[org.id]=0;});
  memberRows.forEach(row=>{if(row.organization_id in memberCounts)memberCounts[row.organization_id]++;});
  caseRows.forEach(row=>{if(row.organization_id in caseCounts)caseCounts[row.organization_id]++;});
  $("#platform-stat-workspaces").textContent=orgs.length;
  $("#platform-stat-members").textContent=new Set(memberRows.map(x=>x.user_id)).size;
  $("#platform-stat-cases").textContent=caseRows.length;
  const select=$("#platform-workspace-select");
  const previous=select.value;
  select.innerHTML='<option value="">Choose a workspace</option>'+orgs.map(org=>'<option value="'+escapeHtml(org.id)+'">'+escapeHtml(org.name)+'</option>').join("");
  if(orgs.some(org=>org.id===previous))select.value=previous;
  else if(orgs.length)select.value=orgs[0].id;
  $("#platform-workspaces").innerHTML=orgs.length?orgs.map(org=>(
    '<tr><td><strong>'+escapeHtml(org.name)+'</strong><br><small class="muted">'+escapeHtml(org.slug)+'</small></td>'+
    '<td>'+escapeHtml((org.organization_type||"workspace").replaceAll("_"," "))+'</td>'+
    '<td>'+memberCounts[org.id]+'</td><td>'+caseCounts[org.id]+'</td>'+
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

async function handleAuthSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const email = String(data.get("email") || "").trim().toLowerCase();
  const password = String(data.get("password") || "");
  const submit = $("#auth-submit");
  submit.disabled = true;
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
      if (password.length < 8) throw new Error("Your new password must contain at least 8 characters.");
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
      if (password.length < 8) throw new Error("Your password must contain at least 8 characters.");
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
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
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      forceAuthScreen = false;
      await loadConnectedData();
    }
  } catch (error) {
    let message = error?.message || "Authentication could not be completed.";
    if (/invalid login credentials/i.test(message)) {
      message = "Email or password is incorrect. Check the details, or use Forgot password to reset your password.";
    }
    setMessage("#auth-message", message, true);
  } finally {
    submit.disabled = false;
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  const isReset = mode === "reset";
  const isRecovery = mode === "recovery";
  $("#auth-title").textContent = isSignup ? "Create your account" : isReset ? "Reset your password" : isRecovery ? "Choose a new password" : "Sign in to your workspace";
  $("#auth-subtitle").textContent = isSignup
    ? "Create an account to access your LandDesk workspace."
    : isReset
      ? "Enter your account email and we will send a secure reset link."
      : isRecovery
        ? "Choose a new password for your LandDesk account."
        : "Enter your account details to continue to LandDesk.";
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
function exportCsv(){const rows=[["Reference","Client","Phone","Service","District","Chiefdom","Locality","Status","Priority","Created"],...cases.map(x=>[x.reference_code,x.client_name,x.client_phone,x.service_type,x.district,x.chiefdom,x.locality,x.status,x.priority,x.created_at])];const csv=rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="landdesk-case-register.csv";a.click();URL.revokeObjectURL(url);}

function bindEvents(){
  $$(".nav-btn").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
  $$('[data-goto]').forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.goto)));
  document.addEventListener("click",event=>{const target=event.target.closest("[data-case-id]");if(target)openCase(target.dataset.caseId);});
  $("#case-form").addEventListener("submit",async event=>{event.preventDefault();const button=$("#case-form button[type=submit]");button.disabled=true;setMessage("#form-message","Saving case file…");try{const ref=await createCase(event.currentTarget);event.currentTarget.reset();setMessage("#form-message",`Case file created. Reference: ${ref}`);showView("my-cases");}catch(error){setMessage("#form-message",error.message||"Could not create case.",true);}finally{button.disabled=false;}});
  $("#case-search").addEventListener("input",renderCaseTable);$("#status-filter").addEventListener("change",renderCaseTable);
  $("#platform-role-form").addEventListener("submit",handlePlatformRoleSubmit);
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
  $("#auth-form").addEventListener("submit", handleAuthSubmit);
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
  $("#close-case-dialog").addEventListener("click",()=>$("#case-dialog").close());$("#export-csv").addEventListener("click",exportCsv);
}

async function init() {
  bindEvents();
  setAuthMode("signin");
  if (connected) {
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        currentUser = session?.user || null;
        forceAuthScreen = true;
        setAuthMode("recovery");
        syncAuthGate();
        return;
      }
      if (event === "SIGNED_OUT") forceAuthScreen = false;
      setTimeout(loadConnectedData, 0);
    });
    await loadConnectedData();
  } else {
    updateChrome();
    syncAuthGate();
    setMessage("#auth-message", "Account access is not connected. Contact the platform administrator.", true);
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(err => console.warn("Service worker:", err));
  }
}
init().catch(error=>{console.error(error);$("#connection-state").innerHTML="<i style='background:#b93832'></i> Setup issue";});
