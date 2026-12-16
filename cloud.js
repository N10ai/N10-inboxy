import {createClient} from '@supabase/supabase-js';
const recoveryCallback=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
export const client=createClient('https://hifqekelvzgquuputfzd.supabase.co','sb_publishable_P09r2oiIOmFecodZhIHH7A_q0V3Yc8K');
export const cloud={workspace:null,user:null,revision:0,pending:false,failed:false,role:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw Error(error.message);return data;}
export async function startCloud(onLoad,onDemo){
 const root=document.querySelector('#app');
 const recoveryPage=new URL(location.href).searchParams.get('recover')==='1';
 let finishRecovery;
 const recoveryEvent=new Promise(resolve=>{finishRecovery=resolve;});
 const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
  if(event==='PASSWORD_RECOVERY')finishRecovery(session);
 });
 const {data:{session}}=await client.auth.getSession();
 if((recoveryCallback||recoveryPage)&&session){
  let timer;
  const callbackSession=await Promise.race([recoveryEvent,new Promise(resolve=>{timer=setTimeout(resolve,1200);})]);
  clearTimeout(timer);
  subscription.unsubscribe();
  if(callbackSession)return updatePasswordScreen();
 }else subscription.unsubscribe();
 if(recoveryPage||recoveryCallback)return requestRecovery('', 'This reset link is invalid or expired. Request a new link.');
 if(!session)return authScreen();
 cloud.user=session.user;
 try{
 await rpc('inboxy_bootstrap');
 const {data,error}=await client.from('workspaces').select('*').order('created_at');if(error)throw error;
 if(!data.length)return chooseWorkspace([]);
 const selected=data.find(w=>w.id===localStorage.getItem('inboxy.selectedWorkspace'));
 if(selected)return enter(selected);
 return chooseWorkspace(data);
 }catch(e){authScreen(e.message);}
 async function enter(w){
 try{cloud.workspace=w;localStorage.setItem('inboxy.selectedWorkspace',w.id);
 const {data,error}=await client.from('workspace_members').select('role').eq('workspace_id',w.id).eq('user_id',cloud.user.id).single();if(error)throw error;cloud.role=data.role;
 const snapshot=await rpc('inboxy_load',{w:w.id});cloud.revision=snapshot.revision;onLoad(snapshot);
 }catch(e){cloud.workspace=null;authScreen(e.message);}}
 function chooseWorkspace(workspaces){
 root.innerHTML=`<main class="auth-shell"><section class="auth-card"><span class="eyebrow">INBOXY / CONNECTED WORK</span><h1>Your workspaces.</h1><p>Open your team’s space or create one. If your admin just granted access, refresh to join.</p>${workspaces.map(w=>`<button class="workspace-choice" data-workspace="${w.id}">${esc(w.name)} →</button>`).join('')}<form id="create-workspace"><label class="field">New workspace name<input name="name" required maxlength="100" placeholder="e.g. MIP Operations"></label><button class="primary">Create workspace</button></form><p id="auth-message" role="status"></p><button id="signout">Sign out</button></section></main>`;
 root.querySelectorAll('[data-workspace]').forEach(b=>b.onclick=()=>enter(workspaces.find(w=>w.id===b.dataset.workspace)));
 root.querySelector('#signout').onclick=()=>logout();
 root.querySelector('#create-workspace').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const name=new FormData(e.target).get('name').trim();const id=await rpc('inboxy_create_workspace',{n:name});await enter({id,name});}catch(err){root.querySelector('#auth-message').textContent=err.message;b.disabled=false;}};
 }
 function requestRecovery(email='',message=''){
  root.innerHTML=`<main class="auth-shell"><section class="auth-card"><h1>Reset your password</h1>
  <form id="recovery-form"><label class="field">Email<input name="email" type="email" autocomplete="email" required value="${esc(email)}"></label>
  <button class="primary">Send reset link</button></form><p id="recovery-status" role="status">${esc(message)}</p>
  <button id="back-to-signin" type="button">Back to sign in</button></section></main>`;
  const form=root.querySelector('#recovery-form');
  root.querySelector('#back-to-signin').onclick=()=>{
   if(recoveryPage)location.replace(location.pathname);else authScreen();
  };
  form.onsubmit=async event=>{
   event.preventDefault();
   const button=form.querySelector('button'),status=root.querySelector('#recovery-status');
   button.disabled=true;
   const redirectTo=new URL(location.pathname,location.origin);
   redirectTo.searchParams.set('recover','1');
   try{
    const {error}=await client.auth.resetPasswordForEmail(form.elements.email.value.trim(),{redirectTo:redirectTo.href});
    status.textContent=error&&error.status>=429?'Could not send the reset link right now. Try again later.':'If an account exists for this email, check your inbox for a reset link.';
   }catch{status.textContent='Could not request a reset link. Try again.';}
   finally{button.disabled=false;}
  };
 }
 function updatePasswordScreen(){
  root.innerHTML=`<main class="auth-shell"><section class="auth-card"><h1>Choose a new password</h1>
  <form id="new-password-form">
   <label class="field">New password<input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
   <label class="field">Confirm password<input name="confirm" type="password" minlength="8" autocomplete="new-password" required></label>
   <button class="primary">Save password</button>
  </form><p id="recovery-status" role="status"></p></section></main>`;
  const form=root.querySelector('#new-password-form');
  form.onsubmit=async event=>{
   event.preventDefault();
   const status=root.querySelector('#recovery-status'),button=form.querySelector('button');
   if(form.elements.password.value!==form.elements.confirm.value){status.textContent='Passwords must match.';return;}
   button.disabled=true;
   try{
    const {error}=await client.auth.updateUser({password:form.elements.password.value});
    if(error)throw error;
    history.replaceState(null,'',location.pathname);
    form.remove();
    status.textContent='Password updated.';
    const next=document.createElement('a');
    next.href=location.pathname;
    next.textContent='Continue to Inboxy';
    status.after(next);
   }catch(error){status.textContent=error.message||'Could not update your password.';}
   finally{button.disabled=false;}
  };
 }
 function authScreen(message=''){
 root.innerHTML=`<main class="auth-shell"><section class="auth-card"><span class="eyebrow">INBOXY / OPERATIONS, CONNECTED</span><h1>Every handoff.<br>One workspace.</h1><p>Sign in to keep your team’s requests, shipments, and next actions together.</p><form id="auth-form"><label class="field">Email<input name="email" type="email" autocomplete="email" required></label><label class="field">Password<input name="password" type="password" autocomplete="current-password" required minlength="8"></label><label class="field">Your name <small>For new accounts</small><input name="name" autocomplete="name" maxlength="80"></label><div class="actions"><button class="primary" name="mode" value="signin">Sign in</button><button name="mode" value="signup">Create account</button></div></form><p id="auth-message" role="status">${esc(message)}</p><button id="forgot-password" type="button">Forgot password?</button><button id="demo-mode">Explore the local demo →</button></section></main>`;
 root.querySelector('#demo-mode').onclick=onDemo;
 root.querySelector('#forgot-password').onclick=()=>requestRecovery(root.querySelector('#auth-form').elements.email.value);
 root.querySelector('#auth-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),mode=e.submitter.value;root.querySelectorAll('button').forEach(b=>b.disabled=true);try{
 const credentials={email:f.get('email'),password:f.get('password')};
 const {data,error}=mode==='signup'?await client.auth.signUp({...credentials,options:{data:{display_name:f.get('name')}}}):await client.auth.signInWithPassword(credentials);if(error)throw error;
 if(data.session)location.reload();else root.querySelector('#auth-message').textContent='Check your email to confirm your account. Then return here and sign in.';
 }catch(err){root.querySelector('#auth-message').textContent=err.message;}finally{root.querySelectorAll('button').forEach(b=>b.disabled=false);}};
 }
}
export async function logout(){if(cloud.pending||cloud.failed){alert('Your changes are not saved. Download a backup or finish saving before signing out.');return;}const {error}=await client.auth.signOut();if(error){alert(error.message);return;}location.reload();}
let queued=null,running=false;
export function saveCloud(snapshot,onError){
 if(cloud.failed){onError(Error('Cloud save is paused. Download your work and reload before editing further.'));return;}
 queued=structuredClone(snapshot);cloud.pending=true;paintStatus('Saving…');if(running)return;
 running=true;
 (async()=>{try{while(queued){const next=queued;queued=null;cloud.revision=await rpc('inboxy_save',{w:cloud.workspace.id,expected_revision:cloud.revision,snapshot:next});}cloud.pending=false;paintStatus('Saved to Supabase');}catch(e){queued=null;cloud.failed=true;cloud.pending=false;paintStatus('Not saved · export before reload');onError(e);}finally{running=false;}})();
}
function paintStatus(s){document.querySelector('[data-cloud-status]')?.replaceChildren(document.createTextNode(s));}
export async function refreshCloud(onLoad){if(!cloud.workspace||cloud.pending||cloud.failed||document.querySelector('#detail').open||document.activeElement?.matches('input,textarea,select'))return;try{const s=await rpc('inboxy_load',{w:cloud.workspace.id});if(!cloud.pending&&!cloud.failed&&s.revision>cloud.revision){cloud.revision=s.revision;onLoad(s);}}catch{paintStatus('Connection unavailable');}}
export async function accessPanel(container,onGrant){
 const {data,error}=await client.from('workspace_access').select('email,role').eq('workspace_id',cloud.workspace.id);if(error)throw error;
 container.innerHTML=`<h2>Workspace access</h2><p>Allow a teammate’s email, then share the app URL. They create their own account and confirm their email. This does not send an invitation email.</p><form id="access-form" class="form-grid"><label class="field">Email<input name="email" type="email" required></label><label class="field">Assignee name <small>Optional</small><input name="name" maxlength="80" placeholder="Name shown on tasks"></label><label class="field">Access role<select name="role"><option value="member">Member</option><option value="admin">Admin</option></select></label><button class="primary">Allow access</button></form><p>Owners and admins manage groups, profiles and access. Members work on operations. All members can see this workspace; group queues filter work.</p>${data.map(a=>`<p>${esc(a.email)} · ${esc(a.role)} <button data-revoke="${esc(a.email)}">Remove access</button></p>`).join('')}<p id="access-feedback" role="status"></p>`;
 container.querySelector('#access-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{const email=f.get('email').trim().toLowerCase(),role=f.get('role');await rpc('inboxy_grant_access',{w:cloud.workspace.id,e:email,r:role});onGrant?.({email,role,name:f.get('name').trim()});await accessPanel(container,onGrant);}catch(err){container.querySelector('#access-feedback').textContent=err.message;}};
 container.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{try{await rpc('inboxy_revoke_access',{w:cloud.workspace.id,e:b.dataset.revoke});await accessPanel(container,onGrant);}catch(err){container.querySelector('#access-feedback').textContent=err.message;}});
}
window.addEventListener('beforeunload',e=>{if(cloud.pending||cloud.failed){e.preventDefault();e.returnValue='';}});

export async function mailAction(action,args={}){
 if(!cloud.workspace)throw Error('Sign in and open a workspace to connect email.');
 const {data,error}=await client.functions.invoke('inboxy-mail',{body:{action,workspace:cloud.workspace.id,...args}});
 if(error){let message=error.message;try{const body=await error.context.json();message=body.error||message;}catch{}throw Error(message);}
 if(data?.error)throw Error(data.error);return data;
}
