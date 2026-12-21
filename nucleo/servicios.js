/* Arca · Visor de PDF, menú, Inicio, Servicios y el PDF del setlist. */
/* ---------- visor de PDF dentro de Arca ---------- */
let pdfjsP = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return (
    pdfjsP ||
    (pdfjsP = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      sc.onload = () => {
        try {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        } catch (e) {}
        res(window.pdfjsLib);
      };
      sc.onerror = () => {
        pdfjsP = null;
        rej(new Error('load'));
      };
      document.head.appendChild(sc);
    }))
  );
}
let pdfView = null;
function closePdf() {
  const r = document.getElementById('pdfRoot');
  if (r) r.remove();
  pdfView = null;
  document.body.style.overflow = '';
}
let DL = null;
async function openPdf(url, title, opt) {
  opt = opt || {};
  closePdf();
  const tok = {};
  pdfView = tok;
  document.body.style.overflow = 'hidden';
  const root = document.createElement('div');
  root.id = 'pdfRoot';
  root.className = 'pdfv';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', title || 'PDF');
  root.innerHTML = `<div class="pdfv-h"><button class="pdfv-x" data-pdfclose aria-label="Cerrar">← Cerrar</button><b class="trunc">${esc(title || 'PDF')}</b><span class="pdfv-n" aria-live="polite">Cargando…</span><button class="pdfv-x pdfv-dl" data-pdfdl hidden>Descargar</button></div><div class="pdfv-b" tabindex="0"></div>`;
  document.body.appendChild(root);
  root.querySelector('[data-pdfclose]').onclick = closePdf;
  root.querySelector('[data-pdfclose]').focus();
  const body = root.querySelector('.pdfv-b'),
    cnt = root.querySelector('.pdfv-n');
  try {
    const [lib, buf] = await Promise.all([loadPdfJs(), url instanceof Blob ? url.arrayBuffer() : fetchAsset(url)]);
    if (pdfView !== tok) return;
    const keep = buf.slice(0);
    const dl = root.querySelector('[data-pdfdl]');
    if (dl) {
      dl.hidden = false;
      dl.onclick = async () => {
        const fn =
          tpClean(opt.file || (title || 'Arca') + '.pdf')
            .replace(/[\\/:*?"<>|]+/g, '-')
            .replace(/\.pdf$/i, '') + '.pdf';
        const blob = new Blob([keep], { type: 'application/pdf' });
        if (DL) {
          try {
            await DL.save({ filename: fn, data: blob });
            toast('Listo: PDF descargado.');
            return;
          } catch (e) {
            if (e && e.code === 'declined') return;
          }
        }
        try {
          const f = new File([blob], fn, { type: 'application/pdf' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            await navigator.share({ files: [f], title: fn });
            return;
          }
        } catch (e) {
          if (e && e.name === 'AbortError') return;
        }
        /* Quien no es de la organización de Ricardo no puede usar la descarga de Claude: le damos un link al archivo para abrirlo en el navegador y guardarlo. */
        try {
          let href = typeof url === 'string' && /^\/(_blob\/|api\/drive\/file)/.test(url) ? url : '';
          if (!href && ASSETS) {
            dl.disabled = true;
            dl.textContent = 'Preparando…';
            const res = await ASSETS.upload(blob, { type: 'application/pdf' });
            href = res.url || assetUrl(res.id);
          }
          if (!href) throw new Error('noasset');
          const a = document.createElement('a');
          a.className = 'pdfv-x pdfv-dl';
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener';
          a.setAttribute('download', fn);
          a.setAttribute('data-raw', '1');
          a.style.textDecoration = 'none';
          a.textContent = 'Abrir para guardar';
          dl.replaceWith(a);
          toast('Toca “Abrir para guardar”. Se abre en el navegador: ahí usa ⋮ → Descargar, o Compartir → WhatsApp.');
        } catch (e) {
          dl.disabled = false;
          dl.textContent = 'Descargar';
          toast('No se pudo descargar aquí. Abre Arca en Chrome (botón ↗ de arriba) e inténtalo ahí.');
        }
      };
    }
    const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
    cnt.textContent = doc.numPages + (doc.numPages === 1 ? ' página' : ' páginas');
    const W = Math.min(body.clientWidth - 16, 960),
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (let i = 1; i <= doc.numPages; i++) {
      if (pdfView !== tok) return;
      const pg = await doc.getPage(i);
      const v0 = pg.getViewport({ scale: 1 });
      const sc = W / v0.width;
      const v = pg.getViewport({ scale: sc * dpr });
      const c = document.createElement('canvas');
      c.width = v.width;
      c.height = v.height;
      c.style.width = Math.round(v.width / dpr) + 'px';
      c.style.height = Math.round(v.height / dpr) + 'px';
      c.setAttribute('aria-label', 'Página ' + i);
      body.appendChild(c);
      await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    }
  } catch (e) {
    if (pdfView !== tok) return;
    cnt.textContent = '';
    body.innerHTML = `<div class="empty" style="color:#F2E8D2"><b style="color:#F2E8D2">No se pudo abrir el PDF</b>${e && e.code === 'lost' ? LOST_MSG : 'Revisa tu conexión e inténtalo de nuevo.'}</div>`;
  }
}
document.addEventListener(
  'click',
  e => {
    const a = e.target.closest && e.target.closest('a[href^="/_blob/"],a[href^="/api/drive/file"]');
    if (!a || a.hasAttribute('data-raw')) return;
    e.preventDefault();
    e.stopPropagation();
    const t = a.getAttribute('data-title') || a.getAttribute('title') || a.textContent.trim();
    openPdf(a.getAttribute('href'), t);
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape' && pdfView) {
      e.stopPropagation();
      closePdf();
    }
  },
  true,
);
function noConn() {
  return `<section class="panel noconn" role="alert">
  <h2>Bienvenido, miembro de Philly</h2>
  <p class="nc-sub"><span class="spark"></span>Ya casi estás listo</p>
  <p>Para entrar a Arca y ver tus turnos, las canciones y los acordes, necesitas tres cosas:</p>
  <ol>
    <li><span><b>Crea tu cuenta de Arca</b> (es gratis). Entra a <b>Arca</b> y regístrate con tu correo. Si ya tienes cuenta, solo inicia sesión.</span></li>
    <li><span><b>Mándale ese mismo correo a Ricardo</b> para que te dé acceso a Arca.</span></li>
    <li><span><b>Vuelve a abrir el enlace de Arca</b> en este mismo teléfono o navegador, con tu sesión de Arca iniciada.</span></li>
  </ol>
  <p class="small">Solo lo haces una vez. Después, Arca abrirá directo con tus turnos.</p>
  <button class="tb" onclick="location.reload()">Ya lo hice, volver a intentar</button></section>`;
}
function renderNav() {
  if (mode !== 'live' || !ME_USER) return;
  const mp = ME && byId('people', ME);
  const al = myAlerts();
  const badge = al.total ? `<span class="nbadge" aria-label="${esc(alertTitle(al))}">${al.total > 9 ? '9+' : al.total}</span>` : '';
  const NL = navList(),
    moreL = NL.slice(4),
    moreOn = moreL.some(([k]) => k === ui.route);
  $('#navItems').innerHTML =
    spaceSwitcher() +
    NL.map(
      ([k, l], i) =>
        `<button class="nav${i >= 4 ? ' nv-x' : ''}" data-go="${k}" ${ui.route === k ? 'aria-current="page"' : ''} ${k === 'turno' && al.total ? `title="${esc(alertTitle(al))}"` : ''}>${k === 'turno' && mp && mp.photo ? `<img class="navph" src="${assetUrl(mp.photo)}" alt="">` : svg(k)}<span>${l}</span>${k === 'turno' ? badge : ''}</button>`,
    ).join('') +
    (moreL.length
      ? `<button class="nav nav-more" data-more aria-haspopup="true" aria-expanded="false" ${moreOn ? 'aria-current="page"' : ''}>${MORE_SVG}<span>Más</span></button>`
      : '');
  moreSheetFill(moreL);
  {
    const mb = document.querySelector('.mbar');
    if (mb) {
      mb.querySelectorAll('.spsw').forEach(x => x.remove());
      const h = spaceSwitcher();
      if (h) mb.insertAdjacentHTML('beforeend', h);
    }
  }
  railScroll();
  const mt = document.querySelector('.mbar .mt');
  if (mt) {
    const b0 = mt.querySelector('.nbadge');
    if (b0) b0.remove();
    if (al.total) mt.insertAdjacentHTML('beforeend', badge);
  }
}
/* Menú del celular: 4 pestañas + "Más", que abre todas las demás en una hoja */
const MORE_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>';
function moreSheetFill(L) {
  let sh = document.getElementById('moreSheet');
  if (!sh) {
    sh = document.createElement('div');
    sh.id = 'moreSheet';
    sh.className = 'moresheet';
    sh.hidden = true;
    document.body.appendChild(sh);
  }
  sh.innerHTML = `<div class="ms-back" data-moreclose></div><div class="ms-card" role="dialog" aria-modal="true" aria-label="Más secciones"><div class="ms-h"><b>Más</b><button class="icon-btn" data-moreclose aria-label="Cerrar">✕</button></div><div class="ms-g">${L.map(([k, l]) => `<button class="ms-i" data-go="${k}" ${ui.route === k ? 'aria-current="page"' : ''}>${svg(k)}<span>${esc(l)}</span></button>`).join('')}</div></div>`;
}
function moreSheet(open) {
  const sh = document.getElementById('moreSheet');
  if (!sh) return;
  clearTimeout(moreSheet.t);
  sh.classList.toggle('cierra', !open && !sh.hidden);
  if (open) sh.hidden = false;
  else moreSheet.t = setTimeout(() => ((sh.hidden = true), sh.classList.remove('cierra')), 150);
  document.querySelectorAll('.nav-more').forEach(b => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
  if (open) {
    const f = sh.querySelector('.ms-i');
    f && f.focus();
  }
}
document.addEventListener(
  'click',
  e => {
    if (!e.target.closest) return;
    if (e.target.closest('[data-more]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const sh = document.getElementById('moreSheet');
      return moreSheet(sh && (sh.hidden || sh.classList.contains('cierra')));
    }
    if (e.target.closest('[data-moreclose]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return moreSheet(false);
    }
    if (e.target.closest('#moreSheet [data-go]')) moreSheet(false);
  },
  true,
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const sh = document.getElementById('moreSheet');
    if (sh && !sh.hidden) moreSheet(false);
  }
});
/* Menú deslizable del celular: deja a la vista la pestaña activa y difumina el borde donde hay más pestañas */
function railEdges() {
  const r = document.querySelector('.rail');
  if (!r) return;
  const can = r.scrollWidth > r.clientWidth + 4;
  r.classList.toggle('more', can && r.scrollLeft + r.clientWidth < r.scrollWidth - 4);
  r.classList.toggle('less', can && r.scrollLeft > 4);
}
function railScroll() {
  const r = document.querySelector('.rail');
  if (!r) return;
  if (!r.dataset.edges) {
    r.dataset.edges = 1;
    r.addEventListener('scroll', railEdges, { passive: true });
    addEventListener('resize', railEdges);
  }
  if (matchMedia('(max-width:760px)').matches) {
    const c = r.querySelector('.nav[aria-current="page"]');
    if (c) {
      const L = c.offsetLeft,
        R = L + c.offsetWidth;
      if (L < r.scrollLeft + 8) r.scrollLeft = Math.max(0, L - 24);
      else if (R > r.scrollLeft + r.clientWidth - 8) r.scrollLeft = R - r.clientWidth + 24;
    }
  }
  railEdges();
}
/* Cambiar de espacio (solo si perteneces a más de uno) */
function spaceSwitcher() {
  if (!SPACES_OK || SPACES.length < 2) return '';
  return `<div class="spsw" role="group" aria-label="Espacio">${SPACES.map(s => `<button type="button" data-sp="${esc(s)}" ${s === SPACE ? 'aria-pressed="true"' : ''}>${esc((SPACE_INFO[s] || { short: s }).short)}</button>`).join('')}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.spsw [data-sp]');
  if (!b) return;
  e.preventDefault();
  switchSpace(b.dataset.sp);
});
function isEmpty() {
  return COLS.every(c => S[c].length === 0);
}

function vInicio() {
  const hour = now.getHours();
  const greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const head = `<div class="head"><div><h1>${greet}</h1><p>${esc(fLong(TODAY).replace(/^./, c => c.toUpperCase()))} · la semana de Philly de un vistazo.</p></div>
    <div class="row">${S.services.some(s => s.sample) || S.people.some(s => s.sample) ? '<button class="btn ghost sm" data-act="clearSamples">Borrar ejemplos</button>' : ''}</div></div>`;
  if (mode === 'loading') return head + `<div class="panel empty"><b>Cargando datos del equipo…</b></div>`;
  if (mode === 'local' && isEmpty()) return noConn();
  if (isEmpty())
    return (
      head +
      `<section class="panel welcome">
    <div><h2>Todos a bordo del Arca</h2><p class="muted" style="margin:.7em 0 0;max-width:52ch">Lo que agregues aquí lo ve tu equipo en vivo. Que nadie falte y que todos tengan con quién servir.</p>
    <ul><li><span class="spark"></span><span><b>Servicios</b> · orden del culto, horarios y tonalidades</span></li><li><span class="spark"></span><span><b>Alabanzas</b> · listas, cifras y el PDF del culto</span></li><li><span class="spark"></span><span><b>Equipos</b> · quién sirve cada día y quién confirmó</span></li><li><span class="spark"></span><span><b>Tareas</b> · proyectos con responsables y fechas</span></li></ul>
    <div class="row">${ADMIN() ? `<button class="btn primary" data-act="newTeam">Crear un equipo</button>` : ''}<button class="btn ghost" data-act="loadSamples">Cargar datos de ejemplo</button></div></div>
    <img src="/img/philly-logo.webp" alt="Philly" width="500" height="275" loading="lazy">
  </section>`
    );

  const nowM = now.getHours() * 60 + now.getMinutes();
  const next = upcomingSvcs().find(s => s.date > TODAY || mins(s.time) + 90 >= nowM);
  let svcPanel;
  if (next) {
    const st = svcStats(next);
    let t = mins(next.time);
    const rows = (next.items || [])
      .filter(i => i.kind !== 'header')
      .slice(0, 7)
      .map(i => {
        const r = `<li><span class="mono muted" style="width:44px">${hhmm(t)}</span><span class="grow trunc">${i.kind === 'song' && i.key ? `<span class="key">${esc(i.key)}</span>` : ''}${esc(i.title)}</span><span class="mono muted">${i.minutes || 0}′</span></li>`;
        t += Number(i.minutes) || 0;
        return r;
      })
      .join('');
    svcPanel = `<section class="panel"><div class="panel-h"><div><h2>${esc(next.title)}</h2><div class="muted" style="font-size:.9rem">Próximo servicio · ${esc(fDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · <span class="mono">${esc(ampm(next.time))}</span>${next.series ? ' · ' + esc(next.series) : ''}</div></div><button class="btn" data-svc="${next.id}">Abrir plan</button></div>
      <ul class="list">${rows || `<li class="muted">${next.virtual ? 'Todavía no hay plan para este culto. Ábrelo para armar el orden.' : 'El orden del servicio está vacío.'}</li>`}</ul>
      ${next.virtual || !(next.items || []).length ? '' : `<div class="totals"><span class="muted">Duración total <b class="mono" style="color:var(--fg);white-space:nowrap">${dur(svcMinutes(next))}</b></span><span class="row"><span class="pill st-confirmado">${st.ok} confirmados</span>${st.pend ? `<span class="pill st-pendiente">${st.pend} pendientes</span>` : ''}${st.no ? `<span class="pill st-declinado">${st.no} declinaron</span>` : ''}</span></div>`}</section>`;
  } else
    svcPanel = `<section class="panel empty"><b>No hay servicios programados</b>Los líderes pueden crear un servicio desde su pestaña Tú.</section>`;

  const soon = addDays(TODAY, 7);
  const tasks = isLocked('all')
    ? []
    : sortBy(
        visTasks().filter(t => t.status !== 'done' && t.due && t.due <= soon),
        t => t.due,
      );
  const taskPanel = `<section class="panel"><div class="panel-h"><h2>Tareas que requieren atención</h2><button class="btn ghost sm" data-go="tareas">Ver todas</button></div>
    ${
      tasks.length
        ? `<ul class="list">${tasks
            .slice(0, 8)
            .map(
              t =>
                `<li class="click" data-task="${t.id}"><span class="prio ${t.priority}" style="width:40px">${esc(t.priority || '')}</span><span class="grow trunc">${esc(t.title)}</span>${assAvatars(t)}<span class="due mono ${t.due < TODAY ? 'late' : ''}">${t.due < TODAY ? 'Vencida · ' : ''}${esc(fDate(t.due, { day: 'numeric', month: 'short' }))}</span></li>`,
            )
            .join('')}</ul>`
        : `<div class="empty">${isLocked('all') ? 'Las tareas están protegidas con contraseña. Ábrelas en Tareas.' : 'Nada vence en los próximos 7 días.'}</div>`
    }</section>`;

  const mon = (() => {
    const d = parse(TODAY);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return iso(d);
  })();
  const wsvcs = svcsBetween(mon, addDays(mon, 6)).filter(s => !s.cancelled);
  const strip = `<div class="weekwrap"><div class="week">${[0, 1, 2, 3, 4, 5, 6]
    .map(i => {
      const ds = addDays(mon, i);
      const its = sortBy(
        [
          ...wsvcs
            .filter(s => s.date === ds)
            .map(s => {
              const st = svcStats(s),
                n = (s.items || []).length + (s.setlist || []).length;
              const txt = s.virtual ? 'Sin plan' : !n ? 'Plan vacío' : st.total ? st.ok + '/' + st.total + ' confirmados' : 'Orden listo';
              return {
                t: s.time || '',
                h: `<button class="it" data-svc="${s.id}"><span class="tm">${esc(ampm(s.time))}</span><span class="nm">${esc(s.title)}</span><span class="st ${n && !s.virtual ? 'ready' : ''}">${txt}</span></button>`,
              };
            }),
          ...S.events
            .filter(x => x.date === ds)
            .map(x => ({
              t: x.start || '',
              h: `<button class="it evt" data-event="${x.id}"><span class="tm">${esc(x.start ? ampm(x.start) : 'Todo el día')}</span><span class="nm">${esc(x.title)}</span></button>`,
            })),
        ],
        x => x.t,
      )
        .map(x => x.h)
        .join('');
      return `<div class="day${ds < TODAY ? ' past' : ''}${ds === TODAY ? ' today' : ''}"><div class="dh"><span class="eyebrow">${ds === TODAY ? 'Hoy' : esc(fDate(ds, { weekday: 'short' }))}</span><b>${parse(ds).getDate()}</b></div>${its || '<span class="none">Libre</span>'}</div>`;
    })
    .join('')}</div></div>`;
  const projs = sortBy(S.projects, p => p.name)
    .map(p => {
      const ts = S.tasks.filter(t => t.projectId === p.id);
      const dn = ts.filter(t => t.status === 'done').length;
      return { p, ts, dn };
    })
    .filter(x => x.ts.length && x.dn < x.ts.length);
  const projPanel = projs.length
    ? `<section class="panel"><div class="panel-h"><h2>Proyectos en curso</h2><button class="btn ghost sm" data-go="tareas">Ver tareas</button></div><ul class="list">${projs.map(({ p, ts, dn }) => `<li class="click" data-proj="${p.id}" data-go="tareas"><span class="sw bg${p.color ?? 0}"></span><span class="grow"><span class="trunc" style="display:block;font-weight:500">${esc(p.name)}</span><span class="pjbar" style="--p:${projStats(p.id).pct}"><i></i></span></span><span class="mono muted">${projStats(p.id).pct}%</span></li>`).join('')}</ul></section>`
    : '';
  const mNow = TODAY.slice(5, 7),
    monthName = parse(TODAY).toLocaleDateString('es', { month: 'long' });
  const act = S.people.filter(p => p.status !== 'inactivo' && bdayMD(p));
  const monthB = sortBy(
    act.filter(p => bdayMD(p).slice(0, 2) === mNow),
    p => bdayMD(p),
  );
  const todayB = act.filter(p => bdayMD(p) === TODAY.slice(5));
  const nextOnes = monthB.length
    ? []
    : sortBy(
        act.map(p => ({ p, d: nextBday(p) })).filter(x => x.d <= addDays(TODAY, 30)),
        x => x.d,
      );
  const bRow = (p, d) => {
    const dd = d || `${TODAY.slice(0, 4)}-${bdayMD(p)}`,
      past = dd < TODAY,
      today = dd === TODAY;
    return `<li class="click ${today ? 'bdtoday' : ''} ${past ? 'bdpast' : ''}" data-person="${p.id}"><span class="bdday">${parse(dd).getDate()}</span><span class="grow trunc" style="font-weight:600">${esc(p.name)}</span><span class="chip">${today ? '¡Hoy!' : past ? 'Ya celebró' : esc(bdayWhen(dd))}</span></li>`;
  };
  const bdayPanel =
    monthB.length || nextOnes.length
      ? `<section class="panel"><div class="panel-h"><h2>${monthB.length ? 'Cumpleañeros de ' + esc(monthName) : 'Próximos cumpleaños'}</h2><span class="muted" style="font-size:.84rem">${monthB.length ? monthB.length + (monthB.length === 1 ? ' persona' : ' personas') : 'Nadie cumple este mes'}</span></div><ul class="list">${monthB.length ? monthB.map(p => bRow(p)).join('') : nextOnes.map(x => bRow(x.p, x.d)).join('')}</ul></section>`
      : '';
  const hbd = todayB.length
    ? `<section class="hbd"><div class="hbd-t"><span class="spark"></span><div><h2>¡Feliz cumpleaños, ${esc(todayB.map(p => p.name.split(/\s+/)[0]).join(' y '))}!</h2><p>Hoy celebramos ${todayB.length > 1 ? 'su vida' : 'tu vida'}. Que Dios ${todayB.length > 1 ? 'los' : 'te'} bendiga en este nuevo año.</p></div></div><div class="row">${todayB.map(p => waBtn(p)).join('')}</div></section>`
    : '';
  const tourHint = (() => {
    let d = false;
    try {
      d = localStorage.getItem('arca.tourHint') === '1';
    } catch (_) {}
    return !d && ME && !tourSeenV()
      ? `<section class="tourhint"><div><b>¿Nuevo en Arca?</b><span>Mira el tour de 1 minuto y aprende dónde está cada cosa.</span></div><button class="btn primary sm" data-tourstart>Ver el tour</button><button class="icon-btn" data-tourhintx aria-label="Cerrar">✕</button></section>`
      : '';
  })();
  return (
    tourHint +
    head +
    avisosRow([
      evHook('vigBanner'),
      evHook('vigSeed'),
      evHook('ventaBanner'),
      evHook('ventaSeed'),
      evHook('fundPanel'),
      evHook('evBanner', false),
      evHook('foodBanner', false),
      evHook('cuBanner'),
    ]) +
    hbd +
    strip +
    `<div class="grid2"><div class="stack">${svcPanel}${taskPanel}</div><div class="stack">${bdayPanel}${projPanel}</div></div>${socialPanel()}`
  );
}

function vServicios() {
  if (ui.serviceId) {
    const s = svcLookup(ui.serviceId);
    if (s) return vServiceDetail(s);
    ui.serviceId = null;
  }
  const tabs = `<div class="seg" role="group" aria-label="Vista"><button data-svctab="planes" aria-pressed="${ui.svcTab === 'planes'}">Planes</button><button data-svctab="horario" aria-pressed="${ui.svcTab === 'horario'}">Horario</button><button data-svctab="rol" aria-pressed="${ui.svcTab === 'rol'}">Rol de voces</button><button data-svctab="setlists" aria-pressed="${ui.svcTab === 'setlists'}">Setlists</button></div>`;
  if (ui.svcTab === 'setlists') return vSetlists(tabs);
  if (ui.svcTab === 'horario') {
    const recs = [...S.recurring].sort(
      (a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || String(a.time).localeCompare(String(b.time)),
    );
    return `<div class="head"><div><h1>Horario semanal</h1><p>Cultos que se repiten. Aparecen solos en Servicios, Inicio y Calendario.</p></div><div class="row">${tabs}<button class="btn primary" data-act="newRec">Nuevo culto recurrente</button></div></div>
      <section class="panel">${recs.length ? `<ul class="list">${recs.map(r => `<li class="click" data-rec="${r.id}"><span class="eyebrow" style="width:92px">${esc(DOW[r.weekday])}</span><span class="mono" style="width:86px">${esc(ampm(r.time))}</span><span class="grow"><span class="trunc" style="display:block;font-weight:600">${esc(r.title)}</span><span class="muted" style="font-size:.84rem">${esc(recRule(r))}</span></span>${r.active === false ? '<span class="chip">Pausado</span>' : ''}</li>`).join('')}</ul>` : '<div class="empty"><b>Sin cultos recurrentes</b>Agrega los cultos fijos de cada semana para no crearlos a mano.</div>'}</section>`;
  }
  if (ui.svcTab === 'rol')
    return `<div class="head"><div><h1>Rol de voces</h1><p>Quién canta y quién dirige en cada culto. Toca un nombre para ver solo sus fechas.</p></div><div class="row">${tabs}</div></div>${vRolVoces()}`;
  if (ui.svcTab === 'canciones') {
    const lastUsed = id => {
      const so = byId('songs', id);
      const used = s => (s.items || []).some(i => i.songId === id) || (s.setlist || []).some(r => so && norm(r.song) === norm(so.title));
      const u = pastSvcs().find(used) || upcomingSvcs().find(used);
      return u ? u.date : '';
    };
    const songs = sortBy(S.songs, x => x.title);
    return `<div class="head"><div><h1>Repertorio</h1><p>Canciones disponibles para armar los planes.</p></div><div class="row">${tabs}<button class="btn primary" data-act="newSong">Nueva canción</button></div></div>
      <section class="panel">${songs.length ? `<div class="tablewrap"><table><thead><tr><th>Título</th><th>Artista</th><th>Nota</th><th>Versión</th><th>Último uso</th></tr></thead><tbody>${songs.map(x => `<tr data-song="${x.id}"><td><b>${esc(x.title)}</b></td><td class="muted">${esc(x.author || '')}</td><td>${x.key ? `<span class="key">${esc(x.key)}</span>` : ''}</td><td>${isUrl(x.url) ? `<a class="yt has ${isAudio(x.url) ? 'aud' : ''}" href="${esc(x.url)}" target="_blank" rel="noopener">${isAudio(x.url) ? 'Audio' : 'Ver'}</a>` : `<a class="yt" href="${esc(ytSearch({ song: x.title, artist: x.author }))}" target="_blank" rel="noopener">Buscar</a>`}</td><td class="mono muted">${esc(fDate(lastUsed(x.id)) || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><b>El repertorio está vacío</b>Agrega las canciones que tu equipo toca para elegirlas al armar cada servicio.</div>'}</section>`;
  }
  const row = s => {
    const st = svcStats(s);
    return `<li class="click${s.cancelled ? ' cancelled' : ''}" data-svc="${s.id}"><div class="datebox"><small>${esc(fDate(s.date, { month: 'short' }))}</small><b>${parse(s.date).getDate()}</b></div>
    <span class="grow"><span class="trunc" style="display:block;font-weight:600">${esc(s.title)}</span><span class="muted" style="font-size:.84rem">${esc(fDate(s.date, { weekday: 'long' }))} · <span class="mono">${esc(ampm(s.time))}</span>${s.series ? ' · ' + esc(s.series) : ''} · ${(s.items || []).filter(i => i.kind !== 'header').length} ${(s.items || []).filter(i => i.kind !== 'header').length === 1 ? 'elemento' : 'elementos'}${(s.setlist || []).length ? ' · ' + s.setlist.length + (s.setlist.length === 1 ? ' alabanza' : ' alabanzas') : ''} · ${dur(svcMinutes(s))}</span></span>
    <span class="row">${s.cancelled ? '<span class="chip">Cancelado</span>' : s.virtual ? '<span class="chip">Sin plan</span>' : ''}${st.total ? `<span class="pill st-confirmado">${st.ok}/${st.total}</span>` : ''}${st.no ? `<span class="pill st-declinado">${st.no} declinaron</span>` : ''}</span></li>`;
  };
  const up = upcomingSvcs(ui.horizon, true),
    past = pastSvcs();
  let wk = '';
  const upRows = up
    .map(s => {
      const d = parse(s.date);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const w = iso(d);
      let h = '';
      if (w !== wk) {
        wk = w;
        h = `<li class="wk"><span class="eyebrow">Semana del ${esc(fDate(w, { day: 'numeric', month: 'long' }))}</span></li>`;
      }
      return h + row(s);
    })
    .join('');
  return `<div class="head"><div><h1>Servicios</h1><p>Planes de cada reunión: orden, horarios y quién sirve.</p></div><div class="row">${tabs}</div></div>
    <div class="stack"><section class="panel"><div class="panel-h"><h2>Próximos</h2><span class="muted">${up.length}</span></div>${up.length ? `<ul class="list">${upRows}</ul><div class="totals" style="justify-content:center"><button class="btn sm" data-act="more">Ver 4 semanas más</button></div>` : '<div class="empty"><b>Sin servicios próximos</b>Agrega tus cultos fijos en la pestaña Horario, o crea un servicio especial.</div>'}</section>
    ${past.length ? `<details class="tcard tfold svcpast" data-fold="svcpast" ${foldAttr('svcpast')}><summary><h2 class="th2">Anteriores</h2><p class="small">${past.length} ${past.length === 1 ? 'culto' : 'cultos'}${past.length > 12 ? ' · se ven los últimos 12' : ''}</p></summary><ul class="list">${past.slice(0, 12).map(row).join('')}</ul></details>` : ''}</div>`;
}

function vServiceDetail(s) {
  if (ui.svcEdit) return vServiceEdit(s);
  const mgrWa = MANAGERS.includes(ME);
  const declined = (s.assignments || []).filter(a => a.personId && a.status === 'declinado');
  const voices = voicesOf(s);
  const others = (s.assignments || []).filter(a => !isVoice(a) && a.personId && a.status !== 'declinado');
  const items = (s.items || []).filter(i => i.kind !== 'header');
  const tasks = S.tasks.filter(x => x.serviceId === s.id && x.status !== 'done');
  const who =
    voices.length || others.length || declined.length
      ? `<section class="tcard"><h2 class="th2">Quién sirve</h2>
      ${voices.length ? `<ul class="tnext">${voices.map(a => `<li><b><span class="vc" style="font-size:1rem"><i style="background:${pColor(a.personId)}"></i>${esc(pName(a.personId))}</span></b><span>${isLead(a) ? '<strong>Dirige</strong>' : 'Voz'}${mgrWa ? ' ' + waAssign(s, a) : ''}</span></li>`).join('')}</ul>` : ''}
      ${others.length ? `<ul class="tnext" style="margin-top:10px">${others.map(a => `<li><b>${esc(pName(a.personId))}</b><span>${esc(a.position || '')}${mgrWa && !voices.some(v => v.personId === a.personId) ? ' ' + waAssign(s, a) : ''}</span></li>`).join('')}</ul>` : ''}${declined.length ? `<div class="info warn" style="margin-top:12px"><b>No pueden ir:</b> ${[...new Set(declined.map(a => pName(a.personId)))].map(esc).join(', ')}</div>` : ''}</section>`
      : '';
  let t = mins(s.time);
  const order = items.length
    ? `<section class="tcard"><h2 class="th2">Orden del culto</h2><ul class="tnext">${items
        .map(i => {
          const r = `<li><b>${esc(hhmm(t))} · ${esc(i.title)}</b>${i.notes ? `<span>${esc(i.notes)}</span>` : ''}</li>`;
          t += Number(i.minutes) || 0;
          return r;
        })
        .join('')}</ul></section>`
    : '';
  return `<div class="turno svcread"><button class="linkb" data-back style="padding-left:0">← Volver</button>
    <div class="turno-top" style="margin-top:6px"><div><h1>${esc(s.title)}</h1><p class="tinfo" style="margin-top:10px">${esc(LDOW[parse(s.date).getDay()].replace(/^./, c => c.toUpperCase()))} ${parse(s.date).getDate()} de ${esc(parse(s.date).toLocaleDateString('es', { month: 'long' }))} · ${esc(ampm(s.time))}</p></div></div>
    ${s.cancelled ? '<div class="info warn" style="margin-bottom:16px">Este culto está cancelado para esta fecha.</div>' : ''}
    <section class="tcard"><h2 class="th2">Canciones</h2>${songsRead(s)}${arpaOk() && (s.setlist || []).length ? `<button class="tb wide" style="margin-top:12px" data-sid="${s.id}" data-act="toArpa">Cargar set en Arpa</button>` : ''}</section>
    ${who}${order}
    ${tasks.length ? `<p class="small">${tasks.length} ${tasks.length === 1 ? 'tarea pendiente' : 'tareas pendientes'} para este culto.</p>` : ''}
    <button class="tb wide" data-act="svcEdit" style="margin-top:6px">Editar culto (canciones, equipo, orden)</button></div>`;
}
function vServiceEdit(s) {
  let t = mins(s.time);
  const items = s.items || [];
  const order = items
    .map((i, idx) => {
      if (i.kind === 'header')
        return `<li class="oi header" data-dix="${idx}" data-mueve="${esc(i.id)}"><span class="t"><span class="grip" data-grip aria-hidden="true"><svg viewBox="0 0 12 20" width="10" height="16" fill="currentColor"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/><circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></svg></span></span><span class="ttl">${esc(i.title)}</span><span class="dur"></span><span class="acts">${itemActs(s, i, idx)}</span></li>`;
      const start = hhmm(t);
      t += Number(i.minutes) || 0;
      return `<li class="oi" data-dix="${idx}" data-mueve="${esc(i.id)}"><span class="t"><span class="grip" data-grip aria-hidden="true"><svg viewBox="0 0 12 20" width="10" height="16" fill="currentColor"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/><circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></svg></span>${start}</span><span class="grow" style="min-width:0"><span class="ttl" style="display:block">${i.kind === 'song' && i.key ? `<span class="key">${esc(i.key)}</span>` : ''}${esc(i.title)}</span>${i.who || i.notes ? `<span class="sub">${i.who ? esc(pName(i.who)) : ''}${i.who && i.notes ? ' · ' : ''}${esc(i.notes || '')}</span>` : ''}</span><span class="dur">${i.minutes || 0} min</span><span class="acts">${itemActs(s, i, idx)}</span></li>`;
    })
    .join('');
  const total = svcMinutes(s);
  const groups = {};
  (s.assignments || []).forEach(a => {
    (groups[a.teamId || ''] ??= []).push(a);
  });
  const teamBlocks = Object.keys(groups)
    .sort((a, b) => (byId('teams', a)?.name || '~').localeCompare(byId('teams', b)?.name || '~'))
    .map(tid => {
      const tm = byId('teams', tid);
      return `<div class="eyebrow" style="padding:12px 18px 4px;display:flex;align-items:center;gap:6px"><span class="sw bg${tm?.color ?? 0}"></span>${esc(tm?.name || 'Sin equipo')}</div>
    <ul class="list">${groups[tid].map(a => `<li>${a.personId ? avatar(a.personId) : '<span class="avatar" style="background:var(--line-strong)">?</span>'}<span class="grow"><span class="trunc" style="display:block">${esc(a.personId ? pName(a.personId) : 'Posición abierta')}</span><span class="muted" style="font-size:.82rem">${esc(a.position)}</span></span>${waAssign(s, a)}<button class="pill st-${a.status}" data-cycle="${a.id}" title="Cambiar estado">${a.status}</button><button class="icon-btn" data-asg="${a.id}" aria-label="Editar asignación">✎</button></li>`).join('')}</ul>`;
    })
    .join('');
  const st = svcStats(s);
  const linked = visTasks().filter(x => x.serviceId === s.id);
  return `<div class="head"><div><div class="row" style="margin-bottom:10px"><button class="btn ghost sm" data-back style="margin-left:-10px">← Servicios</button><button class="btn sm primary" data-act="svcRead">Listo · ver como músico</button></div><h1>${esc(s.title)}</h1><p>${esc(fDate(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))} · ${esc(ampm(s.time))}${s.series ? ' · ' + esc(s.series) : ''}</p></div>
    <div class="row">${s.recurringId ? `<button class="btn ghost" data-act="cancelSvc">${s.cancelled ? 'Restaurar esta fecha' : 'Cancelar esta fecha'}</button>` : ''}<button class="btn" data-act="dupService">${s.recurringId ? 'Copiar orden a la próxima semana' : 'Duplicar a la semana siguiente'}</button>${s.virtual ? '' : '<button class="btn" data-act="editService">Editar</button>'}</div></div>
    ${s.cancelled ? '<div class="info warn" style="margin-bottom:18px">Este culto está cancelado para esta fecha.</div>' : ''}
    ${
      s.virtual
        ? (() => {
            const prev = lastPlanOf(s);
            return `<div class="info gold" style="margin-bottom:18px"><b>Culto recurrente · ${esc(recRule(byId('recurring', s.recurringId) || { weekday: 0 }))}</b><span>Todavía no hay plan para esta fecha. Empieza agregando elementos${prev ? ', o copia el orden del ' + esc(fDate(prev.date, { day: 'numeric', month: 'long' })) + ' con las mismas posiciones abiertas' : ''}.</span>${prev ? '<div><button class="btn sm primary" data-act="fromPrev">Copiar orden anterior</button></div>' : ''}</div>`;
          })()
        : ''
    }
    ${s.notes ? `<div class="panel panel-b" style="margin-bottom:20px;white-space:pre-wrap">${esc(s.notes)}</div>` : ''}
    <div class="grid2"><div class="stack"><section class="panel"><div class="panel-h"><h2>Orden del servicio</h2><div class="row"><button class="btn sm" data-add="song">+ Canción</button><button class="btn sm" data-add="item">+ Elemento</button><button class="btn sm ghost" data-add="header">+ Encabezado</button>${(s.items || []).length ? `<button class="btn sm ghost clr" data-sid="${s.id}" data-clear="items">Vaciar</button>` : ''}</div></div>
      ${items.length ? `<ol class="order" data-drag="items" data-sid="${s.id}">${order}</ol><div class="totals"><span class="muted">Termina aprox. <b class="mono" style="color:var(--fg)">${hhmm(mins(s.time) + total)}</b></span><span class="muted">Total <b class="mono" style="color:var(--fg)">${dur(total)}</b></span></div>` : '<div class="empty"><b>El orden está vacío</b>Agrega canciones y elementos; los horarios se calculan solos desde la hora de inicio.</div>'}
    </section>${setlistPanel(s)}</div>
    <div class="stack"><section class="panel"><div class="panel-h"><div><h2>Equipo</h2>${st.total ? `<div class="muted" style="font-size:.84rem">${st.ok} de ${st.total} confirmados</div>` : ''}</div><div class="row">${s.recurringId && st.total ? `<button class="btn sm ghost" data-act="saveLineup" title="Usar a estas personas en todos los cultos de este día">Fijar para todos los ${esc(DOW[parse(s.date).getDay()].toLowerCase())}</button>` : ''}<button class="btn sm primary" data-act="addAsg">Programar</button></div></div>
      ${st.total ? teamBlocks : '<div class="empty">Nadie programado todavía. ¿Quién sirve en este servicio?</div>'}</section>
      ${linked.length ? `<section class="panel"><div class="panel-h"><h2>Tareas del servicio</h2></div><ul class="list">${linked.map(x => `<li class="click" data-task="${x.id}"><span class="grow trunc" ${x.status === 'done' ? 'style="text-decoration:line-through;color:var(--muted)"' : ''}>${esc(x.title)}</span>${assAvatars(x)}<span class="chip">${esc(TASK_ST.find(k => k[0] === x.status)?.[1] || '')}</span></li>`).join('')}</ul></section>` : ''}</div></div>`;
}
const DRIVE_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 3h7l6 10.5-3.5 6h-12L2.5 13.5z"/><path d="M8.5 3 15 13.5H2.5M15.5 3 9 13.5M6 19.5l3-6h12.5"/></svg>';
const isDrive = u => /^https:\/\/(drive|docs)\.google\.com\//i.test(String(u || '').trim());
function sheetRows(svc) {
  const rows = svc.setlist || [];
  const opt = (list, v) =>
    `<option value="">—</option>` + list.map(n => `<option value="${n}" ${v === n ? 'selected' : ''}>${n}</option>`).join('');
  return rows
    .map(
      (r, i) => `<tr data-dix="${i}" data-mueve="${esc(r.id)}">
      <td class="n"><span class="grip" data-grip aria-hidden="true"><svg viewBox="0 0 12 20" width="10" height="16" fill="currentColor"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/><circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></svg></span>${i + 1}</td>
      <td><input type="text" class="song" id="sl_${r.id}_song" data-sid="${svc.id}" data-sl="${r.id}" data-f="song" value="${esc(r.song)}" list="songList" placeholder="Nombre de la canción" aria-label="Canción ${i + 1}"></td>
      <td><input type="text" id="sl_${r.id}_artist" data-sid="${svc.id}" data-sl="${r.id}" data-f="artist" value="${esc(r.artist)}" placeholder="Artista" aria-label="Artista de la canción ${i + 1}"></td>
      <td><div class="vcell"><input type="text" id="sl_${r.id}_version" data-sid="${svc.id}" data-sl="${r.id}" data-f="version" value="${esc(r.version)}" placeholder="YouTube o audio en Drive" aria-label="Versión de la canción ${i + 1}"><a class="yt ${isUrl(r.version) ? (isAudio(r.version) ? 'has aud' : 'has') : ''}" href="${esc(isUrl(r.version) ? r.version : ytSearch(r))}" target="_blank" rel="noopener" title="${isUrl(r.version) ? (isAudio(r.version) ? 'Escuchar el audio' : 'Abrir el video en YouTube') : 'Buscar esta canción en YouTube'}">${isUrl(r.version) ? (isAudio(r.version) ? 'Audio' : 'Ver') : 'Buscar'}</a></div>${(() => {
        const so = S.songs.find(x => norm(x.title) === norm(r.song));
        const vs = songVersions(so);
        if (vs.length < 2) return '';
        const cur = rowVer(r, so);
        return `<select class="vsel" data-sid="${svc.id}" data-sl="${r.id}" data-f="verId" aria-label="Elegir versión de la canción ${i + 1}">${vs.map(v => `<option value="${esc(v.id)}" ${cur && cur.id === v.id ? 'selected' : ''}>Versión: ${esc(verTitle(v))}${v.pdfs.length ? ' · PDF ' + v.pdfs.map(x => x.key || '?').join(' ') : ''}</option>`).join('')}</select>`;
      })()}</td>
      <td><select id="sl_${r.id}_key" data-sid="${svc.id}" data-sl="${r.id}" data-f="key" aria-label="Nota de la canción ${i + 1}">${opt(NOTAS, r.key)}</select></td>
      <td><div class="vcell"><input type="text" id="sl_${r.id}_cifra" data-sid="${svc.id}" data-sl="${r.id}" data-f="cifra" value="${esc(r.cifra)}" placeholder="Link de Cifra Club o LaCuerda" aria-label="Cifra de la canción ${i + 1}"><a class="cf ${isUrl(r.cifra) ? 'has' : ''}" href="${esc(isUrl(r.cifra) ? r.cifra : cfSearch(r))}" target="_blank" rel="noopener" title="${isUrl(r.cifra) ? 'Abrir la cifra en Cifra Club' : 'Buscar la cifra en Cifra Club'}">${isUrl(r.cifra) ? 'Abrir' : 'Buscar'}</a></div></td>
      <td><select id="sl_${r.id}_voice" class="voz-${esc(r.voice || '')}" data-sid="${svc.id}" data-sl="${r.id}" data-f="voice" aria-label="Voz de la canción ${i + 1}">${opt(VOCES, r.voice)}</select></td>
      <td><div class="vcell"><input type="text" id="sl_${r.id}_drive" data-sid="${svc.id}" data-sl="${r.id}" data-f="drive" value="${esc(r.drive)}" placeholder="Link de Drive" aria-label="Link de Google Drive de la canción ${i + 1}">${isUrl(r.drive) ? `<a class="drv has" href="${esc(r.drive)}" target="_blank" rel="noopener" title="Abrir en Google Drive">${DRIVE_SVG}</a>` : ''}${pdfCell(svc, r)}</div></td>
      <td class="racts"><button class="icon-btn" data-sid="${svc.id}" data-sldel="${r.id}" aria-label="Quitar canción">✕</button></td></tr>`,
    )
    .join('');
}
const CLIP_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l8-8"/></svg>';
function pdfCell(svc, r) {
  const has = r.pdf && r.pdf.id;
  const off = has && r.pdfKey && r.key && normKey(r.pdfKey) !== r.key;
  if (has)
    return `<a class="pdfc ${off ? 'warn' : ''}" href="${assetUrl(r.pdf.id)}" data-title="${esc(r.song || 'PDF')}" title="${off ? esc('Este PDF está en ' + r.pdfKey + ' y la nota ahora es ' + r.key + '. Sube uno nuevo.') : esc(r.pdf.name || 'PDF adjunto')}">${off ? 'PDF ' + esc(r.pdfKey) + ' ⚠' : 'PDF'}</a>${ASSETS ? `<button class="icon-btn" data-sid="${svc.id}" data-pdfrm="${r.id}" aria-label="Quitar el PDF de esta canción" title="Quitar PDF">✕</button>` : ''}`;
  const so = r.song && r.key && S.songs.find(x => norm(x.title) === norm(r.song));
  const tpb =
    ASSETS && so && (rowVer(r, so) || { pdfs: [] }).pdfs.some(x => x.key !== r.key)
      ? `<button class="pdfc" data-tpose="${svc.id}|${r.id}" title="Crear el PDF en ${esc(r.key)} desde otro tono">Transponer a ${esc(r.key)}</button>`
      : '';
  return (
    tpb +
    (ASSETS
      ? `<label class="drv${r.song && r.key ? ' miss' : ''}" title="Adjuntar el PDF (o una foto) de la cifra">${CLIP_SVG}${r.song && r.key ? `<span>Falta PDF en ${esc(r.key)}</span>` : ''}<input type="file" accept="application/pdf,image/png,image/jpeg" data-sid="${svc.id}" data-pdfup="${r.id}" hidden></label>`
      : '')
  );
}
const setSig = svc => (svc.setlist || []).map(r => r.id + ':' + ((r.pdf && r.pdf.id) || '')).join(',');
function setPdfBar(svc) {
  const n = (svc.setlist || []).length;
  if (!n) return '';
  const sp = svc.setPdf,
    withPdf = (svc.setlist || []).filter(r => r.pdf && r.pdf.id).length;
  if (!sp && !ASSETS) return '';
  const stale = sp && sp.sig !== setSig(svc);
  return `<div class="setpdf"><span class="grow">${sp ? `<b style="color:var(--fg)">PDF del culto</b> · ${sp.pages || ''} páginas${stale ? ' · <span class="stale">la lista cambió, vuelve a armarlo</span>' : ''}` : `${withPdf} de ${n} canciones con PDF adjunto`}${(() => {
    const miss = (svc.setlist || []).filter(r => r.song && !(r.pdf && r.pdf.id));
    return miss.length
      ? `<span class="miss-l">Falta: ${miss.map(r => esc(r.song) + (r.key ? ' (' + esc(r.key) + ')' : '')).join(', ')}</span>`
      : '';
  })()}</span>
    ${sp ? `<a class="btn sm primary" href="${assetUrl(sp.id)}" data-title="${esc(svc.title)} · todas las canciones">Ver PDF del culto</a>` : ''}${ASSETS ? `<button class="btn sm" data-sid="${svc.id}" data-act="buildPdf" ${withPdf ? '' : 'disabled'}>${sp ? 'Volver a armar' : 'Armar PDF del culto'}</button>` : ''}</div>`;
}
function assetErr(e) {
  const c = e && e.code;
  if (c === 'too_large' && DRIVE_CONNECTED)
    toast('El archivo pesa más de 4 MB. Comprímelo (por ejemplo en ilovepdf.com) e inténtalo de nuevo.');
  else if (c === 'drive_not_connected') toast('Google Drive no está conectado. Pulsa “Conectar Google Drive”.');
  else if (c === 'too_large') toast('El archivo pesa más de 20 MB. Guárdalo más liviano e inténtalo de nuevo.');
  else if (c === 'unsupported_type') toast('Solo se aceptan PDF, JPG o PNG.');
  else if (c === 'quota_or_state') toast('Se llenó el espacio de archivos de la app. Quita PDFs viejos.');
  else if (c === 'not_granted' || c === 'capability_disabled') toast('No tienes permiso para subir archivos aquí.');
  else if (c === 'upload_failed' && /invalid_grant|caduc/i.test(e.message || '')) {
    DRIVE_CONNECTED = false;
    toast('El permiso de Google Drive caducó. Pulsa “Conectar Google Drive” (arriba) y vuelve a subir el PDF.');
  } else if (c === 'upload_failed' || c === 'drive_not_connected')
    toast('No se pudo subir: ' + String(e.message || 'error de Drive').slice(0, 160));
  else toast('No se pudo subir el archivo. Inténtalo de nuevo.' + (e && e.message ? ' (' + String(e.message).slice(0, 80) + ')' : ''));
}
async function uploadRowPdf(sid, rid, file) {
  if (!ASSETS || !file) return;
  const type = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? 'application/pdf' : file.type;
  if (!['application/pdf', 'image/png', 'image/jpeg'].includes(type)) {
    toast('Sube un PDF o una foto (JPG o PNG).');
    return;
  }
  toast('Subiendo ' + file.name + '…');
  let res;
  try {
    res = await ASSETS.upload(file, { type });
  } catch (e) {
    assetErr(e);
    return;
  }
  const svc = svcLookup(sid);
  if (!svc) return;
  const rows = (svc.setlist || []).map(r =>
    r.id === rid ? { ...r, pdf: { id: res.id, type: res.contentType || type, name: file.name }, pdfKey: r.key || '' } : r,
  );
  await setRows(svc, rows);
  const r = rows.find(x => x.id === rid);
  const so = r && S.songs.find(x => norm(x.title) === norm(r.song));
  if (so) await save('songs', withSongPdf(so, r.key, r.pdf, (rowVer(r, so) || {}).id));
  toast('PDF adjuntado a “' + (r ? r.song : 'la canción') + '”.');
}
let pdfLibP = null;
function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return (
    pdfLibP ||
    (pdfLibP = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
      sc.onload = () => res(window.PDFLib);
      sc.onerror = () => {
        pdfLibP = null;
        rej(new Error('load'));
      };
      document.head.appendChild(sc);
    }))
  );
}
async function buildSetPdf(svc) {
  const rows = svc.setlist || [];
  if (!rows.some(r => r.pdf && r.pdf.id)) {
    toast('Primero adjunta el PDF de al menos una canción (botón del clip).');
    return;
  }
  toast('Armando el PDF del culto…');
  let L;
  try {
    L = await loadPdfLib();
  } catch (e) {
    toast('No se pudo cargar el generador de PDF. Revisa tu conexión.');
    return;
  }
  const { PDFDocument, StandardFonts, rgb } = L;
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica),
    bold = await out.embedFont(StandardFonts.HelveticaBold);
  const W = 612,
    H = 792,
    gray = rgb(0.38, 0.4, 0.45),
    ink = rgb(0.07, 0.08, 0.11);
  const clean = x =>
    String(x ?? '')
      .replace(/→/g, '->')
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/[^\x20-\x7E -ÿ]/g, '');
  const fit = (t, f, sz, max) => {
    t = clean(t);
    if (f.widthOfTextAtSize(t, sz) <= max) return t;
    while (t && f.widthOfTextAtSize(t + '...', sz) > max) t = t.slice(0, -1);
    return t + '...';
  };
  const parts = [];
  let failed = 0;
  for (const r of rows) {
    if (!r.pdf || !r.pdf.id) {
      parts.push({ r, n: 0 });
      continue;
    }
    try {
      const buf = await fetchAsset(assetUrl(r.pdf.id));
      if ((r.pdf.type || '').includes('pdf')) {
        const src = await PDFDocument.load(buf, { ignoreEncryption: true });
        parts.push({ r, src, n: src.getPageCount() });
      } else {
        const img = (r.pdf.type || '').includes('png') ? await out.embedPng(buf) : await out.embedJpg(buf);
        parts.push({ r, img, n: 1 });
      }
    } catch (e) {
      failed++;
      parts.push({ r, n: 0, err: true });
    }
  }
  // cover (index)
  const per = 17,
    coverPages = Math.max(1, Math.ceil(rows.length / per));
  let pageNo = coverPages + 1;
  parts.forEach(p => {
    p.start = p.n ? pageNo : 0;
    pageNo += p.n;
  });
  for (let c = 0; c < coverPages; c++) {
    const pg = out.addPage([W, H]);
    let y = H - 64;
    if (c === 0) {
      pg.drawText(fit(svc.title, bold, 22, W - 100), { x: 50, y, size: 22, font: bold, color: ink });
      y -= 20;
      pg.drawText(
        fit(
          fDate(svc.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (svc.time ? ' · ' + ampm(svc.time) : ''),
          font,
          11,
          W - 100,
        ),
        { x: 50, y, size: 11, font, color: gray },
      );
      y -= 34;
    }
    const hd = [
      ['#', 50],
      ['Canción', 74],
      ['Nota', 330],
      ['Voz', 372],
      ['Pág.', 530],
    ];
    hd.forEach(([t, x]) => pg.drawText(t, { x, y, size: 8.5, font: bold, color: gray }));
    y -= 8;
    pg.drawLine({ start: { x: 50, y }, end: { x: W - 50, y }, thickness: 0.6, color: rgb(0.85, 0.86, 0.88) });
    y -= 20;
    parts.slice(c * per, (c + 1) * per).forEach((p, k) => {
      const r = p.r,
        i = c * per + k;
      pg.drawText(String(i + 1), { x: 50, y, size: 11, font, color: gray });
      pg.drawText(fit(r.song, bold, 12, 245), { x: 74, y, size: 12, font: bold, color: ink });
      const sub = [r.artist, r.voice].filter(Boolean).join(' · ');
      if (sub) pg.drawText(fit(sub, font, 9, 245), { x: 74, y: y - 13, size: 9, font, color: gray });
      pg.drawText(clean(r.key || '-'), { x: 330, y, size: 12, font: bold, color: ink });
      pg.drawText(fit(r.voice || '-', font, 10, 150), { x: 372, y, size: 10, font, color: ink });
      pg.drawText(p.start ? String(p.start) : p.err ? 'error' : 'sin PDF', {
        x: 530,
        y,
        size: p.start ? 11 : 9,
        font,
        color: p.start ? ink : rgb(0.56, 0.35, 0),
      });
      y -= 38;
    });
  }
  for (const p of parts) {
    if (p.src) {
      (await out.copyPages(p.src, p.src.getPageIndices())).forEach(pg => out.addPage(pg));
    } else if (p.img) {
      const pg = out.addPage([W, H]);
      const m = 24,
        s = Math.min((W - 2 * m) / p.img.width, (H - 2 * m) / p.img.height);
      const w = p.img.width * s,
        h = p.img.height * s;
      pg.drawImage(p.img, { x: (W - w) / 2, y: H - m - h, width: w, height: h });
    }
  }
  const bytes = await out.save();
  const blob = new Blob([bytes], { type: 'application/pdf' });
  let res;
  try {
    res = await ASSETS.upload(blob, { type: 'application/pdf' });
  } catch (e) {
    assetErr(e);
    return;
  }
  const fresh = svcLookup(svc.id) || svc;
  const old = fresh.setPdf && fresh.setPdf.id;
  await save('services', { ...fresh, setPdf: { id: res.id, sig: setSig(fresh), pages: out.getPageCount(), at: new Date().toISOString() } });
  if (old && old !== res.id)
    try {
      await ASSETS.delete(old);
    } catch (e) {}
  render();
  toast(
    `PDF del culto listo: ${out.getPageCount()} páginas.${failed ? ` ${failed} archivo(s) no se pudieron leer.` : ''} Toca “Ver PDF del culto”.`,
  );
}
