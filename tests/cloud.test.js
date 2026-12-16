import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['app.js'],bundle:true,format:'iife',write:false});
const source=bundle.outputFiles[0].text;
async function app(session=false,fixture={},email='operator@example.invalid',role='owner'){
 const dom=new JSDOM('<div id="app"></div><dialog id="detail"></dialog><div id="toast"></div>',{url:'https://n10ai.github.io/N10-inboxy/',runScripts:'dangerously',pretendToBeVisual:true});
 const w=dom.window;w.structuredClone=structuredClone;w.Response=Response;w.Headers=Headers;w.Request=Request;w.scrollTo=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const requests=[];let revision=0;const templates=new Map();
 const snapshot={version:1,revision:0,groups:[{id:'ops',name:'Ops',description:'',members:[]}],people:[],tasks:[],shipments:[],emails:[],drafts:[],...fixture};
 if(session){w.localStorage.setItem('sb-hifqekelvzgquuputfzd-auth-token',JSON.stringify({access_token:'test-token',refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'10000000-0000-4000-8000-000000000001',email}}));w.localStorage.setItem('inboxy.selectedWorkspace','20000000-0000-4000-8000-000000000001');}
 w.fetch=async(url,opts={})=>{requests.push({url:String(url),body:opts.body});let data=null;const path=new URL(url).pathname;
 if(path.endsWith('/inboxy-mail'))data={providers:{gmail:{label:'Gmail',configured:false,callback:'https://callback.invalid',clientIdSecret:'GOOGLE_MAIL_CLIENT_ID',clientSecretSecret:'GOOGLE_MAIL_CLIENT_SECRET'}},connections:[]};
 else if(path.endsWith('/workspaces'))data=[{id:'20000000-0000-4000-8000-000000000001',name:'Test Operations',revision}];
 else if(path.endsWith('/workspace_members'))data={role};
 else if(path.endsWith('/workspace_access'))data=[];
 else if(path.endsWith('/workflow_templates')){if(opts.method==='POST'){const row=JSON.parse(opts.body);templates.set(row.name,row.steps);}data=[...templates].map(([name,steps])=>({name,steps}));}
 else if(path.endsWith('/inboxy_load'))data={...snapshot,revision};
 else if(path.endsWith('/inboxy_save')){const body=JSON.parse(opts.body);assert.equal(body.expected_revision,revision);Object.assign(snapshot,body.snapshot);data=++revision;}
 return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});};
 w.eval(source);await new Promise(r=>setTimeout(r,100));return {dom,w,requests,snapshot};
}
test('signed-out users see auth and can explore the local demo',async()=>{const {dom,w}=await app();try{assert.match(w.document.querySelector('h1').textContent,/Every handoff/);assert.ok(w.document.querySelector('#auth-form'));w.document.querySelector('#demo-mode').click();assert.equal(w.document.querySelector('h1').textContent,'Operations inbox');assert.equal(w.document.querySelector('#account-access').textContent,'Sign in');}finally{dom.window.close();}});
test('signed-in workspace loads without sample tasks and saves a quick task',async()=>{const {dom,w,requests,snapshot}=await app(true);try{assert.equal(w.document.querySelector('h1').textContent,'Operations inbox');assert.match(w.document.querySelector('.workspace').textContent,/Test Operations/);assert.equal(snapshot.tasks.length,0);w.document.querySelector('#new-task').click();const form=w.document.querySelector('#inline-capture');assert.equal(w.document.querySelector('#detail').open,false);assert.equal(w.document.activeElement,form.elements.title);form.elements.title.value='Wrap pallet 3';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,100));assert.equal(snapshot.tasks[0].title,'Wrap pallet 3');assert.ok(requests.some(r=>r.url.endsWith('/rpc/inboxy_save')));assert.equal(w.localStorage.getItem('inboxy.workspace.v1'),null);}finally{dom.window.close();}});

test('group editor customizes color and icon, and empty-group deletion works in the UI',async()=>{const {dom,w}=await app();try{w.document.querySelector('#demo-mode').click();w.document.querySelector('[data-page="groups"]').click();w.document.querySelector('#new-group').click();const form=w.document.querySelector('#group-form');form.elements.name.value='Dispatch';form.elements.color.value='#225588';form.elements.icon.value='◈';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));const saved=JSON.parse(w.localStorage.getItem('inboxy.workspace.v1'));const group=saved.groups.find(g=>g.name==='Dispatch');assert.equal(group.color,'#225588');assert.equal(group.icon,'◈');w.document.querySelector(`[data-edit-group="${group.id}"]`).click();w.document.querySelector('#delete-group').click();w.document.querySelector('#delete-group-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));assert.equal(JSON.parse(w.localStorage.getItem('inboxy.workspace.v1')).groups.some(g=>g.id===group.id),false);}finally{dom.window.close();}});
test('email connections show missing setup and an actionable setup guide',async()=>{const {dom,w}=await app(true);try{w.document.querySelector('[data-page="settings"]').click();w.document.querySelector('[data-settings-tab="Connections"]').click();await new Promise(r=>setTimeout(r,100));assert.match(w.document.querySelector('#mail-integrations').textContent,/Provider setup needed/);assert.equal(w.document.querySelector('[data-mail-connect]').disabled,true);w.document.querySelector('[data-mail-setup]').click();assert.match(w.document.querySelector('#detail').textContent,/GOOGLE_MAIL_CLIENT_SECRET/);}finally{dom.window.close();}});

test('pickup workflow creates selected subtasks and checks them off from the parent', async () => {
 const {dom,w,snapshot}=await app(true);
 try {
  w.document.querySelector('#new-task').click();
  const form=w.document.querySelector('#inline-capture');
  form.elements.title.value='Pickup for ABC Imports';
  form.elements.workflow.value='Pickup';
  form.elements.workflow.dispatchEvent(new w.Event('change'));
  assert.equal(form.elements.workflowStep.length,3);
  form.elements.workflowStep[2].checked=false;
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(r=>setTimeout(r,100));
  const [parent,...steps]=snapshot.tasks;
  assert.equal(steps.length,2);
  assert.ok(steps.every(step=>step.parentId===parent.id && step.team===parent.team));
  w.document.querySelector(`[data-task="${parent.id}"]`).click();
  w.document.querySelector(`[data-complete-child="${steps[0].id}"]`).click();
  await new Promise(r=>setTimeout(r,100));
  assert.equal(snapshot.tasks.find(task=>task.id===steps[0].id).status,'Completed');
 } finally {dom.window.close();}
});

test('FTZ filter includes admissions and their steps, and the reference is searchable', async () => {
 const {dom,w,snapshot}=await app(true);
 try {
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const create=(title,workflow='')=>{
   doc.querySelector('#new-task').click();
   const form=doc.querySelector('#inline-capture');
   form.elements.title.value=title;
   form.elements.workflow.value=workflow;
   form.elements.workflow.dispatchEvent(new w.Event('change'));

   form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  };
  create('Schedule ordinary delivery');
  create('Admit inbound cargo','FTZ · Admission (214)');
  await new Promise(resolve=>setTimeout(resolve,100));
  const admission=snapshot.tasks.find(task=>task.title==='Admit inbound cargo');
  doc.querySelector(`[data-task="${admission.id}"] .card-open`).click();
  doc.querySelector('[data-property="ftzReference"]').click();
  const reference=doc.querySelector('#inline-properties [name="ftzReference"]');
  reference.value='214-TEST-001';
  reference.dispatchEvent(new w.Event('change'));
  doc.querySelector('[data-close]').click();
  assert.equal(admission.workflow,'FTZ · Admission (214)');
  assert.equal(snapshot.tasks.filter(task=>task.parentId===admission.id).length,3);
  doc.querySelector('#ftz-filter').click();
  assert.equal(doc.querySelectorAll('#task-results [data-task]').length,1);
  const search=doc.querySelector('#search');
  search.value='214-TEST-001';
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.deepEqual([...doc.querySelectorAll('#task-results [data-task]')].map(row=>row.dataset.task),[admission.id]);
 } finally {dom.window.close();}
});

test('custom FTZ steps are used for new tasks and follow-up queue isolates active work', async () => {
 const {dom,w,snapshot}=await app(true);
 try {
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('#customize-ftz').click();
  assert.equal(doc.querySelector('h1').textContent,'Workspace settings');
  const settings=()=>doc.querySelector('#ftz-template-form');
  settings().elements.template.value='FTZ · Admission (214)';
  settings().elements.template.dispatchEvent(new w.Event('change'));
  while(settings().querySelectorAll('[name="step"]').length>1)settings().querySelector('[data-step-remove="1"]').click();
  settings().querySelector('[name="step"]').value='Confirm warehouse receipt';
  doc.querySelector('#add-template-step').click();
  settings().querySelectorAll('[name="step"]')[1].value='Check carrier tally';
  settings().querySelector('[data-step-index="1"][data-step-move="-1"]').click();
  submit(settings());
  await new Promise(resolve=>setTimeout(resolve,100));
  doc.querySelector('[data-page="workspace"]').click();
  doc.querySelector('#new-task').click();
  const task=doc.querySelector('#inline-capture');
  task.elements.title.value='Follow up on admission';
  task.elements.workflow.value='FTZ · Admission (214)';
  task.elements.workflow.dispatchEvent(new w.Event('change'));

  submit(task);
  await new Promise(resolve=>setTimeout(resolve,100));
  const parent=snapshot.tasks.find(record=>record.title==='Follow up on admission');
  assert.deepEqual(snapshot.tasks.filter(record=>record.parentId===parent.id).map(step=>[step.stepOrder,step.title]),[
   [0,'Check carrier tally'],[1,'Confirm warehouse receipt'],
  ]);
  doc.querySelector(`[data-task="${parent.id}"] .card-open`).click();
  let pickerCalls=0;
  w.HTMLInputElement.prototype.showPicker=function(){if(this.type==='date')pickerCalls++;};
  doc.querySelector('.task-shortcut-bar [data-timing-menu]').click();
  doc.querySelector('.task-summary .task-timing-menu [data-task-shortcut="followUp"]').click();
  assert.equal(pickerCalls,1);
  const reminder=doc.querySelector('.task-shortcut-editor');
  reminder.elements.date.value='2020-01-01';
  reminder.elements.time.value='09:00';
  submit(reminder);
  doc.querySelector('[data-close]').click();
  const queue=doc.querySelector('#work-queue');
  queue.value='Follow-up due';
  queue.dispatchEvent(new w.Event('change'));
  assert.deepEqual([...doc.querySelectorAll('#task-results [data-task]')].map(row=>row.dataset.task),[parent.id]);
 } finally {dom.window.close();}
});

test('email capture links the original and supports references, a reminder, and inline updates',async()=>{
 const {dom,w,snapshot}=await app(true);
 try {
  const doc=w.document;
  const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('[data-page="inbox"]').click();
  doc.querySelector('#capture').click();
  const emailForm=doc.querySelector('#email-form');
  emailForm.elements.from.value='dispatch@example.invalid';
  emailForm.elements.subject.value='Truck arrival schedule';
  emailForm.elements.body.value='Original carrier message.';
  submit(emailForm);
  doc.querySelector('.mail-row').click();
  doc.querySelector('#email-task').click();
  const form=doc.querySelector('#inline-capture');
  assert.equal(form.elements.title.value,'Truck arrival schedule');
  form.elements.title.value='Confirm truck';
  submit(form);
  doc.querySelector('#inline-properties .customer-picker').open=true;
  const customer=doc.querySelector('#inline-properties [data-customer-query]');
  customer.value='Test customer';
  customer.dispatchEvent(new w.Event('input'));
  doc.querySelector('#inline-properties [data-customer-matches] button').click();
  for(const [name,value] of Object.entries({ourReference:'OPS-7',customerReference:'PO-240'})){
   doc.querySelector(`[data-property="${name}"]`).click();
   const field=doc.querySelector(`#inline-properties [name="${name}"]`);
   field.value=value;
   field.dispatchEvent(new w.Event('change'));
  }
  doc.querySelector('.task-shortcut-bar [data-timing-menu]').click();
  doc.querySelector('.task-summary .task-timing-menu [data-task-shortcut="followUp"]').click();
  doc.querySelector('[data-remind="tomorrow"]').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  const task=snapshot.tasks.find(record=>record.title==='Confirm truck');
  assert.equal(snapshot.clients.find(client=>client.id===task.clientId).name,'Test customer');
  assert.equal(task.ourReference,'OPS-7');
  assert.equal(task.customerReference,'PO-240');
  assert.equal(task.description,'');
  assert.equal(snapshot.emails[0].taskId,task.id);
  assert.match(task.followUp,/T09:00$/);
  const subtask=doc.querySelector('#inline-subtask');
  subtask.elements.title.value='Confirm dock appointment';
  submit(subtask);
  doc.querySelector('.task-shortcut-bar [data-task-shortcut="notes"]').click();
  const note=doc.querySelector('.task-shortcut-editor');
  assert.equal(doc.activeElement,note.elements.note);
  note.elements.note.value='Carrier confirmed the appointment.';
  submit(note);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.ok(snapshot.tasks.some(record=>record.parentId===task.id && record.title==='Confirm dock appointment'));
  assert.equal(snapshot.tasks.find(record=>record.id===task.id).notes[0].body,'Carrier confirmed the appointment.');
 } finally {dom.window.close();}
});

test('threaded replies reopen the operational loop in Today and can be reviewed',async()=>{
 const task={id:'task-1',title:'Confirm admission tally',team:'Ops',owner:'Unassigned',status:'Waiting',priority:'Normal',waitingOn:'Carrier tally',waitingFor:'Confirm the tally',waitingSince:'2020-01-01T09:00:00Z',waitingThreadKey:'mailbox:thread',due:'',followUp:'2020-01-02T14:00',dependencies:[],notes:[],activity:[{text:'Task created',date:'2020-01-01T09:00:00Z'}]};
 const emails=[
  {id:'email-1',taskId:task.id,threadId:'thread',connectionId:'mailbox',date:'2020-01-01T08:00:00Z',from:'Sender <sender@example.invalid>',subject:'Pre-alert',body:'Original message'},
  {id:'email-2',taskId:null,threadId:'thread',connectionId:'mailbox',date:'2020-01-02T08:00:00Z',from:'Sender <sender@example.invalid>',subject:'Re: Pre-alert',body:'Revised tally'},
 ];
 const {dom,w,snapshot}=await app(true,{tasks:[task],emails});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="inbox"]').click();
  assert.equal(doc.querySelectorAll('.mail-row').length,0);
  const folder=doc.querySelector('#mail-folder');folder.value='Linked';folder.dispatchEvent(new w.Event('change'));
  assert.equal(doc.querySelectorAll('.mail-row').length,1);
  assert.equal(doc.querySelectorAll('.mail-message').length,0);
  doc.querySelector('.mail-row').click();
  assert.equal(doc.querySelectorAll('.mail-message').length,2);
  assert.ok(doc.querySelector('#open-linked'));
  doc.querySelector('[data-page="today"]').click();
  assert.match(doc.querySelector('[data-queue-kind="replies"]').textContent,/Confirm admission tally/);
  assert.equal(doc.querySelectorAll('[data-queue-kind="replies"] [data-task]').length,1);
  doc.querySelector('[data-queue-kind="replies"] .today-row').click();
  doc.querySelector('#review-task-reply').click();
  assert.equal(doc.querySelector('.task-thread').open,true);
  assert.match(doc.querySelector('.task-thread').textContent,/Revised tally/);
  doc.querySelector('#mark-mail-reviewed').click();
  assert.equal(doc.querySelector('#review-task-reply'),null);
  assert.match(doc.querySelector('[data-queue-kind="replies"]').textContent,/Nothing in this queue/);
  assert.ok(doc.querySelector('.today-grid [data-draft-follow-up]'));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].status,'Waiting');
 }finally{dom.window.close();}
});

test('workspace access can add the same teammate to the assignment list',async()=>{
 const {dom,w,snapshot,requests}=await app(true);
 try{
  const doc=w.document;
  doc.querySelector('[data-page="groups"]').click();
  doc.querySelector('#team-access').click();
  await new Promise(resolve=>setTimeout(resolve,50));
  const form=doc.querySelector('#access-form');
  form.elements.email.value='Dispatch@Example.invalid';
  form.elements.name.value='Dispatch teammate';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.ok(requests.some(r=>r.url.endsWith('/rpc/inboxy_grant_access')&&JSON.parse(r.body).e==='dispatch@example.invalid'));
  assert.equal(snapshot.people[0].name,'Dispatch teammate');
  assert.equal(doc.querySelector('#invite-ready').hidden,false);
  assert.match(doc.querySelector('#invite-message').value,/dispatch@example.invalid/);
 }finally{dom.window.close();}
});

test('Gmail conversation supports independent actions, review, assignment, completion and bulk Trash',async()=>{
 const initial={id:'mail-a',taskId:null,threadId:'thread-a',connectionId:'gmail-1',provider:'gmail',date:'2026-11-18T10:00:00Z',from:'Dispatch <dispatch@client.invalid>',subject:'Shipment: OPS-7',body:'Please book pickup.\nPlease confirm inventory.\nCutoff: 2026-11-18 16:00'};
 const operation={id:'operation-a',reference:'OPS-7',customer:'Client',route:'Miami',container:'',publicStatus:'Request received',publicUpdate:'',nextUpdate:''};
 const unrelated={...initial,id:'mail-b',threadId:'thread-b',subject:'Thanks',body:'Thanks, received.'};
 const update={...initial,id:'mail-c',threadId:'thread-c',subject:'Shipment: OPS-7',body:'Please reschedule pickup.\nCutoff: 2026-11-18 18:00'};
 const {dom,w,snapshot}=await app(true,{emails:[initial,unrelated,update],shipments:[operation],
  groups:['Ops','Warehouse'].map(name=>({id:name.toLowerCase(),name,members:[]})),
  people:[{id:'operator',name:'Operator',email:'operator@example.invalid',role:'Admin'}]});
 try{
  const doc=w.document;
  const click=selector=>doc.querySelector(selector).click();
  const submit=selector=>doc.querySelector(selector).dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  click('[data-page="inbox"]');click('[data-email="mail-a"]');
  for(const index of [0,1]){
   click('[data-new-request="'+index+'"]');
   assert.equal(doc.querySelector('[name="applySuggestions"]').checked,true);
   click('[name="applySuggestedDates"]');
   if(index===0){
    const form=doc.querySelector('#inline-capture');
    assert.equal(form.elements.group.value,'Ops');
    form.elements.title.value='Book confirmed pickup';
    form.elements.group.value='Warehouse';
   }
   submit('#inline-capture');click('[data-close]');
  }
  click('#mail-back');click('[data-email="mail-c"]');click('[data-review-request="0"]');
  assert.match(doc.querySelector('#proposed-updates').textContent,/Current: 2026-11-18T16:00/);
  click('[data-confirm-change="cutoff"]');click('#apply-mail-update');
  click('[data-close]');click('[data-page="workspace"]');click('[data-view="List"]');
  const [first,second]=[...doc.querySelectorAll('#task-results [data-task]')].map(row=>row.dataset.task).reverse();
  click('[data-task="'+first+'"] [data-claim]');
  const status=doc.querySelector('[data-task="'+first+'"] [data-row-field="status"]');
  status.value='Completed';status.dispatchEvent(new w.Event('change'));
  click('[data-page="inbox"]');
  assert.equal(doc.querySelector('[data-email="mail-a"]'),null);
  click('#mail-select-mode');
  const linked=doc.querySelector('#mail-folder');linked.value='Linked';linked.dispatchEvent(new w.Event('change'));
  click('[data-select-mail="gmail-1:thread-a"]');
  click('[data-select-mail="gmail-1:thread-c"]');
  click('#bulk-mail-action');const folder=doc.querySelector('#mail-folder');folder.value='Trash';folder.dispatchEvent(new w.Event('change'));
  assert.equal(doc.querySelectorAll('.mail-row').length,2);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks.find(task=>task.title==='Book confirmed pickup').team,'Warehouse');
  assert.equal(snapshot.tasks.length,2);
  assert.equal(snapshot.tasks.find(t=>t.id===first).owner,'Operator');
  assert.equal(snapshot.tasks.find(t=>t.id===first).status,'Completed');
  assert.equal(snapshot.tasks.find(t=>t.id===second).status,'Up next');
  assert.ok(snapshot.tasks.every(t=>t.shipmentId===operation.id));
  assert.ok(snapshot.tasks.some(t=>t.title==='Book confirmed pickup'));
  assert.equal(snapshot.emails.find(m=>m.id==='mail-a').taskIds.length,2);
  assert.equal(snapshot.tasks.filter(t=>t.cutoff==='2026-11-18T18:00').length,1);
  assert.equal(snapshot.emails.filter(m=>m.deletedAt).length,2);
 }finally{dom.window.close();}
});

test('transport template creates a checklist and task card reveals one inline editor on demand',async()=>{
 const {dom,w,snapshot}=await app(true,{groups:[{id:'ops',name:'Ops',description:'',members:[]},{id:'warehouse',name:'Warehouse',description:'',members:[]}]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const form=doc.querySelector('#inline-capture');
  for(const name of ['Air Import','Air Export','Ocean Import','Ocean Export','Drayage']){
   assert.ok([...form.elements.workflow.options].some(option=>option.value===name));
  }
  form.elements.workflow.value='Drayage';
  form.elements.workflow.dispatchEvent(new w.Event('change'));
  assert.equal(form.querySelector('[data-workflow-steps]').open,true);
  form.elements.workflowStep[0].checked=false;
  form.elements.title.value='Pull container ABC';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('#task-results .card-open').click();
  const task=doc.querySelector('#inline-properties');
  assert.equal(task.querySelectorAll('[data-task-field]:not([hidden])').length,0);
  assert.equal(task.querySelector('[data-task-section="details"]').open,false);
  const action=task.querySelector('#task-action-form');
  action.elements.nextAction.value='Call terminal';
  action.elements.nextAction.dispatchEvent(new w.Event('input'));
  action.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(action.elements.nextAction.value,'Call terminal');
  assert.equal(task.querySelector('#finish-next-step').hidden,true);
  assert.ok(task.querySelector('.task-assignment select[name="owner"]'));
  assert.ok(task.querySelector('.task-assignment select[name="team"]'));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].workflow,'Drayage');
  assert.equal(snapshot.tasks[0].nextAction,'Call terminal');
  assert.equal(snapshot.tasks.filter(item=>item.parentId===snapshot.tasks[0].id).length,2);
  assert.equal(doc.querySelectorAll('#task-results [data-task]').length,1);
  const parent=snapshot.tasks[0];
  doc.querySelector('[data-close]').click();
  doc.querySelector('[data-quick-edit="'+parent.id+'"][data-field="nextAction"]').click();
  const inline=doc.querySelector('.board-inline-editor');
  assert.equal(doc.querySelector('#detail').open,false);
  inline.value='Confirm appointment';
  inline.dispatchEvent(new w.Event('change'));
  doc.querySelector('#task-results .card-open').click();
  const handoff=doc.querySelector('#inline-subtask');
  handoff.elements.title.value='Count received pallets';
  handoff.elements['step-team'].value='Warehouse';
  handoff.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(doc.querySelectorAll('#task-results [data-task]').length,2);
  await new Promise(resolve=>setTimeout(resolve,100));
  const warehouse=snapshot.tasks.find(item=>item.parentId===parent.id&&item.team==='Warehouse');
  assert.equal(warehouse.owner,'Unassigned');
  const warehouseCard=doc.querySelector('#task-results [data-task="'+warehouse.id+'"]');
  assert.equal(warehouseCard.querySelector('h3').textContent,parent.title);
  assert.equal(warehouseCard.querySelector('.handoff-work').textContent,'Count received pallets');

 }finally{dom.window.close();}
});

test('quick capture saves and reuses customers and Customers replaces Shipments navigation',async()=>{
 const {dom,w,snapshot}=await app(true);
 try{
  const doc=w.document;
  for(const [title,name] of [['First task','Coastal Cargo'],['Second task','coastal cargo']]){
   const form=doc.querySelector('#inline-capture');
   form.elements.title.value=title;
   const picker=form.querySelector('.customer-picker');
   picker.open=true;
   const input=picker.querySelector('[data-customer-query]');
   input.value=name;
   input.dispatchEvent(new w.Event('input'));
   picker.querySelector('[data-customer-matches] button').click();
   form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  }
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.clients.length,1);
  assert.ok(snapshot.tasks.every(task=>task.clientId===snapshot.clients[0].id));
  assert.equal(doc.querySelector('[data-page="shipments"]'),null);
  doc.querySelector('#mobile-menu-toggle').click();
  doc.querySelector('#workspace-sidebar [data-page="customers"]').click();
  const search=doc.querySelector('#customer-directory-search');
  search.value='Coastal';
  search.dispatchEvent(new w.Event('input'));
  assert.equal(doc.querySelectorAll('[data-client-name]:not([hidden])').length,1);
  doc.querySelector('[data-client-work]').click();
  assert.equal(doc.querySelectorAll('[data-client-task]').length,2);
 }finally{dom.window.close();}
});

test('Ocean Export checklist saves independent scheduled dates, cutoffs and notes on the parent card',async()=>{
 const {dom,w,snapshot}=await app(true);
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const capture=doc.querySelector('#inline-capture');
  const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  capture.elements.title.value='Ocean export OE-75';
  capture.elements.workflow.value='Ocean Export';
  capture.elements.workflow.dispatchEvent(new w.Event('change'));
  submit(capture);
  doc.querySelector('#task-results .card-open').click();
  const firstMilestone=doc.querySelector('[data-step][aria-current="step"]');
  assert.ok(firstMilestone);
  doc.querySelector('#finish-next-step').click();
  const completed=doc.querySelector('.completed-steps');
  assert.equal(completed.open,false);
  assert.equal(completed.querySelector('[data-step]').dataset.step,firstMilestone.dataset.step);
  assert.notEqual(doc.querySelector('[data-step][aria-current="step"]').dataset.step,firstMilestone.dataset.step);
  assert.equal(doc.activeElement.id,'finish-next-step');
  const stepForm=(title,key)=>{
   const row=[...doc.querySelectorAll('[data-step]')].find(item=>item.querySelector('strong').textContent.includes(title));
   row.querySelector(`[data-task-shortcut="${key}"]`).click();
   return row.querySelector('.task-shortcut-editor');
  };
  const docs=stepForm('Documentation cutoff','cutoff');
  docs.elements.date.value='2026-11-21';
  docs.elements.time.value='16:00';
  submit(docs);
  const notes=stepForm('Documentation cutoff','notes');
  notes.elements.note.value='Send shipping instructions to carrier.';
  submit(notes);
  const loading=stepForm('Container loading','due');
  loading.elements.date.value='2026-11-20';
  submit(loading);
  const timing=doc.querySelector('[data-timing-target]');
  assert.match(timing.textContent,/Container loading/);
  assert.equal(timing.dataset.timingKey,'due');
  doc.querySelector('.task-checklist').open=false;
  timing.click();
  assert.equal(doc.querySelector('.task-checklist').open,true);
  const dateEditor=doc.querySelector('.checklist-item .task-shortcut-editor');
  assert.equal(dateEditor.closest('[data-step]').dataset.step,timing.dataset.timingTarget);
  assert.equal(dateEditor.elements.date.value,'2026-11-20');
  dateEditor.querySelector('[data-dismiss]').click();
  assert.equal(doc.querySelector('.shipment-progress').value,1);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks.find(task=>task.title.startsWith('Documentation cutoff')).cutoff,'2026-11-21T16:00');
  assert.equal(snapshot.tasks.find(task=>task.title.startsWith('Container loading')).due,'2026-11-20');
  assert.match(doc.querySelector('.checklist-items').textContent,/Send shipping instructions to carrier/);
  assert.equal(doc.querySelectorAll('#task-results [data-task]').length,1);
 }finally{dom.window.close();}
});

test('a completed checklist step can be unchecked and reopens its completed parent',async()=>{
 const {dom,w,snapshot}=await app(true);
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  const capture=doc.querySelector('#inline-capture');
  capture.elements.title.value='AE 1052';
  capture.elements.description.value='Send the air export documents';
  submit(capture);
  doc.querySelector('#task-results .card-open').click();
  const step=doc.querySelector('#inline-subtask');
  step.elements.title.value='Send the draft AWB';
  submit(step);
  doc.querySelector('[data-complete-child]').click();
  assert.equal(doc.querySelector('[data-complete-child]').checked,true);
  doc.querySelector('#complete-task').click();
  doc.querySelector('.completed-steps summary').click();
  assert.equal(doc.querySelector('.completed-steps').open,true);
  doc.querySelector('[data-complete-child]').click();
  assert.equal(doc.querySelector('[data-complete-child]').checked,false);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.ok(snapshot.tasks.every(task=>task.status==='Up next'));
  assert.equal(snapshot.tasks.find(task=>task.title==='AE 1052').description,'Send the air export documents');
 }finally{dom.window.close();}
});

test('Groups board puts cards in their group columns and shows completion in each column',async()=>{
 const groups=[{id:'ops',name:'Ops',description:'',members:[]},{id:'warehouse',name:'Warehouse',description:'',members:[]}];
 const {dom,w,snapshot}=await app(true,{groups});
 try{
  const doc=w.document;
  const create=title=>{
   const form=doc.querySelector('#inline-capture');
   form.elements.title.value=title;
   form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  };
  create('AE 1052');
  doc.querySelector('[data-team="Warehouse"]').click();
  create('PU 741');
  {const picker=doc.querySelector('#extra-task-view');picker.value='Groups';picker.dispatchEvent(new w.Event('change'));}
  const column=name=>doc.querySelector('.group-board [aria-label="'+name+'"]');
  assert.match(column('Ops').textContent,/AE 1052/);
  assert.match(column('Warehouse').textContent,/PU 741/);
  const move=column('Warehouse').querySelector('[data-move]');
  move.value='Completed';
  move.dispatchEvent(new w.Event('change'));
  assert.match(column('Warehouse').querySelector('.group-completed').textContent,/PU 741/);
  assert.match(column('Warehouse').querySelector('.group-board-heading').textContent,/0 open.*1 completed/s);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks.find(task=>task.title==='PU 741').status,'Completed');
 }finally{dom.window.close();}
});

test('checklist steps inherit their group even with an assigned member and only other groups get cards',async()=>{
 const groups=['Ops','Warehouse','Billing'].map(name=>({id:name.toLowerCase(),name,description:'',members:[]}));
 const {dom,w,snapshot}=await app(true,{groups,people:[{id:'operator',name:'Ana',email:'operator@example.invalid',role:'Admin'}]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const submit=form=>form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  const change=(select,value)=>{select.value=value;select.dispatchEvent(new w.Event('change'));};
  const cards=()=>[...doc.querySelectorAll('#task-results [data-task]')];
  const capture=doc.querySelector('#inline-capture');
  capture.elements.title.value='AE 1052';
  submit(capture);
  cards()[0].querySelector('.card-open').click();

  let step=doc.querySelector('#inline-subtask');
  step.elements.title.value='Prepare documents';
  step.elements['step-owner'].value='Ana';
  submit(step);
  assert.equal(cards().length,1);

  step=doc.querySelector('#inline-subtask');
  step.elements.title.value='Count cargo';
  step.elements['step-team'].value='Warehouse';
  submit(step);
  assert.equal(cards().length,2);

  change(doc.querySelector('.task-assignment select[name="team"]'),'Billing');
  await new Promise(resolve=>setTimeout(resolve,100));
  const paperwork=snapshot.tasks.find(task=>task.title==='Prepare documents');
  const warehouse=snapshot.tasks.find(task=>task.title==='Count cargo');
  assert.equal(paperwork.team,'Billing');
  assert.equal(paperwork.owner,'Ana');
  assert.equal(warehouse.team,'Warehouse');

  doc.querySelector('[data-child="'+warehouse.id+'"]').click();
  change(doc.querySelector('.task-assignment select[name="team"]'),'Billing');
  assert.equal(cards().length,1);
 }finally{dom.window.close();}
});

test('desktop-style selection archives without entering selection mode and task cards dismiss on the backdrop',async()=>{
 const mail={id:'mail-archive',threadId:'a',from:'sender@example.test',subject:'Archive test',body:'Hello',date:'2026-11-18T08:00:00'};
 const {dom,w}=await app(true,{emails:[mail]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  doc.querySelector('[data-page="inbox"]').click();
  const checkbox=doc.querySelector('[data-select-mail]');
  assert.equal(checkbox.hidden,false);
  checkbox.click();
  doc.querySelector('#bulk-email-archive').click();
  assert.equal(doc.querySelector('[data-email="mail-archive"]'),null);
  const folder=doc.querySelector('#mail-folder');
  folder.value='Archived';
  folder.dispatchEvent(new w.Event('change'));
  assert.ok(doc.querySelector('[data-email="mail-archive"]'));

  doc.querySelector('[data-page="workspace"]').click();
  const rename=doc.querySelector('[data-rename-group]');
  rename.click();
  const group=doc.querySelector('.sidebar-group-form');
  group.querySelector('input').value='Export';
  group.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('[data-team="Export"]').click();
  const form=doc.querySelector('#inline-capture');
  form.elements.title.value='AE 1052';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('.card-open').click();
  const dialog=doc.querySelector('#detail');
  assert.ok(dialog.open);
  dialog.dispatchEvent(new w.MouseEvent('pointerdown',{clientX:20,clientY:20}));
  dialog.dispatchEvent(new w.MouseEvent('click',{clientX:20,clientY:20}));
  assert.equal(dialog.open,false);
 }finally{dom.window.close();}
});

test('task capture has one entry point and keeps optional fields collapsed',async()=>{
 const groups=['Ops','Warehouse'].map(name=>({id:name.toLowerCase(),name,members:[]}));
 const {dom,w,snapshot}=await app(true,{groups,people:[{id:'dispatch',name:'Ana'}]});
 try{
  const doc=w.document;
  assert.equal(doc.querySelectorAll('[data-add-status],[data-quick-status],#quick-add,#dock-add').length,0);
  assert.equal(doc.querySelector('#inline-capture').hidden,true);
  doc.querySelector('#new-task').click();
  let form=doc.querySelector('#inline-capture');
  assert.equal(form.hidden,false);
  assert.equal(form.querySelector('.capture-extras').open,false);
  assert.equal(doc.querySelector('#new-task'),null);
  assert.equal(doc.activeElement,form.elements.title);
  assert.equal(form.elements.group.value,'Ops');
  form.elements.member.value='Ana';
  form.elements.title.value='PU 200';
  form.elements.group.value='Warehouse';
  {const picker=doc.querySelector('#extra-task-view');picker.value='Groups';picker.dispatchEvent(new w.Event('change'));}
  form=doc.querySelector('#inline-capture');
  assert.equal(form.elements.group.value,'Warehouse');
  assert.equal(form.elements.member.value,'Ana');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.equal(doc.querySelector('#inline-capture').hidden,true);
  assert.equal(doc.activeElement.id,'new-task');
  doc.querySelector('[data-team="Warehouse"]').click();
  doc.querySelector('.card-open').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].team,'Warehouse');
  assert.equal(snapshot.tasks[0].owner,'Ana');
  assert.ok(doc.querySelector('.task-tools'));
  assert.equal(doc.querySelector('#checklist-add-editor').hidden,true);
  doc.querySelector('#show-checklist-add').click();
  assert.equal(doc.activeElement,doc.querySelector('#inline-subtask input'));
 }finally{dom.window.close();}
});

test('a revised cutoff requires confirmation and leaves conflicting pickup dates for review',async()=>{
 const task={id:'cutoff-job',title:'Confirm consolidation cutoff',team:'Ops',owner:'Ignacio',shipmentId:'op',status:'In progress',priority:'Normal',cutoff:'2027-01-20T16:00',dependencies:[],notes:[],activity:[]};
 const pickup={...task,id:'pickup-job',title:'Book pickup',owner:'Carlos',cutoff:'',due:'2027-01-20T13:00',activity:[]};
 const overview={id:'op',reference:'SHP-2000',customer:'Coastal',documents:[]};
 const mail={id:'revision',from:'Carrier <carrier@example.invalid>',subject:'Shipment: SHP-2000',body:'Revised cargo cutoff: 2027-01-20 12:00\n\n> Cutoff: 2027-01-20 16:00',date:'2027-01-19T10:00:00Z'};
 const {dom,w,snapshot}=await app(true,{tasks:[task,pickup],shipments:[overview],emails:[mail]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="today"]').click();
  doc.querySelector('[data-review-cutoff]').click();
  const form=doc.querySelector('#cutoff-review-form');
  assert.equal(form.elements.target.value,task.id);
  assert.equal(form.elements.cutoff.value,'2027-01-20T12:00');
  assert.match(doc.querySelector('#cutoff-current').textContent,/4:00/);
  assert.match(doc.querySelector('#cutoff-impacts').textContent,/Book pickup.*Carlos/);
  assert.equal(snapshot.tasks[0].cutoff,'2027-01-20T16:00');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].cutoff,'2027-01-20T12:00');
  assert.equal(snapshot.tasks[0].activity[0].emailId,mail.id);
  assert.equal(snapshot.tasks[1].due,'2027-01-20T13:00');
  assert.equal(doc.querySelector('[data-review-cutoff]'),null);
  assert.match(doc.querySelector('.today-grid').textContent,/Dates to review[\s\S]*Book pickup/);
  doc.querySelector('[data-close]').click();
  doc.querySelector('[data-row-dates="pickup-job"]').click();
  assert.equal(doc.querySelector('#requested-time').value,'13:00');
 }finally{dom.window.close();}
});

test('a cutoff with several matching tasks and an ambiguous time requires manual review',async()=>{
 const base={title:'Consolidation',team:'Ops',owner:'Ignacio',shipmentId:'op',status:'In progress',priority:'Normal',cutoff:'2027-01-20T16:00',dependencies:[],notes:[],activity:[]};
 const mail={id:'revision',from:'Carrier <carrier@example.invalid>',subject:'Shipment: SHP-2000',body:'New cutoff: Friday noon ET',date:'2027-01-19T10:00:00Z'};
 const {dom,w,snapshot}=await app(true,{tasks:[{...base,id:'first'},{...base,id:'second',activity:[]}],shipments:[{id:'op',reference:'SHP-2000'}],emails:[mail]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="today"]').click();
  doc.querySelector('[data-review-cutoff]').click();
  const form=doc.querySelector('#cutoff-review-form');
  assert.equal(form.elements.target.value,'');
  assert.equal(form.elements.cutoff.value,'');
  form.elements.target.value='second';
  doc.querySelector('#keep-current-cutoff').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[1].cutoff,base.cutoff);
  assert.equal(snapshot.tasks[1].activity[0].emailId,mail.id);
  assert.equal(doc.querySelector('[data-review-cutoff]'),null);
 }finally{dom.window.close();}
});

test('a waiting task keeps its owner and can draft a due follow-up in the linked conversation',async()=>{
 const task={id:'delivery',title:'Arrange delivery',team:'Ops',owner:'Ignacio',status:'In progress',priority:'Normal',dependencies:[],notes:[],activity:[]};
 const mail={id:'request',taskId:task.id,connectionId:'mailbox',threadId:'release',subject:'Release request',from:'Broker <broker@example.invalid>',body:'We are checking release.',date:'2020-01-01T09:00:00Z'};
 const {dom,w,requests,snapshot}=await app(true,{tasks:[task],emails:[mail]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  doc.querySelector('.card-open').click();
  doc.querySelector('[data-edit-wait]').click();
  const form=doc.querySelector('#waiting-form');
  form.elements.contact.value='Broker';
  form.elements.request.value='cargo release';
  form.elements.followUp.value='2020-01-02T14:00';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].owner,'Ignacio');
  assert.equal(snapshot.tasks[0].status,'Waiting');
  doc.querySelector('[data-close]').click();
  doc.querySelector('[data-page="today"]').click();
  const followUps=[...doc.querySelectorAll('.today-grid section')].find(s=>s.querySelector('h2').textContent.startsWith('Follow up'));
  assert.match(followUps.textContent,/Ignacio.*Broker.*cargo release/);
  followUps.querySelector('[data-draft-follow-up]').click();
  const reply=doc.querySelector('#connected-reply');
  assert.equal(reply.elements.to.value,'broker@example.invalid');
  assert.match(reply.elements.body.value,/Following up on cargo release/);
  assert.equal(requests.some(r=>r.body?.includes('"action":"reply"')),false);
  doc.querySelector('[data-close]').click();
  followUps.querySelector('[data-task]').click();
  doc.querySelector('#resume-wait').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.tasks[0].status,'In progress');
  assert.equal(snapshot.tasks[0].followUp,'');
 }finally{dom.window.close();}
});

test('linked email subject sits between the task title and customer and opens the conversation',async()=>{
 const task={id:'pickup',title:'Book pickup',customer:'Coastal',team:'Ops',owner:'Unassigned',status:'Up next',priority:'Normal',dependencies:[],notes:[],activity:[]};
 const email={id:'pickup-mail',taskId:task.id,subject:'Pickup instructions',from:'Dispatch <dispatch@example.invalid>',body:'Pickup at dock 3.',date:'2020-01-01T09:00:00Z'};
 const {dom,w}=await app(true,{tasks:[task],emails:[email]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  const card=doc.querySelector('.operation-card');
  const subject=card.querySelector('.task-email-subject');
  assert.equal(subject.previousElementSibling.textContent.trim(),task.title);
  assert.match(subject.nextElementSibling.textContent,/Coastal/);
  assert.equal(subject.textContent.trim(),email.subject);
  card.querySelector('.card-open').click();
  const editor = doc.querySelector('#detail');
  assert.equal(editor.querySelector('.task-shortcut-bar').children.length,5);
  editor.querySelector('[aria-label="More task details"]').click();
  assert.equal(editor.querySelector('[data-task-section="details"]').open,true);
  assert.equal(editor.querySelector('.task-email-subject').nextElementSibling.classList.contains('customer-picker'),true);
  doc.querySelector('[data-close]').click();
  doc.querySelector('[data-view="List"]').click();
  const listSubject=doc.querySelector('.action-row .task-email-subject');
  assert.equal(listSubject.nextElementSibling.textContent,'Coastal');
  listSubject.click();
  assert.equal(doc.querySelector('[data-reader]').dataset.reader,email.id);
 }finally{dom.window.close();}
});

test('Inbox labels recognizable work and only offers a direct link for a unique task reference',async()=>{
 const base={customer:'Coastal',team:'Ops',owner:'Unassigned',status:'Up next',priority:'Normal',dependencies:[],notes:[],activity:[]};
 const mail={id:'pickup-email',subject:'Pickup instructions for PU-123',from:'Dispatch <dispatch@example.invalid>',body:'Use dock 3.',date:'2020-01-01T09:00:00Z'};
 const {dom,w,snapshot}=await app(true,{tasks:[{...base,id:'pickup',title:'PU-123'},{...base,id:'other',title:'PU-1234'}],emails:[mail]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="inbox"]').click();
  assert.equal(doc.querySelector('.mail-row .smart-label').textContent,'Pickup');
  doc.querySelector('[data-email]').click();
  assert.match(doc.querySelector('.mail-suggested-match strong').textContent,/PU-123 · Coastal/);
  doc.querySelector('#link-suggested-task').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.emails[0].taskId,'pickup');
  assert.equal(snapshot.tasks.length,2);
  assert.equal(doc.querySelector('[data-email]'),null);
 }finally{dom.window.close();}
});

test('task report downloads selected visible tasks with Excel-safe CSV cells',async()=>{
 const base={team:'Ops',owner:'Unassigned',status:'Up next',priority:'Normal',dependencies:[],notes:[],activity:[]};
 const {dom,w}=await app(true,{tasks:[{...base,id:'pick',title:'=1+1',customer:'Café, Inc.'},{...base,id:'other',title:'Other task'}]});
 try{
  const doc=w.document;
  let report,filename;
  w.URL.createObjectURL=blob=>{report=blob;return 'blob:task-report';};
  w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
  doc.querySelector('[data-view="List"]').click();
  doc.querySelector('[data-select-task="pick"]').click();
  doc.querySelector('#export-task-report').click();
  const csv=await new Promise(resolve=>{const reader=new w.FileReader();reader.onload=()=>resolve(reader.result);reader.readAsText(report);});
  assert.equal(filename,'inboxy-task-report.csv');
  assert.match(csv,/"Task","Customer"/);
  assert.match(csv,/"'=1\+1","Café, Inc\."/);
  assert.doesNotMatch(csv,/Other task/);
 }finally{dom.window.close();}
});


test('quick capture links the email, returns to the inbox and shows the creation date',async()=>{
 const mail={id:'quick-mail',threadId:'quick-thread',from:'Client <client@example.invalid>',subject:'PU 500',body:'Please arrange pickup.',date:'2026-11-25T10:00:00Z'};
 const {dom,w,snapshot}=await app(true,{emails:[mail]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="inbox"]').click();
  doc.querySelector('[data-quick-task="quick-mail"]').click();
  const form=doc.querySelector('#inline-capture');
  assert.equal(doc.activeElement,form.elements.title);
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  assert.ok(doc.querySelector('#mail-folder'));
  assert.equal(doc.querySelector('[data-email="quick-mail"]'),null);
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(snapshot.emails[0].taskIds[0],snapshot.tasks[0].id);
  assert.ok(Number.isFinite(Date.parse(snapshot.tasks[0].createdAt)));
  doc.querySelector('[data-page="workspace"]').click();
  assert.equal(doc.querySelector('.task-created').dateTime,snapshot.tasks[0].createdAt);
 }finally{dom.window.close();}
});

test('customer update previews only selected steps and customer-facing notes',async()=>{
 const fields={team:'Ops',owner:'Unassigned',priority:'Normal',activity:[],dependencies:[],notes:[]};
 const tasks=[{...fields,id:'parent',title:'PU 500',status:'In progress',notes:[{text:'Internal pricing note'}]},
  {...fields,id:'step1',title:'Carrier booked',status:'Completed',parentId:'parent'},
  {...fields,id:'step2',title:'Check internal invoice',status:'Up next',parentId:'parent'}];
 const mail={id:'update-thread',from:'Client <client@example.invalid>',subject:'PU 500',date:'2026-11-25T10:00:00Z',connectionId:'gmail',taskId:'parent'};
 const {dom,w,requests}=await app(true,{tasks,emails:[mail]});
 try{
  const doc=w.document;
   doc.querySelector('[data-view="Board"]')?.click();
  doc.querySelector('[data-task="parent"] .card-open').click();
  doc.querySelector('#task-customer-update').click();
  const form=doc.querySelector('#customer-update-form');
  assert.equal(form.elements.email.value,mail.id);
  form.querySelector('[name="step"]').checked=true;
  form.elements.note.value='Pickup confirmed for tomorrow.';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  const reply=doc.querySelector('#connected-reply');
  assert.equal(reply.elements.to.value,'client@example.invalid');
  assert.match(reply.elements.body.value,/Carrier booked — Complete/);
  assert.match(reply.elements.body.value,/Pickup confirmed for tomorrow/);
  assert.doesNotMatch(reply.elements.body.value,/Check internal invoice|Internal pricing note/);
  assert.ok(!requests.some(request=>request.body&&JSON.parse(request.body).action==='reply'));
 }finally{dom.window.close();}
});

test('mobile workspace menu isolates the sidebar and restores focus on dismiss or navigation',async()=>{
 const {dom,w}=await app(true);
 try{
  const doc=w.document, open=()=>doc.querySelector('#mobile-menu-toggle').click();
  open();
  const sidebar=doc.querySelector('#workspace-sidebar');
  assert.equal(sidebar.getAttribute('aria-modal'),'true');
  assert.equal(doc.activeElement.id,'mobile-menu-close');
  assert.ok(doc.querySelector('.main').hasAttribute('inert'));
  sidebar.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(doc.querySelector('#mobile-menu-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(doc.activeElement.id,'mobile-menu-toggle');
  assert.ok(!doc.querySelector('.main').hasAttribute('inert'));
  open();
  sidebar.querySelector('[data-team="Ops"]').click();
  assert.equal(doc.querySelector('h1').textContent,'Ops space');
  assert.equal(doc.activeElement,doc.querySelector('h1'));
  assert.ok(!doc.querySelector('.shell').classList.contains('mobile-nav-open'));
  open();
  doc.querySelector('#workspace-sidebar [data-page="settings"]').click();
  assert.equal(doc.querySelector('h1').textContent,'Workspace settings');
 }finally{dom.window.close();}
});

test('phone board selects a full-width status and retains it when the board rerenders',async()=>{
 const {dom,w}=await app();
 try{
  const doc=w.document;
  doc.querySelector('#demo-mode').click();
   doc.querySelector('[data-view="Board"]').click();
  const selected=()=>doc.querySelector('#status-board [data-phone-selected="true"]');
  const picker=doc.querySelector('#phone-board-status');
  assert.equal(selected().dataset.status,picker.value);
  picker.value='In progress';
  picker.dispatchEvent(new w.Event('change'));
  assert.equal(selected().dataset.status,'In progress');
  doc.querySelector('[data-view="Board"]').click();
  assert.equal(doc.querySelector('#phone-board-status').value,'In progress');
  assert.equal(selected().dataset.status,'In progress');
 }finally{dom.window.close();}
});

test('batch capture creates independent admissions with selected steps',async()=>{const {dom,w,snapshot}=await app(true);try{const doc=w.document;doc.querySelector('#new-task').click();doc.querySelector('#batch-create').click();const form=doc.querySelector('#batch-capture');form.elements.refs.value='A001\nA002\nA001';form.elements.prefix.value='Admission';form.elements.workflow.value='FTZ · Admission (214)';form.elements.workflow.dispatchEvent(new w.Event('change'));form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,100));const parents=snapshot.tasks.filter(t=>!t.parentId);assert.equal(parents.length,2);for(const parent of parents)assert.equal(snapshot.tasks.filter(t=>t.parentId===parent.id).length,3);}finally{dom.window.close();}});

test('personal alerts rank overdue work and flag waiting tasks without reminders',async()=>{
 const tasks=[
  {id:'waiting',title:'Confirm warehouse tally',team:'Ops',owner:'Ana',status:'Waiting'},
  {id:'overdue',title:'Submit admission',team:'Ops',owner:'Ana',status:'Up next',due:'2020-01-01'},
  {id:'other',title:'Other owner’s task',team:'Ops',owner:'Unassigned',status:'Waiting'},
  {id:'scheduled',title:'Scheduled follow-up',team:'Ops',owner:'Ana',status:'Waiting',followUp:'2099-01-01'}
 ];
 const {dom,w}=await app(true,{tasks:tasks.map(task=>({priority:"Normal",dependencies:[],notes:[],activity:[],...task})),people:[
  {id:'legacy',name:'Dispatch'},
  {id:'operator',name:'Ana',email:'operator@example.invalid'}
 ]});
 try{
  const doc=w.document;
  const bell=()=>doc.querySelector('#notifications');
  assert.ok(bell(),doc.querySelector("#auth-message")?.textContent || "Notifications button missing");
  assert.equal(bell().getAttribute('aria-label'),'Notifications (2 unread)');
  bell().click();
  const rows=()=>[...doc.querySelectorAll('#detail .today-row small')].map(row=>row.textContent);
  assert.deepEqual(rows(),['New · Overdue','New · Waiting without reminder']);
  doc.querySelector('[data-alert-index="0"]').click();
  assert.match(doc.querySelector('#detail').textContent,/Submit admission/);
  assert.equal(bell().getAttribute('aria-label'),'Notifications (1 unread)');
  doc.querySelector('#detail [data-close]').click();
  bell().click();
  doc.querySelector('#read-alerts').click();
  assert.deepEqual(rows(),['Overdue','Waiting without reminder']);
  assert.equal(bell().getAttribute('aria-label'),'Notifications (0 unread)');
 }finally{dom.window.close();}
});

test('task communication reaches the teammate after reloading the shared snapshot',async()=>{
 const people=[
  {id:'actor',name:'Ana',email:'operator@example.invalid'},
  {id:'recipient',name:'Sam Lee',email:'sam@example.invalid'}
 ];
 const groups=[
  {id:'ops',name:'Ops',members:['Ana']},
  {id:'warehouse',name:'Warehouse',members:['Sam Lee']}
 ];
 const author=await app(true,{people,groups});
 const doc=author.w.document;
 try{
  doc.querySelector('#new-task').click();
  const form=doc.querySelector('#inline-capture');
  form.elements.title.value='Check the warehouse tally';
  form.elements.member.value='Sam Lee';
  form.dispatchEvent(new author.w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('[data-task] .card-open').click();
  const set=(name,value)=>{
   const field=doc.querySelector('#inline-properties [name='+name+']');
   field.value=value;
   field.dispatchEvent(new author.w.Event('change'));
  };
  set('owner','Ana');
  set('owner','Sam Lee');
  set('team','Warehouse');
  doc.querySelector('.task-shortcut-bar [data-task-shortcut="notes"]').click();
  const note=doc.querySelector('.task-shortcut-editor');
  note.elements.note.value='@[Sam Lee] please verify the piece count.';
  note.dispatchEvent(new author.w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(doc.querySelector('#notifications').getAttribute('aria-label'),'Notifications (0 unread)');
  const recipient=await app(true,structuredClone(author.snapshot),'sam@example.invalid');
  try{
   const recipientDoc=recipient.w.document;
   const bell=recipientDoc.querySelector('#notifications');
   assert.equal(bell.getAttribute('aria-label'),'Notifications (4 unread)');
   bell.click();
   const labels=[...recipientDoc.querySelectorAll('#detail .today-row small')].map(row=>row.textContent);
   for(const label of ['New assignment','Task reassigned','Department handoff · Warehouse','Mentioned you']){
    assert.ok(labels.includes('New · '+label+' · Ana'),labels.join(', '));
   }
  }finally{recipient.dom.window.close();}
 }finally{author.dom.window.close();}
});

test('the task editor saves dependencies in place and filters close from the keyboard',async()=>{
 const {dom,w}=await app();
 try{
  const doc=w.document;
  doc.querySelector('#demo-mode').click();
  const filter=doc.querySelector('#workspace-filter-toggle');
  filter.click();
  const field=doc.querySelector('#team');
  field.focus();
  field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  assert.equal(doc.querySelector('#workspace-filters').hidden,true);
  assert.equal(filter.getAttribute('aria-expanded'),'false');
  assert.equal(doc.activeElement,filter);

  doc.querySelector('[data-task="t1"] .card-open').click();
  const dialog=doc.querySelector('#detail');
  const settings=dialog.querySelector('[data-task-section="details"]');
  assert.equal(settings.open,false);
  dialog.querySelector('[aria-label="More task details"]').click();
  assert.equal(settings.open,true);
  dialog.querySelector('[name="dependency"][value="t2"]').checked=false;
  dialog.querySelector('#save-task-settings').click();
  assert.equal(dialog.open,true);
  assert.equal(dialog.querySelector('[data-task-section="details"]').open,true);
  assert.equal(dialog.querySelector('[name="dependency"][value="t2"]').checked,false);
  assert.equal(JSON.parse(w.localStorage.getItem('inboxy.workspace.v1')).tasks.find(task=>task.id==='t1').dependencies.length,0);
 }finally{dom.window.close();}
});

test('shipment booking and schedule save on the existing shipment and appear in its details',async()=>{
 const {dom,w,snapshot}=await app(true,{shipments:[{id:'booking',reference:'SHP-101',customer:'Coastal',route:'Miami to Quito',container:'LEGACY',publicStatus:'Booked'}]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="operations"]').click();
  assert.equal(doc.querySelector('h1').textContent,'Shipments');
  doc.querySelector('[data-edit-shipment="booking"]').click();
  const form=doc.querySelector('#shipment-form');
  assert.equal(form.elements.container.value,'LEGACY');
  const fields={bookingReference:'BOOK-789',carrier:'Carrier A',service:'Flight 14',etd:'2027-01-05',eta:'2027-01-06'};
  for(const [key,value] of Object.entries(fields))form.elements[key].value=value;
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  for(const [key,value] of Object.entries(fields))assert.equal(snapshot.shipments[0][key],value);
  assert.equal(snapshot.shipments.length,1);
  doc.querySelector('[data-shipment="booking"]').click();
  assert.match(doc.querySelector('#detail .shipment-booking').textContent,/BOOK-789/);
  assert.deepEqual([...doc.querySelectorAll('#detail .shipment-schedule time')].map(item=>item.dateTime),[fields.etd,fields.eta]);
 }finally{dom.window.close();}
});

test('shipment mode controls booking fields and multiple distinct threads can link to one shipment',async()=>{
 const emails=['Airline confirmation','Customer request','Trucker update'].map((subject,index)=>({id:'mail-'+index,subject,from:'dispatch@example.invalid',body:'Update',date:'2027-01-01T08:00:00Z'}));
 const {dom,w,snapshot}=await app(true,{emails,shipments:[{id:'freight',reference:'SHP-200',customer:'Coastal',publicStatus:'Booked'}]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="operations"]').click();
  doc.querySelector('[data-edit-shipment="freight"]').click();
  const form=doc.querySelector('#shipment-form');
  const set=(name,value)=>{form.elements[name].value=value;form.elements[name].dispatchEvent(new w.Event('change'));};
  const visible=key=>!form.querySelector('[data-booking-field="'+key+'"]').hidden;
  set('mode','Air');
  assert.equal(visible('awb'),true);
  assert.equal(visible('seal'),false);
  set('mode','Ground');
  assert.equal(visible('pickup'),true);
  assert.equal(visible('awb'),false);
  set('mode','Ocean');
  set('direction','Export');
  set('serviceType','LCL');
  assert.equal(visible('pol'),true);
  assert.equal(visible('container'),false);
  set('serviceType','FCL');
  assert.equal(visible('container'),true);
  assert.equal(visible('seal'),true);
  set('container','ABCU1234567');
  set('seal','SEAL-1');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  doc.querySelector('[data-shipment="freight"]').click();
  doc.querySelector('#link-shipment-emails').click();
  const picker=doc.querySelector('#shipment-email-form');
  for(const item of picker.querySelectorAll('[name="conversation"]'))item.checked=true;
  picker.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(snapshot.shipments[0].direction,'Export');
  assert.equal(snapshot.shipments[0].seal,'SEAL-1');
  assert.equal(doc.querySelectorAll('#detail [data-operation-email]').length,3);
  assert.ok(snapshot.emails.every(email=>email.shipmentIds?.includes('freight')));
  doc.querySelector('#link-shipment-emails').click();
  assert.equal(doc.querySelectorAll('#shipment-email-form [name="conversation"]').length,0);
 }finally{dom.window.close();}
});

test('shipment paste fills empty fields and a pasted list creates linked tasks once',async()=>{
 const {dom,w,snapshot}=await app(true);
 try{
  const doc=w.document;
  doc.querySelector('[data-page="operations"]').click();
  doc.querySelector('#new-shipment').click();
  const form=doc.querySelector('#shipment-form');
  form.elements.carrier.value='Existing carrier';
  form.elements.bookingText.value='Shipment reference: SHP-400\nCustomer: Coastal\nAWB #: 123-45678901\nFlight: AA 939\nCarrier: Other carrier\nETD: 2027-01-05';
  doc.querySelector('#apply-shipment-paste').click();
  assert.equal(form.elements.mode.value,'Air');
  assert.equal(form.elements.awb.value,'123-45678901');
  assert.equal(form.elements.carrier.value,'Existing carrier');
  assert.equal(form.elements.etd.value,'2027-01-05');
  doc.querySelector('#shipment-task-template').value='Air Export';
  doc.querySelector('#insert-shipment-template').click();
  assert.match(form.elements.shipmentTasks.value,/booking/i);
  form.elements.shipmentTasks.value='1. Verify booking\n- Send documents\nVerify booking';
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.equal(snapshot.shipments.length,1);
  assert.deepEqual(snapshot.tasks.map(task=>task.title),['Verify booking','Send documents']);
  assert.ok(snapshot.tasks.every(task=>task.shipmentId===snapshot.shipments[0].id));
 }finally{dom.window.close();}
});

test('deleting a parent removes nested subtasks and preserves email and surviving task links',async()=>{
 const base={team:'Ops',owner:'Unassigned',status:'Up next',priority:'Normal',notes:[],activity:[],dependencies:[]};
 const tasks=[
  {...base,id:'parent',title:'Parent'},
  {...base,id:'child',title:'Child',parentId:'parent'},
  {...base,id:'grandchild',title:'Grandchild',parentId:'child'},
  {...base,id:'survivor',title:'Survivor',dependencies:['parent','grandchild']}
 ];
 const emails=[{id:'email',subject:'Linked',from:'test@example.invalid',body:'Text',date:'2026-01-01',taskIds:['child','survivor']}];
 const {dom,w,snapshot}=await app(true,{tasks,emails});
 try{
  const doc=w.document;
  doc.querySelector('[data-task="parent"] .card-open').click();
  doc.querySelector('[aria-label="More task details"]').click();
  doc.querySelector('#delete-task').click();
  assert.match(doc.querySelector('#detail').textContent,/includes 2 subtasks/);
  doc.querySelector('#confirm-delete-tasks').click();
  await new Promise(resolve=>setTimeout(resolve,150));
  assert.deepEqual(snapshot.tasks.map(task=>task.id),['survivor']);
  assert.deepEqual(snapshot.tasks[0].dependencies,[]);
  assert.deepEqual(snapshot.emails[0].taskIds,['survivor']);
 }finally{dom.window.close();}
});

test('forgot password requests a recovery link without requiring a password',async()=>{
 const {dom,w,requests}=await app();
 try{
  const doc=w.document;
  doc.querySelector('#auth-form [name="email"]').value='operator@example.invalid';
  doc.querySelector('#forgot-password').click();
  const form=doc.querySelector('#recovery-form');
  assert.equal(form.elements.email.value,'operator@example.invalid');
  form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(resolve=>setTimeout(resolve,100));
  const request=requests.find(item=>new URL(item.url).pathname.endsWith('/auth/v1/recover'));
  assert.equal(JSON.parse(request.body).email,'operator@example.invalid');
  assert.equal(new URL(request.url).searchParams.get('redirect_to'),'https://n10ai.github.io/N10-inboxy/?recover=1');
  assert.match(doc.querySelector('#recovery-status').textContent,/If an account exists/);
 }finally{dom.window.close();}
});

test('removing an assignment profile keeps tasks and clears that person from groups',async()=>{
 const person={id:'member',name:'Dispatch',email:'dispatch@example.invalid',role:'Member'};
 const task={id:'task',title:'Verify tally',team:'Ops',owner:'Dispatch',status:'Up next',priority:'Normal',notes:[],activity:[],dependencies:[]};
 const {dom,w,snapshot}=await app(true,{people:[person],groups:[{id:'ops',name:'Ops',members:['Dispatch']}],tasks:[task]});
 try{
  const doc=w.document;
  doc.querySelector('[data-page="groups"]').click();
  doc.querySelector('[data-edit-person="member"]').click();
  doc.querySelector('#remove-person').click();
  doc.querySelector('#confirm-remove-person').click();
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.deepEqual(snapshot.people,[]);
  assert.deepEqual(snapshot.groups[0].members,[]);
  assert.equal(snapshot.tasks[0].owner,'Unassigned');
  assert.equal(snapshot.tasks[0].title,'Verify tally');
 }finally{dom.window.close();}
});

test('workspace members keep group queues without team administration controls',async()=>{
 const {dom,w,requests}=await app(true,{tasks:[{id:'work',title:'Review booking',team:'Ops',owner:'Unassigned',status:'Up next',priority:'Normal',dependencies:[],notes:[],activity:[]}]},'operator@example.invalid','member');
 try{
  const doc=w.document;
  assert.equal(doc.querySelector('[data-page="groups"]'),null);
  assert.equal(doc.querySelector('[data-rename-group]'),null);
  assert.ok(doc.querySelector('[data-team="Ops"]'));
  doc.querySelector('#account-access').click();
  assert.equal(doc.querySelector('#access-form'),null);
  assert.ok(!requests.some(request=>new URL(request.url).pathname.endsWith('/workspace_access')));
  doc.querySelector('[data-close]').click();
  doc.querySelector('#quick-actions').click();
  assert.doesNotMatch(doc.querySelector('#command-results').textContent,/Groups & people/);
  doc.querySelector('[data-close]').click();
  const view=doc.querySelector('#extra-task-view');
  view.value='Focus';
  view.dispatchEvent(new w.Event('change'));
  assert.ok(doc.querySelector('.focus-layout'));
  assert.equal(doc.querySelector('#manage-spaces'),null);
  assert.equal(doc.querySelector('#focus-new-group'),null);
 }finally{dom.window.close();}
});
