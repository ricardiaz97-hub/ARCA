/* Arca · Pestaña Tú: perfiles, avisos, invitaciones, contraseñas, devocionales, avances de tareas y paneles. */
/* ---------- views ---------- */
/* Perfiles con contraseña (Ricardo, Andrés, Yesy, Mauricio). Se guarda solo el hash. */
const LOCKED = ['mult2ujll39ya', 'mult3wdds4r3d', 'v-yesy', 'muly93vhju3as'];
const LOCK_HASH = '1e7a8572b90bc43ac62f40bd1cd4751d8df3d2325a3759850d35c12aa94ba281';
async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
let ME = (() => {
  try {
    const m = localStorage.getItem('arca.me') || '';
    if (m && LOCKED.includes(m) && localStorage.getItem('arca.meok') !== m) {
      localStorage.removeItem('arca.me');
      return '';
    }
    return m;
  } catch (e) {
    return '';
  }
})();
function setMe(id, ok) {
  ME = id || '';
  try {
    id ? localStorage.setItem('arca.me', id) : localStorage.removeItem('arca.me');
    if (ok) localStorage.setItem('arca.meok', id);
    else if (!id) localStorage.removeItem('arca.meok');
  } catch (e) {}
}
function askPass(id) {
  const p = byId('people', id);
  if (!p) return;
  const first = p.name.split(/\s+/)[0];
  let r = document.getElementById('pwRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'pwRoot';
    document.body.appendChild(r);
  }
  r.innerHTML = `<div class="wz-scrim" data-pwx></div><form class="wz pw" role="dialog" aria-modal="true" aria-labelledby="pw-t" novalidate>
    <div class="wz-h"><b id="pw-t">Hola, ${esc(first)}</b><button type="button" class="wz-x" data-pwx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><p style="margin:0 0 12px">Este perfil es de líder. Escribe la contraseña para entrar.</p>
    <label class="wz-l">Contraseña<input id="pw-in" class="wz-in" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label>
    <p id="pw-err" class="small" role="alert" style="color:var(--bad);font-weight:700;min-height:1.2em;margin:0"></p></div>
    <div class="wz-f"><button type="button" class="btn ghost" data-pwx>Cancelar</button><button class="btn primary" type="submit">Entrar</button></div></form>`;
  const close = () => {
    r.innerHTML = '';
  };
  r.querySelectorAll('[data-pwx]').forEach(b => (b.onclick = close));
  r.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const v = r.querySelector('#pw-in').value;
    if ((await sha256(v)) === LOCK_HASH) {
      close();
      setMe(id, true);
      window.scrollTo(0, 0);
      render();
      maybeTourAfterPick();
    } else {
      const er = r.querySelector('#pw-err');
      er.textContent = 'Contraseña incorrecta. Inténtalo de nuevo.';
      r.querySelector('#pw-in').select();
    }
  };
  r.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
  });
  setTimeout(() => r.querySelector('#pw-in').focus(), 30);
}
const LDOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function whenText(ds) {
  const d = Math.round((parse(ds) - parse(TODAY)) / 864e5);
  return d === 0 ? 'Es hoy' : d === 1 ? 'Es mañana' : 'Faltan ' + d + ' días';
}
const ytId = u => {
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/i.exec(String(u || ''));
  return m ? m[1] : '';
};
function setPlaylist(x) {
  const ids = (x.setlist || []).map(r => ytId(r.version)).filter(Boolean);
  return ids.length ? 'https://www.youtube.com/watch_videos?video_ids=' + ids.join(',') : '';
}
function setWaText(x) {
  const d = parse(x.date);
  const L = (x.setlist || []).filter(r => r.song);
  const lead = (x.assignments || [])
    .filter(a => isLead(a) && a.personId && a.status !== 'declinado')
    .map(a => pName(a.personId).split(/\s+/)[0]);
  const lines = L.map((r, i) => {
    const v = verOfRow(r);
    const meta = [r.key ? '*' + r.key + '*' : '', v && v.label ? v.label : '', r.voice || ''].filter(Boolean).join(' · ');
    return `${i + 1}. *${r.song}*${r.artist ? ' — ' + r.artist : ''}${meta ? '\n   ' + meta : ''}${isUrl(r.version) ? '\n   ▶ ' + r.version : ''}${isUrl(r.cifra) ? '\n   🎸 ' + r.cifra : ''}${isUrl(r.drive) ? '\n   📁 ' + r.drive : ''}`;
  });
  return `🎶 *${x.title}*\n${LDOW[d.getDay()].replace(/^./, c => c.toUpperCase())} ${d.getDate()} de ${d.toLocaleDateString('es', { month: 'long' })} · ${ampm(x.time)}${lead.length ? '\nDirige: ' + lead.join(' y ') : ''}\n\n${lines.join('\n\n') || 'La lista aún no está lista.'}${setPlaylist(x) ? '\n\n🎧 Escuchar todas seguidas:\n' + setPlaylist(x) : ''}\n\n📄 Acordes en PDF y audios en Arca:\n${ARCA_URL}`;
}
/* ---------- Destellos: qué tanto conoce el equipo una canción (como la rareza en los juegos) ---------- */
const SPARK_STEPS = [1, 2, 4, 7, 11];
function songTimes(title) {
  const t = norm(title);
  let n = 0;
  for (const sv of S.services) {
    if (sv.date <= TODAY && !sv.cancelled && (sv.setlist || []).some(r => norm(r.song) === t)) n++;
  }
  const so = S.songs.find(x => norm(x.title) === t);
  if (so && Array.isArray(so.hist)) n += so.hist.filter(d => d <= TODAY).length;
  return n;
}
function sparks(n) {
  const lv = SPARK_STEPS.filter(x => n >= x).length;
  return `<span class="sparks" role="img" aria-label="${n ? `El equipo la ha cantado ${n} ${n === 1 ? 'vez' : 'veces'}` : 'Canción nueva para el equipo'}">${[0, 1, 2, 3, 4].map(k => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</span>`;
}
function estBurst() {
  if (RM.matches) return;
  const d = document.createElement('div');
  d.className = 'est-burst';
  d.setAttribute('aria-hidden', 'true');
  d.innerHTML =
    '<span class="dia"></span><span class="dia d2"></span>' +
    [...Array(12)]
      .map((_, k) => {
        const a = (k / 12) * 6.283,
          r = 110 + (k % 3) * 45;
        return `<i style="--dx:${Math.round(Math.cos(a) * r)}px;--dy:${Math.round(Math.sin(a) * r)}px;--d:${(k % 4) * 45}ms"></i>`;
      })
      .join('');
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 1400);
}
function songsRead(x) {
  const songs = x.setlist || [];
  const capoSel = r => {
    if (!ME || !isPdfRow(r)) return '';
    const c = myCapo(r),
      k = soundKey(r);
    return `<label class="mycapo ${c ? 'on' : ''}"><span>Mi capo</span><select data-mycapo="${x.id}|${r.id}" aria-label="Mi capo para ${esc(r.song)}">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}" ${n === c ? 'selected' : ''}>${n ? `Capo ${n}${k ? ' · tocas en ' + shapeOf(k, n) : ''}` : 'Sin capo'}</option>`).join('')}</select></label>`;
  };
  const any = songs.some(r => r.pdf && r.pdf.id),
    caps = ME ? songs.filter(r => isPdfRow(r) && myCapo(r)).length : 0;
  return songs.length
    ? `${any ? `<button class="tbig" style="margin:0 0 14px;width:100%;border:0;cursor:pointer;font:inherit;font-weight:800;font-size:1.1rem" data-mysetpdf="${x.id}">Ver todo el culto en PDF${caps ? ` · con tus capos (${caps})` : ''}</button>` : ''}<ol class="tsongs">${songs
        .map((r, i) => {
          const c = ME && isPdfRow(r) ? myCapo(r) : 0;
          return `<li><div class="tsn"><span class="num">${i + 1}</span><span><b>${esc(r.song)}</b>${(() => {
            const v = verOfRow(r);
            const a = [r.artist, v && v.label ? 'Versión ' + v.label : ''].filter(Boolean).join(' · ');
            return a ? `<small>${esc(a)}</small>` : '';
          })()}${sparks(songTimes(r.song))}</span>${r.key ? `<span class="bigkey" aria-label="Nota ${esc(r.key)}">${esc(r.key)}</span>` : ''}</div>
      <div class="tbtns">${
        isUrl(r.version)
          ? `<a class="tb ${isAudio(r.version) ? 'aud' : ''}" href="${esc(r.version)}" target="_blank" rel="noopener">▶ Escuchar${(() => {
              const v = verOfRow(r);
              return v && v.label ? ' · ' + esc(v.label) : '';
            })()}</a>`
          : ''
      }${r.pdf && r.pdf.id ? (isPdfRow(r) && rowNeedsTp(r, c) ? `<button class="tb pdf" data-mysong="${x.id}|${r.id}">Ver acordes${c ? ' · capo ' + c : ''}</button>` : `<a class="tb pdf" href="${assetUrl(r.pdf.id)}" data-title="${esc(r.song)}${r.key ? ' · ' + esc(r.key) : ''}">Ver acordes</a>`) + capoSel(r) : isUrl(r.drive) ? `<a class="tb pdf" href="${esc(r.drive)}" target="_blank" rel="noopener">Ver acordes</a>` : ''}</div></li>`;
        })
        .join(
          '',
        )}</ol><div class="tbtns" style="margin:14px 0 0">${setPlaylist(x) ? `<a class="tb aud" href="${esc(setPlaylist(x))}" target="_blank" rel="noopener">▶ Escuchar todas seguidas</a>` : ''}<a class="tb wa" href="https://wa.me/?text=${encodeURIComponent(setWaText(x))}" target="_blank" rel="noopener">Enviar lista por WhatsApp</a><button class="tb" data-setcopy="${x.id}">Copiar lista</button></div>${ME && songs.some(isPdfRow) ? '<p class="small" style="margin:10px 0 0">“Mi capo” es solo para ti: los demás siguen viendo los acordes normales.</p>' : ''}`
    : `<p class="big muted" style="margin:0">Todavía no hay canciones para este culto. Vuelve a revisar más adelante.</p>`;
}
/* Solo líderes: Ricardo, Andrés, Ismael, Yesy, Mauricio */
/* Supervisan confirmaciones: Ricardo, Andrés, Yesy, Mauricio */
const SUPERVISORS = ['mult2ujll39ya', 'mult3wdds4r3d', 'v-yesy', 'muly93vhju3as'];
/* ---------- Avisos (puntito en Tú) y calendario ---------- */
/* Revisan las alabanzas sin tono: Ricardo Vega y Mauricio Panameño */
const KEYREV = ['mult2ujll39ya', 'muly93vhju3as'];
const pendingKeys = () =>
  sortBy(
    S.songs.filter(so => so.title && !normKey(so.key)),
    so => so.title,
  );
function nextUseOf(title) {
  const t = norm(title);
  const u = sortBy(
    svcsBetween(TODAY, addDays(TODAY, 60)).filter(x => !x.cancelled && (x.setlist || []).some(r => norm(r.song) === t)),
    x => x.date,
  )[0];
  return u || null;
}
function keysPanel() {
  if (!(KEYREV.includes(ME) || PH_ADMIN())) return '';
  const L = pendingKeys();
  if (!L.length) return '';
  return `<details class="tcard tfold" data-fold="tonos" ${foldAttr('tonos')}><summary><h2 class="th2">Alabanzas sin tono</h2><p class="small"><b class="tsb pend">${L.length} ${L.length === 1 ? 'canción' : 'canciones'}</b> esperando que les pongas el tono. Toca un tono para lo rápido, o “Completar todo”.</p></summary>
    <ul class="tnext">${L.map(so => {
      const u = nextUseOf(so.title);
      return `<li><b>${esc(so.title)}</b><span>${esc(so.author || 'Sin artista')}${u ? ` · <strong>se canta el ${esc(fDate(u.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</strong>` : ''}</span>${(() => {
        const m = songMissing(so).filter(x => x !== 'tono');
        return m.length ? `<span class="miss-l">También le falta: ${m.join(', ')}</span>` : '';
      })()}
      <button class="tb sm" style="margin-top:8px;width:100%" data-wzedit="${so.id}">Completar todo: tono, artista, versión y acordes</button>
      <div class="lkeys" role="group" aria-label="Elegir el tono de ${esc(so.title)}" style="margin-top:8px">${isUrl(so.url) ? `<a class="tb sm ${isAudio(so.url) ? 'aud' : ''}" href="${esc(so.url)}" target="_blank" rel="noopener">▶ Escuchar</a>` : `<a class="tb sm" href="${esc(ytSearch({ song: so.title, artist: so.author }))}" target="_blank" rel="noopener">Buscar en YouTube</a>`}${NOTAS.map(n => `<button class="tb sm lk" data-setkey="${so.id}|${n}" aria-label="Tono ${n}">${n}</button>`).join('')}</div></li>`;
    }).join('')}</ul></details>`;
}
/* ---------- Invitar personas: formulario de Google → solicitudes → Ricardo y Andrés aprueban ---------- */
const APPROVERS = ['mult2ujll39ya', 'mult3wdds4r3d'];
/* Philly: Ricardo y Andrés. Otros espacios: quien sea admin en arca_members. */
/* Admin por correo: rol 'admin' en arca_members (en Philly se suma a los ids fijos de abajo). */
const SP_ADMIN = () => SPACE_ROLE === 'admin' && !!ME;
const PH_ADMIN = () => SPACE === 'philly' && SP_ADMIN();
const ADMIN = () => (SPACE === 'philly' ? APPROVERS.includes(ME) || SP_ADMIN() : SP_ADMIN());
const inviteCfg = () => byId('settings', 'invite') || {};
const pendingReqs = () =>
  sortBy(
    S.requests.filter(r => (r.status || 'pendiente') === 'pendiente'),
    r => r.submittedAt || '',
  );
const approvedNoAccess = () => S.requests.filter(r => r.status === 'aprobada' && !r.accessSent);
const inviteMsg = url =>
  SPACE === 'jev'
    ? `¡Hola! 👋 Te invito a unirte al equipo de *JEV+* (Jóvenes En Victoria) en Arca: ahí vemos las actividades de los cultos y mandamos ideas de videos.\n\nLlena este formulario (2 minutos):\n${url}\n\nCuando los líderes lo aprueben, te mandamos tu acceso. ¡Dios te bendiga!`
    : `¡Hola! 👋 Te invito a unirte a *Arca*, la app de Taber Olocuilta donde vemos los cultos, las canciones y quién sirve cada día.\n\nLlena este formulario (2 minutos):\n${url}\n\nCuando Ricardo o Andrés lo aprueben, te mandamos tu acceso. ¡Dios te bendiga!`;
/* En JEV+, si no hay un Google Form pegado, se usa el formulario propio de Arca (/unirse.html). */
const inviteUrl = () => inviteCfg().formUrl || (SPACE === 'jev' ? location.origin + '/unirse.html' : '');
function invitePanel() {
  const u = inviteUrl(),
    mgr = ADMIN() || MANAGERS.includes(ME);
  if (!u && !mgr) return '';
  return `<section class="panel invp"><div><h2>¿Falta alguien? Invítalo</h2><p class="muted" style="margin:6px 0 0">Mándale el formulario. Cuando lo llene, a Ricardo y Andrés les llega la solicitud para aprobarla, crear su perfil y enviarle su acceso.</p></div>
    ${
      u
        ? `<div class="row"><a class="btn primary" href="https://wa.me/?text=${encodeURIComponent(inviteMsg(u))}" target="_blank" rel="noopener">Invitar por WhatsApp</a><button class="btn" data-invcopy>Copiar link del formulario</button>${mgr ? '<button class="btn ghost sm" data-invset>Cambiar link</button>' : ''}</div>`
        : `<div class="row"><button class="btn primary" data-invset>Pegar el link del formulario</button><span class="small muted">Solo falta el link del Google Form.</span></div>`
    }</section>`;
}
async function setInviteUrl() {
  const cur = inviteCfg();
  openForm({
    title: 'Link del formulario',
    saveLabel: 'Guardar',
    intro:
      '<div class="info gold"><b>El formulario de Google</b><span>Pega el link para responder (el que empieza con https://forms.gle/ o https://docs.google.com/forms/…/viewform).</span></div>',
    fields: [
      { id: 'formUrl', label: 'Link del formulario', type: 'url', value: cur.formUrl || '', required: true, ph: 'https://forms.gle/…' },
    ],
    onSave: async v => {
      if (!/^https:\/\/(forms\.gle|docs\.google\.com\/forms)\//i.test(v.formUrl)) {
        toast('Ese link no parece de Google Forms.');
        return;
      }
      const ok = await save('settings', { ...cur, id: 'invite', formUrl: v.formUrl });
      if (ok) toast('Listo: ya se puede invitar desde Personas.');
    },
  });
}
function reqPanel() {
  if (!ADMIN()) return '';
  const L = pendingReqs(),
    A = approvedNoAccess();
  if (!L.length && !A.length) return '';
  const line = (l, v) => (v ? `<span><span class="lbl">${l}</span>${esc(v)}</span>` : '');
  return `<details class="tcard tfold" data-fold="solic" ${foldAttr('solic')}><summary><h2 class="th2">Solicitudes para unirse</h2><p class="small">${L.length ? `<b class="tsb pend">${L.length} por aprobar</b> ` : ''}${A.length ? `${A.length} aprobada${A.length === 1 ? '' : 's'} sin acceso enviado` : ''}</p></summary>
    <ul class="rev">${[...L, ...A]
      .map(r => {
        const p = r.personId && byId('people', r.personId);
        return `<li><b style="font-size:1.1rem">${esc(r.name || 'Sin nombre')}</b>
      <div class="pinfo" style="padding:8px 0;border:0">${line('Teléfono', r.phone)}${line('Correo', r.email)}${line('Cumpleaños', r.birth ? fDate(r.birth, { day: 'numeric', month: 'long', year: 'numeric' }) : '')}${line('Ministerio', r.ministries)}${line('Invitado por', r.invitedBy)}${line('Comentario', r.notes)}${isUrl(r.photoUrl) ? `<span><span class="lbl">Foto</span><a href="${esc(r.photoUrl)}" target="_blank" rel="noopener">Ver su foto ↗</a></span>` : ''}${line('Llegó', r.submittedAt ? fDate(String(r.submittedAt).slice(0, 10), { day: 'numeric', month: 'short' }) : '')}</div>
      ${
        (r.status || 'pendiente') === 'pendiente'
          ? `<div class="tbtns" style="margin:4px 0 0"><button class="tb sm ok" data-reqok="${r.id}">✓ Aprobar y crear perfil</button><button class="tb sm warn" data-reqno="${r.id}">Descartar</button></div>`
          : `<p class="small" style="margin:4px 0 8px">Aprobada${p ? ' · perfil de ' + esc(p.name) : ''}. Antes de enviarle el acceso, agrega su correo <b>${esc(r.email || '')}</b> en Arca → <b>Compartir</b> para que pueda confirmar y ver todo.</p>
          <div class="tbtns" style="margin:0">${p ? `<button class="tb sm" data-person="${p.id}">Editar perfil y foto</button>` : ''}<a class="tb sm ok" href="https://wa.me/${waNum(r)}?text=${encodeURIComponent(accessMsg(r))}" target="_blank" rel="noopener" data-reqsent="${r.id}">Enviar su acceso por WhatsApp</a><button class="tb sm" data-reqsent="${r.id}">Ya se lo envié</button></div>`
      }</li>`;
      })
      .join('')}</ul></details>`;
}
const accessMsg = r =>
  `¡Bienvenido(a) a Arca, ${String(r.name || '').split(/\s+/)[0]}! 🎉\n\nYa tienes tu perfil. Para entrar:\n1. Crea tu cuenta en Arca con este correo: ${r.email || '(tu correo)'}\n2. Entra a Arca e inicia sesión: ${ARCA_URL}\n3. Arca te reconocerá automáticamente por tu correo cuando tu perfil esté vinculado.\n\n¡Dios te bendiga!`;
/* ---------- Contraseñas olvidadas: la solicitud llega a Tú de Ricardo y Andrés ---------- */
const pendingPw = () =>
  sortBy(
    S.pwresets.filter(r => r.status === 'pendiente'),
    r => r.at || '',
  );
const personByEmail = em => S.people.find(p => norm(p.email || '') === norm(em || ''));
const pwMsg = (p, email, pw) =>
  `Hola${p ? ' ' + String(p.name || '').split(/\s+/)[0] : ''} 👋\n\nTe restablecí la contraseña de Arca:\n\nCorreo: ${email}\nContraseña temporal: ${pw}\n\nEntra en ${ARCA_URL} y Arca te pedirá que pongas una contraseña nueva.`;
function pwPanel() {
  if (!ADMIN()) return '';
  const L = pendingPw();
  if (!L.length) return '';
  return `<details class="tcard tfold" data-fold="pwres" ${foldAttr('pwres')}><summary><h2 class="th2">Contraseñas olvidadas</h2><p class="small"><b class="tsb pend">${L.length} ${L.length === 1 ? 'solicitud' : 'solicitudes'}</b> esperando una contraseña temporal.</p></summary>
    <ul class="rev">${L.map(r => {
      const p = personByEmail(r.email);
      return `<li><b style="font-size:1.1rem">${esc(p ? p.name : 'Sin perfil en Personas')}</b>
      <div class="pinfo" style="padding:8px 0;border:0"><span><span class="lbl">Correo</span>${esc(r.email)}</span>${p && p.phone ? `<span><span class="lbl">Teléfono</span>${esc(p.phone)}</span>` : ''}<span><span class="lbl">Pidió</span>${esc(r.at ? new Date(r.at).toLocaleString('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')}</span></div>
      ${p ? '' : '<p class="small" style="margin:0 0 8px">Ojo: este correo no está en ninguna persona. Si no lo conoces, descártalo.</p>'}
      <div class="tbtns" style="margin:4px 0 0"><button class="tb sm ok" data-pwreset="${r.id}">Crear contraseña temporal</button><button class="tb sm warn" data-pwno="${r.id}">Descartar</button></div></li>`;
    }).join('')}</ul></details>`;
}
async function pwResolve(id, action) {
  const r = byId('pwresets', id);
  try {
    const res = await arcaApi('/api/auth/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, space: SPACE }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message || 'Error ' + res.status);
    const i = S.pwresets.findIndex(x => x.id === id);
    if (i >= 0) S.pwresets[i] = { ...S.pwresets[i], status: action === 'dismiss' ? 'descartada' : 'resuelta' };
    if (action === 'dismiss') {
      toast('Solicitud descartada.');
      return render();
    }
    const p = personByEmail(j.email),
      wa = waNum(p),
      msg = pwMsg(p, j.email, j.password);
    openForm({
      title: 'Contraseña temporal',
      saveLabel: 'Listo',
      fields: [
        {
          type: 'html',
          html: `<div class="info gold"><b>${esc(p ? p.name : j.email)}</b><span>${j.created ? 'No tenía cuenta: se la creé con este correo.' : 'Su contraseña anterior ya no sirve.'} Envíale esto; al entrar, Arca le pedirá una nueva.</span></div>
      <p style="font:900 1.6rem/1.2 ui-monospace,monospace;text-align:center;margin:18px 0;user-select:all">${esc(j.password)}</p>
      <div class="row" style="justify-content:center"><a class="btn primary" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Enviar por WhatsApp</a><button type="button" class="btn" data-pwcopy="${esc(msg)}">Copiar mensaje</button></div>`,
        },
      ],
      onSave: () => {},
    });
  } catch (e) {
    toast('No se pudo: ' + e.message);
  }
  render();
}
function changeMyPassword(forced) {
  openForm({
    title: forced ? 'Pon tu contraseña nueva' : 'Cambiar mi contraseña',
    saveLabel: 'Guardar contraseña',
    intro: forced
      ? '<div class="info gold"><b>Entraste con una contraseña temporal</b><span>Elige una nueva que solo tú sepas (mínimo 6 caracteres).</span></div>'
      : '',
    fields: [
      { id: 'pw1', label: 'Contraseña nueva', type: 'password', required: true },
      { id: 'pw2', label: 'Repítela', type: 'password', required: true },
    ],
    onSave: async v => {
      if (v.pw1.length < 6) {
        toast('La contraseña necesita al menos 6 caracteres.');
        return setTimeout(() => changeMyPassword(forced), 300);
      }
      if (v.pw1 !== v.pw2) {
        toast('Las contraseñas no coinciden.');
        return setTimeout(() => changeMyPassword(forced), 300);
      }
      const { error } = await SB.auth.updateUser({ password: v.pw1, data: { must_change_password: false } });
      if (error) {
        toast('No se pudo cambiar: ' + error.message);
        return setTimeout(() => changeMyPassword(forced), 300);
      }
      toast('Listo: tu contraseña nueva ya está guardada.');
    },
  });
}
async function logout() {
  if (!confirm('¿Cerrar sesión en Arca?')) return;
  try {
    await SB.auth.signOut();
  } catch (e) {}
  try {
    localStorage.removeItem('arca.me');
    localStorage.removeItem('arca.meok');
  } catch (e) {}
  pwAsked = false;
  location.replace(location.pathname);
}
function syncLogout() {
  const b = document.getElementById('arcaLogout');
  if (b) b.hidden = !ME_USER;
}
let pwAsked = false;
function maybeForcePw(user) {
  if (pwAsked || !user?.user_metadata?.must_change_password) return;
  pwAsked = true;
  setTimeout(() => changeMyPassword(true), 600);
}
async function approveReq(id) {
  const r = byId('requests', id);
  if (!r) return;
  const ex = S.people.find(p => (r.email && norm(p.email) === norm(r.email)) || norm(p.name) === norm(r.name));
  let pid = ex && ex.id;
  if (!pid) {
    pid = await save('people', {
      name: String(r.name || '').trim(),
      phone: r.phone || '',
      email: r.email || '',
      birth: /^\d{4}-\d{2}-\d{2}$/.test(r.birth || '') ? r.birth : '',
      titles: [],
      teamIds: [],
      status: 'activo',
      notes: [r.ministries ? 'Ministerio: ' + r.ministries : '', r.invitedBy ? 'Invitado por: ' + r.invitedBy : '', r.notes || '']
        .filter(Boolean)
        .join('\n'),
      photo: '',
    });
    if (!pid) return;
  }
  const ok = await save('requests', { ...r, status: 'aprobada', personId: pid, approvedBy: ME, approvedAt: new Date().toISOString() });
  if (!ok) return;
  if (r.email) await syncMember(r.email, false);
  toast(
    ex
      ? 'Ya tenía perfil: la solicitud quedó ligada a ' + ex.name + '.'
      : isUrl(r.photoUrl)
        ? 'Perfil creado. Descarga su foto con “Ver su foto” y súbela aquí.'
        : 'Perfil creado. Ponle su foto, títulos y equipos.',
  );
  render();
  setTimeout(() => editPerson(byId('people', pid) || {}), 250);
}
/* ---------- Devocionales: video por link, visto por y comentarios ---------- */
const devoSorted = () => sortBy(S.devos, d => (d.date || '') + (d.createdAt || '')).reverse();
const devoViews = id =>
  sortBy(
    S.devoviews.filter(v => v.devoId === id && byId('people', v.personId)),
    v => v.at || '',
  );
const devoSeen = (id, pid) => S.devoviews.some(v => v.devoId === id && v.personId === pid);
const devoUnseen = () => (ME ? devoSorted().filter(d => d.date >= addDays(TODAY, -14) && !devoSeen(d.id, ME)) : []);
const devoComments = id =>
  sortBy(
    S.devocomments.filter(c => c.devoId === id),
    c => c.at || '',
  );
const canDevo = () => MANAGERS.includes(ME);
function devoEmbed(u) {
  const y = ytId(u);
  if (y) return 'https://www.youtube-nocookie.com/embed/' + y + '?rel=0&playsinline=1';
  const g = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/.exec(u || '');
  if (g) return 'https://drive.google.com/file/d/' + g[1] + '/preview';
  return '';
}
const devoThumb = u => {
  const y = ytId(u);
  return y ? 'https://i.ytimg.com/vi/' + y + '/hqdefault.jpg' : '';
};
const devoWa = d =>
  `🙏 *Devocional de la semana*\n*${d.title}*${d.verse ? '\n📖 ' + d.verse : ''}${d.minutes ? '\n⏱️ ' + d.minutes + ' min' : ''}\n\nMíralo en Arca (pestaña Devocionales), deja tu comentario y cuéntanos qué te habló Dios:\n${ARCA_URL}`;
async function markDevoSeen(id) {
  if (!ME || devoSeen(id, ME)) return;
  await save('devoviews', { id: id + '__' + ME, devoId: id, personId: ME, at: new Date().toISOString() });
  renderNav();
}
function devoPanel() {
  const L = devoUnseen();
  if (!L.length) return '';
  const d = L[0];
  return `<section class="tcard devonew"><p class="when">Devocional nuevo</p><h2 class="th2" style="margin:4px 0 6px">${esc(d.title)}</h2>${d.verse ? `<p class="small" style="margin:0 0 10px">📖 ${esc(d.verse)}</p>` : ''}<button class="tb wide pdf" data-devo="${d.id}">▶ Ver devocional</button></section>`;
}
function editDevo(d = {}) {
  openForm({
    title: d.id ? 'Editar devocional' : 'Nuevo devocional',
    saveLabel: d.id ? 'Guardar' : 'Publicar',
    intro:
      '<div class="info gold"><b>Pega el link del video</b><span>YouTube (puede ser no listado) o Drive. Revisa que en YouTube esté activado “Permitir inserción”.</span></div>',
    fields: [
      { id: 'title', label: 'Título', value: d.title, required: true, ph: 'Ej. Firmes en la tormenta' },
      { id: 'url', label: 'Link del video', type: 'url', value: d.url, required: true, ph: 'https://youtu.be/…' },
      {
        type: 'pair',
        fields: [
          { id: 'date', label: 'Fecha', type: 'date', value: d.date || TODAY, required: true },
          { id: 'minutes', label: 'Duración (min)', type: 'number', value: d.minutes, min: 0 },
        ],
      },
      { id: 'verse', label: 'Versículo', value: d.verse, ph: 'Ej. Salmo 46:1' },
      { id: 'notes', label: 'Nota o reflexión', type: 'textarea', value: d.notes, ph: 'Opcional' },
    ],
    onSave: async v => {
      if (!isUrl(v.url)) {
        toast('Pega el link completo del video (empieza con https://).');
        return;
      }
      const id = await save('devos', {
        ...d,
        ...v,
        minutes: v.minutes === '' ? '' : Number(v.minutes),
        by: d.by || ME || '',
        createdAt: d.createdAt || new Date().toISOString(),
      });
      if (id) {
        ui.route = 'devocionales';
        ui.devoId = id;
        if (!d.id) toast('Publicado. Toca “Avisar por WhatsApp” para mandarlo al grupo.');
      }
    },
    onDelete: d.id
      ? async () => {
          ui.devoId = null;
          for (const v of S.devoviews.filter(x => x.devoId === d.id)) await remove('devoviews', v.id);
          for (const c of S.devocomments.filter(x => x.devoId === d.id)) await remove('devocomments', c.id);
          await remove('devos', d.id);
        }
      : null,
  });
}
function vDevos() {
  const head = `<div class="head"><div><h1>Devocionales</h1><p>La palabra de la semana para el equipo.</p></div>${canDevo() ? '<button class="btn primary" data-devonew>Nuevo devocional</button>' : ''}</div>`;
  const d = ui.devoId && byId('devos', ui.devoId);
  if (d) {
    if (ME && !devoSeen(d.id, ME)) setTimeout(() => markDevoSeen(d.id), 300);
    const emb = devoEmbed(d.url),
      V = devoViews(d.id),
      C = devoComments(d.id);
    return `<div class="turno devo"><button class="linkb" data-devoback style="padding-left:0">← Todos los devocionales</button>
      <p class="when" style="margin-top:8px">${esc(fDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${d.minutes ? ' · ' + esc(d.minutes) + ' min' : ''}</p><h2 class="tday" style="font-size:clamp(1.9rem,1.4rem + 2vw,2.6rem)">${esc(d.title)}</h2>
      ${emb ? `<div class="devo-v"><iframe src="${esc(emb)}" title="${esc(d.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ''}
      <a class="tb wide" style="margin-top:10px" href="${esc(d.url)}" target="_blank" rel="noopener">${emb ? '¿No carga? Ábrelo en ' + (ytId(d.url) ? 'YouTube' : 'Drive') + ' ↗' : '▶ Ver el video ↗'}</a>
      ${d.verse ? `<p class="devo-verse">📖 ${esc(d.verse)}</p>` : ''}${d.notes ? `<p class="devo-n">${esc(d.notes)}</p>` : ''}
      ${canDevo() ? `<div class="tbtns" style="margin:14px 0 0"><a class="tb wa" href="https://wa.me/?text=${encodeURIComponent(devoWa(d))}" target="_blank" rel="noopener">Avisar por WhatsApp</a><button class="tb" data-devoedit="${d.id}">Editar</button></div>` : ''}
      ${
        V.length
          ? `<details class="tcard tfold" data-fold="devoseen" ${foldAttr('devoseen')} style="margin-top:18px"><summary><h2 class="th2">Visto por</h2><p class="small">${V.length} ${V.length === 1 ? 'persona' : 'personas'}</p></summary><ul class="devo-seen">${V.map(
              v => {
                const p = byId('people', v.personId);
                return `<li>${p.photo ? `<img class="avatar" src="${assetUrl(p.photo)}" alt="">` : `<span class="avatar bg${colorOf(p.id)}">${esc(initials(p.name))}</span>`}<span>${esc(p.name)}</span></li>`;
              },
            ).join('')}</ul></details>`
          : '<section class="tcard" style="margin-top:18px"><h2 class="th2">Visto por</h2><p class="small" style="margin:0">Todavía nadie. ¡Sé el primero!</p></section>'
      }
      <section class="tcard"><h2 class="th2">Comentarios <span class="small" style="font-weight:600">${C.length}</span></h2>
        ${
          C.length
            ? `<ul class="devo-c">${C.map(c => {
                const p = byId('people', c.by);
                return `<li>${p && p.photo ? `<img class="avatar" src="${assetUrl(p.photo)}" alt="">` : `<span class="avatar bg${colorOf(c.by || 'x')}">${esc(initials(p ? p.name : '?'))}</span>`}<div><b>${esc(p ? p.name : 'Alguien')}</b> <span class="small">${esc(ago(c.at))}</span><p>${esc(c.text)}</p></div>${c.by === ME || canDevo() ? `<button class="icon-btn" data-devocdel="${c.id}" aria-label="Borrar comentario">✕</button>` : ''}</li>`;
              }).join('')}</ul>`
            : ''
        }
        ${ME ? `<div class="devo-cin"><input type="text" id="devoC" placeholder="Escribe un comentario o un amén…" aria-label="Escribe un comentario" autocomplete="off" enterkeyhint="send"><button class="btn primary" data-devocsend="${d.id}">Enviar</button></div>` : '<p class="small">Elige tu nombre en la pestaña Tú para comentar.</p>'}</section></div>`;
  }
  const L = devoSorted();
  if (!L.length)
    return (
      head +
      `<section class="panel empty"><b>Todavía no hay devocionales</b>${canDevo() ? 'Pega el link del primer video con “Nuevo devocional”.' : 'Pronto habrá uno nuevo.'}</section>`
    );
  return (
    head +
    `<ul class="devo-list">${L.map(d => {
      const V = devoViews(d.id),
        t = devoThumb(d.url),
        nw = ME && !devoSeen(d.id, ME);
      return `<li><button class="devo-card" data-devo="${d.id}">${t ? `<img src="${esc(t)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="devo-play" aria-hidden="true">▶</span>
      <span class="devo-b"><small>${esc(fDate(d.date, { day: 'numeric', month: 'long' }))}${d.minutes ? ' · ' + esc(d.minutes) + ' min' : ''}${nw ? ' · <b class="tk-new">Nuevo</b>' : ''}</small><b>${esc(d.title)}</b>${d.verse ? `<span>📖 ${esc(d.verse)}</span>` : ''}
      <span class="devo-m"><span class="avs">${V.slice(0, 5)
        .map(v => avatar(v.personId))
        .join(
          '',
        )}</span>${V.length ? `visto por ${V.length}` : 'nadie lo ha visto aún'}${devoComments(d.id).length ? ` · ${devoComments(d.id).length} comentario${devoComments(d.id).length === 1 ? '' : 's'}` : ''}</span></span></button></li>`;
    }).join('')}</ul>`
  );
}
async function sendDevoComment(id) {
  const i = document.getElementById('devoC');
  const t = i && i.value.trim();
  if (!t || !ME) return;
  i.value = '';
  const ok = await save('devocomments', { devoId: id, by: ME, at: new Date().toISOString(), text: t.slice(0, 600) });
  if (ok) {
    ui.focusId = 'devoC';
    render();
  }
}
async function setSongKey(id, key) {
  const so = byId('songs', id);
  if (!so) return;
  const ok = await save('songs', { ...so, key, keyPending: false });
  if (!ok) return;
  await fillKeyInSets(so, key);
  toast(`Listo: “${so.title}” queda en ${key}.`);
  render();
}
async function fillKeyInSets(so, key) {
  const t = norm(so.title);
  for (const sv of S.services.filter(x => x.date >= TODAY && (x.setlist || []).some(r => norm(r.song) === t && !normKey(r.key)))) {
    await save('services', {
      ...sv,
      setlist: sv.setlist.map(r => (norm(r.song) === t && !normKey(r.key) ? fillFromRepertoire({ ...r, key }) : r)),
    });
  }
}
function myAlerts() {
  if (!ME) return { conf: 0, tasks: 0, review: 0, keys: 0, total: 0 };
  const conf = svcsBetween(TODAY, addDays(TODAY, 30))
    .filter(x => !x.cancelled)
    .filter(x => {
      const m = (x.assignments || []).filter(a => a.personId === ME);
      return m.length && m.some(a => a.status !== 'confirmado' && a.status !== 'declinado') && !m.every(a => a.status === 'declinado');
    }).length;
  const lim = addDays(TODAY, 3);
  const tasks = S.tasks.filter(t => hasP(t, ME) && t.status !== 'done' && t.status !== 'review' && t.due && t.due <= lim).length;
  const review = S.tasks.filter(t => t.status === 'review' && canApprove(t)).length;
  const keys = (KEYREV.includes(ME) || PH_ADMIN() ? pendingKeys().length : 0) + (ADMIN() ? pendingReqs().length : 0);
  const fresh = S.tasks.filter(t => isNewFor(t, ME) && t.status !== 'done' && !(t.status !== 'review' && t.due && t.due <= lim)).length;
  return {
    conf,
    tasks: tasks + fresh,
    fresh,
    review,
    keys,
    devo: ME ? devoUnseen().length : 0,
    total: conf + tasks + fresh + review + keys + (ME ? devoUnseen().length : 0),
  };
}
function alertTitle(a) {
  const p = [];
  if (a.conf) p.push(a.conf + (a.conf === 1 ? ' culto por confirmar' : ' cultos por confirmar'));
  if (a.tasks) p.push(a.tasks + (a.tasks === 1 ? ' tarea nueva o por vencer' : ' tareas nuevas o por vencer'));
  if (a.review) p.push(a.review + ' por revisar');
  if (a.devo) p.push(a.devo + (a.devo === 1 ? ' devocional nuevo' : ' devocionales nuevos'));
  if (a.keys)
    p.push(a.keys + (a.keys === 1 ? ' pendiente de revisar (tonos o solicitudes)' : ' pendientes de revisar (tonos o solicitudes)'));
  return p.join(', ');
}
const gcalDate = (d, m) => {
  const x = parse(d);
  x.setHours(0, m, 0, 0);
  const z = n => String(n).padStart(2, '0');
  return `${x.getFullYear()}${z(x.getMonth() + 1)}${z(x.getDate())}T${z(x.getHours())}${z(x.getMinutes())}00`;
};
function gcalSvc(x) {
  const st = mins(x.time) || 0;
  const role = rolesOf(x, ME);
  const songs = (x.setlist || [])
    .filter(r => r.song)
    .map((r, i) => `${i + 1}. ${r.song}${r.key ? ' (' + r.key + ')' : ''}`)
    .join('\n');
  const det = `${role ? 'Te toca ' + role + '.\n\n' : ''}${songs ? 'Canciones:\n' + songs + '\n\n' : ''}Todo en Arca: ${ARCA_URL}`;
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
    encodeURIComponent(x.title + ' · Philly') +
    '&dates=' +
    gcalDate(x.date, st) +
    '/' +
    gcalDate(x.date, st + 120) +
    '&ctz=America/El_Salvador&location=' +
    encodeURIComponent('Taber Olocuilta') +
    '&details=' +
    encodeURIComponent(det)
  );
}
function gcalTask(t) {
  const d = t.due.replace(/-/g, '');
  const n = addDays(t.due, 1).replace(/-/g, '');
  const p = byId('projects', t.projectId);
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
    encodeURIComponent('Vence: ' + t.title) +
    '&dates=' +
    d +
    '/' +
    n +
    '&details=' +
    encodeURIComponent((p ? 'Proyecto: ' + p.name + '\n' : '') + 'Dar actualización en Arca: ' + ARCA_URL)
  );
}
const CAL_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M12 14v4M10 16h4"/></svg>';
function askNotifyTask(t, ids) {
  ids = (ids && ids.length ? ids : tAss(t)).filter(id => id !== ME && byId('people', id));
  if (!ids.length) return;
  const pr = byId('projects', t.projectId);
  const msgFor = p =>
    `Hola ${p.name.split(/\s+/)[0]} 👋 Te asigné una tarea en Arca: *${t.title}*${pr ? ` (proyecto ${pr.name})` : ''}${t.due ? `, para el ${fDate(t.due, { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}.${tAss(t).length > 1 ? `\n\nLa comparten: ${assNames(t)}.` : ''}\n\nLa ves en tu pestaña "Tú" → Tus tareas, y ahí mismo puedes dar tu actualización:\n${ARCA_URL}`;
  const P = ids.map(id => byId('people', id));
  let r = document.getElementById('ntRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'ntRoot';
    document.body.appendChild(r);
  }
  r.innerHTML = `<div class="wz-scrim" data-ntx></div><div class="wz pw" role="dialog" aria-modal="true" aria-labelledby="nt-t"><div class="wz-h"><b id="nt-t">Tarea asignada</b><button class="wz-x" data-ntx aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><p style="margin:0 0 10px"><b>${esc(P.map(p => p.name.split(/\s+/)[0]).join(', '))}</b> la ${P.length > 1 ? 'verán en su' : 'verá en su'} pestaña Tú y ${P.length > 1 ? 'recibirán' : 'recibirá'} un correo mañana temprano.</p><p class="small" style="margin:0 0 10px">¿Quieres avisar${P.length > 1 ? 'les' : 'le'} ya por WhatsApp?</p>
    <div class="wz-2" style="grid-template-columns:1fr">${P.map(p => `<a class="btn primary" style="justify-content:center" href="https://wa.me/${waNum(p)}?text=${encodeURIComponent(msgFor(p))}" target="_blank" rel="noopener">Avisar a ${esc(p.name.split(/\s+/)[0])}</a>`).join('')}</div></div>
    <div class="wz-f"><span></span><button class="btn ghost" data-ntx>Listo</button></div></div>`;
  r.querySelectorAll('[data-ntx]').forEach(b =>
    b.addEventListener('click', () => {
      setTimeout(() => {
        r.innerHTML = '';
      }, 50);
    }),
  );
}
/* ---------- Avances de tareas y aprobación ---------- */
const approverOf = t => {
  const p = t && byId('projects', t.projectId);
  return p && p.ownerId ? [p.ownerId] : MANAGERS.filter(x => !hasP(t, x));
};
const canApprove = t => {
  if (!t) return false;
  const p = byId('projects', t.projectId);
  if (p && p.ownerId) return p.ownerId === ME;
  return MANAGERS.includes(ME) && !hasP(t, ME);
};
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso)) / 6e4);
  return m < 1
    ? 'ahora'
    : m < 60
      ? 'hace ' + m + ' min'
      : m < 1440
        ? 'hace ' + Math.round(m / 60) + ' h'
        : 'hace ' + Math.round(m / 1440) + ' d';
};
function fileLink(f) {
  if (!f || !f.id) return '';
  return /^image\//.test(f.type || '')
    ? `<img class="upd-img" src="${assetUrl(f.id)}" alt="${esc(f.name || 'Imagen adjunta')}" loading="lazy">`
    : `<a class="tb sm pdf" href="${assetUrl(f.id)}" data-title="${esc(f.name || 'Archivo')}">Ver ${esc(/pdf/.test(f.type || '') ? 'PDF' : 'archivo')}: ${esc((f.name || '').slice(0, 40))}</a>`;
}
function updatesHtml(t) {
  const U = (t.updates || []).slice().reverse();
  if (!U.length) return '';
  return `<div class="info"><b>Avances</b><ul class="upd">${U.map(u => `<li><span class="small"><b>${esc(pName(u.by) || 'Alguien')}</b> · ${esc(ago(u.at))}${u.kind === 'approve' ? ' · <b style="color:var(--ok)">aprobó</b>' : u.kind === 'changes' ? ' · <b style="color:var(--warn)">pidió cambios</b>' : u.kind === 'review' ? ' · <b>mandó a revisión</b>' : ''}</span>${u.text ? `<p>${esc(u.text)}</p>` : ''}${fileLink(u.file)}</li>`).join('')}</ul></div>`;
}
async function pushUpdate(id, upd, status) {
  const t = byId('tasks', id);
  if (!t) return false;
  const u = { id: uid(), by: ME, at: new Date().toISOString(), ...upd };
  const doc = { ...t, updates: [...(t.updates || []), u] };
  if (status) doc.status = status;
  return !!(await save('tasks', doc));
}
function openUpdate(id) {
  const t = byId('tasks', id);
  if (!t) return;
  let file = null,
    busy = false,
    txt = '';
  let r = document.getElementById('updRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'updRoot';
    document.body.appendChild(r);
  }
  const who = approverOf(t)
    .map(x => byId('people', x))
    .filter(Boolean)
    .map(p => p.name.split(/\s+/)[0]);
  const draw = () => {
    r.innerHTML = `<div class="wz-scrim" data-ux></div><div class="wz" role="dialog" aria-modal="true" aria-labelledby="up-t">
    <div class="wz-h"><b id="up-t">Dar actualización</b><button type="button" class="wz-x" data-ux aria-label="Cerrar">✕</button></div>
    <div class="wz-b"><h2 class="wz-q" style="font-size:1.15rem;margin-bottom:6px">${esc(t.title)}</h2><p class="small" style="margin:0 0 14px">¿Cómo va esta tarea?</p>
      <div class="upd-acts"><button type="button" class="upd-a prog" data-upgo="doing" ${busy ? 'disabled' : ''}><b>Marcar como en progreso</b><span>Sigo trabajando en ella</span></button>
      <button type="button" class="upd-a fin" data-upgo="review" ${busy ? 'disabled' : ''}><b>Finalizada · Enviar a revisión</b><span>${who.length ? 'La revisa ' + esc(who.join(' o ')) : 'La revisa el encargado'}</span></button></div>
      <div class="upd-extra"><label class="upd-l"><span>Añadir notas <span class="wz-opt">(opcional)</span></span><textarea id="up-txt" rows="2" placeholder="Ej. Ya tengo 3 cotizaciones"></textarea></label>
      ${ASSETS ? `<label class="upd-file ${file ? 'ok' : ''}"><input type="file" id="up-file" accept="application/pdf,image/png,image/jpeg,text/plain,text/csv" hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l8-8"/></svg><span>${busy ? 'Subiendo…' : file ? '✓ ' + esc(file.name) + ' · cambiar' : 'Subir documento <span class="wz-opt">(opcional)</span>'}</span></label>` : ''}</div></div></div>`;
    const ta = r.querySelector('#up-txt');
    ta.value = txt;
    ta.oninput = () => {
      txt = ta.value;
    };
    r.querySelectorAll('[data-ux]').forEach(
      b =>
        (b.onclick = () => {
          r.innerHTML = '';
        }),
    );
    const fi = r.querySelector('#up-file');
    if (fi)
      fi.onchange = async () => {
        const f = fi.files && fi.files[0];
        if (!f) return;
        const type = /\.pdf$/i.test(f.name) ? 'application/pdf' : f.type || 'application/octet-stream';
        busy = true;
        draw();
        try {
          const res = await ASSETS.upload(f, { type });
          file = { id: res.id, name: f.name, type: res.contentType || type };
        } catch (e) {
          assetErr(e);
        }
        busy = false;
        draw();
      };
    r.querySelectorAll('[data-upgo]').forEach(
      b =>
        (b.onclick = async () => {
          if (busy) return;
          const st = b.dataset.upgo;
          busy = true;
          const ok = await pushUpdate(id, { text: txt.trim(), file, kind: st === 'review' ? 'review' : 'update' }, st);
          busy = false;
          if (!ok) {
            draw();
            return;
          }
          r.innerHTML = '';
          toast(st === 'review' ? 'Enviada a revisión. ¡Gracias!' : 'Listo: la tarea quedó en progreso.');
          render();
        }),
    );
  };
  draw();
  r.onkeydown = e => {
    if (e.key === 'Escape') r.innerHTML = '';
  };
}
function reviewPanel() {
  const L = S.tasks.filter(t => t.status === 'review' && canApprove(t));
  if (!L.length) return '';
  return `<details class="tcard tfold" data-fold="revisar" ${foldAttr('revisar')}><summary><h2 class="th2">Por revisar</h2><p class="small"><b class="tsb pend">${L.length} ${L.length === 1 ? 'tarea' : 'tareas'}</b> esperando tu aprobación</p></summary>
    <ul class="rev">${L.map(t => {
      const u = (t.updates || [])
        .slice()
        .reverse()
        .find(x => x.kind === 'review' || x.kind === 'update');
      const p = byId('projects', t.projectId);
      return `<li><button class="mytk-t" data-task="${t.id}"><b>${esc(t.title)}</b><span>${esc(assNames(t) || 'Sin responsable')}${p ? ' · ' + esc(p.name) : ''}${u ? ' · ' + esc(ago(u.at)) : ''}</span></button>
      ${u && u.text ? `<p class="rev-t">“${esc(u.text)}”</p>` : ''}${u && u.file ? `<div>${fileLink(u.file)}</div>` : ''}
      <div class="tbtns" style="margin:10px 0 0"><button class="tb sm ok" data-approve="${t.id}">✓ Aprobar y completar</button><button class="tb sm warn" data-changes="${t.id}">Pedir cambios</button></div></li>`;
    }).join('')}</ul></details>`;
}
/* Secciones plegables en Tú: se recuerda por teléfono */
let FOLD = {};
try {
  FOLD = JSON.parse(localStorage.getItem('arca.fold2') || '{}') || {};
} catch (_) {
  FOLD = {};
}
const foldAttr = k => (FOLD[k] === true ? 'open' : '');
document.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (!d || !d.dataset || !d.dataset.fold) return;
    if (d.dataset.fold === 'tareas' && d.open) {
      const L = S.tasks.filter(t => isNewFor(t, ME));
      if (L.length)
        setTimeout(async () => {
          for (const t of L) {
            const ub = (Array.isArray(t.unseenBy) ? t.unseenBy : tAss(t)).filter(x => x !== ME);
            await save('tasks', { ...t, unseenBy: ub, unseen: ub.length > 0 });
          }
          renderNav();
        }, 2500);
    }
    FOLD[d.dataset.fold] = d.open;
    try {
      localStorage.setItem('arca.fold2', JSON.stringify(FOLD));
    } catch (_) {}
  },
  true,
);
function myTasksPanel() {
  const L = S.tasks
    .filter(t => hasP(t, ME) && t.status !== 'done')
    .sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const doneN = S.tasks.filter(t => hasP(t, ME) && t.status === 'done').length;
  if (!L.length && !doneN) return '';
  return `<details class="tcard tfold" data-fold="tareas" ${foldAttr('tareas')}><summary><h2 class="th2">Tus tareas</h2><p class="small">${L.length ? L.length + (L.length === 1 ? ' pendiente' : ' pendientes') : '¡Todo hecho! ✓'}${doneN ? ' · ' + doneN + (doneN === 1 ? ' completada' : ' completadas') : ''}</p></summary>
    ${
      L.length
        ? `<ul class="mytk">${L.map(t => {
            const p = byId('projects', t.projectId);
            const late = t.due && t.due < TODAY;
            const ck = t.checklist || [];
            const u = (t.updates || []).slice(-1)[0];
            return `<li class="${isNewFor(t, ME) ? 'isnew' : ''}">${canApprove(t) ? `<button class="mytk-c" data-tkdone="${t.id}" aria-label="Marcar como hecha: ${esc(t.title)}"></button>` : ''}<div class="mytk-m"><button class="mytk-t" data-task="${t.id}"><b>${esc(t.title)}</b><span>${p ? esc(p.name) : ''}${p && t.due ? ' · ' : ''}${t.due ? `<em class="${late ? 'late' : ''}">${esc(dueWords(t).toLowerCase())}</em>` : ''}${t.status === 'doing' ? ' · en curso' : ''}${t.status === 'review' ? ' · <b class="tsb pend">en revisión</b>' : ''}${ck.length ? ` · ${ck.filter(x => x.done).length}/${ck.length} pasos` : ''}</span></button>
        ${t.notes ? `<p class="mytk-d">${esc(t.notes)}</p>` : ''}
        ${ck.length ? `<ul class="tk-ck">${ck.map(x => `<li><label><input type="checkbox" data-chk="${t.id}:${x.id}" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span></label></li>`).join('')}</ul>` : ''}
        ${u && (u.text || u.kind === 'changes') ? updBox(u) : ''}</div>
        <span class="mytk-r"><button class="upd-go ${t.status === 'review' || canApprove(t) ? 'ghost' : ''}" data-upd="${t.id}">Dar actualización</button>${t.due ? `<a class="calmini" href="${gcalTask(t)}" target="_blank" rel="noopener" aria-label="Agregar la fecha límite de ${esc(t.title)} a mi calendario" title="Agregar a mi calendario">${CAL_SVG}</a>` : ''}</span></li>`;
          }).join('')}</ul>`
        : ''
    }</details>`;
}
function superPanel() {
  const L = svcsBetween(TODAY, addDays(TODAY, 14))
    .filter(s => !s.cancelled)
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const groups = L.map(s => {
    const seen = new Set();
    const miss = [];
    (s.assignments || []).forEach(a => {
      if (a.status === 'confirmado' && a.personId) return;
      const k = (a.personId || 'open') + '|' + a.status;
      if (a.personId && seen.has(k)) return;
      seen.add(k);
      miss.push(a);
    });
    return { s, miss };
  }).filter(g => g.miss.length);
  const tot = groups.reduce((n, g) => n + g.miss.length, 0);
  return `<details class="tcard sup tfold" data-fold="sup" ${foldAttr('sup')}><summary><h2 class="th2">Quién falta confirmar</h2><p class="small">Próximos 14 días · ${tot ? tot + (tot === 1 ? ' pendiente' : ' pendientes') : 'todos confirmados ✓'}</p></summary>
    ${
      groups.length
        ? `<ul class="sup-l">${groups
            .map(({ s, miss }) => {
              const d = parse(s.date);
              return `<li><button class="sup-h" data-svc="${s.id}"><span class="sup-t"><b>${esc(LDOW[d.getDay()].replace(/^./, c => c.toUpperCase()))} ${d.getDate()}</b> · ${esc(ampm(s.time))} · ${esc(s.title)}</span><span class="sup-a" aria-hidden="true">›</span></button>
      <div class="sup-p">${miss.map(a => (a.personId ? `<span class="sup-c ${a.status === 'declinado' ? 'no' : 'pend'}"><i style="background:${pColor(a.personId)}"></i>${esc(pName(a.personId).split(/\s+/)[0])} · ${a.status === 'declinado' ? 'no puede ir' : 'sin confirmar'}</span>` : `<span class="sup-c open">${esc(a.position || 'Posición')} · sin asignar</span>`)).join('')}</div></li>`;
            })
            .join('')}</ul>`
        : ''
    }</details>`;
}
const MANAGERS_PHILLY = ['mult2ujll39ya', 'mult3wdds4r3d', 'mulzkrb45rdj9', 'v-yesy', 'muly93vhju3as'];
/* Philly: lista fija. Otros espacios: quienes tienen título de Líder o Pastor (y los admin). */
const mgrIds = () =>
  SPACE === 'philly'
    ? [...new Set([...MANAGERS_PHILLY, ...(PH_ADMIN() ? [ME] : [])])]
    : [
        ...new Set([
          ...S.people.filter(p => (p.titles || []).some(t => /l[ií]der|pastor|admin/i.test(t))).map(p => p.id),
          ...(SPACE_ROLE === 'admin' && ME ? [ME] : []),
        ]),
      ];
const MANAGERS = { includes: id => mgrIds().includes(id), filter: f => mgrIds().filter(f) };
/* Arpa (el reproductor de pistas en la compu de Ricardo y la de medios): solo líderes, solo en computadora */
const arpaOk = () => MANAGERS.includes(ME) && matchMedia('(hover:hover) and (pointer:fine)').matches;
async function sendToArpa(svc) {
  const rows = (svc.setlist || []).filter(r => r.song);
  if (!rows.length) {
    toast('Este culto todavía no tiene canciones.');
    return;
  }
  if (!DL) {
    toast('Esta vista no permite descargar archivos. Abre Arca en el navegador de tu compu.');
    return;
  }
  const doc = {
    format: 'arpa-set',
    version: 1,
    name: (shortCulto(svc.title) + ' · ' + fDate(svc.date, { weekday: 'short', day: 'numeric', month: 'short' })).slice(0, 60),
    serviceId: svc.id,
    date: svc.date,
    songs: rows.map(r => {
      const so = S.songs.find(x => norm(x.title) === norm(r.song));
      return {
        title: r.song,
        artist: r.artist || '',
        key: normKey(r.key) || '',
        bpm: (so && Number(so.bpm)) || null,
        arcaId: so ? so.id : null,
      };
    }),
  };
  const fn = (svc.title + ' ' + svc.date).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) + '.arpa.json';
  try {
    await DL.save({ filename: fn, data: JSON.stringify(doc, null, 1) });
    toast('Listo. Si Arpa está abierto, el set ya se está cargando.');
  } catch (e) {
    if (e && e.code !== 'declined') toast('No se pudo descargar el set para Arpa.');
  }
}
function vTurno() {
  const me = ME && byId('people', ME);
  if (!me && mode === 'local' && !S.people.length) return `<div class="turno">${noConn()}</div>`;
  if (!me) {
    const email = ME_USER?.email || '';
    return `<div class="turno"><section class="panel" style="max-width:640px;margin:8vh auto;text-align:center">
      <div style="font-size:3rem;margin-bottom:8px">🔗</div>
      <h1>Cuenta sin vincular</h1>
      <p class="big">Esta cuenta de Arca todavía no está asignada a una persona.</p>
      <p class="muted">Pídele a Ricardo que ponga este correo en tu perfil de Persona:</p>
      <p style="font-weight:900;font-size:1.05rem;margin:12px 0">${esc(email || 'Sin correo')}</p>
      <p class="small">Cuando el correo de tu cuenta coincida con el correo de tu perfil, Arca te reconocerá automáticamente. No tendrás que escoger tu nombre cada vez.</p>
    </section></div>`;
  }
  const upto = addDays(TODAY, 120);
  const nowM = now.getHours() * 60 + now.getMinutes();
  const mine = sortBy(
    svcsBetween(TODAY, upto).filter(x => !x.cancelled && (x.assignments || []).some(a => a.personId === ME)),
    x => x.date + (x.time || ''),
  ).filter(x => x.date > TODAY || mins(x.time) + 120 >= nowM);
  const first = me.name.split(/\s+/)[0];
  const isBd = bdayMD(me) === TODAY.slice(5);
  const head =
    (isBd
      ? `<section class="hbd" style="margin-bottom:16px"><div class="hbd-t"><span class="spark"></span><div><h2>¡Feliz cumpleaños, ${esc(first)}!</h2><p>Todo el equipo de Philly celebra tu vida hoy. Que Dios te bendiga.</p></div></div></section>`
      : '') +
    `<div class="turno-top"><div class="me-top">${me.photo ? `<img class="meph" src="${assetUrl(me.photo)}" alt="">` : `<span class="meph bg${colorOf(me.id)}" aria-hidden="true">${esc(initials(me.name))}</span>`}<div><span class="gr" aria-hidden="true">ΕΙΡΗΝΗ ΥΜΙΝ</span><h1>Hola, ${esc(first)}</h1></div></div><button class="linkb" data-me="">No soy ${esc(first)}</button></div>`;
  const mgr = MANAGERS.includes(me.id)
    ? `<div class="tmgr"><button class="btn" data-act="newTask">Nueva tarea</button><button class="btn primary" data-act="newService">Nuevo servicio</button></div>`
    : '';
  const avisos = avisosRow([
    evHook('vigBanner'),
    evHook('vigSeed'),
    evHook('ventaBanner'),
    evHook('ventaSeed'),
    evHook('fundPanel'),
    evHook('evBanner', true),
    evHook('foodBanner', true),
    evHook('asBanner'),
  ]);
  const guest =
    CANWRITE === false && mode === 'live'
      ? `<div class="info warn" role="alert" style="margin-bottom:14px"><b>Estás viendo Arca como invitado.</b> Puedes ver todo, pero no confirmar. Suele pasar al abrir el link desde WhatsApp o Gmail: ábrelo en Safari o Chrome con tu sesión de Arca iniciada (o desde la app de Arca), con el correo de tu cuenta de Arca.</div>`
      : '';
  const leadGrp = () =>
    tGroup(
      'Para líderes',
      mgr + reviewPanel() + (SUPERVISORS.includes(ME) || PH_ADMIN() ? superPanel() : '') + reqPanel() + keysPanel() + pwPanel(),
    );
  const setGrp = () => tGroup('Ajustes', evHook('pushPanel') + ajustesPanel());
  if (!mine.length)
    return `<div class="turno">${head}${avisos}${guest}${tGroup('Lo tuyo', `<section class="tcard"><p class="big" style="margin:0">No tienes turnos programados por ahora.</p><p class="small">Cuando te programen, aparecerá aquí.</p></section>${myTasksPanel()}${devoPanel()}`)}${leadGrp()}${setGrp()}</div>`;
  let si = mine.findIndex(y => y.id === ui.turnoSel);
  if (si < 0) si = 0;
  const x = mine[si],
    a = (x.assignments || []).find(a => a.personId === ME),
    lead = (x.assignments || []).some(v => v.personId === ME && isLead(v)),
    myA = (x.assignments || []).filter(v => v.personId === ME),
    out = myA.every(v => v.status === 'declinado'),
    pend = !out && myA.some(v => v.status !== 'confirmado' && v.status !== 'declinado');
  const others = (x.assignments || [])
    .filter(v => v.personId && v.personId !== ME && v.status !== 'declinado')
    .sort((p, q) => isLead(q) - isLead(p));
  const songs = x.setlist || [];
  const songList = songsRead(x);
  const stTxt = b => (b.status === 'declinado' ? 'No vas' : b.status === 'confirmado' ? '✓ Confirmado' : 'Sin confirmar');
  const chooser =
    mine.length > 1
      ? `<nav class="tsel" aria-label="Tus fechas">${mine
          .slice(0, 8)
          .map((y, i) => {
            const b = (y.assignments || []).find(a => a.personId === ME);
            const d = parse(y.date);
            return `<button class="tsel-b ${i === si ? 'on' : ''} st-${b.status === 'declinado' ? 'no' : b.status === 'confirmado' ? 'ok' : 'pend'}" data-tsel="${y.id}" aria-pressed="${i === si}"><small>${esc(LDOW[d.getDay()].slice(0, 3))}</small><b>${d.getDate()}</b><span>${esc(stTxt(b))}</span></button>`;
          })
          .join('')}</nav>`
      : '';
  const card = `<div class="tsvc-main ${out ? 'out' : ''}">
    <p class="when">${esc(whenText(x.date))}</p>
    <h2 class="tday">${esc(LDOW[parse(x.date).getDay()])} ${parse(x.date).getDate()} de ${esc(parse(x.date).toLocaleDateString('es', { month: 'long' }))}</h2>
    <p class="tinfo">${esc(ampm(x.time))} · ${esc(x.title)}</p>
    <p class="role ${lead ? 'lead' : ''}">${out ? 'Marcaste que no puedes ir' : (lead ? '<span class="spark"></span>' : '') + (/^estar en multimedia$/.test(rolesOf(x, ME)) ? 'Te toca multimedia · letras' : 'Te toca ' + esc(rolesOf(x, ME)))}</p>
    ${pend ? `<div class="tconf"><p class="tq">¿Puedes ir a este culto?</p><div class="tbtns" style="margin:0"><button class="tb ok" data-can="${x.id}">Sí, confirmo</button><button class="tb warn" data-cant="${x.id}">No puedo ir</button></div></div>` : out ? `<div class="tconf">${tellLead(x)}<p class="small" style="margin:12px 0 8px">¿Cambió algo?</p><button class="tb wide ok" data-can="${x.id}">Sí puedo ir</button></div>` : `<p class="small" style="margin:10px 0 0"><b style="color:var(--ok)">✓ Confirmado.</b> ¡Gracias!</p>`}
    ${others.length ? `<p class="small" style="margin:12px 0 0">Con: ${others.map(o => `<span class="vc"><i style="background:${pColor(o.personId)}"></i>${esc(pName(o.personId).split(/\s+/)[0])}${isLead(o) ? ' (dirige)' : isVoice(o) ? '' : ' · ' + esc(o.position || '')}</span>`).join(' ')}</p>` : ''}
    ${!out ? `<a class="calb" href="${gcalSvc(x)}" target="_blank" rel="noopener">${CAL_SVG}Agregar a mi calendario</a>` : ''}
  </div>
  <div class="tsvc-songs"><h3 class="th3">Canciones <span>${songs.length ? songs.length + (songs.length === 1 ? ' canción' : ' canciones') : 'aún sin lista'}</span></h3>${songList}</div>
  ${!pend && !out ? `<div class="tsvc-quiet"><button class="tb wide warn" data-cant="${x.id}">No puedo ir</button><p class="small">Si te surge algo, avísale al equipo desde aquí.</p></div>` : ''}`;
  const dX = parse(x.date);
  const stBadge = out
    ? '<b class="tsb no">No vas</b>'
    : pend
      ? '<b class="tsb pend">Falta confirmar</b>'
      : '<b class="tsb ok">✓ Confirmado</b>';
  const svcFold = `<details class="tcard tfold tsvc" data-fold="servicio" ${foldAttr('servicio')}><summary><h2 class="th2">${mine.length > 1 ? 'Tus servicios' : 'Tu servicio'}</h2><p class="small">${esc(whenText(x.date))} · ${esc(LDOW[dX.getDay()])} ${dX.getDate()} · ${esc(ampm(x.time))} · ${esc(x.title)} ${stBadge}</p></summary>${chooser}${ui.saveFail === x.id ? `<div class="info warn" role="alert" style="margin-bottom:14px"><b>Tu respuesta no se guardó.</b> ${LASTERR === 'invalid_argument' || CANWRITE === false ? 'Arca te está dejando solo ver. Casi siempre es porque abriste el link desde WhatsApp o Gmail (sin tu sesión) o con otra cuenta: ábrelo en Safari o Chrome, o en la app de Arca, con el correo de tu cuenta de Arca.' : 'Revisa tu internet y vuelve a intentarlo.'} <span class="small">(código: ${esc(LASTERR || '-')})</span></div>` : ''}${card}</details>`;
  const next = mine.filter((y, i) => i !== si).slice(0, 6);
  const later = next.length
    ? `<details class="tcard tfold" data-fold="fechas" ${foldAttr('fechas')}><summary><h2 class="th2">Tus próximas fechas</h2><p class="small">${next.length} ${next.length === 1 ? 'fecha' : 'fechas'}</p></summary><ul class="tnext">${next
        .map(y => {
          const b = (y.assignments || []).find(a => a.personId === ME);
          return `<li><button class="linkb tnext-open" data-tsel="${y.id}"><b>${esc(LDOW[parse(y.date).getDay()].replace(/^./, c => c.toUpperCase()))} ${parse(y.date).getDate()} de ${esc(parse(y.date).toLocaleDateString('es', { month: 'long' }))}</b> · ver</button><span>${esc(ampm(y.time))} · ${esc(y.title)}${isLead(b) ? ' · <strong>diriges</strong>' : ''}${b.status === 'declinado' ? ' · no vas' : b.status !== 'confirmado' ? ' · <em class="pendq">sin confirmar</em>' : ''}</span>${b.status !== 'confirmado' && b.status !== 'declinado' ? `<span class="tbtns" style="margin:6px 0 0"><button class="tb sm ok" data-can="${y.id}">Confirmo</button><button class="tb sm warn" data-cant="${y.id}">No puedo</button></span>` : ''}</li>`;
        })
        .join('')}</ul></details>`
    : '';
  return `<div class="turno">${head}${avisos}${guest}${tGroup('Lo tuyo', svcFold + later + myTasksPanel() + devoPanel())}${leadGrp()}${setGrp()}</div>`;
}
/* Orden de Tú e Inicio: avisos en una fila deslizable y grupos con título (nada se quita, solo se ordena) */
function avisosRow(parts) {
  const L = parts.filter(h => h && String(h).trim());
  if (!L.length) return '';
  if (L.length === 1) return L[0];
  return `<section class="avisos" aria-label="Avisos"><div class="avisos-h"><h2 class="tgrp">Avisos</h2><span class="small avisos-sw">${L.length} · desliza para ver todos</span></div><div class="avisos-row">${L.map(h => `<div class="aviso">${h}</div>`).join('')}</div></section>`;
}
function tGroup(t, html) {
  return html && String(html).trim() ? `<section class="tgroup"><h2 class="tgrp">${esc(t)}</h2>${html}</section>` : '';
}
function ajustesPanel() {
  const lite = document.documentElement.classList.contains('lite');
  return `<section class="tcard aj"><button class="aj-b" data-lite aria-pressed="${lite}"><span>Modo ligero</span><b>${lite ? 'Encendido' : 'Apagado'}</b></button><button class="aj-b" data-tourstart><span>¿Cómo se usa Arca? Ver el tour</span><b aria-hidden="true">›</b></button><button class="aj-b" data-go="inicio"><span>Ir a la app completa</span><b aria-hidden="true">›</b></button><button class="aj-b" data-mypw><span>Cambiar mi contraseña</span><b aria-hidden="true">›</b></button><button class="aj-b" data-logout><span>Cerrar sesión</span><b aria-hidden="true">›</b></button></section>`;
}
async function setMyStatus(sid, st) {
  const svc = svcLookup(sid);
  if (!svc) return;
  const list = (svc.assignments || []).map(a => (a.personId === ME ? { ...a, status: st } : a));
  const ok = await save('services', { ...svc, assignments: list });
  ui.saveFail = ok ? '' : sid;
  if (ok && st === 'confirmado') estBurst();
  if (ok) toast(st === 'declinado' ? 'Listo. Quedó marcado que no puedes ir.' : 'Listo. Quedaste confirmado.');
  render();
}
const bdayMD = p => (p && /^\d{4}-\d{2}-\d{2}$/.test(p.birth || '') ? p.birth.slice(5) : '');
function nextBday(p) {
  const md = bdayMD(p);
  if (!md) return null;
  const y = parse(TODAY).getFullYear();
  let d = `${y}-${md}`;
  if (md === '02-29' && new Date(y, 1, 29).getMonth() !== 1) d = `${y}-03-01`;
  if (d < TODAY) d = `${y + 1}-${md === '02-29' ? '03-01' : md}`;
  return d;
}
const bdayWhen = d => {
  const n = Math.round((parse(d) - parse(TODAY)) / 864e5);
  return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'En ' + n + ' días';
};
/* Todos los roles de una persona en un culto: "dirigir y tocar (Guitarra)" */
function rolesOf(s, pid) {
  const L = (s.assignments || []).filter(a => a.personId === pid && a.status !== 'declinado');
  if (!L.length) return '';
  const r = [];
  if (L.some(isLead)) r.push('dirigir');
  else if (L.some(isVoice)) r.push('cantar');
  const ins = L.filter(a => !isVoice(a) && !/multimedia/i.test(a.position || ''))
    .map(a => a.position)
    .filter(Boolean);
  if (ins.length) r.push('tocar (' + [...new Set(ins)].join(', ') + ')');
  else if (L.some(a => !isVoice(a) && !/multimedia/i.test(a.position || ''))) r.push('tocar');
  if (L.some(a => /multimedia/i.test(a.position || ''))) r.push('estar en multimedia');
  return r.length > 1 ? r.slice(0, -1).join(', ') + ' y ' + r[r.length - 1] : r[0];
}
/* Después de decir "no puedo": avisar al grupo de Philly (WhatsApp abre el selector de chat) */
function tellLead(s) {
  const me = byId('people', ME);
  if (!me) return '';
  const roles = rolesOf({ ...s, assignments: (s.assignments || []).map(a => ({ ...a, status: 'pendiente' })) }, ME);
  const d = parse(s.date);
  const fecha = `${LDOW[d.getDay()]} ${d.getDate()} de ${d.toLocaleDateString('es', { month: 'long' })}`;
  const msg = `⚠️ ${me.name.split(/\s+/)[0]} no podrá ir el ${fecha} a las ${ampm(s.time)} (${s.title})${roles ? '. Le tocaba ' + roles : ''}.\n\n¿Alguien puede cubrir? 🙏\n${ARCA_URL}`;
  return `<a class="tb wide" style="text-decoration:none;text-align:center;display:block" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Avisar al grupo de Philly por WhatsApp</a><p class="small" style="margin:6px 0 0">Se abre WhatsApp: elige el chat del grupo y envía.</p>`;
}
const ARCA_URL = 'https://arca-tau-steel.vercel.app';
const waNum = p => {
  const ph = String((p && p.phone) || '').replace(/\D/g, '');
  return ph ? (ph.length === 8 ? '503' + ph : ph) : '';
};
function waAssign(s, a, big) {
  const p = a && a.personId && byId('people', a.personId);
  if (!p || a.status === 'declinado') return '';
  const first = p.name.split(/\s+/)[0];
  const d = parse(s.date);
  const role = rolesOf(s, a.personId) || 'servir';
  const fecha = `${LDOW[d.getDay()]} ${d.getDate()} de ${d.toLocaleDateString('es', { month: 'long' })}`;
  const msg = `Hola ${first} 👋 Te toca ${role} el ${fecha} a las ${ampm(s.time)} (${s.title}).\n\n¿Me confirmas en Arca? Entra a tu pestaña "Tú" y toca "Sí, confirmo":\n${ARCA_URL}\n\n(Inicia sesión con el correo de tu cuenta de Arca. Si ya la instalaste en tu teléfono, ábrela desde ahí.)\n\n¡Dios te bendiga!`;
  const num = waNum(p);
  return `<a class="${big ? 'btn sm' : 'wa-b'}" href="https://wa.me/${num}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" aria-label="Avisar a ${esc(first)} por WhatsApp" title="${num ? 'Avisar a ' + esc(first) + ' por WhatsApp' : 'Sin teléfono guardado: elegirás el contacto en WhatsApp'}">Avisar</a>`;
}
function waBtn(p) {
  const first = p.name.split(/\s+/)[0];
  const msg = `¡Feliz cumpleaños, ${first}! 🎉 De parte de todo el equipo de Philly: que Dios te bendiga grandemente en este nuevo año de vida. ¡Te queremos!`;
  const ph = String(p.phone || '').replace(/\D/g, '');
  const num = ph ? (ph.length === 8 ? '503' + ph : ph) : '';
  return `<a class="btn sm" href="https://wa.me/${num}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Felicitar a ${esc(first)} por WhatsApp</a>`;
}
