/* Arca · Hoja de formularios y editores (personas, equipos, servicios, eventos, proyectos, tareas) y “Programar voluntario”. */
/* ---------- drawer / forms ---------- */
let drawerOpen = false;
function closeDrawer() {
  const r = $('#drawerRoot');
  if (!drawerOpen) return;
  drawerOpen = false;
  /* El foco vuelve a donde estaba antes de abrir la hoja */
  if (closeDrawer.de?.isConnected && r.contains(document.activeElement)) closeDrawer.de.focus({ preventScroll: true });
  r.classList.add('closing');
  clearTimeout(closeDrawer.t);
  closeDrawer.t = setTimeout(() => {
    if (!drawerOpen) {
      r.innerHTML = '';
      r.classList.remove('closing');
    }
  }, 200);
}
function fieldHtml(f) {
  const id = 'f_' + f.id,
    v = f.value ?? '';
  const lab = `<label for="${id}">${esc(f.label)}</label>`;
  if (f.type === 'textarea')
    return `<div class="field">${lab}<textarea id="${id}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea></div>`;
  if (f.type === 'select')
    return `<div class="field">${lab}<select id="${id}">${f.options.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
  if (f.type === 'multi')
    return `<div class="field"><span class="lbl">${esc(f.label)}</span><div class="checks">${f.options.length ? f.options.map(o => `<label><input type="checkbox" name="${id}" value="${esc(o[0])}" ${(v || []).includes(o[0]) ? 'checked' : ''}> ${esc(o[1])}</label>`).join('') : `<span class="muted">${esc(f.none || 'Nada para elegir todavía.')}</span>`}</div></div>`;
  if (f.type === 'color')
    return `<div class="field"><span class="lbl">${esc(f.label)}</span><div class="swatches">${[0, 1, 2, 3, 4, 5].map(i => `<label title="Color ${i + 1}"><input type="radio" name="${id}" value="${i}" ${Number(v) === i ? 'checked' : ''}><span class="bg${i}"></span></label>`).join('')}</div></div>`;
  if (f.type === 'pair') return `<div class="field2">${f.fields.map(fieldHtml).join('')}</div>`;
  if (f.type === 'html') return f.html;
  const list = f.list ? ` list="${id}_l"` : '';
  const dl = f.list ? `<datalist id="${id}_l">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
  if (f.type === 'password')
    return `<div class="field">${lab}<span class="pwbox"><input id="${id}" type="password" value="${esc(v)}" placeholder="${esc(f.ph || '')}" autocomplete="new-password"${f.required ? ' required' : ''}><button type="button" class="pweye" data-pwshow aria-label="Mostrar contraseña" aria-pressed="false">Ver</button></span></div>`;
  return `<div class="field">${lab}<input id="${id}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.ph || '')}"${list}${f.required ? ' required' : ''}${f.min != null ? ` min="${f.min}"` : ''}>${dl}</div>`;
}
function flat(fields) {
  return fields.flatMap(f => (f.type === 'pair' ? f.fields : [f])).filter(f => f.type !== 'html');
}
function openForm({ title, fields, onSave, onDelete, saveLabel = 'Guardar', intro = '', delLabel = 'Eliminar' }) {
  if (!drawerOpen) closeDrawer.de = document.activeElement;
  drawerOpen = true;
  clearTimeout(closeDrawer.t);
  $('#drawerRoot').classList.remove('closing');
  $('#drawerRoot').innerHTML = `<div class="scrim" data-close></div>
  <form class="drawer" role="dialog" aria-modal="true" aria-label="${esc(title)}" id="drawerForm" novalidate>
    <div class="grab" aria-hidden="true"></div><div class="drawer-h"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Cerrar">✕</button></div>
    <div class="drawer-b">${intro}${fields.map(fieldHtml).join('')}</div>
    <div class="drawer-f">${onDelete ? '<button type="button" class="btn danger" id="delBtn">' + esc(delLabel) + '</button>' : ''}<span class="sp"></span><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" type="submit">${esc(saveLabel)}</button></div>
  </form>`;
  const form = $('#drawerForm');
  form.querySelectorAll('[data-close]').forEach(b => (b.onclick = closeDrawer));
  $('#drawerRoot .scrim').onclick = closeDrawer;
  const first = form.querySelector('input:not([type=checkbox]):not([type=radio]),textarea,select');
  if (first && matchMedia('(hover:hover) and (pointer:fine)').matches) first.focus();
  if (onDelete) {
    const d = $('#delBtn');
    d.onclick = async () => {
      if (d.dataset.arm) {
        closeDrawer();
        await onDelete();
        render();
      } else {
        d.dataset.arm = 1;
        d.textContent = 'Toca otra vez para ' + delLabel.toLowerCase();
        d.classList.add('primary');
      }
    };
  }
  form.onsubmit = async e => {
    e.preventDefault();
    const out = {};
    for (const f of flat(fields)) {
      const id = 'f_' + f.id;
      if (f.type === 'multi') out[f.id] = [...form.querySelectorAll(`input[name="${id}"]:checked`)].map(x => x.value);
      else if (f.type === 'color') {
        const c = form.querySelector(`input[name="${id}"]:checked`);
        out[f.id] = c ? Number(c.value) : 0;
      } else if (f.type === 'number') {
        const v = form.querySelector('#' + id).value;
        out[f.id] = v === '' ? '' : Number(v);
      } else out[f.id] = form.querySelector('#' + id).value.trim();
    }
    const req = flat(fields).find(f => f.required && !out[f.id]);
    if (req) {
      toast(`Escribe ${req.label.toLowerCase()} para guardar.`);
      form.querySelector('#f_' + req.id)?.focus();
      return;
    }
    closeDrawer();
    await onSave(out);
    render();
  };
}
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    pal ? closePalette() : openPalette();
    return;
  }
  if (e.key === 'Escape') {
    if (pal) closePalette();
    else if (drawerOpen) closeDrawer();
  }
});

const peopleOpts = (blank = 'Sin asignar') => [['', blank], ...sortBy(S.people, p => p.name).map(p => [p.id, p.name])];
const teamOpts = () => sortBy(S.teams, t => t.name).map(t => [t.id, t.name]);
const projOpts = () => [['', 'Sin proyecto'], ...sortBy(S.projects, p => p.name).map(p => [p.id, p.name])];
const svcOpts = () => [['', 'Ninguno'], ...upcomingSvcs().map(s => [s.id, fDate(s.date) + ' · ' + s.title])];

/* ---------- editors ---------- */
const TITLES = [
  'Pastor',
  'Pastora',
  'Anciano',
  'Anciana',
  'Líder',
  'Sub líder',
  'Director(a) musical',
  'Cantante',
  'Baterista',
  'Bajista',
  'Guitarrista',
  'Tecladista',
  'Pianista',
  'Sonido',
  'Multimedia',
];
const allTitles = () => [...new Set([...TITLES, ...S.people.flatMap(p => p.titles || [])])];
function squarePng(file, size) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const m = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
      URL.revokeObjectURL(url);
      c.toBlob(b => (b ? res(b) : rej({ code: 'invalid_request' })), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej({ code: 'unsupported_type' });
    };
    img.src = url;
  });
}
function editPerson(p = {}) {
  const upcoming = [];
  upcomingSvcs().forEach(s => (s.assignments || []).filter(a => a.personId === p.id).forEach(a => upcoming.push({ s, a })));
  const tasks = S.tasks.filter(t => hasP(t, p.id) && t.status !== 'done');
  const intro = p.id
    ? `<div class="info"><div class="eyebrow">Próximas asignaciones</div>${
        upcoming.length
          ? upcoming
              .slice(0, 5)
              .map(
                ({ s, a }) =>
                  `<div class="row"><span class="mono">${esc(fDate(s.date))}</span> ${esc(a.position)} · ${esc(s.title)} <span class="pill st-${a.status}">${a.status}</span></div>`,
              )
              .join('') + (upcoming.length > 5 ? `<span class="muted">y ${upcoming.length - 5} más</span>` : '')
          : '<span class="muted">Ninguna por ahora.</span>'
      }
    <div class="eyebrow" style="margin-top:6px">Tareas abiertas</div>${tasks.length ? tasks.map(t => `<div>${esc(t.title)} <span class="muted">${t.due ? '· ' + esc(fDate(t.due)) : ''}</span></div>`).join('') : '<span class="muted">Ninguna.</span>'}</div>`
    : '';
  let newPhoto = p.photo || '';
  const photoField = {
    type: 'html',
    html: `<div class="field"><span class="lbl">Fotografía</span><div class="phrow"><span id="phPrev">${p.photo ? `<img class="pphoto" src="${assetUrl(p.photo)}" alt="">` : `<span class="pphoto bg${colorOf(p.id || 'x')}">${esc(initials(p.name || '?'))}</span>`}</span>
    ${ASSETS ? `<label class="btn sm">Subir foto<input type="file" id="phFile" accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" class="btn sm ghost" id="phDel" ${p.photo ? '' : 'hidden'}>Quitar</button>` : '<span class="muted" style="font-size:.85rem">Solo los editores pueden subir fotos.</span>'}</div><span class="muted" style="font-size:.8rem">De preferencia PNG. Se recorta en cuadro automáticamente.</span></div>`,
  };
  setTimeout(() => {
    const f = document.getElementById('phFile'),
      del = document.getElementById('phDel'),
      prev = document.getElementById('phPrev');
    if (f)
      f.onchange = async () => {
        const file = f.files && f.files[0];
        f.value = '';
        if (!file) return;
        toast('Subiendo foto…');
        try {
          const blob = await squarePng(file, 360);
          const res = await ASSETS.upload(blob, { type: 'image/png' });
          newPhoto = res.id;
          prev.innerHTML = `<img class="pphoto" src="${res.url}" alt="">`;
          if (del) del.hidden = false;
          toast('Foto lista. Toca Guardar.');
        } catch (e) {
          assetErr(e);
        }
      };
    if (del)
      del.onclick = () => {
        newPhoto = '';
        prev.innerHTML = `<span class="pphoto bg${colorOf(p.id || 'x')}">${esc(initials(p.name || '?'))}</span>`;
        del.hidden = true;
      };
  }, 0);
  openForm({
    title: p.id ? p.name : 'Nueva persona',
    intro,
    fields: [
      photoField,
      { id: 'name', label: 'Nombre completo', value: p.name, required: true },
      {
        type: 'pair',
        fields: [
          { id: 'email', label: 'Correo', type: 'email', value: p.email },
          { id: 'phone', label: 'Teléfono', type: 'tel', value: p.phone },
        ],
      },
      { id: 'birth', label: 'Fecha de nacimiento', type: 'date', value: p.birth },
      {
        type: 'pair',
        fields: [
          {
            id: 'pin',
            label: 'Contacto principal',
            type: 'select',
            value: String(p.pin || ''),
            options: [
              ['', 'No'],
              ['1', 'Sí · 1.º'],
              ['2', 'Sí · 2.º'],
              ['3', 'Sí · 3.º'],
              ['4', 'Sí · 4.º'],
              ['5', 'Sí · 5.º'],
            ],
          },
          { id: 'keyRole', label: 'Rol como contacto', value: p.keyRole, ph: 'Ej.: Líder de alabanza' },
        ],
      },
      { id: 'titles', label: 'Títulos', type: 'multi', value: p.titles || [], options: allTitles().map(t => [t, t]) },
      { id: 'titleOther', label: 'Otro título', value: '', ph: 'Escribe uno nuevo (si son varios, sepáralos con comas)' },
      {
        id: 'teamIds',
        label: 'Equipos',
        type: 'multi',
        value: p.teamIds || [],
        options: teamOpts(),
        none: 'Crea equipos en la sección Equipos.',
      },
      {
        id: 'positions',
        label: 'Posiciones que puede cubrir (salen primero al programarlo)',
        type: 'multi',
        value: p.positions || [],
        options: [...new Set([...S.teams.flatMap(t => t.positions || []), ...(p.positions || [])])].map(x => [x, x]),
        none: 'Define las posiciones en cada equipo.',
      },
      {
        id: 'status',
        label: 'Estado',
        type: 'select',
        value: p.status || 'activo',
        options: [
          ['activo', 'Activo'],
          ['inactivo', 'Inactivo'],
        ],
      },
      {
        id: 'always',
        label: 'Va a todos los servicios',
        type: 'select',
        value: p.always ? '1' : '',
        options: [
          ['', 'No'],
          ['1', 'Sí · queda confirmado en todos (ej. Multimedia)'],
        ],
      },
      {
        type: 'html',
        html: `<div class="field"><span class="lbl">Color en el rol de voces</span><div class="swatches">${PCOL.map((c, i) => `<label title="Color ${i + 1}"><input type="radio" name="f_color" value="${i}" ${(p.color != null && p.color !== '' ? Number(p.color) : -1) === i ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></div>`,
      },
      ...(SPACE !== 'philly' && ADMIN()
        ? [
            {
              id: 'alsoPhilly',
              label: 'Acceso a Arca (según su correo)',
              type: 'select',
              value: '',
              options: [
                ['', 'Solo ' + spaceName()],
                ['1', spaceName() + ' y Philly'],
              ],
            },
          ]
        : []),
      { id: 'notes', label: 'Notas', type: 'textarea', value: p.notes, ph: 'Disponibilidad, dones, cumpleaños, alergias…' },
    ],
    onSave: async v => {
      const also = v.alsoPhilly;
      delete v.alsoPhilly;
      const c = document.querySelector('input[name="f_color"]:checked');
      const extra = String(v.titleOther || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
      const { titleOther, ...rest } = v;
      rest.titles = [...new Set([...(v.titles || []), ...extra])];
      rest.photo = newPhoto;
      rest.pin = v.pin ? Number(v.pin) : '';
      const pid = await save('people', { ...p, ...rest, ...(c ? { color: Number(c.value) } : {}) });
      if (pid) await syncMember(rest.email, also === '1');
      return pid;
    },
    onDelete: p.id
      ? async () => {
          const ok = await remove('people', p.id);
          if (ok) await dropMember(p.email);
        }
      : null,
  });
}
function editTeam(t = {}) {
  const members = S.people.filter(p => (p.teamIds || []).includes(t.id)).map(p => p.id);
  openForm({
    title: t.id ? t.name : 'Nuevo equipo',
    fields: [
      { id: 'name', label: 'Nombre del equipo', value: t.name, required: true, ph: 'Alabanza, Producción, Niños…' },
      { id: 'color', label: 'Color', type: 'color', value: t.color ?? 0 },
      { id: 'positions', label: 'Posiciones (separadas por coma)', value: (t.positions || []).join(', '), ph: 'Voz, Guitarra, Piano' },
      {
        id: 'members',
        label: 'Miembros',
        type: 'multi',
        value: members,
        options: sortBy(S.people, p => p.name).map(p => [p.id, p.name]),
        none: 'Agrega personas primero.',
      },
    ],
    onSave: async v => {
      const id = await save('teams', {
        ...t,
        name: v.name,
        color: v.color,
        positions: v.positions
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      });
      if (!id) return;
      for (const p of S.people) {
        const has = (p.teamIds || []).includes(id),
          want = v.members.includes(p.id);
        if (has !== want)
          await save('people', { ...p, teamIds: want ? [...(p.teamIds || []), id] : (p.teamIds || []).filter(x => x !== id) });
      }
    },
    onDelete: t.id
      ? async () => {
          await remove('teams', t.id);
          for (const p of S.people.filter(p => (p.teamIds || []).includes(t.id)))
            await save('people', { ...p, teamIds: p.teamIds.filter(x => x !== t.id) });
        }
      : null,
  });
}
function editSong(s = {}) {
  const tones = songPdfs(s),
    V = songVersions(s);
  const tree = V.length
    ? `<ul class="vtree">${V.map(
        v => `<li><div class="vt-h"><b>${esc(verTitle(v))}</b>${v.url ? `<a class="tb sm ${isAudio(v.url) ? 'aud' : ''}" href="${esc(v.url)}" target="_blank" rel="noopener">▶ Escuchar</a>` : ''}</div>
      <div class="lkeys">${v.pdfs.length ? v.pdfs.map(x => `<a class="tb sm pdf lk" href="${assetUrl(x.pdf.id)}" data-title="${esc(s.title)} · ${esc(verTitle(v))} · ${esc(x.key || '')}">${esc(x.key || '?')}</a>`).join('') : '<span class="small">Sin PDFs todavía</span>'}<button type="button" class="tb sm lk" data-wzaddv="${s.id}|${esc(v.id)}" aria-label="Agregar un tono a ${esc(verTitle(v))}">+ tono</button></div></li>`,
      ).join('')}</ul>`
    : '<p class="small">Todavía no tiene versiones ni PDFs.</p>';
  openForm({
    title: s.id ? s.title : 'Nueva canción',
    intro: s.id
      ? `<div class="info"><b>Versiones y acordes</b>${tree}<div class="row"><button type="button" class="btn sm" data-wzadd="${s.id}">+ Agregar otra versión</button><button type="button" class="btn sm" data-wzedit="${s.id}">Completar con el asistente</button>${tones.length && ASSETS ? `<button type="button" class="btn sm primary" data-tpsong="${s.id}">Transponer a otro tono</button>` : ''}</div></div>`
      : '',
    fields: [
      { id: 'title', label: 'Título', value: s.title, required: true },
      { id: 'author', label: 'Artista', value: s.author },
      {
        id: 'url',
        label: 'Link de la primera versión (YouTube, o audio MP3/WAV en Drive)',
        type: 'url',
        value: (songVersions(s)[0] || {}).url || s.url,
        ph: 'https://www.youtube.com/… o https://drive.google.com/…',
      },
      {
        type: 'pair',
        fields: [
          { id: 'key', label: 'Nota', type: 'select', value: normKey(s.key), options: [['', '—'], ...NOTAS.map(n => [n, n])] },
          { id: 'bpm', label: 'BPM', type: 'number', value: s.bpm, min: 0 },
        ],
      },
      { id: 'voice', label: 'Voz', type: 'select', value: s.voice || '', options: [['', '—'], ...VOCES.map(n => [n, n])] },
      {
        id: 'cifra',
        label: 'Acordes: link de Cifra Club o LaCuerda',
        type: 'url',
        value: s.cifra,
        ph: 'https://www.cifraclub.com/… o https://acordes.lacuerda.net/…',
      },
      {
        id: 'drive',
        label: 'Google Drive (PDF de acordes, partitura o pista)',
        type: 'url',
        value: s.drive,
        ph: 'https://drive.google.com/…',
      },
      { id: 'notes', label: 'Notas', type: 'textarea', value: s.notes, ph: 'Estructura, arreglos, indicaciones…' },
    ],
    onSave: v => {
      let V = songVersions(s);
      if (V.length) V[0] = { ...V[0], url: isUrl(v.url) ? v.url : '' };
      else if (isUrl(v.url)) V = [{ id: uid(), label: '', url: v.url, pdfs: [] }];
      const { url: _u, ...rest } = v;
      return save('songs', writeVers({ ...s, ...rest }, V));
    },
    onDelete: s.id ? () => remove('songs', s.id) : null,
  });
}
function editService(s = {}) {
  const next = (() => {
    const d = parse(TODAY);
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    return iso(d);
  })();
  openForm({
    title: s.id ? 'Editar servicio' : 'Nuevo servicio',
    fields: [
      { id: 'title', label: 'Nombre', value: s.title || 'Servicio dominical', required: true },
      {
        type: 'pair',
        fields: [
          { id: 'date', label: 'Fecha', type: 'date', value: s.date || next, required: true },
          { id: 'time', label: 'Hora de inicio', type: 'time', value: s.time || '09:00' },
        ],
      },
      { id: 'series', label: 'Serie o tema', value: s.series, ph: 'Opcional' },
      { id: 'notes', label: 'Notas del plan', type: 'textarea', value: s.notes, ph: 'Indicaciones generales para el equipo' },
    ],
    onSave: async v => {
      const id = await save('services', { items: [], assignments: [], ...s, ...v });
      if (id && !s.id) {
        ui.route = 'servicios';
        ui.serviceId = id;
      }
    },
    onDelete: s.id
      ? async () => {
          ui.serviceId = null;
          await remove('services', s.id);
        }
      : null,
  });
}
function editRecurring(r = {}) {
  openForm({
    title: r.id ? 'Editar culto recurrente' : 'Nuevo culto recurrente',
    fields: [
      { id: 'title', label: 'Nombre del culto', value: r.title, required: true },
      {
        type: 'pair',
        fields: [
          { id: 'weekday', label: 'Día', type: 'select', value: r.weekday ?? 0, options: DOW.map((d, i) => [i, d]) },
          { id: 'time', label: 'Hora', type: 'time', value: r.time || '09:00', required: true },
        ],
      },
      {
        id: 'freq',
        label: 'Frecuencia',
        type: 'select',
        value: r.freq || 'weekly',
        options: [
          ['weekly', 'Cada semana'],
          ['last', 'Solo el último de cada mes'],
        ],
      },
      {
        id: 'skipLast',
        label: 'El último de cada mes',
        type: 'select',
        value: r.skipLast ? '1' : '',
        options: [
          ['', 'Se celebra normalmente'],
          ['1', 'No se celebra (lo reemplaza otro culto)'],
        ],
      },
      {
        id: 'active',
        label: 'Estado',
        type: 'select',
        value: r.active === false ? '' : '1',
        options: [
          ['1', 'Activo'],
          ['', 'Pausado'],
        ],
      },
      {
        type: 'html',
        html: `<div class="info gold"><b>Equipo fijo</b><span>Las personas que elijas aquí quedan programadas solas en <b>todos</b> los cultos de este día. En cada fecha puedes cambiar a alguien sin afectar las demás.${(r.lineup || []).length ? `<br>Ahora: ${esc(r.lineup.map(a => (a.personId ? pName(a.personId) : 'Posición abierta') + ' (' + a.position + ')').join(', '))}.` : ''}</span></div>`,
      },
      {
        id: 'fixedTeams',
        label: 'Programar a todos los miembros de estos equipos',
        type: 'multi',
        value: [...new Set((r.lineup || []).filter(a => a.fromTeam).map(a => a.teamId))],
        options: teamOpts(),
        none: 'Crea equipos en la sección Equipos.',
      },
    ],
    onSave: v => {
      const keep = (r.lineup || []).filter(a => !a.fromTeam);
      const add = v.fixedTeams.flatMap(tid => {
        const t = byId('teams', tid);
        return S.people
          .filter(p => (p.teamIds || []).includes(tid) && p.status !== 'inactivo')
          .filter(p => !keep.some(a => a.personId === p.id))
          .map(p => ({ teamId: tid, position: t ? t.name : 'Equipo', personId: p.id, status: 'confirmado', fromTeam: true }));
      });
      return save('recurring', {
        ...r,
        title: v.title,
        weekday: Number(v.weekday),
        time: v.time,
        freq: v.freq,
        skipLast: v.freq === 'weekly' && v.skipLast === '1',
        active: v.active === '1',
        lineup: [...keep, ...add],
      });
    },
    onDelete: r.id ? () => remove('recurring', r.id) : null,
  });
}
function editItem(svc, item, kind) {
  const it = item || { id: uid(), kind, title: '', minutes: kind === 'header' ? 0 : 5, who: '', notes: '' };
  const k = it.kind;
  const fields = [];
  if (k === 'song') {
    fields.push({
      id: 'songId',
      label: 'Canción del repertorio',
      type: 'select',
      value: it.songId || '',
      options: [
        ['', '— Escribir título manualmente —'],
        ...sortBy(S.songs, x => x.title).map(x => [x.id, x.title + (x.key ? ' (' + x.key + ')' : '')]),
      ],
    });
    fields.push({ id: 'title', label: 'Título (si no está en el repertorio)', value: it.songId ? '' : it.title });
    fields.push({
      type: 'pair',
      fields: [
        { id: 'key', label: 'Tonalidad para este servicio', value: it.key, list: KEYS },
        { id: 'minutes', label: 'Minutos', type: 'number', value: it.minutes, min: 0 },
      ],
    });
  } else if (k === 'header') {
    fields.push({ id: 'title', label: 'Encabezado', value: it.title, required: true, ph: 'Antes del servicio, Adoración, Mensaje…' });
  } else {
    fields.push({ id: 'title', label: 'Elemento', value: it.title, required: true, ph: 'Bienvenida, Anuncios, Mensaje…' });
    fields.push({ id: 'minutes', label: 'Minutos', type: 'number', value: it.minutes, min: 0 });
  }
  if (k !== 'header') {
    fields.push({ id: 'who', label: 'Responsable', type: 'select', value: it.who, options: peopleOpts() });
    fields.push({ id: 'notes', label: 'Notas', type: 'textarea', value: it.notes });
  }
  const label = { song: 'canción', item: 'elemento', header: 'encabezado' }[k];
  openForm({
    title: item ? 'Editar ' + label : 'Agregar ' + label,
    fields,
    onSave: v => {
      const n = { ...it, ...v };
      if (k === 'song') {
        const so = byId('songs', v.songId);
        if (so) {
          n.title = so.title;
          if (!v.key) n.key = so.key || '';
        }
        if (!n.title) {
          toast('Elige una canción o escribe un título.');
          return;
        }
      }
      const items = [...(svc.items || [])];
      const i = items.findIndex(x => x.id === it.id);
      if (i >= 0) items[i] = n;
      else items.push(n);
      return save('services', { ...svc, items });
    },
    onDelete: item ? () => save('services', { ...svc, items: (svc.items || []).filter(x => x.id !== it.id) }) : null,
  });
}
/* ---------- Programar voluntario: tarjetas de personas y roles en chips ---------- */
const AP_ST = [
  ['pendiente', 'Pendiente'],
  ['confirmado', 'Confirmado'],
];
/* Posiciones que una persona puede cubrir en un equipo: las que se marcaron en su perfil + las que ya ha servido (historial) */
function apKnown(p, t) {
  const m = new Map();
  const add = (pos, d) => {
    pos = String(pos || '').trim();
    if (!pos) return;
    const day = d && d <= TODAY ? d : '';
    if (!m.has(pos) || day > m.get(pos)) m.set(pos, day);
  };
  (p.positions || []).forEach(x => add(x, ''));
  S.services.forEach(s =>
    (s.assignments || []).forEach(a => {
      if (a.personId === p.id && (!a.teamId || a.teamId === t.id)) add(a.position, s.date);
    }),
  );
  const tp = t.positions || [];
  return [...m].filter(([pos]) => !tp.length || tp.includes(pos)).map(([pos, d]) => ({ pos, d }));
}
/* main = roles que suele hacer; rest = el resto de posiciones del equipo; def = el que se marca solo (el último que usó) */
function apRoles(p, t) {
  const tp = t.positions || [],
    known = apKnown(p, t);
  const dated = known.filter(x => x.d).sort((a, b) => b.d.localeCompare(a.d));
  if (!tp.length) {
    const k = known.map(x => x.pos);
    return { main: k.length ? k : [t.name], rest: [], def: dated.length ? dated[0].pos : k.length > 1 ? '' : k[0] || t.name };
  }
  const ks = new Set(known.map(x => x.pos)),
    main = tp.filter(x => ks.has(x)),
    rest = tp.filter(x => !ks.has(x));
  if (!main.length) return { main: tp, rest: [], def: tp.length === 1 ? tp[0] : '' };
  return { main, rest, def: dated.length ? dated[0].pos : main.length === 1 ? main[0] : '' };
}
function openAssignPicker(svc) {
  const teams = sortBy(S.teams, t => t.name);
  if (!teams.length) {
    toast('Primero crea un equipo en la sección Equipos.');
    return;
  }
  const st = { tid: teams[0].id, status: 'pendiente', sel: new Map(), open: [], openUi: false, more: new Set() };
  const key = (pid, tid) => pid + '\u0001' + tid;
  const team = id => byId('teams', id);
  const total = () => [...st.sel.values()].reduce((n, e) => n + e.pos.size, 0) + st.open.length;
  const ph = p =>
    p.photo
      ? `<img class="ap-ph" src="${assetUrl(p.photo)}" alt="">`
      : `<span class="ap-ph bg${colorOf(p.id)}" aria-hidden="true">${esc(initials(p.name))}</span>`;
  if (!drawerOpen) closeDrawer.de = document.activeElement;
  drawerOpen = true;
  clearTimeout(closeDrawer.t);
  $('#drawerRoot').classList.remove('closing');
  $('#drawerRoot').innerHTML = `<div class="scrim" data-close></div>
  <form class="drawer ap" role="dialog" aria-modal="true" aria-label="Programar voluntario" id="apForm" novalidate>
    <div class="grab" aria-hidden="true"></div>
    <div class="drawer-h"><div><h2>Programar voluntario</h2><p class="ap-sub">${esc(fDate(svc.date))} · ${esc(svc.title)}</p></div><button type="button" class="icon-btn" data-close aria-label="Cerrar">✕</button></div>
    <div class="drawer-b"><div class="ap-teams" id="apTeams" role="group" aria-label="Equipo"></div><div class="ap-grid" id="apGrid"></div></div>
    <div class="ap-opts" id="apOpts"></div>
    <div class="ap-tray" id="apTray" aria-live="polite"></div>
    <div class="drawer-f"><span class="sp"></span><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" type="submit" id="apGo">Guardar</button></div>
  </form>`;
  const form = $('#apForm'),
    $t = $('#apTeams'),
    $g = $('#apGrid'),
    $o = $('#apOpts'),
    $y = $('#apTray'),
    $go = $('#apGo');
  form.querySelectorAll('[data-close]').forEach(b => (b.onclick = closeDrawer));
  $('#drawerRoot .scrim').onclick = closeDrawer;
  function paint() {
    const f = document.activeElement && form.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
    $t.innerHTML = teams
      .map(t => {
        const n = [...st.sel.values()].filter(e => e.tid === t.id).length + st.open.filter(o => o.tid === t.id).length;
        return `<button type="button" class="ap-t" data-ap="team" data-tid="${esc(t.id)}" data-fk="t${esc(t.id)}" aria-pressed="${t.id === st.tid}">${esc(t.name)}${n ? `<b>${n}</b>` : ''}</button>`;
      })
      .join('');
    const tm = team(st.tid),
      mem = sortBy(
        S.people.filter(p => (p.teamIds || []).includes(st.tid) && p.status !== 'inactivo'),
        p => p.name,
      );
    $g.innerHTML = mem.length
      ? mem
          .map(p => {
            const on = st.sel.has(key(p.id, st.tid));
            const ya = (svc.assignments || []).filter(a => a.personId === p.id && a.status !== 'declinado').map(a => a.position);
            return `<button type="button" class="ap-c${ya.length && !on ? ' ya' : ''}" data-ap="card" data-pid="${esc(p.id)}" data-fk="c${esc(p.id)}" aria-pressed="${on}">${ph(p)}<span class="ap-n">${esc(p.name)}</span>${ya.length ? `<span class="ap-s">Ya: ${esc([...new Set(ya)].join(', '))}</span>` : ''}<span class="ap-ck" aria-hidden="true">✓</span></button>`;
          })
          .join('')
      : `<p class="muted" style="grid-column:1/-1;margin:0">Este equipo todavía no tiene miembros. Agrégalos en Equipos.</p>`;
    const openPos = tm && tm.positions && tm.positions.length ? tm.positions : [tm ? tm.name : 'Equipo'];
    $g.innerHTML +=
      `<button type="button" class="ap-c ap-add" data-ap="openui" data-fk="ou" aria-expanded="${st.openUi}"><span class="ap-ph ap-hole" aria-hidden="true">＋</span><span class="ap-n">Posición abierta</span></button>` +
      (st.openUi
        ? `<div class="ap-slot" style="grid-column:1/-1"><span class="ap-lbl">Hueco en ${esc(tm ? tm.name : '')}:</span><div class="ap-row">${openPos.map(x => `<button type="button" class="ap-chip" data-ap="addopen" data-pos="${esc(x)}" data-fk="o${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`
        : '');
    $o.innerHTML = `<div class="ap-row"><span class="ap-lbl">Estado</span>${AP_ST.map(([v, l]) => `<button type="button" class="ap-chip" data-ap="st" data-v="${v}" data-fk="s${v}" aria-pressed="${st.status === v}">${l}</button>`).join('')}</div>`;
    const rows =
      [...st.sel.values()]
        .map(e => {
          const p = byId('people', e.pid),
            t = team(e.tid);
          if (!p || !t) return '';
          const r = apRoles(p, t),
            k = key(e.pid, e.tid),
            showRest = st.more.has(k) || [...e.pos].some(x => r.rest.includes(x));
          const chips =
            [...r.main, ...(showRest ? r.rest : [])]
              .map(
                x =>
                  `<button type="button" class="ap-chip" data-ap="role" data-pid="${esc(e.pid)}" data-tid="${esc(e.tid)}" data-pos="${esc(x)}" data-fk="r${esc(k)}${esc(x)}" aria-pressed="${e.pos.has(x)}">${esc(x)}</button>`,
              )
              .join('') +
            (r.rest.length && !showRest
              ? `<button type="button" class="ap-chip add" data-ap="more" data-pid="${esc(e.pid)}" data-tid="${esc(e.tid)}" data-fk="m${esc(k)}" aria-label="Ver otras posiciones">＋</button>`
              : '');
          return `<div class="ap-tr">${ph(p)}<div class="ap-tb"><div class="ap-nm"><b>${esc(p.name)}</b>${teams.length > 1 ? `<span class="ap-s">${esc(t.name)}</span>` : ''}</div><div class="ap-row">${chips}</div></div><button type="button" class="ap-x" data-ap="drop" data-pid="${esc(e.pid)}" data-tid="${esc(e.tid)}" data-fk="x${esc(k)}" aria-label="Quitar a ${esc(p.name)}">✕</button></div>`;
        })
        .join('') +
      st.open
        .map(
          (o, i) =>
            `<div class="ap-tr"><span class="ap-ph ap-hole" aria-hidden="true">?</span><div class="ap-tb"><div class="ap-nm"><b>Posición abierta</b><span class="ap-s">${esc((team(o.tid) || {}).name || '')}</span></div><div class="ap-row"><span class="ap-chip" aria-pressed="true">${esc(o.pos)}</span></div></div><button type="button" class="ap-x" data-ap="dropopen" data-i="${i}" data-fk="xo${i}" aria-label="Quitar posición abierta">✕</button></div>`,
        )
        .join('');
    $y.innerHTML = rows || '<p class="muted" style="margin:0;font-size:.84rem">Toca a quién vas a programar.</p>';
    const n = total();
    $go.textContent = n ? `Guardar ${n}` : 'Guardar';
    if (st.toEnd) {
      $y.scrollTop = $y.scrollHeight;
      st.toEnd = false;
    }
    if (f) {
      const el = form.querySelector(`[data-fk="${CSS.escape(f)}"]`);
      if (el) el.focus({ preventScroll: true });
    }
  }
  form.addEventListener('click', e => {
    const b = e.target.closest('[data-ap]');
    if (!b) return;
    const a = b.dataset.ap,
      d = b.dataset;
    if (a === 'team') st.tid = d.tid;
    else if (a === 'card') {
      const k = key(d.pid, st.tid);
      if (st.sel.has(k)) st.sel.delete(k);
      else {
        const p = byId('people', d.pid),
          t = team(st.tid);
        if (!p || !t) return;
        const r = apRoles(p, t);
        st.sel.set(k, { pid: d.pid, tid: st.tid, pos: new Set(r.def ? [r.def] : []) });
        st.toEnd = true;
      }
    } else if (a === 'role') {
      const en = st.sel.get(key(d.pid, d.tid));
      if (!en) return;
      if (en.pos.has(d.pos)) en.pos.delete(d.pos);
      else en.pos.add(d.pos);
    } else if (a === 'more') st.more.add(key(d.pid, d.tid));
    else if (a === 'drop') st.sel.delete(key(d.pid, d.tid));
    else if (a === 'st') st.status = d.v;
    else if (a === 'openui') st.openUi = !st.openUi;
    else if (a === 'addopen') {
      st.open.push({ tid: st.tid, pos: d.pos });
      st.toEnd = true;
    } else if (a === 'dropopen') st.open.splice(Number(d.i), 1);
    paint();
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const miss = [...st.sel.values()].find(x => !x.pos.size);
    if (miss) {
      toast(`Elige el rol de ${pName(miss.pid)}.`);
      return;
    }
    const rows = [];
    for (const x of st.sel.values())
      for (const pos of x.pos) rows.push({ id: uid(), teamId: x.tid, position: pos, personId: x.pid, status: st.status });
    st.open.forEach(o => rows.push({ id: uid(), teamId: o.tid, position: o.pos, personId: '', status: 'pendiente' }));
    if (!rows.length) {
      toast('Toca a quién vas a programar.');
      return;
    }
    const old = svc.assignments || [];
    const fresh = rows.filter(r => !(r.personId && old.some(a => a.personId === r.personId && a.position === r.position)));
    const skipped = rows.length - fresh.length;
    const warn = [...new Set(fresh.map(r => r.personId).filter(Boolean))]
      .map(pid => ({
        pid,
        o: S.services.find(
          s =>
            s.id !== svc.id &&
            s.date === svc.date &&
            !(svc.grupo && s.grupo === svc.grupo) &&
            (s.assignments || []).some(x => x.personId === pid),
        ),
      }))
      .find(x => x.o);
    closeDrawer();
    if (fresh.length) {
      const ok = await save('services', { ...svc, assignments: [...old, ...fresh] });
      if (!ok) {
        render();
        return;
      }
    }
    toast(
      warn
        ? `Aviso: ${pName(warn.pid)} también sirve ese día en “${warn.o.title}”.`
        : fresh.length
          ? `Listo: ${fresh.length} ${fresh.length === 1 ? 'asignación' : 'asignaciones'}${skipped ? ` (${skipped} ya estaba${skipped === 1 ? '' : 'n'})` : ''}.`
          : 'Ya estaban programados.',
    );
    render();
  };
  paint();
  const first = $g.querySelector('button');
  if (first && matchMedia('(hover:hover) and (pointer:fine)').matches) first.focus({ preventScroll: true });
}
function editAssignment(svc, a) {
  if (!a) return openAssignPicker(svc);
  const it = a || { id: uid(), teamId: S.teams[0]?.id || '', position: '', personId: '', status: 'pendiente' };
  const positions = [...new Set(S.teams.flatMap(t => t.positions || []))];
  openForm({
    title: a ? 'Editar asignación' : 'Programar voluntario',
    fields: [
      { id: 'teamId', label: 'Equipo', type: 'select', value: it.teamId, options: [['', 'Sin equipo'], ...teamOpts()] },
      { id: 'position', label: 'Posición', value: it.position, list: positions, required: true, ph: 'Guitarra, Sonido, Ujier…' },
      { id: 'personId', label: 'Persona', type: 'select', value: it.personId, options: peopleOpts('Posición abierta') },
      { id: 'status', label: 'Estado', type: 'select', value: it.status, options: ASG_ST.map(s => [s, s[0].toUpperCase() + s.slice(1)]) },
    ],
    onSave: v => {
      const other =
        v.personId &&
        S.services.filter(
          s =>
            s.id !== svc.id &&
            s.date === svc.date &&
            !(svc.grupo && s.grupo === svc.grupo) &&
            (s.assignments || []).some(x => x.personId === v.personId),
        );
      if (other && other.length) toast(`Aviso: ${pName(v.personId)} también sirve ese día en “${other[0].title}”.`);
      const list = [...(svc.assignments || [])];
      const i = list.findIndex(x => x.id === it.id);
      const n = { ...it, ...v };
      if (i >= 0) list[i] = n;
      else list.push(n);
      return save('services', { ...svc, assignments: list });
    },
    onDelete: a
      ? () => {
          const rest = (svc.assignments || []).filter(x => x.id !== it.id);
          return save('services', { ...svc, assignments: rest, ...(rest.length ? {} : { lineupOff: true }) });
        }
      : null,
  });
}
function editEvent(e = {}, date) {
  openForm({
    title: e.id ? 'Editar evento' : 'Nuevo evento',
    fields: [
      { id: 'title', label: 'Evento', value: e.title, required: true, ph: 'Ensayo, reunión de líderes, bautismos…' },
      { id: 'date', label: 'Fecha', type: 'date', value: e.date || date || TODAY, required: true },
      {
        type: 'pair',
        fields: [
          { id: 'start', label: 'Inicio', type: 'time', value: e.start },
          { id: 'end', label: 'Fin', type: 'time', value: e.end },
        ],
      },
      { id: 'location', label: 'Lugar o sala', value: e.location, list: [...new Set(S.events.map(x => x.location).filter(Boolean))] },
      { id: 'notes', label: 'Notas', type: 'textarea', value: e.notes },
    ],
    onSave: v => {
      if (v.location && v.start) {
        const clash = S.events.find(
          x =>
            x.id !== e.id &&
            x.date === v.date &&
            x.location === v.location &&
            x.start &&
            mins(x.start) < mins(v.end || '23:59') &&
            mins(v.start) < mins(x.end || '23:59'),
        );
        if (clash) toast(`Aviso: “${v.location}” ya está reservada para “${clash.title}” a esa hora.`);
      }
      return save('events', { ...e, ...v });
    },
    onDelete: e.id ? () => remove('events', e.id) : null,
  });
}
function editProject(p = {}) {
  openForm({
    title: p.id ? 'Editar proyecto' : 'Nuevo proyecto',
    fields: [
      { id: 'name', label: 'Nombre', value: p.name, required: true, ph: 'Retiro de jóvenes, Navidad 2026…' },
      {
        id: 'ownerId',
        label: 'Encargado del proyecto (aprueba las tareas)',
        type: 'select',
        value: p.ownerId || '',
        options: peopleOpts(),
      },
      { id: 'color', label: 'Color', type: 'color', value: p.color ?? 2 },
      { id: 'description', label: 'Descripción', type: 'textarea', value: p.description, ph: 'Objetivo, alcance, enlaces, acuerdos…' },
    ],
    onSave: async v => {
      const id = await save('projects', { ...p, ...v });
      if (id) ui.fProject = id;
    },
    onDelete: p.id
      ? async () => {
          ui.fProject = '';
          await remove('projects', p.id);
          for (const t of S.tasks.filter(t => t.projectId === p.id)) await save('tasks', { ...t, projectId: '' });
        }
      : null,
  });
}
const ckToText = ck => (ck || []).map(x => (x.done ? '[x] ' : '') + x.text).join('\n');
function ckFromText(txt, old = []) {
  return String(txt || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      const m = /^\[(x|X| )?\]\s*/.exec(l);
      const text = l.replace(/^\[(x|X| )?\]\s*/, '').replace(/^[-•*]\s*/, '');
      const prev = old.find(o => norm(o.text) === norm(text));
      return { id: prev ? prev.id : uid(), text, done: m ? /x/i.test(m[1] || '') : prev ? prev.done : false };
    });
}
async function dupTask(id) {
  const t = byId('tasks', id);
  if (!t) return;
  closeDrawer();
  const { id: _i, updates, assignedAt, assignedBy, emailPending, unseen, unseenBy, ...rest } = t;
  const ass = tAss(t);
  const doc = {
    ...rest,
    title: t.title + ' (copia)',
    status: 'todo',
    checklist: (t.checklist || []).map(x => ({ ...x, id: uid(), done: false })),
    assigneeIds: ass,
    assigneeId: ass[0] || '',
  };
  if (ass.length) {
    doc.assignedAt = new Date().toISOString();
    doc.assignedBy = ME || '';
    doc.emailPending = true;
    doc.unseenBy = [...ass];
    doc.unseen = true;
  }
  const nid = await save('tasks', doc);
  if (!nid) return;
  render();
  toast('Tarea duplicada. Cambia el nombre, la fecha o los encargados y guarda.');
  setTimeout(() => editTask(byId('tasks', nid) || { ...doc, id: nid }), 230);
}
function editTask(t = {}, preset = {}) {
  const d = { status: 'todo', priority: 'media', projectId: ui.fProject || '', ...preset, ...t };
  openForm({
    title: t.id ? 'Tarea' : 'Nueva tarea',
    intro: t.id
      ? `<div class="row" style="justify-content:flex-end"><button type="button" class="btn sm" data-duptask="${t.id}">Duplicar tarea</button></div>` +
        updatesHtml(t)
      : '',
    fields: [
      { id: 'title', label: 'Tarea', value: d.title, required: true, ph: '¿Qué hay que hacer?' },
      { id: 'notes', label: 'Descripción', type: 'textarea', value: d.notes, ph: 'Qué se espera y cómo sabemos que está terminada.' },
      {
        id: 'checklist',
        label: 'Pasos (uno por línea · [x] al inicio = hecho)',
        type: 'textarea',
        value: ckToText(d.checklist),
        ph: 'Pedir 3 cotizaciones\nComparar precios\nConfirmar con el pastor',
      },
      {
        id: 'assigneeIds',
        label: 'Encargados (puedes elegir varios)',
        type: 'multi',
        value: tAss(d),
        options: sortBy(
          S.people.filter(p => p.status !== 'inactivo' || hasP(d, p.id)),
          p => p.name,
        ).map(p => [p.id, p.name]),
        none: 'Agrega personas primero.',
      },
      { id: 'due', label: 'Fecha límite', type: 'date', value: d.due },
      {
        type: 'pair',
        fields: [
          { id: 'status', label: 'Estado', type: 'select', value: d.status, options: TASK_ST },
          {
            id: 'priority',
            label: 'Prioridad',
            type: 'select',
            value: d.priority,
            options: [
              ['alta', 'Alta'],
              ['media', 'Media'],
              ['baja', 'Baja'],
            ],
          },
        ],
      },
      { id: 'projectId', label: 'Proyecto', type: 'select', value: d.projectId, options: projOpts() },
      { id: 'serviceId', label: 'Vinculada al servicio', type: 'select', value: d.serviceId || '', options: svcOpts() },
    ],
    onSave: async v => {
      const doc = { ...d, ...v, checklist: ckFromText(v.checklist, d.checklist) };
      doc.assigneeIds = v.assigneeIds || [];
      doc.assigneeId = doc.assigneeIds[0] || '';
      const before = t.id ? tAss(t) : [];
      const added = doc.assigneeIds.filter(x => !before.includes(x));
      if (added.length) {
        doc.assignedAt = new Date().toISOString();
        doc.assignedBy = ME || '';
        doc.emailPending = true;
        doc.unseenBy = [...new Set([...(Array.isArray(t.unseenBy) ? t.unseenBy.filter(x => doc.assigneeIds.includes(x)) : []), ...added])];
        doc.unseen = true;
      } else if (Array.isArray(doc.unseenBy)) {
        doc.unseenBy = doc.unseenBy.filter(x => doc.assigneeIds.includes(x));
        doc.unseen = doc.unseenBy.length > 0;
      }
      const id = await save('tasks', doc);
      if (id && added.some(x => x !== ME)) setTimeout(() => askNotifyTask({ ...doc, id }, added), 250);
      return id;
    },
    onDelete: t.id ? () => remove('tasks', t.id) : null,
  });
}
