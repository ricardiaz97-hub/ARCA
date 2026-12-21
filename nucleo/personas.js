/* Arca · Personas, equipos, calendario, contraseñas por vista y tareas. */
function vPersonas() {
  const q = norm(ui.q);
  const list = sortBy(S.people, p => p.name).filter(p => !q || norm([p.name, p.email, p.phone, ...(p.titles || [])].join(' ')).includes(q));
  const big = p =>
    p.photo
      ? `<img class="pphoto" src="${assetUrl(p.photo)}" alt="Foto de ${esc(p.name)}">`
      : `<span class="pphoto bg${colorOf(p.id)}" aria-hidden="true">${esc(initials(p.name))}</span>`;
  const bd = p => (bdayMD(p) ? parse('2000-' + bdayMD(p)).toLocaleDateString('es', { day: 'numeric', month: 'long' }) : '');
  const card = p => {
    const ph = String(p.phone || '').replace(/\D/g, '');
    const wa = ph ? (ph.length === 8 ? '503' + ph : ph) : '';
    return `<li class="pcard ${p.pin ? 'pkey' : ''} ${p.status === 'inactivo' ? 'off' : ''}"><button class="pmain" data-person="${p.id}" aria-label="Abrir perfil de ${esc(p.name)}">${big(p)}<span class="pname">${p.pin && p.keyRole ? `<span class="krole">${esc(p.keyRole)}</span>` : ''}<b>${esc(p.name)}</b>${(p.titles || []).length ? `<span class="ptitles">${esc(p.titles.join(' · '))}</span>` : ''}${p.status === 'inactivo' ? '<span class="ptitles">Inactivo</span>' : ''}</span></button>
      <div class="pinfo">${p.phone ? `<a href="tel:${esc(ph)}"><span class="lbl">Tel.</span>${esc(p.phone)}</a>` : ''}${wa ? `<a href="https://wa.me/${wa}" target="_blank" rel="noopener"><span class="lbl">WhatsApp</span>Escribir</a>` : ''}${p.email ? `<a href="mailto:${esc(p.email)}"><span class="lbl">Correo</span>${esc(p.email)}</a>` : ''}${bd(p) ? `<span><span class="lbl">Cumpleaños</span>${esc(bd(p))}</span>` : ''}${!p.phone && !p.email && !bd(p) ? '<span class="muted">Sin datos de contacto todavía</span>' : ''}</div></li>`;
  };
  return `<div class="head"><div><h1>Personas</h1><p>${S.people.length} en el directorio.</p></div>${ADMIN() ? `<div class="row">${SPACE !== 'philly' && SPACES.includes('philly') ? `<button class="btn ghost" data-jev="import">Traer de Philly</button>` : ''}<button class="btn ghost" data-act="permisos">Permisos</button><button class="btn primary" data-act="newPerson">Agregar persona</button></div>` : ''}</div>
    ${invitePanel()}<div class="lbar"><input type="search" id="peopleSearch" placeholder="Buscar por nombre o título…" value="${esc(ui.q)}" aria-label="Buscar personas" autocomplete="off"></div>${
      S.people.length
        ? list.length
          ? (() => {
              const keys = q
                ? []
                : sortBy(
                    list.filter(p => Number(p.pin) > 0),
                    p => String(p.pin).padStart(3, '0'),
                  );
              const rest = q ? list : list.filter(p => !(Number(p.pin) > 0));
              return (
                (keys.length
                  ? `<h2 class="psec">Contactos principales</h2><p class="muted" style="margin:-4px 0 12px">Si tienes una duda, escríbele a ellos.</p><ul class="pgrid pkeys">${keys.map(card).join('')}</ul><h2 class="psec" style="margin-top:28px">Todo el equipo</h2>`
                  : '') + `<ul class="pgrid">${rest.map(card).join('')}</ul>`
              );
            })()
          : `<section class="panel empty">Nadie coincide con “${esc(ui.q)}”.</section>`
        : '<section class="panel empty"><b>El directorio está vacío</b>Agrega a los miembros y voluntarios para poder programarlos.</section>'
    }`;
}

function teamCollage(t, mem) {
  const max = 12,
    show = mem.slice(0, mem.length > max ? max - 1 : max),
    more = mem.length - show.length,
    n = show.length + (more ? 1 : 0);
  if (!n) return `<div class="bar bg${t.color ?? 0}"></div>`;
  const rows = n > 5 ? 2 : 1,
    cols = Math.ceil(n / rows);
  return `<div class="tcol" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)" aria-hidden="true">${show.map(p => (p.photo ? `<img src="${assetUrl(p.photo)}" alt="" loading="lazy">` : `<span class="tcol-i" style="background:${pColor(p.id)}">${esc(initials(p.name))}</span>`)).join('')}${more ? `<span class="tcol-i tcol-m">+${more}</span>` : ''}</div>`;
}
function vEquipos() {
  const teams = sortBy(S.teams, t => t.name);
  return `<div class="head"><div><h1>Equipos</h1><p>Ministerios, sus posiciones y quién pertenece a cada uno.</p></div>${ADMIN() ? `<button class="btn primary" data-act="newTeam">Nuevo equipo</button>` : ''}</div>
    ${
      teams.length
        ? `<div class="teams">${teams
            .map(t => {
              const mem = sortBy(
                S.people.filter(p => (p.teamIds || []).includes(t.id)),
                p => p.name,
              );
              const slots = upcomingSvcs().reduce((n, s) => n + (s.assignments || []).filter(a => a.teamId === t.id).length, 0);
              const open = upcomingSvcs().reduce(
                (n, s) => n + (s.assignments || []).filter(a => a.teamId === t.id && (!a.personId || a.status === 'declinado')).length,
                0,
              );
              return `<section class="panel team">${teamCollage(t, mem)}<div class="panel-h"><div><h2>${esc(t.name)}</h2><div class="muted" style="font-size:.84rem">${mem.length} miembros · ${slots} posiciones programadas${open ? ` · <span style="color:var(--bad)">${open} por cubrir</span>` : ''}</div></div><button class="btn sm" data-team="${t.id}">Editar</button></div>
        <div class="panel-b" style="display:grid;gap:12px"><div class="row">${(t.positions || []).map(p => `<span class="chip">${esc(p)}</span>`).join('') || '<span class="muted">Sin posiciones definidas.</span>'}</div>
        ${mem.length ? `<details class="tmem"><summary>Ver ${mem.length === 1 ? 'al miembro' : 'los ' + mem.length + ' miembros'}</summary><div class="row">${mem.map(p => `<button class="btn ghost sm" data-person="${p.id}" style="padding-left:4px">${avatar(p.id)} ${esc(p.name)}</button>`).join('')}</div></details>` : '<span class="muted">Sin miembros.</span>'}</div></section>`;
            })
            .join('')}</div>`
        : '<section class="panel empty"><b>Todavía no hay equipos</b>Crea equipos como Alabanza, Producción o Bienvenida con sus posiciones para programar voluntarios.<div style="margin-top:12px">' +
          (ADMIN() ? '<button class="btn primary" data-act="newTeam">Nuevo equipo</button>' : '') +
          '</div></section>'
    }`;
}

function vCalendario() {
  const m = ui.month,
    y = m.getFullYear(),
    mo = m.getMonth();
  const first = new Date(y, mo, 1),
    start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(d);
  }
  const lastRow = days.slice(35).every(d => d.getMonth() !== mo) ? 35 : 42;
  const svcs = svcsBetween(iso(days[0]), iso(days[lastRow - 1]));
  const on = ds =>
    [
      ...sortBy(
        svcs.filter(s => s.date === ds),
        s => s.time || '',
      ).map(
        s =>
          `<button class="ev svc" data-svc="${s.id}" title="${esc(s.title)}" ${s.cancelled ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${esc(s.time || '')} ${esc(s.title)}</button>`,
      ),
      ...sortBy(
        S.events.filter(e => e.date === ds),
        e => e.start || '',
      ).map(e => `<button class="ev evt" data-event="${e.id}" title="${esc(e.title)}">${esc(e.start || '')} ${esc(e.title)}</button>`),
      ...S.people
        .filter(p => p.status !== 'inactivo' && bdayMD(p) === ds.slice(5))
        .map(
          p =>
            `<button class="ev bd" data-person="${p.id}" title="Cumpleaños de ${esc(p.name)}">Cumple · ${esc(p.name.split(/\s+/)[0])}</button>`,
        ),
      ...(isLocked('all') ? [] : visTasks())
        .filter(t => t.due === ds && t.status !== 'done')
        .map(t => `<button class="ev tsk" data-task="${t.id}" title="${esc(t.title)}">☐ ${esc(t.title)}</button>`),
    ].join('');
  const title = first.toLocaleDateString('es', { month: 'long', year: 'numeric' });
  const monthStr = `${y}-${pad(mo + 1)}`;
  const agenda = sortBy(
    [
      ...S.events
        .filter(e => e.date.startsWith(monthStr))
        .map(e => ({
          d: e.date,
          t: e.start || '',
          title: e.title,
          sub: [e.start && e.end ? e.start + '–' + e.end : e.start, e.location].filter(Boolean).join(' · '),
          a: `data-event="${e.id}"`,
          k: 'evt',
        })),
      ...svcs
        .filter(s => s.date.startsWith(monthStr) && !s.cancelled)
        .map(s => ({ d: s.date, t: s.time || '', title: s.title, sub: ampm(s.time) + ' · Culto', a: `data-svc="${s.id}"`, k: 'svc' })),
    ],
    x => x.d + x.t,
  );
  return `<div class="head"><div><h1>${esc(title.charAt(0).toUpperCase() + title.slice(1))}</h1><div class="legend" style="margin-top:8px"><span><i class="sw" style="background:var(--accent)"></i>Servicios</span><span><i class="sw bg1"></i>Eventos</span><span><i class="sw" style="background:var(--gold)"></i>Cumpleaños</span><span><i class="sw" style="background:var(--line-strong)"></i>Tareas con fecha</span></div></div>
    <div class="row"><button class="btn" data-mon="-1" aria-label="Mes anterior">←</button><button class="btn" data-mon="0">Hoy</button><button class="btn" data-mon="1" aria-label="Mes siguiente">→</button>${ADMIN() ? `<button class="btn primary" data-act="newEvent">Nuevo evento</button>` : ''}</div></div>
    <section class="panel" style="overflow:hidden"><div class="cal">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="dow">${d}</div>`).join('')}
      ${days
        .slice(0, lastRow)
        .map(d => {
          const ds = iso(d);
          return `<div class="cell ${d.getMonth() !== mo ? 'out' : ''} ${ds === TODAY ? 'today' : ''}" data-day="${ds}"><span class="n">${d.getDate()}</span>${on(ds)}</div>`;
        })
        .join('')}</div></section>
    <section class="panel" style="margin-top:20px"><div class="panel-h"><h2>Agenda del mes</h2><span class="muted" style="font-size:.84rem">${ADMIN() ? 'Toca un día vacío para crear un evento' : ''}</span></div>
      ${agenda.length ? `<ul class="list">${agenda.map(x => `<li class="click" ${x.a}><div class="datebox"><small>${esc(fDate(x.d, { weekday: 'short' }))}</small><b>${parse(x.d).getDate()}</b></div><span class="grow"><span class="trunc" style="display:block;font-weight:600">${esc(x.title)}</span><span class="muted mono" style="font-size:.8rem">${esc(x.sub)}</span></span>${x.k === 'svc' ? '<span class="chip" style="color:var(--accent)">Culto</span>' : ''}</li>`).join('')}</ul>` : '<div class="empty">Nada programado este mes.</div>'}</section>`;
}

/* ---------- Contraseñas por vista (proyecto o "Todas las tareas") ----------
   Es un candado de vista: oculta los detalles en la app, no cifra los datos. */
const LOCK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
let UNL = {};
try {
  UNL = JSON.parse(localStorage.getItem('arca.unl') || '{}') || {};
} catch (_) {
  UNL = {};
}
const lockHashOf = key => (key === 'all' ? (byId('settings', 'tasks') || {}).allLock || '' : (byId('projects', key) || {}).lockHash || '');
const isLocked = key => {
  const h = lockHashOf(key);
  return !!h && UNL[key] !== h;
};
const taskHidden = t => !!t && !!t.projectId && isLocked(t.projectId);
const visTasks = () => S.tasks.filter(t => !taskHidden(t));
const canLock = key =>
  key === 'all' ? MANAGERS.includes(ME) : MANAGERS.includes(ME) || ((byId('projects', key) || {}).ownerId === ME && !!ME);
const lockHash = (key, pw) => sha256('arca-lock:' + key + ':' + pw);
function rememberUnlock(key, h) {
  UNL[key] = h;
  try {
    localStorage.setItem('arca.unl', JSON.stringify(UNL));
  } catch (_) {}
}
function forgetUnlock(key) {
  delete UNL[key];
  try {
    localStorage.setItem('arca.unl', JSON.stringify(UNL));
  } catch (_) {}
}
const lockName = key => (key === 'all' ? 'Todas las tareas' : (byId('projects', key) || {}).name || 'este proyecto');
function askUnlock(key) {
  let r = document.getElementById('pwRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'pwRoot';
    document.body.appendChild(r);
  }
  pintarVentana(
    r,
    `<div class="wz-scrim" data-pwx></div><form class="wz pw" role="dialog" aria-modal="true" aria-labelledby="ul-t" novalidate>
    <div class="wz-h"><b id="ul-t">${esc(lockName(key))}</b><button type="button" class="wz-x" data-pwx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><p style="margin:0 0 12px">Esta vista está protegida. Escribe la contraseña para ver las tareas.</p>
    <label class="wz-l">Contraseña<input id="ul-in" class="wz-in" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label>
    <p id="ul-err" class="small" role="alert" style="color:var(--bad);font-weight:700;min-height:1.2em;margin:0"></p></div>
    <div class="wz-f"><button type="button" class="btn ghost" data-pwx>Cancelar</button><button class="btn primary" type="submit">Ver tareas</button></div></form>`,
  );
  const close = () => cerrarVentana(r);
  r.querySelectorAll('[data-pwx]').forEach(b => (b.onclick = close));
  r.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const v = r.querySelector('#ul-in').value;
    const h = lockHashOf(key);
    if (h && (await lockHash(key, v)) === h) {
      close();
      rememberUnlock(key, h);
      render();
      toast('Listo. En este teléfono ya puedes ver ' + lockName(key) + '.');
    } else {
      r.querySelector('#ul-err').textContent = 'Contraseña incorrecta. Inténtalo de nuevo.';
      r.querySelector('#ul-in').select();
    }
  };
  r.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
  });
  setTimeout(() => r.querySelector('#ul-in').focus(), 30);
}
function editLock(key) {
  if (!canLock(key)) {
    toast('Solo los líderes o el encargado del proyecto pueden poner contraseña.');
    return;
  }
  const has = !!lockHashOf(key);
  openForm({
    title: has ? 'Cambiar contraseña' : 'Poner contraseña',
    saveLabel: has ? 'Cambiar contraseña' : 'Proteger vista',
    delLabel: 'Quitar contraseña',
    intro: `<div class="info gold"><b>${esc(lockName(key))}</b><span>Sin la contraseña, el equipo solo verá el <b>porcentaje de avance</b>. Para ver las tareas tendrán que escribirla. Cada quien la escribe una vez por teléfono.</span></div>
      <p class="small" style="margin:0">Es un candado de la app para que no se vean los detalles; no es una caja fuerte. No guardes aquí información delicada.</p>`,
    fields: [
      { id: 'pw1', label: 'Contraseña nueva', type: 'password', required: true, ph: 'Mínimo 4 caracteres' },
      { id: 'pw2', label: 'Repítela', type: 'password', required: true },
    ],
    onSave: async v => {
      if (v.pw1.length < 4) {
        toast('La contraseña debe tener al menos 4 caracteres.');
        return;
      }
      if (v.pw1 !== v.pw2) {
        toast('Las contraseñas no coinciden. Inténtalo de nuevo.');
        return;
      }
      const h = await lockHash(key, v.pw1);
      let ok;
      if (key === 'all') {
        ok = await save('settings', { ...(byId('settings', 'tasks') || {}), id: 'tasks', allLock: h });
      } else {
        const p = byId('projects', key);
        if (!p) return;
        ok = await save('projects', { ...p, lockHash: h });
      }
      if (ok) {
        rememberUnlock(key, h);
        toast('Listo: ' + lockName(key) + ' ahora pide contraseña. Compártela solo con quien deba ver los detalles.');
      }
    },
    onDelete: has
      ? async () => {
          let ok;
          if (key === 'all') {
            ok = await save('settings', { ...(byId('settings', 'tasks') || {}), id: 'tasks', allLock: '' });
          } else {
            const p = byId('projects', key);
            if (!p) return;
            ok = await save('projects', { ...p, lockHash: '' });
          }
          if (ok) {
            forgetUnlock(key);
            toast('Contraseña quitada: ' + lockName(key) + ' vuelve a estar abierta para el equipo.');
          }
        }
      : null,
  });
  setTimeout(() => {
    ['f_pw1', 'f_pw2'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.setAttribute('autocomplete', 'new-password');
        el.setAttribute('autocapitalize', 'off');
      }
    });
  }, 0);
}
function lockPanel(key) {
  return `<section class="panel lockp">${LOCK_SVG}<h2>Vista protegida</h2><p>Puedes ver el porcentaje de avance. Para ver las tareas de <b>${esc(lockName(key))}</b>, escribe la contraseña.</p><button class="btn primary" data-unlock="${esc(key)}">Escribir contraseña</button></section>`;
}
function lockTools(key) {
  if (!lockHashOf(key) && !canLock(key)) return '';
  const h = !!lockHashOf(key);
  return `${canLock(key) ? `<button class="btn sm ghost" data-lockset="${esc(key)}">${LOCK_SVG.replace('<svg', '<svg width="14" height="14"')} ${h ? 'Cambiar o quitar contraseña' : 'Poner contraseña'}</button>` : ''}${h && !isLocked(key) ? `<button class="btn sm ghost" data-relock="${esc(key)}">Bloquear en este teléfono</button>` : ''}`;
}
const TW = { todo: 0, doing: 0.35, review: 0.75, done: 1 };
function projStats(pid) {
  const ts = S.tasks.filter(t => (pid ? t.projectId === pid : true));
  const n = ts.length;
  const c = { todo: 0, doing: 0, review: 0, done: 0 };
  ts.forEach(t => c[t.status in c ? t.status : 'todo']++);
  const pct = n ? Math.round((100 * ts.reduce((a, t) => a + (TW[t.status] ?? 0), 0)) / n) : 0;
  const open = ts.filter(t => t.status !== 'done');
  const late = open.filter(t => t.due && t.due < TODAY).length;
  const next =
    sortBy(
      open.filter(t => t.due),
      t => t.due,
    )[0] || null;
  return { n, c, pct, late, next };
}
const dueDelta = t => (t && t.due ? Math.round((parse(t.due) - parse(TODAY)) / 864e5) : null);
function dueWords(t) {
  const d = dueDelta(t);
  if (d == null) return '';
  if (t.status === 'done') return 'Fecha: ' + fDate(t.due, { day: 'numeric', month: 'short' });
  if (d < 0) return `Vencida hace ${-d} ${d === -1 ? 'día' : 'días'}`;
  if (d === 0) return 'Vence hoy';
  if (d === 1) return 'Vence mañana';
  if (d < 7) return `Vence en ${d} días (${fDate(t.due, { weekday: 'short' })})`;
  return 'Vence el ' + fDate(t.due, { day: 'numeric', month: 'short' });
}
const canMakeTasks = () => MANAGERS.includes(ME) || (!ME && CANWRITE !== false);
function updBox(u) {
  const lab =
    u.kind === 'approve'
      ? 'aprobó'
      : u.kind === 'changes'
        ? 'pidió cambios'
        : u.kind === 'review'
          ? 'la entregó para revisión'
          : 'dio un avance';
  return `<div class="tk-upd ${u.kind === 'changes' ? 'chg' : u.kind === 'approve' ? 'apr' : ''}"><span class="who">${esc(u.by && byId('people', u.by) ? pName(u.by).split(/\s+/)[0] : 'Alguien')} ${lab} · ${esc(ago(u.at))}</span>${u.text ? `<p>${esc(u.text)}</p>` : ''}${u.file ? fileLink(u.file) : ''}</div>`;
}
const CHEV =
  '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
function tkCard(t, showProj) {
  const p = byId('projects', t.projectId),
    sv = t.serviceId && svcLookup(t.serviceId);
  const ck = t.checklist || [],
    ckd = ck.filter(x => x.done).length,
    st = t.status || 'todo',
    dd = dueDelta(t),
    late = dd != null && dd < 0 && st !== 'done';
  const u = (t.updates || []).slice(-1)[0];
  const appr = canApprove(t);
  const acts = [];
  if (st === 'review' && appr)
    acts.push(
      `<button class="tb sm ok" data-approve="${t.id}">✓ Aprobar</button><button class="tb sm warn" data-changes="${t.id}">Pedir cambios</button>`,
    );
  if (st !== 'done' && !(st === 'review' && appr))
    acts.push(
      `<button class="upd-go ${st === 'review' ? 'ghost' : ''}" data-upd="${t.id}">${st === 'review' ? 'Agregar nota' : 'Dar actualización'}</button>`,
    );
  if (st === 'done' && appr) acts.push(`<button class="upd-go ghost" data-reopen="${t.id}">Reabrir</button>`);
  return `<article class="tk s-${st}${late ? ' late' : ''}" data-open="${t.id}" data-tdrag="${t.id}" ${matchMedia('(hover:hover) and (pointer:fine)').matches ? 'draggable="true"' : ''} tabindex="0" aria-label="${esc(t.title)}">
    <div class="tk-top">${appr && st !== 'done' ? `<button class="mytk-c" data-tkdone="${t.id}" aria-label="Marcar como hecha: ${esc(t.title)}"></button>` : `<span class="sd ${st}" style="margin-top:5px" aria-hidden="true"></span>`}<h3 class="tk-title">${esc(t.title)}</h3>${isNewFor(t, ME) ? '<span class="tk-new">Nueva</span>' : t.priority === 'alta' && st !== 'done' ? '<span class="prio alta">Alta</span>' : ''}</div>
    ${t.notes ? `<p class="tk-desc">${esc(t.notes)}</p>` : ''}
    ${ck.length ? `<ul class="tk-ck">${ck.map(x => `<li><label><input type="checkbox" data-chk="${t.id}:${x.id}" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span></label></li>`).join('')}</ul>` : ''}
    ${u ? updBox(u) : ''}
    <div class="tk-meta">${t.due ? `<span class="tk-due${late ? ' late' : dd != null && dd <= 2 && st !== 'done' ? ' soon' : ''}">${esc(dueWords(t))}</span>` : ''}${ck.length ? `<span class="chip">${ckd}/${ck.length} pasos</span>` : ''}${(t.updates || []).length > 1 ? `<span class="chip">${t.updates.length} avances</span>` : ''}${showProj && p ? `<span class="chip tc${p.color ?? 0}"><i></i>${esc(p.name)}</span>` : ''}${sv ? `<span class="chip">${esc(shortCulto(sv.title))} · ${esc(fDate(sv.date, { day: 'numeric', month: 'short' }))}</span>` : ''}
      <span class="tk-who">${tAss(t).length ? assAvatars(t) + `<span>${esc(assNames(t))}</span>` : '<span class="muted" style="font-weight:500">Sin responsable</span>'}</span></div>
    ${acts.length ? `<div class="tk-acts">${acts.join('')}</div>` : ''}
  </article>`;
}
function tkGroup(key, label, dot, tasks, { add = null, showProj }) {
  const open = !(ui.tkClosed || {})[key];
  return `<details class="tkcol" data-col="${add || ''}" data-grp="${key}" ${open ? 'open' : ''}><summary>${dot ? `<span class="sd ${dot}"></span>` : ''}<span class="eyebrow">${esc(label)}</span><span class="cnt">${tasks.length}</span>${CHEV}</summary>
    ${add && (add === 'todo' || add === 'doing') && canMakeTasks() ? `<input type="text" class="tkadd" id="tkadd_${key}" data-tkadd="${add}" placeholder="+ Nueva tarea y Enter" aria-label="Nueva tarea en ${esc(label)}" autocomplete="off" enterkeyhint="done">` : ''}
    <div class="tklist">${tasks.map(t => tkCard(t, showProj)).join('') || '<span class="muted" style="font-size:.84rem;padding:2px 6px">Nada aquí.</span>'}</div></details>`;
}
function parseQuickTask(txt) {
  let title = txt.trim(),
    assigneeId = '',
    priority = 'media',
    due = '';
  title = title
    .replace(/(^|\s)!(alta|media|baja)\b/i, (m, sp, p) => {
      priority = p.toLowerCase();
      return sp;
    })
    .trim();
  const ids = [];
  title = title
    .replace(/(^|\s)@([\wÁÉÍÓÚÑáéíóúñ]+)/g, (m, sp, n) => {
      const p = S.people.find(x =>
        norm(x.name)
          .split(/\s+/)
          .some(w => w.startsWith(norm(n))),
      );
      if (p) {
        if (!ids.includes(p.id)) ids.push(p.id);
        return sp;
      }
      return m;
    })
    .trim();
  assigneeId = ids[0] || '';
  title = title
    .replace(/(^|\s)(hoy|mañana|manana)(?=\s|$)/i, (m, sp, w) => {
      due = /hoy/i.test(w) ? TODAY : addDays(TODAY, 1);
      return sp;
    })
    .trim();
  title = title
    .replace(/(^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/, (m, sp, dd, mm) => {
      const y = now.getFullYear();
      let d = `${y}-${pad(+mm)}-${pad(+dd)}`;
      if (d < TODAY) d = `${y + 1}-${pad(+mm)}-${pad(+dd)}`;
      due = d;
      return sp;
    })
    .trim();
  return { title: title.replace(/\s{2,}/g, ' '), assigneeId, assigneeIds: ids, priority, due };
}
async function quickTask(status, txt) {
  const q = parseQuickTask(txt);
  if (!q.title) return;
  const ass = q.assigneeIds.length ? q.assigneeIds : ui.fAssignee ? [ui.fAssignee] : [];
  const doc = {
    title: q.title,
    status,
    priority: q.priority,
    due: q.due,
    projectId: ui.fProject || '',
    assigneeIds: ass,
    assigneeId: ass[0] || '',
    notes: '',
    checklist: [],
  };
  if (ass.length) {
    doc.assignedAt = new Date().toISOString();
    doc.assignedBy = ME || '';
    doc.emailPending = true;
    doc.unseenBy = [...ass];
    doc.unseen = true;
  }
  const id = await save('tasks', doc);
  render();
  if (id) {
    toast(`Tarea creada${ass.length ? ' para ' + assNames(doc) : ''}. Tócala para agregar descripción y pasos.`);
    if (ass.some(x => x !== ME)) setTimeout(() => askNotifyTask({ ...doc, id }, ass), 250);
  }
}
function vTareas() {
  if (!ui.tkClosed) ui.tkClosed = { done: matchMedia('(max-width:760px)').matches };
  const proj = ui.fProject ? byId('projects', ui.fProject) : null;
  if (ui.fProject && !proj) ui.fProject = '';
  const showProj = !ui.fProject,
    mk = canMakeTasks();
  const allLk = isLocked('all'),
    pLk = !!proj && isLocked(proj.id);
  const hiddenN = !ui.fProject ? S.tasks.filter(taskHidden).length : 0;
  const list = S.tasks.filter(
    t => (!ui.fProject || t.projectId === ui.fProject) && (!ui.fAssignee || hasP(t, ui.fAssignee)) && !taskHidden(t),
  );
  const pr = { alta: 0, media: 1, baja: 2 };
  const sortT = a => [...a].sort((x, y) => (dueDelta(x) ?? 999) - (dueDelta(y) ?? 999) || (pr[x.priority] ?? 1) - (pr[y.priority] ?? 1));
  const all = projStats('');
  const strip = `<div class="pjstrip"><button class="pj${!ui.fProject ? ' sel' : ''}" data-proj="" style="--p:${all.pct}"><span class="pj-top"><span class="grow"><span class="eyebrow">General</span>${lockHashOf('all') ? LOCK_SVG.replace('<svg', '<svg class="lk"') : ''}</span><span class="pj-pct">${all.pct}%</span></span><span class="pj-name">Todas las tareas</span><span class="pj-sub">${allLk ? 'Protegida con contraseña' : `${all.n - all.c.done} abiertas${all.late ? ` · <b>${all.late} vencidas</b>` : ''}`}</span><span class="pjbar" style="--p:${all.pct}"><i></i></span></button>
    ${sortBy(S.projects, p => p.name)
      .map(p => {
        const st = projStats(p.id);
        return `<button class="pj${ui.fProject === p.id ? ' sel' : ''}" data-proj="${p.id}" style="--p:${st.pct}"><span class="pj-top"><span class="grow"><span class="sw bg${p.color ?? 0}"></span>${p.lockHash ? LOCK_SVG.replace('<svg', '<svg class="lk"') : ''}</span><span class="pj-pct">${st.pct}%</span></span><span class="pj-name">${esc(p.name)}</span><span class="pj-sub">${isLocked(p.id) ? 'Protegido con contraseña' : `${st.c.done} de ${st.n} hechas${st.late ? ` · <b>${st.late} vencidas</b>` : ''}`}</span><span class="pjbar" style="--p:${st.pct}"><i></i></span></button>`;
      })
      .join('')}
    ${mk ? '<button class="pj add" data-act="newProject">+ Nuevo proyecto</button>' : ''}</div>`;
  let hero = '';
  if (proj && pLk) {
    const st = projStats(proj.id);
    hero = `<section class="pjhero" style="--p:${st.pct}"><div class="pjhero-top"><div style="min-width:0;flex:1"><div class="row"><span class="sw bg${proj.color ?? 0}"></span><span class="eyebrow">Proyecto protegido</span></div><h2>${esc(proj.name)}</h2></div><div><div class="big">${st.pct}%<small>avance</small></div></div></div><span class="pjbar" style="--p:${st.pct}"><i></i></span></section>`;
  } else if (proj) {
    const st = projStats(proj.id);
    const own = proj.ownerId && byId('people', proj.ownerId);
    hero = `<section class="pjhero" style="--p:${st.pct}"><div class="pjhero-top"><div style="min-width:0;flex:1"><div class="row"><span class="sw bg${proj.color ?? 0}"></span><span class="eyebrow">Proyecto${own ? ' · encargado: ' + esc(own.name.split(/\s+/)[0]) : ''}</span></div><h2>${esc(proj.name)}</h2>${proj.description ? `<p>${esc(proj.description)}</p>` : ''}</div>
      <div><div class="big">${st.pct}%<small>avance</small></div><div class="row" style="margin-top:10px">${mk ? '<button class="btn sm primary" data-act="projTask">+ Tarea</button>' : ''}<button class="btn sm" data-act="editProject">Editar</button></div></div></div>
      <span class="pjbar" style="--p:${st.pct}"><i></i></span>
      <div class="pjstats"><span><b>${st.c.todo}</b> por hacer</span><span><b>${st.c.doing}</b> en curso</span><span><b>${st.c.review}</b> por revisar</span><span><b>${st.c.done}</b> hechas</span>${st.late ? `<span class="late"><b>${st.late}</b> vencidas</span>` : ''}${st.next ? `<span>Siguiente: <b>${esc(st.next.title)}</b> · ${esc(dueWords(st.next).toLowerCase())}</span>` : ''}</div></section>`;
  }
  const people = sortBy(
    S.people.filter(p => S.tasks.some(t => hasP(t, p.id)) || p.id === ui.fAssignee),
    p => p.name,
  );
  const opn = list.filter(t => t.status !== 'done'),
    lateN = opn.filter(t => dueDelta(t) != null && dueDelta(t) < 0).length,
    revN = list.filter(t => t.status === 'review').length;
  const bar = `<div class="tkbar"><div class="seg" role="group" aria-label="Vista"><button data-tview="kanban" aria-pressed="${ui.taskView === 'kanban'}">Tablero</button><button data-tview="fecha" aria-pressed="${ui.taskView === 'fecha'}">Por fecha</button><button data-tview="persona" aria-pressed="${ui.taskView === 'persona'}">Por persona</button><button data-tview="tabla" aria-pressed="${ui.taskView === 'tabla'}">Tabla</button></div>
    <select class="inline" id="fAssignee" aria-label="Ver tareas de">${[['', 'Tareas de todos'], ...people.map(p => [p.id, 'Tareas de ' + p.name])].map(o => `<option value="${o[0]}" ${ui.fAssignee === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
  let body;
  if (ui.taskView === 'fecha') {
    const g = { late: [], today: [], week: [], later: [], none: [], done: [] };
    list.forEach(t => {
      const d = dueDelta(t);
      if (t.status === 'done') g.done.push(t);
      else if (d == null) g.none.push(t);
      else if (d < 0) g.late.push(t);
      else if (d === 0) g.today.push(t);
      else if (d <= 7) g.week.push(t);
      else g.later.push(t);
    });
    body = `<div class="tklv">${mk ? `<input type="text" class="tkadd" id="tkadd_fecha" data-tkadd="todo" placeholder="+ Nueva tarea y Enter" aria-label="Nueva tarea" autocomplete="off" enterkeyhint="done" style="margin:0">` : ''}
      ${
        [
          ['late', 'Vencidas'],
          ['today', 'Para hoy'],
          ['week', 'Próximos 7 días'],
          ['later', 'Más adelante'],
          ['none', 'Sin fecha'],
          ['done', 'Hechas'],
        ]
          .filter(([k]) => g[k].length)
          .map(([k, l]) =>
            tkGroup(k === 'done' ? 'done' : 'f' + k, l, k === 'done' ? 'done' : null, k === 'done' ? g[k] : sortT(g[k]), { showProj }),
          )
          .join('') || '<section class="panel empty">Ninguna tarea todavía.</section>'
      }</div>`;
  } else if (ui.taskView === 'persona') {
    const groups = [['', null], ...people.map(p => [p.id, p])]
      .map(([id, p]) => [id, p, list.filter(t => (id ? hasP(t, id) : !tAss(t).length))])
      .filter(x => x[2].length);
    body = `<div class="tklv">${
      groups
        .map(([id, p, ts]) => {
          const o = ts.filter(t => t.status !== 'done');
          const l = o.filter(t => dueDelta(t) != null && dueDelta(t) < 0).length;
          return tkGroup(
            'p' + (id || 'none'),
            `${p ? p.name : 'Sin responsable'} · ${o.length} abiertas${l ? ' · ' + l + ' vencidas' : ''}`,
            null,
            sortT(o).concat(ts.filter(t => t.status === 'done')),
            { showProj },
          );
        })
        .join('') || '<section class="panel empty">Ninguna tarea coincide con el filtro.</section>'
    }</div>`;
  } else if (ui.taskView === 'tabla') {
    const rows = [...list].sort(
      (a, b) => (a.status === 'done') - (b.status === 'done') || String(a.due || '9').localeCompare(String(b.due || '9')),
    );
    body = `<section class="panel">${
      rows.length
        ? `<div class="tablewrap"><table><thead><tr><th>Tarea</th><th>Descripción</th><th>Proyecto</th><th>Responsable</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>${rows
            .map(t => {
              const p = byId('projects', t.projectId);
              return `<tr data-task="${t.id}"><td ${t.status === 'done' ? 'style="text-decoration:line-through;color:var(--muted)"' : ''}><b>${esc(t.title)}</b></td><td style="max-width:360px;white-space:pre-wrap;font-size:.86rem">${esc(t.notes || '')}</td><td>${p ? `<span class="chip tc${p.color ?? 0}"><i></i>${esc(p.name)}</span>` : '<span class="muted">—</span>'}</td><td>${tAss(t).length ? `<span class="row" style="flex-wrap:nowrap">${assAvatars(t)} ${esc(tAss(t).map(pName).join(', '))}</span>` : '<span class="muted">—</span>'}</td><td><span class="chip">${esc(TASK_ST.find(k => k[0] === t.status)?.[1] || 'Por hacer')}</span></td><td>${t.due ? `<span class="tk-due${dueDelta(t) < 0 && t.status !== 'done' ? ' late' : ''}">${esc(dueWords(t))}</span>` : '<span class="muted">—</span>'}</td></tr>`;
            })
            .join('')}</tbody></table></div>`
        : '<div class="empty">Ninguna tarea coincide con el filtro.</div>'
    }</section>`;
  } else {
    body = `<div class="tkboard">${TASK_ST.map(([k, l]) => tkGroup(k, l, k, sortT(list.filter(t => (t.status || 'todo') === k)), { add: k, showProj })).join('')}</div>`;
  }
  const lkKey = proj ? proj.id : 'all';
  const lkOn = proj ? pLk : allLk;
  if (lkOn) body = lockPanel(lkKey);
  const lkRow = lockTools(lkKey);
  const hidNote =
    !lkOn && hiddenN
      ? `<p class="small" style="margin:-4px 0 12px">${LOCK_SVG.replace('<svg', '<svg width="13" height="13" style="vertical-align:-2px"')} ${hiddenN} ${hiddenN === 1 ? 'tarea está' : 'tareas están'} en proyectos protegidos. Ábrelos arriba para verlas.</p>`
      : '';
  const noMe =
    !ME && mode === 'live'
      ? `<div class="info" style="margin-bottom:14px"><b>¿Eres líder?</b> Elige tu nombre en la pestaña Tú para crear tareas y aprobarlas desde este teléfono. <button class="linkb" data-go="turno" style="padding:0 4px">Ir a Tú</button></div>`
      : '';
  const empty =
    !S.tasks.length && !S.projects.length
      ? `<section class="panel empty" style="margin-bottom:14px"><b>Empieza con un proyecto</b>Un retiro, Navidad o una remodelación. Divídelo en tareas con responsable, fecha y pasos.${mk ? '<div class="row" style="justify-content:center;margin-top:12px"><button class="btn primary" data-act="newProject">Nuevo proyecto</button></div>' : ''}</section>`
      : '';
  return `<div class="head"><div><h1>Tareas</h1><p>${lkOn ? 'Vista protegida · solo se muestra el avance' : `${opn.length} abiertas${lateN ? ` · <b style="color:var(--bad)">${lateN} vencidas</b>` : ''}${revN ? ` · ${revN} por revisar` : ''}`}</p></div>${mk ? '<div class="row"><button class="btn primary" data-act="newTask">Nueva tarea</button></div>' : ''}</div>
    ${noMe}${empty}${strip}${hero}${lkRow ? `<div class="lockrow">${lkRow}</div>` : ''}${lkOn ? '' : bar}${hidNote}${body}
    ${mk ? `<p class="tkhelp">Al escribir una tarea rápida: <b>@Ana @Luis</b> encargados · <b>!alta</b> prioridad · <b>mañana</b> o <b>15/12</b> fecha. Toca cualquier tarjeta para ver todo y editar.</p><button class="tkfab" data-act="newTask" aria-label="Nueva tarea">+</button>` : ''}`;
}
