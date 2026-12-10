/* ===== Fach: Sachunterricht – Wetter (Klasse 3) =====
   Nach dem Sachunterrichts-Wissenstest „Wetter“ und dem Wettertagebuch:
   Wetterelemente + Symbole, Thermometer ablesen/einstellen, warum die Flüssigkeit steigt/sinkt,
   Wetterkarte lesen (auch: welche Angabe passt nicht?), Blitz und Donner, Klimazonen, Wettertagebuch. */
(function(){
const INK="#2b2340", RED="#d62839", ORANGE="#ff8a3d";

/* ---------- Bausteine ---------- */
const SYM = { sonnig:"☀️", "teilweise bewölkt":"⛅", bewölkt:"☁️", Regen:"🌧️", Schnee:"🌨️", Gewitter:"⛈️", Nebel:"🌫️" };
const big = (e,size=4) => `<div style="font-size:${size}rem;text-align:center;line-height:1.1">${e}</div>`;

/* Thermometer -20 … 50 °C, Striche je 1 °C, Zahlen je 10 °C (links je 5) */
const T_MIN=-20, T_MAX=50, PX=5, TOP=24;
const yT = t => TOP + (T_MAX - t)*PX;
function thermo(value, opt={}){
  const W=150, H=yT(T_MIN)+60, cx=62, bulbY=yT(T_MIN)+30;
  let s=`<svg viewBox="0 0 ${W} ${H}" width="${opt.w||170}" class="thermo" style="touch-action:none">`;
  s+=`<rect x="4" y="4" width="${W-8}" height="${H-8}" rx="10" fill="#f4efe6" stroke="#c9b9a2" stroke-width="2"/>`;
  s+=`<rect x="${cx-7}" y="${TOP-12}" width="14" height="${bulbY-TOP+12}" rx="7" fill="#fff" stroke="${INK}" stroke-width="2.5"/>`;
  s+=`<circle cx="${cx}" cy="${bulbY}" r="15" fill="${value===null?"#fff":RED}" stroke="${INK}" stroke-width="2.5"/>`;
  if(value!==null) s+=`<rect id="col" x="${cx-4}" y="${yT(value)}" width="8" height="${bulbY-yT(value)}" fill="${RED}"/>`;
  for(let t=T_MIN;t<=T_MAX;t++){ const y=yT(t), l=t%10===0?16:t%5===0?11:6;
    s+=`<line x1="${cx+9}" y1="${y}" x2="${cx+9+l}" y2="${y}" stroke="${INK}" stroke-width="${t%5===0?1.8:1}"/>`;
    if(t%10===0) s+=`<text x="${cx+30}" y="${y+5}" font-size="14" font-weight="700" fill="${INK}">${t}</text>`;
    if(t%10!==0 && t%5===0) s+=`<text x="${cx-14}" y="${y+5}" font-size="12" text-anchor="end" fill="${INK}">${Math.abs(t)}</text>`;
  }
  s+=`<text x="${W/2}" y="${H-12}" font-size="13" text-anchor="middle" fill="#7a7090">°C</text>`;
  return s+"</svg>";
}
/* Windsack: 0 = Windstille (hängt), 1 = leichter Wind (schräg), 2 = starker Wind (waagerecht) */
function windsack(stufe, w=120){
  const ang=[78,35,0][stufe];
  return `<svg viewBox="0 0 120 120" width="${w}"><line x1="22" y1="12" x2="22" y2="112" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <g transform="rotate(${ang} 22 22)"><path d="M22 10 L92 16 L92 28 L22 34 Z" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
    <path d="M36 11.2 L50 12.4 L50 31.6 L36 32.8 Z M64 13.6 L78 14.8 L78 29.2 L64 30.4 Z" fill="${RED}"/></g></svg>`;
}
const WIND_NAME=["Windstille","leichter Wind","starker Wind"];

/* Zahlentastatur mit Minus (für Temperaturen unter 0) */
function tempEingabe(ans, extra={}){
  return Object.assign({ type:"custom", showAns:`${ans} °C`, givenText:g=>g+" °C", check:g=>Number(g)===ans,
    mount(el, submit){ let neg=false, v="";
      const draw=()=>{ el.innerHTML=`<div class="answer"><div class="ansfield">${neg?"−":""}${v||"&nbsp;"} °C</div></div>
        <div class="keypad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button class="key" data-k="${n}">${n}</button>`).join("")}
        <button class="key del" data-k="del">⌫</button><button class="key" data-k="0">0</button><button class="key" data-k="neg" style="background:#eef3ff">− / +</button></div>
        <button class="btn wide" data-k="ok" style="margin-top:10px;background:var(--ok);box-shadow:0 4px 0 #1f8a51">✓ Fertig</button>`;
        el.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{ const k=b.dataset.k;
          if(k==="ok"){ if(v==="") return; el.querySelectorAll("button").forEach(x=>x.disabled=true); submit(String((neg?-1:1)*Number(v))); return; }
          if(k==="del") v=v.slice(0,-1); else if(k==="neg") neg=!neg; else if(v.length<2) v+=k; draw(); }); };
      draw(); } }, extra);
}
/* Thermometer einstellen: Säule mit Knöpfen oder Tippen auf die Skala */
function thermoEinstellen(target){
  return { q:`Stelle das Thermometer auf <b>${target} °C</b>.`, small:true, type:"custom", showAns:`${target} °C`,
    givenText:g=>g+" °C", check:g=>Number(g)===target,
    ex:`Bei ${target} °C endet die rote Säule genau am Strich ${target<0?"unter":"über"} der 0${target%5? " – zähle die kleinen Striche ab":""}.`,
    mount(el, submit){ let val=0;
      const draw=()=>{ el.innerHTML=`<div class="fig" id="tf">${thermo(val,{w:190})}</div>
        <p class="center muted" style="margin:4px 0">Tippe auf die Skala oder benutze die Knöpfe.</p>
        <div class="row" style="justify-content:center">${[["−5",-5],["−1",-1],["+1",1],["+5",5]].map(([l,d])=>`<button class="btn sec" style="padding:10px 16px" data-d="${d}">${l}</button>`).join("")}</div>
        <button class="btn wide" data-a="ok" style="margin-top:12px;background:var(--ok);box-shadow:0 4px 0 #1f8a51">✓ Fertig</button>`;
        el.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{ val=Math.max(T_MIN,Math.min(T_MAX,val+Number(b.dataset.d))); draw(); });
        const svg=el.querySelector("svg");
        svg.addEventListener("pointerdown",e=>{ const r=svg.getBoundingClientRect(); const y=(e.clientY-r.top)*svg.viewBox.baseVal.height/r.height;
          val=Math.max(T_MIN,Math.min(T_MAX,Math.round(T_MAX-(y-TOP)/PX))); draw(); });
        el.querySelector('[data-a="ok"]').onclick=()=>{ el.querySelectorAll("button").forEach(x=>x.disabled=true); submit(String(val)); };
      };
      draw(); } };
}

/* ---------- Wetterkarte ---------- */
const CITIES=[["Emden",75,125],["Bremen",215,140],["Hamburg",345,90],["Osnabrück",95,265],["Hannover",270,265],["Braunschweig",385,285],["Göttingen",255,375],["Lüneburg",380,170]];
function karte(eintraege){ // [{city, wetter, temp}]
  let s=`<svg viewBox="0 0 470 420" width="100%" style="max-width:520px">
    <rect x="0" y="0" width="470" height="420" rx="16" fill="#cfe6f7"/>
    <path d="M30 70 C 80 40 140 70 180 60 C 230 40 260 30 300 40 C 350 25 420 50 455 80 L 455 410 L 15 410 L 15 90 Z" fill="#f4efe6" stroke="#b8a98f" stroke-width="2"/>
    <text x="70" y="40" font-size="14" fill="#5b7b97" font-style="italic">Nordsee</text>`;
  for(const e of eintraege){ const [n,x,y]=CITIES.find(c=>c[0]===e.city);
    s+=`<circle cx="${x}" cy="${y}" r="6" fill="${INK}"/><text x="${x}" y="${y+26}" font-size="21" font-weight="700" text-anchor="middle" fill="${INK}" paint-order="stroke" stroke="#f4efe6" stroke-width="5">${n}</text>
      <text x="${x-52}" y="${y-6}" font-size="42">${SYM[e.wetter]}</text>
      <circle cx="${x+34}" cy="${y-26}" r="25" fill="#fff" stroke="${INK}" stroke-width="2.5"/><text x="${x+34}" y="${y-20}" font-size="17" font-weight="700" text-anchor="middle" fill="${INK}">${e.temp}°</text>`; }
  return s+"</svg>";
}
const passt = (w,t) => w==="Schnee"? t<=2 : w==="Gewitter"? t>=8 : true;
function zufallsKarte(k=4, mitFehler=false){
  const cs=shuffle(CITIES.map(c=>c[0])).slice(0,k);
  const es=cs.map(c=>{ let w,t; do{ w=pick(Object.keys(SYM).filter(x=>x!=="Nebel")); t=r(-5,28); }while(!passt(w,t)); return {city:c,wetter:w,temp:t}; });
  if(mitFehler){ const i=r(0,k-1); es[i] = Math.random()<.6 ? {city:es[i].city, wetter:"Schnee", temp:r(18,30)} : {city:es[i].city, wetter:"sonnig", temp:r(55,60)}; es.fehler=i; }
  return es;
}

/* ---------- Wettertagebuch ---------- */
const TAGE=["Montag","Dienstag","Mittwoch","Donnerstag","Freitag"];
function tagebuch(){
  const temps=[]; let t=r(2,10); for(let i=0;i<5;i++){ temps.push(t); t=Math.max(-3,Math.min(14,t+r(-3,3))); }
  const rows=TAGE.map((d,i)=>({tag:d, bew:pick(["sonnig","teilweise bewölkt","bewölkt","bewölkt","Nebel"]), nied:pick(["–","–","–","Regen","Regen","Schnee"]), wind:r(0,2), temp:temps[i]}));
  rows.forEach(x=>{ if(x.nied==="Schnee" && x.temp>2) x.nied="Regen"; if(x.nied!=="–" && x.bew==="sonnig") x.bew="bewölkt"; });
  const html=`<div style="width:100%"><table class="stat" style="font-size:.85rem;background:#fff;table-layout:fixed">
    <tr><th style="width:22%"></th>${rows.map(x=>`<th style="text-align:center">${x.tag.slice(0,2)}</th>`).join("")}</tr>
    <tr><td>Wolken</td>${rows.map(x=>`<td style="text-align:center;font-size:1.4rem">${SYM[x.bew]}</td>`).join("")}</tr>
    <tr><td>Regen / Schnee</td>${rows.map(x=>`<td style="text-align:center;font-size:1.3rem">${x.nied==="–"?"–":x.nied==="Regen"?"💧":"❄️"}</td>`).join("")}</tr>
    <tr><td>Wind</td>${rows.map(x=>`<td style="text-align:center">${windsack(x.wind,34)}</td>`).join("")}</tr>
    <tr><td>Temp.</td>${rows.map(x=>`<td style="text-align:center;font-weight:700">${x.temp}°</td>`).join("")}</tr></table></div>`;
  return {rows, html};
}

/* ---------- Wissen ---------- */
const ELEMENT = { Niederschlag:["Regen","Schnee","Hagel","Gewitter","Nieselregen"], Bewölkung:["sonnig","teilweise bewölkt","bewölkt","bedeckt","wolkenlos"], Wind:["leichter Wind","starker Wind","Windstille","Sturm"], Temperatur:["Hitze","Kälte","30 °C","−5 °C","Frost"] };
const ELEMENTE = Object.keys(ELEMENT);

const TOPICS = [
{ id:"su_elemente", name:"Die vier Wetterelemente", icon:"🌦️", gens:[
  {sub:"zuordnen", label:"Beispiel → Wetterelement", w:4, f(){ const el=pick(ELEMENTE), b=pick(ELEMENT[el]);
     return {q:`Zu welchem Wetterelement gehört <b>${b}</b>?`, small:true, type:"mc", ans:el, opts:shuffle(ELEMENTE), ex:`${b} gehört zu ${el}. Die vier Wetterelemente sind Niederschlag, Bewölkung, Wind und Temperatur.`}; }},
  {sub:"symbol", label:"Wettersymbole erkennen", w:3, f(){ const k=pick(Object.keys(SYM)); const opts=uniqOpts(k,Object.keys(SYM));
     return {q:"Was zeigt dieses Wettersymbol?", small:true, extra:big(SYM[k],5), type:"mc", ans:k, opts, ex:`${SYM[k]} = ${k}.`}; }},
  {sub:"symbolfinden", label:"Symbol zum Wort finden", w:2, f(){ const k=pick(Object.keys(SYM)); const opts=uniqOpts(k,Object.keys(SYM)); const labels={}; opts.forEach(o=>labels[o]=`<span style="font-size:2.4rem">${SYM[o]}</span>`);
     return {q:`Welches Symbol bedeutet <b>${k}</b>?`, small:true, type:"mc", ans:k, opts, labels, showAns:SYM[k], ex:`${k}: ${SYM[k]}`}; }},
  {sub:"welche", label:"Welche vier Wetterelemente gibt es?", w:2, f(){ const richtig="Niederschlag, Bewölkung, Wind, Temperatur";
     return {q:"Welche vier Wetterelemente habt ihr gelernt?", small:true, type:"mc", one:true, ans:richtig, opts:shuffle([richtig,"Regen, Schnee, Sonne, Wolke","Niederschlag, Bewölkung, Nebel, Hitze","Wind, Sturm, Temperatur, Thermometer"]), ex:"Niederschlag, Bewölkung, Wind und Temperatur."}; }},
  {sub:"windsack", label:"Windsack lesen", w:3, f(){ const s=r(0,2);
     return {q:"Wie stark ist der Wind?", small:true, extra:`<div style="display:flex;justify-content:center">${windsack(s,150)}</div>`, type:"mc", ans:WIND_NAME[s], opts:WIND_NAME.slice(), ex:"Hängt der Windsack schlaff herunter, ist Windstille. Steht er schräg, weht leichter Wind. Steht er waagerecht, ist starker Wind."}; }},
  {sub:"lueckeEl", label:"Lückentext Wetterelemente", w:1, f(){ return lueckentext("", ["Regen, Schnee und Hagel gehören zum ",["Niederschlag"],". Ob die Sonne scheint oder Wolken am Himmel sind, nennt man ",["Bewölkung"],". Wie stark der ",["Wind"]," weht, zeigt der Windsack. Die ",["Temperatur"]," misst man mit dem Thermometer."], ["Nebel"]); }},
]},
{ id:"su_thermo", name:"Thermometer ablesen und einstellen", icon:"🌡️", gens:[
  {sub:"ablesen", label:"Temperatur ablesen", w:4, f(){ const t=Math.random()<.5? r(-4,10)*5 : r(-20,45);
     return Object.assign(tempEingabe(t),{q:"Welche Temperatur zeigt das Thermometer?", small:true, extra:thermo(t),
       ex: t<0 ? `Die Säule endet <b>unter</b> der 0 – das ist Minus: ${t} °C.` : `Die Säule endet bei ${t} °C.`}); }},
  {sub:"einstellen", label:"Flüssigkeitssäule einstellen", w:4, f(){ return thermoEinstellen(Math.random()<.4? r(-4,9)*5 : r(-20,45)); }},
  {sub:"minus", label:"Plus oder Minus?", w:2, f(){ const t=r(2,18)*(Math.random()<.5?1:-1);
     return {q:"Ist das eine Temperatur über oder unter 0?", small:true, extra:thermo(t), type:"mc", one:true, ans: t<0?"unter 0 – also Minusgrade":"über 0 – also Plusgrade", opts:["über 0 – also Plusgrade","unter 0 – also Minusgrade"], ex:`Die Säule endet bei ${t} °C – ${t<0?"unter":"über"} der 0.`}; }},
  {sub:"vergleich", label:"Was ist kälter / wärmer?", w:2, f(){ let a=r(-15,25), b=r(-15,25); if(a===b) b=a+3; const kalt=Math.random()<.5;
     const ans = kalt? Math.min(a,b) : Math.max(a,b);
     return {q:`Was ist <b>${kalt?"kälter":"wärmer"}</b>?`, small:true, type:"mc", ans:`${ans} °C`, opts:[`${a} °C`,`${b} °C`], ex:`Je tiefer die Säule, desto kälter. Minusgrade sind kälter als 0 °C.`}; }},
  {sub:"hitzekaelte", label:"Hitze oder Kälte?", w:1, f(){ const t=pick([-10,-5,0,3,8,25,30,35]);
     const a = t>=25? "Hitze – sehr warm" : t<=0? "Frost – es kann frieren" : "kühl";
     return {q:`Wie fühlt sich <b>${t} °C</b> an?`, small:true, type:"mc", one:true, ans:a, opts:["Hitze – sehr warm","kühl","Frost – es kann frieren"], ex:"Ab etwa 25 °C ist es heiß, bei 0 °C und darunter gefriert Wasser."}; }},
]},
{ id:"su_warum", name:"Warum steigt die Flüssigkeit?", icon:"🔬", gens:[
  {sub:"warum", label:"Warum steigt / sinkt die Flüssigkeit?", w:4, f(){ const steigt=Math.random()<.5;
     const a= steigt? "Die Flüssigkeit wird warm und dehnt sich aus. Sie braucht mehr Platz und steigt." : "Die Flüssigkeit kühlt ab und zieht sich zusammen. Sie braucht weniger Platz und sinkt.";
     const f= steigt? ["Die Flüssigkeit wird kalt und steigt nach oben.","Die Flüssigkeit wird aus der Luft nachgefüllt.","Das Thermometer wird geschüttelt."] : ["Die Flüssigkeit läuft unten heraus.","Die Flüssigkeit dehnt sich aus und sinkt.","Die Flüssigkeit verdunstet."];
     return {q:`Warum <b>${steigt?"steigt":"sinkt"}</b> die Flüssigkeit im Thermometer?`, small:true, type:"mc", one:true, ans:a, opts:shuffle([a,...f]),
       ex:"Wärme → die Flüssigkeit dehnt sich aus → braucht mehr Platz → steigt.<br>Kälte → sie zieht sich zusammen → braucht weniger Platz → sinkt."}; }},
  {sub:"luecke", label:"Lückentext: So funktioniert das Thermometer", w:4, f(){ return pick([
     ()=>lueckentext("", ["Wenn es warm wird, ",["dehnt"]," sich die Flüssigkeit im Thermometer aus. Sie braucht mehr ",["Platz"]," und ",["steigt"]," im Röhrchen nach oben. Wenn es kalt wird, ",["zieht"]," sie sich zusammen und ",["sinkt"],"."], ["fällt heraus"]),
     ()=>lueckentext("", ["Das Thermometer misst die ",["Temperatur"],". Man misst sie in Grad ",["Celsius"],". Unter 0 °C spricht man von ",["Minusgraden"],". Dann kann Wasser zu Eis ",["gefrieren"],"."], ["Wind"]),
   ])(); }},
  {sub:"kette", label:"Erklärung in Reihenfolge bringen", w:2, f(){ const steigt=Math.random()<.5;
     return reihenfolge( steigt ? ["Es wird wärmer.","Die Flüssigkeit im Thermometer wird warm.","Sie dehnt sich aus und braucht mehr Platz.","Die Flüssigkeit steigt im Röhrchen nach oben."]
                                : ["Es wird kälter.","Die Flüssigkeit im Thermometer kühlt ab.","Sie zieht sich zusammen und braucht weniger Platz.","Die Flüssigkeit sinkt im Röhrchen nach unten."],
       "Bringe die Erklärung in die richtige Reihenfolge."); }},
  {sub:"rf", label:"Richtig oder falsch?", w:2, f(){ const P=[["Wird die Flüssigkeit warm, dehnt sie sich aus.",true],["Wird die Flüssigkeit kalt, braucht sie mehr Platz.",false],["Im Thermometer kommt neue Flüssigkeit dazu, wenn es warm wird.",false],["Wenn es kälter wird, sinkt die Säule.",true],["Die Flüssigkeit zieht sich bei Kälte zusammen.",true]];
     const [s,w]=pick(P); return {q:`Stimmt das?<br><i>„${s}“</i>`, small:true, type:"mc", ans:w?"richtig":"falsch", opts:["richtig","falsch"], ex:"Warm → ausdehnen → mehr Platz → steigt. Kalt → zusammenziehen → weniger Platz → sinkt. Es kommt keine Flüssigkeit dazu."}; }},
]},
{ id:"su_karte", name:"Wetterkarte lesen", icon:"🗺️", gens:[
  {sub:"wetterin", label:"Wie ist das Wetter in …?", w:4, f(){ const es=zufallsKarte(5); const e=pick(es);
     return {q:`Wie ist das Wetter in <b>${e.city}</b>?`, small:true, extra:karte(es), type:"mc", ans:e.wetter, opts:uniqOpts(e.wetter,Object.keys(SYM).filter(x=>x!=="Nebel")), ex:`Bei ${e.city} steht ${SYM[e.wetter]} – das bedeutet ${e.wetter}.`}; }},
  {sub:"temp", label:"Temperatur ablesen", w:2, f(){ const es=zufallsKarte(5); const e=pick(es);
     return Object.assign(tempEingabe(e.temp),{q:`Wie warm ist es in <b>${e.city}</b>?`, small:true, extra:karte(es), ex:`Im Kreis neben ${e.city} steht ${e.temp} °C.`}); }},
  {sub:"waermste", label:"Wo ist es am wärmsten / kältesten?", w:2, f(){ let es; do{ es=zufallsKarte(4); }while(new Set(es.map(e=>e.temp)).size<4);
     const w=Math.random()<.5; const e=es.reduce((a,b)=> (w? b.temp>a.temp : b.temp<a.temp)? b : a);
     return {q:`In welcher Stadt ist es am <b>${w?"wärmsten":"kältesten"}</b>?`, small:true, extra:karte(es), type:"mc", ans:e.city, opts:shuffle(es.map(x=>x.city)), ex:`${es.map(x=>`${x.city} ${x.temp} °C`).join(", ")}.`}; }},
  {sub:"fehler", label:"Welche Angabe passt nicht?", w:3, f(){ const es=zufallsKarte(4,true); const e=es[es.fehler];
     return {q:"Eine Stadt hat eine falsche Angabe gemacht. Welche?", small:true, extra:karte(es), type:"mc", ans:e.city, opts:shuffle(es.map(x=>x.city)),
       ex: e.wetter==="Schnee" ? `In ${e.city}: Schnee bei ${e.temp} °C geht nicht – Schnee gibt es nur, wenn es kalt ist (um 0 °C oder darunter).` : `In ${e.city}: ${e.temp} °C gibt es bei uns nicht – so heiß wird es in Deutschland nie.`}; }},
]},
{ id:"su_gewitter", name:"Blitz und Donner", icon:"⚡", gens:[
  {sub:"warum", label:"Warum hört man den Donner später?", w:4, f(){ const a="Das Licht ist viel schneller als der Schall.";
     return {q:"Blitz und Donner entstehen gleichzeitig. Warum hören wir den Donner erst später?", small:true, type:"mc", one:true, ans:a, opts:shuffle([a,"Der Donner kommt erst nach dem Blitz zur Welt.","Der Blitz ist lauter als der Donner.","Der Donner muss erst warm werden."]),
       ex:"Der Blitz erhitzt die Luft sehr stark – dadurch knallt es (Donner). Das Licht vom Blitz ist sofort bei uns, der Schall (Donner) braucht länger: etwa 3 Sekunden für 1 Kilometer."}; }},
  {sub:"km", label:"Sekunden zählen → Entfernung", w:4, f(){ const km=r(1,5), s=km*3;
     return {q:`Zwischen Blitz und Donner zählst du <b>${s} Sekunden</b>.<br>Wie viele Kilometer ist das Gewitter entfernt?`, small:true, type:"num", ans:km, ex:`Der Schall braucht etwa 3 Sekunden für 1 km. ${s} : 3 = ${km} km.`}; }},
  {sub:"kmrueck", label:"Entfernung → Sekunden", w:1, f(){ const km=r(1,4);
     return {q:`Das Gewitter ist <b>${km} km</b> entfernt.<br>Wie viele Sekunden liegen ungefähr zwischen Blitz und Donner?`, small:true, type:"num", ans:km*3, ex:`Für jeden Kilometer etwa 3 Sekunden: ${km} · 3 = ${km*3}.`}; }},
  {sub:"naeher", label:"Kommt das Gewitter näher?", w:1, f(){ const a=r(6,12), b=a+pick([-3,-2,2,3]); const naeher=b<a;
     return {q:`Erst zählst du ${a} Sekunden, beim nächsten Blitz ${b} Sekunden.<br>Was bedeutet das?`, small:true, type:"mc", one:true, ans:naeher?"Das Gewitter kommt näher.":"Das Gewitter zieht weg.", opts:["Das Gewitter kommt näher.","Das Gewitter zieht weg."], ex:"Weniger Sekunden = näher. Mehr Sekunden = weiter weg."}; }},
  {sub:"sicher", label:"Richtig verhalten bei Gewitter", w:2, f(){ const ja=["ins Haus gehen","sich ins Auto setzen","aus dem Wasser gehen"], nein=["sich unter einen einzelnen Baum stellen","auf einen Hügel steigen","im See weiter schwimmen","mit einem Regenschirm auf dem Feld stehen"];
     const a=pick(ja); return {q:"Was ist bei Gewitter <b>richtig</b>?", small:true, type:"mc", one:true, ans:a, opts:shuffle([a,...shuffle(nein).slice(0,3)]), ex:"Im Haus oder im Auto bist du sicher. Nicht unter einzelne Bäume, nicht auf Hügel, raus aus dem Wasser."}; }},
]},
{ id:"su_klima", name:"Die drei Klimazonen", icon:"🌍", gens:[
  {sub:"bild", label:"Bild → Klimazone", w:4, f(){ const B=[["🐧🧊","polares"],["🐻‍❄️❄️","polares"],["🏔️❄️⛄","polares"],["🌴🏝️☀️","tropisches"],["🦜🌴🐒","tropisches"],["🌵🏜️☀️","tropisches"],["🌳🏡🌷","gemäßigtes"],["🍂🌳🌧️","gemäßigtes"],["🐄🌾🌲","gemäßigtes"]];
     const [e,z]=pick(B); return {q:"In welcher Klimazone findet man das?", small:true, extra:big(e,4), type:"mc", ans:`${z} Klima`, opts:["polares Klima","gemäßigtes Klima","tropisches Klima"],
       ex:{polares:"Polares Klima: sehr kalt, Eis und Schnee – z. B. bei Pinguinen und Eisbären.",tropisches:"Tropisches Klima: sehr warm – Palmen, Regenwald, auch heiße Wüsten.",gemäßigtes:"Gemäßigtes Klima: nicht zu heiß, nicht zu kalt, vier Jahreszeiten – so wie bei uns."}[z]}; }},
  {sub:"beschreibung", label:"Beschreibung → Klimazone", w:3, f(){ const D=[["Hier ist es das ganze Jahr sehr kalt. Es gibt viel Eis und Schnee.","polares"],["Hier ist es das ganze Jahr sehr warm.","tropisches"],["Hier gibt es Frühling, Sommer, Herbst und Winter. Es ist nicht zu heiß und nicht zu kalt.","gemäßigtes"]];
     const [d,z]=pick(D); return {q:`Welche Klimazone ist das?<br><i>${d}</i>`, small:true, type:"mc", ans:`${z} Klima`, opts:["polares Klima","gemäßigtes Klima","tropisches Klima"], ex:`Das ist das ${z} Klima.`}; }},
  {sub:"wir", label:"In welcher Klimazone wohnen wir?", w:1, f(){ return {q:"In welcher Klimazone liegt Deutschland?", small:true, type:"mc", ans:"gemäßigtes Klima", opts:["polares Klima","gemäßigtes Klima","tropisches Klima"], ex:"Deutschland liegt im gemäßigten Klima – mit vier Jahreszeiten."}; }},
  {sub:"luecke", label:"Lückentext Klimazonen", w:2, f(){ return lueckentext("", ["Es gibt drei große Klimazonen. Am Nord- und Südpol ist das ",["polare"]," Klima. Rund um den Äquator ist es sehr warm, dort ist das ",["tropische"]," Klima. Dazwischen liegt das ",["gemäßigte"]," Klima – dort wohnen wir."], ["nasse"]); }},
]},
{ id:"su_tagebuch", name:"Wettertagebuch", icon:"📒", gens:[
  {sub:"lesen", label:"Wettertagebuch lesen", w:5, f(){ const {rows,html}=tagebuch(); const t=r(0,4);
     if(t<=1){ const w=t===0; if(new Set(rows.map(x=>x.temp)).size<5) return this.f(); const x=rows.reduce((a,b)=>(w? b.temp>a.temp : b.temp<a.temp)?b:a);
       return {q:`An welchem Tag war es am <b>${w?"wärmsten":"kältesten"}</b>?`, small:true, extra:html, type:"mc", ans:x.tag, opts:TAGE.slice(), ex:rows.map(y=>`${y.tag.slice(0,2)} ${y.temp} °C`).join(", ")}; }
     if(t===2){ const nass=rows.filter(x=>x.nied!=="–"); if(nass.length!==1) return this.f();
       return {q:"An welchem Tag gab es Niederschlag?", small:true, extra:html, type:"mc", ans:nass[0].tag, opts:TAGE.slice(), ex:`Am ${nass[0].tag} gab es ${nass[0].nied}.`}; }
     if(t===3){ const st=rows.filter(x=>x.wind===2); if(st.length!==1) return this.f();
       return {q:"An welchem Tag war <b>starker Wind</b>?", small:true, extra:html, type:"mc", ans:st[0].tag, opts:TAGE.slice(), ex:`Am ${st[0].tag} steht der Windsack waagerecht – starker Wind.`}; }
     const i=r(0,3); const d=rows[i+1].temp-rows[i].temp; if(d<=0) return this.f();
     return {q:`Um wie viel Grad war es am ${rows[i+1].tag} wärmer als am ${rows[i].tag}?`, small:true, extra:html, type:"num", ans:d, ex:`${rows[i+1].temp} °C − ${rows[i].temp} °C = ${d} Grad.`}; }},
  {sub:"was", label:"Was gehört ins Wettertagebuch?", w:2, f(){ const ja=["Datum","Uhrzeit","Bewölkung","Niederschlag","Wind","Temperatur"], nein=["Lieblingsessen","Hausaufgaben","Schuhgröße","Fernsehprogramm"];
     const n=pick(nein); return {q:"Was gehört <u>nicht</u> ins Wettertagebuch?", small:true, type:"mc", ans:n, opts:shuffle([n,...shuffle(ja).slice(0,3)]), ex:"Ins Wettertagebuch gehören Datum, Uhrzeit, Bewölkung, Niederschlag, Wind und Temperatur."}; }},
  {sub:"warumgleich", label:"Warum immer zur gleichen Uhrzeit messen?", w:1, f(){ const a="Damit man die Tage gut vergleichen kann.";
     return {q:"Warum sollte man die Temperatur jeden Tag möglichst zur gleichen Uhrzeit messen?", small:true, type:"mc", one:true, ans:a, opts:shuffle([a,"Weil das Thermometer sonst kaputt geht.","Weil es nachmittags nie regnet.","Das ist egal."]), ex:"Mittags ist es meist wärmer als morgens. Misst man immer zur gleichen Zeit, kann man die Tage fair vergleichen."}; }},
]},
];

registerFach({ id:"sachunterricht", name:"Sachunterricht", icon:"🌦️", color:"#3d7bff", info:"Wetter", topics:TOPICS });
})();
