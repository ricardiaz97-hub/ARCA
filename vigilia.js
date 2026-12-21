/* ===== Vigilia “Permanecemos” (Philly, viernes 18 dic 2026, 6:00 p. m. – 12:00 a. m.) =====
   Cada número de Philly es un servicio propio (colección 'services') con grupo VIG.grupo, su hora, su setlist y su equipo.
   - “Crear la vigilia” (solo admins): crea los números que falten con el equipo armado en el tablero, buscando a cada
     persona por su nombre. Después se cargan las canciones en cada servicio como siempre.
   - Desde las 5:30 p. m. del día, quien toca ve arriba en Inicio y en Tú: “Tienes que tocar en …”, un contador hasta la
     hora del número, sus canciones y “Revisa el listado aquí” (ruta #vigilia, la escaleta completa).
   - La asistencia, los avisos al teléfono y el aviso de “ya sirve en otro culto ese día” tratan la vigilia como uno solo
     (ver asistencia.js, push.js, api/push/send.js y nucleo/servicios.js, buscan “grupo”). */
const VIG = { grupo: 'vigilia2026', date: '2026-12-18', title: 'Vigilia · Permanecemos', showFrom: '17:30', start: 18 * 60 };
/* [número, inicio (min desde las 6 p. m.), minutos, nombre, con quién, es de Philly] */
const VIG_ESC = [
  [1, 0, 5, 'Oración y alabanza de inicio', '', 1],
  [2, 5, 30, 'Tiempo de alabanza', '', 1],
  [3, 35, 10, 'Ofrenda', 'Ps. Ismael Alas', 1],
  [4, 45, 40, 'Predicación', 'Ps. Lino Alas'],
  [5, 85, 10, 'Ministración', 'Ps. Andrés', 1],
  [6, 95, 10, 'Alabanza', '', 1],
  [7, 105, 15, 'Drama de sombras', 'Taber Kids'],
  [8, 120, 30, 'Receso', ''],
  [9, 150, 15, 'Tiempo de alabanza', '', 1],
  [10, 165, 40, 'Predicación', 'Ps. Ismael Alas'],
  [11, 205, 5, 'Ofrenda', 'Ps. Ismael', 1],
  [12, 210, 10, 'Ministración', 'Ps. Armando', 1],
  [13, 220, 30, 'Santa Cena', 'Ps. Isma', 1],
  [null, 250, 10, 'Drama', 'JEV'],
  [14, 260, 20, 'Alabanza', '', 1],
  [15, 280, 40, 'Predicación (testimonio)', 'Samuel Montalván'],
  [16, 320, 10, 'Ministración', 'Samuel', 1],
  [17, 330, 30, 'Fogata y pirotecnia', 'Ps. Isma', 1],
];
/* Equipo por turno, como quedó en el tablero. En las ministraciones se suma Mario (piano y voz). */
const VIG_T = [
  [
    0,
    120,
    [
      ['Andrés Santos', 'Dirige'],
      ['Yesy Amaya', 'Coro'],
      ['Milena Panameño', 'Coro'],
      ['Rebeca Alas', 'Coro'],
      ['Armando Bonifacio', 'Coro'],
      ['Ricardo Vega', 'Guitarra'],
      ['Connie López', 'Guitarra acústica'],
      ['Mauricio Panameño', 'Bajo'],
      ['Julio Argueta', 'Batería'],
      ['Diego Flores', 'Teclado'],
      ['Cristian Rodríguez', 'Percusión'],
    ],
    1,
  ],
  [
    120,
    240,
    [
      ['Andrés Santos', 'Dirige'],
      ['Yesy Amaya', 'Coro'],
      ['Rebeca Alas', 'Coro'],
      ['Estefanía Trejo', 'Coro'],
      ['Ricardo Vega', 'Guitarra'],
      ['Mauricio Panameño', 'Bajo'],
      ['Julio Argueta', 'Batería'],
      ['Diego Flores', 'Teclado'],
    ],
    0,
  ],
  [
    240,
    999,
    [
      ['Andrés Santos', 'Dirige'],
      ['Yesy Amaya', 'Coro'],
      ['Milena Panameño', 'Coro'],
      ['Estefanía Trejo', 'Coro'],
      ['Gaby Amaya', 'Coro'],
      ['Ricardo Vega', 'Guitarra'],
      ['Connie López', 'Guitarra acústica'],
      ['Mauricio Panameño', 'Bajo'],
      ['Julio Argueta', 'Batería (tentativo)'],
      ['Diego Flores', 'Teclado'],
    ],
    1,
  ],
];
const vigClock = hhmm => ampm(hhmm).replace(/ [ap]\. m\.$/, '');
const vigHHMM = m => {
  const t = VIG.start + m;
  return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
};
const vigAt = hhmm => {
  const [h, m] = String(hhmm || '0:0')
    .split(':')
    .map(Number);
  return new Date(+VIG.date.slice(0, 4), +VIG.date.slice(5, 7) - 1, +VIG.date.slice(8, 10), h, m || 0);
};
const vigSvcs = () =>
  (S.services || []).filter(s => s.grupo === VIG.grupo && !s.cancelled).sort((a, b) => (Number(a.vigMin) || 0) - (Number(b.vigMin) || 0));
const vigStart = s => vigAt(vigHHMM(Number(s.vigMin) || 0));
const vigEnd = s => new Date(vigStart(s).getTime() + (Number(s.vigDur) || 10) * 60000);
const vigMgr = () => SPACE === 'philly' && !!ME && (ADMIN() || MANAGERS.includes(ME));
const vigMine = s => (s.assignments || []).filter(a => a.personId === ME && a.status !== 'declinado');

/* Busca a la persona por su nombre en Personas (nombre y apellido; si no, solo el nombre si es único) */
function vigFind(name) {
  const L = (S.people || []).filter(p => p.status !== 'inactivo'),
    tk = norm(name).split(/\s+/);
  const all = L.filter(p => tk.every(t => norm(p.name).split(/\s+/).includes(t)));
  if (all.length) return all[0];
  const one = L.filter(p => norm(p.name).split(/\s+/)[0] === tk[0]);
  return one.length === 1 ? one[0] : null;
}
function vigLineup(min, title) {
  const t = VIG_T.find(x => min >= x[0] && min < x[1]);
  const L = [...t[2]];
  if (t[3] && /^Ministraci/.test(title)) L.push(['Mario Ortiz', 'Piano y voz']);
  return L;
}

/* ---------- Crear los números (solo admins) ---------- */
function vigSeed() {
  if (!vigMgr() || TODAY > VIG.date) return '';
  const have = vigSvcs().length,
    total = VIG_ESC.filter(r => r[5]).length;
  if (have >= total) return '';
  return `<button type="button" class="vt-seed" data-vigx="seed"><span class="vt-seed-ic" aria-hidden="true">🕯️</span><span class="vt-seed-tx"><b>${have ? 'Completar la vigilia' : 'Crear la vigilia'}</b><span>Crea los ${total} números de Philly con su hora y su equipo. Este botón solo lo ven los líderes.</span></span><span class="vt-seed-go" aria-hidden="true">+</span></button>`;
}
async function vigCreate() {
  if (!vigMgr()) return;
  const have = new Set(vigSvcs().map(s => Number(s.vigNo)));
  const miss = new Set();
  let n = 0;
  for (const [no, min, dur, title, withWho, ph] of VIG_ESC) {
    if (!ph || have.has(no)) continue;
    const assignments = vigLineup(min, title).map(([name, pos]) => {
      const p = vigFind(name);
      if (!p) miss.add(name);
      return { id: uid(), teamId: '', position: pos, personId: p ? p.id : '', status: 'pendiente' };
    });
    const ok = await save('services', {
      title: `Vigilia · ${no}. ${title}`,
      date: VIG.date,
      time: vigHHMM(min),
      series: 'Vigilia',
      grupo: VIG.grupo,
      vigNo: no,
      vigMin: min,
      vigDur: dur,
      notes: `${VIG.title}. Número ${no}: ${title}${withWho ? ' con ' + withWho : ''} (${dur} min).`,
      items: [],
      setlist: [],
      assignments,
      lineupOff: true,
    });
    if (ok) n++;
    else break;
  }
  toast(
    n
      ? `Listo: se crearon ${n} números.${miss.size ? ' No encontré en Personas a: ' + [...miss].join(', ') + '. Quedaron como lugar libre.' : ''}`
      : 'No se creó nada.',
  );
  render();
}

/* ---------- Banner grande (Inicio y Tú) y portada de la página: “Lo siguiente” y “Te toca tocar” ---------- */
let VIG_KEY = '';
function vigNext() {
  const now = new Date();
  return vigSvcs().filter(s => vigMine(s).length && vigEnd(s) > now);
}
const vigName = s => String(s.title || '').replace(/^Vigilia · \d+\. /, '');
/* Todas las partes del programa con su hora (si el número ya existe, manda su hora y duración) */
function vigParts() {
  const by = new Map(vigSvcs().map(s => [Number(s.vigNo), s]));
  return VIG_ESC.map(([no, min, dur, title, , ph]) => {
    const s = ph ? by.get(no) || null : null,
      time = (s && s.time) || vigHHMM(min),
      d = (s && Number(s.vigDur)) || dur,
      at = vigAt(time);
    return { no, title, ph: !!ph, s, time, dur: d, at, end: new Date(at.getTime() + d * 60000) };
  });
}
const vigOver = () => new Date() >= vigAt('23:59');
function vigState() {
  const now = new Date(),
    P = vigParts();
  return { P, cur: P.find(x => now >= x.at && now < x.end) || null, next: P.find(x => x.at > now) || null };
}
/* Cuenta regresiva: días si falta mucho, si no h:mm:ss */
function vigLeftTo(d) {
  const ms = d - new Date();
  if (ms <= 0) return 'Ahora';
  const t = Math.ceil(ms / 1000),
    D = Math.floor(t / 86400),
    h = Math.floor((t % 86400) / 3600),
    m = Math.floor((t % 3600) / 60),
    x = t % 60,
    p = v => String(v).padStart(2, '0');
  return D ? `${D} ${D === 1 ? 'día' : 'días'}${h ? ` y ${h} h` : ''}` : (h ? h + ':' + p(m) : m) + ':' + p(x);
}
const vigCd = d => `<b class="vgh-cd" data-vigat="${d.getTime()}">${esc(vigLeftTo(d))}</b>`;
function vigHero(page) {
  const { cur, next } = vigState(),
    now = new Date(),
    started = now >= vigAt(vigHHMM(0));
  const L = ME ? vigNext() : [],
    m = L[0],
    pos = m
      ? [
          ...new Set(
            vigMine(m)
              .map(a => a.position)
              .filter(Boolean),
          ),
        ].join(' · ')
      : '';
  const songs = m ? (m.setlist || []).filter(r => r.song) : [],
    ch = typeof evChords === 'function';
  const nx = !started
    ? `<p class="vgh-l">Empieza en</p>${vigCd(vigAt(vigHHMM(0)))}<p class="vgh-n"><span>Lo primero</span>${esc(VIG_ESC[0][3])} · ${esc(ampm(vigHHMM(0)))}</p>`
    : `${cur ? `<p class="vgh-l">Ahora</p><p class="vgh-big">${esc(cur.title)}</p>` : ''}${next ? `<p class="vgh-n"><span>El siguiente punto es</span>${esc(next.title)} · ${esc(ampm(next.time))} · faltan ${vigCd(next.at)}</p>` : '<p class="vgh-n"><span>Último punto</span>Gracias por permanecer.</p>'}`;
  const mine = m
    ? `<div class="vgh-me"><p class="vgh-l">Te toca tocar en</p><p class="vgh-mt"><span class="vig-no">${esc(m.vigNo)}</span>${esc(vigName(m))}</p>
      <p class="vgh-ms">${esc(ampm(m.time))}${pos ? ' · ' + esc(pos) : ''} · ${vigStart(m) > now ? 'faltan ' + vigCd(vigStart(m)) : '<b class="vgh-cd">¡Ahora! Estás en el escenario</b>'}</p>
      ${songs.length ? `<ol class="vig-songs">${songs.map(r => `<li><b>${esc(r.song)}</b>${r.key ? ` <span class="vig-key">${esc(r.key)}</span>` : ''}${page && ch ? ' ' + evChords(m, r, 'btn sm ghost') : ''}</li>`).join('')}</ol>` : ''}
      <div class="vgh-bt">${page ? '' : '<button class="btn" data-go="vigilia">Mira el listado aquí</button>'}<button class="btn primary" data-go="vigilia" data-vigme="${esc(m.id)}">Ver mi número en el programa ↓</button></div></div>`
    : '';
  return `<section class="vgh${page ? ' page' : ''}" aria-live="polite"><span class="vgh-bg" aria-hidden="true"><i></i></span><span class="vgh-wm" aria-hidden="true">PERMANECEMOS</span>
    <div class="vgh-tx"><span class="vig-tag">26 aniversario · Vigilia</span><h2 class="vgh-t">Permanecemos</h2>
      <p class="vgh-d">${esc(fDate(VIG.date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()))} · 6:00 p. m. a 12:00 a. m.</p>
      <div class="vgh-now">${nx}</div>${mine}
      ${page ? '' : `<button class="btn${m ? '' : ' primary'} vgh-go" data-go="vigilia">${m ? 'Ver el programa completo ›' : 'Mira el listado aquí ›'}</button>`}</div></section>`;
}
/* Tarjeta compacta para la fila de Avisos (Inicio y Tú): brilla, ocupa poco y lleva a la página #vigilia.
   La portada grande (vigHero) solo vive en la página. */
function vigCard() {
  const { cur, next } = vigState(),
    now = new Date(),
    started = now >= vigAt(vigHHMM(0));
  const L = ME ? vigNext() : [],
    m = L[0],
    pos = m
      ? [
          ...new Set(
            vigMine(m)
              .map(a => a.position)
              .filter(Boolean),
          ),
        ].join(' · ')
      : '';
  const st = !started
    ? `Empieza en ${vigCd(vigAt(vigHHMM(0)))}`
    : cur
      ? `<span class="vgc-k">Ahora</span> ${esc(cur.title)}${next ? ` · sigue en ${vigCd(next.at)}` : ''}`
      : next
        ? `<span class="vgc-k">Sigue</span> ${esc(next.title)} en ${vigCd(next.at)}`
        : 'Gracias por permanecer.';
  const mine = m
    ? `<div class="vgc-me"><span class="vgc-k">Te toca tocar</span><b>${esc(m.vigNo)}. ${esc(vigName(m))}</b>
      <span>${esc(ampm(m.time))}${pos ? ' · ' + esc(pos) : ''} · ${vigStart(m) > now ? 'faltan ' + vigCd(vigStart(m)) : '<b class="vgh-cd">¡Ahora!</b>'}</span>
      <button class="btn primary sm" data-go="vigilia" data-vigme="${esc(m.id)}">Ver mi número y mis canciones ›</button></div>`
    : '';
  return `<section class="vgc" data-go="vigilia" role="link" tabindex="0" aria-label="Abrir la vigilia Permanecemos" aria-live="polite">
    <span class="vgc-shine" aria-hidden="true"></span><span class="vgc-flame" aria-hidden="true">🕯️</span>
    <div class="vgc-tx"><span class="vig-tag">Vigilia · 26 aniversario</span>
      <h2 class="vgc-t">Permanecemos</h2>
      <p class="vgc-d">${esc(fDate(VIG.date, { weekday: 'long', day: 'numeric', month: 'short' }).replace(/^./, c => c.toUpperCase()))} · 6 p. m. a 12 a. m.</p>
      <p class="vgc-s">${st}</p>${mine}
      <button class="btn${m ? '' : ' primary'} vgc-go" data-go="vigilia">📋 Programa y acordes ›</button></div></section>`;
}
function vigBanner() {
  if (SPACE !== 'philly' || TODAY > VIG.date || vigOver()) return '';
  VIG_KEY = vigKey();
  return vigCard();
}
const vigKey = () => {
  const { cur, next } = vigState();
  return [
    cur && cur.title,
    next && next.time,
    ME
      ? vigNext()
          .map(s => s.id)
          .join()
      : '',
  ].join('|');
};
setInterval(() => {
  if (SPACE !== 'philly' || !['inicio', 'turno', 'vigilia'].includes(ui.route)) return;
  const k = vigKey();
  if (k !== VIG_KEY && !document.querySelector('#drawerRoot :focus, input:focus, textarea:focus')) {
    VIG_KEY = k;
    return render();
  }
  for (const el of document.querySelectorAll('[data-vigat]')) el.textContent = vigLeftTo(new Date(+el.dataset.vigat));
}, 1000);

/* Invitación a activar los avisos del teléfono (push.js); desaparece cuando ya están activados */
function vigPush() {
  if (typeof PU === 'undefined') return '';
  if (!PU.state) {
    try {
      puRefresh();
    } catch (_) {}
    return '';
  }
  const st = PU.state;
  if (st === 'on' || st === 'unsupported') return '';
  const why = 'Sería más fácil esta experiencia si activas los avisos: te llega uno el día antes y otro el mismo día con tus números.';
  const act =
    st === 'off'
      ? `<button class="btn primary" data-pu="on"${PU.busy ? ' disabled' : ''}>${PU.busy ? 'Activando…' : '🔔 Da clic aquí para activarlos'}</button>`
      : st === 'ios-install'
        ? `<p class="small" style="margin:0 0 8px">En iPhone primero agrega Arca a tu pantalla de inicio (Safari → Compartir → Agregar a pantalla de inicio) y ábrela desde ese ícono.</p><button class="btn" data-go="turno">Ver los pasos en Tú</button>`
        : `<p class="small" style="margin:0">Los bloqueaste en este navegador. Permite las notificaciones de Arca en la configuración del sitio.</p>`;
  return `<section class="vig-pu"><p><b>${why}</b></p>${act}</section>`;
}

/* Una canción del programa con sus botones a la vista: escuchar la versión y ver los acordes */
function vigSongRow(s, r) {
  const so = (S.songs || []).find(x => norm(x.title) === norm(r.song)) || {};
  const v = [r.version, so.url].find(isUrl) || '',
    ch = typeof evChords === 'function' ? evChords(s, r, 'btn sm vig-b-ch') : '';
  return `<li><div class="vig-sn"><span class="vig-key">${esc(r.key || '—')}</span><b>${esc(r.song)}</b></div>
    <div class="vig-sb">${v ? `<a class="btn sm vig-b-ls" href="${esc(v)}" target="_blank" rel="noopener">▶ Escuchar</a>` : '<span class="small muted">Sin versión aún</span>'}${ch ? ch.replace('🎸 Ver acordes', '🎸 Acordes') : '<span class="small muted">Sin acordes aún</span>'}</div></li>`;
}

/* “Ver mi número”: abre la página de la vigilia y baja hasta el número de quien toca */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-vigme]');
  if (!b) return;
  const id = b.dataset.vigme;
  setTimeout(() => {
    const el = document.getElementById('vig-' + id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 2200);
  }, 120);
});

/* ---------- Página #vigilia: portada y el programa completo (sin nombres) ---------- */
function vVigilia() {
  const back = `<button class="linkb evback" data-go="inicio">‹ Volver a Inicio</button>`;
  const { P, cur } = vigState(),
    now = new Date(),
    mgr = vigMgr();
  const rows = P.map(x => {
    const mine = x.s && vigMine(x.s).length,
      live = cur === x,
      past = now >= x.end && !mine;
    const songs = x.s ? (x.s.setlist || []).filter(r => r.song) : [];
    return `<li class="${x.ph ? 'vig-n' : 'vig-gap'}${past ? ' past' : ''}"${x.s ? ` id="vig-${esc(x.s.id)}"` : ''}><span class="vig-h">${esc(vigClock(x.time))}</span><div class="vig-c${mine ? ' mine' : ''}${live ? ' live' : ''}">
      <h3>${esc(x.title)}${live ? ' <span class="chip">Ahora</span>' : ''}${mine ? ' <span class="chip">Tocas aquí</span>' : ''}</h3>
      <p class="small muted">${esc(ampm(x.time))} · ${x.dur} min</p>
      ${
        mine
          ? `<p class="vig-pos">Tú: <b>${esc(
              [
                ...new Set(
                  vigMine(x.s)
                    .map(a => a.position)
                    .filter(Boolean),
                ),
              ].join(' · ') || 'En el equipo',
            )}</b></p>`
          : ''
      }
      ${songs.length ? `<ol class="vig-sl">${songs.map(r => vigSongRow(x.s, r)).join('')}</ol>` : x.ph && x.s ? '<p class="small muted" style="margin:6px 0 0">Canciones por confirmar.</p>' : ''}
      ${x.s && mgr ? `<button class="btn ghost sm" data-svc="${esc(x.s.id)}">Editar este número ›</button>` : ''}</div></li>`;
  }).join('');
  return `${back}${vigOver() ? '' : vigHero(true)}${vigPush()}<section class="panel vig-p"><div class="panel-h"><div><h2>Programa de la vigilia</h2><span class="muted small">${esc(fDate(VIG.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · 6:00 p. m. a 12:00 a. m.</span></div><button class="btn sm" data-vigpdf>📄 PDF del programa</button></div>
    <p class="vig-help">Toca <b>▶ Escuchar</b> para oír la versión de cada canción y <b>🎸 Acordes</b> para ver la cifra.</p>
    <ol class="vig-tl">${rows}</ol></section>`;
}

/* ---------- PDF del programa: horas, duración, quién está en cada parte (equipo de Philly y quién predica o dirige) y canciones ---------- */
function vigPdf() {
  const w = window.open('', '_blank');
  if (!w) return toast('Permite las ventanas emergentes para crear el PDF.');
  const by = new Map(vigSvcs().map(s => [Number(s.vigNo), s]));
  const nm = a => (a.personId ? pName(a.personId) : 'Lugar libre');
  const team = s => {
    const A = (s.assignments || []).filter(a => a.status !== 'declinado'),
      of = re => A.filter(a => re.test(a.position || ''));
    const g = [
      ['Dirige', of(/^Dirige/).map(nm)],
      ['Coros', of(/^Coro/).map(nm)],
      ['Banda', of(/^(?!Dirige|Coro)/).map(a => `${nm(a)} (${String(a.position || '').toLowerCase()})`)],
    ].filter(x => x[1].length);
    return g.length ? `<div class="eq">${g.map(([k, v]) => `<p><span>${k}</span>${esc(v.join(', '))}</p>`).join('')}</div>` : '';
  };
  const rows = VIG_ESC.map(([no, min, dur, title, withWho, ph]) => {
    const s = ph ? by.get(no) : null,
      t = (s && s.time) || vigHHMM(min),
      d = (s && Number(s.vigDur)) || dur;
    const songs = s ? (s.setlist || []).filter(r => r.song) : [];
    return `<tr class="${ph ? 'ph' : 'ot'}"><td class="h">${esc(ampm(t))}</td><td class="t"><b>${esc(title)}</b>${withWho ? ` <em>· ${esc(withWho)}</em>` : ''}${s ? team(s) : ''}${songs.length ? `<ol>${songs.map(r => `<li>${esc(r.song)}${r.key ? ` <span>${esc(r.key)}</span>` : ''}</li>`).join('')}</ol>` : ''}</td><td class="d">${d} min</td></tr>`;
  }).join('');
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
    tr{break-inside:avoid}em{font-style:normal;color:#4A6656}.eq{margin:4px 0 0;font-size:12px}.eq p{margin:1px 0}.eq span{display:inline-block;min-width:48px;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#4E8A12}footer{margin-top:14px;font-size:11px;color:#6B7F73}</style></head><body>
    <header><p class="k">Taber Olocuilta · 26 aniversario</p><h1>${esc(VIG.title)}</h1><p>${esc(fDate(VIG.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))} · 6:00 p. m. a 12:00 a. m.</p></header>
    <table>${rows}</table><footer>Programa, equipo y canciones de la vigilia.</footer>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
}

document.addEventListener('click', e => {
  const p = e.target.closest && e.target.closest('[data-vigpdf]');
  if (p) {
    vigPdf();
    return;
  }
  const t = e.target.closest && e.target.closest('[data-vigx]');
  if (!t) return;
  if (t.dataset.vigx === 'seed') {
    if (!t.dataset.arm) {
      t.dataset.arm = 1;
      const b = t.querySelector('b');
      if (b) b.textContent = '¿Crear los números? Toca otra vez';
      setTimeout(() => {
        if (t.isConnected) {
          delete t.dataset.arm;
          render();
        }
      }, 5000);
      return;
    }
    t.disabled = true;
    vigCreate();
  }
});
