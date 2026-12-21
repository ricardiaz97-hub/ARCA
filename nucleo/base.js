/* Arca · Google Drive, constantes, estado de la pantalla y ayudas que usan todos los demás archivos. */
/* ---------- Google Drive storage ---------- */
const DRIVE_ID_PREFIX = 'gdrv:';
const assetId = id => (String(id || '').startsWith(DRIVE_ID_PREFIX) ? String(id).slice(DRIVE_ID_PREFIX.length) : String(id || ''));
const isDriveAsset = id => String(id || '').startsWith(DRIVE_ID_PREFIX);
const assetUrl = id =>
  isDriveAsset(id) ? '/api/drive/file?id=' + encodeURIComponent(assetId(id)) : '/_blob/' + encodeURIComponent(id || '');
/* Archivos subidos antes de Google Drive vivían en /_blob/, que no existe en Vercel: hay que volver a subirlos. */
const LOST_MSG = 'Este PDF se subió antes de conectar Google Drive y ya no está disponible. Súbelo otra vez.';
async function fetchAsset(url) {
  const r = await fetch(url);
  if (!r.ok) {
    const lost = /^\/_blob\//.test(String(url));
    throw Object.assign(new Error(lost ? LOST_MSG : 'No se pudo descargar el archivo (' + r.status + ')'), {
      code: lost ? 'lost' : 'http',
    });
  }
  return r.arrayBuffer();
}
async function arcaApi(path, opts = {}) {
  const { data } = await SB.auth.getSession();
  const h = new Headers(opts.headers || {});
  if (data?.session?.access_token) h.set('Authorization', 'Bearer ' + data.session.access_token);
  return fetch(path, { ...opts, headers: h });
}
let DRIVE_CONNECTED = false,
  DRIVE_ERROR = '';
const DRIVE_MAX = 4 * 1024 * 1024; /* Vercel corta los cuerpos de más de 4.5 MB */
async function refreshDriveStatus() {
  try {
    const r = await fetch('/api/drive/status', { cache: 'no-store' });
    if (r.status === 404) throw new Error('No se encontró /api/drive/status: la carpeta api/ no se desplegó en Vercel.');
    const j = await r.json();
    DRIVE_CONNECTED = !!j.connected;
    DRIVE_ERROR = j.error || '';
    ASSETS = DRIVE_CONNECTED ? driveAssets() : null;
    const b = document.getElementById('driveConnect');
    if (b) {
      b.textContent = DRIVE_CONNECTED ? '✓ Google Drive conectado' : DRIVE_ERROR ? '⚠ Drive sin configurar' : 'Conectar Google Drive';
      b.title = DRIVE_ERROR;
      b.disabled = false;
    }
    if (mode === 'auth') renderAuth();
    else render();
  } catch (e) {
    DRIVE_CONNECTED = false;
    DRIVE_ERROR = e.message || 'Drive no responde';
    ASSETS = null;
    const b = document.getElementById('driveConnect');
    if (b) {
      b.textContent = '⚠ Drive sin configurar';
      b.title = DRIVE_ERROR;
    }
    if (mode === 'auth') renderAuth();
    else render();
  }
}
function driveAssets() {
  return {
    async upload(file, { type } = {}) {
      const blob = file instanceof Blob ? file : file;
      const name = file.name || 'arca-' + Date.now();
      const mime = type || file.type || 'application/octet-stream';
      if (blob.size > DRIVE_MAX) throw Object.assign(new Error('too_large'), { code: 'too_large' });
      const r = await arcaApi('/api/drive/upload', {
        method: 'POST',
        headers: { 'Content-Type': mime, 'X-Arca-Name': encodeURIComponent(name), 'X-Arca-Type': mime },
        body: blob,
      });
      if (r.status === 413) throw Object.assign(new Error('too_large'), { code: 'too_large' });
      const j = await r.json().catch(() => ({ error: 'upload_failed', message: 'Respuesta inválida del servidor (' + r.status + ')' }));
      if (!r.ok) throw Object.assign(new Error(j.message || j.error || 'upload_failed'), { code: j.error });
      return { id: DRIVE_ID_PREFIX + j.id, name: j.name, contentType: j.contentType || mime, url: assetUrl(DRIVE_ID_PREFIX + j.id) };
    },
    async delete(id) {
      const r = await arcaApi('/api/drive/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: assetId(id) }),
      });
      if (!r.ok) throw new Error('delete_failed');
      return true;
    },
  };
}
async function connectDrive() {
  if (DRIVE_ERROR) {
    toast('Google Drive: ' + DRIVE_ERROR);
    window.open('/api/drive/diagnose', '_blank');
    return;
  }
  if (DRIVE_CONNECTED && !confirm('Google Drive ya está conectado. ¿Volver a conectarlo (por ejemplo con otra cuenta)?')) return;
  try {
    const { data } = await SB.auth.getSession();
    if (!data?.session) throw new Error('Inicia sesión en Arca primero.');
    const r = await arcaApi('/api/drive/auth');
    const j = await r.json().catch(() => ({ message: 'El servidor respondió ' + r.status + '. ¿Se desplegó la carpeta api/ en Vercel?' }));
    if (!r.ok || !j.url) throw new Error(j.message || j.error || 'No autorizado');
    location.href = j.url;
  } catch (e) {
    toast('No se pudo iniciar Google Drive: ' + e.message + ' — revisa /api/drive/diagnose');
  }
}
function driveReturnNotice() {
  const q = new URLSearchParams(location.search);
  if (q.get('drive') !== 'connected') return;
  toast('✓ Google Drive conectado. Los archivos se guardarán en la carpeta Arca.');
  q.delete('drive');
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
}
/* ---------- constants ---------- */
const COLS = [
  'people',
  'teams',
  'songs',
  'services',
  'events',
  'projects',
  'tasks',
  'recurring',
  'settings',
  'requests',
  'devos',
  'devoviews',
  'devocomments',
  'setlists',
  'pwresets',
  'eventos',
  'jevacts',
  'jevideas',
  'jevbdays',
  'jevprops',
  'comidas',
  'cuentas',
  'asistencia',
  'ventas',
];
const S = {};
COLS.forEach(c => (S[c] = []));
const ICON = {
  cuentas:
    '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M6 6V5a2 2 0 0 1 2-2h8"/><circle cx="16.5" cy="15" r="1.6"/>',
  inicio: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  servicios: '<path d="M4 5h16M4 10h10M4 15h16M4 20h8"/>',
  personas:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.8a3.4 3.4 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.5 3.5 5.2"/>',
  equipos:
    '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  calendario: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  tareas: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7.5 12 3 3 6-6.5"/>',
  turno: '<path d="M12 2.5c.6 5.3 3.2 7.9 8.5 8.5-5.3.6-7.9 3.2-8.5 8.5-.6-5.3-3.2-7.9-8.5-8.5 5.3-.6 7.9-3.2 8.5-8.5z"/>',
  devocionales: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
  alabanzas: '<path d="M9 18V5.5l11-2.5v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
};
const NAV_PHILLY = [
  ['turno', 'Tú'],
  ['inicio', 'Inicio'],
  ['servicios', 'Servicios'],
  ['alabanzas', 'Alabanzas'],
  ['personas', 'Personas'],
  ['equipos', 'Equipos'],
  ['calendario', 'Calendario'],
  ['tareas', 'Tareas'],
  ['cuentas', 'Cuentas'],
  ['devocionales', 'Devocionales'],
];
const NAV_JEV = [
  ['turno', 'Tú'],
  ['inicio', 'Inicio'],
  ['actividades', 'Actividades'],
  ['ideas', 'Ideas'],
  ['cumples', 'Cumples'],
  ['personas', 'Equipo'],
  ['tareas', 'Tareas'],
  ['cuentas', 'Cuentas'],
];
const navList = () => (SPACE === 'jev' ? NAV_JEV : NAV_PHILLY);
const TASK_ST = [
  ['todo', 'Por hacer'],
  ['doing', 'En curso'],
  ['review', 'Por revisar'],
  ['done', 'Hecho'],
];
const ASG_ST = ['pendiente', 'confirmado', 'declinado'];
const NOTAS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const KEYS = NOTAS;
const VOCES = ['Femenina', 'Masculina', 'Dueto'];

/* ---------- ui state ---------- */
const now = new Date();
const ui = {
  rolMonth: null,
  rolPerson: '',
  route: 'inicio',
  serviceId: null,
  svcTab: 'planes',
  horizon: 14,
  month: new Date(now.getFullYear(), now.getMonth(), 1),
  taskView: 'kanban',
  fProject: '',
  fAssignee: '',
  q: '',
};
let mode = 'loading',
  ASSETS = null;
{
  const h = (location.hash || '').slice(1);
  if (
    NAV_PHILLY.some(n => n[0] === h) ||
    NAV_JEV.some(n => n[0] === h) ||
    h === 'evento' ||
    h === 'comida' ||
    h === 'cuentas' ||
    h === 'asistencia' ||
    h === 'venta' ||
    h === 'vigilia'
  )
    ui.route = h;
  else {
    try {
      if (localStorage.getItem('arca.me')) ui.route = 'turno';
    } catch (e) {}
  }
}
try {
  const v = localStorage.getItem('nave.taskView');
  if (v) ui.taskView = v;
} catch (e) {}

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const TODAY = iso(now);
const parse = s => new Date(s + 'T00:00:00');
const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
const fDate = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => (s ? parse(s).toLocaleDateString('es', o) : '');
const fLong = s => fDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const mins = t => {
  if (!t) return 0;
  const [a, b] = t.split(':').map(Number);
  return a * 60 + (b || 0);
};
const hhmm = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
const dur = m => (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '') : m + ' min');
const byId = (col, id) => S[col].find(x => x.id === id);
const pName = id => byId('people', id)?.name || 'Sin asignar';
/* Tareas con varios encargados: assigneeIds (lista) + assigneeId (el primero, por compatibilidad) */
const tAss = t => {
  if (!t) return [];
  const a = Array.isArray(t.assigneeIds) && t.assigneeIds.length ? t.assigneeIds : t.assigneeId ? [t.assigneeId] : [];
  return [...new Set(a)].filter(Boolean);
};
const hasP = (t, id) => !!id && tAss(t).includes(id);
const isNewFor = (t, id) => !!t && !!id && (Array.isArray(t.unseenBy) ? t.unseenBy.includes(id) : !!t.unseen && hasP(t, id));
const firstN = id => pName(id).split(/\s+/)[0];
const assNames = t => {
  const a = tAss(t);
  return a.length ? a.map(firstN).join(', ') : '';
};
const assAvatars = t =>
  `<span class="avs">${tAss(t).slice(0, 4).map(avatarOf).join('')}${tAss(t).length > 4 ? `<span class="avatar" style="background:var(--line-strong)">+${tAss(t).length - 4}</span>` : ''}</span>`;
const initials = n =>
  (n || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
const colorOf = str => {
  let h = 0;
  for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
};
const avatarOf = id => avatar(id);
const avatar = id => {
  const p = byId('people', id);
  if (!p) return '';
  if (p.photo) return `<img class="avatar" src="${assetUrl(p.photo)}" alt="" title="${esc(p.name)}">`;
  return `<span class="avatar bg${colorOf(p.id)}" title="${esc(p.name)}">${esc(initials(p.name))}</span>`;
};
const svg = k =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const sortBy = (a, f) => [...a].sort((x, y) => String(f(x)).localeCompare(String(f(y))));
const svcMinutes = s => (s.items || []).reduce((t, i) => t + (i.kind === 'header' ? 0 : Number(i.minutes) || 0), 0);
const svcStats = s => {
  const a = s.assignments || [];
  return {
    total: a.length,
    ok: a.filter(x => x.status === 'confirmado').length,
    pend: a.filter(x => x.status === 'pendiente').length,
    no: a.filter(x => x.status === 'declinado').length,
  };
};
const DOW = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const isLastOfMonth = ds => parse(addDays(ds, 7)).getMonth() !== parse(ds).getMonth();
const ampm = t => {
  if (!t) return '';
  const m = mins(t),
    h = Math.floor(m / 60);
  return ((h + 11) % 12) + 1 + ':' + pad(m % 60) + (h < 12 ? ' a. m.' : ' p. m.');
};
function recRule(r) {
  return r.freq === 'last'
    ? 'Último ' + DOW[r.weekday].toLowerCase() + ' del mes'
    : 'Cada ' + DOW[r.weekday].toLowerCase() + (r.skipLast ? ' (excepto el último del mes)' : '');
}
/* Personas que van a TODOS los servicios, ya confirmadas (p. ej. Multimedia) */
const alwaysPos = p => ((p.titles || []).some(t => /multimedia/i.test(t)) ? 'Multimedia' : 'Apoyo');
function addAlways(list) {
  list = list || [];
  const extra = S.people
    .filter(p => p.always && p.status !== 'inactivo' && !list.some(a => a.personId === p.id))
    .map(p => ({ id: 'al-' + p.id, personId: p.id, position: alwaysPos(p), teamId: 'multimedia', status: 'confirmado', always: true }));
  return extra.length ? [...list, ...extra] : list;
}
function lineupFor(recId) {
  const rec = byId('recurring', recId);
  return addAlways(((rec && rec.lineup) || []).map((a, i) => ({ ...a, id: 'lu-' + i + '-' + (a.personId || a.teamId || 'x') })));
}
function fillLineup(s) {
  if (!s) return s;
  const base =
    s.recurringId && !s.virtual && !(s.assignments || []).length && !s.lineupOff ? lineupFor(s.recurringId) : s.assignments || [];
  return { ...s, assignments: addAlways(base) };
}
function occurrences(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const wd = parse(d).getDay(),
      last = isLastOfMonth(d);
    for (const r of S.recurring) {
      if (r.active === false || Number(r.weekday) !== wd) continue;
      if (r.freq === 'last' ? !last : r.skipLast && last) continue;
      out.push({
        id: 'r-' + r.id + '-' + d,
        title: r.title,
        date: d,
        time: r.time,
        recurringId: r.id,
        virtual: true,
        items: [],
        assignments: lineupFor(r.id),
      });
    }
  }
  return out;
}
function svcsBetween(from, to) {
  const real = S.services.filter(s => s.date >= from && s.date <= to).map(fillLineup);
  const ids = new Set(real.map(s => s.id));
  return [...real, ...occurrences(from, to).filter(o => !ids.has(o.id))];
}
function svcLookup(id) {
  if (!id) return null;
  const r = byId('services', id);
  if (r) return fillLineup(r);
  const m = /^r-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (!m) return null;
  const rec = byId('recurring', m[1]);
  if (!rec) return null;
  return {
    id,
    title: rec.title,
    date: m[2],
    time: rec.time,
    recurringId: rec.id,
    virtual: true,
    items: [],
    assignments: lineupFor(rec.id),
  };
}
/* Evento: funciones de evento.js, sin romper Arca si no carga */
function evHook(f, ...a) {
  try {
    return typeof window[f] === 'function' ? window[f](...a) : '';
  } catch (e) {
    console.warn('evento', e);
    return '';
  }
}
const isUrl = u => /^https?:\/\/\S+$/i.test(String(u || '').trim());
const lcSearch = r =>
  'https://www.google.com/search?q=' + encodeURIComponent(['site:acordes.lacuerda.net', r.song, r.artist].filter(Boolean).join(' '));
const chordSite = u => (/lacuerda\.net/i.test(u || '') ? 'LaCuerda' : /cifraclub/i.test(u || '') ? 'Cifra Club' : 'Acordes (link)');
const cfSearch = r =>
  'https://www.google.com/search?q=' + encodeURIComponent(['site:cifraclub.com', r.song, r.artist].filter(Boolean).join(' '));
const isAudio = u => isUrl(u) && !/youtu\.?be/i.test(u);
const ytSearch = r => 'https://www.youtube.com/results?search_query=' + encodeURIComponent([r.song, r.artist].filter(Boolean).join(' '));
const KEYMAP = { DB: 'C#', EB: 'D#', GB: 'F#', AB: 'G#', 'A#': 'Bb', BB: 'Bb', CB: 'B', 'E#': 'F', 'B#': 'C', FB: 'E' };
function normKey(k) {
  k = String(k || '')
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/\s+/g, '');
  if (!k) return '';
  k = k.replace(/(m|min|minor|menor)$/i, '');
  if (!k) return '';
  const up = k.toUpperCase();
  return KEYMAP[up] || NOTAS.find(n => n.toUpperCase() === up) || '';
}
function normVoz(v) {
  v = String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (!v) return '';
  if (v.startsWith('f') || v.startsWith('muj') || v.startsWith('ella')) return 'Femenina';
  if (v.startsWith('d') || v.startsWith('amb') || v.includes('duo')) return 'Dueto';
  if (v.startsWith('m') || v.startsWith('h') || v.startsWith('var') || v.startsWith('el')) return 'Masculina';
  return '';
}
function parseSetlist(text) {
  return text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => {
      l = l.replace(/^\d+\s*[.)\-]\s+/, '');
      let song,
        artist,
        version = '',
        key = '',
        voice = '';
      let drive = '';
      if (l.includes('\t')) {
        const c = l.split('\t').map(x => x.trim());
        [song = '', artist = '', version = '', key = '', voice = ''] = c;
        drive = c.slice(5).find(isUrl) || '';
        if (version && !isUrl(version)) {
          const rest = [version, key, voice].filter(Boolean);
          version = '';
          key = '';
          voice = '';
          for (const x of rest) {
            if (!key && normKey(x)) key = x;
            else if (!voice && normVoz(x)) voice = x;
          }
        }
      } else {
        let c = l
          .split(/\s+[-–—|]\s+|\s*\|\s*|\s*;\s*/)
          .map(x => x.trim())
          .filter(Boolean);
        c = c.filter(x => {
          if (isDrive(x)) {
            drive = x;
            return false;
          }
          if (isUrl(x)) {
            version = x;
            return false;
          }
          return true;
        });
        [song = '', artist = ''] = c;
        for (const x of c.slice(2)) {
          if (!key && normKey(x)) key = x;
          else if (!voice && normVoz(x)) voice = x;
        }
      }
      if (
        /^cancion/i.test(
          String(song)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, ''),
        ) &&
        /^artista/i.test(artist || '')
      )
        return null;
      if (isDrive(version) && !drive) {
        drive = version;
        version = '';
      }
      return {
        id: uid(),
        song,
        artist,
        version: isUrl(version) ? version : '',
        key: normKey(key),
        voice: normVoz(voice),
        drive: isUrl(drive) ? drive : '',
      };
    })
    .filter(r => r && r.song);
}
const upcomingSvcs = (days = ui.horizon, withCancelled = false) => {
  const lim = addDays(TODAY, days);
  const real = S.services.filter(s => s.date >= TODAY).map(fillLineup);
  const ids = new Set(real.map(s => s.id));
  return sortBy(
    [...real, ...occurrences(TODAY, lim).filter(o => !ids.has(o.id))].filter(s => withCancelled || !s.cancelled),
    s => s.date + (s.time || ''),
  );
};
const pastSvcs = () =>
  sortBy(
    S.services.filter(s => s.date < TODAY),
    s => s.date + (s.time || ''),
  ).reverse();

function toast(msg) {
  const r = $('#toastRoot');
  clearTimeout(toast.t);
  clearTimeout(toast.t2);
  const cur = r.firstElementChild;
  if (cur && !cur.classList.contains('out')) cur.textContent = msg;
  else r.innerHTML = `<div class="toast" role="status">${esc(msg)}</div>`;
  toast.t = setTimeout(() => {
    const el = r.firstElementChild;
    if (!el) return;
    el.classList.add('out');
    toast.t2 = setTimeout(() => {
      r.innerHTML = '';
    }, 170);
  }, 3200);
}
const RM = matchMedia('(prefers-reduced-motion: reduce)');
function enterMain() {
  const m = $('#main');
  if (!m.animate) return;
  m.animate(
    RM.matches
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
    { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' },
  );
}
