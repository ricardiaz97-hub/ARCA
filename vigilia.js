/* ===== Vigilia “Permanecemos” (Philly, viernes 18 dic 2026, 6:00 p. m. – 12:00 a. m.) =====
   Cada número de Philly es un servicio propio (colección 'services') con grupo VIG.grupo, su hora, su setlist y su equipo.
   - “Crear la vigilia” (solo admins): crea los números que falten con el equipo armado en el tablero, buscando a cada
     persona por su nombre. Después se cargan las canciones en cada servicio como siempre.
   - Desde las 5:30 p. m. del día, quien toca ve arriba en Inicio y en Tú: “Tienes que tocar en …”, un contador hasta la
     hora del número, sus canciones y “Revisa el listado aquí” (ruta #vigilia, la escaleta completa).
   - La asistencia, los avisos al teléfono y el aviso de “ya sirve en otro culto ese día” tratan la vigilia como uno solo
     (ver asistencia.js, push.js, api/push/send.js e index.html, buscan “grupo”). */
const VIG={grupo:'vigilia2026',date:'2026-12-18',title:'Vigilia · Permanecemos',showFrom:'17:30',start:18*60};
/* [número, inicio (min desde las 6 p. m.), minutos, nombre, con quién, es de Philly] */
const VIG_ESC=[[1,0,5,'Oración y alabanza de inicio','',1],[2,5,30,'Tiempo de alabanza','',1],[3,35,10,'Ofrenda','Ps. Ismael Alas',1],[4,45,40,'Predicación','Ps. Lino Alas'],
  [5,85,10,'Ministración','Ps. Andrés',1],[6,95,10,'Alabanza','',1],[7,105,15,'Drama de sombras','Taber Kids'],[8,120,30,'Receso',''],[9,150,15,'Tiempo de alabanza','',1],
  [10,165,40,'Predicación','Ps. Ismael Alas'],[11,205,5,'Ofrenda','Ps. Ismael',1],[12,210,10,'Ministración','Ps. Armando',1],[13,220,30,'Santa Cena','Ps. Isma',1],
  [null,250,10,'Drama','JEV'],[14,260,20,'Alabanza','',1],[15,280,40,'Predicación (testimonio)','Samuel Montalván'],[16,320,10,'Ministración','Samuel',1],[17,330,30,'Fogata y pirotecnia','Ps. Isma',1]];
/* Equipo por turno, como quedó en el tablero. En las ministraciones se suma Mario (piano y voz). */
const VIG_T=[
  [0,120,[['Andrés Santos','Dirige'],['Yesy Amaya','Coro'],['Milena Panameño','Coro'],['Rebeca Alas','Coro'],['Armando Bonifacio','Coro'],['Ricardo Vega','Guitarra'],['Connie López','Guitarra acústica'],['Mauricio Panameño','Bajo'],['Julio Argueta','Batería'],['Diego Flores','Teclado'],['Cristian Rodríguez','Percusión']],1],
  [120,240,[['Andrés Santos','Dirige'],['Yesy Amaya','Coro'],['Rebeca Alas','Coro'],['Estefanía Trejo','Coro'],['Ricardo Vega','Guitarra'],['Mauricio Panameño','Bajo'],['Julio Argueta','Batería'],['Diego Flores','Teclado']],0],
  [240,999,[['Andrés Santos','Dirige'],['Yesy Amaya','Coro'],['Milena Panameño','Coro'],['Estefanía Trejo','Coro'],['Gaby Amaya','Coro'],['Ricardo Vega','Guitarra'],['Connie López','Guitarra acústica'],['Mauricio Panameño','Bajo'],['Julio Argueta','Batería (tentativo)'],['Diego Flores','Teclado']],1]];
const vigClock=hhmm=>ampm(hhmm).replace(/ [ap]\. m\.$/,'');
const vigHHMM=m=>{const t=VIG.start+m;return String(Math.floor(t/60)%24).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
const vigAt=hhmm=>{const [h,m]=String(hhmm||'0:0').split(':').map(Number);return new Date(+VIG.date.slice(0,4),+VIG.date.slice(5,7)-1,+VIG.date.slice(8,10),h,m||0)};
const vigSvcs=()=>(S.services||[]).filter(s=>s.grupo===VIG.grupo&&!s.cancelled).sort((a,b)=>(Number(a.vigMin)||0)-(Number(b.vigMin)||0));
const vigStart=s=>vigAt(vigHHMM(Number(s.vigMin)||0));
const vigEnd=s=>new Date(vigStart(s).getTime()+(Number(s.vigDur)||10)*60000);
const vigMgr=()=>SPACE==='philly'&&!!ME&&(ADMIN()||MANAGERS.includes(ME));
const vigMine=s=>(s.assignments||[]).filter(a=>a.personId===ME&&a.status!=='declinado');
const vigShowing=()=>{const n=new Date();return n>=vigAt(VIG.showFrom)&&n<vigAt('23:59')};

/* Busca a la persona por su nombre en Personas (nombre y apellido; si no, solo el nombre si es único) */
function vigFind(name){const L=(S.people||[]).filter(p=>p.status!=='inactivo'),tk=norm(name).split(/\s+/);
  const all=L.filter(p=>tk.every(t=>norm(p.name).split(/\s+/).includes(t)));if(all.length)return all[0];
  const one=L.filter(p=>norm(p.name).split(/\s+/)[0]===tk[0]);return one.length===1?one[0]:null}
function vigLineup(min,title){const t=VIG_T.find(x=>min>=x[0]&&min<x[1]);const L=[...t[2]];
  if(t[3]&&/^Ministraci/.test(title))L.push(['Mario Ortiz','Piano y voz']);return L}

/* ---------- Crear los números (solo admins) ---------- */
function vigSeed(){if(!vigMgr()||TODAY>VIG.date)return '';const have=vigSvcs().length,total=VIG_ESC.filter(r=>r[5]).length;
  if(have>=total)return `<button type="button" class="vt-seed" data-go="vigilia"><span class="vt-seed-ic" aria-hidden="true">🕯️</span><span class="vt-seed-tx"><b>Vigilia: ${total} números listos</b><span>Carga las canciones de cada número en Servicios. Ver el listado.</span></span><span class="vt-seed-go" aria-hidden="true">›</span></button>`;
  return `<button type="button" class="vt-seed" data-vigx="seed"><span class="vt-seed-ic" aria-hidden="true">🕯️</span><span class="vt-seed-tx"><b>${have?'Completar la vigilia':'Crear la vigilia'}</b><span>Crea los ${total} números de Philly con su hora y su equipo. Este botón solo lo ven los líderes.</span></span><span class="vt-seed-go" aria-hidden="true">+</span></button>`}
async function vigCreate(){if(!vigMgr())return;const have=new Set(vigSvcs().map(s=>Number(s.vigNo)));const miss=new Set();let n=0;
  for(const [no,min,dur,title,withWho,ph] of VIG_ESC){if(!ph||have.has(no))continue;
    const assignments=vigLineup(min,title).map(([name,pos])=>{const p=vigFind(name);if(!p)miss.add(name);return {id:uid(),teamId:'',position:pos,personId:p?p.id:'',status:'pendiente'}});
    const ok=await save('services',{title:`Vigilia · ${no}. ${title}`,date:VIG.date,time:vigHHMM(min),series:'Vigilia',grupo:VIG.grupo,vigNo:no,vigMin:min,vigDur:dur,
      notes:`${VIG.title}. Número ${no}: ${title}${withWho?' con '+withWho:''} (${dur} min).`,items:[],setlist:[],assignments,lineupOff:true});
    if(ok)n++;else break}
  toast(n?`Listo: se crearon ${n} números.${miss.size?' No encontré en Personas a: '+[...miss].join(', ')+'. Quedaron como lugar libre.':''}`:'No se creó nada.');render()}

/* ---------- Aviso con contador (Inicio y Tú) ---------- */
let VIG_KEY='';
function vigNext(){const now=new Date();return vigSvcs().filter(s=>vigMine(s).length&&vigEnd(s)>now)}
function vigLeft(s){const ms=vigStart(s)-new Date();if(ms<=0)return '¡Ahora! Estás en el escenario';
  const t=Math.ceil(ms/1000),h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=t%60,p=v=>String(v).padStart(2,'0');return (h?h+':'+p(m):m)+':'+p(x)}
function vigBanner(){if(SPACE!=='philly'||!ME||!vigShowing())return '';const L=vigNext();VIG_KEY=L.map(s=>s.id).join();if(!L.length)return '';
  const s=L[0],pos=[...new Set(vigMine(s).map(a=>a.position).filter(Boolean))].join(' · ');
  const songs=(s.setlist||[]).filter(r=>r.song);const ch=typeof evChords==='function';
  return `<section class="vig-b" aria-live="polite"><span class="vig-tag">${esc(VIG.title)}</span>
    <p class="vig-k">Tienes que tocar en</p><h2 class="vig-t">${esc(s.vigNo)}. ${esc(String(s.title||'').replace(/^Vigilia · \d+\. /,''))}</h2>
    <p class="vig-s">${esc(ampm(s.time))}${pos?' · '+esc(pos):''}</p>
    <p class="vig-cd"><span>${vigStart(s)>new Date()?'Para subir al escenario faltan':''}</span><b data-vigcd="${esc(s.id)}">${esc(vigLeft(s))}</b></p>
    ${songs.length?`<ol class="vig-songs">${songs.map(r=>`<li><b>${esc(r.song)}</b>${r.key?` <span class="vig-key">${esc(r.key)}</span>`:''}${ch?' '+evChords(s,r,'btn sm ghost'):''}</li>`).join('')}</ol>`:''}
    ${L.length>1?`<p class="vig-s">Después: ${L.slice(1,3).map(x=>`${esc(x.vigNo)}. ${esc(String(x.title||'').replace(/^Vigilia · \d+\. /,''))} (${esc(ampm(x.time))})`).join(' · ')}${L.length>3?` y ${L.length-3} más`:''}</p>`:''}
    <button class="btn primary vig-go" data-go="vigilia">Revisa el listado aquí</button></section>`}
setInterval(()=>{const els=document.querySelectorAll('[data-vigcd]');
  if(SPACE!=='philly'||!(ui.route==='inicio'||ui.route==='turno'))return;
  const key=vigShowing()?vigNext().map(s=>s.id).join():'';
  if(key!==VIG_KEY&&!document.querySelector('#drawerRoot :focus, input:focus, textarea:focus')){VIG_KEY=key;return render()}
  for(const el of els){const s=vigSvcs().find(x=>x.id===el.dataset.vigcd);if(s)el.textContent=vigLeft(s)}},1000);

/* Invitación a activar los avisos del teléfono (push.js); desaparece cuando ya están activados */
function vigPush(){if(typeof PU==='undefined')return '';if(!PU.state){try{puRefresh()}catch(_){}return ''}
  const st=PU.state;if(st==='on'||st==='unsupported')return '';
  const why='Sería más fácil esta experiencia si activas los avisos: te llega uno el día antes y otro el mismo día con tus números.';
  const act=st==='off'?`<button class="btn primary" data-pu="on"${PU.busy?' disabled':''}>${PU.busy?'Activando…':'🔔 Da clic aquí para activarlos'}</button>`
    :st==='ios-install'?`<p class="small" style="margin:0 0 8px">En iPhone primero agrega Arca a tu pantalla de inicio (Safari → Compartir → Agregar a pantalla de inicio) y ábrela desde ese ícono.</p><button class="btn" data-go="turno">Ver los pasos en Tú</button>`
    :`<p class="small" style="margin:0">Los bloqueaste en este navegador. Permite las notificaciones de Arca en la configuración del sitio.</p>`;
  return `<section class="vig-pu"><p><b>${why}</b></p>${act}</section>`}

/* ---------- Página #vigilia: la escaleta completa ---------- */
function vVigilia(){const back=`<button class="linkb evback" data-go="inicio">‹ Volver a Inicio</button>`;
  const svcs=vigSvcs(),by=new Map(svcs.map(s=>[Number(s.vigNo),s])),now=new Date();
  const rows=VIG_ESC.map(([no,min,dur,title,withWho,ph])=>{const at=vigHHMM(min);
    if(!ph)return `<li class="vig-gap"><span class="vig-h">${esc(vigClock(at))}</span><span><b>${esc(title)}</b>${withWho?' · '+esc(withWho):''} · ${dur} min · Philly sentado</span></li>`;
    const s=by.get(no);if(!s)return `<li class="vig-n"><span class="vig-h">${esc(vigClock(at))}</span><div class="vig-c"><h3><span class="vig-no">${no}</span>${esc(title)}</h3><p class="small muted">Todavía no está creado.</p></div></li>`;
    const mine=vigMine(s).length,live=now>=vigStart(s)&&now<vigEnd(s);
    const pill=a=>`<span class="vig-pill${a.personId===ME?' me':''}">${esc(a.personId?firstN(a.personId)+(a.personId===ME?' (tú)':''):'Lugar libre')}${/^(Dirige|Coro)/.test(a.position||'')?'':` <i>${esc(String(a.position||'').toLowerCase())}</i>`}</span>`;
    const of=re=>(s.assignments||[]).filter(a=>a.status!=='declinado'&&re.test(a.position||''));
    const band=of(/^(?!Dirige|Coro)/).map(pill);
    const songs=(s.setlist||[]).filter(r=>r.song);
    return `<li class="vig-n"><span class="vig-h">${esc(vigClock(s.time||at))}</span><div class="vig-c${mine?' mine':''}${live?' live':''}">
      <h3><span class="vig-no">${no}</span>${esc(title)}${live?' <span class="chip">Ahora</span>':''}${mine?' <span class="chip">Tocas aquí</span>':''}</h3>
      <p class="small muted">${esc(ampm(s.time||at))} · ${Number(s.vigDur)||dur} min${withWho?' · con '+esc(withWho):''}</p>
      <div class="vig-g"><span>Dirige</span><div>${of(/^Dirige/).map(pill).join('')||'—'}</div></div>
      <div class="vig-g"><span>Coros</span><div>${of(/^Coro/).map(pill).join('')||'—'}</div></div>
      <div class="vig-g"><span>Banda</span><div>${band.join('')||'—'}</div></div>
      ${songs.length?`<div class="vig-g"><span>Canciones</span><ol class="vig-sl">${songs.map(r=>`<li><span class="vig-key">${esc(r.key||'—')}</span><span>${esc(r.song)}</span></li>`).join('')}</ol></div>`:''}
      <button class="btn ghost sm" data-svc="${esc(s.id)}">Ver el número completo ›</button></div></li>`}).join('');
  return `${back}${vigPush()}<section class="panel vig-p"><div class="panel-h"><div><h2>${esc(VIG.title)}</h2><span class="muted small">${esc(fDate(VIG.date,{weekday:'long',day:'numeric',month:'long'}))} · 6:00 p. m. a 12:00 a. m. · lo de Philly en tarjetas</span></div><button class="btn sm" data-vigpdf>📄 PDF del programa</button></div>
    <ol class="vig-tl">${rows}</ol></section>`}

/* ---------- PDF del programa: horas, duración y canciones. Sin personas (ni equipo ni quién predica). ---------- */
function vigPdf(){const w=window.open('','_blank');if(!w)return toast('Permite las ventanas emergentes para crear el PDF.');
  const by=new Map(vigSvcs().map(s=>[Number(s.vigNo),s]));
  const rows=VIG_ESC.map(([no,min,dur,title,,ph])=>{const s=ph?by.get(no):null,t=s&&s.time||vigHHMM(min),d=s&&Number(s.vigDur)||dur;
    const songs=s?(s.setlist||[]).filter(r=>r.song):[];
    return `<tr class="${ph?'ph':'ot'}"><td class="h">${esc(ampm(t))}</td><td class="t"><b>${esc(title)}</b>${songs.length?`<ol>${songs.map(r=>`<li>${esc(r.song)}${r.key?` <span>${esc(r.key)}</span>`:''}</li>`).join('')}</ol>`:''}</td><td class="d">${d} min</td></tr>`}).join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(VIG.title)} · programa</title><style>
    @page{size:letter;margin:14mm}body{font:13px -apple-system,Segoe UI,Roboto,sans-serif;color:#0E2A1C;margin:0}
    header{border-bottom:3px solid #6FB51A;padding-bottom:10px;margin-bottom:12px}
    .k{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#4E8A12;margin:0}
    h1{font-size:26px;margin:2px 0 4px;color:#0B3B24}header p{margin:0;color:#4A6656}
    table{width:100%;border-collapse:collapse}td{padding:7px 6px;border-bottom:1px solid #D9E6D3;vertical-align:top}
    .h{width:82px;white-space:nowrap;font-weight:700;color:#0B3B24;font-variant-numeric:tabular-nums}
    .d{width:58px;text-align:right;white-space:nowrap;color:#4A6656}
    .ph .t b{color:#0B3B24}.ot td{color:#6B7F73}.ot .h{color:#6B7F73;font-weight:600}
    ol{margin:4px 0 0;padding-left:20px}li{margin:1px 0}li span{display:inline-block;font-size:10.5px;font-weight:700;color:#2F5D10;background:#E6F5C9;padding:0 6px;border-radius:3px}
    tr{break-inside:avoid}footer{margin-top:14px;font-size:11px;color:#6B7F73}</style></head><body>
    <header><p class="k">Taber Olocuilta · 26 aniversario</p><h1>${esc(VIG.title)}</h1><p>${esc(fDate(VIG.date,{weekday:'long',day:'numeric',month:'long',year:'numeric'}))} · 6:00 p. m. a 12:00 a. m.</p></header>
    <table>${rows}</table><footer>Programa y canciones de la vigilia.</footer>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);w.document.close()}

document.addEventListener('click',e=>{const p=e.target.closest&&e.target.closest('[data-vigpdf]');if(p){vigPdf();return}
  const t=e.target.closest&&e.target.closest('[data-vigx]');if(!t)return;
  if(t.dataset.vigx==='seed'){if(!t.dataset.arm){t.dataset.arm=1;const b=t.querySelector('b');if(b)b.textContent='¿Crear los números? Toca otra vez';setTimeout(()=>{if(t.isConnected){delete t.dataset.arm;render()}},5000);return}
    t.disabled=true;vigCreate()}});
