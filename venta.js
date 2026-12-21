/* ===== Ventas: de un ministerio o conjuntas (Philly y JEV+) =====
   Una sección temporal: mientras una venta está activa, en Inicio y en Tú aparece un botón que brilla.
   Ahí se ve lo que hay que traer y cada quien toca “Yo lo traigo”.
   · Venta de un solo ministerio → colección 'ventas' del espacio activo (Philly o JEV+).
   · Venta conjunta (la mensual de los dos) → colección 'ventas' del lugar común (space = 'comun'),
     que ven todos los de Philly y de JEV+ (venta-conjunta.sql). Al final se pone lo que se ganó y se decide:
     repartir a la mitad, repartir con porcentaje, o todo a Philly o todo a JEV+. Cada tesorero registra su parte en Cuentas.
   Registros:
   - kind:'sale'   → {title, date, place, note, active, joint, earned, split, pctPhilly, recorded:{philly,jev}, by, at}
   - kind:'item'   → {sale, name, qty, note, order}
   - kind:'pledge' → uno por persona y cosa, para que no se pisen: id = <item>~<persona> (en la conjunta, ~<correo>,
                     porque cada espacio tiene sus propios ids de personas) {sale, item, pid, name, space, qty, got}.
   La organizan los administradores y los líderes; cualquiera se apunta. */
const VT_COL = 'ventas',
  VT_SP = 'comun';
let VT_C = [],
  VT_C_ON = false,
  VT_C_CH = null,
  VT_C_T = 0;
const vtAll = () => [...(S[VT_COL] || []), ...VT_C];
const vtGet = id => (id ? vtAll().find(x => x.id === id) || null : null);
const vtMgr = () => !!ME && (ADMIN() || MANAGERS.includes(ME));
const vtSpName = sp => (sp === 'jev' ? 'JEV+' : 'Philly');
const vtSaleOf = x => (!x ? null : x.kind === 'sale' ? x : vtGet(x.sale));
const vtJ = x => !!(vtSaleOf(x) || {}).joint;
const vtSales = () =>
  vtAll()
    .filter(x => x.kind === 'sale')
    .sort((a, b) => String(b.date || b.at || '').localeCompare(String(a.date || a.at || '')));
const vtActives = () =>
  vtSales()
    .filter(x => x.active)
    .sort((a, b) => (a.joint ? 1 : 0) - (b.joint ? 1 : 0));
const vtName = joint => (joint ? 'Venta Philly y JEV+' : 'Venta ' + vtSpName(SPACE));
const vtItems = s =>
  vtAll()
    .filter(x => x.kind === 'item' && x.sale === s.id)
    .sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
const vtPledges = it =>
  vtAll().filter(x => x.kind === 'pledge' && x.item === it.id && Number(x.qty) > 0 && (vtJ(it) || byId('people', x.pid)));
const vtNeed = it => Math.max(1, Number(it.qty) || 1);
const vtHave = it => vtPledges(it).reduce((t, p) => t + (Number(p.qty) || 0), 0);
const vtEmail = () => norm((typeof ME_USER !== 'undefined' && ME_USER && ME_USER.email) || '').trim();
const vtKey = it => (vtJ(it) ? vtEmail() : ME);
const vtMine = it => {
  const k = vtKey(it);
  return k ? vtGet(it.id + '~' + k) : null;
};
const vtPName = p => (p.name ? String(p.name).trim().split(/\s+/)[0] : firstN(p.pid));
const vtMyList = s =>
  vtItems(s)
    .map(it => ({ it, p: vtMine(it) }))
    .filter(x => x.p && Number(x.p.qty) > 0);
const vtMissing = s => vtItems(s).filter(it => vtHave(it) < vtNeed(it));
const vtWhen = s => [s.date ? fDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' }) : '', s.place].filter(Boolean).join(' · ');
const vtMoney = n =>
  '$' + (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------- Lugar común (venta conjunta) ---------- */
async function vtLoadC() {
  if (typeof SPACES_OK === 'undefined' || !SPACES_OK || mode !== 'live' || !ME_USER) return;
  try {
    const { data, error } = await SB.from('arca_records').select('id,data').eq('space', VT_SP).eq('collection', VT_COL);
    if (error) throw error;
    VT_C = (data || []).map(r => ({ id: r.id, ...(r.data || {}) }));
    VT_C_ON = true;
  } catch (_) {
    VT_C = [];
  }
  if (!VT_C_CH)
    try {
      VT_C_CH = SB.channel('arca-comun-' + Date.now())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'arca_records', filter: 'space=eq.' + VT_SP }, () => {
          clearTimeout(VT_C_T);
          VT_C_T = setTimeout(() => vtLoadC().then(() => render()), 250);
        })
        .subscribe();
    } catch (_) {}
}
/* Se carga al entrar y se refresca al volver a la app */
(function vtBoot() {
  let tries = 0;
  const t = setInterval(() => {
    if (typeof mode !== 'undefined' && mode === 'live' && typeof ME_USER !== 'undefined' && ME_USER) {
      clearInterval(t);
      vtLoadC().then(() => render());
    } else if (++tries > 120) clearInterval(t);
  }, 1000);
})();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') vtLoadC().then(() => render());
});
async function vtSaveC(obj) {
  const { id, ...data } = obj;
  const rid = id || uid();
  const i = VT_C.findIndex(x => x.id === rid),
    prev = i >= 0 ? VT_C[i] : null;
  const rec = { id: rid, ...data };
  if (i >= 0) VT_C[i] = rec;
  else VT_C.push(rec);
  try {
    const { error } = await SB.from('arca_records').upsert(
      { space: VT_SP, collection: VT_COL, id: rid, data },
      { onConflict: 'space,collection,id' },
    );
    if (error) throw error;
    return rid;
  } catch (e) {
    const j = VT_C.findIndex(x => x.id === rid);
    if (j >= 0) {
      if (prev) VT_C[j] = prev;
      else VT_C.splice(j, 1);
    }
    if (e && e.code === '42501') toast('Falta activar las ventas conjuntas: hay que correr venta-conjunta.sql en Supabase.');
    else writeErr(e, 'ventas');
    return null;
  }
}
async function vtRemoveC(id) {
  const old = VT_C.find(x => x.id === id);
  VT_C = VT_C.filter(x => x.id !== id);
  try {
    const { error } = await SB.from('arca_records').delete().eq('space', VT_SP).eq('collection', VT_COL).eq('id', id);
    if (error) throw error;
    return true;
  } catch (e) {
    if (old) VT_C.push(old);
    writeErr(e);
    return false;
  }
}
const vtPut = (obj, joint) => (joint ? vtSaveC(obj) : save(VT_COL, obj));
const vtDel = (id, joint) => (joint ? vtRemoveC(id) : remove(VT_COL, id));

/* ---------- Reparto del dinero ---------- */
const VT_SPLITS = [
  ['pendiente', 'Todavía no se decide'],
  ['mitad', 'Repartir a la mitad'],
  ['pct', 'Repartir con porcentaje'],
  ['philly', 'Todo para Philly'],
  ['jev', 'Todo para JEV+'],
];
function vtShares(s) {
  const e = Math.max(0, Number(s.earned) || 0);
  if (!e) return null;
  if (!s.joint) return { [SPACE]: e };
  const m = s.split || 'pendiente';
  if (m === 'pendiente') return null;
  const p = m === 'mitad' ? 50 : m === 'philly' ? 100 : m === 'jev' ? 0 : Math.min(100, Math.max(0, Number(s.pctPhilly) || 0));
  const ph = Math.round(e * p) / 100;
  return { philly: ph, jev: Math.round((e - ph) * 100) / 100 };
}
function vtSplitText(s) {
  const sh = vtShares(s);
  if (!sh) return Number(s.earned) > 0 && s.joint ? 'Falta decidir cómo se reparte.' : '';
  return s.joint ? `Philly ${vtMoney(sh.philly)} · JEV+ ${vtMoney(sh.jev)}` : '';
}

/* ---------- Botón que brilla (Inicio y Tú) ---------- */
/* Una tarjeta por cada venta activa (lista, para que avisosRow las ponga una al lado de otra) */
function ventaBanner() {
  if (!ME) return [];
  return vtActives().map(s => {
    const miss = vtMissing(s).length,
      mine = vtMyList(s);
    const sub = mine.length
      ? `Tú traes: ${mine.map(({ it, p }) => (Number(p.qty) > 1 ? p.qty + ' × ' : '') + it.name).join(', ')}`
      : miss
        ? `Faltan ${miss} cosa${miss === 1 ? '' : 's'} por traer. ¿Qué traes tú?`
        : '¡Ya está todo cubierto! Gracias.';
    return `<button type="button" class="vt-b${s.joint ? ' joint' : ''}" data-vtx="goto" data-id="${esc(s.id)}" aria-label="Abrir ${esc(s.title || vtName(s.joint))}">
    <span class="vt-b-shine" aria-hidden="true"></span>
    <span class="vt-b-ic" aria-hidden="true">🛍️</span>
    <span class="vt-b-tx"><span class="vt-b-tag">${s.joint ? 'Venta de los dos ministerios' : 'Venta activa'}${s.date ? ' · ' + esc(fDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })) : ''}</span>
      <b class="vt-b-t">${esc(s.title || vtName(s.joint))}</b><span class="vt-b-s">${esc(sub)}</span></span>
    <span class="vt-b-cta">${mine.length ? 'Ver' : 'Yo traigo'}</span></button>`;
  });
}
/* Para los líderes, cuando no hay venta activa de su ministerio */
function ventaSeed() {
  if (!vtMgr()) return '';
  return `<button type="button" class="vt-seed" data-vtx="new"><span class="vt-seed-ic" aria-hidden="true">🛍️</span><span class="vt-seed-tx"><b>Organizar una venta</b><span>De ${esc(vtSpName(SPACE))} o de los dos ministerios. Este botón solo lo ven los líderes.</span></span><span class="vt-seed-go" aria-hidden="true">+</span></button>`;
}

/* ---------- Página ---------- */
function vVenta() {
  const back = `<button class="linkb evback" data-go="inicio">‹ Volver a Inicio</button>`;
  const s = vtGet(ui.ventaId) || vtActives()[0] || null,
    mgr = vtMgr();
  const past = vtSales()
    .filter(x => !s || x.id !== s.id)
    .slice(0, 10);
  const pastHtml = past.length
    ? `<details class="panel vt-past"><summary class="panel-h"><h2>Otras ventas</h2></summary><ul class="list">${past.map(x => `<li class="click" data-vtx="open" data-id="${esc(x.id)}"><span class="mono">${esc(x.date ? fDate(x.date, { day: 'numeric', month: 'short' }) : '')}</span><span class="grow trunc">${esc(x.title || vtName(x.joint))}${x.joint ? ' <span class="vt-tag2">Philly y JEV+</span>' : ''}</span><span class="small muted">${x.active ? 'Activa' : 'Terminada'}</span></li>`).join('')}</ul></details>`
    : '';
  if (!s)
    return `${back}<div class="head"><div><h1>Ventas</h1></div></div><section class="panel empty"><b>No hay ninguna venta activa</b><p class="muted">${mgr ? 'Organiza una: pones lo que se necesita y cada quien dice qué trae. Puede ser de tu ministerio o de los dos.' : 'Cuando los líderes organicen una venta, aparecerá aquí y en Inicio.'}</p>${mgr ? '<p><button class="btn primary" data-vtx="new">Organizar una venta</button></p>' : ''}</section>${pastHtml}`;
  const items = vtItems(s),
    mine = vtMyList(s),
    miss = vtMissing(s);
  const totalNeed = items.reduce((t, it) => t + vtNeed(it), 0),
    totalHave = items.reduce((t, it) => t + Math.min(vtNeed(it), vtHave(it)), 0);
  const head = `${back}<div class="vt-h ${s.active ? 'on' : ''} ${s.joint ? 'joint' : ''}"><span class="vt-h-tag">${s.joint ? 'Philly y JEV+ · ' : ''}${s.active ? 'Venta activa' : 'Venta terminada'}</span><h1 class="vt-title">${esc(s.title || vtName(s.joint))}</h1>
    ${vtWhen(s) ? `<p class="muted">${esc(vtWhen(s))}</p>` : ''}${s.note ? `<p class="vt-note">${esc(s.note)}</p>` : ''}
    ${items.length ? `<div class="vt-prog" aria-label="${totalHave} de ${totalNeed} cubiertos"><i style="width:${totalNeed ? Math.round((totalHave / totalNeed) * 100) : 0}%"></i></div><p class="small" style="margin:4px 0 0">${miss.length ? `Faltan ${miss.length} de ${items.length} cosas` : '✓ Todo está cubierto'} · ${totalHave}/${totalNeed}</p>` : ''}
    <div class="row vt-tools">${mgr ? `<button class="btn sm primary" data-vtx="new">+ Nueva venta</button><button class="btn sm" data-vtx="edit">Editar</button><button class="btn sm" data-vtx="additems">+ Agregar cosas</button>${s.active ? '<button class="btn ghost sm" data-vtx="stop">Terminar venta</button>' : '<button class="btn primary sm" data-vtx="start">Activar otra vez</button>'}` : ''}${items.length ? '<button class="btn ghost sm" data-vtx="copy">Copiar para WhatsApp</button>' : ''}</div></div>`;
  const minePanel = mine.length
    ? `<section class="panel vt-mine"><div class="panel-h"><h2>Lo que tú traes</h2></div><ul class="list">${mine.map(({ it, p }) => `<li><span class="grow"><b>${esc(it.name)}</b>${Number(p.qty) > 1 ? ` <span class="muted">× ${esc(p.qty)}</span>` : ''}${it.note ? `<br><span class="small muted">${esc(it.note)}</span>` : ''}</span>${p.got ? '<span class="vt-got">✓ Recibido</span>' : ''}</li>`).join('')}</ul></section>`
    : '';
  const row = it => {
    const need = vtNeed(it),
      have = vtHave(it),
      pl = vtPledges(it).sort((a, b) => vtPName(a).localeCompare(vtPName(b))),
      me = vtMine(it),
      full = have >= need,
      mineQty = me ? Number(me.qty) || 0 : 0;
    return `<li class="vt-it ${full ? 'full' : ''}">
      <div class="vt-it-top"><span class="grow"><b>${esc(it.name)}</b>${it.note ? `<br><span class="small muted">${esc(it.note)}</span>` : ''}</span>
        <span class="vt-count ${full ? 'ok' : ''}">${have}/${need}</span></div>
      <div class="vt-bar"><i style="width:${Math.min(100, Math.round((have / need) * 100))}%"></i></div>
      ${pl.length ? `<p class="vt-who">${pl.map(p => `<span class="vt-p ${me && p.id === me.id ? 'me' : ''} ${p.got ? 'got' : ''}">${esc(vtPName(p))}${s.joint && p.space ? ` <small class="muted">${esc(vtSpName(p.space))}</small>` : ''}${Number(p.qty) > 1 ? ' ×' + esc(p.qty) : ''}${mgr ? ` <button class="linkb" data-vtx="got" data-id="${esc(p.id)}" aria-pressed="${!!p.got}" title="${p.got ? 'Ya lo trajo' : 'Marcar que ya lo trajo'}">${p.got ? '✓' : '○'}</button>` : p.got ? ' ✓' : ''}</span>`).join('')}</p>` : ''}
      <div class="row vt-acts">${s.active && ME ? (mineQty ? `<button class="btn sm primary" data-vtx="pledge" data-id="${esc(it.id)}">✓ Yo traigo ${need > 1 ? mineQty : ''}</button><button class="btn ghost sm" data-vtx="unpledge" data-id="${esc(it.id)}">Ya no</button>` : !full ? `<button class="btn sm vt-yo" data-vtx="pledge" data-id="${esc(it.id)}">🙋 Yo lo traigo</button>` : '<span class="small muted">Ya está cubierto</span>') : ''}
        ${mgr ? `<button class="icon-btn" data-vtx="item" data-id="${esc(it.id)}" aria-label="Editar ${esc(it.name)}">✎</button>` : ''}</div></li>`;
  };
  const list = items.length
    ? `<ul class="vt-list">${[...miss, ...items.filter(it => !miss.includes(it))].map(row).join('')}</ul>`
    : `<div class="empty" style="padding:18px"><p class="muted" style="margin:0 0 10px">${mgr ? 'Agrega lo que se necesita para la venta.' : 'Todavía no hay cosas en la lista.'}</p>${mgr ? '<button class="btn primary" data-vtx="additems">+ Agregar cosas</button>' : ''}</div>`;
  /* Lo que se ganó y a quién le toca */
  const sh = vtShares(s),
    earned = Number(s.earned) || 0,
    rec = s.recorded || {},
    myShare = sh ? Number(sh[SPACE]) || 0 : 0;
  const canCu = typeof cuCanEdit === 'function' && cuCanEdit();
  const money =
    earned || mgr || !s.active
      ? `<section class="panel vt-money"><div class="panel-h"><h2>Lo que se ganó</h2>${mgr ? `<button class="btn sm" data-vtx="earn">${earned ? 'Cambiar' : 'Poner lo que se ganó'}</button>` : ''}</div><div class="panel-b">
    ${
      earned
        ? `<p class="vt-earn">${esc(vtMoney(earned))}</p>
      ${s.joint ? (sh ? `<div class="vt-split"><div class="ph"><span>Philly</span><b>${esc(vtMoney(sh.philly))}</b></div><div class="jv"><span>JEV+</span><b>${esc(vtMoney(sh.jev))}</b></div></div><p class="small muted" style="margin:6px 0 0">${esc((VT_SPLITS.find(x => x[0] === s.split) || [])[1] || '')}${s.split === 'pct' ? ` · ${esc(Number(s.pctPhilly) || 0)}% Philly y ${esc(100 - (Number(s.pctPhilly) || 0))}% JEV+` : ''}</p>` : `<p class="info warn" style="margin:0">Falta decidir si se reparte entre los dos ministerios o si va todo a uno.${mgr ? ' Toca “Cambiar”.' : ''}</p>`) : ''}
      ${s.note2 ? `<p class="small" style="margin:8px 0 0">${esc(s.note2)}</p>` : ''}
      ${myShare > 0 ? (rec[SPACE] ? `<p class="small cu-pos" style="margin:10px 0 0">✓ Registrado en Cuentas de ${esc(vtSpName(SPACE))} (${esc(rec[SPACE])})</p>` : canCu ? `<p style="margin:10px 0 0"><button class="btn primary sm" data-vtx="tocuentas">Registrar ${esc(vtMoney(myShare))} en Cuentas de ${esc(vtSpName(SPACE))}</button></p>` : `<p class="small muted" style="margin:10px 0 0">Falta que quien lleva las cuentas de ${esc(vtSpName(SPACE))} registre ${esc(vtMoney(myShare))}.</p>`) : ''}
      ${
        s.joint && sh
          ? Object.entries(rec)
              .filter(([k]) => k !== SPACE)
              .map(([k, v]) => `<p class="small muted" style="margin:4px 0 0">✓ ${esc(vtSpName(k))} ya lo registró (${esc(v)})</p>`)
              .join('')
          : ''
      }`
        : `<p class="small muted" style="margin:0">${mgr ? 'Al terminar la venta, pon cuánto se ganó' + (s.joint ? ' y decidan si se reparte o va todo a un ministerio.' : ' y regístralo en Cuentas.') : 'Cuando termine la venta, aquí verás cuánto se ganó.'}</p>`
    }
  </div></section>`
      : '';
  return (
    head +
    minePanel +
    `<section class="panel"><div class="panel-h"><h2>Lo que se necesita</h2></div><div class="panel-b">${list}</div></section>` +
    money +
    pastHtml
  );
}

/* ---------- Formularios ---------- */
/* “Pasteles x 10” o “Pasteles | 10 | de chocolate” → {name, qty, note} */
function vtParse(txt) {
  return String(txt || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      const parts = l.split(/\s*\|\s*/);
      let name = parts[0],
        qty = 1,
        note = parts.slice(2).join(' | ');
      if (parts[1] && /^\d+$/.test(parts[1].trim())) qty = Number(parts[1]);
      else {
        const m = /^(.*?)\s*(?:[x×]\s*(\d+)|\((\d+)\))\s*$/i.exec(name);
        if (m && m[1]) {
          name = m[1];
          qty = Number(m[2] || m[3]);
        } else if (parts[1]) note = [parts[1], note].filter(Boolean).join(' | ');
      }
      return { name: name.trim(), qty: Math.max(1, qty || 1), note: note.trim() };
    })
    .filter(x => x.name);
}
async function vtAddItems(s, txt) {
  const L = vtParse(txt);
  let o = vtItems(s).length;
  for (const it of L) await vtPut({ kind: 'item', sale: s.id, name: it.name, qty: it.qty, note: it.note, order: ++o }, s.joint);
  return L.length;
}
function vtEditSale(s) {
  const isNew = !s;
  const d = s || { title: '', date: '', place: '', note: '' };
  const canJoint = typeof SPACES_OK !== 'undefined' && SPACES_OK;
  openForm({
    title: isNew ? 'Organizar una venta' : 'Editar venta',
    saveLabel: isNew ? 'Activar venta' : 'Guardar',
    intro: isNew
      ? `<div class="info"><b>Así funciona</b><span>Mientras la venta esté activa, les aparece un botón que brilla en Inicio y en Tú. Ahí ven lo que se necesita y tocan “Yo lo traigo”. Si es <b>de los dos ministerios</b>, la ven todos los de Philly y de JEV+, y al final deciden si se reparte o va todo a uno.</span></div>`
      : '',
    fields: [
      ...(isNew && canJoint
        ? [
            {
              id: 'joint',
              label: '¿De quién es la venta?',
              type: 'select',
              value: '',
              options: [
                ['', 'Solo de ' + vtSpName(SPACE)],
                ['1', 'De los dos ministerios (Philly y JEV+)'],
              ],
            },
          ]
        : []),
      {
        id: 'title',
        label: 'Nombre (si lo dejas vacío: “Venta ' + vtSpName(SPACE) + '” o “Venta Philly y JEV+”)',
        value: d.title,
        ph: isNew ? 'Venta mensual' : '',
      },
      {
        type: 'pair',
        fields: [
          { id: 'date', label: 'Día de la venta', type: 'date', value: d.date },
          { id: 'place', label: 'Lugar (opcional)', value: d.place, ph: 'Frente al templo' },
        ],
      },
      { id: 'note', label: 'Nota (opcional)', type: 'textarea', value: d.note, ph: 'Para qué es la venta, a qué hora llevar las cosas…' },
      ...(isNew
        ? [
            {
              id: 'items',
              label: 'Lo que se necesita (uno por línea; “x 10” para la cantidad)',
              type: 'textarea',
              value: '',
              ph: 'Pasteles x 10\nPupusas x 50\nRefrescos x 24\nMesa\nHielera',
            },
          ]
        : []),
    ],
    onSave: async v => {
      if (!isNew) return vtPut({ ...s, title: v.title || vtName(s.joint), date: v.date, place: v.place, note: v.note }, s.joint);
      const joint = v.joint === '1';
      const id = await vtPut(
        {
          kind: 'sale',
          joint,
          title: v.title || vtName(joint),
          date: v.date,
          place: v.place,
          note: v.note,
          active: true,
          split: 'pendiente',
          by: ME,
          bySpace: SPACE,
          byName: pName(ME),
          at: new Date().toISOString(),
        },
        joint,
      );
      if (!id) return;
      for (const o of vtSales().filter(x => x.active && x.id !== id && !!x.joint === joint)) await vtPut({ ...o, active: false }, joint);
      const n = v.items ? await vtAddItems(vtGet(id), v.items) : 0;
      ui.ventaId = id;
      toast(
        (joint ? 'Venta de los dos ministerios activa' : 'Venta activa') +
          (n ? ` con ${n} cosa${n === 1 ? '' : 's'}. Avísale al equipo.` : '. Agrega lo que se necesita.'),
      );
      try {
        estBurst();
      } catch (_) {}
    },
  });
}
function vtEditItem(it) {
  const j = vtJ(it);
  openForm({
    title: 'Editar',
    saveLabel: 'Guardar',
    delLabel: 'Quitar',
    fields: [
      { id: 'name', label: '¿Qué se necesita?', value: it.name, required: true },
      {
        type: 'pair',
        fields: [
          { id: 'qty', label: '¿Cuántos?', type: 'number', value: it.qty || 1, min: 1 },
          { id: 'note', label: 'Nota', value: it.note, ph: 'De chocolate, grande…' },
        ],
      },
    ],
    onDelete: async () => {
      for (const p of vtAll().filter(x => x.kind === 'pledge' && x.item === it.id)) await vtDel(p.id, j);
      await vtDel(it.id, j);
    },
    onSave: v => vtPut({ ...it, name: v.name, qty: Math.max(1, Number(v.qty) || 1), note: v.note }, j),
  });
}
function vtPledge(it) {
  const j = vtJ(it),
    k = vtKey(it);
  if (!k) return toast('Inicia sesión para apuntarte.');
  const need = vtNeed(it),
    me = vtMine(it),
    others = vtHave(it) - (me ? Number(me.qty) || 0 : 0),
    left = Math.max(1, need - others);
  const put = q =>
    vtPut(
      {
        ...(me || {}),
        id: it.id + '~' + k,
        kind: 'pledge',
        sale: it.sale,
        item: it.id,
        pid: ME,
        name: pName(ME),
        space: SPACE,
        qty: q,
        got: me ? !!me.got : false,
        at: new Date().toISOString(),
      },
      j,
    ).then(ok => {
      if (ok) {
        toast(`¡Gracias! Tú traes ${q > 1 ? q + ' × ' : ''}${it.name}.`);
        try {
          estBurst();
        } catch (_) {}
      }
      render();
    });
  if (need === 1) return put(1);
  openForm({
    title: '¿Cuántos traes?',
    saveLabel: 'Yo los traigo',
    intro: `<div class="info"><b>${esc(it.name)}</b><span>Se necesitan ${need}. ${others ? `Otros ya traen ${others}.` : 'Nadie se ha apuntado todavía.'}</span></div>`,
    fields: [{ id: 'qty', label: 'Cantidad', type: 'number', value: me ? me.qty : left, min: 1 }],
    onSave: v => put(Math.max(1, Math.round(Number(v.qty) || 1))),
  });
}
function vtEarn(s) {
  const pct = s.pctPhilly ?? 50;
  openForm({
    title: 'Lo que se ganó',
    saveLabel: 'Guardar',
    intro: s.joint
      ? '<div class="info"><span>Pon cuánto se ganó en total (ya sin lo que se gastó) y lo que decidieron: repartirlo o mandarlo todo a un ministerio. Después, quien lleva las cuentas de cada ministerio registra su parte.</span></div>'
      : '<div class="info"><span>Pon cuánto se ganó en total. Después, quien lleva las cuentas lo registra en Cuentas con un toque.</span></div>',
    fields: [
      { id: 'earned', label: 'Ganancia total ($)', type: 'number', value: s.earned, min: 0, ph: '0.00' },
      ...(s.joint
        ? [
            {
              type: 'pair',
              fields: [
                { id: 'split', label: '¿Qué se hace con el dinero?', type: 'select', value: s.split || 'pendiente', options: VT_SPLITS },
                { id: 'pctPhilly', label: 'Si es con porcentaje: % para Philly', type: 'number', value: pct, min: 0 },
              ],
            },
          ]
        : []),
      {
        id: 'note2',
        label: 'Nota (opcional)',
        type: 'textarea',
        value: s.note2,
        ph: 'Lo decidieron los pastores el domingo, se usará para…',
      },
    ],
    onSave: v => {
      const e = v.earned === '' ? '' : Math.max(0, Math.round(Number(v.earned) * 100) / 100);
      return vtPut(
        {
          ...s,
          earned: e,
          note2: v.note2,
          ...(s.joint
            ? {
                split: v.split,
                pctPhilly: Math.min(100, Math.max(0, Number(v.pctPhilly) || 0)),
                decidedBy: pName(ME),
                decidedAt: new Date().toISOString(),
              }
            : {}),
        },
        s.joint,
      ).then(ok => {
        if (ok) toast('Guardado.');
      });
    },
  });
}
/* Registra la parte de este ministerio como entrada en sus Cuentas (con número de referencia) */
async function vtToCuentas(s) {
  if (typeof cuCanEdit !== 'function' || !cuCanEdit()) return toast('Solo quien lleva las cuentas puede registrarlo.');
  const sh = vtShares(s),
    amt = sh ? Number(sh[SPACE]) || 0 : 0;
  if (!(amt > 0)) return;
  if ((s.recorded || {})[SPACE]) return toast('Ya está registrado.');
  const cats = cuCats('in'),
    cat = cats.find(c => /venta/i.test(c)) || cats.find(c => /actividad/i.test(c)) || 'Otro';
  const n = (await cuMaxRef()) + 1,
    ref = cuPrefix() + n;
  const ok = await save(CU_COL, {
    kind: 'mov',
    type: 'in',
    ref,
    amount: amt,
    date: s.date && s.date <= TODAY ? s.date : TODAY,
    place: 'caja',
    cat,
    concept: (s.title || vtName(s.joint)) + (s.joint && sh.philly && sh.jev ? ' (parte de ' + vtSpName(SPACE) + ')' : ''),
    note: s.joint ? `Venta de los dos ministerios: ganancia total ${vtMoney(s.earned)}. ${vtSplitText(s)}.` : '',
    venta: s.id,
    by: ME,
    at: new Date().toISOString(),
  });
  if (!ok) return;
  await cuBumpRef(n);
  await vtPut({ ...s, recorded: { ...(s.recorded || {}), [SPACE]: ref } }, s.joint);
  toast(`Registrado en Cuentas: ${ref}.`);
  render();
}
function vtText(s) {
  const L = vtItems(s);
  return (
    `🛍️ *${s.title || vtName(s.joint)}*${vtWhen(s) ? '\n' + vtWhen(s) : ''}${s.note ? '\n' + s.note : ''}\n\n` +
    L.map(it => {
      const need = vtNeed(it),
        have = vtHave(it),
        pl = vtPledges(it);
      return `${have >= need ? '✅' : '⬜'} ${it.name}${need > 1 ? ` (${have}/${need})` : ''}${pl.length ? ' — ' + pl.map(p => vtPName(p) + (Number(p.qty) > 1 ? ' ×' + p.qty : '')).join(', ') : ' — ¿quién lo trae?'}`;
    }).join('\n') +
    (Number(s.earned) > 0 ? `\n\n💵 Se ganó ${vtMoney(s.earned)}${vtSplitText(s) ? ' · ' + vtSplitText(s) : ''}` : '') +
    `\n\nApúntate en Arca: ${typeof ARCA_URL !== 'undefined' ? ARCA_URL : location.origin}/${SPACE === 'jev' ? '?sp=jev' : ''}#venta`
  );
}

/* ---------- Acciones ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-vtx]');
  if (!t || t.closest('#drawerRoot')) return;
  const d = t.dataset;
  if (d.vtx === 'goto') {
    ui.ventaId = d.id;
    return go('venta');
  }
  if (d.vtx === 'open') {
    ui.ventaId = d.id;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (!ME) return toast('Elige tu nombre en Tú para apuntarte.');
  if (d.vtx === 'new') return vtMgr() && vtEditSale(null);
  const s = vtGet(ui.ventaId) || vtActives()[0];
  if (!s) return;
  const it = d.id && vtGet(d.id),
    j = !!s.joint;
  switch (d.vtx) {
    case 'pledge':
      if (it && s.active) vtPledge(it);
      return;
    case 'unpledge': {
      if (!it) return;
      const m = vtMine(it);
      if (!m) return;
      const ok = await vtDel(m.id, j);
      if (ok) toast('Listo, te quitamos.');
      return render();
    }
    case 'copy': {
      const txt = vtText(s);
      try {
        await navigator.clipboard.writeText(txt);
        toast('Lista copiada. Pégala en WhatsApp.');
      } catch (_) {
        window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank', 'noopener');
      }
      return;
    }
    case 'tocuentas':
      return vtToCuentas(s);
  }
  if (!vtMgr()) return;
  switch (d.vtx) {
    case 'edit':
      return vtEditSale(s);
    case 'earn':
      return vtEarn(s);
    case 'additems':
      return openForm({
        title: 'Agregar cosas',
        saveLabel: 'Agregar',
        fields: [
          { id: 'items', label: 'Una por línea (“x 10” para la cantidad)', type: 'textarea', value: '', ph: 'Pasteles x 10\nVasos x 100' },
        ],
        onSave: async v => {
          const n = await vtAddItems(s, v.items);
          if (n) toast(`Agregué ${n}.`);
        },
      });
    case 'item':
      if (it) vtEditItem(it);
      return;
    case 'got': {
      const p = vtGet(d.id);
      if (p) {
        await vtPut({ ...p, got: !p.got }, j);
        render();
      }
      return;
    }
    case 'stop': {
      if (!t.dataset.arm) {
        t.dataset.arm = 1;
        t.textContent = '¿Seguro? Toca otra vez';
        setTimeout(() => {
          if (t.isConnected) {
            delete t.dataset.arm;
            t.textContent = 'Terminar venta';
          }
        }, 4000);
        return;
      }
      await vtPut({ ...s, active: false, endedAt: new Date().toISOString() }, j);
      toast('Venta terminada. El botón ya no aparece.' + (Number(s.earned) > 0 ? '' : ' Pon lo que se ganó.'));
      return render();
    }
    case 'start': {
      for (const o of vtSales().filter(x => x.active && x.id !== s.id && !!x.joint === j)) await vtPut({ ...o, active: false }, j);
      await vtPut({ ...s, active: true }, j);
      toast('Venta activa otra vez.');
      return render();
    }
  }
});
