/* ===== Venta (Philly y JEV+, cada espacio la suya) =====
   Una sección temporal: mientras una venta está activa, en Inicio y en Tú aparece un botón que brilla
   (“Venta Philly” / “Venta JEV+”). Ahí se ve lo que hay que traer y cada quien toca “Yo lo traigo”.
   Colección 'ventas' en arca_records:
   - kind:'sale'   → {title, date, place, note, active, by, at}. Solo una activa a la vez.
   - kind:'item'   → {sale, name, qty, note, order}: lo que se necesita (cuántos).
   - kind:'pledge' → id = <item>~<persona>: {sale, item, pid, qty, got}. Uno por persona y cosa,
                     así dos personas apuntándose al mismo tiempo no se pisan.
   La organizan los administradores y los líderes; cualquiera se apunta. */
const VT_COL='ventas';
const vtAll=()=>S[VT_COL]||[];
const vtMgr=()=>!!ME&&(ADMIN()||MANAGERS.includes(ME));
const vtSales=()=>vtAll().filter(x=>x.kind==='sale').sort((a,b)=>String(b.date||b.at||'').localeCompare(String(a.date||a.at||'')));
const vtActive=()=>vtSales().find(x=>x.active)||null;
const vtName=()=>'Venta '+(SPACE==='jev'?'JEV+':'Philly');
const vtItems=s=>vtAll().filter(x=>x.kind==='item'&&x.sale===s.id).sort((a,b)=>(a.order||0)-(b.order||0)||String(a.name).localeCompare(String(b.name)));
const vtPledges=it=>vtAll().filter(x=>x.kind==='pledge'&&x.item===it.id&&byId('people',x.pid)&&Number(x.qty)>0);
const vtNeed=it=>Math.max(1,Number(it.qty)||1);
const vtHave=it=>vtPledges(it).reduce((t,p)=>t+(Number(p.qty)||0),0);
const vtMine=(it,pid=ME)=>pid?byId(VT_COL,it.id+'~'+pid):null;
const vtMyList=s=>vtItems(s).map(it=>({it,p:vtMine(it)})).filter(x=>x.p&&Number(x.p.qty)>0);
const vtMissing=s=>vtItems(s).filter(it=>vtHave(it)<vtNeed(it));
const vtWhen=s=>[s.date?fDate(s.date,{weekday:'long',day:'numeric',month:'long'}):'',s.place].filter(Boolean).join(' · ');

/* ---------- Botón que brilla (Inicio y Tú) ---------- */
function ventaBanner(){if(!ME)return '';const s=vtActive();if(!s)return '';
  const miss=vtMissing(s).length,mine=vtMyList(s);
  const sub=mine.length?`Tú traes: ${mine.map(({it,p})=>(Number(p.qty)>1?p.qty+' × ':'')+it.name).join(', ')}`:miss?`Faltan ${miss} cosa${miss===1?'':'s'} por traer. ¿Qué traes tú?`:'¡Ya está todo cubierto! Gracias.';
  return `<button type="button" class="vt-b" data-go="venta" aria-label="Abrir ${esc(s.title||vtName())}">
    <span class="vt-b-shine" aria-hidden="true"></span>
    <span class="vt-b-ic" aria-hidden="true">🛍️</span>
    <span class="vt-b-tx"><span class="vt-b-tag">Venta activa${s.date?' · '+esc(fDate(s.date,{weekday:'short',day:'numeric',month:'short'})):''}</span>
      <b class="vt-b-t">${esc(s.title||vtName())}</b><span class="vt-b-s">${esc(sub)}</span></span>
    <span class="vt-b-cta">${mine.length?'Ver':'Yo traigo'}</span></button>`}
/* Para los líderes, cuando no hay venta activa */
function ventaSeed(){if(!vtMgr()||vtActive())return '';
  return `<p class="small center vt-seed"><button class="linkb" data-vtx="new">🛍️ Organizar una venta</button></p>`}

/* ---------- Página ---------- */
function vVenta(){
  const back=`<button class="linkb evback" data-go="inicio">‹ Volver a Inicio</button>`;
  const s=byId(VT_COL,ui.ventaId)||vtActive(),mgr=vtMgr();
  const past=vtSales().filter(x=>!s||x.id!==s.id).slice(0,8);
  const pastHtml=past.length?`<details class="panel vt-past"><summary class="panel-h"><h2>Ventas anteriores</h2></summary><ul class="list">${past.map(x=>`<li class="click" data-vtx="open" data-id="${esc(x.id)}"><span class="mono">${esc(x.date?fDate(x.date,{day:'numeric',month:'short'}):'')}</span><span class="grow trunc">${esc(x.title||vtName())}</span><span class="small muted">${x.active?'Activa':'Terminada'}</span></li>`).join('')}</ul></details>`:'';
  if(!s)return `${back}<div class="head"><div><h1>${esc(vtName())}</h1></div></div><section class="panel empty"><b>No hay ninguna venta activa</b><p class="muted">${mgr?'Organiza una: pones lo que se necesita y cada quien dice qué trae.':'Cuando los líderes organicen una venta, aparecerá aquí y en Inicio.'}</p>${mgr?'<p><button class="btn primary" data-vtx="new">Organizar una venta</button></p>':''}</section>${pastHtml}`;
  const items=vtItems(s),mine=vtMyList(s),miss=vtMissing(s);
  const totalNeed=items.reduce((t,it)=>t+vtNeed(it),0),totalHave=items.reduce((t,it)=>t+Math.min(vtNeed(it),vtHave(it)),0);
  const head=`${back}<div class="vt-h ${s.active?'on':''}"><span class="vt-h-tag">${s.active?'Venta activa':'Venta terminada'}</span><h1 class="vt-title">${esc(s.title||vtName())}</h1>
    ${vtWhen(s)?`<p class="muted">${esc(vtWhen(s))}</p>`:''}${s.note?`<p class="vt-note">${esc(s.note)}</p>`:''}
    ${items.length?`<div class="vt-prog" aria-label="${totalHave} de ${totalNeed} cubiertos"><i style="width:${totalNeed?Math.round(totalHave/totalNeed*100):0}%"></i></div><p class="small" style="margin:4px 0 0">${miss.length?`Faltan ${miss.length} de ${items.length} cosas`:'✓ Todo está cubierto'} · ${totalHave}/${totalNeed}</p>`:''}
    <div class="row vt-tools">${mgr?`<button class="btn sm" data-vtx="edit">Editar</button><button class="btn sm" data-vtx="additems">+ Agregar cosas</button>${s.active?'<button class="btn ghost sm" data-vtx="stop">Terminar venta</button>':'<button class="btn primary sm" data-vtx="start">Activar otra vez</button>'}`:''}${items.length?'<button class="btn ghost sm" data-vtx="copy">Copiar para WhatsApp</button>':''}</div></div>`;
  const minePanel=mine.length?`<section class="panel vt-mine"><div class="panel-h"><h2>Lo que tú traes</h2></div><ul class="list">${mine.map(({it,p})=>`<li><span class="grow"><b>${esc(it.name)}</b>${Number(p.qty)>1?` <span class="muted">× ${esc(p.qty)}</span>`:''}${it.note?`<br><span class="small muted">${esc(it.note)}</span>`:''}</span>${p.got?'<span class="vt-got">✓ Recibido</span>':''}</li>`).join('')}</ul></section>`:'';
  const row=it=>{const need=vtNeed(it),have=vtHave(it),pl=sortBy(vtPledges(it),p=>pName(p.pid)),me=vtMine(it),full=have>=need,mineQty=me?Number(me.qty)||0:0;
    return `<li class="vt-it ${full?'full':''}">
      <div class="vt-it-top"><span class="grow"><b>${esc(it.name)}</b>${it.note?`<br><span class="small muted">${esc(it.note)}</span>`:''}</span>
        <span class="vt-count ${full?'ok':''}">${have}/${need}</span></div>
      <div class="vt-bar"><i style="width:${Math.min(100,Math.round(have/need*100))}%"></i></div>
      ${pl.length?`<p class="vt-who">${pl.map(p=>`<span class="vt-p ${p.pid===ME?'me':''} ${p.got?'got':''}">${esc(firstN(p.pid))}${Number(p.qty)>1?' ×'+esc(p.qty):''}${mgr?` <button class="linkb" data-vtx="got" data-id="${esc(p.id)}" aria-pressed="${!!p.got}" title="${p.got?'Ya lo trajo':'Marcar que ya lo trajo'}">${p.got?'✓':'○'}</button>`:p.got?' ✓':''}</span>`).join('')}</p>`:''}
      <div class="row vt-acts">${s.active&&ME?(mineQty?`<button class="btn sm primary" data-vtx="pledge" data-id="${esc(it.id)}">✓ Yo traigo ${need>1?mineQty:''}</button><button class="btn ghost sm" data-vtx="unpledge" data-id="${esc(it.id)}">Ya no</button>`:!full?`<button class="btn sm vt-yo" data-vtx="pledge" data-id="${esc(it.id)}">🙋 Yo lo traigo</button>`:'<span class="small muted">Ya está cubierto</span>'):''}
        ${mgr?`<button class="icon-btn" data-vtx="item" data-id="${esc(it.id)}" aria-label="Editar ${esc(it.name)}">✎</button>`:''}</div></li>`};
  const list=items.length?`<ul class="vt-list">${[...miss,...items.filter(it=>!miss.includes(it))].map(row).join('')}</ul>`
    :`<div class="empty" style="padding:18px"><p class="muted" style="margin:0 0 10px">${mgr?'Agrega lo que se necesita para la venta.':'Todavía no hay cosas en la lista.'}</p>${mgr?'<button class="btn primary" data-vtx="additems">+ Agregar cosas</button>':''}</div>`;
  return head+minePanel+`<section class="panel"><div class="panel-h"><h2>Lo que se necesita</h2></div><div class="panel-b">${list}</div></section>`+pastHtml}

/* ---------- Formularios ---------- */
/* “Pasteles x 10” o “Pasteles | 10 | de chocolate” → {name, qty, note} */
function vtParse(txt){return String(txt||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{
  const parts=l.split(/\s*\|\s*/);let name=parts[0],qty=1,note=parts.slice(2).join(' | ');
  if(parts[1]&&/^\d+$/.test(parts[1].trim()))qty=Number(parts[1]);
  else{const m=/^(.*?)\s*(?:[x×]\s*(\d+)|\((\d+)\))\s*$/i.exec(name);if(m&&m[1]){name=m[1];qty=Number(m[2]||m[3])}else if(parts[1])note=[parts[1],note].filter(Boolean).join(' | ')}
  return {name:name.trim(),qty:Math.max(1,qty||1),note:note.trim()}}).filter(x=>x.name)}
async function vtAddItems(s,txt){const L=vtParse(txt);let o=vtItems(s).length;
  for(const it of L)await save(VT_COL,{kind:'item',sale:s.id,name:it.name,qty:it.qty,note:it.note,order:++o});return L.length}
function vtEditSale(s){const isNew=!s;const d=s||{title:vtName(),date:'',place:'',note:''};
  openForm({title:isNew?'Organizar una venta':'Editar venta',saveLabel:isNew?'Activar venta':'Guardar',
    intro:isNew?`<div class="info"><b>Así funciona</b><span>Mientras la venta esté activa, a todos en ${esc(SPACE==='jev'?'JEV+':'Philly')} les aparece un botón que brilla en Inicio y en Tú. Ahí ven lo que se necesita y tocan “Yo lo traigo”. Cuando termine, toca “Terminar venta” y el botón desaparece.</span></div>`:'',
    fields:[{id:'title',label:'Nombre',value:d.title,required:true,ph:vtName()},
      {type:'pair',fields:[{id:'date',label:'Día de la venta',type:'date',value:d.date},{id:'place',label:'Lugar (opcional)',value:d.place,ph:'Frente al templo'}]},
      {id:'note',label:'Nota (opcional)',type:'textarea',value:d.note,ph:'Para qué es la venta, a qué hora llevar las cosas…'},
      ...(isNew?[{id:'items',label:'Lo que se necesita (uno por línea; “x 10” para la cantidad)',type:'textarea',value:'',ph:'Pasteles x 10\nPupusas x 50\nRefrescos x 24\nMesa\nHielera'}]:[])],
    onSave:async v=>{
      if(!isNew)return save(VT_COL,{...s,title:v.title,date:v.date,place:v.place,note:v.note});
      for(const o of vtSales().filter(x=>x.active))await save(VT_COL,{...o,active:false});
      const id=await save(VT_COL,{kind:'sale',title:v.title,date:v.date,place:v.place,note:v.note,active:true,by:ME,at:new Date().toISOString()});if(!id)return;
      const n=v.items?await vtAddItems(byId(VT_COL,id),v.items):0;ui.ventaId=id;
      toast(n?`Venta activa con ${n} cosa${n===1?'':'s'}. Avísale al equipo.`:'Venta activa. Agrega lo que se necesita.');try{estBurst()}catch(_){}}})}
function vtEditItem(it){const s=byId(VT_COL,it.sale);
  openForm({title:'Editar',saveLabel:'Guardar',delLabel:'Quitar',fields:[{id:'name',label:'¿Qué se necesita?',value:it.name,required:true},
    {type:'pair',fields:[{id:'qty',label:'¿Cuántos?',type:'number',value:it.qty||1,min:1},{id:'note',label:'Nota',value:it.note,ph:'De chocolate, grande…'}]}],
    onDelete:async()=>{for(const p of vtAll().filter(x=>x.kind==='pledge'&&x.item===it.id))await remove(VT_COL,p.id);await remove(VT_COL,it.id)},
    onSave:v=>save(VT_COL,{...it,name:v.name,qty:Math.max(1,Number(v.qty)||1),note:v.note})})}
function vtPledge(it){const need=vtNeed(it),me=vtMine(it),others=vtHave(it)-(me?Number(me.qty)||0:0),left=Math.max(1,need-others);
  const put=q=>save(VT_COL,{...(me||{}),id:it.id+'~'+ME,kind:'pledge',sale:it.sale,item:it.id,pid:ME,qty:q,got:me?!!me.got:false,at:new Date().toISOString()}).then(ok=>{if(ok){toast(`¡Gracias! Tú traes ${q>1?q+' × ':''}${it.name}.`);try{estBurst()}catch(_){}}});
  if(need===1)return put(1);
  openForm({title:'¿Cuántos traes?',saveLabel:'Yo los traigo',intro:`<div class="info"><b>${esc(it.name)}</b><span>Se necesitan ${need}. ${others?`Otros ya traen ${others}.`:'Nadie se ha apuntado todavía.'}</span></div>`,
    fields:[{id:'qty',label:'Cantidad',type:'number',value:me?me.qty:left,min:1}],onSave:v=>{const q=Math.max(1,Math.round(Number(v.qty)||1));return put(q)}})}
function vtText(s){const L=vtItems(s);
  return `🛍️ *${s.title||vtName()}*${vtWhen(s)?'\n'+vtWhen(s):''}${s.note?'\n'+s.note:''}\n\n`+L.map(it=>{const need=vtNeed(it),have=vtHave(it),pl=vtPledges(it);
    return `${have>=need?'✅':'⬜'} ${it.name}${need>1?` (${have}/${need})`:''}${pl.length?' — '+pl.map(p=>firstN(p.pid)+(Number(p.qty)>1?' ×'+p.qty:'')).join(', '):' — ¿quién lo trae?'}`}).join('\n')+
    `\n\nApúntate en Arca: ${(typeof ARCA_URL!=='undefined'?ARCA_URL:location.origin)}/${SPACE==='jev'?'?sp=jev':''}#venta`}

/* ---------- Acciones ---------- */
document.addEventListener('click',async e=>{
  const t=e.target.closest&&e.target.closest('[data-vtx]');if(!t||t.closest('#drawerRoot'))return;const d=t.dataset;
  if(d.vtx==='open'){ui.ventaId=d.id;return render()}
  if(!ME)return toast('Elige tu nombre en Tú para apuntarte.');
  if(d.vtx==='new')return vtMgr()&&vtEditSale(null);
  const s=byId(VT_COL,ui.ventaId)||vtActive();if(!s)return;
  const it=d.id&&byId(VT_COL,d.id);
  switch(d.vtx){
    case 'pledge':if(it&&s.active)vtPledge(it);return;
    case 'unpledge':{if(!it)return;const ok=await remove(VT_COL,it.id+'~'+ME);if(ok)toast('Listo, te quitamos.');return render()}
    case 'copy':{const txt=vtText(s);try{await navigator.clipboard.writeText(txt);toast('Lista copiada. Pégala en WhatsApp.')}catch(_){window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank','noopener')}return}
  }
  if(!vtMgr())return;
  switch(d.vtx){
    case 'edit':return vtEditSale(s);
    case 'additems':return openForm({title:'Agregar cosas',saveLabel:'Agregar',fields:[{id:'items',label:'Una por línea (“x 10” para la cantidad)',type:'textarea',value:'',ph:'Pasteles x 10\nVasos x 100'}],
      onSave:async v=>{const n=await vtAddItems(s,v.items);if(n)toast(`Agregué ${n}.`)}});
    case 'item':if(it)vtEditItem(it);return;
    case 'got':{const p=byId(VT_COL,d.id);if(p){await save(VT_COL,{...p,got:!p.got});render()}return}
    case 'stop':{if(!t.dataset.arm){t.dataset.arm=1;t.textContent='¿Seguro? Toca otra vez';setTimeout(()=>{if(t.isConnected){delete t.dataset.arm;t.textContent='Terminar venta'}},4000);return}
      await save(VT_COL,{...s,active:false,endedAt:new Date().toISOString()});toast('Venta terminada. El botón ya no aparece.');return render()}
    case 'start':{for(const o of vtSales().filter(x=>x.active&&x.id!==s.id))await save(VT_COL,{...o,active:false});await save(VT_COL,{...s,active:true});toast('Venta activa otra vez.');return render()}
  }
});
