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
function logout(){L.abmelden();}

function requireLogin(onReady,opts){
  opts=opts||{};
  if(L.angemeldet()){onReady(nutzer());return;}
  // Anmelden nur an einer Stelle: /konto/ (mit Rücksprung hierher), Kopfzeile zeigt den Knopf „Anmelden“
  const ov=document.createElement('div');ov.className='card';ov.style.cssText='max-width:420px;margin:24px auto';
  const h=document.createElement('h2');h.textContent=opts.title||'Admin';
  const t=document.createElement('p');t.className='muted';t.textContent='Bitte mit deinem lehrkram-Konto anmelden.';
  const a=document.createElement('a');a.className='btn pri';a.textContent='Anmelden';a.href='/konto/?zurueck='+encodeURIComponent(location.pathname+location.search);
  ov.append(h,t,a);(document.querySelector('main')||document.body).prepend(ov);
}
window.Cloud={rpc,logout,requireLogin,user:nutzer};
})();
