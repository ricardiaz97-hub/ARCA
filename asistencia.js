/* ===== Asistencia a cultos (Philly y JEV+, cada espacio la suya) =====
   Colección 'asistencia' en arca_records. Un registro por persona y culto (id = <culto>~<persona>) para que
   dos personas marcando al mismo tiempo no se pisen: {culto, date, time, title, pid, as:'servir'|'escuchar', at, by}.
   No tiene que ver con los turnos: cualquiera marca “Sí llegué” y si llegó a servir o a escuchar.
   Se puede marcar el día del culto y el día siguiente. Los líderes ven la asistencia de todos y marcan por otros.
   Cultos: en Philly, los servicios (incluidos los que se repiten); en JEV+, las actividades de tipo Culto. */
const AS_COL = 'asistencia';
const AS_AS = [
  ['servir', 'Llegué a servir', '🙌'],
  ['escuchar', 'Llegué a escuchar', '🙏'],
];
const AS_LBL = { servir: 'A servir', escuchar: 'A escuchar' };
const asAll = () => S[AS_COL] || [];
const asLead = () => !!ME && (ADMIN() || MANAGERS.includes(ME));
const asId = (c, pid) => c + '~' + pid;
const asMine = (c, pid = ME) => (pid ? byId(AS_COL, asId(c, pid)) : null);
const asOf = c => asAll().filter(x => x.culto === c && byId('people', x.pid));
/* Cultos de un rango de fechas (de más reciente a más antiguo) */
function asCultos(from, to) {
  let L = [];
  if (SPACE === 'philly') {
    try {
      const g = new Set();
      L = svcsBetween(from, to)
        .filter(s => !s.cancelled)
        .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
        /* Los números de un mismo evento (como la vigilia) cuentan como un solo culto */
        .filter(s => !s.grupo || (!g.has(s.grupo) && g.add(s.grupo)))
        .map(s =>
          s.grupo
            ? { id: s.grupo, date: s.date, time: s.time || '', title: String(s.title || 'Culto').split(' · ')[0] }
            : { id: s.id, date: s.date, time: s.time || '', title: s.title || 'Culto' },
        );
    } catch (_) {}
  } else
    L = (S.jevacts || [])
      .filter(a => a.date >= from && a.date <= to && (a.kind || 'culto') === 'culto')
      .map(a => ({ id: a.id, date: a.date, time: a.time || '', title: a.title || 'Culto' }));
  /* Cultos que ya no están en el calendario pero sí tienen asistencia */
  const have = new Set(L.map(x => x.id));
  for (const r of asAll())
    if (r.date >= from && r.date <= to && !have.has(r.culto)) {
      have.add(r.culto);
      L.push({ id: r.culto, date: r.date, time: r.time || '', title: r.title || 'Culto' });
    }
  return L.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}
const asOpen = () => asCultos(addDays(TODAY, -1), TODAY);
const asTime = t => {
  try {
    return t ? ampm(t) : '';
  } catch (_) {
    return t || '';
  }
};
async function asMark(c, as, pid = ME) {
  const cur = asMine(c.id, pid);
  const ok = await save(AS_COL, {
    ...(cur || {}),
    id: asId(c.id, pid),
    culto: c.id,
    date: c.date,
    time: c.time,
    title: c.title,
    pid,
    as,
    at: new Date().toISOString(),
    by: ME,
  });
  render();
  return ok;
}

/* ---------- Tarjeta en Tú ---------- */
function asBanner() {
  if (!ME || !byId('people', ME)) return '';
  const open = asOpen();
  const month = asAll().filter(x => x.pid === ME && x.date.slice(0, 7) === TODAY.slice(0, 7)).length;
  const link = `<p class="small" style="margin:8px 0 0"><button class="linkb" data-go="asistencia">${asLead() ? 'Ver asistencia de todos' : 'Ver mi asistencia'}</button>${month ? ` · Este mes llegaste a ${month} culto${month === 1 ? '' : 's'}` : ''}</p>`;
  if (!open.length)
    return asLead()
      ? `<section class="tcard as-card"><span class="cu-tag">Asistencia</span><p class="small" style="margin:4px 0 0">Hoy no hay culto. El día del culto aquí cada quien marca que llegó.</p>${link}</section>`
      : '';
  return `<section class="tcard as-card"><span class="cu-tag">Asistencia</span>${open
    .map(c => {
      const m = asMine(c.id);
      const when = c.date === TODAY ? 'hoy' : 'ayer';
      return `<div class="as-c"><h2 class="th2">¿Llegaste al culto de ${when}?</h2><p class="small muted" style="margin:0 0 8px">${esc(c.title)}${c.time ? ' · ' + esc(asTime(c.time)) : ''}</p>
      <div class="as-btns" role="group" aria-label="Tu asistencia">${AS_AS.map(([k, l, ic]) => `<button class="as-b${m && m.as === k ? ' on' : ''}" data-asx="mark" data-c="${esc(c.id)}" data-k="${k}" aria-pressed="${!!(m && m.as === k)}"><span aria-hidden="true">${ic}</span>${m && m.as === k ? '✓ ' : ''}${esc(l)}</button>`).join('')}</div>
      ${m ? `<p class="small" style="margin:6px 0 0"><span class="cu-pos">¡Gracias por llegar!</span> <button class="linkb small" data-asx="unmark" data-c="${esc(c.id)}">No llegué, quitar</button></p>` : ''}</div>`;
    })
    .join('')}${link}</section>`;
}

/* ---------- Página ---------- */
function vAsistencia() {
  const back = `<button class="linkb evback" data-go="turno">‹ Volver a Tú</button>`;
  const lead = asLead(),
    n = ui.asN || 8;
  const cultos = asCultos(addDays(TODAY, -400), TODAY).slice(0, lead ? n : 40);
  const head = `${back}<div class="head"><div><span class="gr" aria-hidden="true">ΣΥΝΑΞΙΣ</span><h1>Asistencia</h1><p>${lead ? 'Quién llegó a cada culto, a servir o a escuchar.' : 'Los cultos a los que has llegado.'}</p></div></div>`;
  if (!lead) {
    const mine = asAll()
      .filter(x => x.pid === ME)
      .sort((a, b) => b.date.localeCompare(a.date));
    const k = asCultos(addDays(TODAY, -60), TODAY).length,
      k2 = mine.filter(x => x.date >= addDays(TODAY, -60)).length;
    return (
      head +
      `<div class="cu-stats" style="grid-template-columns:repeat(3,1fr)"><div class="hi"><span>Últimos 2 meses</span><b>${k2}${k ? ' de ' + k : ''}</b></div><div class="in"><span>A servir</span><b>${mine.filter(x => x.as === 'servir').length}</b></div><div><span>A escuchar</span><b>${mine.filter(x => x.as === 'escuchar').length}</b></div></div>
      <section class="panel"><div class="panel-h"><h2>Mis cultos</h2></div>${
        mine.length
          ? `<ul class="list">${mine
              .slice(0, 40)
              .map(
                x =>
                  `<li><span class="mono">${esc(fDate(x.date, { day: 'numeric', month: 'short' }))}</span><span class="grow trunc">${esc(x.title || 'Culto')}</span><span class="as-pill ${x.as}">${esc(AS_LBL[x.as] || '')}</span></li>`,
              )
              .join('')}</ul>`
          : '<div class="empty" style="padding:18px"><p class="muted" style="margin:0">Todavía no has marcado ningún culto. El día del culto, márcalo en Tú.</p></div>'
      }</section>`
    );
  }
  const people = sortBy(
    S.people.filter(p => p.status !== 'inactivo'),
    p => p.name,
  );
  const avg = cultos.length ? Math.round(cultos.reduce((t, c) => t + asOf(c.id).length, 0) / cultos.length) : 0;
  const per = `<div class="cu-per"><div class="seg" role="group" aria-label="Cuántos cultos">${[4, 8, 12, 26].map(k => `<button data-asx="n" data-k="${k}" aria-pressed="${n === k}">${k}</button>`).join('')}</div><span class="small muted">Últimos ${n} cultos · promedio ${avg} por culto</span></div>`;
  const list = cultos.length
    ? cultos
        .map((c, i) => {
          const R = asOf(c.id),
            sv = R.filter(x => x.as === 'servir'),
            es = R.filter(x => x.as === 'escuchar');
          const miss = people.filter(p => !R.some(x => x.pid === p.id));
          return `<details class="panel as-cul" ${i === 0 ? 'open' : ''}><summary class="panel-h"><h2><span class="mono">${esc(fDate(c.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span> ${esc(c.title)}</h2><span class="as-nums"><b>${R.length}</b> llegaron · ${sv.length} a servir · ${es.length} a escuchar</span></summary><div class="panel-b">
      ${[
        [sv, 'A servir'],
        [es, 'A escuchar'],
      ]
        .map(
          ([L, t]) =>
            `<h3 class="cu-h3">${t} <span class="muted">${L.length}</span></h3>${
              L.length
                ? `<p class="as-names">${sortBy(L, x => pName(x.pid))
                    .map(
                      x =>
                        `<span class="as-n">${esc(pName(x.pid))}<button class="linkb" data-asx="del" data-id="${esc(x.id)}" aria-label="Quitar a ${esc(pName(x.pid))}">✕</button></span>`,
                    )
                    .join('')}</p>`
                : '<p class="small muted">Nadie.</p>'
            }`,
        )
        .join('')}
      ${miss.length ? `<h3 class="cu-h3">No marcaron <span class="muted">${miss.length}</span></h3><p class="small muted">${miss.map(p => esc(p.name.split(/\s+/)[0])).join(', ')}</p>` : ''}
      <div class="row cu-tools"><button class="btn sm" data-asx="for" data-c="${esc(c.id)}">Marcar por alguien</button><button class="btn ghost sm" data-asx="copy" data-c="${esc(c.id)}">Copiar para WhatsApp</button></div></div></details>`;
        })
        .join('')
    : `<section class="panel empty"><b>Todavía no hay cultos</b><p class="muted">Cuando haya cultos en el calendario, aquí verás quién llegó.</p></section>`;
  /* Constancia por persona en esos cultos */
  const ids = new Set(cultos.map(c => c.id));
  const rank = people
    .map(p => {
      const R = asAll().filter(x => x.pid === p.id && ids.has(x.culto));
      return { p, n: R.length, sv: R.filter(x => x.as === 'servir').length };
    })
    .sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));
  const rankCard = cultos.length
    ? `<section class="panel"><div class="panel-h"><h2>Constancia</h2><span class="small muted">${cultos.length === 1 ? 'en el último culto' : 'en los últimos ' + cultos.length + ' cultos'}</span></div><div class="panel-b"><ul class="cu-fl">${rank.map(x => `<li><span class="grow">${esc(x.p.name)}</span><span class="small muted">${x.sv ? x.sv + ' a servir' : ''}</span><span class="as-meter" style="--w:${Math.round((x.n / cultos.length) * 100)}%" aria-hidden="true"><i></i></span><b class="cu-amt">${x.n}/${cultos.length}</b></li>`).join('')}</ul></div></section>`
    : '';
  return head + per + `<div class="grid2"><div class="stack">${list}</div><div class="stack">${rankCard}</div></div>`;
}
function asFindCulto(id) {
  return asCultos(addDays(TODAY, -400), addDays(TODAY, 1)).find(c => c.id === id) || null;
}
function asText(c) {
  const R = asOf(c.id);
  const g = k =>
    sortBy(
      R.filter(x => x.as === k),
      x => pName(x.pid),
    )
      .map(x => '• ' + pName(x.pid))
      .join('\n');
  return `✅ Asistencia · ${c.title}\n${fDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' })}\n\nLlegaron: ${R.length}\n\n🙌 A servir (${R.filter(x => x.as === 'servir').length}):\n${g('servir') || '—'}\n\n🙏 A escuchar (${R.filter(x => x.as === 'escuchar').length}):\n${g('escuchar') || '—'}`;
}

document.addEventListener('click', async e => {
  const t = e.target.closest && e.target.closest('[data-asx]');
  if (!t || t.closest('#drawerRoot')) return;
  const d = t.dataset;
  if (d.asx === 'n') {
    ui.asN = Number(d.k) || 8;
    return render();
  }
  if (!ME) return toast('Elige tu nombre en Tú para marcar.');
  if (d.asx === 'mark') {
    const c = asOpen().find(x => x.id === d.c);
    if (!c) return toast('Ya pasó el tiempo para marcar ese culto.');
    const m = asMine(c.id);
    if (m && m.as === d.k) return;
    const ok = await asMark(c, d.k);
    if (ok && !m) {
      toast('¡Gracias por llegar! 🙌');
      try {
        estBurst();
      } catch (_) {}
    }
    return;
  }
  if (d.asx === 'unmark') {
    const ok = await remove(AS_COL, asId(d.c, ME));
    if (ok) toast('Listo, lo quitamos.');
    return render();
  }
  if (!asLead()) return;
  if (d.asx === 'del') {
    if (!t.dataset.arm) {
      t.dataset.arm = 1;
      t.textContent = '¿Quitar?';
      return;
    }
    await remove(AS_COL, d.id);
    return render();
  }
  const c = asFindCulto(d.c);
  if (!c) return;
  if (d.asx === 'copy') {
    const txt = asText(c);
    try {
      await navigator.clipboard.writeText(txt);
      toast('Copiado. Pégalo en WhatsApp.');
    } catch (_) {
      openForm({
        title: 'Asistencia',
        saveLabel: 'Listo',
        fields: [{ id: 't', label: 'Copia este texto', type: 'textarea', value: txt }],
        onSave: () => {},
      });
    }
    return;
  }
  if (d.asx === 'for') {
    const R = asOf(c.id);
    openForm({
      title: 'Marcar asistencia',
      saveLabel: 'Guardar',
      intro: `<div class="info"><span>${esc(c.title)} · ${esc(fDate(c.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></div>`,
      fields: [
        { id: 'as', label: 'Llegaron', type: 'select', value: 'escuchar', options: AS_AS.map(([k, l]) => [k, l.replace('Llegué', '')]) },
        {
          id: 'ids',
          label: '¿Quiénes?',
          type: 'multi',
          value: [],
          options: sortBy(
            S.people.filter(p => p.status !== 'inactivo' && !R.some(x => x.pid === p.id)),
            p => p.name,
          ).map(p => [p.id, p.name]),
          none: 'Ya marcaron todos.',
        },
      ],
      onSave: async v => {
        let n = 0;
        for (const pid of v.ids) {
          const ok = await save(AS_COL, {
            id: asId(c.id, pid),
            culto: c.id,
            date: c.date,
            time: c.time,
            title: c.title,
            pid,
            as: v.as,
            at: new Date().toISOString(),
            by: ME,
          });
          if (ok) n++;
        }
        if (n) toast(`Listo: ${n} marcado${n === 1 ? '' : 's'}.`);
      },
    });
  }
});
