/* ===== Ventas: “Yo traeré esto” (Philly y JEV+) =====
   Colección 'ventas' en arca_records (no necesita SQL), en el espacio activo:
   - kind:'sale'   → la venta: nombre, día de la venta, fecha y hora límite para llevar las cosas, dónde se entregan,
                     lista de lo que se necesita (items: nombre, cantidad, precio aprox.), si aceptan dinero, estado y
                     qué ya se recibió (got: ['<persona>|<línea>']). Solo la cambian quien la creó, los admin y los encargados/líderes.
   - kind:'pledge' → lo que promete cada persona (id = <venta>~<persona>): lines [{id, item, qty, how:'llevo'|'dinero', amount, note}].
                     item vacío = donación de dinero en general. Un registro por persona para que dos personas a la vez no se pisen.
   Avisos: cada movimiento avisa a todos (api/push/send, kind 'venta') y Vercel Cron avisa un día antes de la fecha límite. */
const VN_COL='ventas';
const vnAll=()=>S[VN_COL]||[];
const vnSales=()=>sortBy(vnAll().filter(x=>x.kind==='sale'),x=>(x.due||x.date||'')+(x.createdAt||'')).reverse();
/* Abiertas y recientes, la más próxima primero */
const vnActive=()=>vnSales().filter(s=>s.status!=='cerrada'&&(s.date||s.due||TODAY)>=addDays(TODAY,-1)).reverse();
const vnPid=(s,pid)=>s.id+'~'+pid;
const vnMine=(s,pid=ME)=>pid?byId(VN_COL,vnPid(s,pid))||null:null;
const vnRows=s=>vnAll().filter(x=>x.kind==='pledge'&&x.sale===s.id&&byId('people',x.pid)&&(x.lines||[]).length);
const vnLines=s=>vnRows(s).flatMap(r=>(r.lines||[]).map(l=>({...l,pid:r.pid,key:r.pid+'|'+l.id})));
const vnItem=(s,id)=>id?(s.items||[]).find(x=>x.id===id)||null:null;
const vnQty=x=>Math.max(1,Number(x&&x.qty)||1);
const vnCovered=(s,itemId)=>vnLines(s).filter(l=>l.item===itemId).reduce((t,l)=>t+vnQty(l),0);
const vnLeft=(s,it)=>Math.max(0,vnQty(it)-vnCovered(s,it.id));
const vnMissing=s=>(s.items||[]).filter(it=>vnLeft(s,it)>0);
const vnGot=(s,key)=>(s.got||[]).includes(key);
const vnMoneyOk=s=>s.money!=='no';
const vnCanEdit=s=>!!ME&&(!s||s.by===ME||ADMIN()||MANAGERS.includes(ME));
const vnMoney=n=>'$'+(Math.round((Number(n)||0)*100)/100).toFixed(2);
const vnPrice=it=>Number(it&&it.price)||0;
function vnLineTxt(s,l){const it=vnItem(s,l.item),q=vnQty(l);
  if(l.how==='dinero')return `${vnMoney(l.amount)} en dinero${it?' para '+(q>1?q+' × ':'')+it.name:l.item?' (ya no está en la lista)':''}`;
  return it?`${q>1?q+' × ':''}${it.name}`:'Algo que ya no está en la lista'}
/* Fecha límite para llevar lo prometido */
function vnDueAt(s){if(!s.due)return null;const d=parse(s.due);const [h,m]=String(s.dueTime||'23:59').split(':').map(Number);d.setHours(h||0,m||0,0,0);return d}
const vnLate=s=>{const d=vnDueAt(s);return !!d&&d<new Date()};
function vnDueTxt(s){if(!s.due)return '';const n=Math.round((parse(s.due)-parse(TODAY))/864e5),t=s.dueTime?' a las '+ampm(s.dueTime):'';
  return (n===0?'hoy':n===1?'mañana':n>1&&n<7?'el '+fDate(s.due,{weekday:'long'}):fDate(s.due,{weekday:'long',day:'numeric',month:'long'}))+t}
const vnSoon=s=>{if(!s.due||vnLate(s))return false;return Math.round((parse(s.due)-parse(TODAY))/864e5)<=1};
const vnPush=(event,s,extra={})=>{try{if(typeof window.arcaPush==='function')window.arcaPush({kind:'venta',id:s.id,event,...extra})}catch(_){}};
async function vnSaveLines(s,lines,pid=ME){const cur=vnMine(s,pid)||{id:vnPid(s,pid),kind:'pledge',sale:s.id,pid};
  const ok=await save(VN_COL,{...cur,lines,at:new Date().toISOString()});render();return ok}
async function vnSaveSale(s,patch){const ok=await save(VN_COL,{...s,...patch});render();return ok}
function vnFace(pid){const p=byId('people',pid);if(!p)return '';return p.photo?`<img class="fd-face" src="${assetUrl(p.photo)}" alt="" title="${esc(p.name)}" loading="lazy">`:`<span class="fd-face bg${colorOf(p.id)}" title="${esc(p.name)}">${esc(initials(p.name))}</span>`}
const vnOpen=id=>{ui.ventaId=id;ui.route='ventas';ui.serviceId=null;try{history.replaceState(null,'','#ventas')}catch(_){}render();window.scrollTo(0,0);try{enterMain()}catch(_){}};

/* ---------- Banner (Inicio y Tú, en los dos espacios) ---------- */
function venBanner(compact){if(!ME)return '';const L=vnActive();
  if(!L.length)return compact?'':`<div class="vn-seed"><span>🛍️ ¿Van a hacer una venta? Haz la lista y que cada quien escoja qué trae.</span><button class="btn ghost sm" data-vnx="new">Nueva venta</button></div>`;
  return L.slice(0,3).map(s=>{const mine=((vnMine(s)||{}).lines||[]),miss=vnMissing(s),late=vnLate(s),soon=vnSoon(s);
    const st=(s.items||[]).length?(miss.length?`Falta${miss.length===1?'':'n'} <b>${miss.length}</b> de ${(s.items||[]).length}: ${esc(miss.slice(0,3).map(x=>x.name).join(', '))}${miss.length>3?'…':''}`:'<b>¡Ya está todo cubierto!</b>'):'Todavía no hay lista';
    const cta=mine.length?`✓ Traes ${mine.length===1?'1 cosa':mine.length+' cosas'}`:miss.length&&!late?'¿Qué traes tú?':'';
    const tag=s.due?(late?'Venta · ya pasó la fecha límite':'Venta · llevar a más tardar '+vnDueTxt(s)):'Venta';
    return `<button type="button" class="fd-b vn-b${compact?' sm':''}" data-vngo="${esc(s.id)}" aria-label="Abrir ${esc(s.title||'venta')}">
      <span class="fd-b-ic" aria-hidden="true">🛍️</span>
      <span class="fd-b-tx"><span class="fd-b-tag${late||soon?' vn-hot':''}">${esc(tag)}</span><b class="fd-b-t">${esc(s.title||'Venta')}</b><span class="fd-b-s">${st}</span></span>
      ${cta?`<span class="fd-b-cta${/^✓/.test(cta)?' ok':''}">${esc(cta)}</span>`:''}<span class="fd-b-go" aria-hidden="true">›</span></button>`}).join('')}

/* ---------- Página ---------- */
function vVentas(){
  const back=`<button class="linkb evback" data-go="inicio">‹ Volver a Inicio</button>`;
  const act=vnActive(),s=byId(VN_COL,ui.ventaId)||act[0]||null;
  const others=act.filter(x=>!s||x.id!==s.id);
  const hist=vnSales().filter(x=>(!s||x.id!==s.id)&&!others.includes(x)).slice(0,8);
  const li=x=>`<li class="click" data-vngo="${esc(x.id)}"><span class="mono">${esc(fDate(x.date||x.due,{day:'numeric',month:'short'}))}</span><span class="grow trunc">${esc(x.title||'Venta')}</span><span class="muted small">${x.status==='cerrada'?'Terminada':vnMissing(x).length?'Faltan '+vnMissing(x).length:'Completa'}</span></li>`;
  const othersHtml=others.length?`<section class="panel"><div class="panel-h"><h2>Otras ventas abiertas</h2></div><ul class="list">${others.map(li).join('')}</ul></section>`:'';
  const histHtml=hist.length?`<details class="panel fd-hist"><summary class="panel-h"><h2>Ventas anteriores</h2></summary><ul class="list">${hist.map(li).join('')}</ul></details>`:'';
  if(!s)return `${back}<div class="head"><div><h1>Ventas</h1><p>Haz la lista de lo que se necesita y cada quien escoge qué va a traer.</p></div></div><section class="panel empty"><b>No hay ninguna venta abierta</b><p class="muted">Crea una, pon lo que se necesita y la fecha límite para llevarlo.</p><p><button class="btn primary" data-vnx="new">Nueva venta</button></p></section>${histHtml}`;
  const ed=vnCanEdit(s),closed=s.status==='cerrada',late=vnLate(s),mine=(vnMine(s)||{}).lines||[],lines=vnLines(s),items=s.items||[],miss=vnMissing(s);
  const covered=items.length-miss.length,promised=lines.filter(l=>l.how==='dinero').reduce((t,l)=>t+(Number(l.amount)||0),0);
  const gotMoney=lines.filter(l=>l.how==='dinero'&&vnGot(s,l.key)).reduce((t,l)=>t+(Number(l.amount)||0),0);
  const pct=items.length?Math.round(covered/items.length*100):0;

  const head=`${back}<header class="fd-h"><span class="fd-h-tag">${closed?'Venta terminada':'Venta'}</span><h1>${esc(s.title||'Venta')}</h1>
    <p class="muted">${s.date?'Día de la venta: '+esc(fDate(s.date,{weekday:'long',day:'numeric',month:'long'})):''}${s.by?(s.date?' · ':'')+'la organiza '+esc(firstN(s.by)):''}</p>
    ${s.due?`<div class="vn-due${late?' late':vnSoon(s)?' soon':''}"><span aria-hidden="true">📅</span><div><b>${late?'Ya pasó la fecha límite':'Llevar todo a más tardar '+esc(vnDueTxt(s))}</b>${late?`<span class="small">Era ${esc(fDate(s.due,{weekday:'long',day:'numeric',month:'long'}))}${s.dueTime?' a las '+esc(ampm(s.dueTime)):''}.</span>`:''}${s.place?`<span class="small">📍 ${esc(s.place)}</span>`:''}</div></div>`:s.place?`<p class="small">📍 ${esc(s.place)}</p>`:''}
    ${s.note?`<p class="fd-note">${esc(s.note)}</p>`:''}
    <div class="row fd-tools">${ed?`<button class="btn sm" data-vnx="edit">Editar</button><button class="btn sm" data-vnx="share">Avisar por WhatsApp</button>`:''}<button class="btn ghost sm" data-vnx="copy">Copiar lista</button>${ed&&!closed?`<button class="btn ghost sm" data-vnx="for">Anotar a alguien</button><button class="btn ghost sm" data-vnx="close">Terminar venta</button>`:''}${ed&&closed?`<button class="btn sm" data-vnx="reopen">Reabrir</button>`:''}<button class="btn ghost sm" data-vnx="new">+ Nueva venta</button></div></header>`;

  const stats=`<div class="lg-stats fd-stats"><div><b>${covered}/${items.length}</b><span>cosas cubiertas</span></div>${vnMoneyOk(s)?`<div><b>${esc(vnMoney(promised))}</b><span>en dinero prometido</span></div><div class="hi"><b>${esc(vnMoney(gotMoney))}</b><span>dinero recibido</span></div>`:`<div class="hi"><b>${new Set(lines.map(l=>l.pid)).size}</b><span>personas ayudan</span></div>`}</div>
    <div class="vn-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Avance de la lista"><i style="--w:${pct}%"></i></div>`;

  /* Lo mío */
  const myBox=`<section class="panel vn-mine"><div class="panel-h"><h2>Lo que tú vas a traer</h2></div><div class="panel-b">
    ${mine.length?`<ul class="fd-items">${mine.map(l=>{const k=ME+'|'+l.id,g=vnGot(s,k);return `<li><span class="grow">${l.how==='dinero'?'💵 ':'🙋 '}${esc(vnLineTxt(s,l))}${l.note?` <span class="small muted">(${esc(l.note)})</span>`:''}</span>${g?'<span class="vn-ok">✓ Recibido</span>':''}${closed||g?'':`<button class="icon-btn" data-vnline="${esc(l.id)}" aria-label="Cambiar">✎</button>`}</li>`}).join('')}</ul>
      ${s.due&&!late&&!closed?`<p class="small muted" style="margin:8px 0 0">Llévalo a más tardar ${esc(vnDueTxt(s))}${s.place?' a '+esc(s.place):''}. Te aviso un día antes.</p>`:''}`
      :`<p class="small muted" style="margin:0">${closed?'No anotaste nada.':'Todavía no escoges nada. Toca “Yo traeré esto” en lo que puedas traer.'}</p>`}
    ${!closed&&vnMoneyOk(s)?`<div class="row fd-tools"><button class="btn ghost sm" data-vnx="cash">💵 Dar dinero para la venta</button></div>`:''}
  </div></section>`;

  /* La lista */
  const list=`<section class="panel"><div class="panel-h"><h2>Lo que se necesita</h2><span class="muted small">${miss.length?'Falta'+(miss.length===1?' ':'n ')+miss.length:'Todo cubierto ✓'}</span></div><div class="panel-b">
    ${items.length?`<ul class="vn-items">${items.map(it=>{const need=vnQty(it),have=vnCovered(s,it.id),left=Math.max(0,need-have),who=lines.filter(l=>l.item===it.id),my=mine.find(l=>l.item===it.id);
      return `<li class="vn-it${left?'':' full'}${my?' mine':''}">
        <div class="vn-it-top"><span class="vn-it-n">${left?'':'✓ '}${esc(it.name)}${vnPrice(it)?` <span class="muted small">~${esc(vnMoney(vnPrice(it)))} c/u</span>`:''}</span><span class="vn-it-c">${Math.min(have,need)}/${need}${it.note&&it.note.length<=14?' <small>'+esc(it.note)+'</small>':''}</span></div>
        ${need>1?`<div class="vn-bar sm"><i style="--w:${Math.min(100,Math.round(have/need*100))}%"></i></div>`:''}
        ${it.note&&it.note.length>14?`<p class="small muted" style="margin:4px 0 0">${esc(it.note)}</p>`:''}
        ${who.length?`<div class="vn-who">${who.map(l=>`<span class="vn-chip${vnGot(s,l.key)?' got':''}">${vnFace(l.pid)}${esc(firstN(l.pid))}${vnQty(l)>1?' · '+vnQty(l):''}${l.how==='dinero'?' · 💵 '+esc(vnMoney(l.amount)):''}${vnGot(s,l.key)?' ✓':''}</span>`).join('')}</div>`:''}
        ${closed?'':`<div class="row vn-acts">${my?`<button class="btn sm" data-vnline="${esc(my.id)}">✎ Cambiar lo mío</button>`:left?`<button class="btn primary sm" data-vnpick="${esc(it.id)}">🙋 Yo traeré esto</button>${vnMoneyOk(s)?`<button class="btn ghost sm" data-vncash="${esc(it.id)}">💵 Lo doy en dinero</button>`:''}`:`<span class="small muted">Ya está cubierto.</span><button class="linkb small" data-vnpick="${esc(it.id)}">Yo también traigo</button>`}</div>`}
      </li>`}).join('')}</ul>`:`<p class="muted">${ed?'Todavía no hay nada en la lista: toca Editar y agrégalo.':'Todavía no hay nada en la lista.'}</p>`}
  </div></section>`;

  /* Quién trae qué (quien organiza marca lo recibido) */
  const byPerson=new Map();for(const l of lines){if(!byPerson.has(l.pid))byPerson.set(l.pid,[]);byPerson.get(l.pid).push(l)}
  const general=lines.filter(l=>!l.item);
  const people=sortBy([...byPerson.keys()],pName);
  const peopleHtml=people.length?`<section class="panel"><div class="panel-h"><h2>Quién trae qué</h2><span class="muted small">${people.length} persona${people.length===1?'':'s'}</span></div><div class="panel-b">
    ${ed?'<p class="small muted" style="margin:0 0 10px">Cuando te entreguen algo, márcalo como recibido: a la persona le llega un aviso.</p>':''}
    <ul class="lg-pay">${people.map(pid=>`<li><span>${vnFace(pid)}</span><span class="grow"><b>${esc(pName(pid))}</b>
      <span class="vn-plines">${byPerson.get(pid).map(l=>{const g=vnGot(s,l.key);return `<span class="vn-pl">${l.how==='dinero'?'💵':'🙋'} ${esc(vnLineTxt(s,l))}${l.note?` <span class="muted">(${esc(l.note)})</span>`:''} ${ed?`<button class="btn sm ${g?'primary':''}" data-vngot="${esc(l.key)}" aria-pressed="${g}">${g?'✓ Recibido':'Marcar recibido'}</button>`:`<small class="${g?'vn-ok':'muted'}">${g?'✓ Recibido':'Pendiente'}</small>`}</span>`}).join('')}</span></span></li>`).join('')}</ul>
    ${general.length?`<p class="small muted" style="margin:10px 0 0">Donaciones en dinero: ${esc(vnMoney(general.reduce((t,l)=>t+(Number(l.amount)||0),0)))}</p>`:''}
  </div></section>`:'';

  return head+stats+myBox+list+peopleHtml+othersHtml+histHtml}

/* ---------- Formularios ---------- */
const vnItemsText=s=>(s.items||[]).map(x=>[x.name,vnQty(x),vnPrice(x)?'$'+vnPrice(x):'',x.note||''].filter(v=>v!=='').join(' | ')).join('\n');
/* Una cosa por línea: “Harina | 10 | $1.25”, “Queso | 5 libras”, “10 Harina” o solo “Harina” */
function vnParseItems(txt,old=[]){return String(txt||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{
  const parts=l.split(/\s*\|\s*/).map(x=>x.trim()).filter(Boolean);let name=parts[0]||'',qty=1,price='',note='',gotQty=false;
  const lead=name.match(/^(\d+)\s*(?:x|×)?\s+(.+)$/i);if(lead){qty=Number(lead[1]);name=lead[2];gotQty=true}
  for(const p of parts.slice(1)){
    if(/\$/.test(p)){const n=parseFloat(p.replace(/[^0-9.]/g,''));if(!isNaN(n))price=n;continue}
    const m=p.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    if(m&&!gotQty){qty=Math.round(Number(m[1]));gotQty=true;if(m[2])note=m[2];continue}
    if(m&&!m[2]&&price===''){price=Number(m[1]);continue}
    note=note?note+' · '+p:p}
  const prev=old.find(x=>norm(x.name)===norm(name));
  return name?{...(prev||{}),id:prev?prev.id:uid(),name,qty:Math.max(1,qty||1),price,note}:null}).filter(Boolean)}
function vnEdit(s){const d=s||{title:'',date:'',due:'',dueTime:'',place:'',items:[],money:'si',note:''};
  openForm({title:s?'Editar venta':'Nueva venta',saveLabel:s?'Guardar':'Crear venta',
    intro:s?'':`<div class="info"><b>Así funciona</b><span>Pones lo que se necesita y cuántos. Cada quien toca “Yo traeré esto” (o lo da en dinero) y a todos les llega un aviso. Un día antes de la fecha límite, Arca le recuerda a cada quien lo que prometió.</span></div>`,
    fields:[{id:'title',label:'Nombre de la venta',value:d.title,required:true,ph:'Venta de pupusas'},
      {type:'pair',fields:[{id:'date',label:'Día de la venta',type:'date',value:d.date},{id:'due',label:'Fecha límite para llevar las cosas',type:'date',value:d.due}]},
      {type:'pair',fields:[{id:'dueTime',label:'Hora límite (opcional)',type:'time',value:d.dueTime},{id:'place',label:'¿Dónde se entregan?',value:d.place,ph:'En la iglesia, con Ana…'}]},
      {id:'items',label:'Lo que se necesita (uno por línea · nombre | cantidad | precio aprox.)',type:'textarea',value:vnItemsText(d),ph:'Harina de maíz | 10 | $1.25\nQueso | 5 libras\nVasos desechables | 2\nCoca-Cola 3 litros | 4'},
      {id:'money',label:'¿También pueden darlo en dinero?',type:'select',value:d.money||'si',options:[['si','Sí, pueden dar dinero en vez de traerlo'],['no','No, solo cosas']]},
      {id:'note',label:'Nota (opcional)',type:'textarea',value:d.note,ph:'Lo recaudado es para el retiro de jóvenes.'}],
    onDelete:s&&vnCanEdit(s)?async()=>{for(const r of vnAll().filter(x=>x.kind==='pledge'&&x.sale===s.id))await remove(VN_COL,r.id);await remove(VN_COL,s.id);ui.ventaId=null;toast('Venta eliminada.')}:null,delLabel:'Eliminar venta',
    onSave:async v=>{const items=vnParseItems(v.items,d.items||[]);if(!items.length){toast('Agrega al menos una cosa a la lista.');return}
      if(v.due&&v.date&&v.due>v.date)toast('Ojo: la fecha límite queda después del día de la venta.');
      const data={title:v.title,date:v.date,due:v.due,dueTime:v.due?v.dueTime:'',place:v.place,items,money:v.money,note:v.note};
      if(s){const ok=await vnSaveSale(s,data);if(!ok)return;
        if((s.due||'')!==(data.due||'')||(s.dueTime||'')!==(data.dueTime||''))vnPush('deadline',s);
        const added=items.filter(x=>!(s.items||[]).some(o=>o.id===x.id)).map(x=>x.id);if(added.length)vnPush('items',s,{items:added});return}
      const id=await save(VN_COL,{kind:'sale',...data,status:'abierta',by:ME,createdAt:new Date().toISOString(),got:[]});if(!id)return;
      vnPush('open',{id});vnOpen(id);toast('Venta creada. A todos les llegó el aviso.');setTimeout(()=>vnShare(byId(VN_COL,id)),300)}});
}
/* “Yo traeré esto” / “Lo doy en dinero” / donación general. Con pickWho, quien organiza anota a otra persona. */
function vnPickForm(s,{item=null,line=null,how='llevo',pid=ME,pickWho=false}={}){
  const cur=line||{id:uid(),item:item?item.id:'',qty:item?Math.max(1,vnLeft(s,item))||1:1,how,amount:'',note:''};
  const it=item||vnItem(s,cur.item),general=!it&&!cur.item;
  if(!line&&it&&cur.how==='dinero'&&vnPrice(it))cur.amount=Math.round(vnPrice(it)*cur.qty*100)/100;
  const ppl=sortBy(S.people.filter(p=>p.status!=='inactivo'),p=>p.name).map(p=>[p.id,p.name]);
  const howOpts=[['llevo','🙋 Lo llevo yo'],...(vnMoneyOk(s)?[['dinero','💵 Lo doy en dinero']]:[])];
  openForm({title:general?'Dar dinero para la venta':line?'Cambiar lo que traes':'Yo traeré esto',saveLabel:'Guardar',
    intro:it?`<div class="info"><b>${esc(it.name)}</b><span>Se necesitan ${vnQty(it)} · ya están cubiertos ${Math.min(vnQty(it),vnCovered(s,it.id))}.${vnPrice(it)?' Cuesta como '+esc(vnMoney(vnPrice(it)))+' c/u.':''}${s.due?' Llévalo a más tardar '+esc(vnDueTxt(s))+'.':''}</span></div>`:'',
    fields:[...(pickWho?[{id:'pid',label:'¿Quién lo trae?',type:'select',value:pid,options:ppl}]:[]),
      ...(pickWho&&!it&&!line?[{id:'item',label:'¿Qué trae?',type:'select',value:'',options:[['','💵 Dinero para la venta'],...(s.items||[]).map(x=>[x.id,x.name+(vnLeft(s,x)?' (faltan '+vnLeft(s,x)+')':' ✓')])]}]:[]),
      ...(general&&!pickWho?[]:[{type:'pair',fields:[{id:'qty',label:'¿Cuántos?',type:'number',value:cur.qty,min:1},{id:'how',label:'¿Cómo?',type:'select',value:cur.how,options:howOpts}]}]),
      {id:'amount',label:general?'¿Cuánto vas a dar? ($)':'Si es en dinero, ¿cuánto? ($)',type:'number',value:cur.amount,min:0,ph:'5.00'},
      {id:'note',label:'Nota (opcional)',value:cur.note,ph:general?'Para el gas, para los vasos…':'Lo llevo el sábado en la mañana…'}],
    onDelete:line?async()=>{const r=vnMine(s,pid)||{};const ok=await vnSaveLines(s,(r.lines||[]).filter(x=>x.id!==cur.id),pid);if(ok)vnPush('unpledge',s,{pid,item:cur.item})}:null,delLabel:'Ya no lo traigo',
    onSave:async v=>{const who=pickWho?v.pid||pid:pid;const itemId=pickWho&&!it&&!line?v.item:cur.item;const isGen=!itemId;
      const h=isGen?'dinero':(v.how||'llevo'),amount=v.amount===''?'':Math.max(0,Number(v.amount)||0);
      if(h==='dinero'&&!amount){toast('Escribe cuánto vas a dar.');return}
      const n={...cur,item:itemId,qty:isGen?1:Math.max(1,Number(v.qty)||1),how:h,amount:h==='dinero'?amount:'',note:v.note};
      const r=vnMine(s,who)||{};const L=[...(r.lines||[])];const i=L.findIndex(x=>x.id===n.id);if(i>=0)L[i]=n;else L.push(n);
      const target=vnItem(s,itemId),wasLeft=target?vnLeft(s,target)+(line?vnQty(line):0):0;
      const ok=await vnSaveLines(s,L,who);if(!ok)return;vnPush('pledge',s,{pid:who,line:n.id});
      if(target&&!line&&n.qty>wasLeft)toast(wasLeft?'Quedó anotado. Traes más de lo que faltaba, ¡gracias!':'Ya estaba cubierto, pero igual quedó anotado.');
      else toast(target?'¡Gracias! Les avisé a todos.':'¡Gracias! Quedó anotado.');
      if(target&&!vnMissing(byId(VN_COL,s.id)||s).length)try{estBurst()}catch(_){}}});
}
function vnText(s,withWho){const items=s.items||[],lines=vnLines(s);
  const rows=items.map(it=>{const left=vnLeft(s,it),who=lines.filter(l=>l.item===it.id);
    return `${left?'▫️':'✅'} ${vnQty(it)>1?vnQty(it)+' × ':''}${it.name}${left&&vnQty(it)>1&&left<vnQty(it)?' (faltan '+left+')':''}${withWho&&who.length?'  — '+who.map(l=>firstN(l.pid)+(l.how==='dinero'?' 💵':'')+(vnQty(l)>1?' ('+vnQty(l)+')':'')).join(', '):''}`});
  const gen=lines.filter(l=>!l.item);
  return `🛍️ ${s.title||'Venta'}${s.date?'\nDía de la venta: '+fDate(s.date,{weekday:'long',day:'numeric',month:'long'}):''}${s.due?'\n📅 Llevar a más tardar: '+fDate(s.due,{weekday:'long',day:'numeric',month:'long'})+(s.dueTime?' a las '+ampm(s.dueTime):''):''}${s.place?'\n📍 '+s.place:''}\n\n${rows.join('\n')}${withWho&&gen.length?'\n\n💵 Donaciones: '+gen.map(l=>firstN(l.pid)+' '+vnMoney(l.amount)).join(', '):''}`}
function vnShare(s){if(!s)return;const miss=vnMissing(s);
  const msg=`${vnText(s,false)}\n\n${miss.length?'Escoge qué traes en Arca'+(vnMoneyOk(s)?' (o dalo en dinero)':'')+':':'¡Ya está todo cubierto, gracias!'}\n${(typeof ARCA_URL!=='undefined'?ARCA_URL:location.origin)+'/#ventas'}`;
  openForm({title:'Avisar por WhatsApp',saveLabel:'Abrir WhatsApp',fields:[{id:'msg',label:'Mensaje',type:'textarea',value:msg}],
    onSave:v=>{window.open('https://wa.me/?text='+encodeURIComponent(v.msg),'_blank','noopener')}})}

/* ---------- Acciones ---------- */
document.addEventListener('click',async e=>{
  const t=e.target.closest&&e.target.closest('[data-vngo],[data-vnx],[data-vnpick],[data-vncash],[data-vnline],[data-vngot]');if(!t||t.closest('#drawerRoot'))return;const d=t.dataset;
  e.preventDefault();e.stopPropagation();
  if(d.vngo)return vnOpen(d.vngo);
  if(!ME){toast('Elige tu nombre en Tú para participar.');return}
  if(d.vnx==='new')return vnEdit(null);
  const s=byId(VN_COL,ui.ventaId)||vnActive()[0];if(!s)return;
  const ed=vnCanEdit(s),closed=s.status==='cerrada';
  if(d.vnpick){if(closed)return;const it=vnItem(s,d.vnpick);if(it)vnPickForm(s,{item:it});return}
  if(d.vncash){if(closed)return;const it=vnItem(s,d.vncash);if(it)vnPickForm(s,{item:it,how:'dinero'});return}
  if(d.vnline){if(closed)return;const l=((vnMine(s)||{}).lines||[]).find(x=>x.id===d.vnline);if(!l)return;if(vnGot(s,ME+'|'+l.id))return toast('Eso ya lo recibieron.');vnPickForm(s,{line:l});return}
  if(d.vngot){if(!ed)return;const g=new Set(s.got||[]);const on=!g.has(d.vngot);on?g.add(d.vngot):g.delete(d.vngot);
    const ok=await vnSaveSale(s,{got:[...g]});if(ok&&on){const [pid,line]=d.vngot.split('|');vnPush('got',s,{pid,line})}return}
  switch(d.vnx){
    case 'cash':return !closed&&vnMoneyOk(s)&&vnPickForm(s,{how:'dinero'});
    case 'for':return ed&&!closed&&vnPickForm(s,{pickWho:true});
    case 'edit':return ed&&vnEdit(s);
    case 'share':return ed&&vnShare(s);
    case 'copy':{const txt=vnText(s,true);try{await navigator.clipboard.writeText(txt);toast('Lista copiada. Pégala en WhatsApp.')}catch(_){openForm({title:'Lista',saveLabel:'Listo',fields:[{id:'t',label:'Copia este texto',type:'textarea',value:txt}],onSave:()=>{}})}return}
    case 'close':if(!ed)return;await vnSaveSale(s,{status:'cerrada',closedAt:new Date().toISOString()});toast('Venta terminada. ¡Gracias a todos!');return;
    case 'reopen':if(!ed)return;return vnSaveSale(s,{status:'abierta'});
  }
});
