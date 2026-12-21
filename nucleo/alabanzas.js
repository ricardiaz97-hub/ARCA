/* Arca · Buscar canciones, setlists guardados, biblioteca, rol de voces y PDFs que faltan. */
/* ---------- Buscar canción al armar el culto: sin importar mayúsculas, tildes ni espacios ---------- */
const sKey = t =>
  norm(t)
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const sTight = t => sKey(t).replace(/ /g, '');
function bigr(t) {
  const x = sTight(t),
    o = new Map();
  for (let i = 0; i < x.length - 1; i++) {
    const g = x.slice(i, i + 2);
    o.set(g, (o.get(g) || 0) + 1);
  }
  return o;
}
function simScore(q, title, artist) {
  const a = sKey(q),
    b = sKey(title);
  if (!a || !b) return 0;
  const at = sTight(q),
    bt = sTight(title);
  if (at === bt) return 100;
  if (bt.startsWith(at)) return 85;
  if (bt.includes(at)) return 72;
  const qa = a.split(' ').filter(w => w.length > 1),
    bw = b.split(' ');
  let hit = 0;
  qa.forEach(w => {
    if (bw.some(x => x.startsWith(w) || w.startsWith(x))) hit++;
  });
  const A = bigr(q),
    B = bigr(title);
  let inter = 0,
    na = 0,
    nb = 0;
  A.forEach((v, k) => {
    na += v;
    if (B.has(k)) inter += Math.min(v, B.get(k));
  });
  B.forEach(v => (nb += v));
  const dice = na + nb ? (2 * inter) / (na + nb) : 0;
  let sc = Math.round(dice * 60 + (qa.length ? (hit / qa.length) * 35 : 0));
  if (artist && sKey(artist).includes(a)) sc = Math.max(sc, 60);
  return sc;
}
function songMatches(q, max = 6) {
  if (sKey(q).length < 2) return [];
  return libSongs()
    .map(e => ({ e, sc: simScore(q, e.title, e.artist) }))
    .filter(x => x.sc >= 38)
    .sort((a, b) => b.sc - a.sc || b.e.times - a.e.times)
    .slice(0, max);
}
function hl(title, q) {
  const t = esc(title);
  const w = sKey(q)
    .split(' ')
    .filter(x => x.length > 1);
  if (!w.length) return t;
  return t.replace(new RegExp('(' + w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi'), '<mark>$1</mark>');
}
function qsRow(sid, e, q) {
  return `<button type="button" class="qs" data-qpick="${esc(sid)}" data-title="${esc(e.title)}"><span class="grow"><b>${hl(e.title, q)}</b><small>${[e.artist, e.times ? `cantada ${e.times} ${e.times === 1 ? 'vez' : 'veces'}` : 'en la biblioteca'].filter(Boolean).map(esc).join(' · ')}</small></span>${e.key ? `<span class="bigkey sm">${esc(e.key)}</span>` : ''}</button>`;
}
function qsNew(sid, q) {
  return `<button type="button" class="qs new" data-qnew="${esc(sid)}" data-title="${esc(q.trim())}"><span class="plus">+</span><span class="grow"><b>Agregar “${esc(q.trim())}” como canción nueva</b><small>Te lleva paso a paso: nombre, tono, escuchar y acordes</small></span></button>`;
}
function drawSug(sid, q, mode) {
  const box = document.getElementById('qs_' + sid);
  if (!box) return;
  if (!q || !q.trim()) {
    box.innerHTML = '';
    return;
  }
  if (/\s[-–—|]\s|\t|;/.test(q)) {
    box.innerHTML = mode === 'search' ? '' : `<p class="qs-h">Presiona Enter para agregar la línea completa.</p>`;
    return;
  }
  const m = songMatches(q, mode === 'search' ? 8 : 5);
  if (mode === 'search') {
    box.innerHTML =
      (m.length
        ? `<p class="qs-h">No encontré exactamente “<b>${esc(q.trim())}</b>”. ¿Es alguna de estas?</p>${m.map(x => qsRow(sid, x.e, q)).join('')}`
        : `<p class="qs-h">“<b>${esc(q.trim())}</b>” no está en la biblioteca.</p>`) + qsNew(sid, q);
    return;
  }
  box.innerHTML = m.length ? m.map(x => qsRow(sid, x.e, q)).join('') + qsNew(sid, q) : '';
}
function qaSearch(sid) {
  const inp = document.getElementById('qa_' + sid);
  if (!inp) return;
  const q = inp.value;
  if (!q.trim()) return;
  if (/\s[-–—|]\s|\t|;/.test(q)) {
    inp.value = '';
    drawSug(sid, '');
    return addQuick(sid, q);
  }
  const exact = libSongs().find(e => sTight(e.title) === sTight(q));
  if (exact) {
    inp.value = '';
    drawSug(sid, '');
    return addQuick(sid, exact.title);
  }
  drawSug(sid, q, 'search');
  const f = document.querySelector('#qs_' + sid + ' .qs');
  if (f && !matchMedia('(hover:hover) and (pointer:fine)').matches) f.scrollIntoView({ block: 'nearest' });
}
function qaPick(sid, title) {
  const inp = document.getElementById('qa_' + sid);
  if (inp) inp.value = '';
  drawSug(sid, '');
  return addQuick(sid, title);
}
function qaNew(sid, title) {
  const inp = document.getElementById('qa_' + sid);
  if (inp) inp.value = '';
  drawSug(sid, '');
  openSongWizard();
  wiz.d.title = title;
  wiz.after = doc => addQuick(sid, doc.title);
  drawWizard(true);
}
function songDatalist() {
  return `<datalist id="songList">${sortBy(S.songs, x => x.title)
    .map(x => `<option value="${esc(x.title)}">${esc([x.author, x.key].filter(Boolean).join(' · '))}</option>`)
    .join('')}</datalist>`;
}
function prevSetOf(svc) {
  return (
    sortBy(
      S.services.filter(
        x =>
          x.id !== svc.id &&
          x.date < svc.date &&
          (x.setlist || []).length &&
          (svc.recurringId ? x.recurringId === svc.recurringId : norm(x.title) === norm(svc.title)),
      ),
      x => x.date,
    ).pop() || null
  );
}
/* ---------- Setlists: biblioteca de listas guardadas, traer la de otro culto, copiar a otros cultos ---------- */
const SL_FIELDS = ['song', 'artist', 'version', 'key', 'voice', 'verId', 'cifra', 'drive', 'orig', 'pdf', 'pdfKey'];
const slClean = rows =>
  (rows || [])
    .filter(r => r && r.song)
    .map(r => {
      const o = {};
      SL_FIELDS.forEach(k => {
        if (r[k] != null && r[k] !== '') o[k] = r[k];
      });
      return o;
    });
const slRows = rows =>
  slClean(rows).map(r => fillFromRepertoire({ id: uid(), artist: '', version: '', key: '', voice: '', drive: '', ...r }));
const svcLabel = s => (s ? `${shortCulto(s.title)} · ${fDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}` : '');
function slSongsTxt(rows, max = 6) {
  const L = slClean(rows);
  return (
    L.slice(0, max)
      .map(r => r.song + (r.key ? ' (' + r.key + ')' : ''))
      .join(' · ') + (L.length > max ? ` · y ${L.length - max} más` : '')
  );
}
const weekOf = ds => {
  const d = parse(ds);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return iso(d);
};
let SLM = null;
function slOpen(html) {
  let r = document.getElementById('slRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'slRoot';
    document.body.appendChild(r);
    r.addEventListener('click', slClick);
    r.addEventListener('input', slInput);
    r.addEventListener('change', slInput);
    r.addEventListener('keydown', e => {
      if (e.key === 'Escape') slClose();
    });
  }
  pintarVentana(
    r,
    `<div class="wz-scrim" data-slx></div><div class="wz" role="dialog" aria-modal="true" aria-labelledby="sl-t">${html}</div>`,
  );
  document.body.style.overflow = 'hidden';
}
function slClose() {
  const r = document.getElementById('slRoot');
  cerrarVentana(r);
  SLM = null;
  document.body.style.overflow = '';
}
const slModeBox = (m, txt) =>
  `<div class="info sl-modes" style="margin-top:12px">${txt} <span class="row"><label class="sl-mode"><input type="radio" name="slmode" value="replace" ${m.mode !== 'add' ? 'checked' : ''}> Reemplazarlas</label><label class="sl-mode"><input type="radio" name="slmode" value="add" ${m.mode === 'add' ? 'checked' : ''}> Agregar al final</label></span></div>`;
async function slApply(sid, rows, mode) {
  const tgt = svcLookup(sid);
  if (!tgt) return false;
  const add = slRows(rows);
  if (!add.length) {
    toast('Ese setlist está vacío.');
    return false;
  }
  const next = mode === 'add' ? [...(tgt.setlist || []), ...add] : add;
  return !!(await save('services', { ...tgt, setlist: next }));
}
/* Traer: de la biblioteca o de otro culto */
function slRecall(sid) {
  SLM = { kind: 'recall', sid, q: '', mode: 'replace', tab: S.setlists.length ? 'saved' : 'svc' };
  slDrawRecall();
}
function slSvcSources(sid) {
  const from = addDays(TODAY, -120),
    to = addDays(TODAY, 45);
  return sortBy(
    S.services.filter(s => s.id !== sid && s.date >= from && s.date <= to && slClean(s.setlist).length),
    s => s.date + (s.time || ''),
  ).reverse();
}
function slDrawRecall(focusQ) {
  const m = SLM,
    tgt = svcLookup(m.sid);
  if (!tgt) return slClose();
  const q = norm(m.q || '');
  const has = (tgt.setlist || []).length;
  const match = (name, rows) =>
    !q ||
    norm(
      name +
        ' ' +
        slClean(rows)
          .map(r => r.song + ' ' + (r.artist || ''))
          .join(' '),
    ).includes(q);
  const saved = sortBy(
    S.setlists.filter(x => match(x.name || '', x.rows)),
    x => x.updatedAt || x.createdAt || '',
  ).reverse();
  const svcs = slSvcSources(m.sid).filter(s => match(s.title + ' ' + fDate(s.date, { day: 'numeric', month: 'long' }), s.setlist));
  const item = (attr, title, sub, rows) =>
    `<li><button class="sl-it" ${attr}><b>${esc(title)}</b><small>${esc(sub)}</small><span>${esc(slSongsTxt(rows))}</span></button></li>`;
  const list =
    m.tab === 'saved'
      ? saved.length
        ? `<ul class="sl-l">${saved.map(x => item(`data-slpick="set|${esc(x.id)}"`, x.name || 'Sin nombre', `${slClean(x.rows).length} canciones${x.notes ? ' · ' + x.notes : ''}`, x.rows)).join('')}</ul>`
        : `<p class="small">${q ? 'Ningún setlist guardado coincide.' : 'Todavía no hay setlists guardados. Arma uno en un culto y toca “Guardar setlist”.'}</p>`
      : svcs.length
        ? `<ul class="sl-l">${svcs.map(s => item(`data-slpick="svc|${esc(s.id)}"`, s.title, fDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' }) + (s.date >= TODAY ? ' · próximo' : ''), s.setlist)).join('')}</ul>`
        : `<p class="small">${q ? 'Ningún culto coincide.' : 'No hay otros cultos con canciones en los últimos 4 meses.'}</p>`;
  slOpen(`<div class="wz-h"><b id="sl-t">Traer setlist · ${esc(svcLabel(tgt))}</b><button class="wz-x" data-slx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><div class="seg" role="group" aria-label="De dónde" style="margin-bottom:12px"><button data-sltab="saved" aria-pressed="${m.tab === 'saved'}">Guardados (${S.setlists.length})</button><button data-sltab="svc" aria-pressed="${m.tab === 'svc'}">De otro culto</button></div>
    <input type="search" id="sl-q" class="wz-in" style="width:100%" placeholder="Buscar por nombre, culto o canción…" value="${esc(m.q || '')}" autocomplete="off">
    ${has ? slModeBox(m, `Este culto ya tiene ${has} ${has === 1 ? 'canción' : 'canciones'}.`) : ''}
    <div style="margin-top:12px">${list}</div></div>`);
  if (focusQ) {
    const qi = document.getElementById('sl-q');
    if (qi) {
      qi.focus();
      try {
        qi.setSelectionRange(qi.value.length, qi.value.length);
      } catch (_) {}
    }
  }
}
/* Copiar: de este culto (o de un setlist guardado) a varios cultos */
function slCopy(src) {
  const base = src.sid ? svcLookup(src.sid) : null;
  if (src.sid && !base) return;
  const rows = base ? base.setlist : (byId('setlists', src.setId) || {}).rows;
  if (!slClean(rows).length) {
    toast('No hay canciones para copiar.');
    return;
  }
  const wk = base ? weekOf(base.date) : weekOf(TODAY);
  const lo = wk < TODAY ? TODAY : wk,
    hi = addDays(wk, 27);
  const L = sortBy(
    svcsBetween(lo, hi).filter(x => x.id !== src.sid && !x.cancelled),
    x => x.date + (x.time || ''),
  );
  SLM = {
    kind: 'copy',
    src,
    ids: L.map(x => x.id),
    sel: new Set(base ? L.filter(x => x.date <= addDays(wk, 6) && !slClean(x.setlist).length).map(x => x.id) : []),
    mode: 'replace',
  };
  slDrawCopy();
}
function slSrcRows() {
  const s = SLM.src;
  return s.sid ? (svcLookup(s.sid) || {}).setlist : (byId('setlists', s.setId) || {}).rows;
}
function slSrcName() {
  const s = SLM.src;
  return s.sid ? svcLabel(svcLookup(s.sid)) : (byId('setlists', s.setId) || {}).name || 'el setlist';
}
function slGoLabel() {
  const n = SLM.sel.size;
  return n ? `Copiar a ${n} ${n === 1 ? 'culto' : 'cultos'}` : 'Elige uno o más cultos';
}
function slDrawCopy() {
  const m = SLM;
  const L = m.ids.map(svcLookup).filter(Boolean);
  let wk = '';
  const n = slClean(slSrcRows()).length;
  slOpen(`<div class="wz-h"><b id="sl-t">${m.src.sid ? 'Copiar setlist a otros cultos' : 'Usar setlist en…'}</b><button class="wz-x" data-slx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><p class="small" style="margin-top:0">Las ${n} canciones de <b>${esc(slSrcName())}</b>, con sus tonos, versiones y PDFs.</p>
    ${
      L.length
        ? `<ul class="sl-l sl-ck">${L.map(x => {
            const c = (x.setlist || []).length;
            const w = weekOf(x.date);
            let h = '';
            if (w !== wk) {
              wk = w;
              h = `<li class="sl-wk">Semana del ${esc(fDate(w, { day: 'numeric', month: 'long' }))}</li>`;
            }
            return (
              h +
              `<li><label class="sl-it sl-row"><input type="checkbox" data-slsel="${esc(x.id)}" ${m.sel.has(x.id) ? 'checked' : ''}><span><b>${esc(x.title)}</b><small>${esc(fDate(x.date, { weekday: 'long', day: 'numeric', month: 'short' }))} · ${esc(ampm(x.time))}${c ? ` · ya tiene ${c} ${c === 1 ? 'canción' : 'canciones'}` : ''}</small></span></label></li>`
            );
          }).join('')}</ul>`
        : '<p class="small">No hay cultos en las próximas 4 semanas.</p>'
    }
    ${L.some(x => (x.setlist || []).length) ? slModeBox(m, 'Si el culto ya tiene canciones:') : ''}</div>
    <div class="wz-f"><button class="btn ghost" data-slx>Cancelar</button><button class="btn primary" data-slgo ${m.sel.size ? '' : 'disabled'}>${slGoLabel()}</button></div>`);
}
/* Guardar en la biblioteca */
function slSave(sid) {
  const s = svcLookup(sid);
  if (!s) return;
  const rows = slClean(s.setlist);
  if (!rows.length) {
    toast('Este culto no tiene canciones todavía.');
    return;
  }
  const same = S.setlists.find(x => x.fromSvc === s.id);
  openForm({
    title: same ? 'Actualizar setlist' : 'Guardar setlist',
    saveLabel: same ? 'Actualizar' : 'Guardar',
    intro: `<div class="info gold"><b>${rows.length} ${rows.length === 1 ? 'canción' : 'canciones'}</b><span>${esc(slSongsTxt(rows, 30))}</span></div><p class="small" style="margin:0">Queda en Servicios → Setlists, listo para usarlo en cualquier culto.${same ? ' Ya guardaste este culto antes: se actualiza ese mismo setlist.' : ''}</p>`,
    fields: [
      {
        id: 'name',
        label: 'Nombre del setlist',
        required: true,
        value: same ? same.name : `${shortCulto(s.title)} · ${fDate(s.date, { day: 'numeric', month: 'short', year: 'numeric' })}`,
        ph: 'Ej. Santa Cena, Noche de adoración',
      },
      {
        id: 'notes',
        label: 'Notas (opcional)',
        type: 'textarea',
        value: same ? same.notes || '' : '',
        ph: 'Ej. Para cultos de Santa Cena',
      },
    ],
    onSave: async v => {
      const at = new Date().toISOString();
      const doc = {
        ...(same || {}),
        name: v.name,
        notes: v.notes || '',
        rows,
        fromSvc: s.id,
        fromDate: s.date,
        fromTitle: s.title,
        by: (same && same.by) || ME || '',
        createdAt: (same && same.createdAt) || at,
        updatedAt: at,
      };
      if (await save('setlists', doc)) toast(`Listo: “${v.name}” quedó en Servicios → Setlists.`);
    },
  });
}
function slEdit(id) {
  const x = byId('setlists', id);
  if (!x) return;
  const can = ADMIN() || !x.by || x.by === ME;
  openForm({
    title: 'Editar setlist',
    fields: [
      { id: 'name', label: 'Nombre del setlist', required: true, value: x.name || '' },
      { id: 'notes', label: 'Notas (opcional)', type: 'textarea', value: x.notes || '' },
    ],
    onSave: async v => {
      if (await save('setlists', { ...x, name: v.name, notes: v.notes || '', updatedAt: new Date().toISOString() }))
        toast('Listo: setlist actualizado.');
    },
    onDelete: can
      ? async () => {
          await remove('setlists', x.id);
          toast('Setlist borrado.');
        }
      : null,
    delLabel: 'Borrar setlist',
  });
}
async function slClick(e) {
  const b = e.target.closest('[data-slx],[data-sltab],[data-slpick],[data-slgo]');
  if (!b || !SLM) return;
  const d = b.dataset;
  if ('slx' in d) return slClose();
  if (d.sltab) {
    SLM.tab = d.sltab;
    return slDrawRecall();
  }
  if (d.slpick) {
    const [k, id] = d.slpick.split('|');
    const set = k === 'set' ? byId('setlists', id) : null;
    const sv = k === 'svc' ? svcLookup(id) : null;
    const rows = set ? set.rows : sv && sv.setlist;
    const name = set ? set.name : svcLabel(sv);
    const sid = SLM.sid,
      mode = (svcLookup(sid) || {}).setlist && (svcLookup(sid).setlist || []).length ? SLM.mode : 'replace';
    slClose();
    if (await slApply(sid, rows, mode)) {
      if (set) save('setlists', { ...set, uses: (Number(set.uses) || 0) + 1, lastUsed: TODAY });
      toast(`Listo: “${name}” ${mode === 'add' ? 'se agregó al final de' : 'quedó como setlist de'} este culto.`);
      render();
    }
    return;
  }
  if ('slgo' in d) {
    const m = SLM;
    const rows = slSrcRows();
    const ids = [...m.sel];
    if (!ids.length) return;
    b.disabled = true;
    b.textContent = 'Copiando…';
    let ok = 0;
    for (const id of ids) {
      if (await slApply(id, rows, m.mode)) ok++;
    }
    if (m.src.setId) {
      const set = byId('setlists', m.src.setId);
      if (set && ok) await save('setlists', { ...set, uses: (Number(set.uses) || 0) + ok, lastUsed: TODAY });
    }
    slClose();
    toast(ok ? `Listo: setlist copiado a ${ok} ${ok === 1 ? 'culto' : 'cultos'}.` : 'No se pudo copiar.');
    render();
  }
}
function slInput(e) {
  if (!SLM) return;
  const t = e.target;
  if (t.id === 'sl-q' && e.type === 'input') {
    SLM.q = t.value;
    return slDrawRecall(true);
  }
  if (t.name === 'slmode') {
    SLM.mode = t.value;
    return;
  }
  if (t.dataset && t.dataset.slsel && e.type === 'change') {
    if (t.checked) SLM.sel.add(t.dataset.slsel);
    else SLM.sel.delete(t.dataset.slsel);
    const g = document.querySelector('#slRoot [data-slgo]');
    if (g) {
      g.disabled = !SLM.sel.size;
      g.textContent = slGoLabel();
    }
  }
}
/* Servicios → Setlists */
function vSetlists(tabs) {
  const q = norm(ui.slQ || '');
  const L = sortBy(
    S.setlists.filter(
      x =>
        !q ||
        norm(
          (x.name || '') +
            ' ' +
            (x.notes || '') +
            ' ' +
            slClean(x.rows)
              .map(r => r.song + ' ' + (r.artist || ''))
              .join(' '),
        ).includes(q),
    ),
    x => x.updatedAt || x.createdAt || '',
  ).reverse();
  const card = x => {
    const R = slClean(x.rows);
    const who = x.by && byId('people', x.by) ? pName(x.by).split(/\s+/)[0] : '';
    return `<section class="panel slc"><div class="panel-h"><div style="min-width:0"><h2>${esc(x.name || 'Sin nombre')}</h2><div class="muted" style="font-size:.84rem">${R.length} ${R.length === 1 ? 'canción' : 'canciones'}${x.fromTitle ? ` · de ${esc(shortCulto(x.fromTitle))}${x.fromDate ? ' del ' + esc(fDate(x.fromDate, { day: 'numeric', month: 'short' })) : ''}` : ''}${who ? ' · guardado por ' + esc(who) : ''}${x.uses ? ` · usado ${x.uses} ${x.uses == 1 ? 'vez' : 'veces'}` : ''}</div>${x.notes ? `<p class="small" style="margin:6px 0 0">${esc(x.notes)}</p>` : ''}</div>
      <div class="row"><button class="btn sm primary" data-sluse="${esc(x.id)}">Usar en un culto</button><button class="icon-btn" data-sledit="${esc(x.id)}" aria-label="Editar ${esc(x.name || 'setlist')}">✎</button></div></div>
      <ol class="slc-l">${R.map(r => `<li><b>${esc(r.song)}</b>${r.artist ? `<span class="muted"> · ${esc(r.artist)}</span>` : ''}${r.key ? `<span class="key" style="margin:0 0 0 8px">${esc(r.key)}</span>` : ''}${r.voice ? `<span class="muted"> · ${esc(r.voice)}</span>` : ''}</li>`).join('')}</ol></section>`;
  };
  return `<div class="head"><div><h1>Setlists</h1><p>Listas de alabanzas guardadas para volver a usarlas en cualquier culto.</p></div><div class="row">${tabs}</div></div>
    ${S.setlists.length ? `<input type="search" id="slSearch" class="search" style="max-width:420px;margin-bottom:16px" placeholder="Buscar por nombre o canción…" value="${esc(ui.slQ || '')}" aria-label="Buscar setlists" autocomplete="off">` : ''}
    ${L.length ? `<div class="slgrid">${L.map(card).join('')}</div>` : `<section class="panel empty"><b>${q ? 'Ningún setlist coincide' : 'Todavía no hay setlists guardados'}</b>${q ? '' : 'Abre un culto → Editar culto → en Alabanzas toca “Guardar setlist”. También puedes traer la lista de otro culto con “Traer setlist”.'}</section>`}`;
}
function setActions(svc) {
  const n = (svc.setlist || []).length,
    prev = !n && prevSetOf(svc);
  return `${prev ? `<button class="btn sm ghost" data-sid="${svc.id}" data-act="repeatSet" title="Copiar la lista del ${esc(fDate(prev.date, { day: 'numeric', month: 'short' }))}">Repetir lista anterior</button>` : ''}${n ? `<button class="btn sm primary" data-sid="${svc.id}" data-act="toOrder" title="Poner estas canciones, en este orden, en el Orden del servicio">Pasar al orden →</button><button class="btn sm ghost" data-sid="${svc.id}" data-act="copySet">Copiar</button>` : ''}<button class="btn sm" data-sid="${svc.id}" data-act="pasteSet">Pegar lista</button><button class="btn sm" data-sid="${svc.id}" data-act="slRecall" title="Usar un setlist guardado o la lista de otro culto">Traer setlist</button>${n ? `<button class="btn sm" data-sid="${svc.id}" data-act="slSave" title="Guardar esta lista en Servicios → Setlists">Guardar setlist</button><button class="btn sm" data-sid="${svc.id}" data-act="slCopy" title="Poner esta misma lista en otros cultos">Copiar a otros cultos</button>` : ''}${n && arpaOk() ? `<button class="btn sm" data-sid="${svc.id}" data-act="toArpa" title="Descarga el set y Arpa lo carga solo, con el orden y los tonos">Cargar en Arpa</button>` : ''}${n ? `<button class="btn sm ghost clr" data-sid="${svc.id}" data-clear="setlist">Vaciar</button>` : ''}`;
}
function setlistPanel(s) {
  const rows = s.setlist || [];
  return `<section class="panel"><div class="panel-h"><div><h2>Alabanzas</h2><div class="muted" style="font-size:.82rem">${rows.length ? rows.length + (rows.length === 1 ? ' canción' : ' canciones') : 'Lista de canciones de este culto'}</div></div><div class="row">${setActions(s)}</div></div>
    ${setPdfBar(s)}${sheetTable(s)}${quickAdd(s)}${songDatalist()}</section>`;
}
/* PDFs de acordes por tono: song.pdfs=[{key,pdf}] (+ el pdf/pdfKey antiguo) */
function songPdfs(so) {
  return songVersions(so)
    .flatMap(v => v.pdfs.map(x => ({ ...x, verId: v.id, verLabel: v.label })))
    .sort(byKeyOrder);
}
function pdfForKey(so, key, verId) {
  const V = songVersions(so);
  if (!V.length) return null;
  const v = (verId && V.find(x => x.id === verId)) || V[0];
  const L = v.pdfs;
  key = normKey(key);
  if (!L.length) return null;
  return L.find(x => x.key === key) || L.find(x => !x.key) || (!key ? L[0] : null);
}
function withSongPdf(so, key, pdf, verId) {
  const k = normKey(key) || '';
  const V = songVersions(so);
  let i = verId ? V.findIndex(v => v.id === verId) : 0;
  if (!V.length) {
    V.push({ id: uid(), label: '', url: '', pdfs: [] });
    i = 0;
  }
  if (i < 0) i = 0;
  V[i] = { ...V[i], pdfs: [...V[i].pdfs.filter(x => x.key !== k), { key: k, pdf }] };
  return writeVers(so, V);
}
function fillFromRepertoire(r) {
  const so = S.songs.find(x => norm(x.title) === norm(r.song));
  if (so) {
    r.song = so.title;
    if (!r.artist) r.artist = so.author || '';
    const vv = rowVer(r, so);
    if (vv && !r.verId && songVersions(so).length > 1) r.verId = vv.id;
    if (!r.version && vv && vv.url) r.version = vv.url;
    if (!r.key) r.key = normKey(so.key);
    if (!r.voice && so.voice) r.voice = so.voice;
    if (!r.drive && isUrl(so.drive)) r.drive = so.drive;
    if (!r.cifra && isUrl(so.cifra)) r.cifra = so.cifra;
    if (!r.orig && so.orig) r.orig = normKey(so.orig);
    if (!r.pdf) {
      const m = pdfForKey(so, r.key, vv && vv.id);
      if (m) {
        r.pdf = m.pdf;
        r.pdfKey = m.key;
      }
    }
  }
  return r;
}
async function syncSong(r) {
  if (!r.song) return;
  const ex = S.songs.find(x => norm(x.title) === norm(r.song));
  if (!ex) {
    await save('songs', {
      title: r.song,
      author: r.artist || '',
      url: isUrl(r.version) ? r.version : '',
      key: r.key || '',
      voice: r.voice || '',
      drive: isUrl(r.drive) ? r.drive : '',
      cifra: isUrl(r.cifra) ? r.cifra : '',
      orig: normKey(r.orig),
    });
    return;
  }
  const patch = {};
  if (!ex.author && r.artist) patch.author = r.artist;
  if (!ex.url && isUrl(r.version)) patch.url = r.version;
  if (!ex.key && r.key) patch.key = r.key;
  if (!ex.voice && r.voice) patch.voice = r.voice;
  if (!ex.drive && isUrl(r.drive)) patch.drive = r.drive;
  if (!ex.cifra && isUrl(r.cifra)) patch.cifra = r.cifra;
  if (!ex.orig && normKey(r.orig)) patch.orig = normKey(r.orig);
  if (Object.keys(patch).length) await save('songs', { ...ex, ...patch });
}
async function setRows(svc, rows) {
  await save('services', { ...svc, setlist: rows });
  render();
}
async function updateRow(sid, id, f, v) {
  const svc = svcLookup(sid);
  if (!svc) return;
  const rows = (svc.setlist || []).map(r => (r.id === id ? { ...r, [f]: String(v).trim() } : r));
  const r = rows.find(x => x.id === id);
  if (!r) return;
  if (f === 'song') fillFromRepertoire(r);
  if (f === 'key') {
    r.key = normKey(r.key) || r.key;
    const so = S.songs.find(x => norm(x.title) === norm(r.song));
    const vv = so && rowVer(r, so);
    const m = so && pdfForKey(so, r.key, vv && vv.id);
    if (m) {
      r.pdf = m.pdf;
      r.pdfKey = m.key;
    } else if (r.pdf && normKey(r.pdfKey) && normKey(r.pdfKey) !== r.key) {
      r.pdf = null;
      r.pdfKey = '';
    }
  }
  if (f === 'verId') {
    const so = S.songs.find(x => norm(x.title) === norm(r.song));
    const vv = so && songVersions(so).find(x => x.id === r.verId);
    if (vv) {
      if (vv.url) r.version = vv.url;
      const m = pdfForKey(so, r.key, vv.id);
      if (m) {
        r.pdf = m.pdf;
        r.pdfKey = m.key;
      } else {
        r.pdf = null;
        r.pdfKey = '';
      }
    }
  }
  if ((f === 'version' || f === 'drive' || f === 'cifra') && r[f] && !isUrl(r[f]))
    toast('Ese texto no parece un link. Copia la dirección completa (empieza con https://).');
  await setRows(svc, rows);
  await syncSong(r);
}
function recentUse(svc, song) {
  const d = addDays(svc.date, -14);
  return S.services.find(
    x => x.id !== svc.id && x.date >= d && x.date < svc.date && (x.setlist || []).some(r => norm(r.song) === norm(song)),
  );
}
async function addQuick(sid, text) {
  const svc = svcLookup(sid);
  if (!svc || !text.trim()) return;
  let rows = /\s[-–—|]\s|\t|;/.test(text)
    ? parseSetlist(text)
    : [{ id: uid(), song: text.trim(), artist: '', version: '', key: '', voice: '' }];
  rows = rows.map(r => fillFromRepertoire({ drive: '', ...r }));
  if (!rows.length) return;
  ui.focusId = 'qa_' + sid;
  const used = recentUse(svc, rows[0].song);
  await setRows(svc, [...(svc.setlist || []), ...rows]);
  for (const r of rows) await syncSong(r);
  if (used) toast(`Aviso: “${rows[0].song}” ya se cantó el ${fDate(used.date, { day: 'numeric', month: 'short' })} en ${used.title}.`);
}
function lastPlanOf(s) {
  return (
    sortBy(
      S.services.filter(x => x.recurringId === s.recurringId && x.id !== s.id && (x.items || []).length),
      x => x.date,
    )
      .reverse()
      .find(x => x.date < s.date) || null
  );
}
function itemActs(s, i, idx) {
  return `<button class="icon-btn" data-mv="${idx}:-1" aria-label="Subir" ${idx === 0 ? 'disabled' : ''}>↑</button><button class="icon-btn" data-mv="${idx}:1" aria-label="Bajar" ${idx === (s.items || []).length - 1 ? 'disabled' : ''}>↓</button><button class="icon-btn" data-item="${i.id}" aria-label="Editar">✎</button>`;
}

const PCOL = ['#E85D04', '#2F6FB0', '#2D8A6E', '#8E4F92', '#B8342F', '#6E8A1F', '#C07A00', '#1C8FA8', '#7A5C3E', '#5A4FB5'];
const pColor = id => {
  const p = byId('people', id);
  const i = p && p.color != null && p.color !== '' ? Number(p.color) : (colorOf(id || '') * 7 + 3) % 10;
  return PCOL[i % 10];
};
const isVoice = a => a && a.personId && (a.teamId === 'voces' || /^(voz|voces|dirige|dirigir|l[ií]der)/i.test(a.position || ''));
const isLead = a => !!a && !a.always && /^(dirige|l[ií]der)/i.test(a.position || '');
const shortName = id => (pName(id) || '').split(/\s+/)[0];
function voicesOf(s) {
  return (s.assignments || [])
    .filter(isVoice)
    .filter(a => a.status !== 'declinado')
    .sort((a, b) => isLead(b) - isLead(a));
}
function voiceChips(s, hl) {
  const v = voicesOf(s);
  if (!v.length) return '';
  return `<span class="vox">${v.map(a => `<span class="vc ${hl && hl !== a.personId ? 'dim' : ''} ${isLead(a) ? 'lead' : ''}" title="${esc(pName(a.personId) + (isLead(a) ? ' · dirige' : ''))}"><i style="background:${pColor(a.personId)}"></i>${esc(shortName(a.personId))}${isLead(a) ? '<span class="spark" aria-label="dirige"></span>' : ''}</span>`).join('')}</span>`;
}
const shortCulto = t =>
  String(t || '')
    .replace(/^(Culto|Noche de|Noche)\s+/i, '')
    .replace(/ en Victoria$/, '');
function vRolVoces() {
  const m = ui.rolMonth || new Date(now.getFullYear(), now.getMonth(), 1),
    y = m.getFullYear(),
    mo = m.getMonth();
  const first = new Date(y, mo, 1),
    last = new Date(y, mo + 1, 0);
  const from = iso(first),
    to = iso(last);
  const svcs = sortBy(
    svcsBetween(from, to).filter(x => !x.cancelled),
    x => x.date + (x.time || ''),
  );
  const voiceIds = [
    ...new Set(
      S.services
        .flatMap(x => (x.assignments || []).filter(isVoice).map(a => a.personId))
        .concat(svcs.flatMap(x => voicesOf(x).map(a => a.personId))),
    ),
  ].filter(id => byId('people', id));
  const people = sortBy(
    voiceIds.map(id => byId('people', id)),
    p => p.name,
  );
  const hl = ui.rolPerson;
  const legend = `<div class="legend-v"><button class="vc ${!hl ? 'on' : ''}" data-rolp="">Todas las voces</button>${people.map(p => `<button class="vc ${hl === p.id ? 'on' : ''} ${hl && hl !== p.id ? 'dim' : ''}" data-rolp="${p.id}"><i style="background:${pColor(p.id)}"></i>${esc(p.name)}</button>`).join('')}</div>`;
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const days = [];
  for (let d = new Date(start); d <= last || d.getDay() !== 0; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const grid = `<section class="panel rolcal"><div class="rolgrid">${DOW.map(d => `<div class="dow">${d.slice(0, 3)}</div>`).join('')}${days
    .map(d => {
      const ds = iso(d),
        inM = d.getMonth() === mo;
      const its = svcs.filter(x => x.date === ds);
      return `<div class="rc ${inM ? '' : 'out'} ${ds === TODAY ? 'today' : ''}"><span class="n">${d.getDate()}</span>${inM ? its.map(x => `<button class="rs ${hl && !voicesOf(x).some(a => a.personId === hl) ? 'dim' : ''}" data-svc="${x.id}"><b>${esc(shortCulto(x.title))}</b><span class="t">${esc(ampm(x.time))}</span>${voiceChips(x, hl) || '<span class="none">Sin voces</span>'}</button>`).join('') : ''}</div>`;
    })
    .join('')}</div></section>`;
  const mine = hl ? svcs.filter(x => voicesOf(x).some(a => a.personId === hl)) : [];
  const agendaSrc = hl ? mine : svcs;
  const agenda = `<section class="panel rolagenda"><div class="panel-h"><h2>${hl ? 'Fechas de ' + esc(pName(hl)) : 'Todo el mes'}</h2><span class="muted">${agendaSrc.length} cultos</span></div>${
    agendaSrc.length
      ? `<ul class="list">${agendaSrc
          .map(x => {
            const me = hl && voicesOf(x).find(a => a.personId === hl);
            return `<li class="click" data-svc="${x.id}"><div class="datebox"><small>${esc(fDate(x.date, { weekday: 'short' }))}</small><b>${parse(x.date).getDate()}</b></div><span class="grow"><span class="trunc" style="display:block;font-weight:700">${esc(x.title)} <span class="muted" style="font-weight:500">· ${esc(ampm(x.time))}</span></span>${voiceChips(x, hl) || '<span class="muted" style="font-size:.84rem">Sin voces programadas</span>'}</span>${me && isLead(me) ? '<span class="pill st-confirmado">Te toca dirigir</span>' : ''}</li>`;
          })
          .join('')}</ul>`
      : '<div class="empty">Nada este mes.</div>'
  }</section>`;
  const title = first.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  return `<div class="rolbar"><div class="row"><button class="btn sm" data-rolm="-1" aria-label="Mes anterior">←</button><h2 class="rolt">${esc(title)}</h2><button class="btn sm" data-rolm="1" aria-label="Mes siguiente">→</button><button class="btn sm ghost" data-rolm="0">Hoy</button></div>
    <select class="inline rolsel" id="rolPerson" aria-label="Ver las fechas de una persona"><option value="">Ver fechas de…</option>${people.map(p => `<option value="${p.id}" ${hl === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    ${legend}${grid}${agenda}
    <p class="muted" style="font-size:.84rem;margin-top:14px">La estrella marca quién dirige. Para cambiar una voz en una fecha, toca el culto → Equipo. Para un rol nuevo (enero–junio), pásale el calendario a Claude y lo carga.</p>`;
}
function libSongs() {
  const map = new Map();
  const key = t => norm(t).replace(/\s+/g, ' ').trim();
  for (const so of S.songs) {
    if (!so.title) continue;
    map.set(map.has(key(so.title)) ? key(so.title) + '#' + so.id : key(so.title), {
      title: so.title,
      artist: so.author || '',
      key: normKey(so.key),
      url: (songVersions(so).find(v => v.url) || {}).url || '',
      vers: songVersions(so),
      pdf: null,
      pdfs: songPdfs(so),
      cifra: so.cifra || '',
      drive: so.drive || '',
      songId: so.id,
      uses: [...(Array.isArray(so.hist) ? so.hist : [])],
      keys: {},
    });
  }
  for (const sv of S.services) {
    for (const r of sv.setlist || []) {
      if (!r.song) continue;
      const k = key(r.song);
      let e = map.get(k);
      if (!e) {
        e = {
          title: r.song,
          artist: r.artist || '',
          key: normKey(r.key),
          url: '',
          pdf: null,
          pdfs: [],
          cifra: '',
          drive: '',
          songId: '',
          uses: [],
          keys: {},
        };
        map.set(k, e);
      }
      if (!e.artist && r.artist) e.artist = r.artist;
      if (!e.url && isUrl(r.version)) e.url = r.version;
      if (r.pdf && r.pdf.id) {
        e.pdfs = e.pdfs || [];
        const k = normKey(r.pdfKey || r.key) || '';
        if (!e.pdfs.some(x => x.key === k)) e.pdfs.push({ key: k, pdf: r.pdf });
      }
      if (!e.cifra && isUrl(r.cifra)) e.cifra = r.cifra;
      if (!e.drive && isUrl(r.drive)) e.drive = r.drive;
      e.uses.push(sv.date);
      const kk = normKey(r.key);
      if (kk) e.keys[kk] = (e.keys[kk] || 0) + 1;
    }
  }
  return [...map.values()].map(e => {
    const past = e.uses.filter(d => d <= TODAY).sort();
    const fut = e.uses.filter(d => d > TODAY).sort();
    const topKey = Object.entries(e.keys).sort((a, b) => b[1] - a[1])[0];
    return {
      ...e,
      pdfs: (e.pdfs || []).sort((x, y) => NOTAS.indexOf(x.key) - NOTAS.indexOf(y.key)),
      times: past.length,
      last: past[past.length - 1] || '',
      next: fut[0] || '',
      key: (topKey && topKey[0]) || e.key,
    };
  });
}
/* ---------- PDFs de antes de Google Drive: lista de los que faltan + subida en lote ---------- */
// Canciones con PDFs que solo existen en /_blob/ (sin un PDF de Drive en ese mismo tono y versión).
function lostPdfs() {
  const out = [];
  for (const so of S.songs) {
    if (!so.title) continue;
    for (const v of songVersions(so)) {
      const drv = new Set(v.pdfs.filter(x => isDriveAsset(x.pdf.id)).map(x => x.key));
      for (const x of v.pdfs) if (!isDriveAsset(x.pdf.id) && !drv.has(x.key)) out.push({ so, verId: v.id, verLabel: v.label, key: x.key });
    }
  }
  return out.sort((a, b) => a.so.title.localeCompare(b.so.title, 'es'));
}
function lostPanel() {
  if (!ASSETS) return '';
  const L = lostPdfs();
  if (!L.length) return '';
  const n = new Set(L.map(x => x.so.id)).size;
  return `<details class="info warn" style="margin:0 0 14px"><summary style="cursor:pointer"><b>${n} ${n === 1 ? 'canción tiene' : 'canciones tienen'} PDFs de antes de Google Drive</b> · ya no se pueden abrir; hay que volver a subirlos.</summary>
    <div class="row" style="margin:10px 0"><button class="btn primary sm" data-bulkpdf>Subir varios PDFs a la vez</button></div>
    <ul class="small" style="margin:0;padding-left:18px;columns:2;column-gap:24px">${L.map(x => `<li>${esc(x.so.title)}${x.verLabel ? ' · ' + esc(x.verLabel) : ''} — <b>${esc(x.key || 'sin tono')}</b></li>`).join('')}</ul></details>`;
}
// Adivina canción y tono a partir del nombre del archivo: "Eres Todo Poderoso - D.pdf", "eres_todo_poderoso (Tono D).pdf"…
function bulkGuess(name) {
  const base = String(name)
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_]+/g, ' ');
  let key = '';
  const toks = base.split(/[\s\-–—()[\],.]+/).filter(Boolean);
  for (let i = toks.length - 1; i >= 0; i--) {
    if (/^[A-G](#|b|♯|♭)?(m|min)?$/.test(toks[i])) {
      key = normKey(toks[i]);
      break;
    }
  }
  const nb =
    ' ' +
    norm(base)
      .replace(/[^a-z0-9ñ ]+/g, ' ')
      .replace(/\s+/g, ' ') +
    ' ';
  let best = null,
    bs = 0;
  for (const so of S.songs) {
    if (!so.title) continue;
    const t = norm(so.title)
      .replace(/[^a-z0-9ñ ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) continue;
    let sc = 0;
    if (nb.includes(' ' + t + ' ')) sc = 100 + t.length;
    else {
      const w = t.split(' ').filter(x => x.length > 2);
      if (w.length) {
        const hit = w.filter(x => nb.includes(' ' + x + ' ')).length;
        sc = hit / w.length >= 0.75 ? hit * 10 : 0;
      }
    }
    if (sc > bs) {
      bs = sc;
      best = so;
    }
  }
  if (best && !key) {
    const lost = lostPdfs().filter(x => x.so.id === best.id);
    key = lost.length === 1 ? lost[0].key : (lost[0] && lost[0].key) || normKey(best.key);
  }
  return { songId: best ? best.id : '', key };
}
let bulk = null;
function openBulkPdf() {
  bulk = { items: [], busy: false };
  let r = document.getElementById('bulkRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'bulkRoot';
    document.body.appendChild(r);
    r.addEventListener('click', e => {
      const b = e.target.closest('[data-bulkx],[data-bulkgo],[data-bulkrm]');
      if (!b || !bulk) return;
      if ('bulkx' in b.dataset) {
        if (bulk.busy) return;
        cerrarVentana(r);
        bulk = null;
        document.body.style.overflow = '';
        return render();
      }
      if ('bulkrm' in b.dataset) {
        bulk.items.splice(Number(b.dataset.bulkrm), 1);
        return bulkDraw();
      }
      if ('bulkgo' in b.dataset) return bulkRun();
    });
    r.addEventListener('change', e => {
      if (!bulk) return;
      const t = e.target;
      if (t.id === 'bulk-files') {
        for (const f of t.files) {
          const g = bulkGuess(f.name);
          bulk.items.push({ file: f, ...g, st: '' });
        }
        return bulkDraw();
      }
      const i = Number(t.dataset.i);
      if (!bulk.items[i]) return;
      if (t.dataset.f === 'song') {
        bulk.items[i].songId = t.value;
      } else if (t.dataset.f === 'key') bulk.items[i].key = t.value;
    });
  }
  document.body.style.overflow = 'hidden';
  bulkDraw();
}
function bulkDraw() {
  const r = document.getElementById('bulkRoot');
  if (!r || !bulk) return;
  const songs = sortBy(
    S.songs.filter(x => x.title),
    x => norm(x.title),
  );
  const ok = bulk.items.filter(x => x.songId && x.st !== 'ok').length;
  pintarVentana(
    r,
    `<div class="wz-scrim" data-bulkx></div><div class="wz" role="dialog" aria-modal="true" aria-labelledby="bulk-t" style="width:min(760px,calc(100vw - 24px))">
    <div class="wz-h"><b id="bulk-t">Subir PDFs en lote</b><button class="wz-x" data-bulkx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><p class="small" style="margin-top:0">Elige todos los PDFs (o fotos) de acordes de una vez. Arca los empareja con cada canción por el <b>nombre del archivo</b> (por ejemplo <i>Eres Todo Poderoso - D.pdf</i>). Revisa la canción y el tono antes de subir.</p>
      <label class="wz-up"><input type="file" id="bulk-files" accept="application/pdf,image/png,image/jpeg" multiple hidden>+ Elegir archivos</label>
      ${
        bulk.items.length
          ? `<table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:.9rem"><thead><tr style="text-align:left"><th style="padding:4px">Archivo</th><th style="padding:4px">Canción</th><th style="padding:4px">Tono</th><th></th></tr></thead><tbody>
        ${bulk.items
          .map(
            (
              x,
              i,
            ) => `<tr style="border-top:1px solid var(--line)"><td style="padding:4px;word-break:break-word">${esc(x.file.name)}${x.st === 'ok' ? ' <b style="color:var(--ok,green)">✓</b>' : x.st === 'err' ? ` <b style="color:#b00">✕ ${esc(x.err || '')}</b>` : x.st === 'up' ? ' <i>subiendo…</i>' : ''}</td>
          <td style="padding:4px"><select data-i="${i}" data-f="song" ${bulk.busy || x.st === 'ok' ? 'disabled' : ''} style="max-width:260px"><option value="">— No subir —</option>${songs.map(so => `<option value="${so.id}" ${so.id === x.songId ? 'selected' : ''}>${esc(so.title)}</option>`).join('')}</select></td>
          <td style="padding:4px"><select data-i="${i}" data-f="key" ${bulk.busy || x.st === 'ok' ? 'disabled' : ''}><option value="">?</option>${NOTAS.map(n => `<option ${n === x.key ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
          <td style="padding:4px">${bulk.busy || x.st === 'ok' ? '' : `<button class="linkb" data-bulkrm="${i}" aria-label="Quitar">✕</button>`}</td></tr>`,
          )
          .join('')}</tbody></table>`
          : ''
      }</div>
    <div class="wz-f"><button class="btn ghost" data-bulkx ${bulk.busy ? 'disabled' : ''}>Cerrar</button><button class="btn primary" data-bulkgo ${ok && !bulk.busy ? '' : 'disabled'}>${bulk.busy ? 'Subiendo…' : `Subir ${ok} archivo${ok === 1 ? '' : 's'}`}</button></div></div>`,
  );
}
async function bulkRun() {
  if (!bulk || bulk.busy) return;
  bulk.busy = true;
  bulkDraw();
  let n = 0;
  for (const x of bulk.items) {
    if (!x.songId || x.st === 'ok') continue;
    x.st = 'up';
    bulkDraw();
    try {
      const so = byId('songs', x.songId);
      if (!so) throw new Error('canción no encontrada');
      const type = x.file.type || (/\.pdf$/i.test(x.file.name) ? 'application/pdf' : 'image/jpeg');
      const res = await ASSETS.upload(x.file, { type });
      const pdf = { id: res.id, type, name: x.file.name };
      const lost = lostPdfs().find(l => l.so.id === so.id && l.key === (x.key || ''));
      if (!(await save('songs', withSongPdf(byId('songs', so.id), x.key, pdf, lost && lost.verId)))) throw new Error('no se guardó');
      x.st = 'ok';
      n++;
    } catch (e) {
      x.st = 'err';
      x.err = e.code === 'too_large' ? 'pesa más de 4 MB' : e.message || 'error';
    }
    bulkDraw();
  }
  bulk.busy = false;
  bulkDraw();
  toast(`Listo: ${n} PDF(s) subidos a Google Drive.`);
}
function vAlabanzas() {
  const q = norm(ui.libQ || '');
  const sort = ui.libSort || 'az';
  let list = libSongs().filter(e => !q || norm(e.title + ' ' + e.artist).includes(q));
  list =
    sort === 'usadas'
      ? list.sort((a, b) => b.times - a.times || a.title.localeCompare(b.title))
      : sort === 'recientes'
        ? list.sort((a, b) => String(b.last).localeCompare(String(a.last)) || a.title.localeCompare(b.title))
        : list.sort((a, b) => a.title.localeCompare(b.title, 'es'));
  const row = e => `<li class="lsong">
    <div class="lmain">${e.key ? `<span class="bigkey sm" aria-label="Nota ${esc(e.key)}">${esc(e.key)}</span>` : '<span class="bigkey sm none" title="Tono pendiente" aria-label="Tono pendiente">?</span>'}
      <span class="lt"><b>${esc(e.title)}</b>${e.artist ? `<small>${esc(e.artist)}</small>` : ''}${sparks(e.times)}<small class="lmeta">${e.times ? `Cantada ${e.times} ${e.times === 1 ? 'vez' : 'veces'} · última el ${esc(fDate(e.last, { day: 'numeric', month: 'short' }))}` : 'Aún no se ha cantado'}${e.next ? ` · <b class="lnext">próxima: ${esc(fDate(e.next, { day: 'numeric', month: 'short' }))}</b>` : ''}</small></span></div>
    <div class="lbtns">${(e.vers || []).length > 1 ? `<div class="lvers">${e.vers.map(v => `<div class="lver"><b>${esc(verTitle(v))}</b>${v.url ? `<a class="tb sm ${isAudio(v.url) ? 'aud' : ''}" href="${esc(v.url)}" target="_blank" rel="noopener" aria-label="Escuchar ${esc(e.title)} · ${esc(verTitle(v))}">▶</a>` : ''}${v.pdfs.map(x => `<a class="tb sm pdf lk" href="${assetUrl(x.pdf.id)}" data-title="${esc(e.title)} · ${esc(verTitle(v))} · ${esc(x.key || '')}" aria-label="Acordes de ${esc(e.title)}, ${esc(verTitle(v))}, en ${esc(x.key || 'tono sin marcar')}">${esc(x.key || '?')}</a>`).join('')}</div>`).join('')}</div>` : isUrl(e.url) ? `<a class="tb sm ${isAudio(e.url) ? 'aud' : ''}" href="${esc(e.url)}" target="_blank" rel="noopener" aria-label="Escuchar ${esc(e.title)}">Escuchar${(e.vers || [])[0] && e.vers[0].label ? ' · ' + esc(e.vers[0].label) : ''}</a>` : ''}${(e.vers || []).length > 1 ? '' : (e.pdfs || []).length ? (e.pdfs.length === 1 ? `<a class="tb sm pdf" href="${assetUrl(e.pdfs[0].pdf.id)}" data-title="${esc(e.title)}${e.pdfs[0].key ? ' · ' + esc(e.pdfs[0].key) : ''}" aria-label="Ver acordes de ${esc(e.title)}">Acordes${e.pdfs[0].key && e.pdfs[0].key !== e.key ? ' ' + esc(e.pdfs[0].key) : ''}</a>` : `<span class="lkeys" role="group" aria-label="Acordes por tono"><span class="lk-l">Acordes</span>${e.pdfs.map(x => `<a class="tb sm pdf lk" href="${assetUrl(x.pdf.id)}" data-title="${esc(e.title)} · ${esc(x.key || '')}" aria-label="Acordes de ${esc(e.title)} en ${esc(x.key || 'tono sin marcar')}">${esc(x.key || '?')}</a>`).join('')}</span>`) : isUrl(e.drive) ? `<a class="tb sm pdf" href="${esc(e.drive)}" target="_blank" rel="noopener">Acordes</a>` : isUrl(e.cifra) ? `<a class="tb sm" href="${esc(e.cifra)}" target="_blank" rel="noopener">${chordSite(e.cifra)}</a>` : ''}${e.songId ? `<button class="icon-btn" data-song="${e.songId}" aria-label="Editar ${esc(e.title)}" title="Editar">✎</button>` : ''}</div></li>`;
  let body = '';
  if (!list.length)
    body = `<section class="panel empty">${q ? `Ninguna alabanza coincide con “${esc(ui.libQ)}”.` : '<b>La biblioteca está vacía</b>Las canciones aparecen aquí cuando se agregan a un culto.'}</section>`;
  else if (sort === 'az') {
    let L = '';
    const parts = [];
    for (const e of list) {
      const l = norm(e.title)
        .charAt(0)
        .toUpperCase()
        .replace(/[^A-Z0-9]/, '#');
      if (l !== L) {
        L = l;
        parts.push(`${parts.length ? '</ul>' : ''}<h2 class="lletter">${esc(l)}</h2><ul class="llist">`);
      }
      parts.push(row(e));
    }
    body = parts.join('') + '</ul>';
  } else body = `<ul class="llist">${list.map(row).join('')}</ul>`;
  return `<div class="head"><div><h1>Alabanzas</h1><p>La biblioteca de Philly · ${libSongs().length} canciones.</p></div><button class="btn primary" data-act="newSong">Agregar canción</button></div>
    ${lostPanel()}<div class="lbar"><input type="search" id="libSearch" placeholder="Buscar por canción o artista…" value="${esc(ui.libQ || '')}" aria-label="Buscar alabanzas" autocomplete="off">
    <div class="seg" role="group" aria-label="Ordenar"><button data-libsort="az" aria-pressed="${sort === 'az'}">A–Z</button><button data-libsort="usadas" aria-pressed="${sort === 'usadas'}">Más cantadas</button><button data-libsort="recientes" aria-pressed="${sort === 'recientes'}">Recientes</button></div></div>
    ${body}
    <p class="muted" style="font-size:.84rem;margin-top:18px">Las listas de cada culto se arman en Servicios → el culto → Editar culto.</p>`;
}
