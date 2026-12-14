/* Abrechnung (Vereine) – Speicher für Übungsleiter mit Zugangscode (Supabase-Funktionen <prefix>_get / <prefix>_save)
   Code kommt per Link (?c=ABC-XXXX-XXXX) oder Eingabe und wird nur auf diesem Gerät gemerkt.
   Lokale Kopie in localStorage, damit es auch ohne Netz in der Halle funktioniert. */
(function(){
'use strict';
const A=window.APP_CONFIG,CFG={url:A.supabaseUrl.replace(/\/+$/,''),key:A.supabaseKey},P=A.prefix;
const LS_CODE=P+'_code',LS_DOC=P+'_data';
/* Legacy-Anon-Key (JWT, lokales Supabase) zusätzlich als Bearer senden */
const H=()=>Object.assign({'apikey':CFG.key,'Content-Type':'application/json'},/^eyJ/.test(CFG.key)?{'Authorization':'Bearer '+CFG.key}:{});
const ls={get(k){try{return JSON.parse(localStorage.getItem(k));}catch(e){return null;}},
          set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}},
          del(k){try{localStorage.removeItem(k);}catch(e){}}};
const listeners=new Set();
function emit(s){listeners.forEach(f=>{try{f(s);}catch(e){}});}
let code=ls.get(LS_CODE),name='',verein=ls.get(P+'_verein');
const vereinMerken=v=>{if(v){verein=v;ls.set(P+'_verein',v);}};   // Name/Logo/Farben/Satz des Vereins (auch ohne Netz)
/* Mit lehrkram-Konto (gleiche Anmeldung wie trainerwerk): einmal Code eingeben, danach ohne Code */
const L=()=>window.Lehrkram||null;
const angemeldet=()=>!!(L()&&L().angemeldet());
let konto=false;   // true = Zugang über das angemeldete Konto
const krpc=(fn,args)=>L().lehrkraft.rpc(P+'_'+fn,args||{},'public');
const offlineFehler=e=>!e.invalid&&!/verknüpft|ungültig|angemeldet/i.test(e.message||'');
// Code der jeweils anderen Abrechnung erkennen (MTV-… gehört zu /handball/abrechnung/, ABR-… zu /handball/abrechnung-verein/)
const FREMD=[['MTV','der MTV-Abrechnung','/handball/abrechnung/'],['ABR','der Abrechnung für Vereine','/handball/abrechnung-verein/']];
const fremd=c=>{const s=String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return FREMD.find(f=>f[0]!==P.toUpperCase().slice(0,3)&&s.startsWith(f[0]))||null;};
const norm=c=>{const s=String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return s.length===11?s.slice(0,3)+'-'+s.slice(3,7)+'-'+s.slice(7):null;};

async function rpc(fn,args){
  const r=await fetch(CFG.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:H(),body:JSON.stringify(args)});
  const j=await r.json().catch(()=>null);
  if(!r.ok){const e=new Error(j&&j.message||('Fehler '+r.status));e.invalid=/ungültig/i.test(e.message);throw e;}
  return j;
}
/* Laden: Server gewinnt, außer lokal liegen ungesicherte neuere Änderungen */
async function load(){
  const local=ls.get(LS_DOC);
  try{
    const s=konto?await krpc('konto_get'):await rpc(P+'_get',{p_code:code});
    if(konto&&!s){const e=new Error('Kein Zugang mit diesem Konto verknüpft');e.invalid=true;throw e;}
    name=s.name||'';vereinMerken(s.verein);
    const srvTs=s.updated_at?Date.parse(s.updated_at):0;
    if(local&&local.dirty&&local.ts>srvTs){await push(local.data);return local.data;}
    if(s.data){ls.set(LS_DOC,{data:s.data,ts:srvTs,dirty:false});return s.data;}
    return local?local.data:null;
  }catch(e){
    if(e.invalid)throw e;
    emit('offline');return local?local.data:null;
  }
}
async function push(data){
  const t=konto?await krpc('konto_save',{p_data:data}):await rpc(P+'_save',{p_code:code,p_data:data});
  ls.set(LS_DOC,{data,ts:Date.parse(t),dirty:false});emit('saved');
}
let timer=null;
function save(data){
  ls.set(LS_DOC,{data,ts:Date.now(),dirty:true});emit('saving');
  clearTimeout(timer);timer=setTimeout(()=>{push(data).catch(()=>emit('offline'));},700);
}
window.addEventListener('online',()=>{const d=ls.get(LS_DOC);if((code||konto)&&d&&d.dirty)push(d.data).catch(()=>emit('offline'));});
function logout(){code=null;konto=false;verein=null;ls.del(LS_CODE);ls.del(LS_DOC);ls.del(P+'_verein');}
/* Code mit dem angemeldeten Konto verknüpfen */
async function verknuepfen(c){
  const s=await krpc('konto_verknuepfen',{p_code:c});
  konto=true;code=c;ls.set(LS_CODE,c);name=s.name||'';vereinMerken(s.verein);
  return s;
}
async function trennen(){await krpc('konto_trennen');konto=false;}

/* Zugang: Code aus Link übernehmen, sonst Eingabemaske. onReady(name) */
async function requireCode(onReady,opts){
  opts=opts||{};
  const q=new URLSearchParams(location.search),fromUrl=norm(q.get('c'));
  if(q.has('c'))history.replaceState(null,'',location.pathname);
  if(fromUrl&&fromUrl!==code){logout();code=fromUrl;ls.set(LS_CODE,code);}
  if(angemeldet()){
    try{
      const s=await krpc('konto_get');
      if(s){konto=true;const d=await load();onReady(name,d);return;}
      // noch nicht verknüpft: vorhandenen Code dieses Geräts verknüpfen
      if(code){await verknuepfen(code);const d=await load();onReady(name,d);return;}
      return ask(onReady,opts,'',true);
    }catch(e){
      if(offlineFehler(e)&&ls.get(LS_DOC)){konto=true;emit('offline');onReady(name,ls.get(LS_DOC).data);return;}
      if(!code)return ask(onReady,opts,/verknüpft/i.test(e.message)?e.message+'.':'',true);
    }
  }
  if(code){
    try{const d=await load();onReady(name,d);return;}
    catch(e){logout();return ask(onReady,opts,'Dieser Zugangscode gilt nicht mehr. Bitte neuen Code bei '+(A.kontakt||'der Vereinsverwaltung')+' anfragen.');}
  }
  ask(onReady,opts,'');
}
function ask(onReady,opts,msg,mitKonto){
  const ov=document.createElement('div');
  ov.innerHTML=`<style>
    .cd-ov{position:fixed;inset:0;z-index:9999;background:rgba(10,10,12,.72);display:flex;align-items:center;justify-content:center;padding:16px;font:15px/1.4 -apple-system,system-ui,sans-serif}
    .cd-ov form{background:#fff;color:#1a1a1a;border-radius:16px;padding:22px;width:100%;max-width:360px;box-shadow:0 20px 50px rgba(0,0,0,.4);border-top:4px solid ${A.verein.farbe}}
    .cd-ov h2{margin:0 0 4px;font-size:19px}.cd-ov p{margin:0 0 14px;color:#666;font-size:13px}
    .cd-ov input{width:100%;box-sizing:border-box;margin:0 0 10px;padding:11px 12px;border:1px solid #ccc;border-radius:10px;font-size:18px;text-transform:uppercase;letter-spacing:1px;text-align:center}
    .cd-ov button{width:100%;padding:12px;border:0;border-radius:10px;background:${A.verein.farbe};color:#fff;font-weight:700;font-size:16px;cursor:pointer}
    .cd-ov .err{color:${A.verein.farbe};font-size:13px;min-height:18px;margin-top:8px}</style>
    <div class="cd-ov"><form>${opts.logo?`<img src="${opts.logo}" alt="" style="display:block;height:64px;margin:0 auto 10px">`:''}
    <h2>${opts.title||'Zugang'}</h2><p>${mitKonto?'Gib einmal deinen Zugangscode ein. Danach ist er mit deinem lehrkram-Konto verknüpft und du brauchst ihn nicht mehr.':'Gib deinen Zugangscode ein. Du findest ihn in der Nachricht mit dem Link.'}</p>
    <input name="c" placeholder="${P.toUpperCase().slice(0,3)}-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
    <button type="submit">Weiter</button><div class="err">${msg}</div></form></div>`;
  document.body.appendChild(ov);
  const fm=ov.querySelector('form'),err=ov.querySelector('.err');
  fm.addEventListener('submit',async e=>{
    e.preventDefault();
    const fr=fremd(fm.c.value);if(fr){err.innerHTML='Das ist ein Code für '+fr[1]+'. Bitte dort eingeben: <a href="'+fr[2]+'">'+fr[1]+' öffnen</a>.';return;}
    const c=norm(fm.c.value);if(!c){err.textContent='Der Code hat das Format '+P.toUpperCase().slice(0,3)+'-XXXX-XXXX.';return;}
    err.textContent='…';code=c;
    try{
      if(mitKonto)await verknuepfen(c);
      const d=await load();ls.set(LS_CODE,code);ov.remove();onReady(name,d);}
    catch(x){code=null;konto=false;err.textContent=/verknüpft/i.test(x.message||'')?x.message+'.':(x.invalid||/ungültig/i.test(x.message||''))?'Code unbekannt. Bitte genau abtippen oder bei '+(A.kontakt||'der Vereinsverwaltung')+' nachfragen.':'Keine Verbindung – bitte später erneut versuchen.';}
  });
}

window.Store={verein:()=>verein,load,save,logout,requireCode,trennen,on:f=>listeners.add(f),name:()=>name,code:()=>code,
  konto:()=>konto?((L()&&L().lehrkraft.get()||{}).email||'Konto'):''};
})();
