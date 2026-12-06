export function createManagementDashboard(context) {
  var cases = [];
  var events = [];
  var loading = false;
  var $ = function(selector){ return document.querySelector(selector); };
  var esc = function(value){ return String(value == null ? "" : value).replace(/[&<>"']/g,function(ch){return ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch];}); };
  var activeStatuses = ["Submitted","Under review","In progress","Waiting for documents"];
  function canAccess(){ return !!context.getUser() && (context.isPlatformAdmin() || context.hasRole(["owner","admin","auditor"])); }
  function services(){ return (context.getServices()||[]).filter(function(s){return s.organization_id===context.getOrgId();}); }
  function departmentFor(item){ var service=services().find(function(s){return s.id===item.service_id;}); return service && service.department_name ? service.department_name.trim() : "Responsible unit not assigned"; }
  function number(value){ return Number(value||0).toLocaleString("en-SL"); }
  function pctClass(value,prefix){ var n=Math.max(0,Math.min(100,Math.round((Number(value)||0)/5)*5)); return prefix+"-"+n; }
  function median(values){ if(!values.length)return null;var sorted=values.slice().sort(function(a,b){return a-b;}),mid=Math.floor(sorted.length/2);return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2; }
  function selectedCases(){
    var period=$("#dashboard-period").value||"90",district=$("#dashboard-district").value||"",service=$("#dashboard-service").value||"",department=$("#dashboard-department").value||"";
    var cutoff=period==="all"?0:Date.now()-Number(period)*86400000;
    return cases.filter(function(item){var created=new Date(item.created_at).getTime();if(cutoff&&(!Number.isFinite(created)||created<cutoff))return false;if(district&&item.district!==district)return false;if(service&&item.service_id!==service)return false;if(department&&departmentFor(item)!==department)return false;return true;});
  }
  function setOptions(selector,values,label){var el=$(selector),previous=el.value;el.innerHTML='<option value="">'+esc(label)+'</option>'+values.map(function(v){return '<option value="'+esc(v.value)+'">'+esc(v.label)+'</option>';}).join("");if(values.some(function(v){return v.value===previous;}))el.value=previous;}
  function renderSelects(){
    setOptions("#dashboard-district",Array.from(new Set(cases.map(function(x){return x.district;}).filter(Boolean))).sort().map(function(x){return {value:x,label:x};}),"All districts");
    setOptions("#dashboard-service",services().slice().sort(function(a,b){return a.name.localeCompare(b.name);}).map(function(x){return {value:x.id,label:x.name};}),"All services");
    setOptions("#dashboard-department",Array.from(new Set(services().map(function(x){return (x.department_name||"").trim();}).filter(Boolean))).sort().map(function(x){return {value:x,label:x};}),"All departments");
  }
  function renderMapping(){
    var panel=$("#dashboard-mapping-panel"),host=$("#dashboard-mapping-list"),canEdit=context.canManage();panel.hidden=!canEdit;if(!canEdit)return;
    var list=services();
    host.innerHTML=list.length?list.map(function(service){return '<form class="dashboard-mapping-row" data-dashboard-mapping data-service-id="'+esc(service.id)+'"><strong>'+esc(service.name)+'</strong><label><span class="visually-hidden">Department for '+esc(service.name)+'</span><input name="department" maxlength="160" value="'+esc(service.department_name||'')+'" placeholder="Enter institution-approved department"></label><button class="button button-outline" type="submit">Save mapping</button><span class="dashboard-mapping-message" role="status"></span></form>';}).join(""):'<div class="empty-state">No active services are configured for this workspace.</div>';
  }
  function render(){
    var rows=selectedCases(),now=Date.now(),completed=rows.filter(function(x){return x.status==="Completed";}),active=rows.filter(function(x){return activeStatuses.includes(x.status);}),overdue=active.filter(function(x){return x.due_at&&new Date(x.due_at).getTime()<now;});
    var ids=new Set(rows.map(function(x){return x.id;})),completionEvents=events.filter(function(e){return e.to_status==="Completed"&&ids.has(e.application_id);});
    var createdById=new Map(rows.map(function(x){return [x.id,new Date(x.created_at).getTime()];}));
    var durations=completionEvents.map(function(e){var start=createdById.get(e.application_id),end=new Date(e.created_at).getTime();return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?(end-start)/86400000:null;}).filter(function(x){return x!==null;});
    var med=median(durations),rate=rows.length?Math.round(completed.length/rows.length*100):0;
    $("#dash-total").textContent=number(rows.length);$("#dash-completed").textContent=number(completed.length);$("#dash-completion-rate").textContent=rate+"% of requests in this scope";$("#dash-active").textContent=number(active.length);$("#dash-overdue").textContent=number(overdue.length);$("#dash-median").textContent=med===null?"—":med.toFixed(1)+" days";
    var statuses=["Submitted","Under review","In progress","Waiting for documents","Completed","Declined"];
    $("#dashboard-status").innerHTML=statuses.map(function(status){var count=rows.filter(function(x){return x.status===status;}).length,pct=rows.length?count/rows.length*100:0;return '<div class="dashboard-status-row"><div><span>'+esc(status)+'</span><b>'+number(count)+'</b></div><div class="dashboard-bar"><i class="'+pctClass(pct,"pw")+'"></i></div></div>';}).join("");
    var districtMap=new Map();
    rows.forEach(function(item){var key=item.district||"District not recorded",v=districtMap.get(key)||{name:key,total:0,completed:0,active:0};v.total++;if(item.status==="Completed")v.completed++;if(activeStatuses.includes(item.status))v.active++;districtMap.set(key,v);});
    var districts=Array.from(districtMap.values()).sort(function(a,b){return b.total-a.total;}).slice(0,10),maxDistrict=Math.max(1,...districts.map(function(x){return x.total;}));
    $("#dashboard-districts").innerHTML=districts.length?districts.map(function(d){return '<div class="dashboard-rank-row"><div><strong>'+esc(d.name)+'</strong><small>'+d.completed+' completed · '+d.active+' active</small></div><div class="dashboard-rank-value">'+number(d.total)+'</div><div class="dashboard-bar"><i class="'+pctClass(d.total/maxDistrict*100,"pw")+'"></i></div></div>';}).join(""):'<div class="empty-state">No district records in this scope.</div>';
    var deptMap=new Map();
    rows.forEach(function(item){var key=departmentFor(item),v=deptMap.get(key)||{name:key,total:0,completed:0,active:0,overdue:0};v.total++;if(item.status==="Completed")v.completed++;if(activeStatuses.includes(item.status))v.active++;if(item.due_at&&activeStatuses.includes(item.status)&&new Date(item.due_at).getTime()<now)v.overdue++;deptMap.set(key,v);});
    var depts=Array.from(deptMap.values()).sort(function(a,b){return b.total-a.total;});
    $("#dashboard-departments").innerHTML=depts.length?'<table><thead><tr><th>Department / service unit</th><th>Requests</th><th>Completed</th><th>Active</th><th>Overdue</th></tr></thead><tbody>'+depts.map(function(d){return '<tr><td>'+esc(d.name)+'</td><td>'+d.total+'</td><td>'+d.completed+'</td><td>'+d.active+'</td><td>'+d.overdue+'</td></tr>';}).join("")+'</tbody></table>':'<div class="empty-state">No departmental data for this scope.</div>';
    var mapped=rows.filter(function(x){return departmentFor(x)!=="Responsible unit not assigned";}).length,totalServices=services().length;
    $("#dashboard-department-note").textContent=totalServices?services().filter(function(s){return !!(s.department_name||"").trim();}).length+" of "+totalServices+" active services have a department mapping. Unmapped services remain separate.":"No active project workstreams are configured.";
    var serviceMap=new Map();
    rows.forEach(function(item){var key=item.service_name||item.service_type||"Service not recorded",v=serviceMap.get(key)||{name:key,total:0,completed:0,active:0};v.total++;if(item.status==="Completed")v.completed++;if(activeStatuses.includes(item.status))v.active++;serviceMap.set(key,v);});
    var serviceRows=Array.from(serviceMap.values()).sort(function(a,b){return b.total-a.total;});
    $("#dashboard-services").innerHTML=serviceRows.length?'<table><thead><tr><th>Workstream</th><th>Work items</th><th>Completed</th><th>Active</th><th>Completion</th></tr></thead><tbody>'+serviceRows.map(function(s){return '<tr><td>'+esc(s.name)+'</td><td>'+s.total+'</td><td>'+s.completed+'</td><td>'+s.active+'</td><td>'+(s.total?Math.round(s.completed/s.total*100):0)+'%</td></tr>';}).join("")+'</tbody></table>':'<div class="empty-state">No service data for this scope.</div>';
    var period=$("#dashboard-period").value,months=period==="30"?3:6,start=new Date();start.setDate(1);start.setMonth(start.getMonth()-(months-1));
    var monthRows=[];for(var i=0;i<months;i++){var d=new Date(start.getFullYear(),start.getMonth()+i,1);monthRows.push({key:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),label:d.toLocaleDateString("en-SL",{month:"short",year:"2-digit"}),intake:0,completed:0});}
    var monthMap=new Map(monthRows.map(function(m){return [m.key,m];}));
    rows.forEach(function(item){var d=new Date(item.created_at),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");if(monthMap.has(key))monthMap.get(key).intake++;});
    completionEvents.forEach(function(e){var d=new Date(e.created_at),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");if(monthMap.has(key))monthMap.get(key).completed++;});
    var maxTrend=Math.max(1,...monthRows.flatMap(function(m){return [m.intake,m.completed];}));
    $("#dashboard-trend").innerHTML=monthRows.map(function(m){return '<div class="dashboard-trend-month"><span>'+esc(m.label)+'</span><div class="dashboard-trend-bars"><i class="trend-intake '+pctClass(Math.max(3,m.intake/maxTrend*100),"ph")+'" title="'+m.intake+' received"></i><i class="trend-complete '+pctClass(Math.max(3,m.completed/maxTrend*100),"ph")+'" title="'+m.completed+' completed"></i></div><small>'+m.intake+' / '+m.completed+'</small></div>';}).join("");
    var scope=$("#dashboard-period").selectedOptions[0].textContent,districtCount=new Set(rows.map(function(x){return x.district;}).filter(Boolean)).size;
    $("#dashboard-executive-summary").innerHTML='<p>For <strong>'+esc(scope.toLowerCase())+'</strong>, the selected scope contains <strong>'+number(rows.length)+' requests</strong> across <strong>'+districtCount+' districts</strong>. <strong>'+number(completed.length)+'</strong> are currently completed ('+rate+'%), while <strong>'+number(active.length)+'</strong> remain active.</p><p><strong>'+number(overdue.length)+'</strong> active cases have passed their internal target date. Department attribution is configured for '+number(mapped)+' of '+number(rows.length)+' requests in this scope. '+(med===null?'A median processing time is not available because no recorded completion events were found.':'The median recorded processing time for completed cases is '+med.toFixed(1)+' days.')+'</p><p>These figures describe the selected workspace only. They do not establish statutory compliance, land rights or performance across other projects or institutions.</p>';
    $("#dashboard-data-updated").textContent=number(rows.length)+" matching work items · Updated "+new Date().toLocaleString("en-SL");renderMapping();
  }
  async function load(){
    if(!canAccess()||!context.getOrgId()){$("#dashboard-loading").textContent="Dashboard access requires an Owner, Administrator or Auditor role in a workspace.";return;}
    if(loading)return;loading=true;$("#dashboard-loading").hidden=false;$("#management-dashboard-content").hidden=true;$("#dashboard-loading").textContent="Loading complete workspace reporting data…";
    try{
      var supabase=context.getSupabase(),orgId=context.getOrgId(),collected=[],from=0,pageSize=1000;
      while(true){var result=await supabase.from("applications").select("id,reference_code,organization_id,service_id,service_name,status,district,created_at,updated_at,due_at").eq("organization_id",orgId).order("created_at",{ascending:true}).range(from,from+pageSize-1);if(result.error)throw result.error;var page=result.data||[];collected.push.apply(collected,page);if(page.length<pageSize)break;from+=pageSize;if(collected.length>=20000)break;}
      cases=collected;
      var eventResult=await supabase.from("application_events").select("application_id,to_status,created_at").eq("organization_id",orgId).not("to_status","is",null).order("created_at",{ascending:true}).limit(10000);
      events=eventResult.error?[]:(eventResult.data||[]);if(eventResult.error)console.warn("Dashboard completion events unavailable:",eventResult.error.message);
      renderSelects();render();$("#dashboard-loading").hidden=true;$("#management-dashboard-content").hidden=false;
      if(collected.length>=20000)$("#dashboard-data-updated").textContent="First 20,000 records loaded. Verify reporting scope before executive use.";
    }catch(error){console.error("Management dashboard:",error);$("#dashboard-loading").textContent="Management reporting data could not be loaded. Confirm workspace reporting permissions and refresh.";}
    finally{loading=false;}
  }
  function exportCsv(){
    var rows=selectedCases(),data=[["Reference","District","Service","Department","Status","Created","Last updated","Internal target date"]];
    rows.forEach(function(x){data.push([x.reference_code,x.district,x.service_name||x.service_type,departmentFor(x),x.status,x.created_at,x.updated_at,x.due_at||""]);});
    var csv=data.map(function(row){return row.map(function(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
    var url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"})),link=document.createElement("a");link.href=url;link.download="salone-onestop-executive-report.csv";link.click();URL.revokeObjectURL(url);
  }
  async function saveMapping(event){
    var form=event.target.closest("[data-dashboard-mapping]");if(!form)return;event.preventDefault();if(!context.canManage())return;
    var button=form.querySelector('button[type="submit"]'),message=form.querySelector(".dashboard-mapping-message"),value=form.elements.department.value.trim();
    if(value&&value.length<2){message.textContent="Enter at least two characters.";return;}
    button.disabled=true;message.textContent="Saving…";
    try{var result=await context.getSupabase().from("service_catalog").update({department_name:value||null}).eq("id",form.dataset.serviceId).eq("organization_id",context.getOrgId());if(result.error)throw result.error;var service=(context.getServices()||[]).find(function(s){return s.id===form.dataset.serviceId;});if(service)service.department_name=value||null;renderSelects();render();message.textContent="Saved.";}
    catch(error){message.textContent=error.message||"Mapping could not be saved.";message.classList.add("error");}
    finally{button.disabled=false;}
  }
  function bind(){
    ["#dashboard-period","#dashboard-district","#dashboard-service","#dashboard-department"].forEach(function(selector){$(selector).addEventListener("change",render);});
    $("#dashboard-refresh").addEventListener("click",load);$("#dashboard-export-csv").addEventListener("click",exportCsv);$("#dashboard-print").addEventListener("click",function(){window.print();});$("#dashboard-mapping-list").addEventListener("submit",saveMapping);
  }
  return {canAccess:canAccess,load:load,bind:bind};
}
