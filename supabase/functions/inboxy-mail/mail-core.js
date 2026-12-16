export const APP_URL='https://n10ai.github.io/N10-inboxy/';
export const PROVIDERS={
 gmail:{label:'Gmail / Google Workspace',auth:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scopes:'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send',idEnv:'GOOGLE_MAIL_CLIENT_ID',secretEnv:'GOOGLE_MAIL_CLIENT_SECRET'},
 outlook:{label:'Microsoft 365 / Outlook',auth:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scopes:'offline_access https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Mail.Send',idEnv:'MICROSOFT_MAIL_CLIENT_ID',secretEnv:'MICROSOFT_MAIL_CLIENT_SECRET'}
};
function binary(bytes){let result='';for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));return result;}
export function base64url(bytes){return btoa(binary(bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
export async function hash(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function challenge(s){return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));}
export function authorizationURL(provider,clientId,redirect,state,pkce){const p=PROVIDERS[provider];if(!p)throw Error('Unsupported provider');const u=new URL(p.auth);u.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:p.scopes,state,code_challenge:pkce,code_challenge_method:'S256',...(provider==='gmail'?{access_type:'offline',prompt:'consent'}:{response_mode:'query',prompt:'select_account'})}).toString();return u.href;}
export function plainHTML(s){return String(s||'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<(br|\/p|\/div)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();}
function decoded(s){try{const b=atob((s||'').replaceAll('-','+').replaceAll('_','/'));return new TextDecoder().decode(Uint8Array.from(b,c=>c.charCodeAt(0)));}catch{return '';}}
export function gmailRecord(message,connection,id){
 const header=name=>(message.payload?.headers||[]).find(item=>item.name.toLowerCase()===name)?.value||'';
 const plain=[],html=[],attachments=[];
 function walk(part){
  if(part.filename && part.body?.attachmentId){
   attachments.push({name:part.filename,id:part.body.attachmentId,size:part.body.size||0});
  }else if(part.mimeType==='text/plain'&&part.body?.data)plain.push(decoded(part.body.data));
  else if(part.mimeType==='text/html'&&part.body?.data)html.push(decoded(part.body.data));
  (part.parts||[]).forEach(walk);
 }
 if(message.payload)walk(message.payload);
 return {id,connectionId:connection,provider:'gmail',providerMessageId:message.id,threadId:message.threadId,
  internetMessageId:header('message-id'),replyTo:header('reply-to')||header('from'),from:header('from'),
  subject:header('subject')||'(No subject)',body:(plain.join('\n')||plainHTML(html.join('\n'))||message.snippet||'').slice(0,100000),
  htmlBody:html.join('\n').slice(0,200000),date:new Date(Number(message.internalDate)||Date.now()).toISOString(),taskId:null,attachments};
}
export function outlookRecord(m,connection,id){const from=m.from?.emailAddress;return {id,connectionId:connection,provider:'outlook',providerMessageId:m.id,threadId:m.conversationId,internetMessageId:m.internetMessageId||'',replyTo:m.replyTo?.[0]?.emailAddress?.address||from?.address||'',from:from?.name?`${from.name} <${from.address}>`:from?.address||'',subject:m.subject||'(No subject)',body:(m.body?.contentType?.toLowerCase()==='html'?plainHTML(m.body.content):m.body?.content||m.bodyPreview||'').slice(0,100000),htmlBody:m.body?.contentType?.toLowerCase()==='html'?String(m.body.content||'').slice(0,200000):'',date:m.receivedDateTime||new Date().toISOString(),taskId:null};}
export function safeAddress(s){const address=String(s||'').trim();if(!/^[^\s<>@,;\r\n]+@[^\s<>@,;\r\n]+\.[^\s<>@,;\r\n]+$/.test(address))throw Error('Use a valid recipient email address');return address;}
export function gmailReply(original,to,subject,body){const headers=[`To: ${safeAddress(to)}`,`Subject: =?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(String(subject).slice(0,400))))}?=`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64'];if(/^<[^\r\n<>]+>$/.test(original.internetMessageId||'')){headers.push(`In-Reply-To: ${original.internetMessageId}`,`References: ${original.internetMessageId}`);}const encodedBody=btoa(binary(new TextEncoder().encode(body))).match(/.{1,76}/g)?.join('\r\n')||'';return base64url(new TextEncoder().encode(headers.join('\r\n')+'\r\n\r\n'+encodedBody));}
