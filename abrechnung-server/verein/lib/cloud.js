/* Übungsleiter-Abrechnung – Admin-Login über das lehrkram-Konto (/lib/lehrkram.js) + Aufrufe der <prefix>_admin_*-Funktionen
   Wer unter /konto/ schon angemeldet ist, wird direkt übernommen. Admin ist, wer auf der Plattform Admin ist. */
(function(){
'use strict';
const A=window.APP_CONFIG,P=A.prefix,L=window.Lehrkram;

function nutzer(){const s=L.lehrkraft.get();return s?{id:s.id,email:s.email}:null;}
async function rpc(fn,args){
  if(!L.angemeldet())throw new Error('Sitzung abgelaufen – bitte neu anmelden.');
  return L.lehrkraft.rpc(P+'_'+fn,args||{},'public');
}
async function login(email,pw){await L.anmelden(email,pw);}
function logout(){L.abmelden();}

function requireLogin(onReady,opts){
  opts=opts||{};
  if(L.angemeldet()){onReady(nutzer());return;}
  const ov=document.createElement('div');
  ov.innerHTML=`<style>
    .cl-ov{position:fixed;inset:0;z-index:9999;background:rgba(10,10,12,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 -apple-system,system-ui,sans-serif}
    .cl-ov form{background:#fff;color:#1a1a1a;border-radius:16px;padding:22px;width:100%;max-width:360px;box-shadow:0 20px 50px rgba(0,0,0,.4);border-top:4px solid ${A.verein.farbe}}
    .cl-ov h2{margin:0 0 4px;font-size:19px}.cl-ov p{margin:0 0 14px;color:#666;font-size:13px}
    .cl-ov input{width:100%;box-sizing:border-box;margin:0 0 10px;padding:11px 12px;border:1px solid #ccc;border-radius:10px;font-size:16px}
    .cl-ov button{width:100%;padding:12px;border:0;border-radius:10px;background:${A.verein.farbe};color:#fff;font-weight:700;font-size:16px}
    .cl-ov .err{color:${A.verein.farbe};font-size:13px;min-height:18px;margin-top:8px}</style>
    <div class="cl-ov"><form><h2>${opts.title||'Admin'}</h2><p>Anmelden mit deinem lehrkram-Konto.</p>
    <input type="email" name="e" placeholder="E-Mail" autocomplete="username" required>
    <input type="password" name="p" placeholder="Passwort" autocomplete="current-password" required>
    <button type="submit">Anmelden</button><div class="err"></div></form></div>`;
  document.body.appendChild(ov);
  const fm=ov.querySelector('form'),err=ov.querySelector('.err');
  fm.addEventListener('submit',async e=>{
    e.preventDefault();err.textContent='…';
    try{await login(fm.e.value.trim(),fm.p.value);ov.remove();onReady(nutzer());}
    catch(x){err.textContent=x.message;}
  });
}
window.Cloud={rpc,login,logout,requireLogin,user:nutzer};
})();
