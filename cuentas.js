/* ===== Cuentas del ministerio (Philly y JEV+, cada espacio con sus propias cuentas) =====
   Colección 'cuentas' en arca_records (vive en el espacio activo, así Philly y JEV+ nunca se mezclan):
   - kind:'mov'     → un movimiento: type 'in' (entrada) | 'out' (salida) | 'tr' (traspaso entre caja y banco),
                      fecha, monto, categoría, concepto, dónde está el dinero (caja/banco), persona, nota y comprobante.
   - id 'cfg'       → saldo inicial (caja y banco), fecha de inicio y categorías propias.
   - id 'editors'   → ids de las personas que pueden registrar movimientos (las elige un administrador).
   Todos los del espacio ven las cuentas. Solo los administradores y quienes estén en 'editors' las cambian.
   cuentas.sql pone el mismo candado en la base de datos (sin ese SQL el candado es solo de la app). */
const CU_COL = 'cuentas';
const CU_PLACES = [
  ['caja', 'Efectivo (caja)'],
  ['banco', 'Banco'],
];
const CU_PLACE = Object.fromEntries(CU_PLACES);
/* ¿Tienen cuenta de banco? Mientras no (cfg.hasBank), todo es efectivo y no se ve nada del banco.
   Se enciende en “Saldo inicial y categorías”. Si ya hay algo guardado en el banco, se sigue mostrando. */
const cuBank = () =>
  cuCfg().hasBank === true || (Number(cuCfg().openBanco) || 0) > 0 || cuMovs().some(x => x.place === 'banco' || x.type === 'tr');
const cuPlaceTxt = x =>
  x.type === 'tr'
    ? `${CU_PLACE[x.place] || 'Caja'} → ${CU_PLACE[x.place === 'banco' ? 'caja' : 'banco']}`
    : cuBank()
      ? CU_PLACE[x.place] || 'Efectivo (caja)'
      : '';
const CU_TYPES = { in: 'Entrada', out: 'Salida', tr: 'Traspaso' };
const CU_DEF = {
  philly: {
    in: ['Ofrendas', 'Aportes del equipo', 'Donaciones', 'Ventas y actividades', 'Otro'],
    out: [
      'Instrumentos y equipo',
      'Cuerdas y accesorios',
      'Comida y refrigerios',
      'Transporte',
      'Impresiones',
      'Eventos',
      'Mantenimiento',
      'Otro',
    ],
  },
  jev: {
    in: ['Ofrendas', 'Cuotas de actividades', 'Ventas', 'Donaciones', 'Otro'],
    out: ['Actividades', 'Comida', 'Transporte', 'Materiales', 'Videos y redes', 'Decoración', 'Otro'],
  },
};
const cuAll = () => S[CU_COL] || [];
const cuCfg = () => byId(CU_COL, 'cfg') || {};
const cuEditors = () => ((byId(CU_COL, 'editors') || {}).ids || []).filter(id => byId('people', id));
const cuAdmin = () => !!ME && ADMIN();
const cuCanEdit = () => !!ME && (ADMIN() || cuEditors().includes(ME));
const cuCats = t => {
  const c = cuCfg(),
    d = CU_DEF[SPACE] || CU_DEF.philly;
  const own = t === 'in' ? c.catsIn : c.catsOut;
  return own && own.length ? own : d[t];
};
const cuMovs = () => cuAll().filter(x => x.kind === 'mov' && x.date && Number(x.amount) > 0);
const cuAmt = x => Math.round((Number(x.amount) || 0) * 100) / 100;
const cuMoney = (n, sign) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (v < 0 ? '−' : sign && v > 0 ? '+' : '') + '$' + s;
};
const cuSpaceName = () => (SPACE === 'jev' ? 'JEV+' : 'Philly');
/* Efecto de un movimiento en caja y banco */
function cuDelta(x) {
  const a = cuAmt(x),
    p = x.place === 'banco' ? 'banco' : 'caja';
  const d = { caja: 0, banco: 0 };
  if (x.type === 'in') d[p] += a;
  else if (x.type === 'out') d[p] -= a;
  else if (x.type === 'tr') {
    d[p] -= a;
    d[p === 'caja' ? 'banco' : 'caja'] += a;
  }
  return d;
}
/* Saldo hasta una fecha (sin incluirla) o total si no hay fecha */
function cuBalance(before) {
  const c = cuCfg();
  const b = { caja: Number(c.openCaja) || 0, banco: Number(c.openBanco) || 0 };
  for (const x of cuMovs()) {
    if (before && x.date >= before) continue;
    const d = cuDelta(x);
    b.caja += d.caja;
    b.banco += d.banco;
  }
  b.caja = Math.round(b.caja * 100) / 100;
  b.banco = Math.round(b.banco * 100) / 100;
  b.total = Math.round((b.caja + b.banco) * 100) / 100;
  return b;
}
/* Periodo que se está viendo: un mes o un año */
const cuMonthKey = () => ui.cuMonth || TODAY.slice(0, 7);
function cuPeriod() {
  const k = cuMonthKey(),
    y = Number(k.slice(0, 4)),
    m = Number(k.slice(5, 7));
  if (ui.cuPer === 'año') return { from: y + '-01-01', to: y + 1 + '-01-01', label: 'Año ' + y, short: String(y) };
  const nx = m === 12 ? y + 1 + '-01' : y + '-' + String(m + 1).padStart(2, '0');
  const label = new Date(y, m - 1, 1).toLocaleDateString('es', { month: 'long', year: 'numeric' });
  return { from: k + '-01', to: nx + '-01', label: label.replace(/^./, c => c.toUpperCase()), short: label };
}
const cuIn = (p, x) => x.date >= p.from && x.date < p.to;
function cuSum(list) {
  let i = 0,
    o = 0;
  for (const x of list) {
    if (x.type === 'in') i += cuAmt(x);
    else if (x.type === 'out') o += cuAmt(x);
  }
  return { in: Math.round(i * 100) / 100, out: Math.round(o * 100) / 100, net: Math.round((i - o) * 100) / 100 };
}
/* Número de referencia de cada movimiento: PY1, PY2… en Philly y JV1, JV2… en JEV+. No se repite ni se reusa
   (aunque se borre un movimiento). Se calcula con lo más nuevo de la base para que dos personas no saquen el mismo. */
const cuPrefix = () => (SPACE === 'jev' ? 'JV' : 'PY');
const cuRefN = x => {
  const m = /(\d+)$/.exec(String((x && x.ref) || ''));
  return m ? Number(m[1]) : 0;
};
const cuRefOf = x => (x && x.ref ? x.ref : '');
async function cuMaxRef() {
  let n = Math.max(0, Number(cuCfg().lastRef) || 0, ...cuAll().map(cuRefN));
  try {
    const { data, error } = await SB.from('arca_records').select('id,data').eq('space', SPACE).eq('collection', CU_COL);
    if (!error) for (const r of data || []) n = Math.max(n, cuRefN(r.data), r.id === 'cfg' ? Number(r.data && r.data.lastRef) || 0 : 0);
  } catch (_) {}
  return n;
}
const cuBumpRef = async n => {
  const c = cuCfg();
  if (n > (Number(c.lastRef) || 0)) await save(CU_COL, { ...c, id: 'cfg', kind: 'cfg', lastRef: n });
};
/* Les pone número a los movimientos que se guardaron antes de que existieran las referencias (por orden de registro). */
let CU_FILLING = false;
async function cuBackfill() {
  if (CU_FILLING || !cuCanEdit() || mode !== 'live') return;
  const miss = cuAll().filter(x => x.kind === 'mov' && !x.ref);
  if (!miss.length) return;
  CU_FILLING = true;
  try {
    let n = await cuMaxRef();
    for (const x of [...miss].sort((a, b) => String(a.at || a.date).localeCompare(String(b.at || b.date)))) {
      n++;
      if (!(await save(CU_COL, { ...x, ref: cuPrefix() + n }))) {
        n--;
        break;
      }
    }
    await cuBumpRef(n);
  } finally {
    CU_FILLING = false;
    render();
  }
}
const cuSorted = list => [...list].sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
const cuWho = pid => (pid && byId('people', pid) ? pName(pid) : '');
function cuShift(n) {
  const k = cuMonthKey();
  let y = Number(k.slice(0, 4)),
    m = Number(k.slice(5, 7));
  if (ui.cuPer === 'año') y += n;
  else {
    m += n;
    while (m > 12) {
      m -= 12;
      y++;
    }
    while (m < 1) {
      m += 12;
      y--;
    }
  }
  ui.cuMonth = y + '-' + String(m).padStart(2, '0');
}

/* ---------- Tarjeta en Inicio ---------- */
function cuBanner() {
  if (!ME) return '';
  const movs = cuMovs();
  const can = cuCanEdit();
  if (!movs.length && !can && !cuCfg().openCaja && !cuCfg().openBanco) return '';
  const b = cuBalance(),
    m = cuSum(movs.filter(x => x.date.slice(0, 7) === TODAY.slice(0, 7)));
  return `<button type="button" class="cu-b" data-go="cuentas" aria-label="Abrir las cuentas de ${esc(cuSpaceName())}">
    <span class="cu-b-ic" aria-hidden="true">💰</span>
    <span class="cu-b-tx"><span class="cu-b-tag">Cuentas de ${esc(cuSpaceName())}</span>
      <b class="cu-b-t">Saldo ${esc(cuMoney(b.total))}</b>
      <span class="cu-b-s">${movs.length ? `Este mes: <span class="cu-pos">${esc(cuMoney(m.in))}</span> entró · <span class="cu-neg">${esc(cuMoney(m.out))}</span> salió` : 'Todavía no hay movimientos. Toca para empezar.'}</span></span>
    <span class="cu-b-go" aria-hidden="true">›</span></button>`;
}

/* ---------- Página ---------- */
function vCuentas() {
  const can = cuCanEdit(),
    adm = cuAdmin(),
    p = cuPeriod(),
    movs = cuMovs();
  if (can && cuAll().some(x => x.kind === 'mov' && !x.ref)) setTimeout(cuBackfill, 0);
  const inP = movs.filter(x => cuIn(p, x)),
    sum = cuSum(inP),
    start = cuBalance(p.from),
    end = cuBalance(p.to),
    now = cuBalance();
  const eds = cuEditors();
  const whoEdits = [...new Set([...(SPACE === 'philly' ? APPROVERS.filter(id => byId('people', id)) : []), ...eds])].map(pName);
  const head = `<div class="head"><div><span class="gr" aria-hidden="true">ΟΙΚΟΝΟΜΙΑ</span><h1>Cuentas</h1><p>El dinero de ${esc(cuSpaceName())}: lo que entra, lo que sale y cuánto hay.</p></div>
    ${can ? `<div class="row cu-act"><button class="btn primary" data-cux="new" data-t="in">+ Entrada</button><button class="btn" data-cux="new" data-t="out">− Salida</button>${cuBank() ? '<button class="btn ghost" data-cux="new" data-t="tr">Traspaso</button>' : ''}</div>` : ''}</div>`;
  const ro = !can
    ? `<p class="info cu-ro"><b>Puedes ver las cuentas.</b> ${whoEdits.length ? (whoEdits.length === 1 ? 'Las lleva ' : 'Las llevan ') + esc(whoEdits.join(', ')) + (SPACE === 'philly' ? '' : ' y los administradores') + '.' : 'Solo los administradores las pueden cambiar.'}</p>`
    : '';
  const hero = `<section class="cu-hero"><div class="cu-hero-main"><span class="cu-tag">Saldo actual</span><b class="cu-total ${now.total < 0 ? 'neg' : ''}">${esc(cuMoney(now.total))}</b></div>
    <div class="cu-places">${cuBank() ? CU_PLACES.map(([k, l]) => `<div><span>${esc(l)}</span><b class="${now[k] < 0 ? 'cu-neg' : ''}">${esc(cuMoney(now[k]))}</b></div>`).join('') : '<div><span>Todo en efectivo</span><b>Aún sin cuenta de banco</b></div>'}</div></section>`;
  const per = `<div class="cu-per"><div class="seg" role="group" aria-label="Ver por"><button data-cux="per" data-k="mes" aria-pressed="${ui.cuPer !== 'año'}">Mes</button><button data-cux="per" data-k="año" aria-pressed="${ui.cuPer === 'año'}">Año</button></div>
    <div class="cu-nav"><button class="icon-btn" data-cux="prev" aria-label="Anterior">‹</button><b>${esc(p.label)}</b><button class="icon-btn" data-cux="next" aria-label="Siguiente">›</button>${p.from.slice(0, 7) !== TODAY.slice(0, 7) && !(ui.cuPer === 'año' && p.from.slice(0, 4) === TODAY.slice(0, 4)) ? '<button class="linkb small" data-cux="today">Hoy</button>' : ''}</div></div>`;
  const stats = `<div class="cu-stats"><div><span>Empezó con</span><b>${esc(cuMoney(start.total))}</b></div><div class="in"><span>Entró</span><b>${esc(cuMoney(sum.in))}</b></div><div class="out"><span>Salió</span><b>${esc(cuMoney(sum.out))}</b></div><div class="hi"><span>Terminó con</span><b>${esc(cuMoney(end.total))}</b></div></div>`;
  /* Por categoría */
  const byCat = t => {
    const m = new Map();
    for (const x of inP) if (x.type === t) m.set(x.cat || 'Otro', (m.get(x.cat || 'Otro') || 0) + cuAmt(x));
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const catList = (t, title) => {
    const L = byCat(t),
      tot = L.reduce((s, x) => s + x[1], 0);
    return `<div><h3 class="cu-h3">${title} <span class="muted">${esc(cuMoney(tot))}</span></h3>${L.length ? `<ul class="cu-cats">${L.map(([c, v]) => `<li><button class="cu-cat ${t}" data-cux="cat" data-k="${esc(c)}" aria-pressed="${ui.cuCat === c}"><span class="cu-bar" style="--w:${tot ? Math.max(3, Math.round((v / tot) * 100)) : 0}%"></span><span class="grow">${esc(c)}</span><b>${esc(cuMoney(v))}</b></button></li>`).join('')}</ul>` : '<p class="small muted">Nada en este periodo.</p>'}</div>`;
  };
  const cats = `<section class="panel"><div class="panel-h"><h2>¿En qué se fue y de dónde vino?</h2></div><div class="panel-b cu-cols">${catList('in', 'Entradas')}${catList('out', 'Salidas')}</div></section>`;
  /* Últimos 6 meses */
  const months = [];
  {
    const k = TODAY.slice(0, 7);
    let y = Number(k.slice(0, 4)),
      m = Number(k.slice(5, 7));
    for (let i = 0; i < 6; i++) {
      months.unshift(y + '-' + String(m).padStart(2, '0'));
      m--;
      if (m < 1) {
        m = 12;
        y--;
      }
    }
  }
  const msum = months.map(k => ({ k, ...cuSum(movs.filter(x => x.date.slice(0, 7) === k)) })),
    mx = Math.max(1, ...msum.flatMap(x => [x.in, x.out]));
  const chart = movs.length
    ? `<section class="panel"><div class="panel-h"><h2>Últimos 6 meses</h2><span class="small muted"><i class="cu-dot in"></i>Entró <i class="cu-dot out"></i>Salió</span></div><div class="panel-b"><div class="cu-chart" role="img" aria-label="${esc(msum.map(x => `${x.k}: entró ${cuMoney(x.in)}, salió ${cuMoney(x.out)}`).join('; '))}">${msum.map(x => `<button class="cu-col ${ui.cuPer !== 'año' && x.k === cuMonthKey() ? 'on' : ''}" data-cux="month" data-k="${x.k}" title="Entró ${esc(cuMoney(x.in))} · Salió ${esc(cuMoney(x.out))}"><span class="cu-bars"><i class="in" style="height:${Math.round((x.in / mx) * 100)}%"></i><i class="out" style="height:${Math.round((x.out / mx) * 100)}%"></i></span><small>${esc(new Date(Number(x.k.slice(0, 4)), Number(x.k.slice(5)) - 1, 1).toLocaleDateString('es', { month: 'short' }).replace('.', ''))}</small></button>`).join('')}</div></div></section>`
    : '';
  /* Movimientos */
  const f = ui.cuType || '',
    q = norm(ui.cuQ || '');
  const shown = cuSorted(
    inP.filter(
      x =>
        (!f || x.type === f) &&
        (!ui.cuCat || x.cat === ui.cuCat) &&
        (!q || norm([x.ref, x.concept, x.cat, x.note, cuWho(x.pid)].join(' ')).includes(q)),
    ),
  );
  const chips = `<div class="cu-filters"><div class="jv-chips cu-chips" role="group" aria-label="Filtrar">${[
    ['', 'Todo'],
    ['in', 'Entradas'],
    ['out', 'Salidas'],
    ['tr', 'Traspasos'],
  ]
    .map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-cux="type" data-k="${k}">${l}</button>`)
    .join('')}${ui.cuCat ? `<button class="chip on" data-cux="cat" data-k="${esc(ui.cuCat)}">${esc(ui.cuCat)} ✕</button>` : ''}</div>
    <input id="cuQ" class="cu-q" type="search" placeholder="Buscar referencia, concepto, persona…" value="${esc(ui.cuQ || '')}" aria-label="Buscar movimientos"></div>`;
  let lastDate = '';
  const rows = shown
    .slice(0, 300)
    .map(x => {
      const dh =
        x.date !== lastDate ? `<li class="cu-day">${esc(fDate(x.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</li>` : '';
      lastDate = x.date;
      const who = cuWho(x.pid),
        place = cuPlaceTxt(x);
      return (
        dh +
        `<li class="cu-mv ${x.type}${can ? ' click' : ''}" data-mueve="${esc(x.id)}" ${can ? `data-cux="edit" data-id="${esc(x.id)}"` : ''}><span class="cu-mv-ic" aria-hidden="true">${x.type === 'in' ? '↓' : x.type === 'out' ? '↑' : '⇄'}</span>
      <span class="grow"><b>${x.ref ? `<button class="cu-ref" data-cux="voucher" data-id="${esc(x.id)}" title="Ver comprobante con código de barras">${esc(x.ref)}</button> ` : ''}${esc(x.concept || x.cat || CU_TYPES[x.type])}</b><span class="small muted">${[x.type === 'tr' ? 'Traspaso' : x.cat, place, who].filter(Boolean).map(esc).join(' · ')}</span>${x.note ? `<span class="small cu-note">${esc(x.note)}</span>` : ''}</span>
      ${x.receipt && x.receipt.id ? `<a class="cu-rc" href="${esc(assetUrl(x.receipt.id))}" target="_blank" rel="noopener" data-cux="rc" aria-label="Ver comprobante" title="Ver comprobante">📎</a>` : ''}
      <b class="cu-amt">${x.type === 'tr' ? esc(cuMoney(cuAmt(x))) : esc(cuMoney(x.type === 'in' ? cuAmt(x) : -cuAmt(x), true))}</b></li>`
      );
    })
    .join('');
  const list = `<section class="panel"><div class="panel-h"><h2>Movimientos</h2><span class="small muted">${shown.length} en ${esc(p.short)}</span></div><div class="panel-b">${chips}
    ${
      shown.length
        ? `<ul class="cu-list">${rows}</ul>${shown.length > 300 ? '<p class="small muted">Se muestran los 300 más recientes. Descarga el Excel para verlos todos.</p>' : ''}`
        : `<div class="empty" style="padding:18px"><p class="muted" style="margin:0 0 10px">${inP.length ? 'Nada coincide con el filtro.' : 'No hay movimientos en ' + esc(p.short) + '.'}</p>${can && !inP.length ? '<button class="btn primary" data-cux="new" data-t="in">Registrar el primero</button>' : ''}</div>`
    }</div></section>`;
  const tools = `<div class="row cu-tools"><button class="btn sm" data-cux="wa">Copiar resumen para WhatsApp</button><button class="btn sm" data-cux="csv">Descargar Excel</button><button class="btn sm" data-cux="print">Imprimir reporte</button>${can ? '<button class="btn ghost sm" data-cux="cfg">Saldo inicial y categorías</button>' : ''}${adm ? '<button class="btn ghost sm" data-cux="eds">Quién puede editar</button>' : ''}</div>`;
  const setup =
    can && !movs.length && !cuCfg().setAt
      ? `<div class="info cu-setup"><b>Primero, ¿con cuánto empiezan?</b><span>Pon cuánto dinero hay hoy en caja y en el banco. Desde ahí, cada entrada y salida se suma sola.</span><button class="btn primary sm" data-cux="cfg">Poner saldo inicial</button></div>`
      : '';
  return (
    head +
    ro +
    setup +
    hero +
    per +
    stats +
    list +
    `<div class="grid2"><div class="stack">${cats}</div><div class="stack">${chart}${cuFundCard()}</div></div>` +
    tools
  );
}

/* ---------- Formularios ---------- */
function cuEdit(x, type) {
  if (!cuCanEdit()) return toast('Solo quienes llevan las cuentas pueden cambiarlas.');
  const t = x ? x.type : type,
    cur = x || { type: t, date: TODAY, place: 'caja', cat: t === 'tr' ? '' : cuCats(t)[0] };
  const cats = t === 'tr' ? [] : [...new Set([...cuCats(t), ...(cur.cat ? [cur.cat] : [])])];
  let receipt = cur.receipt || null;
  const rcHtml = () =>
    receipt && receipt.id
      ? `<a href="${esc(assetUrl(receipt.id))}" target="_blank" rel="noopener">📎 ${esc(receipt.name || 'Comprobante')}</a>`
      : '<span class="muted small">Sin comprobante</span>';
  const rcField = {
    type: 'html',
    html: `<div class="field"><span class="lbl">Comprobante (foto o PDF de la factura, opcional)</span><div class="row cu-rcrow"><span id="cuRcPrev">${rcHtml()}</span>
    ${ASSETS ? `<label class="btn sm">Subir<input type="file" id="cuRcFile" accept="image/*,application/pdf" hidden></label><button type="button" class="btn sm ghost" id="cuRcDel" ${receipt ? '' : 'hidden'}>Quitar</button>` : '<span class="muted small">Google Drive no está conectado.</span>'}</div></div>`,
  };
  setTimeout(() => {
    const fi = document.getElementById('cuRcFile'),
      del = document.getElementById('cuRcDel'),
      prev = document.getElementById('cuRcPrev');
    if (fi)
      fi.onchange = async () => {
        const file = fi.files && fi.files[0];
        fi.value = '';
        if (!file) return;
        toast('Subiendo comprobante…');
        try {
          const blob = /^image\//.test(file.type) ? await cuShrink(file) : file;
          const type = blob.type || file.type;
          const name = (file.name || 'comprobante').replace(/\.(heic|png|webp)$/i, '.jpg');
          const res = await ASSETS.upload(blob, { type });
          receipt = { id: res.id, name, type };
          prev.innerHTML = rcHtml();
          if (del) del.hidden = false;
          toast('Comprobante listo. Toca Guardar.');
        } catch (e) {
          assetErr(e);
        }
      };
    if (del)
      del.onclick = () => {
        receipt = null;
        prev.innerHTML = rcHtml();
        del.hidden = true;
      };
  }, 0);
  const people = [
    ['', 'Nadie en especial'],
    ...sortBy(
      S.people.filter(p => p.status !== 'inactivo' || p.id === cur.pid),
      p => p.name,
    ).map(p => [p.id, p.name]),
  ];
  const concepts = [
    ...new Set(
      cuMovs()
        .filter(m => m.type === t)
        .map(m => m.concept)
        .filter(Boolean),
    ),
  ].slice(0, 40);
  const title = x
    ? 'Editar ' + CU_TYPES[t].toLowerCase() + (x.ref ? ' · ' + x.ref : '')
    : t === 'in'
      ? 'Nueva entrada'
      : t === 'out'
        ? 'Nueva salida'
        : 'Traspaso entre caja y banco';
  openForm({
    title,
    saveLabel: 'Guardar',
    delLabel: 'Borrar',
    intro:
      (x && x.ref
        ? `<p class="row" style="margin:0 0 10px"><span class="cu-ref big">${esc(x.ref)}</span><button type="button" class="btn sm" data-cuvoucher="${esc(x.id)}">Imprimir comprobante</button></p>`
        : '') +
      (t === 'tr'
        ? '<div class="info"><span>Usa esto cuando depositas efectivo en el banco o sacas del banco para la caja. El saldo total no cambia.</span></div>'
        : ''),
    fields: [
      {
        type: 'pair',
        fields: [
          { id: 'amount', label: 'Monto ($)', type: 'number', value: cur.amount, min: 0, required: true, ph: '0.00' },
          { id: 'date', label: 'Fecha', type: 'date', value: cur.date, required: true },
        ],
      },
      t === 'tr'
        ? {
            id: 'place',
            label: '¿De dónde a dónde?',
            type: 'select',
            value: cur.place || 'caja',
            options: [
              ['caja', 'De la caja al banco (depósito)'],
              ['banco', 'Del banco a la caja (retiro)'],
            ],
          }
        : !cuBank()
          ? { id: 'cat', label: 'Categoría', type: 'select', value: cur.cat, options: cats.map(c => [c, c]) }
          : {
              type: 'pair',
              fields: [
                { id: 'cat', label: 'Categoría', type: 'select', value: cur.cat, options: cats.map(c => [c, c]) },
                {
                  id: 'place',
                  label: t === 'in' ? '¿Dónde quedó?' : '¿De dónde salió?',
                  type: 'select',
                  value: cur.place || 'caja',
                  options: CU_PLACES,
                },
              ],
            },
      {
        id: 'concept',
        label: t === 'in' ? 'Concepto' : t === 'out' ? '¿En qué se gastó?' : 'Concepto (opcional)',
        value: cur.concept,
        required: t !== 'tr',
        list: concepts,
        ph: t === 'in' ? 'Ofrenda del domingo' : t === 'out' ? 'Cuerdas para la guitarra' : 'Depósito de ofrendas',
      },
      ...(t === 'tr'
        ? []
        : [
            {
              id: 'pid',
              label: t === 'in' ? '¿Quién lo dio o lo entregó? (opcional)' : '¿Quién lo compró o lo pagó? (opcional)',
              type: 'select',
              value: cur.pid || '',
              options: people,
            },
          ]),
      { id: 'note', label: 'Nota (opcional)', type: 'textarea', value: cur.note, ph: 'Número de factura, para qué evento…' },
      rcField,
    ],
    onDelete: x
      ? async () => {
          const ok = await remove(CU_COL, x.id);
          if (ok) toast('Movimiento borrado.');
        }
      : null,
    onSave: async v => {
      const amount = Math.round((Number(v.amount) || 0) * 100) / 100;
      if (!(amount > 0)) {
        toast('Escribe un monto mayor que cero.');
        return;
      }
      const n = {
        ...cur,
        kind: 'mov',
        type: t,
        amount,
        date: v.date,
        place: v.place || 'caja',
        cat: t === 'tr' ? '' : v.cat,
        concept: v.concept,
        pid: t === 'tr' ? '' : v.pid,
        note: v.note,
        receipt: receipt || null,
      };
      if (x) {
        n.editedBy = ME;
        n.editedAt = new Date().toISOString();
      } else {
        n.by = ME;
        n.at = new Date().toISOString();
        n.ref = cuPrefix() + ((await cuMaxRef()) + 1);
      }
      const ok = await save(CU_COL, n);
      if (!ok) return;
      if (!x) await cuBumpRef(cuRefN(n));
      if (!x && v.date.slice(0, 7) !== cuMonthKey() && ui.cuPer !== 'año') ui.cuMonth = v.date.slice(0, 7);
      toast(
        x
          ? 'Cambios guardados.'
          : (t === 'in' ? 'Entrada registrada' : t === 'out' ? 'Salida registrada' : 'Traspaso registrado') + ' · ' + n.ref + '.',
      );
    },
  });
}
/* Fotos de comprobantes: máximo 1600 px y JPG, para que suban rápido */
function cuShrink(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => res(b || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      res(file);
    };
    img.src = url;
  });
}
function cuEditCfg() {
  if (!cuCanEdit()) return;
  const c = cuCfg(),
    d = CU_DEF[SPACE] || CU_DEF.philly;
  openForm({
    title: 'Saldo inicial y categorías',
    saveLabel: 'Guardar',
    intro:
      '<div class="info"><span>El saldo inicial es el dinero que ya había antes del primer movimiento que registraron en Arca.</span></div>',
    fields: [
      {
        id: 'hasBank',
        label: '¿Tienen cuenta de banco?',
        type: 'select',
        value: cuBank() ? '1' : '',
        options: [
          ['', 'Todavía no: todo es efectivo'],
          ['1', 'Sí, ya tenemos cuenta de banco'],
        ],
      },
      {
        type: 'pair',
        fields: [
          { id: 'openCaja', label: 'Había en efectivo ($)', type: 'number', value: c.openCaja, min: 0, ph: '0.00' },
          { id: 'openBanco', label: 'Había en el banco ($, si tienen)', type: 'number', value: c.openBanco, min: 0, ph: '0.00' },
        ],
      },
      {
        id: 'catsIn',
        label: 'Categorías de entradas (una por línea)',
        type: 'textarea',
        value: (c.catsIn && c.catsIn.length ? c.catsIn : d.in).join('\n'),
      },
      {
        id: 'catsOut',
        label: 'Categorías de salidas (una por línea)',
        type: 'textarea',
        value: (c.catsOut && c.catsOut.length ? c.catsOut : d.out).join('\n'),
      },
    ],
    onSave: async v => {
      const L = s => [
        ...new Set(
          String(s || '')
            .split(/\r?\n/)
            .map(x => x.trim())
            .filter(Boolean),
        ),
      ];
      const ok = await save(CU_COL, {
        ...c,
        id: 'cfg',
        kind: 'cfg',
        hasBank: v.hasBank === '1',
        openCaja: v.openCaja === '' ? 0 : Number(v.openCaja) || 0,
        openBanco: v.openBanco === '' ? 0 : Number(v.openBanco) || 0,
        catsIn: L(v.catsIn),
        catsOut: L(v.catsOut),
        setAt: new Date().toISOString(),
        setBy: ME,
      });
      if (ok) toast('Listo.');
    },
  });
}
function cuEditEditors() {
  if (!cuAdmin()) return toast('Solo los administradores eligen quién edita las cuentas.');
  const cur = (byId(CU_COL, 'editors') || {}).ids || [];
  const fixed = SPACE === 'philly' ? APPROVERS : [];
  openForm({
    title: '¿Quién puede editar las cuentas?',
    saveLabel: 'Guardar',
    intro: `<div class="info"><span>Todos en ${esc(cuSpaceName())} pueden <b>ver</b> las cuentas. Solo los que marques aquí (y los administradores) pueden registrar, cambiar o borrar movimientos.</span></div>`,
    fields: [
      {
        id: 'ids',
        label: 'Pueden editar',
        type: 'multi',
        value: cur,
        options: sortBy(
          S.people.filter(p => p.status !== 'inactivo' && !fixed.includes(p.id)),
          p => p.name,
        ).map(p => [p.id, p.name]),
      },
    ],
    onSave: async v => {
      const ok = await save(CU_COL, { id: 'editors', kind: 'editors', ids: v.ids, by: ME, at: new Date().toISOString() });
      if (ok)
        toast(
          'Listo: ' +
            (v.ids.length
              ? v.ids.length + ' persona' + (v.ids.length === 1 ? '' : 's') + ' pueden editar.'
              : 'solo los administradores pueden editar.'),
        );
    },
  });
}

/* ---------- Reportes ---------- */
function cuPeriodMovs() {
  const p = cuPeriod();
  return { p, list: cuSorted(cuMovs().filter(x => cuIn(p, x))).reverse() };
}
function cuWaText() {
  const { p, list } = cuPeriodMovs(),
    s = cuSum(list),
    a = cuBalance(p.from),
    b = cuBalance(p.to);
  const cat = t => {
    const m = new Map();
    for (const x of list) if (x.type === t) m.set(x.cat || 'Otro', (m.get(x.cat || 'Otro') || 0) + cuAmt(x));
    return [...m]
      .sort((x, y) => y[1] - x[1])
      .map(([c, v]) => `• ${c}: ${cuMoney(v)}`)
      .join('\n');
  };
  return `💰 Cuentas de ${cuSpaceName()} · ${p.label}\n\nEmpezó con: ${cuMoney(a.total)}\nEntró: ${cuMoney(s.in)}\nSalió: ${cuMoney(s.out)}\nTerminó con: ${cuMoney(b.total)}${cuBank() ? `\n(Caja ${cuMoney(b.caja)} · Banco ${cuMoney(b.banco)})` : ''}${s.in ? `\n\nEntradas:\n${cat('in')}` : ''}${s.out ? `\n\nSalidas:\n${cat('out')}` : ''}\n\nEl detalle está en Arca → Cuentas.`;
}
function cuCsv() {
  const { p, list } = cuPeriodMovs();
  const q = v => {
    const s = String(v ?? '');
    return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  let run = cuBalance(p.from).total;
  const rows = [
    ['Referencia', 'Fecha', 'Tipo', 'Categoría', 'Concepto', 'Dónde', 'Persona', 'Entrada', 'Salida', 'Saldo', 'Nota', 'Registró'],
  ];
  for (const x of list) {
    const d = cuDelta(x);
    run = Math.round((run + d.caja + d.banco) * 100) / 100;
    rows.push([
      cuRefOf(x),
      x.date,
      CU_TYPES[x.type],
      x.cat || '',
      x.concept || '',
      cuPlaceTxt(x),
      cuWho(x.pid),
      x.type === 'in' ? cuAmt(x).toFixed(2) : '',
      x.type === 'out' ? cuAmt(x).toFixed(2) : '',
      run.toFixed(2),
      x.note || '',
      cuWho(x.by),
    ]);
  }
  const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cuentas-${SPACE}-${p.from.slice(0, ui.cuPer === 'año' ? 4 : 7)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
  toast('Descargado. Ábrelo con Excel o Google Sheets.');
}
function cuPrint() {
  const { p, list } = cuPeriodMovs(),
    s = cuSum(list),
    a = cuBalance(p.from),
    b = cuBalance(p.to);
  const w = window.open('', '_blank');
  if (!w) return toast('Permite las ventanas emergentes para imprimir.');
  let run = a.total;
  const tr = list
    .map(x => {
      const d = cuDelta(x);
      run = Math.round((run + d.caja + d.banco) * 100) / 100;
      return `<tr><td class="r">${esc(cuRefOf(x))}</td><td>${esc(fDate(x.date, { day: 'numeric', month: 'short' }))}</td><td>${esc(x.concept || x.cat || '')}<br><small>${esc([x.type === 'tr' ? 'Traspaso' : x.cat, cuWho(x.pid)].filter(Boolean).join(' · '))}</small></td><td class="n">${x.type === 'in' ? esc(cuMoney(cuAmt(x))) : ''}</td><td class="n">${x.type === 'out' ? esc(cuMoney(cuAmt(x))) : ''}</td><td class="n">${esc(cuMoney(run))}</td></tr>`;
    })
    .join('');
  w.document
    .write(`<!doctype html><html><head><meta charset="utf-8"><title>Cuentas de ${esc(cuSpaceName())} · ${esc(p.label)}</title><style>body{font:13px -apple-system,Segoe UI,sans-serif;color:#111;margin:28px}h1{font-size:20px;margin:0}p{margin:4px 0 16px;color:#555}
    .s{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:18px}.s div{border:1px solid #ccc;padding:8px}.s span{display:block;font-size:11px;color:#666}.s b{font-size:16px}
    table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;vertical-align:top}th{font-size:11px;text-transform:uppercase;color:#666}.n{text-align:right;white-space:nowrap}.r{font-family:ui-monospace,Menlo,monospace;font-weight:700;white-space:nowrap}small{color:#666}
    .f{margin-top:40px;display:grid;grid-template-columns:1fr 1fr;gap:40px}.f div{border-top:1px solid #111;padding-top:6px;text-align:center;font-size:12px}</style></head><body>
    <h1>Cuentas de ${esc(cuSpaceName())} · ${esc(p.label)}</h1><p>Taber Olocuilta · impreso el ${esc(fDate(TODAY, { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
    <div class="s"><div><span>Empezó con</span><b>${esc(cuMoney(a.total))}</b></div><div><span>Entró</span><b>${esc(cuMoney(s.in))}</b></div><div><span>Salió</span><b>${esc(cuMoney(s.out))}</b></div><div><span>Terminó con</span><b>${esc(cuMoney(b.total))}</b>${cuBank() ? `<span>Caja ${esc(cuMoney(b.caja))} · Banco ${esc(cuMoney(b.banco))}</span>` : ''}</div></div>
    <table><thead><tr><th>Ref.</th><th>Fecha</th><th>Concepto</th><th class="n">Entrada</th><th class="n">Salida</th><th class="n">Saldo</th></tr></thead><tbody>${tr || '<tr><td colspan="6">Sin movimientos.</td></tr>'}</tbody></table>
    <div class="f"><div>Encargado de cuentas</div><div>Revisado por</div></div><script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}

/* ---------- Acciones ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-cux]');
  if (!t || t.closest('#drawerRoot')) return;
  const d = t.dataset;
  switch (d.cux) {
    case 'rc':
      e.stopPropagation();
      return;
    case 'voucher':
      e.stopPropagation();
      return cuVoucher(byId(CU_COL, d.id));
    case 'new':
      return cuEdit(null, d.t);
    case 'edit': {
      const x = byId(CU_COL, d.id);
      if (x && cuCanEdit()) cuEdit(x);
      return;
    }
    case 'cfg':
      return cuEditCfg();
    case 'eds':
      return cuEditEditors();
    case 'per':
      ui.cuPer = d.k;
      break;
    case 'prev':
      cuShift(-1);
      break;
    case 'next':
      cuShift(1);
      break;
    case 'today':
      ui.cuMonth = TODAY.slice(0, 7);
      break;
    case 'month':
      ui.cuPer = 'mes';
      ui.cuMonth = d.k;
      break;
    case 'type':
      ui.cuType = d.k;
      break;
    case 'cat':
      ui.cuCat = ui.cuCat === d.k ? '' : d.k;
      break;
    case 'wa': {
      const txt = cuWaText();
      try {
        await navigator.clipboard.writeText(txt);
        toast('Resumen copiado. Pégalo en WhatsApp.');
      } catch (_) {
        openForm({
          title: 'Resumen',
          saveLabel: 'Listo',
          fields: [{ id: 't', label: 'Copia este texto', type: 'textarea', value: txt }],
          onSave: () => {},
        });
      }
      return;
    }
    case 'csv':
      return cuCsv();
    case 'print':
      return cuPrint();
    default:
      return;
  }
  render();
});
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'cuQ') {
    ui.cuQ = e.target.value;
    render();
  }
});

/* ===== Fondo para la cena de servidores 2027 (Philly) =====
   La cena es cada diciembre. En diciembre 2026 no se recoge nada: cada servidor da $1 al mes de enero a diciembre 2027
   ($12). El contador se ve en Tú y en Inicio desde ya y baja con cada aporte hasta $0.
   Cada aporte es una entrada normal de Cuentas con fund:'cena2027' y pid de la persona, así el contador
   de Tú y la contabilidad siempre cuadran. */
const CU_FUND = {
  id: 'cena2027',
  name: 'Cena de servidores 2027',
  total: 12,
  monthly: 1,
  start: '2027-01-01',
  showUntil: '2027-12-31',
  space: 'philly',
  cat: 'Fondo cena de servidores',
};
const cuFundOn = () => SPACE === CU_FUND.space;
const cuFundMovs = pid => cuMovs().filter(x => x.fund === CU_FUND.id && x.type === 'in' && (!pid || x.pid === pid));
const cuFundPaid = pid => Math.round(cuFundMovs(pid).reduce((t, x) => t + cuAmt(x), 0) * 100) / 100;
const cuFundLeft = pid => Math.max(0, Math.round((CU_FUND.total - cuFundPaid(pid)) * 100) / 100);
/* Cuánto debería llevar a estas alturas (un dólar por mes desde el inicio, contando el mes actual) */
function cuFundDue() {
  if (TODAY < CU_FUND.start) return 0;
  const a = CU_FUND.start,
    y = Number(TODAY.slice(0, 4)) - Number(a.slice(0, 4)),
    m = Number(TODAY.slice(5, 7)) - Number(a.slice(5, 7));
  return Math.min(CU_FUND.total, (y * 12 + m + 1) * CU_FUND.monthly);
}
const cuFundPeople = () =>
  sortBy(
    S.people.filter(p => p.status !== 'inactivo' || cuFundPaid(p.id) > 0),
    p => p.name,
  );
function cuFundMonths() {
  const out = [];
  let y = Number(CU_FUND.start.slice(0, 4)),
    m = Number(CU_FUND.start.slice(5, 7));
  for (let i = 0; i < CU_FUND.total / CU_FUND.monthly; i++) {
    out.push(new Date(y, m - 1, 1).toLocaleDateString('es', { month: 'short' }).replace('.', ''));
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
function cuFundState(pid) {
  const paid = cuFundPaid(pid),
    left = cuFundLeft(pid),
    due = cuFundDue(),
    behind = Math.max(0, Math.round((due - paid) * 100) / 100);
  return { paid, left, due, behind };
}

/* Contador en Tú (desde el 1 de diciembre) */
function fundPanel() {
  if (!cuFundOn() || !ME || TODAY > CU_FUND.showUntil || !byId('people', ME)) return '';
  const s = cuFundState(ME),
    done = s.left <= 0,
    pct = Math.round(Math.min(1, s.paid / CU_FUND.total) * 100),
    months = cuFundMonths(),
    nPaid = Math.floor(s.paid / CU_FUND.monthly);
  return `<section class="tcard cu-fund ${done ? 'done' : ''}" aria-label="Fondo para la cena de servidores 2027">
    <span class="cu-tag">Fondo para la cena de servidores 2027</span>
    <p class="cu-fund-h">${done ? 'Ya tienes completa tu cena de servidores 2027 🎉' : `Tienes <b class="cu-fund-n">${esc(cuMoney(s.left))}</b> pendientes para tu cena de servidores 2027`}</p>
    <div class="cu-fund-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${CU_FUND.total}" aria-valuenow="${s.paid}" aria-label="Llevas ${esc(cuMoney(s.paid))} de ${esc(cuMoney(CU_FUND.total))}"><i style="width:${pct}%"></i></div>
    <ol class="cu-fund-m" aria-hidden="true">${months.map((m, i) => `<li class="${i < nPaid ? 'on' : ''}">${esc(m)}</li>`).join('')}</ol>
    <p class="small" style="margin:0">${
      done
        ? '🎉 ¡Completaste tu fondo! Nos vemos en la cena.'
        : [
            s.paid ? `Llevas ${esc(cuMoney(s.paid))} de ${esc(cuMoney(CU_FUND.total))}.` : '',
            TODAY < CU_FUND.start
              ? 'Empieza en enero: $1 cada mes hasta diciembre (la cena es en diciembre).'
              : s.behind > 0
                ? `<b class="cu-neg">Te atrasaste ${esc(cuMoney(s.behind))}.</b>`
                : '<b class="cu-pos">Vas al día ✓</b>',
            'Entrégalo a quien lleva las cuentas.',
          ]
            .filter(Boolean)
            .join(' ')
    }</p>
    ${cuCanEdit() ? '<p style="margin:8px 0 0"><button class="btn sm" data-cux="fund">Registrar aportes</button> <button class="btn ghost sm" data-go="cuentas">Ver quién falta</button></p>' : ''}
  </section>`;
}

/* Panel en Cuentas: cómo va cada quien */
function cuFundCard() {
  if (!cuFundOn()) return '';
  const L = cuFundPeople().map(p => ({ p, ...cuFundState(p.id) }));
  const tot = cuFundPaid(),
    goal = L.length * CU_FUND.total;
  const due = cuFundDue(),
    behind = L.filter(x => x.behind > 0).length;
  return `<section class="panel"><div class="panel-h"><h2>Fondo cena de servidores 2027</h2>${cuCanEdit() ? '<button class="btn primary sm" data-cux="fund">Registrar aportes</button>' : ''}</div><div class="panel-b">
    <p class="small muted" style="margin:0 0 10px">$1 al mes de enero a diciembre 2027 hasta juntar $12 cada quien (la cena es en diciembre). Juntado: <b>${esc(cuMoney(tot))}</b> de ${esc(cuMoney(goal))}${TODAY >= CU_FUND.start ? ` · a hoy cada quien debería llevar ${esc(cuMoney(due))}${behind ? ` · ${behind} atrasado${behind === 1 ? '' : 's'}` : ''}` : ' · los aportes empiezan en enero'}.</p>
    <details class="cu-fold"><summary>Ver a cada servidor</summary><ul class="cu-fl">${L.sort(
      (a, b) => b.behind - a.behind || a.p.name.localeCompare(b.p.name),
    )
      .map(
        x =>
          `<li><span class="grow">${esc(x.p.name)}</span><span class="small ${x.left <= 0 ? 'cu-pos' : x.behind > 0 ? 'cu-neg' : 'muted'}">${x.left <= 0 ? '✓ Completo' : x.behind > 0 ? 'Atrasado ' + esc(cuMoney(x.behind)) : 'Al día'}</span><b class="cu-amt">${esc(cuMoney(x.paid))}</b></li>`,
      )
      .join('')}</ul></details>
  </div></section>`;
}

function cuFundCollect() {
  if (!cuCanEdit()) return toast('Solo quienes llevan las cuentas registran aportes.');
  const L = cuFundPeople().filter(p => cuFundLeft(p.id) > 0);
  openForm({
    title: 'Registrar aportes del fondo',
    saveLabel: 'Registrar',
    intro:
      '<div class="info"><span>Marca a quienes te dieron su aporte. Se guarda como entrada en Cuentas y a cada quien le baja su contador en Tú.</span></div>',
    fields: [
      {
        type: 'pair',
        fields: [
          { id: 'amount', label: 'Cada quien dio ($)', type: 'number', value: CU_FUND.monthly, min: 0 },
          { id: 'date', label: 'Fecha', type: 'date', value: TODAY },
        ],
      },
      ...(cuBank() ? [{ id: 'place', label: '¿Dónde quedó?', type: 'select', value: 'caja', options: CU_PLACES }] : []),
      {
        id: 'ids',
        label: '¿Quiénes dieron?',
        type: 'multi',
        value: [],
        options: L.map(p => {
          const s = cuFundState(p.id);
          return [p.id, `${p.name} · falta ${cuMoney(s.left)}${s.behind > 0 ? ' (atrasado ' + cuMoney(s.behind) + ')' : ''}`];
        }),
        none: 'Todos completaron su fondo. 🎉',
      },
    ],
    onSave: async v => {
      const amt = Math.round((Number(v.amount) || 0) * 100) / 100;
      if (!(amt > 0)) return toast('Escribe un monto mayor que cero.');
      if (!v.ids.length) return toast('Marca al menos a una persona.');
      let n = 0,
        ref = await cuMaxRef();
      for (const pid of v.ids) {
        const a = Math.min(amt, cuFundLeft(pid)) || amt;
        ref++;
        const ok = await save(CU_COL, {
          ref: cuPrefix() + ref,
          kind: 'mov',
          type: 'in',
          amount: a,
          date: v.date,
          place: v.place || 'caja',
          cat: CU_FUND.cat,
          concept: 'Fondo cena 2027 · ' + pName(pid),
          pid,
          fund: CU_FUND.id,
          note: '',
          by: ME,
          at: new Date().toISOString(),
        });
        if (ok) n++;
      }
      await cuBumpRef(ref);
      toast(
        n === v.ids.length
          ? `Listo: ${n} aporte${n === 1 ? '' : 's'} registrado${n === 1 ? '' : 's'}.`
          : `Se registraron ${n} de ${v.ids.length}. Revisa tu conexión.`,
      );
    },
  });
}
document.addEventListener(
  'click',
  e => {
    const t = e.target.closest && e.target.closest('[data-cux="fund"]');
    if (!t || t.closest('#drawerRoot')) return;
    e.stopImmediatePropagation();
    cuFundCollect();
  },
  true,
);

/* ---------- Comprobante con código de barras (Code 128) ---------- */
const CU_C128 =
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'.split(
    ' ',
  );
/* Código de barras Code 128-B como SVG (lo leen los lectores y las apps de cámara) */
function cuBarcode(text, h = 60) {
  const vals = [...String(text)].map(ch => Math.min(95, Math.max(0, ch.charCodeAt(0) - 32)));
  const sum = vals.reduce((t, v, i) => t + v * (i + 1), 104) % 103;
  const pats = [CU_C128[104], ...vals.map(v => CU_C128[v]), CU_C128[sum], '2331112'];
  let x = 10,
    bars = '';
  for (const p of pats)
    [...p].forEach((w, i) => {
      w = Number(w);
      if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h}"/>`;
      x += w;
    });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} ${h}" width="${(x + 10) * 3}" height="${h * 1.3}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Código de barras ${esc(text)}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
}
function cuVoucher(x) {
  if (!x) return;
  const w = window.open('', '_blank');
  if (!w) return toast('Permite las ventanas emergentes para imprimir.');
  const who = cuWho(x.pid),
    place = cuPlaceTxt(x);
  const row = (k, v) => (v ? `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>` : '');
  w.document
    .write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(x.ref || 'Comprobante')} · Cuentas de ${esc(cuSpaceName())}</title><style>body{font:14px -apple-system,Segoe UI,sans-serif;color:#111;margin:28px;max-width:560px}
    h1{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#666;margin:0}.ref{font:800 34px ui-monospace,Menlo,monospace;margin:4px 0 2px}.amt{font-size:26px;font-weight:800;margin:0 0 14px}
    .bc{margin:6px 0 18px}.bc svg{display:block;max-width:100%}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px 4px;border-bottom:1px solid #ddd;vertical-align:top}th{width:38%;font-size:12px;color:#666;font-weight:600}
    .f{margin-top:46px;display:grid;grid-template-columns:1fr 1fr;gap:36px}.f div{border-top:1px solid #111;padding-top:6px;text-align:center;font-size:12px}</style></head><body>
    <h1>Comprobante · Cuentas de ${esc(cuSpaceName())} · Taber Olocuilta</h1><div class="ref">${esc(x.ref || 'Sin número')}</div>
    <div class="amt">${esc(CU_TYPES[x.type])}: ${esc(cuMoney(cuAmt(x)))}</div>${x.ref ? `<div class="bc">${cuBarcode(x.ref)}</div>` : ''}
    <table>${row('Fecha', fDate(x.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}${row('Concepto', x.concept)}${row('Categoría', x.cat)}${row('Dónde', place)}${row(x.type === 'in' ? 'Lo dio o entregó' : 'Lo compró o pagó', who)}${row('Nota', x.note)}${row('Registró', cuWho(x.by))}${x.receipt && x.receipt.id ? row('Factura o foto', 'Guardada en Arca') : ''}</table>
    <div class="f"><div>${x.type === 'in' ? 'Entregó' : 'Recibió'}</div><div>Encargado de cuentas</div></div><script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-cuvoucher]');
  if (!t) return;
  e.preventDefault();
  cuVoucher(byId(CU_COL, t.dataset.cuvoucher));
});
