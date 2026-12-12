/* Übungsleiter-Abrechnung – Admin-Login (Supabase-Konto) + Aufrufe der <prefix>_admin_*-Funktionen */
(function(){
'use strict';
const A=window.APP_CONFIG,CFG={url:A.supabaseUrl.replace(/\/+$/,''),key:A.supabaseKey},P=A.prefix;
const LS_SESSION=P+'_admin_session',LS_MAIL=P+'_admin_email';
const ls={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},
          set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}},
          del(k){try{localStorage.removeItem(k);}catch(e){}}};
let session=ls.get(LS_SESSION);

async function authReq(path,body){
  const r=await fetch(CFG.url+'/auth/v1/'+path,{method:'POST',headers:{'apikey':CFG.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error_description||j.msg||j.message||('Fehler '+r.status));
  return j;
}
function setSession(j){
  session={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Date.now()+(j.expires_in||3600)*1000,user:{id:j.user.id,email:j.user.email}};
  ls.set(LS_SESSION,session);
}
async function token(){
  if(!session)throw new Error('nicht angemeldet');
  if(Date.now()<session.expires_at-60000)return session.access_token;
  try{setSession(await authReq('token?grant_type=refresh_token',{refresh_token:session.refresh_token}));}
  catch(e){session=null;ls.del(LS_SESSION);throw new Error('Sitzung abgelaufen – bitte neu anmelden.');}
  return session.access_token;
}
async function rpc(fn,args){
  const r=await fetch(CFG.url+'/rest/v1/rpc/'+P+'_'+fn,{method:'POST',headers:{'apikey':CFG.key,'Authorization':'Bearer '+await token(),'Content-Type':'application/json'},body:JSON.stringify(args||{})});
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error(j&&j.message||('Fehler '+r.status));
  return j;
}
async function login(email,pw){setSession(await authReq('token?grant_type=password',{email,password:pw}));}
function logout(){session=null;ls.del(LS_SESSION);}

function requireLogin(onReady,opts){
  opts=opts||{};
  if(session){onReady(session.user);return;}
  const ov=document.createElement('div');
  ov.innerHTML=`<style>
    .cl-ov{position:fixed;inset:0;z-index:9999;background:rgba(10,10,12,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 -apple-system,system-ui,sans-serif}
    .cl-ov form{background:#fff;color:#1a1a1a;border-radius:16px;padding:22px;width:100%;max-width:360px;box-shadow:0 20px 50px rgba(0,0,0,.4);border-top:4px solid ${A.verein.farbe}}
    .cl-ov h2{margin:0 0 4px;font-size:19px}.cl-ov p{margin:0 0 14px;color:#666;font-size:13px}
    .cl-ov input{width:100%;box-sizing:border-box;margin:0 0 10px;padding:11px 12px;border:1px solid #ccc;border-radius:10px;font-size:16px}
    .cl-ov button{width:100%;padding:12px;border:0;border-radius:10px;background:${A.verein.farbe};color:#fff;font-weight:700;font-size:16px}
    .cl-ov .err{color:${A.verein.farbe};font-size:13px;min-height:18px;margin-top:8px}</style>
    <div class="cl-ov"><form><h2>${opts.title||'Admin'}</h2><p>Anmelden mit deinem Admin-Konto.</p>
    <input type="email" name="e" placeholder="E-Mail" autocomplete="username" required>
    <input type="password" name="p" placeholder="Passwort" autocomplete="current-password" required>
    <button type="submit">Anmelden</button><div class="err"></div></form></div>`;
  document.body.appendChild(ov);
  const fm=ov.querySelector('form'),err=ov.querySelector('.err'),last=ls.get(LS_MAIL);
  if(last)fm.e.value=last;
  fm.addEventListener('submit',async e=>{
    e.preventDefault();err.textContent='…';
    try{await login(fm.e.value.trim(),fm.p.value);ls.set(LS_MAIL,fm.e.value.trim());ov.remove();onReady(session.user);}
    catch(x){err.textContent=/invalid/i.test(x.message)?'E-Mail oder Passwort falsch.':x.message;}
  });
}
window.Cloud={rpc,login,logout,requireLogin,user:()=>session&&session.user};
})();
