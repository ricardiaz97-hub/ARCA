/* Arca · Buscador (Ctrl+K), dibujar la pantalla, ir a otra pestaña y todos los clics. */
/* ---------- command palette ---------- */
let pal = null;
const norm = x =>
  String(x || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
function palItems(q) {
  const Q = norm(q.trim()),
    out = [];
  const add = (grp, label, hint, run) => {
    if (!Q || norm(label + ' ' + (hint || '')).includes(Q)) out.push({ grp, label, hint, run });
  };
  if (ADMIN()) {
    add('Crear', 'Agregar persona', '', () => editPerson());
    add('Crear', 'Nuevo evento', '', () => editEvent({}, TODAY));
  }
  add('Crear', 'Nuevo proyecto', '', () => {
    go('tareas', false);
    editProject();
  });
  navList().forEach(([k, l]) => add('Ir a', l, '', () => go(k, false)));
  add('Ir a', 'Horario semanal', 'Servicios', () => {
    ui.svcTab = 'horario';
    go('servicios', false);
  });
  add('Ir a', 'Repertorio de canciones', 'Servicios', () => {
    ui.svcTab = 'canciones';
    go('servicios', false);
  });
  upcomingSvcs(28).forEach(s =>
    add('Próximos cultos', s.title, fDate(s.date) + ' · ' + ampm(s.time), () => {
      ui.route = 'servicios';
      ui.serviceId = s.id;
      render();
      window.scrollTo(0, 0);
    }),
  );
  if (Q) {
    sortBy(S.people, p => p.name).forEach(p => add('Personas', p.name, p.email || '', () => editPerson(p)));
    (isLocked('all') ? [] : visTasks()).forEach(t => add('Tareas', t.title, t.due ? fDate(t.due) : '', () => editTask(t)));
    S.songs.forEach(x => add('Canciones', x.title, x.key || '', () => editSong(x)));
    S.teams.forEach(t => add('Equipos', t.name, '', () => editTeam(t)));
  }
  const per = {};
  return out.filter(x => (per[x.grp] = (per[x.grp] || 0) + 1) <= (Q ? 8 : 5));
}
function palSelect(i) {
  pal.sel = i;
  $('#palList')
    .querySelectorAll('.opt')
    .forEach(li => li.setAttribute('aria-selected', String(+li.dataset.pi === i)));
  $('#palInput').setAttribute('aria-activedescendant', 'po' + i);
  document.getElementById('po' + i)?.scrollIntoView({ block: 'nearest' });
}
function palRun(i) {
  const it = pal && pal.items[i];
  if (!it) return;
  closePalette();
  it.run();
}
function palRender() {
  pal.items = palItems(pal.q);
  let g = '';
  $('#palList').innerHTML = pal.items.length
    ? pal.items
        .map((it, i) => {
          let h = '';
          if (it.grp !== g) {
            g = it.grp;
            h = `<li class="grp" role="presentation">${esc(g)}</li>`;
          }
          return (
            h +
            `<li class="opt" role="option" id="po${i}" data-pi="${i}" aria-selected="${i === pal.sel}"><span class="trunc">${esc(it.label)}</span>${it.hint ? `<span class="hint">${esc(it.hint)}</span>` : ''}</li>`
          );
        })
        .join('')
    : '<li class="grp">Sin resultados</li>';
  $('#palList')
    .querySelectorAll('.opt')
    .forEach(li => {
      li.onmousemove = () => {
        if (+li.dataset.pi !== pal.sel) palSelect(+li.dataset.pi);
      };
      li.onclick = () => palRun(+li.dataset.pi);
    });
  palSelect(Math.min(pal.sel, Math.max(pal.items.length - 1, 0)));
}
function openPalette() {
  if (mode !== 'live' || !ME_USER) return;
  if (pal) return;
  if (drawerOpen) closeDrawer();
  pal = { q: '', sel: 0, items: [] };
  const root = document.createElement('div');
  root.id = 'palRoot';
  root.innerHTML = `<div class="pal-scrim"></div><div class="pal" role="dialog" aria-modal="true" aria-label="Buscar o crear"><input id="palInput" type="text" placeholder="Busca personas, cultos, tareas… o escribe lo que quieres crear" autocomplete="off" role="combobox" aria-controls="palList" aria-expanded="true"><ul id="palList" role="listbox"></ul><div class="foot"><span>↑ ↓ moverse</span><span>↵ abrir</span><span>esc cerrar</span></div></div>`;
  document.body.appendChild(root);
  root.querySelector('.pal-scrim').onclick = closePalette;
  const inp = $('#palInput');
  inp.oninput = () => {
    pal.q = inp.value;
    pal.sel = 0;
    palRender();
  };
  inp.onkeydown = e => {
    const n = pal.items.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      n && palSelect((pal.sel + 1) % n);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      n && palSelect((pal.sel - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      palRun(pal.sel);
    }
  };
  palRender();
  inp.focus();
}
function closePalette() {
  document.getElementById('palRoot')?.remove();
  pal = null;
}

/* ---------- render ---------- */
/* Filas de cultos que aún apuntan a un PDF de antes de Google Drive (/_blob/): si la canción ya tiene
   su PDF en Drive (mismo tono si se puede), la fila usa ese. Solo en memoria; se guarda la próxima vez que se edite el culto. */
function healPdfs() {
  for (const sv of S.services)
    for (const r of sv.setlist || []) {
      if (!r.pdf || !r.pdf.id || isDriveAsset(r.pdf.id)) continue;
      const so = S.songs.find(x => norm(x.title) === norm(r.song));
      if (!so) continue;
      const v = rowVer(r, so),
        k = normKey(r.pdfKey || r.key);
      const drv = L => (L || []).filter(x => x.pdf && isDriveAsset(x.pdf.id));
      const mine = drv(v && v.pdfs),
        all = drv(songPdfs(so));
      const c = mine.find(x => x.key === k) || all.find(x => x.key === k) || mine[0] || all[0];
      if (c) {
        r.pdf = c.pdf;
        r.pdfKey = c.key || r.pdfKey;
      }
    }
}
/* dir: solo al volver con Atrás (-1) o Adelante (1); si no, se calcula por el orden del menú. false = sin animación (teclado) */
let VISTA_PREV = null;
function render(dir) {
  if (DRAG) return;
  if (mode !== 'live' || !ME_USER) {
    if (mode !== 'live' && mode !== 'loading') renderAuth();
    return;
  }
  try {
    syncLogout();
  } catch (e) {}
  try {
    healPdfs();
  } catch (e) {
    console.warn('healPdfs', e);
  }
  const a = document.activeElement,
    fid = a && a.id && $('#main').contains(a) ? a.id : null,
    sel = fid && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null,
    val = fid && a.tagName === 'INPUT' && !a.dataset.tkadd ? a.value : null;
  const antes = vistaClave(vistaActual()),
    clave = antes + '|' + CARGA,
    cambio = clave !== VISTA_PREV?.clave,
    foto = movAntes(),
    alto = scrollY;
  if (cambio && typeof dir !== 'number' && dir !== false) {
    const L = navList().map(n => n[0]),
      a = L.indexOf(VISTA_PREV?.route),
      b = L.indexOf(ui.route);
    dir = a < 0 || b < 0 || a === b ? 0 : Math.sign(b - a);
  }
  renderNav();
  document.body.classList.toggle('simple', ui.route === 'turno');
  document.body.dataset.route = ui.route;
  const v =
    {
      turno: vTurno,
      inicio: vInicio,
      servicios: vServicios,
      alabanzas: vAlabanzas,
      personas: vPersonas,
      equipos: vEquipos,
      calendario: vCalendario,
      tareas: vTareas,
      devocionales: vDevos,
      evento: () => evHook('vEvento'),
      comida: () => evHook('vComida'),
      cuentas: () => evHook('vCuentas'),
      asistencia: () => evHook('vAsistencia'),
      venta: () => evHook('vVenta'),
      vigilia: () => evHook('vVigilia'),
    }[ui.route] || vInicio;
  /* En otros espacios (JEV+) las pantallas vienen de su propio archivo (jev.js) */
  const sv = SPACE !== 'philly' && typeof window.spaceView === 'function' ? window.spaceView(SPACE, ui.route) : null;
  $('#main').innerHTML =
    CARGA !== 'lista' ? vCarga() : mode === 'local' && isEmpty() && ui.route !== 'inicio' && ui.route !== 'turno' ? noConn() : (sv || v)();
  if (fid) {
    const el = document.getElementById(fid);
    if (el) {
      if (val != null && el.value !== val) el.value = val;
      el.focus();
      if (sel)
        try {
          el.setSelectionRange(...sel);
        } catch (e) {}
    }
  }
  if (ui.focusId) {
    const el = document.getElementById(ui.focusId);
    ui.focusId = null;
    if (el) el.focus();
  }
  {
    const q = document.activeElement;
    if (q && q.dataset && q.dataset.qa && q.value) drawSug(q.dataset.qa, q.value);
  }
  bindDnD();
  const wk = document.querySelector('.weekwrap'),
    td = document.querySelector('.day.today');
  if (wk && td && wk.scrollWidth > wk.clientWidth && wk.scrollLeft === 0) wk.scrollLeft = td.offsetLeft - 8;
  VISTA_PREV = { clave: vistaClave(vistaActual()) + '|' + CARGA, route: ui.route };
  if (dir === false) $('#main').classList.remove('entra');
  else movDespues(foto, cambio, dir);
  anotaVista(antes, alto);
}
function go(r, anim = true) {
  ui.route = r;
  ui.serviceId = null;
  ui.devoId = null;
  render(anim ? undefined : false);
  window.scrollTo(0, 0);
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const upg = e.target.closest && e.target.closest('[data-upd]');
  if (upg) {
    e.stopPropagation();
    return openUpdate(upg.dataset.upd);
  }
  const apr = e.target.closest && e.target.closest('[data-approve]');
  if (apr) {
    const ok = await pushUpdate(apr.dataset.approve, { kind: 'approve', text: '' }, 'done');
    if (ok) toast('Tarea aprobada y completada.');
    return render();
  }
  const chg = e.target.closest && e.target.closest('[data-changes]');
  if (chg) {
    if (!chg.dataset.arm) {
      chg.dataset.arm = 1;
      chg.textContent = '¿Seguro? Toca otra vez';
      setTimeout(() => {
        if (chg.isConnected) {
          delete chg.dataset.arm;
          chg.textContent = 'Pedir cambios';
        }
      }, 4000);
      return;
    }
    const ok = await pushUpdate(chg.dataset.changes, { kind: 'changes', text: '' }, 'doing');
    if (ok) toast('Listo: la tarea volvió a “En curso”.');
    return render();
  }
  const tpo = e.target.closest && e.target.closest('[data-tpose]');
  if (tpo) {
    const [sid, rid] = tpo.dataset.tpose.split('|');
    const sv = svcLookup(sid);
    const r = sv && (sv.setlist || []).find(x => x.id === rid);
    if (!r) return;
    const so = S.songs.find(x => norm(x.title) === norm(r.song));
    const vv = so && rowVer(r, so);
    const src = tpSourcesFor(so, vv && vv.id).filter(x => x.key !== r.key);
    return openTranspose({
      mode: 'save',
      title: r.song,
      songId: so && so.id,
      sid,
      rid,
      verId: vv && vv.id,
      to: normKey(r.key),
      sources: src,
    });
  }
  const tps = e.target.closest && e.target.closest('[data-tpsong]');
  if (tps) {
    const so = byId('songs', tps.dataset.tpsong);
    if (!so) return;
    try {
      closeDrawer();
    } catch (_) {}
    return openTranspose({ mode: 'save', title: so.title, songId: so.id, to: '', sources: tpSourcesFor(so) });
  }
  const dvo = e.target.closest && e.target.closest('[data-devo]');
  if (dvo) {
    ui.route = 'devocionales';
    ui.devoId = dvo.dataset.devo;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (e.target.closest && e.target.closest('[data-devoback]')) {
    ui.devoId = null;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (e.target.closest && e.target.closest('[data-devonew]')) return editDevo();
  const dve = e.target.closest && e.target.closest('[data-devoedit]');
  if (dve) return editDevo(byId('devos', dve.dataset.devoedit) || {});
  const dvs = e.target.closest && e.target.closest('[data-devocsend]');
  if (dvs) return sendDevoComment(dvs.dataset.devocsend);
  const dvc = e.target.closest && e.target.closest('[data-devocdel]');
  if (dvc) {
    if (!dvc.dataset.arm) {
      dvc.dataset.arm = 1;
      dvc.textContent = '¿Borrar?';
      return;
    }
    await remove('devocomments', dvc.dataset.devocdel);
    return render();
  }
  const scp = e.target.closest && e.target.closest('[data-setcopy]');
  if (scp) {
    const sv = svcLookup(scp.dataset.setcopy);
    if (sv) {
      try {
        await navigator.clipboard.writeText(setWaText(sv));
        toast('Lista copiada. Pégala en WhatsApp.');
      } catch (x) {
        toast('No se pudo copiar. Usa “Enviar lista por WhatsApp”.');
      }
    }
    return;
  }
  const msp = e.target.closest && e.target.closest('[data-mysetpdf]');
  if (msp) return buildMySetPdf(msp.dataset.mysetpdf);
  const msg = e.target.closest && e.target.closest('[data-mysong]');
  if (msg) {
    const [a, b] = msg.dataset.mysong.split('|');
    return viewMySong(a, b);
  }
  const dpt = e.target.closest && e.target.closest('[data-duptask]');
  if (dpt) return dupTask(dpt.dataset.duptask);
  const sk = e.target.closest && e.target.closest('[data-setkey]');
  if (sk) {
    const [id, k] = sk.dataset.setkey.split('|');
    return setSongKey(id, k);
  }
  const qp = e.target.closest && e.target.closest('[data-qpick]');
  if (qp) return qaPick(qp.dataset.qpick, qp.dataset.title);
  const qn = e.target.closest && e.target.closest('[data-qnew]');
  if (qn) return qaNew(qn.dataset.qnew, qn.dataset.title);
  const qg = e.target.closest && e.target.closest('[data-qgo]');
  if (qg) return qaSearch(qg.dataset.qgo);
  const ulk = e.target.closest && e.target.closest('[data-unlock]');
  if (ulk) return askUnlock(ulk.dataset.unlock);
  const lks = e.target.closest && e.target.closest('[data-lockset]');
  if (lks) return editLock(lks.dataset.lockset);
  const rlk = e.target.closest && e.target.closest('[data-relock]');
  if (rlk) {
    forgetUnlock(rlk.dataset.relock);
    toast('Bloqueado de nuevo en este teléfono.');
    return render();
  }
  const rop = e.target.closest && e.target.closest('[data-reopen]');
  if (rop) {
    const ok = await pushUpdate(rop.dataset.reopen, { kind: 'update', text: 'Reabierta' }, 'doing');
    if (ok) toast('Tarea reabierta: volvió a “En curso”.');
    return render();
  }
  if (e.target.closest && e.target.closest('.tk input,.tk label,.tk a,.tkcol>summary,.mytk-m input,.mytk-m label,.mytk-m a')) return;
  const tko = e.target.closest && e.target.closest('[data-open]');
  if (tko && !e.target.closest('button')) {
    return editTask(byId('tasks', tko.dataset.open) || {});
  }
  const tkd = e.target.closest && e.target.closest('[data-tkdone]');
  if (tkd) {
    const t = byId('tasks', tkd.dataset.tkdone);
    if (!t) return;
    tkd.classList.add('on');
    const ok = await save('tasks', { ...t, status: 'done' });
    if (ok) toast('¡Bien! Tarea completada.');
    return render();
  }
  if (e.target.closest && e.target.closest('[data-tourstart]')) return startTour(false);
  if (e.target.closest && e.target.closest('[data-tourhintx]')) {
    try {
      localStorage.setItem('arca.tourHint', '1');
    } catch (_) {}
    return render();
  }
  const ssh = e.target.closest && e.target.closest('[data-socshare]');
  if (ssh) return socShare(ssh.dataset.socshare);
  const rqo = e.target.closest && e.target.closest('[data-reqok]');
  if (rqo) return approveReq(rqo.dataset.reqok);
  const pwr = e.target.closest && e.target.closest('[data-pwreset]');
  if (pwr) {
    pwr.disabled = true;
    pwr.textContent = 'Creando…';
    return pwResolve(pwr.dataset.pwreset, 'reset');
  }
  const pwn = e.target.closest && e.target.closest('[data-pwno]');
  if (pwn) {
    if (!pwn.dataset.arm) {
      pwn.dataset.arm = 1;
      pwn.textContent = '¿Seguro? Toca otra vez';
      return;
    }
    return pwResolve(pwn.dataset.pwno, 'dismiss');
  }
  const pwc = e.target.closest && e.target.closest('[data-pwcopy]');
  if (pwc) {
    try {
      await navigator.clipboard.writeText(pwc.dataset.pwcopy);
      toast('Mensaje copiado.');
    } catch (x) {
      toast('No se pudo copiar.');
    }
    return;
  }
  if (e.target.closest && e.target.closest('[data-mypw]')) return changeMyPassword(false);
  if (e.target.closest && e.target.closest('[data-bulkpdf]')) return openBulkPdf();
  if (e.target.closest && e.target.closest('[data-logout]')) return logout();
  const rqn = e.target.closest && e.target.closest('[data-reqno]');
  if (rqn) {
    if (!rqn.dataset.arm) {
      rqn.dataset.arm = 1;
      rqn.textContent = '¿Seguro? Toca otra vez';
      return;
    }
    const r = byId('requests', rqn.dataset.reqno);
    if (r && (await save('requests', { ...r, status: 'descartada', reviewedBy: ME }))) toast('Solicitud descartada.');
    return render();
  }
  const rqs = e.target.closest && e.target.closest('[data-reqsent]');
  if (rqs) {
    const r = byId('requests', rqs.dataset.reqsent);
    if (r)
      setTimeout(
        async () => {
          if (await save('requests', { ...r, accessSent: true, accessSentAt: new Date().toISOString() }))
            toast('Listo: ' + (r.name || '') + ' ya tiene su acceso.');
          render();
        },
        rqs.tagName === 'A' ? 800 : 0,
      );
    if (rqs.tagName !== 'A') return;
    return;
  }
  if (e.target.closest && e.target.closest('[data-invset]')) return setInviteUrl();
  if (e.target.closest && e.target.closest('[data-invcopy]')) {
    try {
      await navigator.clipboard.writeText(inviteUrl());
      toast('Link copiado.');
    } catch (x) {
      toast('No se pudo copiar. Mantén presionado el botón de WhatsApp.');
    }
    return;
  }
  const slu = e.target.closest && e.target.closest('[data-sluse]');
  if (slu) return slCopy({ setId: slu.dataset.sluse });
  const sle = e.target.closest && e.target.closest('[data-sledit]');
  if (sle) return slEdit(sle.dataset.sledit);
  const wze = e.target.closest && e.target.closest('[data-wzedit]');
  if (wze) {
    try {
      closeDrawer();
    } catch (_) {}
    return openEditWizard(wze.dataset.wzedit);
  }
  const wzv = e.target.closest && e.target.closest('[data-wzaddv]');
  if (wzv) {
    const [id, vid] = wzv.dataset.wzaddv.split('|');
    try {
      closeDrawer();
    } catch (_) {}
    openKeyWizard(id);
    if (wiz) {
      const v = songVersions(byId('songs', id)).find(x => x.id === vid);
      if (v) Object.assign(wiz.d, { verId: v.id, verLabel: v.label, url: v.url });
      drawWizard(true);
    }
    return;
  }
  const wza = e.target.closest && e.target.closest('[data-wzadd]');
  if (wza) {
    const id = wza.dataset.wzadd;
    try {
      closeDrawer();
    } catch (_) {}
    return openKeyWizard(id);
  }
  const el = e.target.closest('button,[data-svc],[data-task],[data-person],[data-event],[data-song],[data-day],[data-rec],[data-go]');
  if (!el || el.closest('#drawerRoot')) return;
  const d = el.dataset;
  if (d.go) {
    if (d.proj !== undefined) ui.fProject = d.proj;
    return go(d.go);
  }
  if (d.svc) {
    ui.svcEdit = false;
    ui.route = 'servicios';
    ui.serviceId = d.svc;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if ('back' in d) {
    ui.svcEdit = false;
    ui.serviceId = null;
    render();
    return;
  }
  if (d.task) return editTask(byId('tasks', d.task) || {});
  if (d.person) return editPerson(byId('people', d.person) || {});
  if (d.event) return editEvent(byId('events', d.event) || {});
  if (d.song) return editSong(byId('songs', d.song) || {});
  if (d.team) return editTeam(byId('teams', d.team) || {});
  if (d.rec) return editRecurring(byId('recurring', d.rec) || {});
  if (d.svctab) {
    ui.svcTab = d.svctab;
    return render();
  }
  if (d.tview) {
    ui.taskView = d.tview;
    try {
      localStorage.setItem('nave.taskView', d.tview);
    } catch (x) {}
    return render();
  }
  if (d.proj !== undefined) {
    ui.fProject = d.proj;
    return render();
  }
  if (d.mon) {
    const n = Number(d.mon);
    ui.month = n === 0 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(ui.month.getFullYear(), ui.month.getMonth() + n, 1);
    return render();
  }
  const svc = svcLookup(ui.serviceId);
  if (d.add && svc) return editItem(svc, null, d.add);
  if (d.item && svc)
    return editItem(
      svc,
      svc.items.find(i => i.id === d.item),
    );
  if (d.mv && svc) {
    const [i, dir] = d.mv.split(':').map(Number);
    const items = [...svc.items];
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    return save('services', { ...svc, items });
  }
  if (d.svcedit) {
    ui.route = 'servicios';
    ui.serviceId = d.svcedit;
    ui.svcEdit = true;
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (d.me !== undefined) {
    if (d.me && LOCKED.includes(d.me)) {
      try {
        if (localStorage.getItem('arca.meok') === d.me) {
          setMe(d.me, true);
          window.scrollTo(0, 0);
          render();
          return maybeTourAfterPick();
        }
      } catch (_) {}
      return askPass(d.me);
    }
    setMe(d.me);
    window.scrollTo(0, 0);
    render();
    return maybeTourAfterPick();
  }
  if (d.cant) return setMyStatus(d.cant, 'declinado');
  if (d.can) return setMyStatus(d.can, 'confirmado');
  if (d.tsel) {
    ui.turnoSel = d.tsel;
    FOLD.servicio = true;
    try {
      localStorage.setItem('arca.fold2', JSON.stringify(FOLD));
    } catch (_) {}
    render();
    const c = document.querySelector('.tsvc');
    if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  if (d.libsort) {
    ui.libSort = d.libsort;
    return render();
  }
  if (d.rolp !== undefined) {
    ui.rolPerson = ui.rolPerson === d.rolp ? '' : d.rolp;
    return render();
  }
  if (d.rolm) {
    const n = Number(d.rolm),
      b = ui.rolMonth || new Date(now.getFullYear(), now.getMonth(), 1);
    ui.rolMonth = n === 0 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(b.getFullYear(), b.getMonth() + n, 1);
    return render();
  }
  const tsv = d.sid ? svcLookup(d.sid) : svc;
  if (d.clear && tsv) {
    if (!el.dataset.arm) {
      el.dataset.arm = 1;
      const t = el.textContent;
      el.textContent = '¿Seguro? Toca otra vez';
      el.classList.add('armed');
      setTimeout(() => {
        if (el.isConnected) {
          delete el.dataset.arm;
          el.textContent = t;
          el.classList.remove('armed');
        }
      }, 4000);
      return;
    }
    if (d.clear === 'items') {
      await save('services', { ...tsv, items: [] });
      toast('Listo: el orden quedó vacío.');
      return render();
    }
    if (d.clear === 'setlist') {
      await save('services', { ...tsv, setlist: [], setPdf: null });
      toast('Listo: la lista de canciones quedó vacía.');
      return render();
    }
  }
  if (d.pdfrm && tsv)
    return setRows(
      tsv,
      (tsv.setlist || []).map(r => (r.id === d.pdfrm ? { ...r, pdf: null, pdfKey: '' } : r)),
    );
  if (d.sldel && tsv)
    return setRows(
      tsv,
      (tsv.setlist || []).filter(r => r.id !== d.sldel),
    );
  if (d.asg && svc)
    return editAssignment(
      svc,
      svc.assignments.find(a => a.id === d.asg),
    );
  if (d.cycle && svc) {
    const list = svc.assignments.map(a => (a.id === d.cycle ? { ...a, status: ASG_ST[(ASG_ST.indexOf(a.status) + 1) % 3] } : a));
    return save('services', { ...svc, assignments: list });
  }
  if (d.day && !e.target.closest('.ev')) {
    if (ADMIN()) return editEvent({}, d.day);
    return;
  }
  switch (d.act) {
    case 'newService':
      return editService();
    case 'editService':
      return editService(svc);
    case 'dupService': {
      const date = addDays(svc.date, 7);
      const id = svc.recurringId ? 'r-' + svc.recurringId + '-' + date : uid();
      const base = svcLookup(id) || {};
      await save('services', {
        ...svc,
        ...(svc.recurringId ? { title: base.title || svc.title, time: base.time || svc.time } : {}),
        id,
        date,
        cancelled: false,
        items: (svc.items || []).map(i => ({ ...i, id: uid() })),
        assignments: (svc.assignments || []).map(a => ({ ...a, id: uid(), personId: '', status: 'pendiente' })),
        sample: svc.sample || false,
      });
      ui.serviceId = id;
      toast('Orden copiado a la próxima semana. Las posiciones quedaron abiertas para programar.');
      return render();
    }
    case 'fromPrev': {
      const prev = lastPlanOf(svc);
      if (!prev) return;
      await save('services', {
        ...svc,
        items: prev.items.map(i => ({ ...i, id: uid() })),
        assignments: lineupFor(svc.recurringId).length
          ? lineupFor(svc.recurringId).map(a => ({ ...a, id: uid() }))
          : (prev.assignments || []).map(a => ({ ...a, id: uid(), personId: '', status: 'pendiente' })),
        notes: prev.notes || '',
      });
      toast('Orden copiado. Ahora programa a quién le toca.');
      return render();
    }
    case 'cancelSvc': {
      await save('services', { ...svc, cancelled: !svc.cancelled });
      toast(svc.cancelled ? 'Fecha restaurada.' : 'Culto cancelado para esta fecha.');
      return render();
    }
    case 'saveLineup': {
      const rec = byId('recurring', svc.recurringId);
      if (!rec) return;
      await save('recurring', {
        ...rec,
        lineup: (svc.assignments || []).map(({ id, ...a }) => ({ ...a, status: 'confirmado', fromTeam: false })),
      });
      toast(`Listo: este equipo queda fijo para todos los ${DOW[parse(svc.date).getDay()].toLowerCase()} de “${rec.title}”.`);
      return render();
    }
    case 'newRec':
      return editRecurring();
    case 'more':
      ui.horizon += 28;
      return render();
    case 'addAsg':
      return editAssignment(svc);
    case 'newSong':
      return openSongWizard();
    case 'newPerson':
      return ADMIN() ? editPerson() : null;
    case 'permisos':
      return openPermisos();
    case 'newTeam':
      return ADMIN() ? editTeam() : null;
    case 'newEvent':
      if (!ADMIN()) return;
      return editEvent({}, ui.month.getMonth() === now.getMonth() ? TODAY : iso(ui.month));
    case 'newTask':
      return editTask();
    case 'projTask':
      return editTask({}, { projectId: ui.fProject || '' });
    case 'newProject':
      return editProject();
    case 'editProject':
      return editProject(byId('projects', ui.fProject));
    case 'palette':
      return openPalette();
    case 'repeatSet': {
      const prev = prevSetOf(tsv);
      if (!prev) return;
      await setRows(
        tsv,
        prev.setlist.map(r => ({ ...r, id: uid() })),
      );
      toast(`Lista del ${fDate(prev.date, { day: 'numeric', month: 'short' })} copiada. Cambia lo que necesites.`);
      return;
    }
    case 'pasteSet':
      return openForm({
        title: 'Pegar lista de alabanzas',
        saveLabel: 'Agregar canciones',
        intro: `<div class="info gold"><b>Pega una canción por línea</b><span>Desde Excel o Google Sheets copia las columnas en este orden: <b>Canción, Artista, Versión, Nota, Voz, Drive</b>. También sirve texto como <span class="mono">Grande y Fuerte - Miel San Marcos - G - Masculina</span>.</span></div>`,
        fields: [{ id: 'text', label: 'Lista', type: 'textarea', ph: 'Canción	Artista	Versión	Nota	Voz' }],
        onSave: async v => {
          const add = parseSetlist(v.text);
          if (!add.length) {
            toast('No encontré canciones. Pon una por línea.');
            return;
          }
          const fresh = svcLookup(tsv.id) || tsv;
          await setRows(fresh, [...(fresh.setlist || []), ...add.map(r => fillFromRepertoire({ drive: '', ...r }))]);
          for (const r of add) await syncSong(r);
          const noLink = add.filter(r => !r.version).length;
          toast(
            `${add.length} ${add.length === 1 ? 'canción agregada' : 'canciones agregadas'}${noLink ? `. ${noLink} sin link: usa “Buscar” o pídele a Claude que los llene.` : '.'}`,
          );
        },
      });
    case 'toOrder': {
      const sv = svcLookup(tsv.id) || tsv;
      const rows = (sv.setlist || []).filter(r => r.song);
      if (!rows.length) return;
      const items = sv.items || [];
      const old = items.filter(i => i.kind === 'song');
      const mk = r => {
        const prev = old.find(i => norm(i.title) === norm(r.song));
        const so = S.songs.find(x => norm(x.title) === norm(r.song));
        return {
          id: prev ? prev.id : uid(),
          kind: 'song',
          title: r.song,
          key: normKey(r.key) || '',
          minutes: prev ? Number(prev.minutes) || 5 : 5,
          who: prev ? prev.who || '' : '',
          notes: prev ? prev.notes || '' : '',
          songId: so ? so.id : (prev && prev.songId) || '',
        };
      };
      const songs = rows.map(mk);
      let out;
      const firstSong = items.findIndex(i => i.kind === 'song');
      if (firstSong >= 0) {
        out = [];
        let q = [...songs];
        const lastSong = items.map(i => i.kind).lastIndexOf('song');
        items.forEach((i, k) => {
          if (i.kind === 'song') {
            if (q.length) out.push(q.shift());
            if (k === lastSong && q.length) {
              out.push(...q);
              q = [];
            }
          } else out.push(i);
        });
      } else {
        const h = items.findIndex(i => i.kind === 'header' && /alabanza/i.test(i.title || ''));
        if (h >= 0) {
          out = [...items.slice(0, h + 1), ...songs, ...items.slice(h + 1)];
        } else out = [{ id: uid(), kind: 'header', title: 'TIEMPO DE ALABANZA', minutes: 0, notes: '', who: '' }, ...songs, ...items];
      }
      await save('services', { ...sv, items: out });
      toast(`Listo: ${songs.length} ${songs.length === 1 ? 'canción pasó' : 'canciones pasaron'} al orden del servicio.`);
      return render();
    }
    case 'copySet': {
      const txt =
        `${tsv.title} · ${fDate(tsv.date, { weekday: 'long', day: 'numeric', month: 'long' })}\n\n` +
        (tsv.setlist || [])
          .map(
            (r, i) =>
              `${i + 1}. ${r.song}${r.artist ? ' — ' + r.artist : ''}${r.key ? ' · ' + r.key : ''}${r.voice ? ' · ' + r.voice : ''}${r.version ? '\n   ▶ ' + r.version : ''}${r.cifra ? '\n   🎸 ' + r.cifra : ''}${r.drive ? '\n   📁 ' + r.drive : ''}`,
          )
          .join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        toast('Lista copiada. Pégala en WhatsApp o donde la necesites.');
      } catch (x) {
        toast('Tu navegador no dejó copiar. Selecciona la lista manualmente.');
      }
      return;
    }
    case 'toArpa':
      return sendToArpa(tsv);
    case 'slRecall':
      return slRecall(tsv.id);
    case 'slSave':
      return slSave(tsv.id);
    case 'slCopy':
      return slCopy({ sid: tsv.id });
    case 'buildPdf': {
      if (el.disabled) return;
      el.disabled = true;
      el.textContent = 'Armando…';
      try {
        await buildSetPdf(tsv);
      } finally {
        render();
      }
      return;
    }
    case 'svcEdit':
      ui.svcEdit = true;
      render();
      window.scrollTo(0, 0);
      return;
    case 'svcRead':
      ui.svcEdit = false;
      render();
      window.scrollTo(0, 0);
      return;
    case 'loadSamples':
      return loadSamples();
    case 'clearSamples':
      return clearSamples();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.classList?.contains('tk') && e.target.dataset.open) {
    e.preventDefault();
    editTask(byId('tasks', e.target.dataset.open) || {});
  }
});
document.addEventListener(
  'toggle',
  e => {
    const g = e.target && e.target.dataset && e.target.dataset.grp;
    if (g) {
      ui.tkClosed = ui.tkClosed || {};
      ui.tkClosed[g] = !e.target.open;
    }
  },
  true,
);
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.qa && e.key === 'ArrowDown') {
    const f = document.querySelector('#qs_' + t.dataset.qa + ' .qs');
    if (f) {
      e.preventDefault();
      f.focus();
    }
  } else if (t.classList && t.classList.contains('qs') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    const L = [...t.parentElement.querySelectorAll('.qs')],
      i = L.indexOf(t),
      n = L[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (n) n.focus();
    else if (e.key === 'ArrowUp') {
      const inp = document.getElementById('qa_' + (t.dataset.qpick || t.dataset.qnew));
      inp && inp.focus();
    }
  } else if (t.dataset.qa && e.key === 'Escape') {
    drawSug(t.dataset.qa, '');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'peopleSearch') {
    ui.q = e.target.value;
    render();
  }
  if (e.target.id === 'libSearch') {
    ui.libQ = e.target.value;
    render();
  }
  if (e.target.id === 'slSearch') {
    ui.slQ = e.target.value;
    render();
  }
  if (e.target.dataset && e.target.dataset.qa) drawSug(e.target.dataset.qa, e.target.value);
});
document.addEventListener('change', e => {
  const mc = e.target.closest && e.target.closest('[data-mycapo]');
  if (mc) {
    const [a, b] = mc.dataset.mycapo.split('|');
    const sv = svcLookup(a);
    const r = sv && (sv.setlist || []).find(x => x.id === b);
    if (r) setMyCapo(r, Number(mc.value));
    return;
  }
  if (e.target.id === 'fAssignee') {
    ui.fAssignee = e.target.value;
    render();
    return;
  }
  if (e.target.dataset && e.target.dataset.chk) {
    const [tid, iid] = e.target.dataset.chk.split(':');
    const t = byId('tasks', tid);
    if (t) {
      const ck = (t.checklist || []).map(x => (x.id === iid ? { ...x, done: e.target.checked } : x));
      save('tasks', { ...t, checklist: ck }).then(() => render());
      if (ck.length && ck.every(x => x.done) && t.status !== 'done' && t.status !== 'review')
        toast('Todos los pasos listos. Toca “Dar actualización” para enviarla a revisión.');
    }
    return;
  }
  if (e.target.id === 'rolPerson') {
    ui.rolPerson = e.target.value;
    render();
    return;
  }
  const t = e.target;
  if (t.dataset && t.dataset.pdfup) {
    const f = t.files && t.files[0];
    t.value = '';
    uploadRowPdf(t.dataset.sid, t.dataset.pdfup, f);
    return;
  }
  if (t.dataset && t.dataset.sl) updateRow(t.dataset.sid, t.dataset.sl, t.dataset.f, t.value);
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key !== 'Enter' || !t.dataset) return;
  if (t.dataset.qa) {
    e.preventDefault();
    return qaSearch(t.dataset.qa);
  }
  if (t.id === 'devoC') {
    e.preventDefault();
    return sendDevoComment(ui.devoId);
  }
  if (t.dataset.tkadd) {
    e.preventDefault();
    const v = t.value;
    t.value = '';
    ui.focusId = t.id;
    quickTask(t.dataset.tkadd, v);
    return;
  }
  if (t.dataset.sl && t.tagName === 'INPUT') {
    e.preventDefault();
    t.blur();
  }
});

function bindDnD() {
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  document.querySelectorAll('.tk[draggable]').forEach(c => {
    c.addEventListener('dragstart', ev => {
      ev.dataTransfer.setData('text/plain', c.dataset.tdrag);
      ev.dataTransfer.effectAllowed = 'move';
      c.classList.add('dragging');
    });
    c.addEventListener('dragend', () => c.classList.remove('dragging'));
  });
  document.querySelectorAll('.tkboard .tkcol[data-col]').forEach(col => {
    col.addEventListener('dragover', ev => {
      ev.preventDefault();
      col.classList.add('over');
    });
    col.addEventListener('dragleave', ev => {
      if (!col.contains(ev.relatedTarget)) col.classList.remove('over');
    });
    col.addEventListener('drop', async ev => {
      ev.preventDefault();
      col.classList.remove('over');
      const t = byId('tasks', ev.dataTransfer.getData('text/plain'));
      const to = col.dataset.col;
      if (!t || t.status === to) return;
      if (to === 'review') return openUpdate(t.id);
      if (to === 'done') {
        if (!canApprove(t)) {
          toast('Solo el encargado del proyecto puede marcarla como hecha.');
          return;
        }
        const ok = await pushUpdate(t.id, { kind: 'approve', text: '' }, 'done');
        if (ok) toast('Tarea aprobada y completada.');
        return render();
      }
      const ok = await pushUpdate(t.id, { kind: 'update', text: '' }, to);
      if (ok) render();
    });
  });
}
