/* Arca · Supabase: espacios, permisos, guardar y borrar, entrar, conexión en vivo y datos de ejemplo. */
/* ---------- data layer (Supabase) ---------- */
const SUPABASE_URL = 'https://iflkvvxnugfowplrjtbe.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_LbGZOwkRZAJIjomLlMK4ug_lO1axx2p';
const SB = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let CANWRITE = false,
  LASTERR = '',
  ME_USER = null,
  LIVE_CHANNEL = null;

/* ---------- Espacios (Philly, JEV+…): cada grupo ve solo sus datos ---------- */
/* SPACES_OK = la base ya tiene la columna space y la tabla arca_members (spaces.sql). Si aún no, Arca funciona como antes. */
const SPACE_INFO = {
  philly: { name: 'Philly', sub: 'Ministerio de alabanza', short: 'Philly' },
  jev: { name: 'JEV+', sub: 'Jóvenes En Victoria', short: 'JEV+' },
};
let SPACE = 'philly',
  SPACES = ['philly'],
  SPACE_ROLE = 'member',
  SPACES_OK = false;
const spaceName = (s = SPACE) => (SPACE_INFO[s] || { name: s }).name;
function applySpace() {
  try {
    document.body.dataset.space = SPACE;
    document.documentElement.dataset.space = SPACE;
    const tc = document.querySelector('meta[name=theme-color]');
    if (tc) tc.content = SPACE === 'jev' ? '#050A14' : '#080606';
    document.title = SPACE === 'jev' ? 'JEV+ · Arca' : 'Arca';
    evHook('spaceChrome', SPACE);
  } catch (_) {}
}
async function loadSpaces() {
  SPACES_OK = false;
  SPACES = ['philly'];
  SPACE = 'philly';
  SPACE_ROLE = 'member';
  const email = norm(ME_USER?.email || '');
  const { data, error } = await SB.from('arca_members').select('space,role').eq('email', email);
  if (error) {
    /* Tabla aún no creada → modo anterior. Cualquier otro error se muestra: no queremos mezclar espacios por accidente. */
    if (
      error.code === '42P01' ||
      error.code === 'PGRST205' ||
      (/arca_members/.test(error.message || '') && /not find|does not exist/i.test(error.message || ''))
    ) {
      applySpace();
      return;
    }
    throw error;
  }
  SPACES_OK = true;
  const mine = (data || []).map(r => r.space);
  /* Acceso heredado: sin membresías se entraba a Philly. cerrar-acceso.sql lo apaga (arca_access_closed() = true). */
  if (!mine.length) {
    let closed = false;
    try {
      const r = await SB.rpc('arca_access_closed');
      closed = r.data === true;
    } catch (_) {}
    if (closed) {
      const e = new Error('sin acceso');
      e.noAccess = true;
      throw e;
    }
  }
  SPACES = mine.length ? SPACE_ORDER(mine) : ['philly'];
  /* ?sp=jev (los avisos de JEV+ abren así): entra directo a ese espacio */
  let pref = '';
  try {
    const q = new URLSearchParams(location.search).get('sp');
    pref = q || localStorage.getItem('arca.space') || '';
    if (q) {
      history.replaceState(null, '', location.pathname + location.hash);
      if (mine.includes(q)) localStorage.setItem('arca.space', q);
    }
  } catch (_) {}
  SPACE = SPACES.includes(pref) ? pref : SPACES[0];
  SPACE_ROLE = ((data || []).find(r => r.space === SPACE) || {}).role || 'member';
  if (
    !navList().some(n => n[0] === ui.route) &&
    ui.route !== 'evento' &&
    ui.route !== 'cuentas' &&
    ui.route !== 'asistencia' &&
    ui.route !== 'venta' &&
    !(ui.route === 'vigilia' && SPACE === 'philly') &&
    !(ui.route === 'comida' && SPACE === 'philly')
  )
    ui.route = 'inicio';
  applySpace();
}
const SPACE_ORDER = l => [...new Set(l)].sort((a, b) => (a === 'philly' ? -1 : b === 'philly' ? 1 : 0) || a.localeCompare(b));
/* vista: pantalla a la que se vuelve con Atrás; sin ella se abre Inicio */
async function switchSpace(s, vista) {
  if (!SPACES.includes(s) || s === SPACE) return;
  SPACE = s;
  try {
    localStorage.setItem('arca.space', s);
  } catch (_) {}
  try {
    const { data } = await SB.from('arca_members')
      .select('space,role')
      .eq('email', norm(ME_USER?.email || ''))
      .eq('space', s);
    SPACE_ROLE = ((data || [])[0] || {}).role || 'member';
  } catch (_) {
    SPACE_ROLE = 'member';
  }
  applySpace();
  COLS.forEach(c => (S[c] = []));
  ME = '';
  CARGA = 'cargando';
  ponVista(vista || { route: 'inicio' });
  render();
  try {
    await syncData();
    await resolveIdentity();
    renderLive();
    render();
    toast('Estás en ' + spaceName() + '.');
  } catch (e) {
    cargaFallo();
    toast('No se pudo abrir ' + spaceName() + ': ' + (e?.message || 'error'));
  }
}
/* Quien se agrega a un espacio que no es Philly recibe su membresía (por correo). Sin esto vería Philly por el acceso heredado. */
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
async function syncMember(email, alsoPhilly) {
  if (!SPACES_OK || SPACE === 'philly' || !ADMIN() || !validEmail(email)) return;
  const em = norm(email).trim();
  const rows = [{ space: SPACE, email: em, role: 'member' }];
  if (alsoPhilly) rows.push({ space: 'philly', email: em, role: 'member' });
  const { error } = await SB.from('arca_members').upsert(rows, { onConflict: 'space,email', ignoreDuplicates: true });
  if (error) {
    console.warn('membresía', error);
    toast('Guardé el perfil, pero no pude dar acceso a ' + em + ' (' + (error.code || 'error') + '). Avísale a Ricardo.');
  }
}
/* Panel de permisos: el admin elige quién es Administrador o Servidor en el espacio activo.
   Guarda en arca_members(space,email,role). Los admins fijos del código (APPROVERS en Philly) no se pueden bajar
   desde aquí; al guardar se les asegura su fila de admin para que también puedan usar este panel. */
async function openPermisos() {
  if (!ADMIN()) return;
  if (!SPACES_OK) {
    toast('Para usar Permisos primero hay que correr spaces.sql en Supabase.');
    return;
  }
  const { data, error } = await SB.from('arca_members').select('email,role').eq('space', SPACE);
  if (error) {
    toast('No pude leer los permisos (' + (error.code || 'error') + ').');
    return;
  }
  const roles = new Map((data || []).map(r => [norm(r.email).trim(), r.role]));
  const fixed = p => SPACE === 'philly' && APPROVERS.includes(p.id);
  const list = sortBy(
    S.people.filter(p => p.status !== 'inactivo'),
    p => p.name,
  ).map(p => {
    const em = norm(p.email || '').trim();
    const ok = validEmail(em);
    return { p, em, ok, fixed: fixed(p), me: p.id === ME, role: fixed(p) || roles.get(em) === 'admin' ? 'admin' : 'member' };
  });
  const pick = new Map();
  const nAdm = list.filter(x => x.role === 'admin').length;
  const rowHtml =
    x => `<li class="perm-r${x.role === 'admin' ? ' adm' : ''}">${avatar(x.p.id)}<span class="perm-n"><b>${esc(x.p.name)}</b><span class="small muted">${x.ok ? esc(x.em) : 'Sin correo: agrégalo en su perfil'}</span></span>
    ${x.fixed ? '<span class="chip">Administrador · fijo</span>' : x.me ? '<span class="chip">Administrador · tú</span>' : x.ok ? `<select class="perm-s" data-em="${esc(x.em)}" aria-label="Permiso de ${esc(x.p.name)}"><option value="member"${x.role === 'member' ? ' selected' : ''}>Servidor</option><option value="admin"${x.role === 'admin' ? ' selected' : ''}>Administrador</option></select>` : '<span class="small muted">—</span>'}</li>`;
  openForm({
    title: 'Permisos · ' + (SPACE_INFO[SPACE]?.name || SPACE),
    saveLabel: 'Guardar permisos',
    fields: [],
    intro: `<div class="info"><b>¿Qué puede hacer cada uno?</b><div><b>Administrador:</b> agrega y edita personas, canciones, servicios, actividades y tareas, aprueba solicitudes y cambia estos permisos.</div><div><b>Servidor:</b> usa Arca normalmente (sus turnos, tareas e ideas), pero no administra personas ni permisos.</div><div class="small muted" style="margin-top:6px">Hoy hay ${nAdm} administrador${nAdm === 1 ? '' : 'es'}. El cambio se aplica cuando la persona vuelve a abrir Arca.</div></div>
      <ul class="perm-l">${list.map(rowHtml).join('')}</ul>`,
    onSave: async () => {
      const rows = [...pick]
        .filter(([em, role]) => (roles.get(em) === 'admin' ? 'admin' : 'member') !== role)
        .map(([email, role]) => ({ space: SPACE, email, role }));
      list
        .filter(x => (x.fixed || x.me) && x.ok && roles.get(x.em) !== 'admin')
        .forEach(x => rows.push({ space: SPACE, email: x.em, role: 'admin' }));
      if (!rows.length) {
        toast('No cambiaste ningún permiso.');
        return;
      }
      const { error } = await SB.from('arca_members').upsert(rows, { onConflict: 'space,email' });
      if (error) {
        toast('No pude guardar los permisos (' + (error.code || 'error') + '). Avísale a Ricardo.');
        return;
      }
      const n = [...pick].filter(([em, role]) => (roles.get(em) === 'admin' ? 'admin' : 'member') !== role).length;
      toast(n ? `Listo: ${n} permiso${n === 1 ? '' : 's'} cambiado${n === 1 ? '' : 's'}.` : 'Listo.');
    },
  });
  setTimeout(
    () =>
      document.querySelectorAll('#drawerForm .perm-s').forEach(
        sel =>
          (sel.onchange = () => {
            pick.set(sel.dataset.em, sel.value);
            sel.closest('.perm-r').classList.toggle('adm', sel.value === 'admin');
          }),
      ),
    0,
  );
}
async function dropMember(email) {
  if (!SPACES_OK || SPACE === 'philly' || !ADMIN() || !validEmail(email)) return;
  const { error } = await SB.from('arca_members').delete().eq('space', SPACE).eq('email', norm(email).trim());
  if (error) console.warn('membresía', error);
}
/* Lecturas y escrituras siempre con el espacio activo */
const dbSelect = () => {
  const q = SB.from('arca_records').select('collection,id,data');
  return SPACES_OK ? q.eq('space', SPACE) : q;
};
const dbUpsert = (col, id, data) =>
  SPACES_OK
    ? SB.from('arca_records').upsert({ space: SPACE, collection: col, id, data }, { onConflict: 'space,collection,id' })
    : SB.from('arca_records').upsert({ collection: col, id, data });
const dbDelete = (col, id) => {
  const q = SB.from('arca_records').delete().eq('collection', col).eq('id', id);
  return SPACES_OK ? q.eq('space', SPACE) : q;
};

function writeErr(e, col) {
  console.warn('Arca no pudo guardar', col, e);
  const c = (e && e.code) || '';
  if (c === '42501') toast('No tienes permiso para editar.');
  else if (c === '23514' || c === '22P02' || c === '23502')
    toast(`La base de datos no aceptó “${col || 'el registro'}” (código ${c}). Avísale a Ricardo.`);
  else toast('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.' + (c ? ` (código ${c})` : ''));
}
async function save(col, obj) {
  const { id, virtual, ...data } = obj;
  const rid = id || uid();
  const i = S[col].findIndex(x => x.id === rid);
  const rec = { id: rid, ...data };
  const prev = i >= 0 ? S[col][i] : null;
  /* Para los avisos: cómo estaba antes (un culto recurrente que aún no se guardaba trae su equipo fijo) */
  let before = prev;
  if (!prev && col === 'services')
    try {
      before = svcLookup(rid);
    } catch (_) {}
  if (i >= 0) S[col][i] = rec;
  else S[col].push(rec);
  if (mode === 'live') {
    try {
      const { error } = await dbUpsert(col, rid, data);
      if (error) throw error;
      LASTERR = '';
    } catch (e) {
      LASTERR = (e && e.code) || 'desconocido';
      const j = S[col].findIndex(x => x.id === rid);
      if (j >= 0) {
        if (prev) S[col][j] = prev;
        else S[col].splice(j, 1);
      }
      writeErr(e, col);
      return null;
    }
  } else {
    toast('Inicia sesión para guardar.');
    return null;
  }
  try {
    if (typeof window.arcaAfterSave === 'function') window.arcaAfterSave(col, before, rec);
  } catch (e) {
    console.warn('avisos', e);
  }
  return rid;
}
async function remove(col, id) {
  const old = S[col].find(x => x.id === id);
  S[col] = S[col].filter(x => x.id !== id);
  if (mode === 'live') {
    try {
      const { error } = await dbDelete(col, id);
      if (error) throw error;
    } catch (e) {
      if (old) S[col].push(old);
      writeErr(e);
      return false;
    }
  } else {
    toast('Inicia sesión para guardar.');
    return false;
  }
  return true;
}

function lockArca() {
  CARGA = 'cargando';
  VISTA_PREV = null;
  document.body.classList.add('locked');
  COLS.forEach(c => (S[c] = []));
  ME = '';
  try {
    localStorage.removeItem('nave.data');
  } catch (e) {}
  if (LIVE_CHANNEL) {
    try {
      SB.removeChannel(LIVE_CHANNEL);
    } catch (_) {}
    LIVE_CHANNEL = null;
  }
  const m = $('#main');
  if (m) m.innerHTML = '';
  try {
    closeDrawer();
  } catch (_) {}
}
function unlockArca() {
  document.body.classList.remove('locked');
  const g = document.getElementById('gate');
  if (g) g.innerHTML = '';
}
/* Cuenta creada pero sin ningún espacio asignado: no ve nada hasta que un líder agregue su correo. */
function renderNoAccess() {
  lockArca();
  const m = document.getElementById('gate');
  if (!m) return;
  const em = esc(ME_USER?.email || '');
  m.innerHTML = `<div class="gate-in">
    <img class="gate-logo" src="/img/arca-logo.webp" alt="Arca" width="600" height="276">
    <div class="gate-card" style="display:grid;gap:12px">
      <h1>Tu cuenta aún no tiene acceso</h1>
      <p class="muted" style="margin:0">Entraste con <b>${em}</b>, pero todavía no estás en ningún grupo de Arca. Pídele a un líder que agregue ese correo:</p>
      <ul class="muted" style="margin:0;padding-left:18px"><li><b>Philly:</b> Ricardo o Andrés</li><li><b>JEV+:</b> un líder de jóvenes (o llena el formulario de ingreso)</li></ul>
      <a class="btn primary" href="/unirse.html" style="text-align:center">Quiero unirme a JEV+</a>
      <button class="btn" type="button" id="naRetry">Ya me dieron acceso: revisar</button>
      <button class="btn ghost" type="button" id="naOut">Cerrar sesión</button>
    </div></div>`;
  document.getElementById('naRetry').onclick = () => location.reload();
  document.getElementById('naOut').onclick = async () => {
    try {
      await SB.auth.signOut();
    } catch (_) {}
    try {
      localStorage.removeItem('arca.me');
      localStorage.removeItem('arca.meok');
    } catch (_) {}
    location.replace(location.pathname);
  };
}
function renderAuth() {
  lockArca();
  const m = document.getElementById('gate');
  if (!m || document.getElementById('arcaAuth')) return;
  m.innerHTML = `<div class="gate-in">
    <img class="gate-logo" src="/img/arca-logo.webp" alt="Arca" width="600" height="276">
    <p class="gate-sub">Cultos, canciones y turnos de Philly</p>
    <form id="arcaAuth" class="gate-card" style="display:grid;gap:12px" novalidate>
      <h1>Iniciar sesión</h1>
      <label>Correo<input id="arcaEmail" type="email" required autocomplete="email" inputmode="email" placeholder="tu@correo.com"></label>
      <label>Contraseña<span class="pwbox"><input id="arcaPassword" type="password" required minlength="6" autocomplete="current-password" placeholder="••••••••"><button type="button" class="pweye" data-pwshow aria-label="Mostrar contraseña" aria-pressed="false">Ver</button></span></label>
      <button class="btn primary" type="submit">Entrar</button>
      <div id="arcaAuthMsg" class="gate-msg" role="status" aria-live="polite"></div>
      <div class="gate-links"><button type="button" id="arcaForgot">¿Olvidaste tu contraseña?</button><button type="button" id="arcaSignup">Crear cuenta</button></div>
    </form>
    <div class="gate-foot"><img src="/img/taber-logo.webp" alt="Taber Olocuilta" width="480" height="187"><img src="/img/philly-logo.webp" alt="Philly" width="500" height="275"></div>
  </div>`;
  $('#arcaAuth').onsubmit = async e => {
    e.preventDefault();
    const email = $('#arcaEmail').value.trim(),
      password = $('#arcaPassword').value;
    const b = e.submitter || $('#arcaAuth button[type=submit]');
    b.disabled = true;
    $('#arcaAuthMsg').textContent = 'Entrando…';
    const { data, error } = await SB.auth.signInWithPassword({ email, password });
    b.disabled = false;
    if (error) {
      $('#arcaAuthMsg').textContent = /invalid login/i.test(error.message)
        ? 'Correo o contraseña incorrectos.'
        : /not confirmed/i.test(error.message)
          ? 'Confirma tu correo primero (revisa tu bandeja).'
          : error.message;
      return;
    }
    if (data?.session) {
      ME_USER = data.session.user;
      mode = 'live';
      CANWRITE = true;
      unlockArca();
      // Entramos a la app inmediatamente; la carga de datos ocurre después.

      renderLive();
      render();
      // onAuthStateChange se encarga de cargar los datos; no lo hacemos dos veces.
      renderLive();
      render();
    }
  };
  $('#arcaSignup').onclick = async () => {
    const email = $('#arcaEmail').value.trim(),
      password = $('#arcaPassword').value;
    if (!email || password.length < 6) {
      $('#arcaAuthMsg').textContent = 'Escribe un correo y una contraseña de al menos 6 caracteres.';
      return;
    }
    $('#arcaAuthMsg').textContent = 'Creando cuenta…';
    const { data, error } = await SB.auth.signUp({ email, password });
    if (error) {
      $('#arcaAuthMsg').textContent = error.message;
      return;
    }
    if (data.session) return;
    $('#arcaAuthMsg').textContent = 'Cuenta creada. Revisa tu correo si Supabase pide confirmar la cuenta.';
  };
  $('#arcaForgot').onclick = async () => {
    const email = $('#arcaEmail').value.trim();
    const msg = $('#arcaAuthMsg');
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      msg.textContent = 'Escribe arriba tu correo y vuelve a tocar “¿Olvidaste tu contraseña?”.';
      $('#arcaEmail').focus();
      return;
    }
    const b = $('#arcaForgot');
    b.disabled = true;
    msg.textContent = 'Enviando…';
    try {
      const r = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || 'Error ' + r.status);
      msg.textContent = 'Listo. Le llegó tu solicitud a los administradores de tu grupo: te enviarán una contraseña temporal por WhatsApp.';
    } catch (e) {
      b.disabled = false;
      msg.textContent = 'No se pudo enviar: ' + e.message;
    }
  };
}

async function resolveIdentity() {
  ME = '';
  if (!ME_USER?.id) return false;
  const uid = ME_USER.id;
  const email = norm(ME_USER.email || '');
  let person = S.people.find(p => p.auth_user_id === uid);
  if (!person && email) person = S.people.find(p => norm(p.email || '') === email);
  if (person) {
    ME = person.id;
    try {
      localStorage.setItem('arca.me', ME);
      localStorage.setItem('arca.meok', ME);
    } catch (_) {}
    if (person.auth_user_id !== uid) {
      const patched = { ...person, auth_user_id: uid };
      const i = S.people.findIndex(x => x.id === person.id);
      if (i >= 0) S.people[i] = patched;
      try {
        const { error } = await dbUpsert(
          'people',
          person.id,
          (() => {
            const { id, ...d } = patched;
            return d;
          })(),
        );
        if (error) throw error;
      } catch (e) {
        console.warn('No se pudo guardar el vínculo de cuenta', e);
      }
    }
    return true;
  }
  return false;
}

async function subscribeData() {
  const { data, error } = await dbSelect();
  if (error) throw error;
  COLS.forEach(c => (S[c] = []));
  for (const r of data || []) if (COLS.includes(r.collection)) S[r.collection].push({ id: r.id, ...(r.data || {}) });
  LAST_SYNC = Date.now();
  CARGA = 'lista';
  // Solo una suscripción en toda la app: la nueva reemplaza a la anterior y los avisos del canal viejo se ignoran.
  const old = LIVE_CHANNEL;
  const ch = SB.channel('arca-live-' + Date.now());
  LIVE_CHANNEL = ch;
  if (old) {
    try {
      SB.removeChannel(old);
    } catch (_) {}
  }
  ch.on(
    'postgres_changes',
    Object.assign({ event: '*', schema: 'public', table: 'arca_records' }, SPACES_OK ? { filter: 'space=eq.' + SPACE } : {}),
    payload => {
      const r = payload.new || payload.old;
      if (!r || !COLS.includes(r.collection)) return;
      if (SPACES_OK && r.space && r.space !== SPACE) return;
      if (payload.eventType === 'DELETE') S[r.collection] = S[r.collection].filter(x => x.id !== r.id);
      else {
        const rec = { id: r.id, ...(r.data || {}) };
        const i = S[r.collection].findIndex(x => x.id === r.id);
        if (i >= 0) S[r.collection][i] = rec;
        else S[r.collection].push(rec);
      }
      pideRender();
    },
  ).subscribe((status, err) => {
    if (ch !== LIVE_CHANNEL) return;
    if (status === 'SUBSCRIBED') {
      LIVE_FAILS = 0;
      renderLive();
      return;
    }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      console.warn('Arca en vivo:', status, err || '');
      liveRetry();
    }
  });
}
/* Conexión en vivo: una sola carga a la vez, reconexión automática y resincronizar al volver a la app. */
let SYNCING = null,
  LAST_SYNC = 0,
  LIVE_FAILS = 0,
  LIVE_TIMER = null;
function syncData() {
  if (!SYNCING)
    SYNCING = subscribeData().finally(() => {
      SYNCING = null;
    });
  return SYNCING;
}
function liveRetry() {
  if (mode !== 'live' || !ME_USER || LIVE_TIMER) return;
  const wait = Math.min(30000, 2000 * 2 ** LIVE_FAILS);
  LIVE_FAILS++;
  if (LIVE_FAILS === 4) toast('Sin conexión en vivo. Arca sigue intentando reconectar…');
  LIVE_TIMER = setTimeout(() => {
    LIVE_TIMER = null;
    if (mode !== 'live' || !ME_USER) return;
    syncData()
      .then(() => {
        resolveIdentity();
        renderLive();
        render();
      })
      .catch(() => liveRetry());
  }, wait);
}
function liveResume() {
  /* Arca quedó abierta desde otro día: se recarga para que “hoy” sea hoy (si no estás escribiendo algo) */
  if (iso(new Date()) !== TODAY && !capaAbierta() && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ''))
    return location.reload();
  if (mode !== 'live' || !ME_USER || Date.now() - LAST_SYNC < 20000) return;
  LIVE_FAILS = 0;
  syncData()
    .then(() => {
      resolveIdentity();
      renderLive();
      render();
    })
    .catch(() => liveRetry());
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') liveResume();
});
window.addEventListener('online', () => {
  LAST_SYNC = 0;
  liveResume();
});

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('[data-lite]');
  if (!t) return;
  const on = document.documentElement.classList.toggle('lite');
  try {
    localStorage.setItem('arca.lite', on ? '1' : '0');
  } catch (_) {}
  toast(on ? 'Modo ligero encendido: sin desenfoque ni animaciones de fondo.' : 'Modo ligero apagado.');
  render();
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-pwshow]');
  if (!b) return;
  e.preventDefault();
  const i = b.parentElement.querySelector('input');
  if (!i) return;
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.textContent = show ? 'Ocultar' : 'Ver';
  b.setAttribute('aria-pressed', String(show));
  b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  i.focus();
});
async function init() {
  renderNav();
  const dc = document.getElementById('driveConnect');
  if (dc) dc.onclick = connectDrive;
  const lo = document.getElementById('arcaLogout');
  if (lo) lo.onclick = logout;
  const ls = document.getElementById('liveState');
  if (ls) {
    ls.onclick = () => {
      if (mode === 'auth') renderAuth();
    };
    ls.onkeydown = e => {
      if ((e.key === 'Enter' || e.key === ' ') && mode === 'auth') {
        e.preventDefault();
        renderAuth();
      }
    };
  }
  refreshDriveStatus();
  driveReturnNotice();
  // Escuchamos cambios de sesión ANTES de comprobar la sesión actual.
  // Así el login funciona aunque la página haya arrancado sin sesión.
  SB.auth.onAuthStateChange((_event, sess) => {
    if (sess && ME_USER && mode === 'live' && _event !== 'SIGNED_IN') {
      ME_USER = sess.user;
      try {
        SB.realtime.setAuth(sess.access_token);
      } catch (_) {}
      return;
    }
    if (sess) {
      ME_USER = sess.user;
      CANWRITE = true;
      mode = 'live';
      unlockArca();
      maybeForcePw(sess.user);
      loadSpaces()
        .then(() => syncData())
        .then(async () => {
          await resolveIdentity();
          renderLive();
          render();
        })
        .catch(e => {
          if (e && e.noAccess) return renderNoAccess();
          console.error('Arca / Supabase:', e);
          cargaFallo();
          toast('Supabase: ' + (e?.message || e?.code || 'error desconocido'));
        });
    } else {
      ME_USER = null;
      mode = 'auth';
      renderLive();
      renderAuth();
    }
  });
  const {
    data: { session },
  } = await SB.auth.getSession();
  if (!session) {
    mode = 'auth';
    renderLive();
    renderAuth();
    return;
  }
  ME_USER = session.user;
  mode = 'live';
  CANWRITE = true;
  unlockArca();
  maybeForcePw(session.user);
  renderLive();
  render();
  try {
    await loadSpaces();
    await syncData();
    await resolveIdentity();
    renderLive();
    render();
  } catch (e) {
    if (e && e.noAccess) {
      renderNoAccess();
      return;
    }
    console.error('Arca / Supabase:', e);
    toast('Supabase: ' + (e?.message || e?.code || 'error desconocido'));
    cargaFallo();
  }
  setTimeout(() => {
    try {
      maybeNews();
    } catch (_) {}
  }, 4000);
}
function renderLive() {
  const el = $('#liveState');
  if (!el) return;
  if (mode === 'live') {
    el.className = 'live on';
    el.removeAttribute('aria-label');
    el.innerHTML = '<span class="dot"></span><span>En vivo · Supabase</span>';
  } else if (mode === 'auth') {
    el.className = 'live';
    el.setAttribute('aria-label', 'Iniciar sesión en Arca');
    el.innerHTML = '<span class="dot"></span><span>Inicia sesión</span>';
  } else if (mode === 'local') {
    el.className = 'live';
    el.removeAttribute('aria-label');
    el.innerHTML = '<span class="dot"></span><span>Modo local</span>';
  }
}

/* ---------- sample data (clearly marked) ---------- */
async function loadSamples() {
  toast('Cargando ejemplos…');
  const teams = [
    {
      id: 'ej-alabanza',
      name: 'Alabanza',
      color: 4,
      positions: ['Líder de alabanza', 'Voz', 'Guitarra', 'Piano', 'Bajo', 'Batería'],
      sample: true,
    },
    { id: 'ej-produccion', name: 'Producción', color: 0, positions: ['Sonido', 'Proyección', 'Transmisión', 'Luces'], sample: true },
    { id: 'ej-bienvenida', name: 'Bienvenida', color: 1, positions: ['Ujier', 'Recepción', 'Café'], sample: true },
    { id: 'ej-ninos', name: 'Niños', color: 3, positions: ['Maestro', 'Asistente', 'Registro'], sample: true },
  ];
  const P = (id, name, teams, email) => ({
    id: 'ej-' + id,
    name: name + ' (ejemplo)',
    email,
    phone: '',
    teamIds: teams,
    status: 'activo',
    notes: '',
    sample: true,
  });
  const people = [
    P('ana', 'Ana Martínez', ['ej-alabanza'], 'ana@ejemplo.com'),
    P('luis', 'Luis Hernández', ['ej-alabanza'], ''),
    P('sofia', 'Sofía Rivas', ['ej-alabanza', 'ej-ninos'], ''),
    P('carlos', 'Carlos Menjívar', ['ej-produccion'], ''),
    P('marta', 'Marta López', ['ej-produccion'], ''),
    P('jose', 'José Flores', ['ej-bienvenida'], ''),
    P('elena', 'Elena Portillo', ['ej-ninos', 'ej-bienvenida'], ''),
  ];
  const songs = [
    { id: 'ej-s1', title: 'Canción de apertura (ejemplo)', author: 'Autor de ejemplo', key: 'G', bpm: 128, sample: true },
    { id: 'ej-s2', title: 'Canción de adoración (ejemplo)', author: 'Autor de ejemplo', key: 'D', bpm: 72, sample: true },
    { id: 'ej-s3', title: 'Canción de respuesta (ejemplo)', author: 'Autor de ejemplo', key: 'A', bpm: 68, sample: true },
  ];
  let sun = parse(TODAY);
  sun.setDate(sun.getDate() + ((7 - sun.getDay()) % 7 || 7));
  const sunday = iso(sun);
  const I = (kind, title, minutes, extra = {}) => ({ id: uid(), kind, title, minutes, who: '', notes: '', ...extra });
  const service = {
    id: 'ej-svc1',
    title: 'Servicio dominical (ejemplo)',
    date: sunday,
    time: '09:00',
    series: 'Serie de ejemplo',
    notes: '',
    sample: true,
    items: [
      I('header', 'Antes del servicio', 0),
      I('item', 'Cuenta regresiva', 5),
      I('header', 'Servicio', 0),
      I('item', 'Bienvenida', 3, { who: 'ej-jose' }),
      I('song', 'Canción de apertura (ejemplo)', 5, { songId: 'ej-s1', key: 'G' }),
      I('song', 'Canción de adoración (ejemplo)', 6, { songId: 'ej-s2', key: 'D' }),
      I('item', 'Anuncios', 4),
      I('item', 'Ofrenda', 4),
      I('item', 'Mensaje', 35, { notes: 'Texto base por confirmar' }),
      I('song', 'Canción de respuesta (ejemplo)', 5, { songId: 'ej-s3', key: 'A' }),
      I('item', 'Bendición', 2),
    ],
    assignments: [
      { id: uid(), teamId: 'ej-alabanza', position: 'Líder de alabanza', personId: 'ej-ana', status: 'confirmado' },
      { id: uid(), teamId: 'ej-alabanza', position: 'Guitarra', personId: 'ej-luis', status: 'pendiente' },
      { id: uid(), teamId: 'ej-alabanza', position: 'Voz', personId: 'ej-sofia', status: 'declinado' },
      { id: uid(), teamId: 'ej-produccion', position: 'Sonido', personId: 'ej-carlos', status: 'confirmado' },
      { id: uid(), teamId: 'ej-produccion', position: 'Proyección', personId: 'ej-marta', status: 'pendiente' },
      { id: uid(), teamId: 'ej-bienvenida', position: 'Ujier', personId: 'ej-jose', status: 'confirmado' },
    ],
  };
  const events = [
    {
      id: 'ej-e1',
      title: 'Ensayo de alabanza (ejemplo)',
      date: addDays(sunday, -3),
      start: '19:00',
      end: '21:00',
      location: 'Santuario',
      notes: '',
      sample: true,
    },
    {
      id: 'ej-e2',
      title: 'Reunión de líderes (ejemplo)',
      date: addDays(sunday, 2),
      start: '18:30',
      end: '20:00',
      location: 'Sala 2',
      notes: '',
      sample: true,
    },
  ];
  const projects = [
    {
      id: 'ej-p1',
      name: 'Retiro de jóvenes (ejemplo)',
      color: 2,
      description: 'Planificación del retiro: lugar, transporte, programa y presupuesto.',
      sample: true,
    },
  ];
  const T = (id, title, status, assigneeId, due, priority, projectId = 'ej-p1', extra = {}) => ({
    id: 'ej-' + id,
    title,
    status,
    assigneeId,
    due,
    priority,
    projectId,
    notes: '',
    sample: true,
    ...extra,
  });
  const tasks = [
    T('t1', 'Cotizar lugar del retiro', 'doing', 'ej-elena', addDays(TODAY, 4), 'alta'),
    T('t2', 'Definir programa', 'todo', 'ej-ana', addDays(TODAY, 10), 'media'),
    T('t3', 'Abrir inscripciones', 'todo', '', addDays(TODAY, 14), 'baja'),
    T('t4', 'Reservar transporte', 'done', 'ej-jose', addDays(TODAY, -2), 'media'),
    T('t5', 'Preparar diapositivas del mensaje', 'todo', 'ej-marta', addDays(sunday, -1), 'alta', '', { serviceId: 'ej-svc1' }),
  ];
  const all = [
    ['teams', teams],
    ['people', people],
    ['songs', songs],
    ['services', [service]],
    ['events', events],
    ['projects', projects],
    ['tasks', tasks],
  ];
  for (const [c, arr] of all) for (const r of arr) await save(c, r);
  toast('Ejemplos cargados. Puedes borrarlos desde Inicio cuando quieras.');
  render();
}
async function clearSamples() {
  for (const c of COLS) for (const r of S[c].filter(x => x.sample)) await remove(c, r.id);
  toast('Ejemplos borrados.');
  render();
}
