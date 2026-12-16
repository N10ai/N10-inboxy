import {defaultTypes,priorities,taskLinks,deadline,dateOnly,dueTime,isActionable,mailSuggestions,suggestTaskType,relatedTaskIds,cutoffRevision,exactReferenceIn,taskReportCsv} from './planning.js?v=9';
import {client,cloud,startCloud,saveCloud,refreshCloud,logout,accessPanel,mailAction} from './cloud.bundle.js?v=4';
import {TEAMS as DEFAULT_TEAMS,STATUSES,USERS as DEFAULT_USERS,uid,seed,priority,blockedBy,descendants,completionIssue,customerSnapshot,parseEmail,moveTask,removeGroup,setTaskGroup} from './domain.js?v=8';
const KEY='inboxy.workspace.v1';
let state;try{state=JSON.parse(localStorage.getItem(KEY))||seed();if(state.version!==1||!Array.isArray(state.tasks))throw Error();}catch{state=seed();}
function migrateWorkspace(data){
 data.clients ??= [];
 data.taskTypes ??= [...defaultTypes];
 data.groups ??= DEFAULT_TEAMS.map((name,i)=>({id:'group-'+i,name,description:({Ops:'Coordinate requests and shipment handoffs',Warehouse:'Prepare cargo and complete physical work',Accounting:'Charges, invoices and follow-ups',Pricing:'Quotes, rates and approvals'})[name],members:DEFAULT_USERS.filter(n=>n!=='Unassigned'&&data.tasks.some(t=>t.team===name&&t.owner===n))}));
 data.people ??= DEFAULT_USERS.filter(n=>n!=='Unassigned').map((name,i)=>({id:'person-'+i,name,email:'',role:i===0?'Admin':'Member'}));
 return data;
}
migrateWorkspace(state);
let TEAMS=[],USERS=[];
function syncDirectory(){TEAMS=state.groups.map(g=>g.name);USERS=['Unassigned',...state.people.map(p=>p.name)];}
syncDirectory();
let ftzOnly=false, workQueue='';
let customerFilter='',statusFilter='',dueFilter='',typeFilter='',priorityFilter='',operationFilter='',scope='All tasks',groupBy='None';
const selectedTasks=new Set(),selectedThreads=new Set();
const actionDrafts=new Map();
let mailActionDraft=null;
let inboxFilter='Inbox',mailQuery='',mailReading=false,mailSelecting=false,filtersOpen=false,mailListScroll=0;
let captureOpen=false,captureEmailId='';
let settingsTab='Templates', selectedTemplate='Pickup', sidebarCompact=false;
try {sidebarCompact=localStorage.getItem('inboxy.sidebar.compact')==='true';} catch {}
let mobileBoardStatus='';
let page='workspace',view='List',team='All teams',owner='All owners',query='',attention=false,selectedEmail=state.emails[0]?.id;
const $=s=>document.querySelector(s);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const controlIcons={
 shipment:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z M4 7.5l8 4.5 8-4.5M12 12v9m-4-15.75 8 4.5"/>',
 dockMenu:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 attach:'<path d="M8 13V6a4 4 0 0 1 8 0v11a5 5 0 0 1-10 0V8m4-2v11a1 1 0 0 0 2 0V6"/>',
 submit:'<circle cx="12" cy="12" r="9"/><path d="M12 16V8m-4 4 4-4 4 4"/>',
 steps:'<path d="m3 6 2 2 3-4m-5 9 2 2 3-4m-5 9 2 2 3-4M11 6h10m-10 7h10m-10 7h10"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
 moon:'<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
 sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
 Focus:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
 Board:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16"/>',
 Groups:'<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/>',
 List:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
 'Do next':'<path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z"/>',
 search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 back:'<path d="m12 5-7 7 7 7m-7-7h14"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 today:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 customer:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
 workload:'<path d="M12 3v9l6.4 6.4"/><circle cx="12" cy="12" r="9"/>',
 sync:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 11-2l3 3M4 16l3 3a7 7 0 0 0 11-2"/>',
 branch:'<path d="M6 4v7a4 4 0 0 0 4 4h9m-4-4 4 4-4 4"/>',
 checklist:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
 grip:'<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
 people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-14a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v1"/>',
 edit:'<path d="m15 5 4 4M4 20l4-.8L20 7l-3-3L5 16Z"/>',
 timer:'<circle cx="12" cy="14" r="7"/><path d="M9 2h6m-3 5V2m5.2 6.8L19 7m-7 4v3l2 1"/>',
 cutoff:'<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
 note:'<path d="M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8m-8 4h6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 arrow:'<path d="M7 17 17 7M7 7h10v10"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 panel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
 up:'<path d="m6 14 6-6 6 6"/>',
 down:'<path d="m6 10 6 6 6-6"/>',
 sliders:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/>'
};
const controlIcon=name=>`<svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${controlIcons[name]}</svg>`;
const navigationIcons={today:'today',workspace:'steps',operations:'shipment',inbox:'mail',customers:'customer',workload:'workload',groups:'people',settings:'sliders'};
const initials=s=>s==='Unassigned'?'?':s.slice(0,2).toUpperCase();
const fmt=s=>!s?'No date':dateOnly(s)?new Date(s+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}):new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const shipment=id=>state.shipments.find(s=>s.id===id);
const options=(values,current)=>values.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('');
function toast(s){const dialog=$('#detail');if(dialog.open){let message=dialog.querySelector('[data-feedback]');if(!message){message=document.createElement('div');message.dataset.feedback='true';message.className='notice';message.setAttribute('role','status');dialog.querySelector('.dialog-head').after(message);}message.textContent=s;}$('#toast').textContent=s;$('#toast').style.display='block';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').style.display='none',3800);}
function save(){if(cloud.workspace){saveCloud(state,cloudSaveError);return true;}try{localStorage.setItem(KEY,JSON.stringify(state));return true;}catch{toast('Storage is full or unavailable. Export a backup before closing.');return false;}}
function activity(t,text,notice,recipients=[]){
 const actor=myOwner()||cloud.user?.email||'Local user';
 const entry={text,date:new Date().toISOString(),actor};
 const recipientIds=state.people.filter(person=>person.name!==actor&&recipients.includes(person.name)).map(person=>person.id);
 if(notice&&recipientIds.length)Object.assign(entry,{notice,recipientIds,eventId:uid()});
 t.activity.unshift(entry);
}
function recordTaskRouting(task,previousOwner,previousTeam){
 if(task.team!==previousTeam){
  const members=state.groups.find(group=>group.name===task.team)?.members||[];
  activity(task,`Handed off to ${task.team}`,`Department handoff · ${task.team}`,[task.owner,...members]);
 }
 if(task.owner!==previousOwner&&task.owner!=='Unassigned'){
  const label=previousOwner&&previousOwner!=='Unassigned'?'Task reassigned':'New assignment';
  activity(task,`${label} to ${task.owner}`,label,[task.owner]);
 }
}
function postInternalNote(task,note){
 const mentions=[...note.matchAll(/(?:^|\s)@(?:\[([^\]\n]+)\]|([\p{L}\p{N}_.+@-]+))/gu)]
  .map(match=>(match[1]||match[2]).replace(/[.]+$/,'').toLowerCase());
 const recipients=state.people.filter(person=>mentions.includes(person.name.toLowerCase())||mentions.includes(person.email?.toLowerCase())).map(person=>person.name);
 activity(task,'Internal note: '+note,'Mentioned you',recipients);
}
function mentionPicker(){
 const people=state.people.filter(person=>person.name!==myOwner());
 if(!people.length)return '';
 return `<select data-mention-person aria-label="Mention a teammate"><option value="">@ Mention</option>${people.map(person=>`<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('')}</select>`;
}
function bindMentionPicker(form){
 const picker=form.querySelector('[data-mention-person]');
 if(!picker)return;
 picker.onchange=()=>{
  const person=state.people.find(item=>item.id===picker.value);
  if(!person)return;
  const note=form.elements.note;
  const position=note.selectionStart??note.value.length;
  const prefix=position&&!/\s/.test(note.value[position-1])?' ':'';
  const mention=person.name.includes(']')&&person.email?'@'+person.email:`@[${person.name}]`;
  note.setRangeText(`${prefix}${mention} `,position,note.selectionEnd??position,'end');
  picker.value='';
  note.focus();
 };
}
function openDialog(title,body,footer='',dismissible=false){const d=$('#detail');d.classList.toggle('task-dialog',dismissible);d.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button data-close aria-label="Close dialog">${controlIcon('close')}</button></div><div class="dialog-body">${body}</div>${footer?`<div class="dialog-footer">${footer}</div>`:''}`;if(!d.open)d.showModal();d.querySelector('[data-close]').onclick=()=>d.close();}
const taskDialog=$('#detail');
let backdropPressed=false;
function outsideTaskDialog(event){
 if(event.target!==taskDialog||!taskDialog.classList.contains('task-dialog'))return false;
 const box=taskDialog.getBoundingClientRect();
 return event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom;
}
taskDialog.addEventListener('pointerdown',event=>{backdropPressed=outsideTaskDialog(event);});
taskDialog.addEventListener('click',event=>{
 if(backdropPressed&&outsideTaskDialog(event)){
  document.activeElement?.blur();
  if(taskDialog.classList.contains('task-dialog'))taskDialog.close();
 }
 backdropPressed=false;
});

const workQueues={
 'Due within 24h':(task,now)=>deadline(task)&&dueTime(deadline(task))<=now+86400000,
 'Overdue':(task,now)=>deadline(task)&&dueTime(deadline(task))<now,
 'Follow-up due':(task,now)=>task.followUp&&+new Date(task.followUp)<=now,
 'Waiting':task=>task.status==='Waiting',
 'Blocked':task=>blockedBy(task,state.tasks).length>0,
 'Unassigned':task=>task.owner==='Unassigned',
};
function taskCustomer(task){
 return state.clients.find(c=>c.id===(task.clientId||shipment(task.shipmentId)?.clientId))?.name||task.customer||shipment(task.shipmentId)?.customer||'';
}
function taskReferences(task){
 return [task.ourReference,task.customerReference,task.ftzReference,shipment(task.shipmentId)?.reference].filter(Boolean);
}
function reminderValue(preset,now=new Date()){
 const date=new Date(now);
 if(preset==='hour'||preset==='three-hours')date.setTime(date.getTime()+(preset==='hour'?1:3)*3600000);
 else{date.setDate(date.getDate()+1);if(preset==='business')while([0,6].includes(date.getDay()))date.setDate(date.getDate()+1);date.setHours(9,0,0,0);}
 const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);
 return local.toISOString().slice(0,16);
}
function reminderButtons(){
 return '<button type="button" data-remind="hour">In 1 hour</button><button type="button" data-remind="tomorrow">Tomorrow at 9 AM</button>';
}
function isBoardTask(task){
 const parent=state.tasks.find(item=>item.id===task.parentId);
 return !parent||task.team!==parent.team;
}
function handoffParent(task){
 if(!task.parentId||!isBoardTask(task))return null;
 let parent=state.tasks.find(record=>record.id===task.parentId);
 while(parent?.parentId){
  const ancestor=state.tasks.find(record=>record.id===parent.parentId);
  if(!ancestor)break;
  parent=ancestor;
 }
 return parent;
}
function taskHeading(task){
 return handoffParent(task)?.title||task.title;
}
function assignmentPicker(key,label,choices,value){
 return `<label class="task-assignment task-assignment-${key}"><span class="visually-hidden">${label}</span><select name="${key}" aria-label="${label}" title="${label}">${key==='owner'?options(choices,value).replace('>Unassigned</option>','>Assign</option>'):options(choices,value)}</select></label>`;
}
function filtered(){
 const now=Date.now(),search=query.trim().toLowerCase(),subjects=new Map();
 if(search)for(const email of state.emails){
  for(const id of taskLinks(email))subjects.set(id,[...(subjects.get(id)||[]),email.subject]);
 }
 return state.tasks.filter(t=>isBoardTask(t)&&(team==='All teams'||t.team===team)&&(owner==='All owners'||t.owner===owner)
 &&(scope!=='My next actions'||(t.owner===myOwner()&&isActionable(t,now)))
 &&(!typeFilter||t.taskType===typeFilter)
 &&(!priorityFilter||t.priority===priorityFilter)
 &&(!operationFilter||t.shipmentId===operationFilter)
 &&(!ftzOnly||isFtzTask(t))
 &&(!workQueue||(t.status!=='Completed'&&workQueues[workQueue](t,now)))
 &&(!customerFilter||taskCustomer(t)===customerFilter)
 &&(!statusFilter||t.status===statusFilter)
 &&(!dueFilter||[t.cutoff,t.due].some(date=>date?.slice(0,10)===dueFilter))&&(!search||[taskHeading(t),t.title,t.nextAction,t.description,t.workflow,taskCustomer(t),...taskReferences(t),...checklist(t.id).filter(step=>!isBoardTask(step)).map(step=>step.title),...(subjects.get(t.id)||[])].join(' ').toLowerCase().includes(search))&&(!attention||priority(t,state.tasks).reasons.some(r=>['Overdue','Follow-up due','Needs owner'].includes(r)))).sort((a,b)=>priority(b,state.tasks,now).score-priority(a,state.tasks,now).score||(dueTime(deadline(a))-dueTime(deadline(b))));}
function canManageTeam(){
 return !cloud.workspace||['owner','admin'].includes(cloud.role);
}
function sidebarGroups(active){
 const canEdit=canManageTeam();
 return `<section class="sidebar-groups" aria-label="Groups"><h2>Groups</h2>${state.groups.map(group=>{
  const count=active.filter(task=>task.team===group.name).length;
  return `<div class="sidebar-group-row"><button data-team="${esc(group.name)}" data-initials="${esc(initials(group.name))}" class="${team===group.name&&page==='workspace'?'active':''}"><i class="group-dot" style="--group-color:${groupColor(group)}" aria-hidden="true"></i><span>${esc(group.name)}</span><small>${count}</small></button>${canEdit?`<button class="sidebar-group-edit" data-rename-group="${esc(group.id)}" aria-label="Rename ${esc(group.name)}">${controlIcon('edit')}</button>`:''}</div>`;
 }).join('')}</section>`;
}
function renameGroupInline(button){
 const group=state.groups.find(item=>item.id===button.dataset.renameGroup);
 const row=button.closest('.sidebar-group-row');
 row.innerHTML=`<form class="sidebar-group-form"><input aria-label="Group name" maxlength="60" required value="${esc(group.name)}"><button type="submit" aria-label="Save group name">${controlIcon('check')}</button><button type="button" aria-label="Cancel rename">${controlIcon('close')}</button></form>`;
 const form=row.querySelector('form'),input=form.querySelector('input');
 form.querySelector('[type=button]').onclick=render;
 input.onkeydown=event=>{if(event.key==='Escape')render();};
 form.onsubmit=event=>{
  event.preventDefault();
  const name=input.value.trim();
  if(!name||name.toLowerCase()==='all teams'||state.groups.some(item=>item!==group&&item.name.toLowerCase()===name.toLowerCase()))return toast('Choose a unique group name.');
  updateGroupName(group,name);syncDirectory();save();render();
 };
 input.focus();input.select();
}
function updateGroupName(group,name){
 const old=group.name;
 for(const task of state.tasks)if(task.team===old)task.team=name;
 if(team===old)team=name;
 group.name=name;
}
function setMobileMenu(open,restoreFocus=true){
 const shell=$('.shell'),sidebar=$('#workspace-sidebar'),trigger=$('#mobile-menu-toggle');
 if(!shell||!sidebar||!trigger)return;
 shell.classList.toggle('mobile-nav-open',open);
 trigger.setAttribute('aria-expanded',String(open));
 for(const region of shell.querySelectorAll(':scope > :is(.topbar,.main,.glass-dock)')){
  region.toggleAttribute('inert',open);
 }
 if(open){
  sidebar.setAttribute('role','dialog');
  sidebar.setAttribute('aria-modal','true');
  sidebar.setAttribute('aria-label','Workspace menu');
  $('#mobile-menu-close').focus();
 }else{
  for(const attribute of ['role','aria-modal','aria-label'])sidebar.removeAttribute(attribute);
  if(restoreFocus)trigger.focus();
 }
}
window.addEventListener('resize',()=>{
 if(window.innerWidth>760&&$('.mobile-nav-open'))setMobileMenu(false,false);
});
function allowNavigation(){
 const form=$('#inline-capture');if(!form||form.hidden)return true;
 const changed=[...form.querySelectorAll('input,textarea,select')].some(el=>el.type==='checkbox'?el.checked!==el.defaultChecked:el.tagName==='SELECT'?[...el.options].some(o=>o.selected!==o.defaultSelected)&&el.selectedIndex>0:el.value!==el.defaultValue);
 return !changed||confirm('Leave this task capture without saving?');
}
function openCommandMenu(){
 openDialog('Quick actions',`<div class="command-menu"><input id="command-query" aria-label="Find an action" placeholder="Find an action…" autocomplete="off"><div id="command-results"></div></div>`);
 const commands=[['New task','plus',()=>focusComposer()],['Batch tasks','plus',()=>batchCapture()],['Ask Inboxy','today',()=>openCopilot()],['Today · priorities and follow-ups','today',()=>go('today')],['Email inbox','mail',()=>go('inbox')],['Workspace · all tasks','Board',()=>go('workspace')],['Shipments','Board',()=>go('operations')],['Customers','customer',()=>go('customers')],['Team workload','workload',()=>go('workload')],...(canManageTeam()?[['Groups & people','people',()=>go('groups')]]:[]),['Settings','sliders',()=>go('settings')]];
 function go(p){page=p;captureOpen=false;captureEmailId='';mailActionDraft=null;if(p==='inbox'){mailReading=false;inboxFilter='Inbox';}if(p==='workspace'){team='All teams';owner='All owners';query='';}render();}
 const input=$('#command-query'),results=$('#command-results');
 function draw(){results.innerHTML='';commands.filter(c=>c[0].toLowerCase().includes(input.value.toLowerCase())).forEach(c=>{const b=document.createElement('button');b.type='button';b.innerHTML=controlIcon(c[1])+'<span>'+esc(c[0])+'</span>';b.onclick=()=>{$('#detail').close();c[2]();};results.append(b);});if(!results.children.length)results.textContent='No matching actions.';}
 input.oninput=draw;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click();}};draw();input.focus();
}
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!$('#detail').open&&allowNavigation())openCommandMenu();}});
function applyInboxyTheme(mode){document.documentElement.dataset.inboxyTheme=mode;try{localStorage.setItem('inboxy.theme',mode)}catch{}}
function render(){
if(page==='groups'&&!canManageTeam())page='workspace';
closeTaskContext?.();
const mobileMenuWasOpen=Boolean($('.mobile-nav-open'));
const currentComposer=$('#inline-capture');
const selectedGroup=currentComposer?.elements.group.selectedOptions[0];
const captureDraft=currentComposer&&{
 context:currentComposer.dataset.context,
 member:currentComposer.hidden?undefined:currentComposer.elements.member.value,
 checklistOpen:currentComposer.querySelector('[data-workflow-steps]').open,
 group:!currentComposer.hidden&&!selectedGroup?.defaultSelected?selectedGroup?.value:undefined,
 title:currentComposer.elements.title.value,
 workflow:currentComposer.elements.workflow.value,
 customer:currentComposer.elements.customerChoice.value,
 description:currentComposer.elements.description.value,
 quickValues:['capturePriority','captureDue','captureRef','captureCustomerRef'].map(key=>currentComposer.elements[key]?.value),
 detailsOpen:currentComposer.querySelector('.capture-extras').open,
 suggestions:currentComposer.elements.applySuggestions?.checked,
 dates:currentComposer.elements.applySuggestedDates?.checked,
 suggestedValues:[...currentComposer.querySelectorAll('[data-suggested-field]')].map(field=>field.value),
 steps:[...currentComposer.querySelectorAll('[name=workflowStep]')].map(input=>input.checked),
};
const active=state.tasks.filter(t=>isBoardTask(t)&&t.status!=='Completed');
$('#app').innerHTML=`<div class="shell page-${page} ${sidebarCompact?'sidebar-compact':''}"><header class="topbar"><div class="glass-welcome"><span class="avatar">N10</span><span>Welcome to <strong>inboxy.</strong><small>Your operations, connected.</small></span></div><input class="search" id="search" aria-label="Search tasks, customers, references" placeholder="Search workspace…" value="${esc(query)}"><div class="topbar-right">${notificationButton()}<button id="theme-toggle" type="button" aria-label="Toggle light or dark theme" title="Toggle light or dark theme">${controlIcon(document.documentElement.dataset.inboxyTheme==='dark'?'sun':'moon')}</button><span class="release-marker" title="Inboxy frontend release 2026.12.16.12">v0.5.13</span><button id="quick-actions" type="button" title="Quick actions (Ctrl or Cmd K)" aria-label="Quick actions">${controlIcon('plus')}<span>Quick actions</span></button><span class="demo" data-cloud-status>${cloud.workspace?(cloud.failed?'Not saved · export before reload':cloud.pending?'Saving…':'Shared workspace'):'Local demo'}</span><button id="account-access" class="small">${cloud.workspace?'Account':'Sign in'}</button><span class="avatar">IA</span></div></header><div class="mobile-menu-scrim" aria-hidden="true"></div><aside class="sidebar" id="workspace-sidebar"><div class="sidebar-cap"><span class="sidebar-brand" aria-hidden="true">N10</span><strong>Inboxy</strong><button id="sidebar-toggle" type="button" title="${sidebarCompact?'Expand sidebar':'Collapse sidebar'}" aria-label="${sidebarCompact?'Expand sidebar':'Collapse sidebar'}" aria-expanded="${!sidebarCompact}" aria-controls="sidebar-navigation">${controlIcon('panel')}</button><button id="mobile-menu-close" type="button" aria-label="Close workspace menu">${controlIcon('close')}</button></div><div class="logo">inboxy<b>↗</b><small>OPERATIONS, CONNECTED</small></div><div class="workspace">${esc(cloud.workspace?.name||'N10 Logistics')} <span>${cloud.workspace?'Shared operations workspace':'Operations workspace · Demo'}</span></div><nav id="sidebar-navigation" class="nav" aria-label="Workspace"><button id="sidebar-new-task" class="sidebar-action">${controlIcon('edit')}<span>Create</span></button><button id="sidebar-copilot">${controlIcon('sparkles')}<span>Assistant</span></button><label>WORKSPACE</label><button data-page="today" class="${page==='today'?'active':''}">${controlIcon('today')}<span>Today</span></button><button data-page="workspace" class="${page==='workspace'?'active':''}">${controlIcon('Board')} <span>Tasks</span><span class="count">${active.length}</span></button><button data-page="inbox" class="${page==='inbox'?'active':''}">${controlIcon('mail')} <span>Inbox</span><span class="count">${inboxCount()}</span></button><button data-page="operations" class="${page==='operations'?'active':''}">${controlIcon('Board')}<span>Shipments</span><span class="count">${state.shipments.length}</span></button><button data-page="customers" class="${page==='customers'?'active':''}">${controlIcon('customer')} <span>Customers</span></button><button data-page="workload" class="${page==='workload'?'active':''}">${controlIcon('workload')} <span>Team workload</span></button>${sidebarGroups(active)}<label>WORKSPACE</label>${canManageTeam()?`<button data-page="groups" class="${page==='groups'?'active':''}">${controlIcon('people')}<span>Groups & people</span></button>`:''}<button data-page="settings" class="${page==='settings'?'active':''}">${controlIcon('sliders')} <span>Settings</span></button></nav><footer><span class="avatar">IA</span> ${esc(cloud.user?.email||'Ignacio')}<br><span>Keep every handoff visible.</span></footer></aside><main class="main"><div class="content"><div class="heading"><div><h1>${({today:'Today',workspace:team==='All teams'?'Operations inbox':team+' space',inbox:'Email inbox',operations:'Shipments',customers:'Customers',workload:'Team workload',settings:'Workspace settings',groups:'Team & groups'})[page]}</h1><p class="muted">${({today:'New replies, deadlines, and follow-ups.',workspace:'',inbox:'',operations:'Shipments, linked tasks and customer commitments.',customers:'',workload:'Spot overloaded queues and rebalance the work.',settings:'Manage workflows, mailbox connections and workspace data.',groups:'Create your groups. Bring in your people. Give every request a home.'})[page]}</p></div><div class="actions">${page==='operations'?'<button id="new-shipment" class="primary">New shipment</button>':''}${page==='groups'?'<button id="new-group">New group</button><button id="new-person">Add assignee</button><button id="team-access" class="primary">Team access</button>':''}${page==='inbox'&&!mailReading?`<button id="email-connections">Connections</button><button id="capture">Capture email</button>`:''}${['workspace','today'].includes(page)&&!(page==='workspace'&&captureOpen)?`<button class="primary" id="new-task" ${page==='workspace'?'aria-controls="inline-capture"':''}>${controlIcon('plus')} New task</button>`:''}</div></div>${page==='workspace'?`${composerHTML()}<div class="toolbar"><div class="segments">${['List','Board'].map(v=>`<button data-view="${v}" class="${view===v?'active':''}" aria-pressed="${view===v}">${controlIcon(v)}<span>${v}</span></button>`).join('')}</div><select id="extra-task-view" aria-label="More task views"><option value="">More views</option>${options(['Focus','Groups','Do next'],view)}</select><button id="workspace-filter-toggle" aria-label="Filters" aria-expanded="${filtersOpen}" aria-controls="workspace-filters" title="Filters">${controlIcon('sliders')}<span>Filters</span></button></div><div id="workspace-filters" class="workspace-filters" ${filtersOpen?'':'hidden'}><div class="filter-heading"><h2>Filter tasks</h2><button type="button" id="close-filters" aria-label="Close filters">${controlIcon('close')}</button></div><div class="filters filter-grid"><select id="team" aria-label="Filter by team">${options(['All teams',...TEAMS],team)}</select><select id="owner" aria-label="Filter by owner">${options(['All owners',...USERS],owner)}</select><select id="customer-filter" aria-label="Filter by customer"><option value="">All customers</option>${options([...new Set([...state.shipments.map(s=>s.customer),...state.tasks.map(taskCustomer)].filter(Boolean))].sort(),customerFilter)}</select><select id="status-filter" aria-label="Filter by status"><option value="">All statuses</option>${options(STATUSES,statusFilter)}</select><label class="filter-entry"><span>Due date</span><input type="date" id="due-filter" aria-label="Filter by due date" value="${esc(dueFilter)}"></label><select id="work-queue" aria-label="Filter by work queue"><option value="">All work</option>${options(Object.keys(workQueues),workQueue)}</select>${planningBar()}</div><div class="filter-actions actions"><button id="ftz-filter" class="small ${ftzOnly?'primary':''}" aria-pressed="${ftzOnly}">FTZ only</button><button id="customize-ftz" class="small">Task templates</button><button id="clear" class="small">Clear filters</button></div></div><div id="task-results">${taskResults()}</div><div class="bottom-note">${attention?'Showing overdue, unassigned, and follow-up-due tasks. ':''}${cloud.workspace?'Shared with your workspace. Team filters are views, not access permissions.':'Local demo: changes stay in this browser. Sign in to use shared data.'}</div>`:page==='today'?todayHTML():page==='inbox'?inboxHTML():page==='operations'?operationsHTML():page==='customers'?customerDirectoryHTML():page==='workload'?workloadHTML():page==='groups'?groupsHTML():settingsHTML()}</div></main><nav class="glass-dock" aria-label="Quick navigation">${[['today','Today'],['workspace','Tasks'],['inbox','Inbox'],['operations','Shipments']].map(([key,label])=>`<button data-page="${key}" class="${page===key?'active':''}" ${page===key?'aria-current="page"':''}>${controlIcon(navigationIcons[key])}<span>${label}</span></button>`).join('')}<button type="button" id="mobile-menu-toggle" aria-label="Workspace menu" aria-expanded="false" aria-controls="workspace-sidebar">${controlIcon('dockMenu')}<span>Menu</span></button></nav></div>`;
 $('#theme-toggle').onclick=()=>{const mode=document.documentElement.dataset.inboxyTheme==='dark'?'light':'dark';applyInboxyTheme(mode);$('#theme-toggle').innerHTML=controlIcon(mode==='dark'?'sun':'moon');};
 $('#mobile-menu-toggle').onclick=()=>setMobileMenu(true);
 $('#mobile-menu-close').onclick=()=>setMobileMenu(false);
 $('.mobile-menu-scrim').onclick=()=>setMobileMenu(false);
 $('#workspace-sidebar').onkeydown=event=>{
  if(!$('.mobile-nav-open'))return;
  if(event.key==='Escape'){
   event.preventDefault();setMobileMenu(false);return;
  }
  if(event.key!=='Tab')return;
  const controls=[...event.currentTarget.querySelectorAll('button:not(:disabled),input:not(:disabled)')]
   .filter(control=>control.id!=='sidebar-toggle');
  const first=controls[0],last=controls.at(-1);
  if(event.shiftKey?event.target===first:event.target===last){
   event.preventDefault();(event.shiftKey?last:first)?.focus();
  }
 };
 $('#sidebar-toggle').onclick=()=>{
  sidebarCompact=!sidebarCompact;
  $('.shell').classList.toggle('sidebar-compact',sidebarCompact);
  const toggle=$('#sidebar-toggle'),label=sidebarCompact?'Expand sidebar':'Collapse sidebar';
  toggle.title=label;
  toggle.setAttribute('aria-label',label);
  toggle.setAttribute('aria-expanded',String(!sidebarCompact));
  try {localStorage.setItem('inboxy.sidebar.compact',String(sidebarCompact));} catch {}
 };
 $('#team-access')?.addEventListener('click',()=>cloud.workspace?accountDialog():toast('Sign in to manage workspace access.'));
 $('#account-access').onclick=()=>cloud.workspace?accountDialog():location.reload();document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(!allowNavigation())return;page=b.dataset.page;captureOpen=false;captureEmailId='';mailActionDraft=null;if(['customers','operations'].includes(page))query='';if(page==='inbox'){mailReading=false;mailSelecting=false;selectedThreads.clear();}if(page==='workspace'){team='All teams';owner='All owners';query='';operationFilter='';attention=false;}render();window.scrollTo({top:0,behavior:'instant'});});document.querySelectorAll('[data-team]').forEach(b=>b.onclick=()=>{if(!allowNavigation())return;captureOpen=false;captureEmailId='';mailActionDraft=null;team=b.dataset.team;page='workspace';attention=false;render();});
 $('#search').oninput=e=>{query=e.target.value;if(page==='operations'){$('#operation-results').innerHTML=shipmentsHTML();bindPage();}else if(page==='customers'){const search=$('#customer-directory-search');search.value=query;search.dispatchEvent(new Event('input'));}else if(page!=='workspace'){page='workspace';render();$('#search').focus();}else{$('#task-results').innerHTML=taskResults();bindCards();bindPage();bindDirectory();bindPlanning();}};
 if(page==='customers')bindCustomerDirectory($('.content'));
 $('#new-task')?.addEventListener('click',()=>focusComposer());$('#new-shipment')?.addEventListener('click',()=>shipmentEditor());$('#capture')?.addEventListener('click',captureEmail);$('#new-group')?.addEventListener('click',()=>groupEditor());$('#new-person')?.addEventListener('click',()=>personEditor());
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;if(view==='Groups'){team='All teams';scope='All tasks';}render();});$('#extra-task-view')?.addEventListener('change',e=>{if(e.target.value){view=e.target.value;if(view==='Groups'){team='All teams';scope='All tasks';}render();}});$('#team')?.addEventListener('change',e=>{team=e.target.value;render();});$('#owner')?.addEventListener('change',e=>{owner=e.target.value;render();});$('#attention')?.addEventListener('click',()=>{attention=!attention;view='Do next';render();});$('#clear')?.addEventListener('click',()=>{team='All teams';owner='All owners';query='';customerFilter=statusFilter=dueFilter=workQueue=typeFilter=priorityFilter=operationFilter='';scope='All tasks';groupBy='None';selectedTasks.clear();ftzOnly=false;attention=false;render();});
 const filterPanel=$('#workspace-filters'),filterToggle=$('#workspace-filter-toggle');
 if(filterPanel){
  const showFilters=open=>{
   filtersOpen=open;
   filterPanel.hidden=!open;
   filterToggle.setAttribute('aria-expanded',String(open));
   if(!open)filterToggle.focus();
  };
  $('#close-filters').onclick=()=>showFilters(false);
  filterToggle.onclick=()=>showFilters(!filtersOpen);
  filterPanel.onkeydown=event=>{
   if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();showFilters(false);}
  };
 }
 $('#customize-ftz')?.addEventListener('click',()=>{settingsTab='Templates';page='settings';render();window.scrollTo({top:0,behavior:'instant'});});
 $('#work-queue')?.addEventListener('change',e=>{
  workQueue=e.target.value;attention=false;
  if(workQueue){statusFilter='';view='List';}
  render();
 });
 $('#ftz-filter')?.addEventListener('click',()=>{ftzOnly=!ftzOnly;render();});
 $('#customer-filter')?.addEventListener('change',e=>{customerFilter=e.target.value;render();});
 $('#status-filter')?.addEventListener('change',e=>{statusFilter=e.target.value;render();});
 $('#due-filter')?.addEventListener('change',e=>{dueFilter=e.target.value;render();});
 bindCards();bindPage();bindDirectory();bindPlanning();
 if(page==='workspace')bindComposer();
 const composer=$('#inline-capture');
 if(composer&&captureDraft?.context===composer.dataset.context){
  composer.elements.title.value=captureDraft.title;
  if(TEAMS.includes(captureDraft.group))composer.elements.group.value=captureDraft.group;
  if(USERS.includes(captureDraft.member))composer.elements.member.value=captureDraft.member;
  composer.elements.description.value=captureDraft.description;
  ['capturePriority','captureDue','captureRef','captureCustomerRef'].forEach((key,i)=>{if(composer.elements[key]&&captureDraft.quickValues?.[i]!==undefined)composer.elements[key].value=captureDraft.quickValues[i];});
  composer.querySelector('.capture-extras').open=captureDraft.detailsOpen;
  if(composer.elements.applySuggestions){
   composer.elements.applySuggestions.checked=captureDraft.suggestions;
   if(composer.elements.applySuggestedDates)composer.elements.applySuggestedDates.checked=captureDraft.dates??false;
   composer.querySelectorAll('[data-suggested-field]').forEach((field,index)=>{field.value=captureDraft.suggestedValues[index]??field.value;});
  }
  setCustomerChoice(composer,captureDraft.customer);
  composer.elements.workflow.value=captureDraft.workflow;
  composer.elements.workflow.onchange();
  composer.querySelector('[data-workflow-steps]').open=captureDraft.checklistOpen;
  composer.querySelectorAll('[name=workflowStep]').forEach((input,index)=>{input.checked=captureDraft.steps[index]??true;});
 }
 document.querySelectorAll('[data-rename-group]').forEach(button=>button.onclick=()=>renameGroupInline(button));
 document.querySelectorAll('.sidebar .nav button:not([aria-label])').forEach(b=>{b.title=b.querySelector('span')?.textContent.trim()||b.textContent.trim().replace(/\s+/g,' ');b.setAttribute('aria-label',b.title);});
 if(mobileMenuWasOpen){
  const heading=$('.main h1');
  heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});
 }
}
function checklist(taskId){
 return state.tasks.filter(step=>step.parentId===taskId).sort((a,b)=>(a.stepOrder??Infinity)-(b.stepOrder??Infinity));
}
function nextChecklistStep(task,steps=checklist(task.id)){
 return task.status==='Completed'?undefined:steps.find(step=>step.status!=='Completed');
}
function nextAction(task){
 return task.nextAction || nextChecklistStep(task)?.title;
}
function linkedEmailSubject(task,threads){
 const email=threads.find(thread=>thread.taskIds.includes(task.id)&&!thread.latest.deletedAt)?.latest;
 if(!email)return '';
 const subject=email.subject||'(No subject)';
 return `<button type="button" class="task-email-subject" data-task-email="${esc(email.id)}" title="${esc(subject)}">
  ${controlIcon('mail')}<span>${esc(subject)}</span>
 </button>`;
}
function taskCreatedLabel(task,compact=false){
 const date=task.createdAt||task.activity?.find(entry=>entry.text==='Task created')?.date;
 if(!date||!Number.isFinite(Date.parse(date)))return '';
 const label=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',...(compact?{}:{year:'numeric'})}).format(new Date(date));
 return `<time class="task-created" datetime="${esc(date)}" title="${esc(fmt(date))}">Created ${esc(label)}</time>`;
}
function card(t,{draggable=true}={}){const parent=handoffParent(t),blocks=blockedBy(t,state.tasks),children=state.tasks.filter(x=>x.parentId===t.id),threads=conversations();return `<article class="card operation-card priority-${t.priority.toLowerCase()} ${blocks.length?'has-blockers':''} ${t.status==='Completed'?'is-complete':''}" draggable="${draggable}" tabindex="0" role="group" data-task="${t.id}" aria-label="${esc(taskHeading(t))}"><div class="card-context"><span class="ref">${esc(taskReferences(t).find(ref=>ref!==taskHeading(t))||t.workflow||'GENERAL REQUEST')}</span><button class="context-trigger" data-context-task="${esc(t.id)}" aria-label="Task actions" aria-expanded="false" title="Task actions">···</button>${draggable?`<button class="drag-handle" data-drag="${t.id}" aria-label="Drag ${esc(taskHeading(t))}" title="Drag to move or reorder" draggable="false">${controlIcon('grip')}</button>`:''}</div><button class="card-open"><h3>${esc(taskHeading(t))}</h3></button>${linkedEmailSubject(t,threads)}<div class="customer">${taskCustomer(t)?esc(taskCustomer(t))+' · ':''}<button class="group-chip" data-quick-edit="${esc(t.id)}" data-field="team">${esc(t.team)}</button>${parent?' · Handoff':''}</div>${parent?`<div class="handoff-work">${esc(t.title)}</div>`:''}<button class="next-action" data-field="nextAction" data-quick-edit="${t.id}"><span>NEXT</span><strong>${esc(nextAction(t)||'Add next action')}</strong><span>${controlIcon('arrow')}</span></button>${blocks.length?`<div class="blocked-line">${controlIcon('branch')} Waiting on ${esc(blocks[0].title)}${blocks.length>1?' +'+(blocks.length-1):''}</div>`:''}<div class="card-signals">${pendingReply(t,threads)?`<span class="compact-reply" title="New email">${controlIcon('mail')} Reply</span>`:''}${['High','Urgent'].includes(t.priority)?`<span class="badge ${t.priority}">${esc(t.priority)}</span>`:''}${deadline(t)&&dueTime(deadline(t))<Date.now()&&t.status!=='Completed'?'<span class="overdue-pill">Overdue</span>':''}${children.length?`<span>${controlIcon('checklist')} ${children.filter(c=>c.status==='Completed').length}/${children.length}</span>`:''}${t.followUp?`<span title="Follow-up">${controlIcon('timer')} ${esc(fmt(t.followUp))}</span>`:''}</div><div class="card-bottom"><button class="card-owner" data-field="owner" data-quick-edit="${t.id}"><span class="avatar">${esc(initials(t.owner))}</span>${esc(t.owner)}</button><button class="card-due ${dueTime(deadline(t))<Date.now()&&t.status!=='Completed'?'overdue':''}" data-field="${t.cutoff?'cutoff':'due'}" data-quick-edit="${t.id}">${t.cutoff?'Cutoff · '+esc(fmt(t.cutoff)):t.due?esc(fmt(t.due)):'＋ Due date'}</button></div><label class="card-move"><span>Status</span><select data-move="${t.id}" aria-label="Move ${esc(taskHeading(t))} to status">${options(STATUSES,t.status)}</select></label></article>`;}
function groupBoard(list){
 const columns=state.groups.filter(group=>team==='All teams'||group.name===team);
 const known=new Set(columns.map(group=>group.name));
 const other=list.filter(task=>!known.has(task.team));
 if(other.length)columns.push({name:'Other groups'});
 return `<div class="board group-board" style="--group-columns:${Math.max(columns.length,1)}" aria-label="Tasks by group">${columns.map(group=>{
  const tasks=known.has(group.name)?list.filter(task=>task.team===group.name):other;
  const open=tasks.filter(task=>task.status!=='Completed');
  const completed=tasks.filter(task=>task.status==='Completed');
  return `<section class="column group-board-column" aria-label="${esc(group.name)}">
   <header class="group-board-heading"><h2>${esc(group.name)}</h2>
    <div><span>${open.length} open</span><span class="group-completed-count">✓ ${completed.length} completed</span></div>
   </header>
   <div class="column-cards">${open.map(task=>card(task,{draggable:false})).join('')}${!tasks.length?'<p class="group-board-empty">No cards to show</p>':''}</div>
   ${completed.length?`<section class="group-completed" aria-label="Completed"><h3>✓ Completed</h3><div class="column-cards">${completed.map(task=>card(task,{draggable:false})).join('')}</div></section>`:''}
  </section>`;
 }).join('')}</div>`;
}
function statusBoard(list){
 const columns=STATUSES.map(status=>({
  status,tasks:list.filter(t=>t.status===status).sort((a,b)=>(a.boardOrder??state.tasks.indexOf(a))-(b.boardOrder??state.tasks.indexOf(b)))
 }));
 const selectedStatus=statusFilter||mobileBoardStatus||columns.find(column=>column.tasks.length)?.status||STATUSES[0];
 return `<label class="phone-board-picker"><span>Status</span><select id="phone-board-status" aria-controls="status-board">
  ${columns.map(({status,tasks})=>`<option value="${status}" ${status===selectedStatus?'selected':''}>${status} · ${tasks.length}</option>`).join('')}
 </select></label><div class="board status-board" id="status-board">${columns.map(({status,tasks})=>`
  <section class="column" data-status="${status}" data-phone-selected="${status===selectedStatus}" aria-label="${status} column">
   <div class="column-head"><i class="dot"></i>${status}<span class="number">${tasks.length}</span></div>
   <div class="column-cards">${tasks.map(card).join('')||'<div class="drop-placeholder">Drop a task here</div><p class="phone-board-empty">No tasks in this status.</p>'}</div>
  </section>`).join('')}</div>`;
}
function taskResults(){
 const list=filtered();
 if(view==='Groups')return groupBoard(list);
 if(view==='Board')return statusBoard(list);
 if(view==='List'||view==='Do next')return taskTable(view==='Do next'?list.filter(t=>t.status!=='Completed'):list);
 if(!list.length)return '<div class="panel empty">No tasks match these filters.</div>';
 return view==='Focus'?focusHTML(list):taskTable(list);
}
function bindCards(){document.querySelectorAll('[data-task]').forEach(b=>{b.onclick=e=>{if(e.target.closest('button,select,input')&&!e.target.closest('.card-open'))return;taskDetail(b.dataset.task);};b.onkeydown=e=>{if(e.target===b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();taskDetail(b.dataset.task);}};});bindBoard();}
function taskSettings(task){
 return `<fieldset class="task-settings-inline">
  <legend>Dependencies &amp; sharing</legend>
  <div class="task-dependencies" aria-label="Blocked by">
   ${state.tasks.filter(item=>item!==task).map(item=>`<label class="check-row"><input name="dependency" type="checkbox" value="${esc(item.id)}" ${task.dependencies.includes(item.id)?'checked':''}> ${esc(item.title)}</label>`).join('')||'<p class="muted">No other tasks to link.</p>'}
  </div>
  <label class="check-row"><input id="task-impact" type="checkbox" ${task.impact?'checked':''}> Operational impact</label>
  <label class="check-row"><input id="task-public" type="checkbox" ${task.public?'checked':''}> Show milestone in customer update</label>
  <label class="field">Customer-facing title<input id="task-public-title" value="${esc(task.publicTitle)}"></label>
  <button type="button" id="save-task-settings">Save settings</button>
 </fieldset>`;
}
function bindTaskSettings(task){
 $('#save-task-settings').onclick=()=>{
  const dependencies=[...$('#detail').querySelectorAll('[name="dependency"]:checked')].map(input=>input.value);
  if(dependencies.some(id=>hasDependencyPath(id,task.id)))return toast('This dependency would create a cycle.');
  if(task.status==='Completed'){
   const issue=completionIssue({...task,dependencies},state.tasks);
   if(issue)return toast(issue);
  }
  Object.assign(task,{dependencies,impact:$('#task-impact').checked,public:$('#task-public').checked,publicTitle:$('#task-public-title').value.trim()});
  activity(task,'Updated dependencies and sharing');save();render();taskDetail(task.id,'details');
  toast('Task settings saved');
 };
}
function hasDependencyPath(start,target,visited=new Set()){if(!target)return false;if(start===target)return true;if(visited.has(start))return false;visited.add(start);return state.tasks.find(t=>t.id===start)?.dependencies.some(d=>hasDependencyPath(d,target,visited))||false;}
const taskShortcuts={
 due:{label:'Due date',icon:'calendar'},
 cutoff:{label:'Hard cutoff',icon:'cutoff'},
 followUp:{label:'Reminder',icon:'bell'},
 notes:{label:'Notes',icon:'note'}
};
const timingKeys=['due','cutoff','followUp'];
const timingDescriptions={due:'When the work should be finished',cutoff:'Last chance to act before a consequence'};
function shortcutLabel(task,key){
 return key==='followUp'?(task.status==='Waiting'?'Follow-up':'Remind me'):taskShortcuts[key].label;
}
function timingTrigger(){
 return `<button type="button" class="task-shortcut" data-timing-menu aria-expanded="false" aria-label="Timing" title="Timing">${controlIcon('today')}</button>`;
}
function timingMenu(task){
 return `<div class="task-timing-menu" hidden role="group" aria-label="Timing options">${timingKeys.map(key=>shortcutButton(task,key,false,true)).join('')}</div>`;
}
function shortcutButton(task,key,compact=false,timing=false){
 const {icon}=taskShortcuts[key],label=shortcutLabel(task,key);
 const description=timingDescriptions[key]||(task.status==='Waiting'?'When to check back':'When Inboxy should remind you');
 const value=key==='notes'?(compact?(task.description?'Recorded':''):(task.notes.length?String(task.notes.length):'')):(task[key]?fmt(task[key]):'');
 const caption=label+(value?' · '+value:'');
 return `<button type="button" class="task-shortcut${key==='cutoff'&&value?' has-cutoff':''}" data-task-shortcut="${key}" aria-expanded="false" aria-label="${esc(caption)}" title="${esc(caption)}">${controlIcon(icon)}${compact?'':timing?`<span><strong>${label}</strong><small>${esc(value||description)}</small></span>`:`<span>${esc(caption)}</span>`}</button>`;
}
function checklistItem(step,current=false){
 const late=step.status!=='Completed'&&Boolean(deadline(step))&&dueTime(deadline(step))<Date.now();
 return `<div class="checklist-item" data-step="${esc(step.id)}" ${current?'aria-current="step"':''}>
  <label class="milestone-check"><input type="checkbox" data-complete-child="${esc(step.id)}" aria-label="Complete ${esc(step.title)}" ${step.status==='Completed'?'checked':''}></label>
  <div class="checklist-copy"><strong>${esc(step.title)}</strong>${current?'<span class="checklist-next-label">Next step</span>':''}
   ${step.due||step.cutoff?`<span class="milestone-dates ${late?'milestone-late':''}">${[step.due?'Due '+fmt(step.due):'',step.cutoff?'Cutoff '+fmt(step.cutoff):''].filter(Boolean).map(esc).join(' · ')}${late?' · Overdue':''}</span>`:''}
   ${step.description?`<span class="milestone-note">${esc(step.description)}</span>`:''}
  </div>
  <div class="checklist-shortcuts">${timingTrigger()}${shortcutButton(step,'notes',true)}
   <button data-child="${esc(step.id)}" class="small" aria-label="Open ${esc(step.title)}">${isBoardTask(step)?esc(step.team):''}${controlIcon('arrow')}</button>
  </div>
  ${timingMenu(step)}
 </div>`;
}
function bindTaskShortcuts(task,children){
 const dialog=$('#detail');
 let active;
 const close=(restoreFocus=false)=>{
  if(!active)return;
  active.button.setAttribute('aria-expanded','false');
  active.editor.remove();
  if(restoreFocus)active.button.focus({preventScroll:true});
  active=null;
 };
 const menus=[...dialog.querySelectorAll('[data-timing-menu]')].map(button=>{
  const scope=button.closest('[data-step]')||button.closest('.task-summary');
  const panel=scope.querySelector('.task-timing-menu');
  const toggle=open=>{
   panel.hidden=!open;
   button.setAttribute('aria-expanded',String(open));
  };
  button.onclick=()=>{
   const opening=panel.hidden;
   close();
   for(const menu of menus)menu.toggle(false);
   if(opening){toggle(true);panel.querySelector('button').focus();}
  };
  panel.onkeydown=event=>{
   if(event.key!=='Escape')return;
   event.preventDefault();event.stopPropagation();
   close();toggle(false);button.focus();
  };
  return {scope,panel,button,toggle};
 });
 for(const button of dialog.querySelectorAll('[data-task-shortcut]'))button.onclick=()=>{
  if(active?.button===button){close(true);return;}
  close();
  const key=button.dataset.taskShortcut;
  const stepRow=button.closest('[data-step]');
  const record=stepRow?children.find(step=>step.id===stepRow.dataset.step):task;
  const label=shortcutLabel(record,key);
  const menu=menus.find(item=>item.panel.contains(button));
  for(const item of menus)item.toggle(item===menu);
  const editor=document.createElement('form');
  editor.className='task-shortcut-editor';
  editor.setAttribute('aria-label',label);
  const isNote=key==='notes';
  const current=isNote?'':record[key]||'';
  editor.innerHTML=isNote?`
   <textarea name="note" rows="2" maxlength="4000" aria-label="${stepRow?'Step note':'Internal note'}" placeholder="Add a note…">${stepRow?esc(record.description):''}</textarea>
   <div class="shortcut-actions"><button type="button" data-dismiss>Cancel</button><button class="primary">${stepRow?'Save note':'Add note'}</button></div>
   ${stepRow?'':record.notes.map(note=>`<div class="note">${esc(note.body)}<small>${esc(note.author)} · ${esc(fmt(note.date))}</small></div>`).join('')}`:`
   <div class="shortcut-date-fields">
    <label>Date<input type="date" name="date" required value="${esc(current.slice(0,10))}"></label>
    <label>Time${key==='due'?' (optional)':''}<input type="time" name="time" ${key==='due'?'':'required'} value="${esc(current.slice(11,16))}"></label>
   </div>
   <div class="shortcut-actions">${key==='followUp'&&record.status!=='Completed'?reminderButtons():''}${current?'<button type="button" data-clear-date>Clear</button>':''}<button type="button" data-dismiss>Cancel</button><button class="primary">Save</button></div>`;
  if(isNote&&!stepRow){
   editor.querySelector('.shortcut-actions').insertAdjacentHTML('afterbegin',mentionPicker());
   bindMentionPicker(editor);
  }
  if(menu)menu.panel.after(editor);
  else if(stepRow)stepRow.append(editor);
  else button.closest('.task-shortcut-bar').after(editor);
  active={button,editor};button.setAttribute('aria-expanded','true');
  const finish=(message,apply)=>{
   if(apply){apply();if(key==='notes'&&!stepRow)postInternalNote(record,editor.elements.note.value.trim());else activity(record,message);save();render();}
   const scroll=dialog.querySelector('.dialog-body').scrollTop;
   taskDetail(task.id);
   dialog.querySelector('.dialog-body').scrollTop=scroll;
   const scope=stepRow?[...dialog.querySelectorAll('[data-step]')].find(row=>row.dataset.step===record.id):dialog;
   const completed=stepRow&&scope?.closest('.completed-steps');
   if(completed)completed.open=true;
   scope?.querySelector(menu?'[data-timing-menu]':'[data-task-shortcut='+key+']')?.focus({preventScroll:true});
  };
  const setDate=value=>finish(value?'Updated '+label.toLowerCase():'Cleared '+label.toLowerCase(),value===current?null:()=>{record[key]=value;});
  editor.onsubmit=event=>{
   event.preventDefault();
   if(!isNote){
    const {date,time}=editor.elements;
    setDate(date.value+(time.value?'T'+time.value:''));
    return;
   }
   const body=editor.elements.note.value.trim();
   if(stepRow)finish('Updated step note',body===record.description?null:()=>{record.description=body;});
   else if(body)finish('Internal note added',()=>record.notes.push({body,author:cloud.user?.email||'Ignacio',date:new Date().toISOString()}));
   else editor.elements.note.focus();
  };
  editor.querySelector('[data-dismiss]').onclick=()=>close(true);
  editor.querySelector('[data-clear-date]')?.addEventListener('click',()=>setDate(''));
  editor.querySelectorAll('[data-remind]').forEach(preset=>preset.onclick=()=>setDate(reminderValue(preset.dataset.remind)));
  editor.onkeydown=event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}
   if(isNote&&event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();editor.requestSubmit();}
  };
  const input=editor.elements[isNote?'note':'date'];
  input.focus({preventScroll:true});
  editor.scrollIntoView?.({block:'nearest'});
  if(!isNote&&input.showPicker){
   try{input.showPicker();}catch{/* The focused native control is still usable. */}
  }
 };
}
function shipmentChecklist(steps,next){
 const open=steps.filter(step=>step.status!=='Completed');
 const done=steps.filter(step=>step.status==='Completed');
 return `<div class="checklist-items">
  ${open.map(step=>checklistItem(step,step===next)).join('')}
  ${done.length?`<details class="completed-steps"><summary>Completed · ${done.length}</summary>${done.map(step=>checklistItem(step)).join('')}</details>`:''}
 </div>`;
}
function shipmentTiming(task,steps,now=Date.now()){
 if(task.status==='Completed')return '';
 const upcoming=[task,...steps].filter(record=>record.status!=='Completed').flatMap(record=>
  timingKeys.filter(key=>record[key]&&(key!=='followUp'||record.status!=='Waiting'))
   .map(key=>({record,key,value:record[key],time:dueTime(record[key])}))
 ).sort((a,b)=>a.time-b.time);
 const next=upcoming[0];
 if(!next)return '';
 const {record,value,key,time}=next;
 const late=time<now;
 const label=shortcutLabel(record,key);
 return `<button type="button" class="shipment-timing${late?' is-late':''}" data-timing-target="${esc(record.id)}" data-timing-key="${key}">
  ${controlIcon(taskShortcuts[key].icon)}<span><small>${late?(key==='followUp'?'Due · ':'Overdue · '):''}${key==='followUp'?'Reminder':label} · ${esc(fmt(value))}</small>
  ${record===task?'':`<strong>${esc(record.title)}</strong>`}</span>${controlIcon('edit')}
 </button>`;
}
function taskDetail(id,focus){const t=state.tasks.find(t=>t.id===id);if(!t)return;const s=shipment(t.shipmentId),children=checklist(id),cutoffThreads=conversations(),threads=cutoffThreads.filter(thread=>thread.taskIds.includes(id)),emails=threads.flatMap(thread=>thread.messages),blocks=blockedBy(t,state.tasks),done=children.filter(step=>step.status==='Completed').length,next=nextChecklistStep(t,children);
const cutoffReviews=cutoffThreads.map(cutoffCase).filter(review=>review?.targets.some(task=>task===t||children.includes(task)));
openDialog('Task editor',`${cutoffReviews.map(review=>`<div class="task-reply-callout"><span>Cutoff change · ${esc(review.email.subject)}</span>${cutoffReviewButton(review)}</div>`).join('')}${pendingReply(t,threads)?`<div class="task-reply-callout">${controlIcon('mail')}<span>New email on this task</span><button id="review-task-reply">Review email</button></div>`:''}<div class="task-workspace"><div class="work-brief">${taskProperties(t,shipmentTiming(t,children),next,threads)}
${t.status==='Waiting'?`<div class="task-wait-summary"><strong>Waiting on ${esc(t.waitingOn||'someone')}</strong>
 ${t.waitingFor?`<span>${esc(t.waitingFor)}</span>`:''}
 <small>${t.followUp?'Follow up '+esc(fmt(t.followUp)):'No follow-up set'}</small>
 <div class="actions">${waitingActions(t,threads)}<button id="resume-wait">Resume work</button></div></div>`:
 ''}${t.parentId?`<p><button class="linkbutton" id="parent-task">↑ Open parent task</button></p>`:''}${blocks.length?`<div class="shipment-blockers"><strong>Blocked by</strong>${blocks.map(b=>`<button type="button" data-open-blocker="${esc(b.id)}">${esc(taskHeading(b))} ${controlIcon('arrow')}</button>`).join('')}</div>`:''}</div><div class="work-steps compact-task-actions"><details class="quick-more task-checklist" ${children.length?'':'data-empty-checklist'} ${children.length||focus==='checklist'?'open':''}><summary>Checklist${children.length?' · '+done+'/'+children.length:''}</summary>${children.length?`<progress class="shipment-progress" aria-label="Checklist completion" max="${children.length}" value="${done}"></progress>`:''}${shipmentChecklist(children,next)}</details><div class="checklist-add-area"><h3 class="visually-hidden">Add to checklist</h3>${t.status==='Completed'?'':`<button id="show-checklist-add" type="button" aria-controls="checklist-add-editor" aria-expanded="false">${controlIcon('plus')} Add checklist step</button><div id="checklist-add-editor" hidden><form id="inline-subtask" class="inline-form"><input name="title" required maxlength="180" aria-label="New subtask" placeholder="Add a step…"><button>Add</button></form><details class="step-handoff"><summary>Optional assignment</summary><label class="field">Group<select name="step-team" form="inline-subtask"><option value="">Keep in this checklist</option>${options(TEAMS.filter(name=>name!==t.team),'')}</select></label><label class="field">Member<select name="step-owner" form="inline-subtask"><option value="">Default assignment</option>${options(USERS,'')}</select></label></details></div>`}</div><button type="button" id="link-email" class="compact-task-link">${controlIcon('mail')} Link email</button></div></div><details class="quick-more task-thread" ${emails.length?'':'hidden'}><summary>Linked email ${emails.length?' · '+emails.length:''}</summary><div class="section-title"><h3 class="visually-hidden">Conversations</h3>${pendingReply(t,threads)?'<button id="mark-mail-reviewed">Mark replies reviewed</button>':''}</div>${emails.map(e=>`<div class="note"><strong>${esc(e.subject)}</strong><small>${esc(e.from)}</small>${emailBodyHTML(e)}${attachmentButtons(e)}<button data-reply="${e.id}">${e.connectionId?'Reply':'Draft reply'} ↗</button></div>`).join('')||'<p class="muted">No emails linked to this task.</p>'}</details>`,`<button type="button" id="task-customer-update">Customer update</button>${t.status!=='Completed'?'<button id="complete-task" class="primary">Complete</button>':''}`,true);
 bindTaskSettings(t);
 $('#task-customer-update').onclick=()=>taskCustomerUpdate(t,children,cutoffThreads.filter(thread=>thread.taskIds.includes(id)||t.shipmentId&&thread.shipmentIds.includes(t.shipmentId)));
 bindAttachments();
 bindTaskShortcuts(t,children);
 const detail=$('#detail');
 const composer=$('#task-action-form'),action=composer.elements.nextAction;
 const completeStep=$('#finish-next-step');
 action.oninput=()=>{
  if(action.value===(t.nextAction||''))actionDrafts.delete(id);else actionDrafts.set(id,action.value);
  if(completeStep)completeStep.hidden=Boolean(action.value.trim());
 };
 action.oninput();
 composer.onsubmit=event=>{
  event.preventDefault();
  const value=action.value.trim();
  actionDrafts.delete(id);
  if(value===(t.nextAction||'')){action.value=value;return;}
  t.nextAction=value;activity(t,'Updated next action');save();render();
  action.value=value;
  toast('Next action saved');
 };
 $('#composer-add-step')?.addEventListener('click',()=>$('#show-checklist-add')?.click());
 $('#composer-link-email').onclick=()=>linkEmail(id);
 for(const button of detail.querySelectorAll('[data-compact-section]')){
  const section=detail.querySelector(button.dataset.compactSection);
  const sync=()=>button.setAttribute('aria-expanded',String(section.open));
  section.addEventListener('toggle',sync);
  sync();
  button.onclick=()=>{
   if(section.hidden&&section.classList.contains('task-thread')){linkEmail(id);return;}
   if(section.hasAttribute('data-empty-checklist')){$('#show-checklist-add')?.click();return;}
   section.open=!section.open;
   sync();
   if(section.open)section.scrollIntoView?.({block:'nearest'});
  };
 }
 if(focus==='details'){
  const settings=detail.querySelector('[data-task-section="details"]');
  settings.open=true;
  const more=detail.querySelector('[aria-label="More task details"]');
  more.setAttribute('aria-expanded','true');
  more.focus();
 }
 detail.querySelector('[data-task-email]')?.addEventListener('click',event=>openInboxMessage(event.currentTarget.dataset.taskEmail));
 bindWaitingActions(detail);
 $('#resume-wait')?.addEventListener('click',()=>{
  const issue=moveTask(state.tasks,t.id,'In progress');
  if(issue)return toast(issue);
  activity(t,'Resumed work');save();render();taskDetail(id);
 });
 bindCutoffReviews(detail,cutoffThreads,()=>taskDetail(id));
 const checklistRows=new Map([...detail.querySelectorAll('[data-step]')].map(row=>[row.dataset.step,row]));
 for(const button of detail.querySelectorAll('[data-open-blocker]'))button.onclick=()=>taskDetail(button.dataset.openBlocker);
 detail.querySelector('[data-timing-target]')?.addEventListener('click',event=>{
  const {timingTarget,timingKey}=event.currentTarget.dataset;
  const row=checklistRows.get(timingTarget);
  if(row)row.closest('details').open=true;
  const shortcut=(row||detail.querySelector('.task-summary')).querySelector(`[data-task-shortcut="${timingKey}"]`);
  if(shortcut.getAttribute('aria-expanded')!=='true')shortcut.click();
 });
 $('#review-task-reply')?.addEventListener('click',()=>{
  const thread=$('#detail .task-thread');
  thread.open=true;
  thread.querySelector('summary').focus();
  thread.scrollIntoView?.({block:'nearest'});
 });
 document.querySelectorAll('[data-source-email]').forEach(button=>button.onclick=()=>openInboxMessage(button.dataset.sourceEmail));
 $('#mark-mail-reviewed')?.addEventListener('click',()=>{t.mailReviewedAt=new Date().toISOString();save();render();taskDetail(id);});
 $('#delete-task')?.addEventListener('click',()=>confirmTaskDeletion([id]));
 const properties=$('#inline-properties');
 bindCustomerPicker(properties,clientId=>{
  t.clientId=clientId;t.customer='';
  activity(t,clientId?'Updated customer':'Removed customer');
  save();render();taskDetail(id);
 });
 for(const control of properties.querySelectorAll('[data-task-field] input,[data-task-field] select,[data-task-field] textarea,.task-assignment select')){
  control.onblur=()=>{
   const field=control.closest('[data-task-field]');
   if(!field)return;
   field.hidden=true;
   properties.querySelector('[data-property='+control.name+']').hidden=false;
  };
  control.onchange=()=>{
   const key=control.name,value=control.value.trim();
   const {owner:previousOwner,team:previousTeam}=t;
   if(key==='title'&&!value){control.value=t.title;return toast('Enter a task title.');}
   if((t[key]||'')===value&&key!=='priority')return;
   if(key==='status'){
    const issue=moveTask(state.tasks,id,value);
    if(issue){control.value=t.status;return toast(issue);}
   }else if(key==='team')setTaskGroup(state.tasks,t,value);
   else t[key]=value;
   if(key==='priority')t.priorityOverride=true;
   if(key==='owner'||key==='team')recordTaskRouting(t,previousOwner,previousTeam);
   else activity(t,'Updated '+control.labels[0].textContent.trim().split(/\s+/).slice(0,1).join(' ').toLowerCase());
   save();render();
   if(key==='status'||key==='owner'||key==='team'){taskDetail(id);$('#detail .task-assignment [name='+key+']')?.focus({preventScroll:true});return;}
   const updated=document.createElement('template');
   updated.innerHTML=taskProperties(t);
   for(const text of properties.querySelectorAll('[data-property] strong')){
    const property=text.parentElement.dataset.property;
    text.textContent=updated.content.querySelector('[data-property='+property+'] strong').textContent;
   }
   for(const picker of properties.querySelectorAll('[data-add-property]')){
    picker.innerHTML=updated.content.querySelector('[data-add-property='+picker.dataset.addProperty+']').innerHTML;
   }
  };
 }
 const showProperty=key=>{
  const field=properties.querySelector('[name='+key+']');
  if(!field)return;
  const selected=field.closest('[data-task-field]');
  if(!selected){field.focus();return;}
  for(const editor of properties.querySelectorAll('[data-task-field]'))editor.hidden=editor!==selected;
  for(const chip of properties.querySelectorAll('[data-property]'))chip.hidden=chip.dataset.property===key;
  const optional=selected.closest('[data-optional]');
  if(optional)optional.hidden=false;
  const section=selected.closest('details.task-section');
  if(section)section.open=true;
  field.focus();
 };
 properties.querySelectorAll('[data-property]').forEach(chip=>chip.onclick=()=>showProperty(chip.dataset.property));
 properties.onkeydown=event=>{
  if(event.key!=='Enter'||event.target.tagName!=='INPUT')return;
  event.preventDefault();event.target.blur();
 };
 properties.querySelectorAll('[data-add-property]').forEach(picker=>picker.onchange=()=>{if(picker.value)showProperty(picker.value);picker.value='';});
 if(focus)showProperty(focus);

 const showAddStep=()=>{
  $('#checklist-add-editor').hidden=false;
  $('#show-checklist-add').hidden=true;
  $('#inline-subtask input').focus();
 };
 $('#show-checklist-add')?.addEventListener('click',showAddStep);
 $('#inline-subtask')?.addEventListener('submit',event=>{
  event.preventDefault();
  const title=event.target.elements.title.value.trim();
  if(!title)return;
  const group=event.target.elements['step-team'].value;
  const member=event.target.elements['step-owner'].value;
  const step=newTaskRecord({title,parentId:id,shipmentId:t.shipmentId,team:group||t.team,owner:member||(group?'Unassigned':t.owner),clientId:t.clientId,customer:taskCustomer(t)});
  state.tasks.push(step);
  recordTaskRouting(step,member?'Unassigned':step.owner,t.team);
  activity(t,'Subtask added');save();render();taskDetail(id);showAddStep();
 });
 $('#parent-task')?.addEventListener('click',()=>taskDetail(t.parentId));
 const updateStep=(child,trigger,fromBrief=false)=>{
  const reopening=child.status==='Completed';
  const issue=moveTask(state.tasks,child.id,reopening?'Up next':'Completed');
  if(issue){
   if(!fromBrief)trigger.checked=reopening;
   return toast(issue);
  }
  activity(child,reopening?'Reopened from checklist':'Marked complete');
  if(reopening){
   let ancestor=state.tasks.find(task=>task.id===child.parentId);
   while(ancestor){
    if(ancestor.status==='Completed'){
     moveTask(state.tasks,ancestor.id,'Up next');
     activity(ancestor,'Reopened because a checklist step was unchecked');
    }
    ancestor=state.tasks.find(task=>task.id===ancestor.parentId);
   }
  }
  const revealCompleted=detail.querySelector('.completed-steps')?.open;
  save();render();taskDetail(id);
  const completed=detail.querySelector('.completed-steps');
  if(revealCompleted&&completed)completed.open=true;
  const checkbox=[...detail.querySelectorAll('[data-complete-child]')].find(input=>input.dataset.completeChild===child.id);
  const focusTarget=fromBrief
   ?detail.querySelector('#finish-next-step:not([hidden]), .checklist-item[aria-current="step"] input, #complete-task')
   :reopening||completed?.open?checkbox:completed?.querySelector('summary');
  focusTarget?.focus({preventScroll:true});
 };
 $('#finish-next-step')?.addEventListener('click',event=>updateStep(next,event.currentTarget,true));
 for(const child of children){
  const checkbox=checklistRows.get(child.id).querySelector('[data-complete-child]');
  checkbox.onclick=()=>updateStep(child,checkbox);
 }
 document.querySelectorAll('[data-child]').forEach(b=>b.onclick=()=>taskDetail(b.dataset.child));document.querySelectorAll('[data-reply]').forEach(b=>b.onclick=()=>draftReply(b.dataset.reply));$('#share-task')?.addEventListener('click',()=>customerView(s.id));$('#link-email').onclick=()=>linkEmail(id);$('#complete-task')?.addEventListener('click',()=>{const issue=moveTask(state.tasks,id,'Completed');if(issue)return toast(issue);activity(t,'Marked complete');save();render();taskDetail(id);toast('Completed — dependent tasks can now move forward');});}

function mailKey(email){
 return email.connectionId&&email.threadId?email.connectionId+':'+email.threadId:email.id;
}
function personalKey(name){
 return ['inboxy',name,cloud.workspace?.id||'demo',cloud.user?.id||'local'].join('.');
}
function personalState(name){
 try{return JSON.parse(localStorage.getItem(personalKey(name)))||{};}catch{return {};}
}
function setPersonalState(name,data){
 try{localStorage.setItem(personalKey(name),JSON.stringify(data));return true;}
 catch{toast('Could not save this preference in your browser.');return false;}
}
function conversations(){
 const map=new Map();
 for(const email of state.emails){
  const key=mailKey(email);
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(email);
 }
 return [...map].map(([key,messages])=>{
  messages.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||a.id.localeCompare(b.id));
  return {key,messages,latest:messages[0],taskIds:relatedTaskIds(messages),shipmentIds:[...new Set(messages.flatMap(message=>message.shipmentIds||[]))]};
 }).sort((a,b)=>String(b.latest.date||'').localeCompare(String(a.latest.date||'')));
}
function cutoffCase(thread){
 if(thread.latest.deletedAt)return null;
 for(const email of thread.messages){
  if(email.deletedAt)continue;
  const proposal=cutoffRevision(email);
  if(!proposal)continue;
  if(state.tasks.some(task=>task.activity.some(entry=>entry.cutoffReview&&entry.emailId===email.id)))return null;
  const eligible=state.tasks.filter(task=>task.status!=='Completed'&&task.cutoff);
  const linked=eligible.filter(task=>thread.taskIds.includes(task.id));
  const reference=mailSuggestions(email,state).ourReference.toLowerCase();
  const matched=eligible.filter(task=>thread.shipmentIds.includes(task.shipmentId)||
   reference&&taskReferences(task).some(ref=>ref.toLowerCase()===reference)||
   reference&&shipment(task.shipmentId)?.reference.toLowerCase()===reference);
  const targets=[...new Set([...linked,...matched])];
  if(targets.length===1&&targets[0].cutoff===proposal.value)return null;
  return {email,proposal,targets};
 }
 return null;
}
function cutoffReviewButton(review){
 return `<button class="primary" data-review-cutoff="${esc(review.email.id)}">Review cutoff</button>`;
}
function bindCutoffReviews(root,threads,back){
 for(const button of root.querySelectorAll('[data-review-cutoff]'))button.onclick=()=>{
  const thread=threads.find(item=>item.messages.some(email=>email.id===button.dataset.reviewCutoff));
  if(thread)reviewCutoff(thread.key,back);
 };
}
function cutoffConflicts(task,value){
 if(!value)return [];
 const related=new Set([...descendants(task.id,state.tasks),...state.tasks.filter(item=>
  task.shipmentId&&item.shipmentId===task.shipmentId||item.dependencies.includes(task.id))]);
 return [...related].filter(item=>item!==task&&item.status!=='Completed').flatMap(item=>
  [['Due date',item.due],['Hard cutoff',item.cutoff]].filter(([,date])=>date&&(
   dateOnly(date)?date>value.slice(0,10):dueTime(date)>dueTime(value))).map(([label,date])=>({item,label,date})));
}
function reviewCutoff(threadKey,back){
 const latest=()=>{const thread=conversations().find(item=>item.key===threadKey);return thread&&cutoffCase(thread);};
 const review=latest();
 if(!review)return toast('This cutoff revision is already resolved or unavailable.');
 const {email,proposal,targets}=review;
 const choices=targets.length?targets:state.tasks.filter(task=>task.status!=='Completed'&&task.cutoff);
 const priorCutoffs=new Map(choices.map(task=>[task.id,task.cutoff]));
 openDialog('Review cutoff change',`<div class="note"><strong>${esc(email.subject)}</strong><small>${esc(email.from)} · ${esc(fmt(email.date))}</small><p>${esc(proposal.source)}</p>
  <details><summary>Source email</summary><p>${esc(email.body)}</p></details></div>
  <form id="cutoff-review-form">
   <label class="field">Task<select name="target" required>
    ${targets.length===1?'':'<option value="">Choose the task for this cutoff</option>'}
    ${choices.map(task=>`<option value="${esc(task.id)}">${esc(task.title)} · ${esc(taskHeading(task))} · ${esc(task.owner)}</option>`).join('')}
   </select></label>
   ${targets.length?'':`<p class="muted">${choices.length?'No matching task found. Choose the task with the current hard cutoff.':'Set a hard cutoff on the shipment task before reviewing revisions.'}</p>`}
   <div class="cutoff-comparison"><div><small>Current cutoff</small><strong id="cutoff-current">Choose a task</strong></div>
    <label class="field">Proposed cutoff (local time)<input name="cutoff" type="datetime-local" required value="${esc(proposal.value)}"></label></div>
   <div id="cutoff-impacts" aria-live="polite"></div>
  </form>`,`<button id="cancel-cutoff-review">Back</button><button id="keep-current-cutoff" ${choices.length?'':'disabled'}>Keep current cutoff</button><button class="primary" type="submit" form="cutoff-review-form" ${choices.length?'':'disabled'}>Confirm cutoff</button>`);
 const form=$('#cutoff-review-form'),target=()=>choices.find(task=>task.id===form.elements.target.value);
 const refresh=()=>{
  const task=target(),value=form.elements.cutoff.value;
  $('#cutoff-current').textContent=task?fmt(task.cutoff):'Choose a task';
  const conflicts=task?cutoffConflicts(task,value):[];
  $('#cutoff-impacts').innerHTML=task&&value?`<h3>Dates to review after the proposed cutoff</h3>${conflicts.length?`<ul>${conflicts.map(({item,label,date})=>
   `<li><strong>${esc(item.title)}</strong> · ${esc(item.owner)} · ${label} ${esc(fmt(date))}</li>`).join('')}</ul>`:'<p class="muted">No related open tasks with dates after this cutoff.</p>'}`:'';
 };
 form.oninput=refresh;
 refresh();
 $('#cancel-cutoff-review').onclick=()=>{if(back)back();else $('#detail').close();};
 const resolve=apply=>{
  const task=target(),value=form.elements.cutoff.value;
  if(!task){form.elements.target.reportValidity();return;}
  if(apply&&!form.reportValidity())return;
  const current=latest();
  if(!current||current.email.id!==email.id||!state.tasks.includes(task)||task.status==='Completed'||
   priorCutoffs.get(task.id)!==task.cutoff||current.targets.length&&!current.targets.includes(task))
   return toast('The task or email has changed. Reopen the review.');
  if(apply&&task.cutoff===value)return toast('This is already the current cutoff.');
  const previous=task.cutoff;
  if(apply)task.cutoff=value;
  addMailLink(email,task.id);
  activity(task,apply?'Cutoff changed from '+fmt(previous)+' to '+fmt(value):'Kept current cutoff '+fmt(previous));
  Object.assign(task.activity[0],{emailId:email.id,cutoffReview:true,previousCutoff:previous,...(apply?{confirmedCutoff:value}:{})});
  save();render();taskDetail(task.id);toast(apply?'Cutoff updated':'Current cutoff kept');
 };
 $('#keep-current-cutoff').onclick=()=>resolve(false);
 form.onsubmit=event=>{event.preventDefault();resolve(true);};
}
function waitThreads(task,threads){
 return threads.filter(thread=>thread.taskIds.includes(task.id)&&!thread.latest.deletedAt&&
  (!task.waitingThreadKey||task.waitingThreadKey===thread.key));
}
function pendingReply(task,threads){
 const sources=waitThreads(task,threads);
 const since=Math.max(+new Date(task.mailReviewedAt||0)||0,+new Date(task.status==='Waiting'?task.waitingSince||task.createdAt||0:task.createdAt||0)||0);
 return sources.flatMap(thread=>thread.messages).filter(message=>!message.deletedAt&&
  emailAddress(message.from)!==cloud.user?.email?.toLowerCase()&&+new Date(message.date)>since)
  .sort((a,b)=>+new Date(b.date)-+new Date(a.date))[0]||null;
}
function emailAddress(value){
 return (value?.match(/<([^>]+)>/)?.[1]||value||'').trim().toLowerCase();
}
function followUpSource(task,threads){
 const sources=waitThreads(task,threads);
 if(sources.length!==1)return null;
 const messages=sources[0].messages.filter(message=>!message.deletedAt&&emailAddress(message.from)!==cloud.user?.email?.toLowerCase());
 const known=emailAddress(task.waitingOn);
 return known.includes('@')?messages.find(message=>emailAddress(message.from)===known):messages[0];
}
function draftWaitingFollowUp(task){
 const email=followUpSource(task,conversations());
 if(!email)return waitEditor(task);
 const reference=taskReferences(task)[0];
 const request=task.waitingFor||task.nextAction||task.title;
 const existing=state.drafts.find(draft=>draft.emailId===email.id&&draft.followUpTaskId===task.id);
 draftReply(email.id,existing,`Hi,

Following up on ${request}${reference?' for '+reference:''}. Could you share an update when you have a chance?

Thank you.`,{followUpTaskId:task.id});
}
function waitEditor(task){
 if(task.status==='Completed')return;
 const threads=conversations().filter(thread=>thread.taskIds.includes(task.id)&&!thread.latest.deletedAt);
 const chosen=threads.find(thread=>thread.key===task.waitingThreadKey)?.key||(threads.length===1?threads[0].key:'');
 openDialog('Waiting on',`<form id="waiting-form" class="form-grid">
  <p class="muted full">Task owner · ${esc(task.owner)}</p>
  <label class="field">Who are you waiting on?<input name="contact" maxlength="120" required placeholder="Broker or email address" value="${esc(task.waitingOn)}"></label>
  <label class="field">What do you need?<input name="request" maxlength="180" required placeholder="Cargo release confirmation" value="${esc(task.waitingFor)}"></label>
  <label class="field full">Follow up at<input name="followUp" type="datetime-local" required value="${esc(task.followUp||reminderValue('business'))}"></label>
  <div class="actions full wait-presets"><button type="button" data-wait-preset="hour">1 hour</button><button type="button" data-wait-preset="three-hours">3 hours</button><button type="button" data-wait-preset="tomorrow">Tomorrow</button><button type="button" data-wait-preset="business">Next business day</button></div>
  ${threads.length?`<label class="field full">Conversation<select name="thread"><option value="">Any linked conversation</option>${threads.map(thread=>`<option value="${esc(thread.key)}" ${chosen===thread.key?'selected':''}>${esc(thread.latest.subject)}</option>`).join('')}</select></label>`:'<p class="muted full">Link an email from the task to draft a reply in its conversation.</p>'}
 </form>`,'<button id="cancel-waiting">Back</button><button class="primary" type="submit" form="waiting-form">Save wait</button>');
 const form=$('#waiting-form');
 form.querySelectorAll('[data-wait-preset]').forEach(button=>button.onclick=()=>{form.elements.followUp.value=reminderValue(button.dataset.waitPreset);});
 $('#cancel-waiting').onclick=()=>taskDetail(task.id);
 form.onsubmit=event=>{
  event.preventDefault();
  if(!form.reportValidity())return;
  if(!state.tasks.includes(task)||task.status==='Completed')return toast('This task has changed. Reopen it.');
  const data=new FormData(form),contact=data.get('contact').trim(),request=data.get('request').trim();
  if(!contact||!request)return toast('Enter who you are waiting on and what you need.');
  const thread=data.get('thread')||'';
  const since=task.status==='Waiting'&&task.waitingThreadKey===thread&&task.waitingSince;
  const issue=task.status!=='Waiting'&&moveTask(state.tasks,task.id,'Waiting');
  if(issue)return toast(issue);
  Object.assign(task,{waitingOn:contact,waitingFor:request,waitingThreadKey:thread,waitingSince:since||new Date().toISOString(),followUp:data.get('followUp')});
  activity(task,'Waiting on '+contact+' for '+request+' · follow up '+fmt(task.followUp));
  save();render();taskDetail(task.id);
 };
}
function waitingActions(task,threads){
 return `${followUpSource(task,threads)?`<button data-draft-follow-up="${esc(task.id)}">Draft follow-up</button>`:''}
  <button data-edit-wait="${esc(task.id)}">${task.waitingSince?'Edit wait':'Set follow-up'}</button>`;
}
function bindWaitingActions(root){
 const find=id=>state.tasks.find(task=>task.id===id);
 root.querySelectorAll('[data-edit-wait]').forEach(button=>button.onclick=()=>waitEditor(find(button.dataset.editWait)));
 root.querySelectorAll('[data-draft-follow-up]').forEach(button=>button.onclick=()=>draftWaitingFollowUp(find(button.dataset.draftFollowUp)));
}
function inboxCount(){
 const archived=personalState('inbox-view');
 return conversations().filter(thread=>!thread.taskIds.length&&!thread.latest.deletedAt&&archived[thread.key]?.latestId!==thread.latest.id).length;
}
function nextInboxMessage(exclude){
 const metadata=personalState('inbox-view');
 const next=conversations().find(t=>!t.latest.deletedAt&&!t.taskIds.length&&t.key!==exclude&&metadata[t.key]?.latestId!==t.latest.id&&(!mailQuery.trim()||t.messages.some(m=>[m.from,m.subject,m.body].join(' ').toLowerCase().includes(mailQuery.trim().toLowerCase()))));
 selectedEmail=next?.latest.id;mailReading=Boolean(next);captureEmailId='';mailActionDraft=null;
}
function emailBodyHTML(message){
 if(!message.htmlBody)return '<pre class="email-plain">'+esc(message.body||'')+'</pre>';
 const template=document.createElement('template');template.innerHTML=String(message.htmlBody);const doc={body:template.content};
 const allowed=new Set('a b strong i em u s p div span br hr table thead tbody tfoot tr td th ul ol li blockquote pre code h1 h2 h3 h4 h5 h6 center font'.split(' '));
 for(const node of [...doc.body.querySelectorAll('*')]){
  if(node.namespaceURI!=='http://www.w3.org/1999/xhtml'){node.remove();continue;}
  if(!allowed.has(node.localName)){if(['script','style','iframe','object','embed','svg','math','form','img','link','meta','base','video','audio','template','noscript'].includes(node.localName))node.remove();else node.replaceWith(...node.childNodes);continue;}
  const href=node.getAttribute('href');const colspan=node.getAttribute('colspan');const rowspan=node.getAttribute('rowspan');
  for(const attr of [...node.attributes])node.removeAttribute(attr.name);
  if(node.localName==='a'&&href&&/^(https?:|mailto:)/i.test(href.trim())){node.setAttribute('href',href.trim());node.setAttribute('target','_blank');node.setAttribute('rel','noopener noreferrer');}
  for(const [key,value] of [['colspan',colspan],['rowspan',rowspan]])if(value&&/^\d{1,2}$/.test(value))node.setAttribute(key,value);
 }
 return '<div class="email-rich">'+template.innerHTML+'</div>';
}
function inboxHTML(){
 const metadata=personalState('inbox-view'),query=mailQuery.trim().toLowerCase();
 const threads=conversations().filter(thread=>{
  if(thread.latest.deletedAt||inboxFilter==='Trash')return Boolean(thread.latest.deletedAt)&&inboxFilter==='Trash'&&(!query||thread.messages.some(m=>[m.from,m.subject,m.body].join(' ').toLowerCase().includes(query)));
  const archived=metadata[thread.key]?.latestId===thread.latest.id;
  if(inboxFilter!=='All mail'&&(inboxFilter==='Archived'? !archived : archived))return false;
  if(['Inbox','Unlinked'].includes(inboxFilter)&&thread.taskIds.length)return false;
  if(inboxFilter==='Linked'&&!thread.taskIds.length)return false;
  return !query||thread.messages.some(m=>[m.from,m.subject,m.body].join(' ').toLowerCase().includes(query));
 });
 const thread=mailReading?threads.find(item=>item.messages.some(m=>m.id===selectedEmail)):null;
 const e=thread?.latest;
 const tasks=state.tasks.filter(t=>thread?.taskIds.includes(t.id));
 const reviewTasks=thread?emailUpdateCandidates(thread):[];
 const cutoff=thread?cutoffCase(thread):null;
 const match=thread&&inboxFilter!=='Trash'&&!thread.taskIds.length?suggestedMailTask(thread):null;
 const toolbar=`<div class="inbox-toolbar"><button id="mail-compose" class="primary">＋ Compose</button><button id="inbox-sync" type="button">Sync</button>
  <input type="search" id="mail-search" aria-label="Search email" placeholder="Search email" value="${esc(mailQuery)}">
  <select id="mail-folder" aria-label="Mailbox folder">${options(['Inbox','All mail','Linked','Archived','Trash'],inboxFilter)}</select><button id="mail-select-mode" aria-pressed="${mailSelecting}">${mailSelecting?'Cancel':'Select'}</button>
  <span id="inbox-sync-state" class="muted" role="status"></span><small class="mail-shortcuts">J/K Navigate · T Task · R Reply · A Archive · / Search</small>
 </div>`;
 const selectedCount=threads.filter(item=>selectedThreads.has(item.key)).length;
 const list=threads.map(item=>`<div class="mail-select-row ${mailSelecting?'mail-selection-mode':''} ${selectedThreads.has(item.key)?'mail-selected':''}"><input type="checkbox" data-select-mail="${esc(item.key)}" aria-label="Select ${esc(item.latest.subject)}" ${selectedThreads.has(item.key)?'checked':''}><button class="mail-row ${item===thread?'selected':''}" data-email="${esc(item.latest.id)}">
  <small>${esc(item.latest.from.split(' <')[0].replaceAll('"',''))} <time>${esc(fmt(item.latest.date))}</time></small>
  <strong>${esc(item.latest.subject)}</strong>
  ${mailTypeLabel(item.latest)}<span class="mail-preview">${esc(String(item.latest.body||'').replace(/\s+/g,' ').trim().slice(0,150))}</span>
  ${item.taskIds.length?`<span class="mail-row-meta">${item.taskIds.length} linked</span>`:''}
 </button>${inboxFilter==='Inbox'&&!mailSelecting?`<button class="mail-quick-task" type="button" data-quick-task="${esc(item.latest.id)}" aria-label="Create task from ${esc(item.latest.subject)}" title="Create task">${controlIcon('plus')}<span>Task</span></button>`:''}</div>`).join('');
 return `<div class="${e?'inbox-toolbar-reading':''}">${toolbar}</div>${e?`<button id="mail-back">${controlIcon('back')} Back to inbox</button>`:''}${!e&&(mailSelecting||selectedCount)?`<div class="actions selection-bar mail-bulk-bar"><label><input type="checkbox" id="select-mail" ${threads.length&&threads.every(item=>selectedThreads.has(item.key))?'checked':''}> Select visible</label><span>${selectedCount} selected</span>${inboxFilter!=='Trash'?`<button id="bulk-email-archive" ${selectedCount?'':'disabled'}>${inboxFilter==='Archived'?'Unarchive':'Archive'}</button>`:''}<button id="bulk-mail-action" ${selectedCount?'':'disabled'}>${inboxFilter==='Trash'?'Restore selected':'Move selected to Trash'}</button></div>`:''}<div class="mail operator-inbox ${e?'mail-reader':'mail-index'}">
  <div class="mail-list">${list||'<p class="empty">No conversations match.</p>'}</div>
  ${e?`<section class="mail-body" data-reader="${esc(e.id)}" aria-label="Conversation"><header class="conversation-header">
   <span class="muted">${thread.messages.length} ${thread.messages.length===1?'message':'messages'}</span>
   <h2>${esc(e.subject)}</h2>
   ${mailTypeLabel(e)}
   <div class="actions reader-actions">
    <button class="primary" id="email-reply">${e.connectionId?'Reply':'Draft reply'}</button>
    ${inboxFilter==='Trash'||captureEmailId===e.id?'':'<button id="email-task">Create task</button>'}${inboxFilter!=='Trash'?'<button id="email-link">Link task</button><button id="email-archive">'+(inboxFilter==='Archived'?'Restore':'Archive')+'</button>':''}<details class="mail-more"><summary aria-label="More email actions" title="More email actions">···</summary><div class="actions">${inboxFilter==='Trash'?'':'<button id="email-link-operation">Link operation</button>'}
    ${!e.connectionId&&inboxFilter!=='Trash'?'<button id="email-edit">Edit captured email</button>':''}
    <button id="email-trash">${inboxFilter==='Trash'?'Restore':'Move to Trash'}</button>
    </div></details>
   </div>
  </header>
  ${inboxFilter!=='Trash'&&cloud.workspace&&captureEmailId!==e.id?`<details class="quick-more email-triage"><summary>✦ Review with AI</summary><small class="muted">Shares this email text with OpenAI for analysis.</small><div class="actions"><button type="button" id="triage-analyze">Analyze request</button></div><div id="triage-result" role="status"></div></details>`:''}
  ${inboxFilter!=='Trash'&&captureEmailId===e.id?composerHTML(e):''}
  ${match?`<div class="mail-suggested-match">
   <div><small>Exact reference match</small><strong>${esc([taskHeading(match),taskCustomer(match)].filter(Boolean).join(' · '))}</strong></div>
   <button type="button" id="link-suggested-task">Link task</button>
  </div>`:''}
  ${tasks.map((t,index)=>`<div class="actions"><button ${index===0?'id="open-linked"':''} data-open-linked="${esc(t.id)}">${esc(t.title)}</button><button data-unlink-task="${esc(t.id)}" aria-label="Unlink ${esc(t.title)}">Unlink</button></div>`).join('')}
  ${thread.shipmentIds.map(id=>`<span class="actions"><button data-email-operation="${esc(id)}">${esc(shipment(id)?.reference)}</button><button data-unlink-operation="${esc(id)}">Unlink operation</button></span>`).join('')}
  ${cutoff?`<div class="task-reply-callout"><span>Cutoff change · ${esc(cutoff.email.subject)}</span>${cutoffReviewButton(cutoff)}</div>`:''}
  ${inboxFilter==='Trash'?'':emailReview(e,reviewTasks)}
  ${thread.messages.map((message,index)=>`<details class="mail-message" ${(index===0||message.id===selectedEmail)?'open':''}><summary><strong>${esc(message.from)}</strong><time>${esc(fmt(message.date))}</time></summary>${emailBodyHTML(message)}${attachmentButtons(message)}</details>`).join('')}
  </section>`:''}
 </div>${!e&&state.drafts.length?`<details class="quick-more mailbox-drafts"><summary>Saved drafts · ${state.drafts.length}</summary>${state.drafts.map(d=>`<div class="panel"><strong>${esc(d.subject)}</strong><p class="muted">${esc(d.to)} · ${esc(fmt(d.date))}</p><p style="white-space:pre-wrap">${esc(d.body)}</p>${!d.emailId||state.emails.some(e=>e.id===d.emailId)?`<button data-resume-draft="${esc(d.id)}">Continue draft</button>`:''}</div>`).join('')}</details>`:''}`;
}
document.addEventListener('keydown',event=>{
 if(page!=='inbox'||$('#detail')?.open||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.repeat||event.target?.closest?.('input,textarea,select,button,[contenteditable]')||captureEmailId)return;
 const key=event.key.toLowerCase();
 const buttons=[...document.querySelectorAll('[data-email]')];
 const index=buttons.findIndex(b=>b.dataset.email===selectedEmail);
 if(key==='j'||key==='k'){const next=buttons[index<0?0:Math.max(0,Math.min(buttons.length-1,index+(key==='j'?1:-1)))];if(next){event.preventDefault();next.click();}}
 else {const target=({'r':'#email-reply','t':'#email-task','a':'#email-archive','c':'#mail-compose','/':'#mail-search','escape':'#mail-back'})[key];const button=target&&$(target);if(button){event.preventDefault();if(key==='/')button.focus();else button.click();}}
});
function bindInbox(){
 const search=$('#mail-search');
 $('#mail-compose')?.addEventListener('click',()=>draftReply(null,undefined,'',{subject:''}));
 const thread=conversations().find(item=>item.latest.id===$('[data-reader]')?.dataset.reader);
 const e=thread?.latest;
 if(thread)bindCutoffReviews($('#app'),[thread]);
 const triage=$('#triage-analyze');
 if(triage&&e)triage.onclick=async()=>{
  const result=$('#triage-result');triage.disabled=true;result.textContent='Reviewing request…';
  try{
   const {data,error}=await client.functions.invoke('inboxy-ai',{body:{action:'analyze',workspace:cloud.workspace.id,email:e.id}});
   if(error||data?.error)throw Error(data?.error||error.message);
   if(!result.isConnected)return;
   const actions=Array.isArray(data.actions)?data.actions.filter(x=>typeof x==='string'&&x.trim()).slice(0,8):[];
   const candidates=[...new Map([...emailUpdateCandidates(thread),...state.tasks.filter(t=>t.status!=='Completed'&&taskReferences(t).some(ref=>exactReferenceIn(data.reference||'',ref)))].map(t=>[t.id,t])).values()].slice(0,8);
   result.innerHTML='<p>'+esc(data.summary||'')+'</p>'+ (candidates.length?'<strong>Review existing work first</strong>'+candidates.map(t=>'<button type="button" data-triage-existing="'+esc(t.id)+'">'+esc(taskHeading(t)+' · '+t.title)+'</button>').join(''):'')+actions.map((action,i)=>'<button type="button" data-triage-action="'+i+'">＋ '+esc(action)+'</button>').join('')+'<div class="actions"><button type="button" data-triage-reply>Reply</button><button type="button" data-triage-archive>Archive</button></div>';
   result.querySelectorAll('[data-triage-existing]').forEach(b=>b.onclick=()=>taskDetail(b.dataset.triageExisting));
   result.querySelectorAll('[data-triage-action]').forEach(b=>b.onclick=()=>startEmailTask(e,actions[Number(b.dataset.triageAction)]));
   result.querySelector('[data-triage-reply]').onclick=()=>draftReply(e.id);
   result.querySelector('[data-triage-archive]').onclick=()=>{if(confirm('Archive this conversation from Inboxy?'))archiveConversations([thread.key]);};
  }catch(error){if(result.isConnected)result.textContent='Analysis unavailable: '+error.message;}finally{triage.disabled=false;}
 };
 const canLeave=()=>{const form=$('#inline-capture');return !captureEmailId||!form||confirm('Discard the unfinished task entry?');};
 if(search)search.oninput=()=>{
  if(!canLeave()){search.value=mailQuery;return;}const position=search.selectionStart;mailQuery=search.value;render();const next=$('#mail-search');next.focus();try{next.setSelectionRange(position,position);}catch{}
 };
 $('#mail-folder')?.addEventListener('change',event=>{if(!canLeave()){event.target.value=inboxFilter;return;}inboxFilter=event.target.value;selectedThreads.clear();mailReading=false;captureEmailId='';mailActionDraft=null;render();});
 $('#mail-select-mode')?.addEventListener('click',()=>{mailSelecting=!mailSelecting;selectedThreads.clear();render();});
 $('#mail-back')?.addEventListener('click',()=>{if(!canLeave())return;if(inboxFilter==='Linked'&&mailReading)inboxFilter='Inbox';mailReading=false;captureEmailId='';mailActionDraft=null;render();window.scrollTo({top:mailListScroll,behavior:'instant'});});
 document.querySelectorAll('[data-email]').forEach(button=>button.onclick=()=>{if(!canLeave())return;mailListScroll=window.scrollY;selectedEmail=button.dataset.email;mailReading=true;captureEmailId='';mailActionDraft=null;render();window.scrollTo({top:0,behavior:'instant'});});
 document.querySelectorAll('[data-quick-task]').forEach(button=>button.onclick=()=>{
  const message=state.emails.find(item=>item.id===button.dataset.quickTask);
  if(!message||!canLeave())return;
  mailListScroll=window.scrollY;selectedEmail=message.id;mailReading=true;selectedThreads.clear();
  startEmailTask(message,undefined,undefined,true);
 });
 document.querySelectorAll('[data-open-linked]').forEach(button=>button.onclick=()=>taskDetail(button.dataset.openLinked));
 document.querySelectorAll('[data-unlink-task]').forEach(button=>button.onclick=()=>{
  for(const message of thread.messages){message.taskIds=taskLinks(message).filter(id=>id!==button.dataset.unlinkTask);message.taskId=null;}
  save();render();
 });
 document.querySelectorAll('[data-email-operation]').forEach(button=>button.onclick=()=>operationDetail(button.dataset.emailOperation));
 document.querySelectorAll('[data-unlink-operation]').forEach(button=>button.onclick=()=>{
  for(const message of thread.messages)message.shipmentIds=(message.shipmentIds||[]).filter(id=>id!==button.dataset.unlinkOperation);
  save();render();
 });
 bindEmailActions(thread,thread?emailUpdateCandidates(thread):[]);
 $('#link-suggested-task')?.addEventListener('click',()=>{
  const current=conversations().find(item=>item.key===thread.key);
  const task=current&&!current.taskIds.length&&suggestedMailTask(current);
  if(!task)return toast('The matching task has changed. Reopen the email.');
  addMailLink(current.latest,task.id);
  if(inboxFilter==='Inbox')nextInboxMessage(current.key);else {mailReading=false;captureEmailId='';mailActionDraft=null;}save();render();toast('Conversation linked');
 });
 $('#email-task')?.addEventListener('click',()=>startEmailTask(e));
 $('#email-reply')?.addEventListener('click',()=>draftReply(e.id));
 $('#email-archive')?.addEventListener('click',()=>{
  archiveConversations([thread.key]);
 });
 document.querySelectorAll('[data-resume-draft]').forEach(button=>button.onclick=()=>{
  const draft=state.drafts.find(d=>d.id===button.dataset.resumeDraft);
  draftReply(draft.emailId,draft);
 });
 $('#email-link')?.addEventListener('click',()=>{
  openDialog('Link conversation',`<form id="existing-form"><label class="field">Task<select name="task">${state.tasks.map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select></label></form>`,'<button class="primary" type="submit" form="existing-form">Link task</button>');
  $('#existing-form').onsubmit=event=>{
   event.preventDefault();
   const id=new FormData(event.target).get('task');
   if(!id)return toast('Create a task first.');
   addMailLink(e,id);if(inboxFilter==='Inbox')nextInboxMessage(thread.key);else mailReading=false;save();$('#detail').close();render();
  };
 });
 showInboxSync();
}
function todayHTML(){
 const now=Date.now(),threads=conversations();
 const list=state.tasks.filter(t=>t.status!=='Completed'&&(isBoardTask(t)||t.status==='Waiting'||t.due||t.cutoff||t.followUp));
 const rows=(tasks,reason,actions)=>tasks.map(task=>`<article class="today-row" data-task="${esc(task.id)}" tabindex="0">
  <div><strong>${esc(taskHeading(task))}</strong><small>${esc([taskCustomer(task),task.owner,task.status==='Waiting'?task.waitingOn:'',task.status==='Waiting'?task.waitingFor:'',reason(task)].filter(Boolean).join(' · '))}</small></div>
  <div class="actions">${actions?actions(task):`<button data-today-assign="${esc(task.id)}">Assign</button><button data-today-snooze="${esc(task.id)}">Snooze</button><button data-today-done="${esc(task.id)}">Done</button>`}</div>
 </article>`).join('')||'<p class="muted">Nothing in this queue.</p>';
 const replies=state.tasks.filter(t=>pendingReply(t,threads));
 const followups=list.filter(t=>t.followUp&&+new Date(t.followUp)<=now&&!(t.status==='Waiting'&&replies.includes(t)))
  .sort((a,b)=>dueTime(a.followUp)-dueTime(b.followUp));
 const due=list.filter(t=>deadline(t)&&dueTime(deadline(t))<=now+86400000).sort((a,b)=>dueTime(deadline(a))-dueTime(deadline(b)));
 const cutoffReviews=threads.map(cutoffCase).filter(Boolean);
 const affected=new Map();
 for(const task of state.tasks.filter(item=>item.status!=='Completed'&&item.cutoff)){
  const approved=task.activity.find(entry=>entry.confirmedCutoff);
  if(approved?.confirmedCutoff!==task.cutoff)continue;
  for(const {item,label,date} of cutoffConflicts(task,task.cutoff)){
   if(!affected.has(item))affected.set(item,label+' '+fmt(date)+' · after cutoff '+fmt(task.cutoff));
  }
 }
 const waiting=list.filter(t=>t.status==='Waiting'&&t.followUp&&!replies.includes(t)&&!followups.includes(t));
 const unowned=list.filter(t=>!t.owner||t.owner==='Unassigned');
 const noFollow=list.filter(t=>t.status==='Waiting'&&!t.followUp);
 const unplanned=list.filter(t=>t.status!=='Waiting'&&!deadline(t)&&!t.followUp);
 const overdue=due.filter(t=>dueTime(deadline(t))<=now);
 const upcoming=due.filter(t=>!overdue.includes(t));
 const blocked=list.filter(t=>blockedBy(t,state.tasks).length);
 const inbox=inboxCount();
 const actionable=list.filter(t=>t.status!=='Waiting'&&!blocked.includes(t)&&isBoardTask(t));
 const rank=t=>overdue.includes(t)?0:upcoming.includes(t)?1:t.priority==='Urgent'?2:followups.includes(t)?3:t.priority==='High'?4:5;
 const next=actionable.sort((a,b)=>rank(a)-rank(b)||(deadline(a)?dueTime(deadline(a)):Infinity)-(deadline(b)?dueTime(deadline(b)):Infinity)).slice(0,8);
 const risks=new Map();
 for(const t of [...overdue,...upcoming.filter(t=>blocked.includes(t)||t.status==='Waiting'),...noFollow]){
  if(!t.shipmentId)continue;
  const items=risks.get(t.shipmentId)||new Set();items.add(t.id);risks.set(t.shipmentId,items);
 }
 const gaps=new Set([...overdue,...noFollow,...unowned,...unplanned,...followups,...replies,...blocked].map(t=>t.id));
 const attention=new Map();
 const flag=(task,reason,weight)=>{const item=attention.get(task.id)||{task,reasons:[],weight:0};item.reasons.push(reason);item.weight=Math.max(item.weight,weight);attention.set(task.id,item);};
 overdue.forEach(t=>flag(t,'Overdue',100));
 upcoming.filter(t=>blocked.includes(t)||t.status==='Waiting').forEach(t=>flag(t,'Deadline approaching while waiting or blocked',95));
 replies.forEach(t=>flag(t,'New customer or contact reply',85));
 followups.forEach(t=>flag(t,'Follow-up due',80));
 noFollow.forEach(t=>flag(t,'Waiting without reminder',65));
 const attentionNow=[...attention.values()].sort((a,b)=>b.weight-a.weight||(deadline(a.task)?dueTime(deadline(a.task)):Infinity)-(deadline(b.task)?dueTime(deadline(b.task)):Infinity));
 const attentionHTML=attentionNow.length?`<section class="briefing-next"><h2>Review first <small>${attentionNow.length}</small></h2>${rows(attentionNow.slice(0,8).map(x=>x.task),t=>attention.get(t.id).reasons.join(' · '),t=>`<button data-review-reply-task="${esc(t.id)}">Review</button>`)}</section>`:'';

 return `<section class="briefing-home"><div class="briefing-intro"><span class="briefing-sparkle" aria-hidden="true">✧</span><h2>What needs your attention?</h2></div><form id="home-ai-form" class="home-ai-composer"><textarea name="question" aria-label="Ask Inboxy" placeholder="Ask anything about your work..." rows="2" maxlength="1000" required></textarea><div class="home-ai-actions"><button type="button" id="home-create" aria-label="Create task" title="Create task">＋</button><button type="button" id="home-mail" aria-label="Review inbox" title="Review inbox">${controlIcon('mail')}</button><button type="submit" class="home-send" aria-label="Ask Inboxy">↑</button></div></form><div class="briefing-links"><button id="open-copilot" type="button">Plan my day</button><button id="today-open-inbox" type="button">Review inbox</button></div></section>${attentionHTML}<section class="briefing-next"><h2>Next actions</h2>${rows(next,t=>[nextAction(t),deadline(t)?fmt(deadline(t)):''].filter(Boolean).join(' · '),t=>`<button data-review-reply-task="${esc(t.id)}" aria-label="Open task">···</button>`)}</section><nav class="home-dock" aria-label="Quick actions"><button id="dock-create" title="Create task" aria-label="Create task">＋</button><button data-briefing-jump="exceptions" title="Review deadlines" aria-label="Review deadlines">${controlIcon('calendar')}</button><button id="dock-mail" title="Inbox" aria-label="Inbox">${controlIcon('mail')}</button><button id="dock-ai" title="Assistant" aria-label="Assistant">✧</button><button id="dock-more" title="More actions" aria-label="More actions">···</button></nav><div id="briefing-exceptions" class="briefing-section-title"><h2>Needs attention</h2><p>Deadlines, replies and follow-ups.</p></div><div class="today-grid">
  <section class="panel"><h2>Overdue <small>${overdue.length}</small></h2>${rows(overdue,t=>fmt(deadline(t)))}</section>
  <section class="panel"><h2>Waiting without reminder <small>${noFollow.length}</small></h2>${rows(noFollow,()=> 'Follow-up required',t=>waitingActions(t,threads))}</section>
  <section class="panel"><h2>Unassigned work <small>${unowned.length}</small></h2>${rows(unowned,()=> 'No responsible person',t=>`<button data-today-assign="${esc(t.id)}">Assign</button>`)}</section>
  <section class="panel"><h2>Unscheduled work <small>${unplanned.length}</small></h2>${rows(unplanned,()=> 'No deadline or reminder',t=>`<button data-row-dates="${esc(t.id)}" data-date-kind="deadline">Set date</button><button data-today-snooze="${esc(t.id)}">Review tomorrow</button>`)}</section>
  <section class="panel"><h2>Blocked work <small>${blocked.length}</small></h2>${rows(blocked,()=> 'Dependency pending',t=>`<button data-today-assign="${esc(t.id)}">Review task</button>`)}</section>
  ${cutoffReviews.length?`<section class="panel"><h2>Cutoff changes <small>${cutoffReviews.length}</small></h2>${cutoffReviews.map(review=>`<div class="today-row"><div><strong>${esc(review.email.subject)}</strong><small>${esc(review.targets.length===1?taskHeading(review.targets[0]):'Task match needs review')}</small></div>${cutoffReviewButton(review)}</div>`).join('')}</section>`:''}
  ${affected.size?`<section class="panel"><h2>Dates to review <small>${affected.size}</small></h2>${rows([...affected.keys()],task=>affected.get(task),task=>`<button data-row-dates="${esc(task.id)}" data-date-kind="deadline">Review dates</button>`)}</section>`:''}
  <section class="panel" data-queue-kind="replies"><h2>New replies <small>${replies.length}</small></h2>${rows(replies,t=>pendingReply(t,threads).subject,t=>`<button data-source-email="${esc(pendingReply(t,threads).id)}">Open reply</button><button data-review-reply-task="${esc(t.id)}">Review task</button>`)}</section>
  <section class="panel"><h2>Follow up <small>${followups.length}</small></h2>${rows(followups,t=>fmt(t.followUp),t=>t.status==='Waiting'?waitingActions(t,threads):`<button data-today-snooze="${esc(t.id)}">Snooze</button>`)}</section>
  <section class="panel"><h2>Due in next 24 hours <small>${upcoming.length}</small></h2>${rows(upcoming,t=>fmt(deadline(t)))}</section>
  <section class="panel"><h2>Waiting <small>${waiting.length}</small></h2>${rows(waiting,t=>t.followUp?fmt(t.followUp):'No follow-up set',t=>waitingActions(t,threads))}</section>
 </div><div class="daily-review"><section class="panel"><h2>Shipment radar <small>${risks.size}</small></h2>${[...risks].map(([id,items])=>`<div class="today-row"><div><strong>${esc(shipment(id)?.reference||id)}</strong><small>${items.size} task(s) need attention</small></div><button data-shipment="${esc(id)}">Open operation</button></div>`).join('')||'<p class="muted">No shipment risks detected by current rules.</p>'}</section><section class="panel"><h2>End-of-day review</h2><p>${gaps.size} distinct tasks need review · ${inbox} unprocessed conversations</p><small>Review outstanding exceptions before finishing. This does not verify unsynced mail.</small></section></div>`;
}
function openCopilot(initialQuestion=''){
 openDialog('Inboxy Copilot',`<section class="copilot-chat"><div id="copilot-history" aria-live="polite"><h2>How can I help with your operation?</h2><p>Ask about active tasks, follow-ups and deadlines. Selected workspace task details are shared with OpenAI.</p></div><div class="copilot-prompts">${['What should I prioritize today?','Which shipments are at risk?','Who needs a follow-up?','What might I be forgetting?'].map(q=>'<button type="button">'+esc(q)+'</button>').join('')}</div><form id="copilot-form"><textarea name="question" required maxlength="1000" rows="2" placeholder="Ask anything about your work…"></textarea><button class="primary" type="submit">Ask ↑</button></form><small>Read-only · History saved in this browser. Verify critical deadlines.</small></section>`);
 const form=$('#copilot-form'),history=$('#copilot-history');
 const memory=personalState('copilot-history');let turns=Array.isArray(memory.turns)?memory.turns.slice(-12):[];
 const clear=document.createElement('button');clear.type='button';clear.textContent='New conversation';history.before(clear);clear.onclick=()=>{if(form.querySelector('button').disabled)return;turns=[];setPersonalState('copilot-history',{turns});openCopilot();};
 for(const turn of turns){const q=document.createElement('p');q.className='copilot-question';q.textContent=turn.question;const a=document.createElement('div');a.className='copilot-answer';a.textContent=turn.answer;history.append(q,a);}
 history.scrollTop=history.scrollHeight;
 document.querySelectorAll('.copilot-prompts button').forEach(b=>b.onclick=()=>{form.elements.question.value=b.textContent;form.requestSubmit();});
 form.onsubmit=async e=>{
  e.preventDefault();const question=form.elements.question.value.trim();if(!question||form.querySelector('button').disabled)return;
  const button=form.querySelector('button');button.disabled=true;
  const q=document.createElement('p');q.className='copilot-question';q.textContent=question;history.append(q);
  const answer=document.createElement('div');answer.className='copilot-answer';answer.textContent='Reviewing your workspace…';history.append(answer);
  const active=state.tasks.filter(t=>t.status!=='Completed');
  const tasks=active.slice().sort((a,b)=>(deadline(a)?dueTime(deadline(a)):Infinity)-(deadline(b)?dueTime(deadline(b)):Infinity)).slice(0,60).map(t=>({id:t.id,title:String(t.title||'').slice(0,180),owner:t.owner,team:t.team,status:t.status,priority:t.priority,deadline:deadline(t),followUp:t.followUp,waitingFor:String(t.waitingFor||'').slice(0,180),shipment:shipment(t.shipmentId)?.reference,blocked:blockedBy(t,state.tasks).length>0}));
  try{
   const {data,error}=await client.functions.invoke('inboxy-ai',{body:{action:'copilot',workspace:cloud.workspace.id,question,snapshot:{asOf:new Date().toISOString(),totalActive:active.length,included:tasks.length,tasks,previousConversation:turns.slice(-4).map(t=>({question:t.question.slice(0,500),answer:t.answer.slice(0,1500)}))}}});
   if(error||!data?.body)throw Error(data?.error||error?.message||'No answer returned');
   answer.textContent=data.body;
   turns.push({question,answer:data.body});turns=turns.slice(-12);setPersonalState('copilot-history',{turns});
   for(const id of data.taskIds||[]){const task=tasks.find(t=>t.id===id);if(!task)continue;const link=document.createElement('button');link.type='button';link.textContent=task.title;link.onclick=()=>taskDetail(id);answer.append(link);}
   form.elements.question.value='';
  }catch(e){answer.textContent='Copilot unavailable: '+e.message;}finally{button.disabled=false;history.scrollTop=history.scrollHeight;}
 };
 if(typeof initialQuestion==='string'&&initialQuestion.trim()){form.elements.question.value=initialQuestion;form.requestSubmit();}
}
function bindToday(){
 const homeForm=$('#home-ai-form');if(homeForm)homeForm.onsubmit=e=>{e.preventDefault();openCopilot(homeForm.elements.question.value.trim());};
 for(const id of ['home-create','dock-create'])$('#'+id)?.addEventListener('click',focusComposer);
 for(const id of ['home-mail','dock-mail'])$('#'+id)?.addEventListener('click',()=>$('#today-open-inbox')?.click());
 $('#dock-ai')?.addEventListener('click',()=>openCopilot());
 $('#dock-more')?.addEventListener('click',openCommandMenu);
 $('#open-copilot')?.addEventListener('click',()=>openCopilot('What should I prioritize today?'));
 document.querySelectorAll('[data-review-reply-task]').forEach(button=>button.onclick=()=>taskDetail(button.dataset.reviewReplyTask));
 $('#today-open-inbox')?.addEventListener('click',()=>{page='inbox';inboxFilter='Inbox';mailReading=false;mailQuery='';render();});
 bindWaitingActions($('#app'));
 document.querySelectorAll('.today-grid [data-source-email]').forEach(button=>button.onclick=()=>openInboxMessage(button.dataset.sourceEmail));
 bindCutoffReviews($('#app'),conversations());
 document.querySelectorAll('.today-grid [data-row-dates]').forEach(button=>button.onclick=()=>rowDates(button));
 document.querySelectorAll('[data-today-assign]').forEach(b=>b.onclick=()=>taskDetail(b.dataset.todayAssign,'owner'));
 document.querySelectorAll('[data-today-snooze]').forEach(b=>b.onclick=()=>{
  const task=state.tasks.find(t=>t.id===b.dataset.todaySnooze);
  task.followUp=reminderValue('business');
  activity(task,'Follow-up moved to next business day');save();render();toast('Follow-up '+fmt(task.followUp));
 });
 document.querySelectorAll('[data-today-done]').forEach(b=>b.onclick=()=>{
  const task=state.tasks.find(t=>t.id===b.dataset.todayDone);
  const issue=moveTask(state.tasks,task.id,'Completed');
  if(issue)return toast(issue);
  activity(task,'Marked complete');save();render();
 });
}
function captureEmail(){openDialog('Capture an email',`<div class="notice">Plain-text .eml imports only; attachments and encoded email formats are not imported. You can also paste the message below.</div><p><input id="eml" type="file" accept=".eml,text/plain" aria-label="Import plain-text email"></p><form id="email-form" class="form-grid"><label class="field full">From<input name="from" required placeholder="Name <email@example.com>"></label><label class="field full">Subject<input name="subject" required></label><label class="field full">Email body<textarea name="body" required></textarea></label></form>`,`<button type="submit" form="email-form">Capture email</button><button class="primary" type="submit" form="email-form" value="task">Capture & create task</button>`);$('#eml').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>1000000)return toast('Use a plain-text email under 1 MB.');try{const mail=parseEmail(await file.text());const f=$('#email-form');for(const k of ['from','subject','body'])f.elements[k].value=mail[k];toast('Email loaded — review and capture');}catch(err){toast(err.message);}};$('#email-form').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));if(!data.subject.trim()||!data.body.trim())return;const email={...data,id:uid(),date:new Date().toISOString(),taskId:null};state.emails.unshift(email);selectedEmail=email.id;save();$('#detail').close();if(e.submitter?.value==='task'){inboxFilter='Inbox';mailReading=true;mailListScroll=window.scrollY;startEmailTask(email,undefined,undefined,true);return;}render();toast('Email captured');};}
function linkEmail(taskId){openDialog('Link conversation',`<form id="link-form" class="form-grid"><label class="field full">Captured email<select name="email">${state.emails.filter(e=>!e.deletedAt&&!taskLinks(e).includes(taskId)).map(e=>`<option value="${e.id}">${esc(e.subject)}</option>`).join('')}</select></label></form>`,`<button type="submit" form="link-form" class="primary">Link email</button>`);$('#link-form').onsubmit=e=>{e.preventDefault();const email=state.emails.find(x=>x.id===new FormData(e.target).get('email'));if(!email)return toast('Capture an email first.');addMailLink(email,taskId);save();taskDetail(taskId);};}

function taskCustomerUpdate(task,children,threads){
 const linked=threads.filter(thread=>!thread.latest.deletedAt);
 const status=({'Up next':'Up next','In progress':'In progress','Waiting':'Awaiting next step','Ready to bill':'Work in progress','Completed':'Completed'})[task.status]||'In progress';
 const reference=task.customerReference||task.publicTitle||taskHeading(task);
 openDialog('Customer update',`<form id="customer-update-form" class="form-grid customer-update-form">
  ${linked.length?`<label class="field full">Send through<select name="email"><option value="" ${linked.length>1?'selected':''}>New email · open in your email app</option>${linked.map(thread=>`<option value="${esc(thread.latest.id)}" ${linked.length===1?'selected':''}>Reply · ${esc(thread.latest.subject||'(No subject)')}</option>`).join('')}</select></label>`:''}
  <label class="field full">Status to share<input name="status" maxlength="180" required value="${esc(status)}"></label>
  ${children.length?`<fieldset class="full"><legend>Checklist steps to share</legend>${children.map((step,i)=>`<label class="check-row"><input type="checkbox" name="step" value="${i}"><span>${esc(step.publicTitle||step.title)} <small>${step.status==='Completed'?'Complete':'Pending'}</small></span></label>`).join('')}</fieldset>`:''}
  <label class="field full">Customer note <small>Optional</small><textarea name="note" rows="3" maxlength="2000" placeholder="Add details you want the customer to see"></textarea></label>
 </form>`,`<button type="button" id="back-to-task">Back to task</button><button class="primary" type="submit" form="customer-update-form">Review email</button>`);
 $('#back-to-task').onclick=()=>taskDetail(task.id);
 $('#customer-update-form').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData(event.target),statusText=data.get('status').trim();
  if(!statusText)return toast('Enter a status to share.');
  const selected=data.getAll('step').map(index=>children[Number(index)]).filter(Boolean);
  const stepLines=selected.map(step=>'• '+(step.publicTitle||step.title)+' — '+(step.status==='Completed'?'Complete':'Pending'));
  const body=['Hi,','Here’s the latest update for '+reference+'.','Status: '+statusText,stepLines.join('\n'),data.get('note').trim(),'Thank you.'].filter(Boolean).join('\n\n');
  draftReply(data.get('email')||null,undefined,body,{taskUpdateId:task.id,subject:'Update · '+reference});
 };
}
function emailRecipient(email){
 const address=email?.replyTo||email?.from||'';
 return address.match(/<([^>]+)>/)?.[1]||address;
}
function draftReply(emailId,draft,prefill,config={}){
 const email=state.emails.find(item=>item.id===emailId);
 const taskUpdateId=draft?.taskUpdateId||config.taskUpdateId;
 if(email?.connectionId&&cloud.workspace)return connectedReply(email,draft,prefill,taskUpdateId,draft?.followUpTaskId||config.followUpTaskId);
 const subject=draft?.subject||(email?(/^re:/i.test(email.subject)?email.subject:'Re: '+email.subject):config.subject);
 openDialog(taskUpdateId?'Review customer update':email?'Draft a reply':'Compose email',
  `<form id="reply-form" class="form-grid"><label class="field full">To<input name="to" type="email" required value="${esc(draft?.to||emailRecipient(email))}"></label><label class="field full">Subject<input name="subject" required value="${esc(subject)}"></label><label class="field full">Message<textarea name="body" rows="10" required>${esc(draft?.body??prefill)}</textarea></label></form>`,
  `<button type="submit" form="reply-form">Save draft</button><button id="open-mail" type="button" class="primary">Open in email app</button>`);
 const form=$('#reply-form');
 const read=()=>Object.fromEntries(new FormData(form));
 $('#open-mail').onclick=()=>{
  if(!form.reportValidity())return;
  const data=read();
  location.href=`mailto:${encodeURIComponent(data.to)}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(data.body)}`;
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const entry={...read(),date:new Date().toISOString()};
  if(draft)Object.assign(draft,entry);
  else state.drafts.unshift({...entry,id:uid(),emailId,taskUpdateId});
  save();$('#detail').close();render();toast('Draft saved locally — not sent');
 };
}
function operationsHTML(){return `<div class="operation-overview"><span>${state.shipments.length} shipments</span><span>${state.tasks.filter(t=>t.shipmentId&&t.status!=='Completed').length} open actions</span></div><div id="operation-results">${shipmentsHTML()}</div>`;}
function shipmentSchedule(shipment){
 const dates=[['ETD',shipment.etd],['ETA',shipment.eta]].filter(([,value])=>value);
 return dates.length?`<dl class="shipment-schedule">${dates.map(([label,value])=>`<div><dt>${label}</dt><dd><time datetime="${esc(value)}">${esc(fmt(value))}</time></dd></div>`).join('')}</dl>`:'';
}
const shipmentModes=['Air','Ocean','Ground'];
const shipmentDirections=['Import','Export','Domestic'];
function shipmentBookingFields(shipment){
 const fields={
  Air:[['awb','AWB number'],['service','Flight number'],['carrier','Carrier']],
  Ocean:[['bookingReference','Booking number'],['service','Vessel / voyage'],['carrier','Carrier'],['pol','POL · port of loading'],['pod','POD · port of discharge'],['serviceType','Service type'],...(shipment.serviceType==='FCL'?[['container','Container number'],['seal','Seal number']]:[])],
  Ground:[['bookingReference','Transport reference'],['carrier','Carrier'],['pickup','Pickup location'],['delivery','Delivery location']],
 };
 return fields[shipment.mode]||[['bookingReference','Booking reference'],['carrier','Carrier'],['service','Vessel / voyage or flight'],['container','Container / equipment']];
}
function shipmentBooking(shipment){
 const details=[['Mode',shipment.mode],['Direction',shipment.direction],...shipmentBookingFields(shipment).map(([key,label])=>[label,shipment[key]])].filter(([,value])=>value);
 return details.length?`<dl class="shipment-booking">${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:'';
}
function shipmentBookingEditor(shipment){
 const fields=new Map(['',...shipmentModes].flatMap(mode=>shipmentBookingFields({mode,serviceType:'FCL'})));
 return `<label class="field">Mode<select name="mode">${options(['',...shipmentModes],shipment.mode||'')}</select></label>
 <label class="field">Direction<select name="direction">${options(['',...shipmentDirections],shipment.direction||'')}</select></label>
 <fieldset class="shipment-booking-fields full"><legend>Booking details</legend>
 ${[...fields].map(([key,label])=>`<label class="field" data-booking-field="${key}"><span>${label}</span>${key==='serviceType'?`<select name="${key}">${options(['','FCL','LCL'],shipment[key]||'')}</select>`:`<input name="${key}" value="${esc(shipment[key])}">`}</label>`).join('')}
 <label class="field">ETD · estimated departure<input name="etd" type="date" value="${esc(shipment.etd)}"></label>
 <label class="field">ETA · estimated arrival<input name="eta" type="date" value="${esc(shipment.eta)}"></label>
 </fieldset>`;
}
function bindShipmentBooking(form){
 const update=()=>{
  const visible=new Map(shipmentBookingFields({mode:form.elements.mode.value,serviceType:form.elements.serviceType.value}));
  for(const field of form.querySelectorAll('[data-booking-field]')){
   const label=visible.get(field.dataset.bookingField);
   field.hidden=!label;
   if(label)field.querySelector('span').textContent=label;
  }
 };
 form.elements.mode.onchange=update;
 form.elements.serviceType.onchange=update;
 update();
}
function shipmentsHTML(){const matches=state.shipments.filter(s=>[s.reference,s.customer,s.route,s.container,s.bookingReference,s.carrier,s.service,s.awb,s.pol,s.pod,s.seal,s.pickup,s.delivery,s.mode,s.direction,state.clients.find(c=>c.id===s.clientId)?.name].join(' ').toLowerCase().includes(query.trim().toLowerCase()));if(!matches.length)return '<section class="panel"><h2>No shipments found</h2><p class="muted">Create a shipment or change your search.</p></section>';return `<div class="shipment-grid">${matches.map(s=>{const tasks=state.tasks.filter(t=>t.shipmentId===s.id),done=tasks.filter(t=>t.status==='Completed').length;return `<section class="panel"><span class="eyebrow">${esc(s.reference)}</span><h2>${esc(s.customer)}</h2><p class="muted">${[s.mode,s.direction,s.route||[s.pol||s.pickup,s.pod||s.delivery].filter(Boolean).join(' → '),s.mode==='Air'?s.awb:s.bookingReference||s.container].filter(Boolean).map(esc).join(' · ')}</p>${shipmentSchedule(s)}<span class="badge">${esc(s.publicStatus)}</span><div class="progress"><i style="width:${tasks.length?done/tasks.length*100:0}%"></i></div><p class="muted">${done} of ${tasks.length} tasks complete · ${tasks.filter(t=>blockedBy(t,state.tasks).length).length} blocked</p><div class="actions"><button data-shipment="${s.id}">View work</button><button data-customer="${s.id}">Customer update ↗</button><button data-edit-shipment="${s.id}" aria-label="Edit ${esc(s.reference)}">Edit</button></div></section>`;}).join('')}</div>`;}
const pastedShipmentFields={
 reference:'reference','our reference':'reference','shipment reference':'reference',customer:'customer',route:'route',
 awb:'awb','awb number':'awb','air waybill':'awb',flight:'service','flight number':'service',carrier:'carrier',airline:'carrier',
 booking:'bookingReference','booking number':'bookingReference','booking reference':'bookingReference',
 vessel:'service',voyage:'service','vessel voyage':'service',pol:'pol','port of loading':'pol',pod:'pod','port of discharge':'pod',
 'service type':'serviceType',container:'container','container number':'container',cntr:'container',seal:'seal','seal number':'seal',
 pickup:'pickup',delivery:'delivery',etd:'etd',eta:'eta',mode:'mode',direction:'direction'
};
function applyShipmentPaste(form){
 const values=new Map();
 for(const line of form.elements.bookingText.value.split(/\r?\n/)){
  const match=line.match(/^\s*([^:\t]+)[:\t]\s*(.+?)\s*$/);
  if(!match)continue;
  const label=match[1].toLowerCase().replace(/[.#/]+/g,' ').trim().replace(/\s+/g,' ');
  const key=Object.hasOwn(pastedShipmentFields,label)?pastedShipmentFields[label]:null;
  if(!key)continue;
  const value=match[2];
  if(key==='service'&&label==='voyage'&&values.has(key))values.set(key,values.get(key)+' / '+value);
  else values.set(key,value);
 }
 if(!values.has('mode')){
  if(values.has('awb'))values.set('mode','Air');
  else if(values.has('pol')||values.has('pod')||values.has('serviceType'))values.set('mode','Ocean');
  else if(values.has('pickup')||values.has('delivery'))values.set('mode','Ground');
 }
 let filled=0;
 for(const [key,value] of values){
  const field=form.elements[key];
  if(field.value)continue;
  if(field.type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))continue;
  const choice=field.tagName==='SELECT'?[...field.options].find(option=>option.value.toLowerCase()===value.toLowerCase()):null;
  if(field.tagName==='SELECT'&&!choice)continue;
  field.value=choice?.value||value;
  if(field.value)filled++;
 }
 form.elements.mode.onchange();
 $('#shipment-paste-status').textContent=filled?`Filled ${filled} fields. Review them before saving.`:'No empty fields matched. Use labeled lines and YYYY-MM-DD dates.';
}
function shipmentTaskTitles(text){
 return [...new Map(text.split(/\r?\n/).map(line=>line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'').trim())
  .filter(Boolean).map(title=>[title.toLowerCase(),title])).values()];
}
function shipmentEditor(id,clientId='',focusTasks=false){const s=shipment(id)||{reference:'',customer:'',route:'',container:'',clientId,publicStatus:'Request received',publicUpdate:'',nextUpdate:''};openDialog(id?'Edit shipment':'New shipment',`<form id="shipment-form" class="form-grid"><details class="quick-more full" ${!id&&!focusTasks?'open':''}><summary>Paste booking details</summary>
 <label class="field">Booking text<textarea name="bookingText" rows="4" placeholder="AWB: 123-45678901&#10;Flight: AA 939&#10;Route: MIA → UIO&#10;ETD: 2027-01-05"></textarea></label>
 <button type="button" id="apply-shipment-paste">Fill empty fields</button><p id="shipment-paste-status" class="muted" role="status"></p>
 </details><label class="field">Client<select name="clientId">${clientOptions(s.clientId)}</select></label>${[['reference','Reference'],['customer','Customer'],['route','Route'],['publicStatus','Customer-facing status']].map(([k,l])=>`<label class="field">${l}<input name="${k}" value="${esc(s[k])}" ${['reference','publicStatus'].includes(k)?'required':''}></label>`).join('')}${shipmentBookingEditor(s)}<details class="quick-more full" ${focusTasks?'open':''}><summary>Add tasks in bulk</summary>
 <label class="field">Task template<select id="shipment-task-template">${options(['',...Object.keys(visibleTemplates())],'')}</select></label><button type="button" id="insert-shipment-template">Add template tasks</button>
 <label class="field">One task per line<textarea name="shipmentTasks" rows="4" placeholder="Confirm warehouse tally&#10;Submit 214&#10;Book delivery"></textarea></label>
 <label class="field">Task group<select name="shipmentTaskGroup">${options(TEAMS,TEAMS[0])}</select></label>
 <label class="field">Task assignee<select name="shipmentTaskOwner">${options(USERS,'Unassigned')}</select></label>
 </details><label class="field">Next customer update<input name="nextUpdate" type="datetime-local" value="${esc(s.nextUpdate)}"></label><label class="field full">Customer-facing update<textarea name="publicUpdate">${esc(s.publicUpdate)}</textarea></label></form>`,`${id?'<button id="delete-operation" class="danger">Delete shipment</button>':''}<button class="primary" form="shipment-form" type="submit">Save shipment</button>`);$('#delete-operation')?.addEventListener('click',()=>{
 if(!confirm('Delete this shipment? Its tasks and emails will remain in the workspace.'))return;
 for(const t of state.tasks.filter(t=>t.shipmentId===id)){t.customer=taskCustomer(t);t.shipmentId='';t.ourReference||=s.reference;activity(t,'Operation removed');}
 for(const mail of state.emails)mail.shipmentIds=(mail.shipmentIds||[]).filter(key=>key!==id);
 state.shipments=state.shipments.filter(x=>x.id!==id);if(operationFilter===id)operationFilter='';save();$('#detail').close();render();
});const form=$('#shipment-form');
 bindShipmentBooking(form);
 $('#apply-shipment-paste').onclick=()=>applyShipmentPaste(form);
 $('#insert-shipment-template').onclick=()=>{
  const name=$('#shipment-task-template').value;
  const steps=visibleTemplates()[name];
  if(!steps?.length)return toast('Choose a task template first.');
  const field=form.elements.shipmentTasks;
  field.value=shipmentTaskTitles([field.value,...steps].join('\n')).join('\n');
  field.focus();
 };
 if(focusTasks)form.elements.shipmentTasks.focus();
 form.onsubmit=e=>{e.preventDefault();const {bookingText,shipmentTasks,shipmentTaskGroup,shipmentTaskOwner,...data}=Object.fromEntries(new FormData(e.target));const titles=shipmentTaskTitles(shipmentTasks);if(titles.some(title=>title.length>180))return toast('Keep each task title under 181 characters.');data.customer=state.clients.find(c=>c.id===data.clientId)?.name||data.customer.trim();if(!data.reference.trim()||!data.customer)return toast('Enter a reference and choose or enter a customer.');Object.keys(data).forEach(k=>data[k]=data[k].trim());if(state.shipments.some(x=>x.id!==id&&x.reference.toLowerCase()===data.reference.toLowerCase()))return toast('That shipment reference already exists.');const record=id?s:{id:uid()};Object.assign(record,data);
 if(!id)state.shipments.push(record);
 const existing=new Set(state.tasks.filter(task=>task.shipmentId===record.id&&!task.parentId&&task.status!=='Completed').map(task=>task.title.toLowerCase()));
 const added=titles.filter(title=>!existing.has(title.toLowerCase())).map(title=>newTaskRecord({
  title,shipmentId:record.id,clientId:record.clientId,customer:record.customer,team:shipmentTaskGroup,owner:shipmentTaskOwner
 }));
 for(const task of added){state.tasks.push(task);recordTaskRouting(task,'Unassigned',task.team);}
 save();$('#detail').close();render();
 if(focusTasks)operationDetail(record.id);
 toast(added.length?`Shipment saved · ${added.length} added`:'Shipment saved');};}
function publicHTML(snapshot){return `<div class="public-preview"><div class="eyebrow">N10 LOGISTICS · SHIPMENT UPDATE</div><h2>${esc(snapshot.reference)}</h2><p class="muted">${esc(snapshot.customer)}</p><h3>${esc(snapshot.status)}</h3><p>${esc(snapshot.update||'An update will be provided shortly.')}</p>${snapshot.milestones.map(m=>`<div class="milestone"><span>${esc(m.title)}</span><strong>${esc(m.status)}</strong></div>`).join('')}<p class="muted">Next update: ${esc(fmt(snapshot.nextUpdate))}</p><small class="muted">Snapshot generated ${esc(fmt(new Date().toISOString()))}. This is not live tracking.</small></div>`;}
function customerView(id){const s=shipment(id),snap=customerSnapshot(s,state.tasks);openDialog('Customer update preview',`<div class="notice" style="margin-bottom:18px">Only the approved fields below are exported. Internal notes, assignees, rates, email bodies, and private tasks are excluded. This version exports a snapshot; secure live links are not available yet.</div>${publicHTML(snap)}`,`<button id="edit-public">Edit update</button><button id="copy-public">Copy update</button><button id="export-public" class="primary">Download customer update</button>`);$('#edit-public').onclick=()=>shipmentEditor(id);$('#copy-public').onclick=async()=>{const text=[snap.reference+' — '+snap.customer,snap.status,snap.update,...snap.milestones.map(m=>m.title+': '+m.status),'Next update: '+fmt(snap.nextUpdate)].join('\n\n');try{await navigator.clipboard.writeText(text);toast('Customer update copied');}catch{toast('Clipboard unavailable. Download the update instead.');}};$('#export-public').onclick=()=>download(`${s.reference.replace(/[^a-z0-9_-]/gi,'-')}-update.html`,`<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Shipment update</title><style>body{font:15px/1.7 system-ui;color:#244439;max-width:650px;margin:60px auto;padding:24px}h2{font-size:30px}.milestone{display:flex;justify-content:space-between;border-bottom:1px solid #dde5dd;padding:14px 0}.muted{color:#657768}.eyebrow{font-size:12px;letter-spacing:2px}</style>${publicHTML(snap)}</html>`,'text/html');}
function workloadHTML(){const active=state.tasks.filter(t=>isBoardTask(t)&&t.status!=='Completed');return `<div class="notice">Workload reflects this workspace. Team queues filter work; account access is managed separately.</div><div class="shipment-grid" style="margin-top:20px">${TEAMS.map(tm=>{const list=active.filter(t=>t.team===tm);return `<section class="panel"><div class="eyebrow">${esc(tm)}</div><h2>${list.length} open tasks</h2>${USERS.filter(u=>list.some(t=>t.owner===u)).map(u=>`<div class="loadbar"><strong>${esc(u)}</strong><div class="progress"><i style="width:${Math.min(100,list.filter(t=>t.owner===u).length/Math.max(1,...USERS.map(x=>active.filter(t=>t.owner===x).length))*100)}%"></i></div><span>${list.filter(t=>t.owner===u).length} tasks</span></div>`).join('')}<p class="muted">${list.filter(t=>dueTime(deadline(t))<Date.now()).length} overdue · ${list.filter(t=>blockedBy(t,state.tasks).length).length} blocked</p><button data-queue="${esc(tm)}">Open ${esc(tm)} queue →</button></section>`;}).join('')}</div>`;}
function settingsHTML(){
 const sections=['Templates','Connections','AI','Data'];
 return `<div class="segments settings-nav" aria-label="Settings sections">${sections.map(section=>`<button data-settings-tab="${section}" class="${settingsTab===section?'active':''}" aria-pressed="${settingsTab===section}">${section}</button>`).join('')}</div>
 ${settingsTab==='Templates'?'<section class="panel template-settings" id="template-settings"></section>':
 settingsTab==='Connections'?`<div class="panel"><h2>Mailbox connections</h2><div id="mail-integrations"></div></div>`:settingsTab==='AI'?`<section class="panel"><h2>Inboxy intelligence</h2><p>AI analysis and drafting are on demand. No messages are sent automatically.</p><button id="check-ai">Check connection</button><p id="ai-settings-status" role="status"></p></section>`:`<div class="panel"><h2>Your workspace data</h2><p class="muted">Frontend release 0.1.9 · 2026-12-15</p><p class="muted">${cloud.workspace?'Changes are saved to Supabase and shared with workspace members. Export a backup whenever you need a copy.':'Changes stay in this browser. Sign in to use a shared workspace.'}</p><div class="actions"><button id="export-data">Export workspace backup</button><button id="import-data">Restore backup</button><input id="backup-file" type="file" accept="application/json,.json" hidden>${cloud.workspace?'':'<button id="reset-data" class="danger">Reset sample workspace</button>'}</div></div>`}`;
}

function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function personalAlerts(){
 const owner=myOwner();if(!owner)return [];
 const now=Date.now(),threads=conversations(),alerts=[];
 const personId=state.people.find(person=>person.name===owner)?.id;
 if(personId)for(const task of state.tasks)for(const entry of task.activity){
  if(entry.recipientIds?.includes(personId))alerts.push({id:entry.eventId,task,label:entry.notice,weight:85,date:entry.date,actor:entry.actor});
 }
 for(const t of state.tasks.filter(t=>t.owner===owner&&t.status!=='Completed')){
  const add=(kind,key,label,weight)=>alerts.push({id:JSON.stringify([t.id,kind,key]),task:t,label,weight});
  const reply=pendingReply(t,threads);
  if(reply)add('reply',reply.id,'New reply',90);
  if(deadline(t)&&dueTime(deadline(t))<=now+86400000)add('deadline',deadline(t),dueTime(deadline(t))<=now?'Overdue':'Due within 24 hours',dueTime(deadline(t))<=now?100:70);
  if(t.followUp&&+new Date(t.followUp)<=now)add('followup',t.followUp,'Follow-up due',80);
  if(t.status==='Waiting'&&!t.followUp)add('waiting',t.waitingSince||t.createdAt,'Waiting without reminder',60);
 }
 return alerts.sort((a,b)=>b.weight-a.weight||(b.date||'').localeCompare(a.date||''));
}
function notificationButton(){
 const alerts=personalAlerts(),seen=new Set(personalState('alert-read').ids||[]),count=alerts.filter(a=>!seen.has(a.id)).length;
 return `<button id="notifications" type="button" aria-label="Notifications (${count} unread)" title="Notifications">${controlIcon('bell')}${count?'<small>'+Math.min(count,99)+'</small>':''}</button>`;
}
function openNotifications(){
 const alerts=personalAlerts(),seen=new Set(personalState('alert-read').ids||[]);
 openDialog('Notifications',`<p class="muted">Your active tasks · reminders and replies</p>${alerts.map((a,i)=>`<div class="today-row"><div><strong>${esc(taskHeading(a.task))}</strong><small>${seen.has(a.id)?'':'New · '}${esc(a.label)}${a.actor?' · '+esc(a.actor):''}</small></div><button data-alert-index="${i}">Review</button></div>`).join('')||'<p>No current alerts for your assigned tasks.</p>'}`,alerts.length?'<button id="read-alerts">Mark all read</button>':'');
 const mark=items=>{items.forEach(a=>seen.add(a.id));setPersonalState('alert-read',{ids:[...seen].slice(-2000)});};
 document.querySelectorAll('[data-alert-index]').forEach(b=>b.onclick=()=>{const a=alerts[Number(b.dataset.alertIndex)];mark([a]);render();taskDetail(a.task.id);});
 $('#read-alerts')?.addEventListener('click',()=>{mark(alerts);render();openNotifications();});
}
function bindPage(){$('#notifications')?.addEventListener('click',()=>{if(allowNavigation())openNotifications();});document.querySelectorAll("[data-briefing-jump]").forEach(b=>b.onclick=()=>$("#briefing-exceptions")?.scrollIntoView({behavior:"smooth"}));$('#sidebar-new-task')?.addEventListener('click',()=>{if(allowNavigation())focusComposer();});$('#sidebar-copilot')?.addEventListener('click',()=>{if(allowNavigation())openCopilot();});$('#check-ai')?.addEventListener('click',async()=>{const status=$('#ai-settings-status');status.textContent='Checking…';try{const {data,error}=await client.functions.invoke('inboxy-ai',{body:{action:'status',workspace:cloud.workspace?.id}});if(error||!data?.configured)throw Error('Not configured or unavailable');status.textContent='Backend key configured. Analyze an email to test model access.';}catch(e){status.textContent=e.message;}});$('#quick-actions')?.addEventListener('click',()=>{if(allowNavigation())openCommandMenu();});if(page==='inbox')bindInbox();if(page==='today')bindToday();if(page==='inbox'&&$('#inline-capture'))bindComposer(state.emails.find(email=>email.id===captureEmailId));if(page==='settings')bindSettings();$('#email-connections')?.addEventListener('click',()=>{settingsTab='Connections';page='settings';render();});document.querySelectorAll('[data-shipment]').forEach(b=>b.onclick=()=>operationDetail(b.dataset.shipment));document.querySelectorAll('[data-customer]').forEach(b=>b.onclick=()=>customerView(b.dataset.customer));document.querySelectorAll('[data-edit-shipment]').forEach(b=>b.onclick=()=>shipmentEditor(b.dataset.editShipment));document.querySelectorAll('[data-queue]').forEach(b=>b.onclick=()=>{page='workspace';team=b.dataset.queue;attention=false;render();});$('#export-data')?.addEventListener('click',()=>download('inboxy-backup.json',JSON.stringify(state,null,2),'application/json'));$('#import-data')?.addEventListener('click',()=>$('#backup-file').click());$('#backup-file')?.addEventListener('change',async ev=>{const file=ev.target.files[0];if(!file)return;if(file.size>5000000)return toast('Backup must be under 5 MB.');try{const data=JSON.parse(await file.text());validateBackup(data);if(!confirm('Replace this workspace with this backup? Export your current data first if needed.'))return;state=migrateWorkspace(data);syncDirectory();save();render();toast('Backup restored');}catch{toast('Invalid backup. Current workspace was kept.');}});$('#reset-data')?.addEventListener('click',()=>{if(!confirm('Replace all local changes with sample data? Export a backup first if needed.'))return;state=migrateWorkspace(seed());syncDirectory();save();render();toast('Sample workspace restored');});}
function validateBackup(data){if(data.groups&&(!Array.isArray(data.groups)||!data.groups.length||data.groups.some(g=>typeof g.id!=='string'||typeof g.name!=='string'||!g.name.trim()||typeof g.description!=='string'||!Array.isArray(g.members)||g.members.some(m=>typeof m!=='string'))||new Set(data.groups.map(g=>g.name.toLowerCase())).size!==data.groups.length))throw Error();if(data.people&&(!Array.isArray(data.people)||data.people.some(p=>typeof p.id!=='string'||typeof p.name!=='string'||typeof p.email!=='string'||!['Admin','Member'].includes(p.role))||new Set(data.people.map(p=>p.name.toLowerCase())).size!==data.people.length))throw Error();if(data.version!==1||!['tasks','shipments','emails','drafts'].every(k=>Array.isArray(data[k])))throw Error();const ids=new Set();for(const x of [...data.tasks,...data.shipments,...data.emails,...data.drafts]){if(typeof x.id!=='string'||!/^[a-zA-Z0-9-]+$/.test(x.id)||ids.has(x.id))throw Error();ids.add(x.id);}const tasks=new Set(data.tasks.map(t=>t.id)),ships=new Set(data.shipments.map(s=>s.id));for(const t of data.tasks){if(!['title','description','nextAction','owner','team','status','priority','due','followUp'].every(k=>typeof t[k]==='string')||!(data.groups?.map(g=>g.name)||DEFAULT_TEAMS).includes(t.team)||!STATUSES.includes(t.status)||!['Unassigned',...(data.people?.map(p=>p.name)||DEFAULT_USERS)].includes(t.owner)||!['Urgent','High','Normal','Low'].includes(t.priority)||!Array.isArray(t.notes)||!Array.isArray(t.activity)||!Array.isArray(t.dependencies)||t.dependencies.some(id=>!tasks.has(id))||(t.parentId&&!tasks.has(t.parentId))||(t.shipmentId&&!ships.has(t.shipmentId)))throw Error();}for(const t of data.tasks){let p=t.parentId;const seen=new Set([t.id]);while(p){if(seen.has(p))throw Error();seen.add(p);p=data.tasks.find(x=>x.id===p)?.parentId;}const walk=(id,path)=>{if(path.has(id))throw Error();const next=new Set([...path,id]);data.tasks.find(x=>x.id===id).dependencies.forEach(d=>walk(d,next));};walk(t.id,new Set());}for(const s of data.shipments)if(!['reference','customer','route','container','publicStatus','publicUpdate','nextUpdate'].every(k=>typeof s[k]==='string'))throw Error();for(const e of data.emails)if(!['from','subject','body','date'].every(k=>typeof e[k]==='string')||(e.taskId&&!tasks.has(e.taskId)))throw Error();}
let appReady=false;startCloud(loadCloudState,()=>{appReady=true;render();});setInterval(()=>{if(appReady&&!$('#detail').open&&(page==='workspace'&&document.activeElement?.tagName!=='INPUT'||page==='today'&&document.activeElement===document.body))render();},60000);

function focusHTML(list){const active=list.filter(t=>t.status!=='Completed'),first=active[0],rest=active.slice(1);return `<div class="focus-layout"><section class="action-stream"><div class="section-kicker"><span>01 / THE NEXT MOVE</span><span>Ranked by operational impact</span></div>${first?`<article class="spotlight" data-task="${first.id}" role="button" tabindex="0"><div class="spotlight-top"><span class="live-pill">PRIORITY ${esc(first.priority.toUpperCase())}</span><span>${esc(shipment(first.shipmentId)?.reference||'GENERAL REQUEST')}</span></div><h2>${esc(taskHeading(first))}</h2><p>${esc(first.nextAction||'Set the next action to move this forward.')}</p><div class="spotlight-footer"><span class="avatar">${esc(initials(first.owner))}</span><span>${esc(first.owner)}<small>${esc(first.team)}</small></span><span class="spotlight-reason">${esc(priority(first,state.tasks).reasons.slice(0,2).join(' · '))}</span><span class="arrow-disc">↗</span></div></article>`:'<div class="panel"><h2>A clear runway.</h2><p class="muted">No open work in this view.</p></div>'}<div class="section-kicker next-kicker"><span>02 / ON YOUR RADAR</span><span>${rest.length} open actions</span></div><div class="radar-list">${rest.map((t,i)=>`<button class="radar-row" data-task="${t.id}"><span class="radar-number">${String(i+2).padStart(2,'0')}</span><span class="radar-main"><strong>${esc(taskHeading(t))}</strong><small>${esc(shipment(t.shipmentId)?.reference||'General request')} <i>·</i> ${esc(t.team)} <i>·</i> ${esc(t.owner)}</small></span><span class="radar-status">${blockedBy(t,state.tasks).length?'Blocked':esc(t.status)}</span><span class="radar-arrow">↗</span></button>`).join('')}</div></section><aside class="team-orbit"><div class="section-kicker"><span>YOUR SPACES</span>${canManageTeam()?'<button id="manage-spaces">Manage ↗</button>':''}</div>${state.groups.map((g,i)=>{const ts=state.tasks.filter(t=>t.team===g.name&&t.status!=='Completed');return `<button class="space-lane" data-queue="${esc(g.name)}"><span class="space-id">${String(i+1).padStart(2,'0')}</span><span class="space-main"><strong>${esc(g.name)}</strong><small>${g.members.length} ${g.members.length===1?'person':'people'} · ${ts.filter(t=>blockedBy(t,state.tasks).length).length} blocked</small></span><span class="space-total">${ts.length}</span></button>`;}).join('')}<div class="handoff-note"><span>↳</span><h3>Nothing falls between teams.</h3><p>Link the next action to its owner. Dependencies keep handoffs visible until the work is done.</p>${canManageTeam()?'<button id="focus-new-group">Create a group +</button>':''}</div></aside></div>`;}
function teamWorkloadHTML(){
 const now=Date.now(),active=state.tasks.filter(t=>t.status!=='Completed'&&isBoardTask(t));
 const groups=[...new Set([...state.groups.map(g=>g.name),...active.map(t=>t.team)])];
 const summary=items=>({open:items.length,late:items.filter(t=>deadline(t)&&dueTime(deadline(t))<=now).length,waiting:items.filter(t=>t.status==='Waiting').length,unassigned:items.filter(t=>!t.owner||t.owner==='Unassigned').length});
 const cells=items=>{const x=summary(items);return [x.open,x.late,x.waiting,x.unassigned].map(n=>'<td>'+n+'</td>').join('');};
 return `<section class="panel team-workload"><h2>Team workload</h2><p class="muted">Open actions, excluding completed work and checklist steps without independent ownership.</p><div style="overflow-x:auto"><table><thead><tr><th>Group</th><th>Open</th><th>Overdue</th><th>Waiting</th><th>Unassigned</th></tr></thead><tbody>${groups.map(g=>`<tr><td><button data-queue="${esc(g)}">${esc(g||'No group')}</button></td>${cells(active.filter(t=>t.team===g))}</tr>`).join('')}</tbody></table></div><details class="quick-more"><summary>Workload by person</summary><div style="overflow-x:auto"><table><thead><tr><th>Member</th><th>Open</th><th>Overdue</th><th>Waiting</th><th>Unassigned</th></tr></thead><tbody>${[...new Set([...state.people.map(p=>p.name),...active.map(t=>t.owner||'Unassigned')])].map(n=>`<tr><td>${esc(n)}</td>${cells(active.filter(t=>(t.owner||'Unassigned')===n))}</tr>`).join('')}</tbody></table></div></details></section>`;
}
function groupsHTML(){return `${teamWorkloadHTML()}<div class="directory-intro"><span class="directory-label">YOUR WORKSPACE, YOUR STRUCTURE</span><p>No preset departments. Build the groups that match the way you work.</p></div><div class="group-grid">${state.groups.map((g,i)=>{const tasks=state.tasks.filter(t=>t.team===g.name&&t.status!=='Completed');return `<article class="group-tile" style="--group-color:${groupColor(g)}"><div class="group-tile-top"><span class="group-number group-symbol">${esc(g.icon||'↗')}</span><button data-edit-group="${esc(g.id)}" aria-label="Edit ${esc(g.name)}">↗</button></div><div class="group-progress-ring" style="--completion:${state.tasks.filter(t=>t.team===g.name).length?Math.round(state.tasks.filter(t=>t.team===g.name&&t.status==='Completed').length/state.tasks.filter(t=>t.team===g.name).length*100):0}%"><span><b>${state.tasks.filter(t=>t.team===g.name).length?Math.round(state.tasks.filter(t=>t.team===g.name&&t.status==='Completed').length/state.tasks.filter(t=>t.team===g.name).length*100):0}%</b><small>complete</small></span></div><h2>${esc(g.name)}</h2><p>${esc(g.description||'Your team’s dedicated space.')}</p><div class="group-members">${g.members.slice(0,5).map(n=>`<span class="avatar" title="${esc(n)}">${esc(initials(n))}</span>`).join('')}<small>${g.members.length?g.members.length+(g.members.length===1?' person':' people'):'Add your people'}</small></div><div class="group-bottom"><span><b>${tasks.length}</b> open actions</span><button data-queue="${esc(g.name)}">Enter space →</button></div></article>`;}).join('')}<button class="group-create" id="tile-new-group"><span>＋</span><strong>Create a group</strong><small>Any team. Any workflow.</small></button></div><div class="people-heading"><div><span class="section-kicker">WORKSPACE DIRECTORY</span><h2>The people behind the work.</h2></div><button id="directory-add-person">＋ Add person</button></div><div class="notice">Assignment profiles organize work. Manage real sign-in access separately under Account. Profile roles do not grant account permissions.</div><div class="people-list">${state.people.map(p=>`<button class="person-row" data-edit-person="${esc(p.id)}"><span class="avatar">${esc(initials(p.name))}</span><span><strong>${esc(p.name)}</strong><small>${esc(p.email||'No email added')}</small></span><span class="person-groups">${state.groups.filter(g=>g.members.includes(p.name)).map(g=>esc(g.name)).join(' · ')||'No group assigned'}</span><span class="badge">${esc(p.role)} profile</span><span>↗</span></button>`).join('')}</div>`;}
function bindDirectory(){$('#manage-spaces')?.addEventListener('click',()=>{page='groups';render();});for(const id of ['focus-new-group','tile-new-group'])$('#'+id)?.addEventListener('click',()=>groupEditor());$('#directory-add-person')?.addEventListener('click',()=>personEditor());document.querySelectorAll('[data-edit-group]').forEach(b=>b.onclick=()=>groupEditor(b.dataset.editGroup));document.querySelectorAll('[data-edit-person]').forEach(b=>b.onclick=()=>personEditor(b.dataset.editPerson));}
function groupEditor(id){if(!canManageTeam())return toast('Only workspace owners and admins can edit groups.');const g=state.groups.find(g=>g.id===id)||{name:'',description:'',members:[],color:'#ff5938',icon:'↗'};openDialog(id?'Edit group':'Create your group',`<form id="group-form" class="form-grid"><label class="field full">Group name<input name="name" required maxlength="60" value="${esc(g.name)}" placeholder="e.g. Ocean exports, Pricing, Dispatch"></label><label class="field full">What does this group handle?<textarea name="description" maxlength="300" placeholder="Give this space a clear purpose.">${esc(g.description)}</textarea></label><label class="field">Accent color<input name="color" type="color" value="${groupColor(g)}"></label><label class="field">Icon<select name="icon">${options(['↗','▦','◈','◎','✦','◇','↔','▤'],g.icon||'↗')}</select></label><div class="full"><h3>Assign people</h3><p class="muted">Choose who belongs to this group.</p>${state.people.map(p=>`<label class="check-row"><input type="checkbox" name="members" value="${esc(p.name)}" ${g.members.includes(p.name)?'checked':''}>${esc(p.name)} <small class="muted">${esc(p.email)}</small></label>`).join('')}</div></form>`,`${id?'<button id="delete-group" class="danger">Delete group</button>':''}<button data-group-cancel>Cancel</button><button form="group-form" type="submit" class="primary">${id?'Save group':'Create group'}</button>`);$('#delete-group')?.addEventListener('click',()=>deleteGroupDialog(id));$('[data-group-cancel]').onclick=()=>$('#detail').close();$('#group-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),name=f.get('name').trim();if(!name||name.toLowerCase()==='all teams')return toast('Choose a group name other than All teams.');if(state.groups.some(x=>x.id!==id&&x.name.toLowerCase()===name.toLowerCase()))return toast('A group with that name already exists.');const data={name,description:f.get('description').trim(),members:f.getAll('members'),color:f.get('color'),icon:f.get('icon')};if(id){updateGroupName(g,name);Object.assign(g,data);}else state.groups.push({...data,id:uid()});syncDirectory();save();$('#detail').close();render();toast(id?'Group updated':'Group created — ready for assignment');};}
function confirmRemovePerson(person){
 const tasks=state.tasks.filter(task=>task.owner===person.name);
 openDialog('Remove assignment profile',`<p>Remove ${esc(person.name)} from the people list and all groups? ${tasks.length?tasks.length+' assigned task(s) will become Unassigned. ':''}Tasks and history are kept.</p><p>To remove sign-in access too, use Team access → Remove access first.</p>`,
  '<button id="cancel-remove-person">Cancel</button><button id="confirm-remove-person" class="danger">Remove profile</button>');
 $('#cancel-remove-person').onclick=()=>personEditor(person.id);
 $('#confirm-remove-person').onclick=()=>{
  state.people=state.people.filter(item=>item.id!==person.id);
  for(const task of tasks){task.owner='Unassigned';activity(task,'Unassigned after removing '+person.name);}
  for(const group of state.groups)group.members=group.members.filter(name=>name!==person.name);
  if(owner===person.name)owner='All owners';
  syncDirectory();save();$('#detail').close();render();toast('Assignment profile removed');
 };
}
function personEditor(id){if(!canManageTeam())return toast('Only workspace owners and admins can edit profiles.');const p=state.people.find(p=>p.id===id)||{name:'',email:'',role:'Member'};openDialog(id?'Edit person':'Add a person',`<div class="notice">Create an assignment profile. To allow sign-in, use Account → Workspace access with the same email.</div><form id="person-form" class="form-grid" style="margin-top:20px"><label class="field full">Full name<input name="name" required maxlength="80" value="${esc(p.name)}" placeholder="Name used on assignments"></label><label class="field">Email<input name="email" type="email" value="${esc(p.email)}" placeholder="name@company.com"></label><label class="field">Profile role<select name="role">${options(['Member','Admin'],p.role)}</select></label><div class="full"><h3>Groups</h3>${state.groups.map(g=>`<label class="check-row"><input type="checkbox" name="groups" value="${esc(g.id)}" ${g.members.includes(p.name)?'checked':''}>${esc(g.name)}</label>`).join('')}</div></form>`,`${id?'<button id="remove-person" class="danger">Remove profile</button>':''}<button data-person-cancel>Cancel</button><button form="person-form" type="submit" class="primary">Save person</button>`);$('[data-person-cancel]').onclick=()=>$('#detail').close();$('#remove-person')?.addEventListener('click',()=>confirmRemovePerson(p));$('#person-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),name=f.get('name').trim(),email=f.get('email').trim();if(!name||['unassigned','all owners'].includes(name.toLowerCase()))return toast('Choose a valid person name.');if(state.people.some(x=>x.id!==id&&(x.name.toLowerCase()===name.toLowerCase()||(email&&x.email.toLowerCase()===email.toLowerCase()))))return toast('That name or email already exists.');const old=p.name;if(id){state.tasks.filter(t=>t.owner===old).forEach(t=>t.owner=name);if(owner===old)owner=name;Object.assign(p,{name,email,role:f.get('role')});}else state.people.push({id:uid(),name,email,role:f.get('role')});const selected=f.getAll('groups');for(const g of state.groups){g.members=g.members.filter(n=>n!==old&&n!==name);if(selected.includes(g.id))g.members.push(name);}syncDirectory();save();$('#detail').close();render();toast('Person saved — available for task assignment');};}

const transportTemplates = {
 "Air Import": ["Confirm arrival and availability","Verify releases","Arrange pickup and confirm delivery"],
 "Air Export": ["Confirm booking and cutoff","Verify documents, screening and applicable filings","Confirm acceptance and departure"],
 "Ocean Import": ["Confirm arrival and last free day","Verify releases","Confirm delivery and empty return if applicable"],
 "Ocean Export": ["Confirm vessel booking","Documentation cutoff · submit shipping instructions","Container loading · coordinate equipment and warehouse","Confirm applicable export filing and VGM","Terminal cutoff · verify gate-in","Sailing date · confirm departure and send final documents"],
 "Drayage": ["Verify release and last free day","Schedule pickup and delivery","Confirm delivery and empty return"],
};
const workflowTemplates = {
 ...transportTemplates,
 'Warehouse request': ['Execute request','Confirm completion'],
 'Pricing': ['Obtain rates','Send quote','Follow up'],
 "Pickup": ["Schedule pickup","Confirm pickup completed","Confirm delivery"],
 "Import": ["Confirm arrival","Verify release","Confirm delivery"],
 "Export": ["Confirm booking","Verify documents and applicable filings","Confirm departure"],
 "Arrival notice": ["Confirm arrival and availability","Send arrival notice"],
 "Customs clearance": ["Send documents to broker","Resolve holds and verify release"]
};
const ftzTemplates = {
 "FTZ · Admission (214)": ["Verify documents, status and receiving tally","Process and confirm 214 admission","Reconcile zone inventory"],
 "FTZ · Inbound zone transfer": ["Verify zone history and in-bond","Reconcile receipt and confirm admission","Record zone inventory"],
 "FTZ · Manipulation (216)": ["Verify applicable authorization","Complete approved work","Reconcile inventory"],
 "FTZ · Withdrawal / transfer": ["Verify inventory and movement instructions","Confirm applicable entry and authorization","Confirm tally-out and reconcile inventory"],
 "FTZ · Manifest discrepancy": ["Document discrepancy","Track correction and reconcile records"],
 "FTZ · Inventory reconciliation": ["Compare counts and records","Resolve variances and document reconciliation"],
};
function ftzTemplateStorageKey(){
 return ['inboxy.ftz-templates.v1',cloud.workspace?.id||'demo',cloud.user?.id||'local'].join('.');
}
let sharedTemplates={};let sharedTemplateWorkspace='';
async function loadSharedTemplates(){if(!cloud.workspace)return;const id=cloud.workspace.id;const {data,error}=await client.from('workflow_templates').select('name,steps').eq('workspace_id',id);if(error){toast('Shared templates unavailable: '+error.message);return;}if(cloud.workspace?.id!==id)return;sharedTemplates=Object.fromEntries((Array.isArray(data)?data:[]).map(row=>[row.name,row.steps]));sharedTemplateWorkspace=id;if(page==='settings'&&settingsTab==='Templates'&&!document.activeElement?.matches('input,textarea,select'))renderTemplateSettings();}
function ftzOverrides(){
 if(cloud.workspace)return sharedTemplateWorkspace===cloud.workspace.id?{...sharedTemplates}:{};
 try {return JSON.parse(localStorage.getItem(ftzTemplateStorageKey()))||{};}
 catch {return {};}
}
function visibleTemplates(){
 return {...workflowTemplates,...ftzTemplates,...ftzOverrides()};
}

function bindSettings(){
 document.querySelectorAll('[data-settings-tab]').forEach(button=>button.onclick=()=>{
  settingsTab=button.dataset.settingsTab;render();
  document.querySelector('[data-settings-tab="'+settingsTab+'"]').focus();
 });
 if(settingsTab==='Connections')renderMailPanel();
 if(settingsTab==='Templates')renderTemplateSettings();
}

function renderTemplateSettings(draftSteps,focusStep,metadata={}){
 const panel=$('#template-settings'),overrides=ftzOverrides(),templates=visibleTemplates();
 const template=Object.hasOwn(templates,selectedTemplate)?selectedTemplate:'';
 const preset=Object.hasOwn(workflowTemplates,template)||Object.hasOwn(ftzTemplates,template);
 const steps=draftSteps??(templates[template]?.slice()||['']);
 panel.innerHTML=`<div class="template-header"><div><h2>Workflow templates</h2><p class="muted">Keep only essential milestones. ${cloud.workspace?'Shared with your workspace. Owners and admins can edit.':'Saved in this browser.'} Changes apply to new tasks.</p></div>
  <button type="button" id="new-template">${controlIcon('plus')} New template</button></div>
  <form id="ftz-template-form">
   <div class="template-fields">
    <label class="field">Template<select name="template"><option value="">New template</option>${options(Object.keys(templates),template)}</select></label>
    ${template?'':`<label class="field">Name<input name="name" required maxlength="60" value="${esc(metadata.name)}" placeholder="e.g. Weekly consolidation"></label>
      <label class="field">Category<select name="category">${options(['Logistics','FTZ'],metadata.category)}</select></label>`}
   </div>
   <h3>Checklist steps</h3>
   <ol class="template-steps">${steps.map((step,i)=>`<li><span class="template-step-number" aria-hidden="true">${i+1}</span>
    <input name="step" aria-label="Step ${i+1}" maxlength="180" value="${esc(step)}" placeholder="What needs to happen?">
    <div class="template-step-controls">
     <button type="button" data-step-move="-1" data-step-index="${i}" aria-label="Move step ${i+1} up" title="Move up" ${i===0?'disabled':''}>${controlIcon('up')}</button>
     <button type="button" data-step-move="1" data-step-index="${i}" aria-label="Move step ${i+1} down" title="Move down" ${i===steps.length-1?'disabled':''}>${controlIcon('down')}</button>
     <button type="button" data-step-remove="${i}" aria-label="Remove step ${i+1}" title="Remove step">${controlIcon('close')}</button>
    </div></li>`).join('')}</ol>
   <button type="button" id="add-template-step" ${steps.length>=30?'disabled':''}>${controlIcon('plus')} Add step</button>
   <div class="template-footer">
    ${Object.hasOwn(overrides,template)?`<button type="button" id="reset-ftz-template">${preset?'Restore default':'Delete template'}</button>`:''}
    <button class="primary" type="submit">Save template</button>
   </div>
  </form>`;
 const form=$('#ftz-template-form');
 const stepInputs=()=>[...form.querySelectorAll('[name="step"]')];
 const readSteps=()=>stepInputs().map(input=>input.value);
 const updateSteps=(items,index)=>renderTemplateSettings(items,index,{name:form.elements.name?.value,category:form.elements.category?.value});
 const selectTemplate=name=>{
  selectedTemplate=name;
  renderTemplateSettings();
  $('#ftz-template-form').elements[name?'template':'name'].focus();
 };
 form.elements.template.onchange=()=>selectTemplate(form.elements.template.value);
 $('#new-template').onclick=()=>selectTemplate('');
 $('#add-template-step').onclick=()=>updateSteps([...readSteps(),''],steps.length);
 form.querySelectorAll('[data-step-remove]').forEach(button=>button.onclick=()=>{
  const index=Number(button.dataset.stepRemove),items=readSteps();
  items.splice(index,1);
  if(!items.length)items.push('');
  updateSteps(items,Math.min(index,items.length-1));
 });
 form.querySelectorAll('[data-step-move]').forEach(button=>button.onclick=()=>{
  const index=Number(button.dataset.stepIndex),target=index+Number(button.dataset.stepMove),items=readSteps();
  [items[index],items[target]]=[items[target],items[index]];
  updateSteps(items,target);
 });
 const persist=async(next,name,message)=>{
  if(cloud.workspace){if(!['owner','admin'].includes(cloud.role))return toast('Only workspace owners and admins can edit shared templates.');const key=template||name;const button=form.querySelector('[type=submit]');button.disabled=true;try{const table=client.from('workflow_templates');const result=Object.hasOwn(next,key)?await table.upsert({workspace_id:cloud.workspace.id,name:key,steps:next[key]}):await table.delete().eq('workspace_id',cloud.workspace.id).eq('name',key);if(result.error)throw result.error;sharedTemplates=next;sharedTemplateWorkspace=cloud.workspace.id;selectTemplate(name);toast(message);}catch(e){toast('Template not saved: '+e.message);}finally{button.disabled=false;}return;}
  try {localStorage.setItem(ftzTemplateStorageKey(),JSON.stringify(next));}
  catch {return toast('Template could not be saved in this browser.');}
  selectTemplate(name);toast(message);
 };
 $('#reset-ftz-template')?.addEventListener('click',()=>{
  delete overrides[template];
  persist(overrides,preset?template:'',preset?'Default checklist restored':'Template deleted');
 });
 form.onsubmit=event=>{
  event.preventDefault();
  const name=template||(form.elements.category.value==='FTZ'?'FTZ · ':'')+form.elements.name.value.trim();
  const cleanSteps=readSteps().map(step=>step.trim()).filter(Boolean);
  if(!template&&(!form.elements.name.value.trim()||Object.keys(templates).some(key=>key.toLowerCase()===name.toLowerCase())))return toast('Enter a unique template name.');
  if(!cleanSteps.length||cleanSteps.length>30||cleanSteps.some(step=>step.length>180))return toast('Enter 1–30 steps, with up to 180 characters per step.');
  persist({...overrides,[name]:cleanSteps},name,'Template saved');
 };
 if(focusStep!==undefined)stepInputs()[focusStep]?.focus();
}
function isFtzTask(task){
 const record=task.parentId?state.tasks.find(parent=>parent.id===task.parentId):task;
 return Boolean(task.ftzReference||record?.ftzReference||record?.workflow?.startsWith('FTZ · '));
}
function workflowPicker(compact=false,selected='') {
 const names=Object.keys(visibleTemplates());
 const groups=[
  ['Air, ocean & drayage',names.filter(name=>Object.hasOwn(transportTemplates,name))],
  ['Logistics & custom',names.filter(name=>!Object.hasOwn(transportTemplates,name)&&!name.startsWith('FTZ · '))],
  ['Foreign-Trade Zone',names.filter(name=>name.startsWith('FTZ · '))]
 ];
 return `<label class="field ${compact?'capture-template':'full'}"><span class="${compact?'visually-hidden':''}">Workflow template</span><select name="workflow"><option value="">${compact?'No checklist':'General task'}</option>${groups.map(([label,items])=>`<optgroup label="${label}">${options(items,selected)}</optgroup>`).join('')}</select></label><details class="quick-more template-preview" data-workflow-steps hidden></details>`;
}
function bindWorkflow(form) {
 const picker = form.elements.workflow;
 if (!picker) return;
 picker.onchange = () => {
  const templates=visibleTemplates();
  const steps=Object.hasOwn(templates,picker.value)?templates[picker.value]:[];
  const preview = form.querySelector('[data-workflow-steps]');
  preview.hidden = !steps.length;
  preview.open=steps.length>0;
  preview.innerHTML = `<summary>Preview checklist · ${steps.length} steps</summary>`+steps.map(step=>`<label class="check-row"><input type="checkbox" name="workflowStep" value="${esc(step)}" checked> ${esc(step)}</label>`).join('');
 };
}
function addWorkflowSteps(parent, steps) {
 for (const [stepOrder,title] of steps.entries()) {
  state.tasks.push({...newTaskRecord({title, parentId:parent.id, shipmentId:parent.shipmentId, team:parent.team, owner:parent.owner}),stepOrder});
 }
}
function newTaskRecord(data){const createdAt=new Date().toISOString();return {id:uid(),createdAt,title:data.title.trim(),clientId:data.clientId||'',taskType:data.taskType||'',cutoff:data.cutoff||'',consequence:data.consequence||'',customer:data.customer?.trim()||'',ourReference:data.ourReference?.trim()||'',customerReference:data.customerReference?.trim()||'',workflow:data.workflow||'',ftzReference:data.ftzReference?.trim()||'',team:data.team|| (team==='All teams'?TEAMS[0]:team),owner:data.owner||'Unassigned',status:data.status||'Up next',priority:data.priority||'Normal',due:data.due||'',followUp:data.followUp||'',nextAction:data.nextAction||'',description:data.description||'',shipmentId:data.shipmentId||'',parentId:data.parentId||null,dependencies:[],notes:[],activity:[{text:'Task created',date:createdAt}],public:false,publicTitle:'',impact:false,boardOrder:state.tasks.filter(t=>t.status===(data.status||'Up next')).length};}
function composerHTML(email){
 const repeat=personalState('capture-repeat');
 const suggestedGroup=email?mailActionDraft?.team:repeat.enabled?repeat.group:'';
 const group=TEAMS.includes(suggestedGroup)?suggestedGroup:TEAMS.includes(team)?team:TEAMS[0];
 const defaultMember=(email?mailActionDraft?.owner:repeat.enabled?repeat.member:'')||(scope==='My next actions'?myOwner():owner);
 const member=USERS.includes(defaultMember)?defaultMember:'Unassigned';
 return `<form id="inline-capture" class="inline-capture" data-context="${esc(email?.id||'workspace')}" ${email||captureOpen?'':'hidden'}>
  <div class="capture-heading"><div><strong>${email?'Turn email into task':'Create task'}</strong></div>${email?'':'<button type="button" id="batch-create">Batch</button>'}<button type="button" id="capture-close" aria-label="Close task composer">${controlIcon('close')}</button></div>
  ${email&&cloud.workspace?`<div class="ai-capture"><button type="button" id="analyze-email">✦ Analyze with AI</button><small>Shares this email text with OpenAI for suggestions.</small><div id="ai-capture-result" role="status"></div></div>`:''}
  <div class="capture-row">
   <input name="title" aria-label="New task title" maxlength="180" required placeholder="Shipment ref or task title" value="${esc((email?(mailActionDraft?.title||email.subject):'').slice(0,180))}">
   <label class="capture-group"><span>Group</span><select name="group" ${TEAMS.length?'':'disabled'}>${TEAMS.length?options(TEAMS,group):'<option>No groups</option>'}</select></label>
   <label class="capture-group"><span>Member</span><select name="member">${options(USERS,member)}</select></label>

  </div>
  <div class="capture-template-bar">${workflowPicker(true,!email&&repeat.enabled?repeat.workflow:'')}<label class="capture-quick-field">Priority<select name="capturePriority">${options(priorities,'Normal')}</select></label><label class="capture-quick-field">Due<input name="captureDue" type="date"></label>${customerPicker(email?mailActionDraft?.clientId||'':'',{composer:true})}</div>
  <details class="capture-extras">
   <summary>More details · references, notes, timing</summary>
   <div class="capture-options">
    <label class="field">Internal reference<input name="captureRef" maxlength="120" value="${esc(email?mailActionDraft?.ourReference:'')}"></label><label class="field">Customer reference<input name="captureCustomerRef" maxlength="120" value="${esc(email?mailActionDraft?.customerReference:'')}"></label>
    <label class="field full">Description<textarea name="description" aria-label="Task description" rows="2" maxlength="4000" placeholder="What needs to be done?"></textarea></label>
   </div>
  </details>
  ${email&&mailActionDraft?composerSuggestions(mailActionDraft):''}
   <div class="capture-submit-group">
    ${email?'':`<label class="capture-repeat"><input type="checkbox" name="repeatCapture" ${repeat.enabled?'checked':''}> Keep creating</label>`}
    <button id="cancel-task-capture" type="button">Cancel</button>
    <button class="primary capture-submit" type="submit">${email&&inboxFilter==='Inbox'?'Create & next':'Add task'}</button>
   </div>
 </form>`;
}
function batchCapture(){
 openDialog('Batch tasks',`<form id="batch-capture" class="batch-capture"><p class="muted">Enter one reference per line. Shared details apply to every task.</p><label class="field">References<textarea name="refs" rows="7" required placeholder="214-001&#10;214-002&#10;214-003"></textarea></label><label class="field">Task prefix<input name="prefix" maxlength="80" placeholder="e.g. Admission 214"></label><div class="capture-row"><label class="field">Group<select name="group">${options(TEAMS,TEAMS.includes(team)?team:TEAMS[0])}</select></label><label class="field">Owner<select name="member">${options(USERS,myOwner()||'Unassigned')}</select></label><label class="field">Due<input name="due" type="date"></label></div>${customerPicker('',{composer:true})}${workflowPicker()}<p id="batch-count" role="status"></p><button class="primary" type="submit">Create tasks</button></form>`);
 const form=$('#batch-capture');bindWorkflow(form);bindCustomerPicker(form,()=>{});
 const refs=()=>[...new Set(form.elements.refs.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
 form.elements.refs.oninput=()=>$('#batch-count').textContent=refs().length+' unique tasks';
 form.onsubmit=e=>{e.preventDefault();const items=refs(),prefix=form.elements.prefix.value.trim();if(!items.length||items.length>50||items.some(x=>(prefix+' '+x).trim().length>180))return toast('Enter 1–50 references, with titles up to 180 characters.');
 const workflow=form.elements.workflow.value,steps=[...form.querySelectorAll('[name=workflowStep]:checked')].map(x=>x.value);
 const clientId=form.elements.customerChoice?.value||'';
 for(const ref of items){const task=newTaskRecord({title:(prefix+' '+ref).trim(),ourReference:ref,team:form.elements.group.value,owner:form.elements.member.value,due:form.elements.due.value,clientId,workflow});state.tasks.push(task);recordTaskRouting(task,'Unassigned',task.team);addWorkflowSteps(task,steps);}
 save();$('#detail').close();page='workspace';captureOpen=false;render();toast(items.length+' tasks created');};
}
function focusComposer(){
 if(cloud.workspace)loadSharedTemplates();
 page='workspace';captureOpen=true;render();
 $('#inline-capture [name=title]').focus();
}
function bindComposer(email){
 const form=$('#inline-capture');
 $('#batch-create')?.addEventListener('click',batchCapture);
 $('#capture-close')?.addEventListener('click',()=>$('#cancel-task-capture')?.click());
 $('#cancel-task-capture')?.addEventListener('click',()=>{
  form.reset();form.querySelector('.capture-extras').open=false;setCustomerChoice(form,'');
  const returnToInbox=email&&mailActionDraft?.returnToInbox;
  if(email){captureEmailId='';mailActionDraft=null;if(returnToInbox)mailReading=false;}
  else captureOpen=false;
  render();
  if(returnToInbox)window.scrollTo({top:mailListScroll,behavior:'instant'});
  (email?document.querySelector(returnToInbox?'[data-quick-task]':'#email-task'):$('#new-task'))?.focus({preventScroll:true});
 });
 const ai=form.querySelector('#analyze-email');
 if(ai)ai.onclick=async()=>{
  const target=form.querySelector('#ai-capture-result');ai.disabled=true;target.textContent='Analyzing email…';
  try{
   const {data,error}=await client.functions.invoke('inboxy-ai',{body:{action:'analyze',workspace:cloud.workspace.id,email:email.id}});
   if(error||data?.error){let message=data?.error||error.message;try{message=(await error.context.json()).error||message;}catch{}throw Error(message);}
   if(!form.isConnected)return;
   target.innerHTML='<p>'+esc(data.summary)+'</p>'+data.actions.map((action,i)=>'<button type="button" data-ai-action="'+i+'">'+esc(action)+'</button>').join('')+'<p class="muted">'+esc([data.reference,data.deadlineText,...data.risks].filter(Boolean).join(' · '))+'</p>';
   target.querySelectorAll('[data-ai-action]').forEach(b=>b.onclick=()=>{
    form.elements.title.value=data.actions[+b.dataset.aiAction];
    form.elements.capturePriority.value=data.priority;
    if(!form.elements.description.value)form.elements.description.value=data.summary;
    if(data.reference&&!form.elements.captureCustomerRef.value)form.elements.captureCustomerRef.value=data.reference;
    const matches=state.shipments.filter(item=>item.reference&&exactReferenceIn(data.reference||'',item.reference));
    const operationField=form.querySelector('[data-suggested-field="shipmentId"]');
    if(matches.length===1&&operationField&&!operationField.value){operationField.value=matches[0].id;const clientField=form.querySelector('[data-suggested-field="clientId"]');if(clientField&&!clientField.value)clientField.value=matches[0].clientId||'';}
    const duplicates=state.tasks.filter(t=>t.status!=='Completed'&&t.title.trim().toLowerCase()===form.elements.title.value.trim().toLowerCase()&&(matches.length===1?t.shipmentId===matches[0].id:(email.taskIds||[]).includes(t.id)));
    if(duplicates.length){const warning=document.createElement('p');warning.textContent='Possible existing task: '+duplicates.map(t=>t.title).join(', ')+'. Review before creating.';target.append(warning);}
    toast('Suggestion applied · review before creating');
   });
  }catch(e){target.textContent='AI unavailable: '+e.message+' You can continue with manual capture.';}finally{ai.disabled=false;}
 };
 bindWorkflow(form);
 if(form.elements.workflow.value)form.elements.workflow.onchange();
 bindCustomerPicker(form,()=>{});
 form.elements.repeatCapture?.addEventListener('change',()=>{if(!form.elements.repeatCapture.checked)setPersonalState('capture-repeat',{enabled:false});});
 form.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();form.requestSubmit();}});
 if(email&&mailActionDraft?.owner)form.elements.group.onchange=()=>{
  const member=form.elements.member;
  if(form.elements.group.value!==mailActionDraft.team&&member.selectedOptions[0]?.defaultSelected)member.value='Unassigned';
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const data=new FormData(form),title=data.get('title').trim(),steps=data.getAll('workflowStep');
  if(!title)return;

  const draft=email?mailActionDraft:null;
  const confirmed={};
  if(form.elements.applySuggestions?.checked)for(const element of form.querySelectorAll('[data-suggested-field]')){
   const key=element.dataset.suggestedField;
   if(element.type!=='datetime-local'||form.elements.applySuggestedDates?.checked)confirmed[key]=element.value;
  }
  const group=data.get('group');
  if(data.get('captureDue'))confirmed.due=data.get('captureDue');
  confirmed.ourReference=data.get('captureRef')||confirmed.ourReference||'';
  confirmed.customerReference=data.get('captureCustomerRef')||confirmed.customerReference||'';
  const task=newTaskRecord({title,team:group,description:data.get('description').trim(),workflow:data.get('workflow'),owner:data.get('member'),priority:data.get('capturePriority'),shipmentId:email?'':operationFilter,taskType:typeFilter||suggestTaskType(title,state.taskTypes),...confirmed});
  if(email&&draft?.requestKey){
   if(state.tasks.some(item=>item.requestKey===draft.requestKey))return toast('This request already has a task.');
   task.requestKey=draft.requestKey;
  }
  if(form.elements.customerChoice.value){task.clientId=form.elements.customerChoice.value;task.customer='';}
  if(data.get('capturePriority')!=='Normal')task.priorityOverride=true;
  state.tasks.push(task);recordTaskRouting(task,'Unassigned',task.team);addWorkflowSteps(task,steps);
  if(email){
   addMailLink(email,task.id);task.mailReviewedAt=email.date||new Date().toISOString();captureEmailId='';mailActionDraft=null;
   if(inboxFilter==='Inbox'&&draft?.returnToInbox)nextInboxMessage(mailKey(email));
   else if(inboxFilter==='Inbox'){inboxFilter='Linked';mailReading=true;selectedEmail=email.id;}
   else if(draft?.returnToInbox)mailReading=false;
  }
  else {captureOpen=Boolean(data.get('repeatCapture'));setPersonalState('capture-repeat',{enabled:captureOpen,group,member:data.get('member'),workflow:data.get('workflow')});}
  form.reset();form.querySelector('.capture-extras').open=false;setCustomerChoice(form,'');form.elements.workflow.onchange();
  save();render();
  if(email&&draft?.returnToInbox&&inboxFilter==='Inbox')window.scrollTo({top:0,behavior:'instant'});
  else if(draft?.returnToInbox)window.scrollTo({top:mailListScroll,behavior:'instant'});
  else if(email)taskDetail(task.id);
  else if(captureOpen)$('#inline-capture [name=title]')?.focus();
  else $('#new-task')?.focus();
  toast(task.team?'Task added to '+task.team:'Task added');
 };
}
function taskProperties(task,timing='',step,threads=[]){
 const field=(key,label,value,{choices,type='text',display=value,style='',limit=180}={})=>{
  const control=choices?`<select name="${key}">${choices}</select>`:type==='textarea'?
   `<textarea name="${key}" rows="3" maxlength="4000">${esc(value)}</textarea>`:
   `<input name="${key}" type="${type}" maxlength="${limit}" value="${esc(value)}">`;
  return `<div class="task-value ${style}"><button type="button" data-property="${key}" aria-label="Edit ${label}">
   <small>${label}</small><strong>${esc(display||'Add '+label.toLowerCase())}</strong><span aria-hidden="true">${controlIcon('edit')}</span>
  </button><label class="field" data-task-field hidden><span class="visually-hidden">${label}</span>${control}</label></div>`;
 };
 const section=(key,title,body)=>`<details class="quick-more task-section" data-task-section="${key}"><summary${key==='details'?' class="visually-hidden" tabindex="-1"':''}>${esc(title)}</summary>${body}</details>`;
 const optional=(key,label,value,settings)=>`<div data-optional="${key}" ${value?'':'hidden'}>${field(key,label,value,settings)}</div>`;
 const more=(group,fields)=>`<select class="add-task-property" data-add-property="${group}" aria-label="Add ${group} detail"><option value="">＋ Add ${group} detail</option>${fields}</select>`;
 const parent=handoffParent(task);
 return `<div id="inline-properties" class="task-summary">
  ${parent?`<h2 class="shipment-task-heading">${esc(parent.title)}</h2>`:field('title','Shipment reference / task title',task.title,{style:'task-title-value'})}
  ${parent?field('title','Work to do',task.title):''}
  <div class="task-editor-meta">${taskCreatedLabel(task,true)}${task.workflow?`<span>${taskCreatedLabel(task,true)?' · ':''}${esc(task.workflow)}</span>`:''}</div>
  <form id="task-action-form" class="compact-task-composer">
   <textarea name="nextAction" rows="2" maxlength="4000" aria-label="Next action" placeholder="${esc(nextAction(task)||'What needs to be done?')}">${esc(actionDrafts.get(task.id)??task.nextAction)}</textarea>
   <div class="compact-composer-actions">
    ${task.status!=='Completed'?`<button type="button" id="composer-add-step" aria-label="Add checklist step" title="Add checklist step">${controlIcon('plus')}</button>`:''}
    <button type="button" id="composer-link-email" aria-label="Attach linked email" title="Link email">${controlIcon('attach')}</button>
    <button type="submit" aria-label="Save next action" title="Save next action">${controlIcon('submit')}</button>
   </div>
  </form>
  ${step&&!completionIssue(step,state.tasks)?`<button type="button" id="finish-next-step" ${task.nextAction?'hidden':''}>${controlIcon('check')} Complete step</button>`:''}
  <div class="task-summary-pair">
   ${assignmentPicker('status','Status',STATUSES,task.status)}
   ${assignmentPicker('team','Group',TEAMS,task.team)}
   ${assignmentPicker('owner','Member',USERS,task.owner)}
  </div>
  <div class="task-shortcut-bar" role="group" aria-label="Task shortcuts">
   ${timingTrigger()}${shortcutButton(task,'notes',true)}
   ${[['.task-thread','Linked email','mail'],['.task-checklist','Checklist','steps'],['[data-task-section=details]','More task details','more']].map(([selector,label,icon])=>`<button type="button" data-compact-section="${selector}" aria-label="${label}" aria-expanded="false" title="${label}">${controlIcon(icon)}</button>`).join('')}
  </div>
  ${timingMenu(task)}
  ${timing}
  <div class="task-tools">
  ${section('details','Task details & settings',[
   linkedEmailSubject(task,threads),customerPicker(task.clientId,{label:taskCustomer(task)}),
   task.status!=='Completed'&&task.status!=='Waiting'?`<button data-edit-wait="${esc(task.id)}">Waiting on…</button>`:'',
   field('description','Description',task.description,{type:'textarea'}),optional('taskType','Type',task.taskType,{choices:options(['',...state.taskTypes],task.taskType||'')}),
   field('priority','Priority',task.priority,{display:task.priority+(task.priorityOverride?' · Manual':''),choices:options(priorities,task.priority)}),
   optional('consequence','Consequence',task.consequence),
   optional('shipmentId','Operation',task.shipmentId,{display:shipment(task.shipmentId)?.reference,choices:operationOptions(task.shipmentId)}),
   optional('ourReference','Internal reference',task.ourReference),
   optional('customerReference','Customer reference',task.customerReference),
   optional('ftzReference','FTZ reference',task.ftzReference)
   ,more('task',[
    ['taskType','Type',task.taskType],['consequence','Consequence',task.consequence],
    ['shipmentId','Operation',task.shipmentId],['ourReference','Internal reference',task.ourReference],
    ['customerReference','Customer reference',task.customerReference],['ftzReference','FTZ reference',task.ftzReference]
   ].filter(([, ,value])=>!value).map(([key,label])=>`<option value="${key}">${label}</option>`).join(''))
   ,taskSettings(task),section('activity','Activity',task.activity.map(entry=>`<p class="muted">${esc(entry.text)} · ${entry.actor?esc(entry.actor)+' · ':''}${esc(fmt(entry.date))} ${entry.emailId&&state.emails.some(email=>email.id===entry.emailId)?`<button data-source-email="${esc(entry.emailId)}">Source email</button>`:''}</p>`).join('')||'<p class="muted">No activity yet.</p>'),
   `<div class="actions task-management">${shipment(task.shipmentId)?'<button id="share-task">Shipment update preview</button>':''}<button id="delete-task" class="danger">Delete task</button></div>`
  ].join(''))}

  </div>
 </div>`;
}
function editCardValue(button){
 const task=state.tasks.find(item=>item.id===button.dataset.quickEdit);
 const key=button.dataset.field;
 const editor=document.createElement(['owner','team'].includes(key)?'select':'input');
 editor.className='board-inline-editor';
 editor.setAttribute('aria-label',button.textContent.trim());
 if(key==='owner'||key==='team')editor.innerHTML=options(key==='owner'?USERS:TEAMS,task[key]);
 else if(key!=='nextAction')editor.type=dateOnly(task[key])?'date':'datetime-local';
 editor.value=task[key]||'';
 button.hidden=true;button.after(editor);
 editor.onblur=()=>{editor.remove();button.hidden=false;};
 editor.onkeydown=event=>{
  if(event.key==='Escape'){editor.value=task[key]||'';editor.blur();}
  if(event.key==='Enter')editor.blur();
 };
 editor.onchange=()=>{
  const value=editor.value.trim();
  const {owner:previousOwner,team:previousTeam}=task;
  if(key==='team')setTaskGroup(state.tasks,task,value);
  else task[key]=value;
  if(key==='owner'||key==='team')recordTaskRouting(task,previousOwner,previousTeam);
  else activity(task,'Updated '+({nextAction:'next action',due:'requested date',cutoff:'hard cutoff'}[key]||key));
  save();render();
 };
 editor.focus();
 if(editor.type==='text')editor.select();
}
function applyBoardMove(id,status,beforeId=null){const t=state.tasks.find(t=>t.id===id);if(!t)return;const old=t.status;const issue=moveTask(state.tasks,id,status,beforeId);if(issue){toast(issue);render();return;}activity(t,old===status?'Reordered on board':`Moved from ${old} to ${status}`);save();render();toast(old===status?'Card reordered':`Moved to ${status}`);}
let dragId=null,dragGhost=null,dragStart=null,dragLast=null,dragFrame=null;
function dropTarget(x,y){const el=document.elementFromPoint(x,y);const col=el?.closest('[data-status]');if(!col)return null;const cards=[...col.querySelectorAll('.operation-card')].filter(c=>c.dataset.task!==dragId);const before=cards.find(c=>y<c.getBoundingClientRect().top+c.getBoundingClientRect().height/2);return {col,status:col.dataset.status,beforeId:before?.dataset.task||null};}
function clearDrag(){dragId=null;dragGhost?.remove();dragGhost=null;dragStart=null;dragLast=null;cancelAnimationFrame(dragFrame);dragFrame=null;document.body.classList.remove('is-dragging');document.querySelectorAll('.drop-over,.drag-source,.drop-before,.drop-at-end').forEach(e=>e.classList.remove('drop-over','drag-source','drop-before','drop-at-end'));}
let closeTaskContext=null;
function taskContextMenu(anchor){
 if(anchor.getAttribute('aria-expanded')==='true'){closeTaskContext?.(true);return;}
 closeTaskContext?.();
 const task=state.tasks.find(t=>t.id===anchor.dataset.contextTask);if(!task)return;
 document.querySelector('.context-float')?.remove();
 const threads=conversations().filter(t=>t.taskIds.includes(task.id)&&!t.latest.deletedAt);
 const menu=document.createElement('div');menu.className='context-float';menu.setAttribute('role','group');menu.setAttribute('aria-label','Task actions');
 const items=[['open','edit','Open task'],['owner','customer','Assign owner'],['team','people','Change group'],['deadline','calendar','Set deadline'],['followUp','timer','Set reminder'],...(threads.length?[['email','mail','Open linked email'],['reply','mail','Reply to email']]:[]),['update','mail','Customer update'],['complete','checklist',task.status==='Completed'?'Reopen task':'Mark complete']];
 menu.innerHTML=items.map(([key,icon,label])=>'<button type="button" data-context-action="'+key+'">'+controlIcon(icon)+'<span>'+label+'</span></button>').join('');
 document.body.append(menu);anchor.setAttribute('aria-expanded','true');
 const rect=anchor.getBoundingClientRect(),m=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(rect.right-m.width,innerWidth-m.width-8))+'px';menu.style.top=Math.max(8,rect.bottom+m.height+8>innerHeight?rect.top-m.height-6:rect.bottom+6)+'px';
 const close=(restore=false)=>{closeTaskContext=null;menu.remove();anchor.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keyboard,true);window.removeEventListener('resize',resize);if(restore&&anchor.isConnected)anchor.focus();};
 closeTaskContext=close;
 const outside=e=>{if(!menu.contains(e.target)&&!anchor.contains(e.target))close();};
 const keyboard=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const buttons=[...menu.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}};
 const resize=()=>close();document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keyboard,true);window.addEventListener('resize',resize);
 menu.onclick=e=>{const key=e.target.closest('button')?.dataset.contextAction;if(!key)return;close();if(key==='open')taskDetail(task.id);else if(key==='email')openInboxMessage(threads[0].latest.id);else if(key==='reply')draftReply(threads[0].latest.id);else if(key==='update')taskCustomerUpdate(task,checklist(task.id),threads);else if(key==='complete')applyBoardMove(task.id,task.status==='Completed'?'Up next':'Completed');else if(key==='deadline'||key==='followUp')rowDates({dataset:{rowDates:task.id,dateKind:key}});else {openDialog(key==='owner'?'Assign owner':'Change group','<label class="field">'+(key==='owner'?'Owner':'Group')+'<select id="context-value">'+options(key==='owner'?USERS:TEAMS,task[key])+'</select></label>','<button class="primary" id="context-save">Save</button>');$('#context-save').onclick=()=>{editRows([task.id],key,$('#context-value').value);$('#detail').close();};}};
 menu.querySelector('button')?.focus();
}
function bindBoard(){
 document.querySelectorAll('[data-context-task]').forEach(b=>b.onclick=()=>taskContextMenu(b));
 const statusPicker=$('#phone-board-status');
 if(statusPicker)statusPicker.onchange=()=>{
  mobileBoardStatus=statusPicker.value;
  for(const column of $('#status-board').children)column.dataset.phoneSelected=String(column.dataset.status===mobileBoardStatus);
 };
 document.querySelectorAll('[data-quick-edit]').forEach(button=>button.onclick=()=>editCardValue(button));
 $('#app').querySelectorAll('[data-task-email]').forEach(button=>button.onclick=()=>openInboxMessage(button.dataset.taskEmail));
 document.querySelectorAll('[data-move]').forEach(s=>s.onchange=()=>applyBoardMove(s.dataset.move,s.value));
 document.querySelectorAll('.operation-card[draggable=true]').forEach(c=>{c.ondragstart=e=>{if(e.target.closest('select,input,button')){e.preventDefault();return;}dragId=c.dataset.task;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';c.classList.add('drag-source');};c.ondragend=clearDrag;});
 document.querySelectorAll('[data-status]').forEach(col=>{col.ondragover=e=>{if(!dragId)return;e.preventDefault();e.dataTransfer.dropEffect='move';paintDrop(dropTarget(e.clientX,e.clientY));};col.ondragleave=e=>{if(!col.contains(e.relatedTarget))paintDrop(null);};col.ondrop=e=>{if(!dragId)return;e.preventDefault();const id=dragId,target=dropTarget(e.clientX,e.clientY);clearDrag();if(target)applyBoardMove(id,target.status,target.beforeId);};});
 document.querySelectorAll('[data-drag]').forEach(handle=>{handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();clearDrag();dragId=handle.dataset.drag;dragStart={x:e.clientX,y:e.clientY};dragLast={x:e.clientX,y:e.clientY};handle.setPointerCapture(e.pointerId);};handle.onpointermove=e=>{if(dragId!==handle.dataset.drag||!dragStart)return;e.preventDefault();dragLast={x:e.clientX,y:e.clientY};if(!dragGhost&&Math.hypot(e.clientX-dragStart.x,e.clientY-dragStart.y)>5){const card=handle.closest('.operation-card');dragGhost=card.cloneNode(true);dragGhost.removeAttribute('data-task');dragGhost.setAttribute('aria-hidden','true');dragGhost.classList.add('drag-ghost');dragGhost.style.width=card.getBoundingClientRect().width+'px';document.body.append(dragGhost);card.classList.add('drag-source');document.body.classList.add('is-dragging');const tick=()=>{if(!dragGhost||!dragLast)return;const board=$('.board'),r=board.getBoundingClientRect();if(dragLast.x>r.right-65)board.scrollLeft+=12;else if(dragLast.x<r.left+65)board.scrollLeft-=12;if(dragLast.y>innerHeight-70)window.scrollBy(0,10);else if(dragLast.y<70)window.scrollBy(0,-10);paintDrop(dropTarget(dragLast.x,dragLast.y));dragFrame=requestAnimationFrame(tick);};dragFrame=requestAnimationFrame(tick);}if(dragGhost){dragGhost.style.left=(e.clientX-40)+'px';dragGhost.style.top=(e.clientY-25)+'px';paintDrop(dropTarget(e.clientX,e.clientY));}};handle.onpointerup=e=>{if(dragId!==handle.dataset.drag)return;const id=dragId,target=dragGhost?dropTarget(e.clientX,e.clientY):null;clearDrag();if(target)applyBoardMove(id,target.status,target.beforeId);};handle.onpointercancel=clearDrag;handle.onclick=e=>e.stopPropagation();});
}

function paintDrop(target){
 document.querySelectorAll('.drop-over,.drop-before,.drop-at-end').forEach(el=>el.classList.remove('drop-over','drop-before','drop-at-end'));
 if(!target)return;
 target.col.classList.add('drop-over');
 const before=[...target.col.querySelectorAll('.operation-card')].find(c=>c.dataset.task===target.beforeId);
 if(before)before.classList.add('drop-before');
 else target.col.querySelector('.column-cards').classList.add('drop-at-end');
}

function loadCloudState(snapshot){const params=new URL(location.href).searchParams,result=params.get('mail');if(result){settingsTab='Connections';page='settings';history.replaceState(null,'',location.pathname);if(result==='complete'){const args={provider:params.get('mail_provider'),code:params.get('mail_code'),state:params.get('mail_state')};setTimeout(()=>mailAction('complete',args).then(()=>{mailboxStatusCache=null;renderMailPanel();openDialog('Mailbox connected','<p>Choose Sync inbox next to your connected account to import recent messages into this shared workspace.</p>','<button id="mail-show-account" class="primary">View connected accounts</button>');$('#mail-show-account').onclick=()=>$('#detail').close();}).catch(e=>openDialog('Mailbox connection did not finish',`<p>${esc(e.message)}</p><p>The mailbox was not connected. Share this error text so we can identify the cause.</p>`)),0);}else setTimeout(()=>toast(result==='cancelled'?'Mailbox connection cancelled.':'Mailbox connection failed. Check the provider setup and try again.'),100);}
 if(sharedTemplateWorkspace!==cloud.workspace?.id)loadSharedTemplates();
 appReady=true;state=migrateWorkspace(snapshot);syncDirectory();if(!state.emails.some(email=>email.id===selectedEmail))selectedEmail=state.emails[0]?.id;render();
}
function cloudSaveError(error){
 openDialog('Your changes need attention',`<p>${esc(error.message)}</p><p>Keep this tab open. Download your unsaved work before reloading. The server copy has not been overwritten.</p>`,`<button id="save-recovery">Download unsaved work</button><button id="reload-cloud">Reload server copy</button>`);
 $('#save-recovery').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='inboxy-unsaved-work.json';a.click();URL.revokeObjectURL(a.href);};
 $('#reload-cloud').onclick=()=>{cloud.failed=false;location.reload();};
}
function accountDialog(){
 openDialog('Your connected workspace',`<p><strong>${esc(cloud.workspace.name)}</strong></p><p>${esc(cloud.user.email)} · ${esc(cloud.role)}</p><p data-cloud-status>${cloud.pending?'Saving…':cloud.failed?'Changes not saved':'Saved to Supabase'}</p><div id="workspace-access"></div>${['owner','admin'].includes(cloud.role)?'<div id="invite-ready" hidden><label class="field">Invitation message<textarea id="invite-message" readonly rows="4"></textarea></label><button id="copy-workspace-invite" type="button">Copy invitation</button></div>':''}`,`<button id="switch-workspace">Switch workspace</button><button id="logout">Sign out</button>`);
 $('#logout').onclick=logout;$('#switch-workspace').onclick=()=>{if(cloud.pending||cloud.failed)return toast('Save or export your changes first.');localStorage.removeItem('inboxy.selectedWorkspace');location.reload();};
 if(['owner','admin'].includes(cloud.role)){
  const message=$('#invite-message'),ready=$('#invite-ready');
  $('#copy-workspace-invite').onclick=async()=>{
   try{await navigator.clipboard.writeText(message.value);toast('Invitation copied');}
   catch{message.focus();message.select();toast('Copy the selected invitation text.');}
  };
  accessPanel($('#workspace-access'),grant=>{
   addTeamAssignee(grant);
   const url=new URL(location.pathname,location.origin).href;
   message.value=`Join ${cloud.workspace.name} in Inboxy: ${url}\n\nCreate an account using ${grant.email}, confirm your email if prompted, then sign in and choose ${cloud.workspace.name}. Already have an account? Sign in with that email.`;
   ready.hidden=false;
  }).catch(e=>toast(e.message));
 }
}
function addTeamAssignee({name,email,role}){
 if(!name||state.people.some(person=>person.email?.toLowerCase()===email))return;
 if(state.people.some(person=>person.name.toLowerCase()===name.toLowerCase())||['all owners','unassigned'].includes(name.toLowerCase())){
  return toast('Access was granted. Choose a different assignee name under Team.');
 }
 state.people.push({id:uid(),name,email,role:role==='admin'?'Admin':'Member'});
 syncDirectory();save();render();toast('Workspace access granted and assignee added');
}
let teamRefreshBusy=false;
async function refreshTeamWorkspace(){
 if(teamRefreshBusy||!appReady||document.hidden||captureOpen||captureEmailId||$('#detail').open||cloud.pending||cloud.failed)return;
 teamRefreshBusy=true;
 try{await refreshCloud(loadCloudState);}finally{teamRefreshBusy=false;}
}
setInterval(refreshTeamWorkspace,10000);
window.addEventListener('focus',refreshTeamWorkspace);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshTeamWorkspace();});
$('#detail').addEventListener('close',refreshTeamWorkspace);

function groupColor(g){return /^#[0-9a-f]{6}$/i.test(g.color||'')?g.color:'#ff5938';}
function deleteGroupDialog(id){
 const g=state.groups.find(g=>g.id===id),count=state.tasks.filter(t=>t.team===g.name).length,others=state.groups.filter(g=>g.id!==id);
 openDialog('Delete '+esc(g.name),`<p>${count?`${count} task${count===1?'':'s'}, including completed work, will move to the group you choose. Owners, notes, linked emails and dependencies stay with the tasks.`:'This group has no tasks. People remain in the workspace.'}</p>${!others.length?'<div class="notice">Create a replacement group before deleting your last group.</div>':`<form id="delete-group-form">${count?`<label class="field">Move tasks to<select name="target">${others.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>`:''}</form>`}`,`<button id="cancel-delete-group">Cancel</button>${others.length?'<button class="danger" form="delete-group-form" type="submit">Delete group</button>':''}`);
 $('#cancel-delete-group').onclick=()=>groupEditor(id);
 $('#delete-group-form')?.addEventListener('submit',e=>{e.preventDefault();try{const result=removeGroup(state,id,new FormData(e.target).get('target'));if(team===g.name)team=result.target||'All teams';syncDirectory();save();$('#detail').close();render();toast(result.moved?`Group deleted. ${result.moved} tasks moved to ${result.target}.`:'Group deleted.');}catch(err){toast(err.message);}});
}

const mailboxCursors=new Map();
let mailboxStatusCache;
let autoMailBusy=false,autoMailLast=0,autoMailError='';
async function autoMailRefresh(){
 if(autoMailBusy||!appReady||!cloud.workspace||cloud.pending||cloud.failed||document.hidden||$('#detail').open||captureOpen||captureEmailId||document.activeElement?.matches('input,textarea,select,[contenteditable]'))return;
 if(Date.now()-autoMailLast<120000)return;
 autoMailBusy=true;autoMailLast=Date.now();
 const root=$('#app');let locked=false;
 try{
  const status=await mailAction('status');
  if(!Array.isArray(status?.connections))throw Error('Mailbox status unavailable');
  if(cloud.pending||cloud.failed||$('#detail').open||captureOpen||captureEmailId||document.activeElement?.matches('input,textarea,select,[contenteditable]'))return;
  const accounts=status.connections.filter(c=>c.user_id===cloud.user.id);
  if(!accounts.length)return;
  root.inert=true;locked=true;
  for(const account of accounts){
   if(cloud.pending||cloud.failed)break;
   const result=await mailAction('sync',{connection:account.id});
   if(result?.nextCursor&&!mailboxCursors.has(account.id))mailboxCursors.set(account.id,result.nextCursor);
  }
  autoMailError='';mailboxStatusCache=null;
  await refreshCloud(loadCloudState);
  if(page==='inbox')showInboxSync();
 }catch(error){autoMailError=error.message;const label=$('#inbox-sync-state');if(label)label.textContent='Auto-sync failed · '+autoMailError;}
 finally{if(locked)root.inert=false;autoMailBusy=false;}
}
setInterval(autoMailRefresh,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoMailRefresh();});
async function showInboxSync(){
 const label=$('#inbox-sync-state'),button=$('#inbox-sync');
 if(!label||!button)return;
 if(!cloud.workspace){button.disabled=true;return;}
 button.disabled=true;
 label.textContent='Checking mailboxes…';
 try{
  if(!mailboxStatusCache||mailboxStatusCache.expires<Date.now()){
   mailboxStatusCache={expires:Date.now()+20000,promise:mailAction('status')};
  }
  const result=await mailboxStatusCache.promise;
  if(!button.isConnected)return;
  const accounts=result.connections.filter(c=>c.user_id===cloud.user.id);
  const last=accounts.map(c=>c.last_sync).filter(Boolean).sort().at(-1);
  label.textContent=autoMailError?'Auto-sync failed · '+autoMailError:last?'Last sync '+fmt(last)+' · auto refresh':accounts.length?'Ready to sync':'Connect your mailbox';
  button.disabled=false;
  button.onclick=()=>{
   if(!accounts.length){settingsTab='Connections';page='settings';render();return;}
   if(accounts.length===1)return syncMailbox(accounts[0].id);
   openDialog('Sync mailbox',`<div class="actions">${accounts.map(account=>`<button data-sync-choice="${esc(account.id)}">${esc(account.email)}</button>`).join('')}</div>`);
   document.querySelectorAll('[data-sync-choice]').forEach(choice=>choice.onclick=()=>syncMailbox(choice.dataset.syncChoice));
  };
  label.parentElement.querySelector('[data-load-older]')?.remove();
  const older=accounts.filter(account=>mailboxCursors.get(account.id));
  if(older.length===1){
   const more=document.createElement('button');more.className='small';more.dataset.loadOlder='true';more.textContent='Load older';
   more.onclick=()=>syncMailbox(older[0].id,true);label.after(more);
  }
 }catch(error){mailboxStatusCache=null;if(label.isConnected)label.textContent=error.message;}
}
async function renderMailPanel(){
 const target=$('#mail-integrations');if(!target)return;
 if(!cloud.workspace){target.innerHTML='<p>Sign in to connect Gmail or Microsoft 365/Outlook and import messages into a shared workspace.</p><button id="mail-signin">Sign in →</button>';$('#mail-signin').onclick=()=>location.reload();return;}
 target.innerHTML='<p class="muted">Checking your mailbox connections…</p>';
 try{const result=await mailAction('status');if(!target.isConnected)return;
 target.innerHTML=`<p class="muted">Import inbox messages, create tasks and reply from the original conversation. Imported messages are visible to everyone in this workspace. Automatic refresh runs while Inboxy is open and idle. Use manual sync to retry or load older messages.</p><div class="mail-connections">${Object.entries(result.providers).map(([key,p])=>`<section class="mail-provider"><span class="eyebrow">${key==='gmail'?'GOOGLE':'MICROSOFT'}</span><h3>${esc(p.label)}</h3><span class="badge">${p.configured?'Ready to connect':'Provider setup needed'}</span>${result.connections.filter(c=>c.provider===key).map(c=>`<div class="mail-account"><strong>${esc(c.email)}</strong><small>${c.user_id===cloud.user.id?'Your mailbox':'Connected by a teammate'} · ${c.last_sync?'Last sync '+esc(fmt(c.last_sync)):'Not synced yet'}</small><div class="actions">${c.user_id===cloud.user.id?`<button data-mail-sync="${c.id}">Sync inbox</button>${mailboxCursors.get(c.id)?`<button data-mail-older="${c.id}">Load older</button>`:''}`:''}${c.user_id===cloud.user.id||['owner','admin'].includes(cloud.role)?`<button data-mail-disconnect="${c.id}">Disconnect</button>`:''}</div></div>`).join('')}<div class="actions" style="margin-top:18px"><button data-mail-connect="${key}" ${p.configured?'':'disabled'}>＋ Connect account</button><button data-mail-setup="${key}">Setup guide</button></div></section>`).join('')}</div><p id="mail-feedback" class="mail-feedback" role="status"></p>`;
 target.querySelectorAll('[data-mail-connect]').forEach(b=>b.onclick=()=>connectMailbox(b.dataset.mailConnect));
 target.querySelectorAll('[data-mail-setup]').forEach(b=>b.onclick=()=>mailSetup(b.dataset.mailSetup,result.providers[b.dataset.mailSetup]));
 target.querySelectorAll('[data-mail-sync]').forEach(b=>b.onclick=()=>syncMailbox(b.dataset.mailSync));
 target.querySelectorAll('[data-mail-older]').forEach(b=>b.onclick=()=>syncMailbox(b.dataset.mailOlder,true));
 target.querySelectorAll('[data-mail-disconnect]').forEach(b=>b.onclick=()=>disconnectMailbox(b.dataset.mailDisconnect));
 }catch(e){target.textContent='Could not load email connections: '+e.message;}
}
function mailSetup(provider,p){
 const google=provider==='gmail';
 openDialog(p.label+' setup',`<p>Register Inboxy with ${google?'Google Cloud':'Microsoft Entra'} once. Every user can then connect their own mailbox.</p><ol class="mail-setup"><li>Open <a href="${google?'https://console.cloud.google.com/apis/credentials':'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade'}" target="_blank" rel="noopener">${google?'Google Cloud credentials':'Microsoft app registrations'}</a> and create an OAuth ${google?'Web application':'Web application (not SPA)'}.</li><li>${google?'Enable the Gmail API and configure the OAuth consent screen. Add your users as test users while the app is in testing. Request Gmail read and send permissions.':'Allow work/school and personal accounts if needed. Add delegated User.Read, Mail.Read, Mail.Send and offline_access permissions. Your organization may require admin consent.'}</li><li>Register this exact redirect URI:<br><code>${esc(p.callback)}</code></li><li>In <a href="https://supabase.com/dashboard/project/hifqekelvzgquuputfzd/functions/secrets" target="_blank" rel="noopener">Supabase Edge Function secrets</a>, save:<br><code>${esc(p.clientIdSecret)}</code> = application client ID<br><code>${esc(p.clientSecretSecret)}</code> = client secret value.</li><li>Return to Settings and open Connections. Connect your mailbox and approve access.</li></ol><p>OAuth tokens are encrypted in Supabase Vault. Never put the client secret in GitHub or a workspace backup.</p>`);
}
function connectMailbox(provider){
 openDialog('Connect your mailbox',`<p>Inboxy will request permission to read emails and send replies from the mailbox you choose.</p><p><strong>Messages you import are shared with everyone in ${esc(cloud.workspace.name)}.</strong> Connect an operational mailbox appropriate for this team.</p><p>You choose when to sync. Inboxy will not turn every email into a task or send replies automatically.</p>`,`<button id="mail-cancel">Cancel</button><button id="mail-authorize" class="primary">Continue to ${provider==='gmail'?'Google':'Microsoft'}</button>`);
 $('#mail-cancel').onclick=()=>$('#detail').close();$('#mail-authorize').onclick=async e=>{e.target.disabled=true;try{if(cloud.pending||cloud.failed)throw Error('Finish saving or export unsaved changes before connecting a mailbox.');const result=await mailAction('start',{provider});location.assign(result.url);}catch(err){toast(err.message);e.target.disabled=false;}};
}
async function syncMailbox(connection,older=false){
 if(autoMailBusy)return toast('Mailbox refresh in progress.');
 if(cloud.pending||cloud.failed)return toast('Finish saving or export unsaved changes before syncing.');
 autoMailBusy=true;const root=$('#app');root.inert=true;openDialog('Syncing inbox','<p>Importing a batch of messages. Your existing task links are preserved.</p>');
 try{const result=await mailAction('sync',{connection,...(older?{cursor:mailboxCursors.get(connection)}:{})});mailboxCursors.set(connection,result.nextCursor);autoMailError='';mailboxStatusCache=null;$('#detail').close();page='inbox';await refreshCloud(loadCloudState);render();toast(`${result.processed} messages refreshed.${result.nextCursor?' Load older is available in Connections & data.':''}`);}catch(e){$('#detail').close();toast(e.message);}finally{root.inert=false;autoMailBusy=false;}
}
function disconnectMailbox(connection){
 openDialog('Disconnect mailbox','<p>Stop Inboxy from syncing or sending through this account. Previously imported messages and task references stay in this workspace. You can also revoke Inboxy in your email provider’s account settings.</p>','<button id="mail-keep">Cancel</button><button class="danger" id="mail-remove">Disconnect</button>');
 $('#mail-keep').onclick=()=>$('#detail').close();$('#mail-remove').onclick=async e=>{e.target.disabled=true;try{await mailAction('disconnect',{connection});mailboxCursors.delete(connection);mailboxStatusCache=null;$('#detail').close();renderMailPanel();toast('Mailbox disconnected');}catch(err){toast(err.message);e.target.disabled=false;}};
}
async function connectedReply(email,draft,prefill,taskUpdateId,followUpTaskId){
 const recipient=emailRecipient(email);
 const linkedIds=new Set(conversations().filter(t=>t.messages.some(m=>m.id===email.id)).flatMap(t=>t.taskIds));
 const candidates=state.tasks.filter(t=>linkedIds.has(t.id)&&t.status!=='Completed');
 const selected=draft?.trackTask||followUpTaskId||taskUpdateId||(candidates.length===1?candidates[0].id:'');
 const tracking=`<details class="full send-track" ${draft?.trackTask||followUpTaskId?'open':''}><summary>Send & track · set a follow-up</summary><label class="field">Track task<select name="trackTask"><option value="">Send only</option><option value="new" ${selected==='new'?'selected':''}>Create a follow-up task</option>${candidates.map(t=>`<option value="${esc(t.id)}" ${selected===t.id?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label><label class="field">Expected response<input name="trackRequest" maxlength="180" placeholder="Booking confirmation, documents, approval…" value="${esc(draft?.trackRequest||state.tasks.find(t=>t.id===followUpTaskId)?.waitingFor||'')}"></label><label class="field">Check again at<input type="datetime-local" name="trackDate" value="${esc(draft?.trackDate||reminderValue('business'))}"></label><div class="actions"><button type="button" data-track-preset="hour">1 hour</button><button type="button" data-track-preset="business">Next business day</button></div></details>`;
 openDialog(taskUpdateId?'Review customer update':'Reply by email',`<p class="notice">This will send a real email from the connected mailbox. Review the recipient and message before sending.</p><form id="connected-reply" class="form-grid"><label class="field full">To<input name="to" type="email" required value="${esc(draft?.to||recipient)}"></label><label class="field full">Subject<input name="subject" required value="${esc(draft?.subject||(/^re:/i.test(email.subject)?email.subject:'Re: '+email.subject))}"></label><label class="field full">Message<textarea name="body" required maxlength="50000" style="min-height:180px">${esc(draft?.body??prefill)}</textarea></label>${tracking}</form>`,'<button id="keep-reply-draft">Save draft</button><button class="primary" type="submit" form="connected-reply">'+(taskUpdateId?'Send update':'Send reply')+'</button>');
 const form=$('#connected-reply');
 const aiTools=document.createElement('div');aiTools.className='ai-capture full';aiTools.innerHTML='<select aria-label="AI reply intent"><option value="acknowledge">Acknowledge request</option><option value="documents">Request missing documents</option><option value="followup">Follow up</option><option value="custom">Improve my draft</option></select><button type="button">✦ Draft with AI</button><small role="status">Review before sending.</small>';
 form.elements.body.closest('label').before(aiTools);
 const aiButton=aiTools.querySelector('button'),aiStatus=aiTools.querySelector('small');
 aiButton.onclick=async()=>{
  const original=form.elements.body.value;
  aiButton.disabled=true;aiStatus.textContent='Drafting…';
  try{
   const {data,error}=await client.functions.invoke('inboxy-ai',{body:{action:'reply',workspace:cloud.workspace.id,email:email.id,intent:aiTools.querySelector('select').value,draft:original}});
   if(error||!data?.body){let message=data?.error||error?.message||'No draft returned';try{message=(await error.context.json()).error||message;}catch{}throw Error(message);}
   if(!form.isConnected)return;
   if(form.elements.body.value!==original){aiStatus.textContent='Draft changed while AI was working. Your edits were preserved.';return;}
   if(original.trim()&&!confirm('Replace the current message with the AI draft?')){aiStatus.textContent='Original draft preserved.';return;}
   form.elements.body.value=data.body;aiStatus.textContent='AI draft ready · verify facts before sending.';
  }catch(e){aiStatus.textContent=e.message;}finally{aiButton.disabled=false;}
 };

 if(!draft?.trackTask&&!followUpTaskId)form.elements.trackTask.value='';
 form.querySelectorAll('[data-track-preset]').forEach(b=>b.onclick=()=>{form.elements.trackDate.value=reminderValue(b.dataset.trackPreset);});
 $('#keep-reply-draft').onclick=()=>{const f=Object.fromEntries(new FormData($('#connected-reply')));if(draft)Object.assign(draft,f,{date:new Date().toISOString()});else state.drafts.unshift({...f,id:uid(),emailId:email.id,taskUpdateId,followUpTaskId,date:new Date().toISOString()});save();$('#detail').close();toast('Reply draft saved — not sent');};
 $('#connected-reply').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const {trackTask,trackRequest,trackDate,...payload}=f;
 if(trackTask&&(!trackRequest.trim()||!trackDate))return toast('Enter the expected response and follow-up date.');
 if(trackTask&&trackTask!=='new'&&!candidates.some(t=>t.id===trackTask&&t.status!=='Completed'))return toast('Choose an active task.');
 const buttons=$('#detail').querySelectorAll('button');buttons.forEach(b=>b.disabled=true);let sentConfirmed=false;try{await mailAction('reply',{connection:email.connectionId,email:email.id,...payload});sentConfirmed=true;if(draft)state.drafts=state.drafts.filter(d=>d.id!==draft.id);const task=state.tasks.find(item=>item.id===taskUpdateId);if(task)activity(task,'Customer update emailed');let tracked=null;
 if(trackTask==='new'){tracked=newTaskRecord({title:trackRequest.trim(),team:TEAMS.includes(team)?team:TEAMS[0],owner:myOwner()||'Unassigned'});state.tasks.push(tracked);addMailLink(email,tracked.id);}
 else if(trackTask)tracked=state.tasks.find(t=>t.id===trackTask);
 if(tracked){const issue=moveTask(state.tasks,tracked.id,'Waiting');Object.assign(tracked,{followUp:trackDate});if(!issue)Object.assign(tracked,{waitingOn:payload.to,waitingFor:trackRequest.trim(),waitingSince:new Date().toISOString(),waitingThreadKey:mailKey(email)});activity(tracked,'Email sent · follow up '+fmt(trackDate));}
 const waitingTask=!tracked&&state.tasks.find(item=>item.id===followUpTaskId&&item.status==='Waiting');if(waitingTask){waitingTask.followUp=reminderValue('business');activity(waitingTask,'Follow-up emailed · next check '+fmt(waitingTask.followUp));}if(draft||task||waitingTask||tracked)save();$('#detail').close();render();toast(tracked?'Email sent · follow-up scheduled':waitingTask?'Follow-up sent · next business day check scheduled':taskUpdateId?'Customer update sent':'Reply sent');}catch(err){if(sentConfirmed){$('#detail').close();render();toast('Email sent, but follow-up could not be saved. Review the task before retrying.');}else{toast('Reply not confirmed: '+err.message+'. Check your Sent folder before trying again.');buttons.forEach(b=>b.disabled=false);}}};
}

function myOwner(){
 if(!cloud.workspace)return 'Ignacio';
 const email=cloud.user?.email?.toLowerCase();
 return email?state.people.find(p=>p.email?.toLowerCase()===email)?.name:undefined;
}
function clientOptions(id){
 return '<option value="">No linked client</option>'+state.clients.map(c=>`<option value="${esc(c.id)}" ${c.id===id?'selected':''}>${esc(c.name)}</option>`).join('');
}
function operationOptions(id){
 return '<option value="">Any / standalone</option>'+state.shipments.map(s=>`<option value="${esc(s.id)}" ${s.id===id?'selected':''}>${esc(s.reference)}</option>`).join('');
}
function planningBar(){
 const saved=personalState('saved-views');
 return `<div class="planning-bar">
  <select id="planning-scope" aria-label="Work scope">${options(['All tasks','My next actions','Team overview'],scope)}</select>
  <select id="planning-group" aria-label="Group tasks">${options(['None','By urgency','By group','By status','By task type','By client','By shipment'],groupBy)}</select>
  <details class="planning-more" ${typeFilter||priorityFilter||operationFilter?'open':''}><summary>${controlIcon('filter')} More filters</summary><div class="planning-more-content"><select id="type-filter" aria-label="Task type"><option value="">All types</option>${options(state.taskTypes,typeFilter)}</select>
  <select id="priority-filter" aria-label="Priority filter"><option value="">All priorities</option>${options(priorities,priorityFilter)}</select>
  <select id="operation-filter" aria-label="Operation">${operationOptions(operationFilter)}</select>
  <select id="saved-view" aria-label="Saved views"><option value="">Saved views</option>${options(Object.keys(saved),'')}</select>
  <div class="view-actions actions"><button id="save-view">Save view</button>${Object.keys(saved).length?'<button id="manage-views">Manage views</button>':''}<button id="manage-types">Task types</button>
  <button id="manage-clients">Customers</button></div></div></details>
 </div>`;
}
function groupLabel(task){
 if(scope==='Team overview'){
  if(task.status==='Completed')return 'Completed';
  if(deadline(task)&&dueTime(deadline(task))<=Date.now()+86400000)return 'At risk / Due within 24h';
  if(task.owner==='Unassigned')return 'Unassigned';
  if(task.status==='Waiting')return 'Waiting';
  return task.status;
 }
 return {'By urgency':task.status==='Completed'?'Completed':deadline(task)&&dueTime(deadline(task))<Date.now()?'Overdue':task.status==='Waiting'?'Waiting':deadline(task)&&dueTime(deadline(task))<=Date.now()+86400000?'Due within 24h':'Other actions','By group':task.team,'By status':task.status,'By task type':task.taskType||'No type','By client':taskCustomer(task)||'No client',
  'By shipment':shipment(task.shipmentId)?.reference||'Standalone'}[groupBy]||'';
}
function exportTaskReport(){
 const tasks=filtered().filter(task=>view!=='Do next'||task.status!=='Completed');
 const selected=tasks.filter(task=>selectedTasks.has(task.id));
 const report=selected.length?selected:tasks;
 if(!report.length)return toast('No tasks to export.');
 const threads=conversations();
 const rows=[['Task','Customer','References','Type','Department','Owner','Status','Priority','Due','Cutoff','Follow-up','Next action','Linked email subject'],
  ...report.map(task=>[taskHeading(task),taskCustomer(task),taskReferences(task).join(' · '),task.taskType,task.team,task.owner,
   task.status,task.priority,task.due,task.cutoff,task.followUp,nextAction(task),
   threads.find(thread=>thread.taskIds.includes(task.id)&&!thread.latest.deletedAt)?.latest.subject])];
 download('inboxy-task-report.csv',taskReportCsv(rows),'text/csv;charset=utf-8');
}
function taskTable(list){
 const threads=conversations();
 const done=state.tasks.filter(t=>t.status==='Completed').length;
 const counts=scope==='Team overview'?`<div class="notice">${done} completed · ${state.tasks.length-done} pending · ${state.tasks.filter(t=>t.status!=='Completed'&&blockedBy(t,state.tasks).length).length} blocked · ${state.tasks.filter(t=>t.status!=='Completed'&&workQueues.Overdue(t,Date.now())).length} overdue · ${state.tasks.filter(t=>t.status!=='Completed'&&workQueues['Due within 24h'](t,Date.now())&&!workQueues.Overdue(t,Date.now())).length} upcoming<br>${TEAMS.map(name=>esc(name)+' '+state.tasks.filter(t=>t.team===name&&t.status!=='Completed').length).join(' · ')}</div>`:'';
 const bulk=`<div class="actions selection-bar"><label><input type="checkbox" id="select-tasks" ${list.length&&list.every(t=>selectedTasks.has(t.id))?'checked':''}> Select visible</label><span>${list.filter(t=>selectedTasks.has(t.id)).length} selected</span><select id="bulk-owner" aria-label="Assign selected tasks"><option value="">Assign selected…</option>${options(USERS,'')}</select><select id="bulk-status" aria-label="Change selected status"><option value="">Move selected…</option>${options(STATUSES,'')}</select><button id="export-task-report" type="button">Export CSV</button><button class="danger" id="bulk-delete">Delete selected</button></div>`;
 const groups=new Map();
 for(const task of list){const label=groupLabel(task);if(!groups.has(label))groups.set(label,[]);groups.get(label).push(task);}
 if(groupBy==='By urgency'&&scope!=='Team overview'){const order=['Overdue','Due within 24h','Other actions','Waiting','Completed'];const entries=[...groups].sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));groups.clear();for(const [label,tasks] of entries)groups.set(label,tasks);}
 return counts+'<details class="task-bulk-tools" '+(selectedTasks.size?'open':'')+'><summary>Selection & export</summary>'+bulk+'</details>'+([...groups].map(([label,tasks])=>`${label?`<h3 class="task-group-label">${esc(label)} <small>${tasks.length}</small></h3>`:''}<div class="action-list">${tasks.map(t=>`<article class="action-row" tabindex="0" data-task="${esc(t.id)}">
 <input type="checkbox" data-select-task="${esc(t.id)}" aria-label="Select ${esc(t.title)}" ${selectedTasks.has(t.id)?'checked':''}>
 <div class="action-row-copy"><button type="button" class="card-open"><strong>${esc(taskHeading(t))}</strong></button>${linkedEmailSubject(t,threads)}${taskCustomer(t)?`<small class="action-row-customer">${esc(taskCustomer(t))}</small>`:''}<small>${esc([...new Set([...taskReferences(t).filter(ref=>ref!==taskHeading(t)),t.team])].filter(Boolean).join(' · '))}</small>${nextAction(t)&&nextAction(t)!==taskHeading(t)?`<span>${esc(nextAction(t))}</span>`:''}${taskCreatedLabel(t)}</div>
 <div class="action-row-controls"><button data-row-dates="${esc(t.id)}" data-date-kind="deadline" class="${deadline(t)&&dueTime(deadline(t))<Date.now()&&t.status!=='Completed'?'overdue':''}">${esc(t.cutoff?'Cutoff · '+fmt(t.cutoff):t.due?fmt(t.due):'Set date')}</button><button data-row-dates="${esc(t.id)}" data-date-kind="followUp" title="Reminder">${controlIcon('timer')}${t.followUp?esc(fmt(t.followUp)):''}</button><button data-quick-edit="${esc(t.id)}" data-field="owner" title="Assign owner">${esc(t.owner)}</button>${t.owner==='Unassigned'&&myOwner()?'<button data-claim type="button" title="Assign to me">Claim</button>':''}<select data-row-field="status" aria-label="Status">${options(STATUSES,t.status)}</select></div>
 <button class="context-trigger" data-context-task="${esc(t.id)}" aria-label="Task actions" aria-expanded="false" title="Task actions">···</button>
 </article>`).join('')}</div>`).join('')||'<div class="panel empty">No tasks match these filters.</div>');
}
function bindPlanning(){
 if(page!=='workspace')return;
 $('#export-task-report')?.addEventListener('click',exportTaskReport);
 const change=(id,fn)=>$('#'+id)?.addEventListener('change',e=>{fn(e.target.value);selectedTasks.clear();render();});
 change('planning-scope',value=>{scope=value;view='List';});
 change('planning-group',value=>{groupBy=value;scope='All tasks';view='List';});
 change('type-filter',value=>typeFilter=value);
 change('priority-filter',value=>priorityFilter=value);
 change('operation-filter',value=>operationFilter=value);
 change('saved-view',value=>{
  const saved=personalState('saved-views')[value];
  if(!saved)return;
  ({view,scope,groupBy,team,owner,customerFilter,statusFilter,dueFilter,typeFilter,priorityFilter,operationFilter,workQueue,ftzOnly,query}=saved);
 });
 $('#save-view')?.addEventListener('click',()=>{
  const title=prompt('Name this view')?.trim();if(!title)return;
  setPersonalState('saved-views',{...personalState('saved-views'),[title]:{view,scope,groupBy,team,owner,customerFilter,statusFilter,dueFilter,typeFilter,priorityFilter,operationFilter,workQueue,ftzOnly,query}});render();
 });
 $('#manage-views')?.addEventListener('click',()=>{
  const saved=personalState('saved-views');
  openDialog('Saved views',Object.keys(saved).map(title=>`<div class="section-title"><span>${esc(title)}</span><button data-delete-view="${esc(title)}">Remove</button></div>`).join(''));
  document.querySelectorAll('[data-delete-view]').forEach(button=>button.onclick=()=>{
   delete saved[button.dataset.deleteView];setPersonalState('saved-views',saved);$('#detail').close();render();
  });
 });
 $('#manage-types')?.addEventListener('click',typeDirectory);
 $('#manage-clients')?.addEventListener('click',clientDirectory);
 const visible=()=>filtered().filter(t=>view!=='Do next'||t.status!=='Completed');
 const ids=()=>visible().filter(t=>selectedTasks.has(t.id)).map(t=>t.id);
 $('#select-tasks')?.addEventListener('change',e=>{visible().forEach(t=>e.target.checked?selectedTasks.add(t.id):selectedTasks.delete(t.id));render();});
 document.querySelectorAll('[data-select-task]').forEach(control=>control.onchange=()=>{control.checked?selectedTasks.add(control.dataset.selectTask):selectedTasks.delete(control.dataset.selectTask);render();});
 document.querySelectorAll('[data-row-field],[data-claim]').forEach(control=>{
  const task=state.tasks.find(t=>t.id===control.closest('[data-task]').dataset.task);
  if(control.hasAttribute('data-claim'))control.onclick=()=>editRows([task.id],'owner',myOwner());
  else control.onchange=()=>editRows([task.id],control.dataset.rowField,control.value);
 });
 document.querySelectorAll('[data-row-dates]').forEach(button=>button.onclick=()=>rowDates(button));
 $('#bulk-owner')?.addEventListener('change',e=>editRows(ids(),'owner',e.target.value));
 $('#bulk-status')?.addEventListener('change',e=>editRows(ids(),'status',e.target.value));
 $('#bulk-delete')?.addEventListener('click',()=>confirmTaskDeletion(ids()));
}
function editRows(ids,key,value){
 if(!ids.length){render();return toast('Select at least one task.');}
 if(!value&&key!=='waitingOn')return;
 const skipped=[];
 for(const id of ids){
  const task=state.tasks.find(t=>t.id===id);
  if(!task)continue;
  const {owner:previousOwner,team:previousTeam}=task;
  if(key==='status'){
   const issue=moveTask(state.tasks,id,value);
   if(issue){skipped.push(task.title+' · '+issue);continue;}
  }else if(key==='team')setTaskGroup(state.tasks,task,value);
  else task[key]=value.trim();
  if(key==='priority')task.priorityOverride=true;
  if(key==='owner'||key==='team')recordTaskRouting(task,previousOwner,previousTeam);
  else activity(task,'Updated '+(key==='waitingOn'?'waiting on':key));
 }
 save();render();
 if(skipped.length)toast(skipped.join(' / '));
}
function confirmTaskDeletion(ids){
 if(!ids.length)return toast('Select at least one task.');
 const selected=new Set(ids);
 const chosen=new Set(selected);
 const children=new Map();
 for(const task of state.tasks){
  if(!children.has(task.parentId))children.set(task.parentId,[]);
  children.get(task.parentId).push(task.id);
 }
 for(const id of chosen)for(const child of children.get(id)||[])chosen.add(child);
 const extra=chosen.size-selected.size;
 openDialog('Delete '+(chosen.size===1?'task':chosen.size+' tasks'),
  `<p>${extra?`This includes ${extra} subtask${extra===1?'':'s'}. `:''}Task history will be deleted. Linked emails stay in the inbox.</p>`,
  '<button type="button" data-cancel-delete>Cancel</button><button class="danger" id="confirm-delete-tasks">Delete permanently</button>');
 $('[data-cancel-delete]').onclick=()=>$('#detail').close();
 $('#confirm-delete-tasks').onclick=()=>{
  state.tasks=state.tasks.filter(t=>!chosen.has(t.id));
  for(const task of state.tasks){
   task.dependencies=task.dependencies.filter(id=>!chosen.has(id));
  }
  for(const email of state.emails){
   email.taskIds=taskLinks(email).filter(id=>!chosen.has(id));email.taskId=null;
  }
  chosen.forEach(id=>{selectedTasks.delete(id);actionDrafts.delete(id);});save();$('#detail').close();render();
 };
}
function typeDirectory(){
 openDialog('Task types',`<div class="inline-form"><input id="type-name" maxlength="60" placeholder="New task type" aria-label="New task type"><button id="add-type">Add</button></div>
 ${state.taskTypes.map((type,i)=>`<div class="inline-form"><input data-type-name="${i}" aria-label="Rename ${esc(type)}" maxlength="60" value="${esc(type)}"><button data-delete-type="${i}" class="danger">Delete</button></div>`).join('')}`);
 const update=(value,index)=>{
  const previous=state.taskTypes[index],name=value.trim();
  if(name&&state.taskTypes.some((type,i)=>i!==index&&name.toLowerCase()===type.toLowerCase()))return toast('That type already exists.');
  if(previous){
   if(name)state.taskTypes[index]=name;else state.taskTypes.splice(index,1);
   state.tasks.filter(t=>t.taskType===previous).forEach(t=>t.taskType=name);
   if(typeFilter===previous)typeFilter=name;
  }else if(name)state.taskTypes.push(name);else return;
  save();render();typeDirectory();
 };
 $('#add-type').onclick=()=>update($('#type-name').value,-1);
 document.querySelectorAll('[data-type-name]').forEach(input=>input.onchange=()=>{if(input.value.trim())update(input.value,+input.dataset.typeName);});
 document.querySelectorAll('[data-delete-type]').forEach(button=>button.onclick=()=>update('',+button.dataset.deleteType));
}
function customerDirectoryHTML(){
 return `<div class="customer-directory"><div class="customer-directory-top"><input type="search" id="customer-directory-search" placeholder="Search customers" aria-label="Search customers" value="${esc(page==='customers'?query:'')}"><button class="primary" id="new-client">＋ Add customer</button></div>
 <div class="customer-rows">${[...state.clients].sort((a,b)=>a.name.localeCompare(b.name)).map(c=>`<div class="client-row customer-record" data-client-name="${esc(c.name.toLowerCase())}"><button data-client-work="${esc(c.id)}">${esc(c.name)}</button><button data-edit-client="${esc(c.id)}" aria-label="Edit ${esc(c.name)}">⋯</button></div>`).join('')}</div>
 <p class="muted" id="no-customers" hidden>No matching customers.</p>
 ${state.shipments.length?`<details class="quick-more"><summary>Operation records · ${state.shipments.length}</summary>${shipmentsHTML()}</details>`:''}</div>`;
}
function clientDirectory(){
 openDialog('Customers',customerDirectoryHTML());
 bindCustomerDirectory($('#detail'));
}
function bindCustomerDirectory(root){
 const search=root.querySelector('#customer-directory-search');
 const filter=()=>{
  const text=search.value.trim().toLowerCase();
  let matches=0;
  for(const row of root.querySelectorAll('[data-client-name]')){
   row.hidden=!row.dataset.clientName.includes(text);
   if(!row.hidden)matches++;
  }
  root.querySelector('#no-customers').hidden=matches>0;
 };
 search.oninput=filter;
 filter();
 root.querySelector('#new-client').onclick=()=>clientEditor(undefined,search.value.trim());
 root.querySelectorAll('[data-edit-client]').forEach(b=>b.onclick=()=>clientEditor(b.dataset.editClient));
 root.querySelectorAll('[data-client-work]').forEach(b=>b.onclick=()=>customerDetail(b.dataset.clientWork));
 root.querySelectorAll('[data-shipment]').forEach(b=>b.onclick=()=>operationDetail(b.dataset.shipment));
 root.querySelectorAll('[data-customer]').forEach(b=>b.onclick=()=>customerView(b.dataset.customer));
 root.querySelectorAll('[data-edit-shipment]').forEach(b=>b.onclick=()=>shipmentEditor(b.dataset.editShipment));
}
function customerDetail(id){
 const client=state.clients.find(c=>c.id===id);
 openDialog(esc(client.name),`<div class="section-title"><h3>Operations</h3><button id="client-new-operation">New shipment</button></div>${state.shipments.filter(s=>s.clientId===client.id||s.customer===client.name).map(s=>`<p><button data-open-operation="${esc(s.id)}">${esc(s.reference)}</button></p>`).join('')}<h3>Tasks</h3>${state.tasks.filter(isBoardTask).filter(t=>taskCustomer(t)===client.name).map(t=>`<p><button data-client-task="${esc(t.id)}">${esc(taskHeading(t))}</button>${handoffParent(t)?' · '+esc(t.title):''} ${esc(t.status)}</p>`).join('')}`);
 $('#client-new-operation').onclick=()=>shipmentEditor(null,id);
 document.querySelectorAll('[data-client-task]').forEach(button=>button.onclick=()=>taskDetail(button.dataset.clientTask));
 document.querySelectorAll('[data-open-operation]').forEach(button=>button.onclick=()=>operationDetail(button.dataset.openOperation));
}
function findCustomer(name){
 return state.clients.find(client=>client.name.toLowerCase()===name.trim().toLowerCase());
}
function addCustomer(name){
 const existing=findCustomer(name);
 if(existing)return existing;
 const client={id:uid(),name,domain:'',service:''};
 state.clients.push(client);
 return client;
}
function customerPicker(id,{composer=false,label=''}={}){
 return `<details class="customer-picker"><summary><span data-picked-customer>${esc(state.clients.find(c=>c.id===id)?.name||label||'＋ Add customer')}</span></summary>
  <input type="hidden" name="customerChoice" value="${esc(id)}"><div class="customer-picker-panel">
  <input type="search" data-customer-query maxlength="120" aria-label="Customer name" placeholder="Type a customer name" autocomplete="off">
  <div data-customer-matches></div>${id&&!composer?'<button type="button" data-remove-customer>Remove customer</button>':''}</div></details>`;
}
function setCustomerChoice(root,id){
 const picker=root.querySelector('.customer-picker');
 picker.querySelector('[name=customerChoice]').value=id;
 picker.querySelector('[data-picked-customer]').textContent=state.clients.find(c=>c.id===id)?.name||'＋ Add customer';
}
function bindCustomerPicker(root,onSelect){
 const picker=root.querySelector('.customer-picker');
 const input=picker.querySelector('[data-customer-query]'),matches=picker.querySelector('[data-customer-matches]');
 const select=id=>{setCustomerChoice(root,id);picker.open=false;onSelect(id);};
 const createAndSelect=name=>{const client=addCustomer(name);if(root.matches('form'))save();select(client.id);};
 const update=()=>{
  const name=input.value.trim(),found=findCustomer(name);
  matches.replaceChildren();
  const add=(label,callback)=>{
   const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=callback;matches.append(button);
  };
  for(const client of state.clients.filter(c=>c.name.toLowerCase().includes(name.toLowerCase())).slice(0,8))add(client.name,()=>select(client.id));
  if(name&&!found)add('Save “'+name+'” as customer',()=>createAndSelect(name));
 };
 picker.ontoggle=()=>{if(picker.open){update();input.focus();}};
 input.oninput=update;
 input.onkeydown=event=>{
  if(event.key!=='Enter')return;
  event.preventDefault();
  const name=input.value.trim();
  if(!name)return;
  createAndSelect(name);
 };
 picker.querySelector('[data-remove-customer]')?.addEventListener('click',()=>select(''));
}
function clientEditor(id,suggestedName=''){
 const client=state.clients.find(c=>c.id===id);
 openDialog(client?'Edit customer':'Add customer',`<div class="task-properties">
  <label class="field">Name<input id="client-name" maxlength="120" value="${esc(client?.name||suggestedName.slice(0,120))}"></label>
  <details class="quick-more"><summary>Optional details</summary><label class="field">Email domain<input id="client-domain" maxlength="150" placeholder="example.com" value="${esc(client?.domain)}"></label>
  <label class="field">Service commitments<input id="client-service" maxlength="240" value="${esc(client?.service)}"></label></details>
 </div>`,`${client?'<button class="danger" id="delete-client">Delete client</button>':''}<button class="primary" id="save-client">Save customer</button>`);
 $('#save-client').onclick=()=>{
  const name=$('#client-name').value.trim(),domain=$('#client-domain').value.trim().toLowerCase();
  if(!name||state.clients.some(c=>c.id!==id&&(c.name.toLowerCase()===name.toLowerCase()||(domain&&c.domain===domain))))return toast('Enter a unique name and email domain.');
  if(domain&&!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain))return toast('Enter a domain such as example.com.');
  const values={name,domain,service:$('#client-service').value.trim()};
  if(client)Object.assign(client,values);else Object.assign(addCustomer(name),values);
  if(page==='customers')query='';
  save();render();if(page==='customers')$('#detail').close();else clientDirectory();
 };
 $('#client-name').onkeydown=event=>{if(event.key==='Enter')$('#save-client').click();};
 $('#client-name').focus();
 $('#delete-client')?.addEventListener('click',()=>{
  if(!confirm('Delete this client? Its name stays on linked tasks and operations.'))return;
  for(const item of [...state.tasks,...state.shipments])if(item.clientId===id){item.customer=client.name;item.clientId='';}
  state.clients=state.clients.filter(c=>c.id!==id);save();render();if(page==='customers')$('#detail').close();else clientDirectory();
 });
}
function addMailLink(message,id){
 message.taskIds=[...new Set([...taskLinks(message),id])];
 message.taskId??=id;
}
function mailTypeLabel(message){
 const type=suggestTaskType(message.subject,state.taskTypes);
 return type?`<span class="smart-label">${esc(type)}</span>`:'';
}
function suggestedMailTask(thread){
 const {latest}=thread;
 const subject=latest.subject||'';
 const reference=mailSuggestions(latest,state).ourReference;
 const matches=state.tasks.filter(task=>task.status!=='Completed'&&isBoardTask(task)&&
  [...taskReferences(task),/^[A-Z]{2,8}[- ]?\d[A-Z0-9-]*$/i.test(task.title)?task.title:''].some(ref=>exactReferenceIn(subject,ref)||exactReferenceIn(reference,ref)));
 return matches.length===1?matches[0]:null;
}
function startEmailTask(message,title,requestKey,returnToInbox=false){
 const {requests,...suggested}=mailSuggestions(message,state);
 if(!title&&requests.length===1)title=requests[0];
 if(!suggested.shipmentId){
  const matches=state.shipments.filter(item=>exactReferenceIn(message.subject,item.reference));
  if(matches.length===1){
   suggested.shipmentId=matches[0].id;
   suggested.ourReference||=matches[0].reference;
  }
 }
 const clientId=shipment(suggested.shipmentId)?.clientId;
 if(clientId)suggested.clientId=clientId;
 const taskType=suggestTaskType(title||message.subject,state.taskTypes)||(requests.length<2?suggestTaskType(message.subject,state.taskTypes):'');
 const teams={'AES filing':'Ops',Pickup:'Ops',Documentation:'Ops','Inventory report':'Warehouse','Cargo release':'Warehouse'};
 const department=TEAMS.includes(teams[taskType])?teams[taskType]:'';
 const assignees=state.groups.find(item=>item.name===department)?.members||[];
 mailActionDraft={...suggested,taskType,title,requestKey,returnToInbox,...(department?{team:department}:{}),...(assignees.length===1?{owner:assignees[0]}:{})};
 captureEmailId=message.id;render();$('#inline-capture input').focus();
}
function composerSuggestions(draft){
 const values=[['Client',state.clients.find(c=>c.id===draft.clientId)?.name],['Operation',shipment(draft.shipmentId)?.reference],
  ['Our ref',draft.ourReference],['Customer ref',draft.customerReference],['Type',draft.taskType],
  ['Requested by',draft.due&&fmt(draft.due)],['Cutoff',draft.cutoff&&fmt(draft.cutoff)]];
 const text=values.filter(([,value])=>value).map(([label,value])=>label+' · '+value).join('  |  ');
 return text?`<label class="check-row"><input type="checkbox" name="applySuggestions" checked> Use suggestions</label><small>${esc(text)}</small>
 ${draft.due||draft.cutoff?`<label class="check-row"><input type="checkbox" name="applySuggestedDates"> Include suggested dates</label>`:''}
 <details class="quick-more"><summary>Correct suggestions</summary><div class="task-properties">
 ${values.map(([label],index)=>{
  const key=['clientId','shipmentId','ourReference','customerReference','taskType','due','cutoff'][index];
  const choices={clientId:clientOptions(draft.clientId),shipmentId:operationOptions(draft.shipmentId),
   taskType:options(['',...state.taskTypes],draft.taskType)}[key];
  const control=choices?`<select data-suggested-field="${key}">${choices}</select>`:
   `<input data-suggested-field="${key}" type="${['due','cutoff'].includes(key)?'datetime-local':'text'}" maxlength="120" value="${esc(draft[key])}">`;
  return `<label class="field">${label}${control}</label>`;
 }).join('')}</div></details>`:'';
}
function emailUpdateCandidates(thread){
 const suggested=mailSuggestions(thread.latest,state);
 return state.tasks.filter(t=>thread.taskIds.includes(t.id)||t.status!=='Completed'&&(
  (suggested.shipmentId&&t.shipmentId===suggested.shipmentId)||
  (suggested.ourReference&&taskReferences(t).some(ref=>ref.toLowerCase()===suggested.ourReference.toLowerCase()))
 ));
}
function emailReview(message,tasks){
 const {requests}=mailSuggestions(message,state);
 if(!requests.length)return '';
 return `<details class="quick-more" open><summary>Review requests · ${requests.length}</summary>${requests.map((request,index)=>{
  const existing=state.tasks.find(task=>task.requestKey===message.id+':'+index);
  return `<div class="request-row"><span>${esc(request)}</span>${existing?'<small>Task already created</small>':tasks.length?`<button data-review-request="${index}">Review update</button><button data-new-request="${index}">New action</button>`:`<button data-new-request="${index}">Create action</button>`}</div>`;
 }).join('')}</details>`;
}
function archiveConversations(keys){
 if(!keys.length)return;
 const selected=new Set(keys),metadata=personalState('inbox-view');
 const restoring=inboxFilter==='Archived';
 for(const thread of conversations()){
  if(!selected.has(thread.key))continue;
  if(restoring)delete metadata[thread.key];
  else metadata[thread.key]={latestId:thread.latest.id};
 }
 if(!setPersonalState('inbox-view',metadata))return;
 selectedThreads.clear();if(mailReading&&inboxFilter==='Inbox')nextInboxMessage(keys[0]);else mailReading=false;render();
 toast(restoring?'Moved out of archive':'Archived in Inboxy');
}
function bindEmailActions(thread,tasks){
 const chosen=()=>[...document.querySelectorAll('[data-select-mail]:checked')].map(control=>control.dataset.selectMail);
 const trash=inboxFilter==='Trash';
 const bulk=$('#bulk-mail-action');
 const changeTrash=(keys)=>{
  if(!keys.length)return toast('Select one or more conversations.');
  const now=new Date().toISOString();
  for(const mail of state.emails)if(keys.includes(mailKey(mail)))mail.deletedAt=trash?'':now;
  selectedThreads.clear();mailReading=false;captureEmailId='';mailActionDraft=null;save();render();
  toast(trash?'Conversation restored':'Moved to Inboxy Trash');
 };
 if(bulk)bulk.onclick=()=>changeTrash(chosen());
 $('#bulk-email-archive')?.addEventListener('click',()=>archiveConversations(chosen()));
 if($('#select-mail'))$('#select-mail').onchange=event=>{
  document.querySelectorAll('[data-select-mail]').forEach(control=>event.target.checked?selectedThreads.add(control.dataset.selectMail):selectedThreads.delete(control.dataset.selectMail));render();
 };
 document.querySelectorAll('[data-select-mail]').forEach(control=>control.onchange=()=>{control.checked?selectedThreads.add(control.dataset.selectMail):selectedThreads.delete(control.dataset.selectMail);
 const key=control.dataset.selectMail;render();
 [...document.querySelectorAll('[data-select-mail]')].find(input=>input.dataset.selectMail===key)?.focus({preventScroll:true});
 });
 if(!thread)return;
 const email=thread.latest;
 $('#email-trash').onclick=()=>changeTrash([thread.key]);
 const suggestions=mailSuggestions(email,state);
 document.querySelectorAll('[data-new-request]').forEach(button=>button.onclick=()=>startEmailTask(email,suggestions.requests[+button.dataset.newRequest],email.id+':'+button.dataset.newRequest));
 document.querySelectorAll('[data-review-request]').forEach(button=>button.onclick=()=>reviewRequest(email,tasks,suggestions,suggestions.requests[+button.dataset.reviewRequest]));
 $('#email-link-operation')?.addEventListener('click',()=>{
  openDialog('Link operation',`<select id="mail-operation" aria-label="Operation">${operationOptions('')}</select>`,'<button class="primary" id="confirm-mail-operation">Link</button>');
  $('#confirm-mail-operation').onclick=()=>{
   const id=$('#mail-operation').value;if(!id)return toast('Choose an operation.');
   email.shipmentIds=[...new Set([...(email.shipmentIds||[]),id])];save();$('#detail').close();render();
  };
 });
 $('#email-edit')?.addEventListener('click',()=>{
  openDialog('Captured email',`<label class="field">Sender<input id="mail-edit-from" value="${esc(email.from)}"></label><label class="field">Subject<input id="mail-edit-subject" value="${esc(email.subject)}"></label><label class="field">Message<textarea id="mail-edit-body">${esc(email.body)}</textarea></label>`,'<button id="save-email-edits" class="primary">Save</button>');
  $('#save-email-edits').onclick=()=>{
   const from=$('#mail-edit-from').value.trim(),subject=$('#mail-edit-subject').value.trim();
   if(!from||!subject)return toast('Enter the sender and subject.');
   Object.assign(email,{from,subject,body:$('#mail-edit-body').value});save();$('#detail').close();render();
  };
 });
 bindAttachments();
}
function reviewRequest(email,tasks,suggestions,request){
 openDialog('Review customer instructions',`<div class="note"><strong>${esc(email.subject)}</strong><small>${esc(email.from)} · ${esc(fmt(email.date))}</small><p>${esc(request)}</p></div>
  <label class="field">Apply to<select id="update-target">${tasks.map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select></label><div id="proposed-updates"></div>`,'<button id="apply-mail-update" class="primary">Apply selected changes</button>');
 const current=()=>tasks.find(t=>t.id===$('#update-target').value);
 const values={nextAction:request.slice(0,180),due:suggestions.due,cutoff:suggestions.cutoff};
 const labels={nextAction:'Next action',due:'Requested by',cutoff:'Hard cutoff'};
 const show=()=>$('#proposed-updates').innerHTML=Object.entries(values).filter(([key,value])=>value&&current()[key]!==value).map(([key,value])=>`<label class="check-row"><input type="checkbox" data-confirm-change="${key}"><span><strong>${labels[key]}</strong><br>Current: ${esc(current()[key]||'—')}<br>Proposed: ${esc(value)}</span></label>`).join('')||'<p>No changes detected.</p>';
 $('#update-target').onchange=show;show();
 $('#apply-mail-update').onclick=()=>{
  const selected=[...document.querySelectorAll('[data-confirm-change]:checked')];
  if(!selected.length)return toast('Select the changes to apply.');
  const task=current();
  for(const checkbox of selected){const key=checkbox.dataset.confirmChange;task[key]=values[key];}
  addMailLink(email,task.id);task.mailReviewedAt=new Date().toISOString();
  const changes=selected.map(box=>labels[box.dataset.confirmChange]).join(', ');
  activity(task,'Approved '+changes+' from “'+email.subject+'”');
  task.activity[0].emailId=email.id;
  save();render();taskDetail(task.id);
 };
}
function linkShipmentConversations(id){
 const item=shipment(id);
 if(!item)return;
 const candidates=conversations().filter(thread=>!thread.latest.deletedAt&&!thread.shipmentIds.includes(id));
 openDialog('Link emails',`<form id="shipment-email-form">
  ${candidates.length?`<label class="field">Search conversations<input type="search" id="shipment-email-search" placeholder="Subject or sender"></label>
  <div class="shipment-email-options">${candidates.map(thread=>`<label class="check-row" data-shipment-email-choice><input type="checkbox" name="conversation" value="${esc(thread.key)}"><span><strong>${esc(thread.latest.subject||'No subject')}</strong><small>${esc(thread.latest.from)} · ${esc(fmt(thread.latest.date))}</small></span></label>`).join('')}</div>
  <p id="shipment-email-empty" class="muted" hidden>No matching conversations.</p>`:'<p>No available conversations to link. Sync or capture emails in Inbox first.</p>'}
 </form>`,`<button id="shipment-email-back">Back</button>${candidates.length?'<button class="primary" form="shipment-email-form" type="submit">Link selected emails</button>':''}`);
 $('#shipment-email-back').onclick=()=>operationDetail(id);
 const form=$('#shipment-email-form');
 const search=$('#shipment-email-search');
 if(search)search.oninput=()=>{
  const query=search.value.trim().toLowerCase();
  const choices=[...form.querySelectorAll('[data-shipment-email-choice]')];
  for(const choice of choices)choice.hidden=!choice.textContent.toLowerCase().includes(query);
  $('#shipment-email-empty').hidden=choices.some(choice=>!choice.hidden);
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const selected=new Set(new FormData(form).getAll('conversation'));
  if(!selected.size)return toast('Select at least one conversation.');
  for(const thread of conversations().filter(thread=>selected.has(thread.key)&&!thread.latest.deletedAt&&!thread.shipmentIds.includes(id))){
   thread.latest.shipmentIds=[...(thread.latest.shipmentIds||[]),id];
  }
  save();render();operationDetail(id);
 };
}
function operationDetail(id){
 const operation=shipment(id);if(!operation)return;
 const tasks=state.tasks.filter(task=>task.shipmentId===id);
 const threads=conversations().filter(thread=>thread.shipmentIds.includes(id)||tasks.some(task=>thread.taskIds.includes(task.id)));
 openDialog(esc(operation.reference),`<p class="muted">${esc(state.clients.find(c=>c.id===operation.clientId)?.name||operation.customer)} · ${esc(operation.route)}</p>
  ${shipmentSchedule(operation)}${shipmentBooking(operation)}
  <h3>Tasks</h3>${tasks.map(t=>`<div class="section-title"><button data-operation-task="${esc(t.id)}">${esc(taskHeading(t))}</button>${handoffParent(t)?' · '+esc(t.title):''}<small>${esc(t.owner)} · ${esc(t.status)}</small></div>`).join('')||'<p>No tasks yet.</p>'}
  <div class="section-title"><h3>Documents</h3><button id="add-operation-document">Link document</button></div>
  ${(operation.documents||[]).filter(doc=>safeDocumentURL(doc.url)).map(doc=>`<div class="section-title"><a href="${esc(doc.url)}" target="_blank" rel="noopener noreferrer">${esc(doc.name)}</a><button data-edit-document="${esc(doc.id)}">Edit</button></div>`).join('')||'<p>No document links yet.</p>'}
  <div class="section-title"><h3>Conversations and attachments</h3><button id="link-shipment-emails">Link emails</button></div>${threads.map(thread=>`<div class="note"><button data-operation-email="${esc(thread.latest.id)}">${esc(thread.latest.subject)}</button>${thread.messages.map(attachmentButtons).join('')}</div>`).join('')||'<p>No conversations linked.</p>'}
  <h3>Recent activity</h3>${tasks.flatMap(t=>t.activity.map(item=>({...item,title:t.title}))).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20).map(item=>`<p class="muted">${esc(item.title)} · ${esc(item.text)} · ${esc(fmt(item.date))}</p>`).join('')||'<p>No activity yet.</p>'}`,
  '<button id="operation-edit">Edit shipment</button><button id="operation-all">View task list</button><button id="operation-batch">Add tasks in bulk</button><button id="operation-task" class="primary">Add task</button>');
 const showWork=()=>{page='workspace';operationFilter=id;team='All teams';owner='All owners';scope='All tasks';view='List';query=customerFilter=statusFilter=priorityFilter=typeFilter=dueFilter=workQueue='';ftzOnly=attention=false;$('#detail').close();render();};
 $('#operation-edit').onclick=()=>shipmentEditor(id);
 $('#link-shipment-emails').onclick=()=>linkShipmentConversations(id);
 $('#add-operation-document').onclick=()=>documentEditor(operation);
 document.querySelectorAll('[data-edit-document]').forEach(button=>button.onclick=()=>documentEditor(operation,button.dataset.editDocument));
 $('#operation-all').onclick=showWork;
 $('#operation-batch').onclick=()=>shipmentEditor(id,'',true);
 $('#operation-task').onclick=()=>{showWork();focusComposer();};
 document.querySelectorAll('[data-operation-task]').forEach(button=>button.onclick=()=>taskDetail(button.dataset.operationTask));
 document.querySelectorAll('[data-operation-email]').forEach(button=>button.onclick=()=>openInboxMessage(button.dataset.operationEmail));
 bindAttachments();
}
function openInboxMessage(id){
 const thread=conversations().find(item=>item.messages.some(message=>message.id===id));
 if(!thread)return;
 selectedEmail=id;mailReading=true;captureEmailId='';mailActionDraft=null;mailQuery='';
 inboxFilter=thread.latest.deletedAt?'Trash':personalState('inbox-view')[thread.key]?.latestId===thread.latest.id?'Archived':thread.taskIds.length?'Linked':'Inbox';
 $('#detail').close();page='inbox';render();
}
function safeDocumentURL(value){
 try{return new URL(value).protocol==='https:';}catch{return false;}
}
function documentEditor(operation,id){
 const documentLink=(operation.documents||[]).find(item=>item.id===id);
 openDialog(documentLink?'Edit document link':'Link document',`<label class="field">Name<input id="document-name" maxlength="120" value="${esc(documentLink?.name)}"></label><label class="field">HTTPS link<input id="document-url" type="url" value="${esc(documentLink?.url)}"></label>`,
 `${documentLink?'<button class="danger" id="delete-document">Remove link</button>':''}<button id="save-document" class="primary">Save link</button>`);
 const done=()=>{save();render();operationDetail(operation.id);};
 $('#save-document').onclick=()=>{
  const name=$('#document-name').value.trim(),url=$('#document-url').value.trim();
  if(!name||!safeDocumentURL(url))return toast('Enter a document name and an HTTPS link.');
  operation.documents??=[];
  if(documentLink)Object.assign(documentLink,{name,url});else operation.documents.push({id:uid(),name,url});
  done();
 };
 $('#delete-document')?.addEventListener('click',()=>{operation.documents=operation.documents.filter(item=>item.id!==id);done();});
}
function attachmentButtons(message){
 return (message.attachments||[]).map((file,index)=>`<button data-attachment="${esc(message.id)}" data-attachment-index="${index}">${esc(file.name)} ↓</button>`).join('');
}
function bindAttachments(){
 document.querySelectorAll('[data-attachment]').forEach(button=>button.onclick=async()=>{
  const email=state.emails.find(item=>item.id===button.dataset.attachment);
  button.disabled=true;
  try{
   const {data,name}=await mailAction('attachment',{connection:email.connectionId,email:email.id,index:+button.dataset.attachmentIndex});
   const bytes=Uint8Array.from(atob(data.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0));
   download(name,bytes,'application/octet-stream');
  }catch(error){toast(error.message);}finally{button.disabled=false;}
 });
}
function rowDates(button){
 const task=state.tasks.find(t=>t.id===button.dataset.rowDates);
 const labels={due:'Requested by',cutoff:'Hard cutoff',followUp:'Follow-up reminder'};
 const fields=button.dataset.dateKind==='deadline'?['cutoff']:['followUp'];
 const requested=button.dataset.dateKind==='deadline'?`<label class="field">Requested date<input id="requested-date" type="date" value="${esc(task.due?.slice(0,10))}"></label><label class="field">Requested time (optional)<input id="requested-time" type="time" value="${esc(task.due?.slice(11,16))}"></label>`:'';
 openDialog(esc(task.title),`<div class="task-properties">${requested}${fields.map(key=>`<label class="field">${labels[key]}<input data-date-property="${key}" type="datetime-local" value="${esc(task[key])}"></label>`).join('')}</div>`,'<button class="primary" id="save-row-dates">Save dates</button>');
 $('#save-row-dates').onclick=()=>{
  if(requested){
   const date=$('#requested-date').value,time=$('#requested-time').value;
   const next=date&&time?date+'T'+time:date;
   if(next!==(task.due||'')){task.due=next;activity(task,'Updated requested deadline');}
  }
  for(const input of document.querySelectorAll('[data-date-property]')){
   const key=input.dataset.dateProperty;
   if((task[key]||'')===input.value)continue;
   task[key]=input.value;activity(task,'Updated '+labels[key].toLowerCase());
  }
  save();$('#detail').close();render();
 };
}
