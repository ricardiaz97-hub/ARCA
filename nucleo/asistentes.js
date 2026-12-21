/* Arca · Asistente de canciones, redes, arrastrar para ordenar y tour guiado. */
/* ---------- Asistente: agregar canción paso a paso ---------- */
let wiz = null;
const WSTEPS = ['Nombre', 'Tono', 'Versión', 'Acordes', 'Revisar'];
/* Versiones de una canción: song.versions=[{id,label,url}] (+ el url antiguo como primera) */
const VLABELS = ['Original', 'En vivo', 'Original de Philly', 'Acústica'];
/* Jerarquía: Canción → Versión (Original, En vivo, Philly…) → PDF por tono. song.versions=[{id,label,url,pdfs:[{key,pdf}]}].
   Los PDFs antiguos (song.pdfs / song.pdf) pertenecen a la primera versión. */
const okPdf = x => x && x.pdf && x.pdf.id;
const byKeyOrder = (a, b) => NOTAS.indexOf(a.key) - NOTAS.indexOf(b.key);
function legacyPdfs(so) {
  const L = (Array.isArray(so.pdfs) ? so.pdfs : []).filter(okPdf).map(x => ({ key: normKey(x.key) || '', pdf: x.pdf }));
  if (so.pdf && so.pdf.id) {
    const k = normKey(so.pdfKey || so.key) || '';
    if (!L.some(x => x.key === k)) L.push({ key: k, pdf: so.pdf });
  }
  return L;
}
function songVersions(so) {
  if (!so) return [];
  const V = (Array.isArray(so.versions) ? so.versions : [])
    .filter(v => v && (isUrl(v.url) || v.label || (v.pdfs || []).some(okPdf)))
    .map((v, i) => ({
      ...v,
      id: v.id || 'v' + i,
      label: v.label || '',
      url: isUrl(v.url) ? v.url : '',
      pdfs: (v.pdfs || []).filter(okPdf).map(x => ({ key: normKey(x.key) || '', pdf: x.pdf })),
    }));
  if (isUrl(so.url) && !V.some(v => v.url === so.url)) V.unshift({ id: 'main', label: '', url: so.url, pdfs: [] });
  const leg = legacyPdfs(so);
  if (leg.length) {
    if (!V.length) V.push({ id: 'main', label: '', url: '', pdfs: [] });
    V[0] = { ...V[0], pdfs: [...V[0].pdfs, ...leg.filter(x => !V[0].pdfs.some(y => y.key === x.key))] };
  }
  V.forEach(v => v.pdfs.sort(byKeyOrder));
  return V;
}
function writeVers(so, V) {
  const { pdf: _p, pdfKey: _k, pdfs: _s, ...rest } = so;
  const W = V.map(v => ({ id: v.id || uid(), label: v.label || '', url: isUrl(v.url) ? v.url : '', pdfs: (v.pdfs || []).filter(okPdf) }));
  return { ...rest, versions: W, url: (W.find(v => v.url) || {}).url || '' };
}
function addVersion(list, label, url, id) {
  label = String(label || '').trim();
  url = String(url || '').trim();
  const L = list.map(v => ({ ...v }));
  if (id) {
    const i = L.findIndex(v => v.id === id);
    if (i >= 0) {
      L[i] = { ...L[i], label: label || L[i].label, url: isUrl(url) ? url : L[i].url };
      return L;
    }
  }
  if (!isUrl(url) && !label) return L;
  const i = L.findIndex(v => (label && norm(v.label) === norm(label)) || (isUrl(url) && v.url === url));
  if (i >= 0) L[i] = { ...L[i], label: label || L[i].label, url: isUrl(url) ? url : L[i].url };
  else L.push({ id: uid(), label, url: isUrl(url) ? url : '', pdfs: [] });
  return L;
}
function rowVer(r, so) {
  const V = songVersions(so);
  if (!V.length) return null;
  return (r.verId && V.find(v => v.id === r.verId)) || V.find(v => v.url && v.url === r.version) || V[0];
}
const verTitle = v => (v && v.label ? v.label : 'Principal');
function verOfRow(r) {
  const so = S.songs.find(x => norm(x.title) === norm(r.song));
  return so ? rowVer(r, so) : null;
}
function songMissing(so) {
  const m = [];
  if (!normKey(so.key)) m.push('tono');
  if (!so.author) m.push('artista');
  if (!songVersions(so).some(v => v.url)) m.push('versión');
  if (!songPdfs(so).length && !isUrl(so.cifra) && !isUrl(so.drive)) m.push('acordes');
  return m;
}
function openEditWizard(id) {
  const so = byId('songs', id);
  if (!so) return;
  openSongWizard();
  wiz.edit = so.id;
  const v = songVersions(so)[0];
  Object.assign(wiz.d, {
    title: so.title,
    author: so.author || '',
    key: normKey(so.key) || '',
    url: v ? v.url : '',
    verLabel: v ? v.label : '',
    verId: v ? v.id : '',
    cifra: so.cifra || '',
    orig: normKey(so.orig) || '',
  });
  drawWizard(true);
}
function openSongWizard() {
  wiz = { step: 0, d: { title: '', author: '', key: '', orig: '', url: '', cifra: '', pdf: null }, busy: false };
  let r = document.getElementById('wizRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'wizRoot';
    document.body.appendChild(r);
    r.addEventListener('click', wizClick);
    r.addEventListener('input', wizInput);
    r.addEventListener('change', wizChange);
    r.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeWizard();
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file') {
        e.preventDefault();
        wizNext();
      }
    });
  }
  document.body.style.overflow = 'hidden';
  drawWizard(true);
}
function openKeyWizard(id) {
  const so = byId('songs', id);
  if (!so) return;
  openSongWizard();
  wiz.addTo = so.id;
  const v0 = songVersions(so)[0];
  Object.assign(wiz.d, {
    title: so.title,
    author: so.author || '',
    url: v0 ? v0.url : '',
    verLabel: v0 ? v0.label : '',
    verId: v0 ? v0.id : '',
    cifra: so.cifra || '',
    orig: normKey(so.orig) || '',
    key: '',
  });
  wiz.step = 1;
  drawWizard(true);
}
function closeWizard() {
  const r = document.getElementById('wizRoot');
  cerrarVentana(r);
  wiz = null;
  document.body.style.overflow = '';
}
function wizDup() {
  if (wiz.addTo || wiz.edit) return null;
  const t = norm(wiz.d.title).replace(/\s+/g, ' ').trim();
  if (t.length < 3) return null;
  return libSongs().find(e => norm(e.title).replace(/\s+/g, ' ').trim() === t) || null;
}
const dupBlocks = () => !!wizDup() && !wiz.allowDup;
function dupBox(dup, sim) {
  if (!dup) return sim && sim.length ? `<p class="small">Parecidas en la biblioteca: ${sim.map(x => esc(x.title)).join(' · ')}</p>` : '';
  if (wiz.allowDup)
    return `<div class="info"><b>Se guardará como otra canción</b> aparte de “${esc(dup.title)}”${dup.artist ? ' de ' + esc(dup.artist) : ''}. <button class="linkb" data-wz="dupUndo" style="padding:0 4px">Mejor no</button></div>`;
  return `<div class="info gold"><b>“${esc(dup.title)}” ya está en la biblioteca${dup.artist ? ' (' + esc(dup.artist) + ')' : ''}.</b><span>¿Es la misma canción en otra versión (en vivo, de Philly…) u otro tono? Agrégala a esa. Si es otra canción que se llama igual, guárdala aparte.</span>
    ${dup.songId ? `<div class="wz-2" style="grid-template-columns:1fr;margin-top:6px"><button class="btn primary" data-wz="addKey" data-id="${dup.songId}" style="justify-content:center">Es la misma: agregar otra versión o tono</button><button class="btn" data-wz="dupOk" style="justify-content:center">Es otra canción con el mismo nombre</button><button class="btn ghost" data-wz="openDup" data-id="${dup.songId}" style="justify-content:center">Abrir la canción</button></div>` : `<div style="margin-top:6px"><button class="btn" data-wz="dupOk">Es otra canción con el mismo nombre</button></div>`}</div>`;
}
function wizSimilar() {
  const t = norm(wiz.d.title).trim();
  if (t.length < 3) return [];
  return libSongs()
    .filter(e => norm(e.title).includes(t))
    .slice(0, 3);
}
function wizBody() {
  const d = wiz.d,
    q = encodeURIComponent([d.title, d.author].filter(Boolean).join(' '));
  switch (wiz.step) {
    case 0: {
      const dup = wizDup(),
        sim = dup ? [] : wizSimilar();
      return `<h2 class="wz-q">¿Cómo se llama la canción?</h2>
    <label class="wz-l">Nombre<input id="wz-title" class="wz-in" value="${esc(d.title)}" placeholder="Ej. Te Doy Gloria" autocomplete="off"></label>
    <label class="wz-l">Artista <span class="wz-opt">(opcional)</span><input id="wz-author" class="wz-in" value="${esc(d.author)}" placeholder="Ej. Marcos Witt" autocomplete="off"></label>
    <div id="wz-dup">${dupBox(dup, sim)}</div>`;
    }
    case 1:
      return `<h2 class="wz-q">${wiz.addTo ? '¿En qué tono?' : '¿Sabes en qué tono la vas a agregar?'}</h2>${
        wiz.addTo
          ? (() => {
              const V = songVersions(byId('songs', wiz.addTo)).filter(v => v.pdfs.length);
              return V.length
                ? `<p class="small" style="margin-top:-6px">Ya tiene PDFs: ${V.map(v => `<b>${esc(verTitle(v))}</b> (${v.pdfs.map(x => esc(x.key || '?')).join(', ')})`).join(' · ')}. En el siguiente paso eliges a qué versión va.</p>`
                : '';
            })() + '<p class="small" style="margin-top:-6px">Si solo vas a agregar otra versión (otro link), toca <b>Saltar</b>.</p>'
          : ''
      }
    <div class="wz-keys" role="group" aria-label="Tono">${NOTAS.map(n => `<button class="wz-key ${d.key === n ? 'on' : ''}" data-wzkey="${n}" aria-pressed="${d.key === n}">${n}</button>`).join('')}</div>
    ${
      wiz.addTo
        ? ''
        : `<button class="wz-key ${d.nokey && !d.key ? 'on' : ''}" data-wzkey="__none" aria-pressed="${!!(d.nokey && !d.key)}" style="width:100%;margin-top:10px;font-size:1.05rem">No sé todavía</button>
    <p class="small" style="margin-top:8px">No pasa nada: se guarda igual y Ricardo o Mauricio le ponen el tono después.</p>`
    }`;
    case 2: {
      const so = byId('songs', wiz.addTo || wiz.edit);
      const have = songVersions(so);
      const used = have.map(v => norm(v.label));
      const custom = !d.verId && d.verLabel && !VLABELS.includes(d.verLabel) ? d.verLabel : '';
      return `<h2 class="wz-q">${have.length ? '¿De qué versión?' : '¿Qué versión es?'}</h2>
    ${have.length ? `<p class="small" style="margin:-6px 0 8px">Versiones de esta canción. Cada una tiene sus propios acordes y tonos.</p><div class="wz-vers" role="group" aria-label="Versiones existentes">${have.map(v => `<button class="wz-key ${d.verId === v.id ? 'on' : ''}" data-wzverid="${esc(v.id)}" aria-pressed="${d.verId === v.id}">${esc(verTitle(v))}<small class="wz-vk">${v.pdfs.length ? v.pdfs.map(x => esc(x.key || '?')).join(' · ') : 'sin PDFs'}</small></button>`).join('')}</div><p class="wz-l" style="margin:14px 0 6px">O una versión nueva</p>` : ''}
    <div class="wz-vers" role="group" aria-label="Versión nueva">${VLABELS.filter(l => !used.includes(norm(l)))
      .map(
        l =>
          `<button class="wz-key ${!d.verId && d.verLabel === l ? 'on' : ''}" data-wzver="${esc(l)}" aria-pressed="${!d.verId && d.verLabel === l}">${esc(l)}</button>`,
      )
      .join('')}</div>
    <label class="wz-l" style="margin-top:12px">Otra <span class="wz-opt">(ej. "Reharmonizada", "Versión corta")</span><input id="wz-verlabel" class="wz-in" value="${esc(custom)}" placeholder="Nombre de la versión" autocomplete="off"></label>
    <label class="wz-l">Link de YouTube o de Drive (MP3/WAV) <span class="wz-opt">(opcional)</span><input id="wz-url" class="wz-in" type="url" value="${esc(d.url)}" placeholder="https://…" autocomplete="off"></label>
    <a class="tb wide" style="text-decoration:none;text-align:center;display:block;margin-top:10px" href="https://www.youtube.com/results?search_query=${encodeURIComponent([d.title, d.author, d.verLabel && d.verLabel !== 'Original' && d.verLabel !== 'Original de Philly' ? d.verLabel : '', d.verLabel === 'Original de Philly' ? 'Philly' : ''].filter(Boolean).join(' '))}" target="_blank" rel="noopener">Buscar “${esc(d.title)}” en YouTube</a>
    <p class="small">Si la tocan con otra armonía, otra estructura o secciones extra, es otra versión de la misma canción: lleva sus propios PDFs por tono.</p>`;
    }
    case 3:
      return `<h2 class="wz-q">¿Tienes los acordes?</h2>${
        d.verLabel || d.verId
          ? `<p class="small" style="margin-top:-6px">Para la versión <b>${esc(d.verLabel || 'Principal')}</b>${d.key ? ' en <b>' + esc(d.key) + '</b>' : ''}.${(() => {
              const v = d.verId && songVersions(byId('songs', wiz.addTo || wiz.edit)).find(x => x.id === d.verId);
              return v && v.pdfs.length ? ' Ya tiene: ' + v.pdfs.map(x => esc(x.key || '?')).join(', ') + '.' : '';
            })()}</p>`
          : ''
      }
    ${ASSETS ? `<label class="wz-up ${d.pdf ? 'ok' : ''}"><input type="file" id="wz-file" accept="application/pdf,image/png,image/jpeg" hidden>${wiz.busy ? 'Subiendo…' : d.pdf ? '✓ ' + esc(d.pdf.name) + ' · cambiar' : 'Subir PDF o foto de los acordes' + (d.key ? ' en ' + esc(d.key) : '') + (d.verLabel ? ' · ' + esc(d.verLabel) : '')}</label>` : '<p class="small">Para subir PDFs necesitas acceso de Editor.</p>'}
    ${d.pdf && d.key && /pdf/.test(d.pdf.type || '') ? `<button class="tb wide" style="margin-top:10px" data-wz="tpose">¿Este PDF está en otro tono? Pásalo a ${esc(d.key)}</button>` : ''}
    <label class="wz-l" style="margin-top:14px">O pega el link de Cifra Club o LaCuerda<input id="wz-cifra" class="wz-in" type="url" value="${esc(d.cifra)}" placeholder="https://…" autocomplete="off"></label>
    <div class="wz-2"><a class="tb" href="${cfSearch({ song: d.title, artist: d.author })}" target="_blank" rel="noopener">Buscar en Cifra Club</a><a class="tb" href="${lcSearch({ song: d.title, artist: d.author })}" target="_blank" rel="noopener">Buscar en LaCuerda</a></div>`;
    case 4: {
      const row = (l, v) => `<li><span>${l}</span><b>${v || '<em class="wz-opt">—</em>'}</b></li>`;
      return `<h2 class="wz-q">¿Todo bien?</h2>
    <ul class="wz-sum">${row(wiz.addTo ? 'Canción' : 'Nombre', esc(d.title))}${row('Artista', esc(d.author))}${row('Tono', d.key ? esc(d.key) : 'Pendiente · lo revisan Ricardo o Mauricio')}${row('Versión', (d.verId ? esc(d.verLabel || 'Principal') : d.verLabel ? esc(d.verLabel) + ' (nueva)' : '') + (isUrl(d.url) ? ' · ✓ link' : ''))}${row('Acordes', d.pdf ? '✓ ' + esc(d.pdf.name) : isUrl(d.cifra) ? '✓ ' + chordSite(d.cifra) : '')}</ul>
    <p class="small">Puedes completar lo que falte después con ✎.</p>`;
    }
  }
}
function drawWizard(focus) {
  if (!wiz) return;
  const r = document.getElementById('wizRoot');
  const st = wiz.step,
    last = st === WSTEPS.length - 1;
  const canNext = st !== 0 || (wiz.d.title.trim().length > 0 && !dupBlocks());
  pintarVentana(
    r,
    `<div class="wz-scrim" data-wz="close"></div><div class="wz" role="dialog" aria-modal="true" aria-labelledby="wz-t">
    <div class="wz-h"><b id="wz-t">${wiz.edit ? 'Completar · ' + esc(wiz.d.title) : wiz.addTo ? 'Otra versión o tono · ' + esc(wiz.d.title) : 'Agregar canción'}</b><button class="wz-x" data-wz="close" aria-label="Cerrar">✕</button></div>
    <ol class="wz-prog" aria-label="Paso ${st + 1} de ${WSTEPS.length}">${WSTEPS.map((s, i) => `<li class="${i < st ? 'done' : i === st ? 'on' : ''}"><span>${s}</span></li>`).join('')}</ol>
    <div class="wz-b">${wizBody()}</div>
    <div class="wz-f">${st ? '<button class="btn ghost" data-wz="back">← Atrás</button>' : '<span></span>'}<span class="row">${st > 0 && !last ? '<button class="btn ghost" data-wz="skip">Saltar</button>' : ''}<button class="btn primary" data-wz="${last ? 'save' : 'next'}" ${canNext && !wiz.busy ? '' : 'disabled'}>${last ? (wiz.edit ? 'Guardar cambios' : 'Guardar canción') : 'Siguiente →'}</button></span></div></div>`,
    st,
  );
  if (focus) {
    const f = r.querySelector('.wz-b input:not([type=file]),.wz-b select,.wz-key.on,.wz-key');
    if (f) f.focus();
  }
}
function wizNext() {
  if (!wiz) return;
  if (wiz.step === 0 && (!wiz.d.title.trim() || dupBlocks())) return;
  if (wiz.step < WSTEPS.length - 1) {
    wiz.step++;
    drawWizard(true);
  } else wizSave();
}
async function wizSave() {
  const d = wiz.d;
  if (!d.title.trim()) return;
  wiz.busy = true;
  drawWizard();
  const putVer = (so, base) => {
    let V = addVersion(songVersions(so), d.verLabel, d.url, d.verId);
    const tgt = (d.verId && V.find(v => v.id === d.verId)) || (d.verLabel && V.find(v => norm(v.label) === norm(d.verLabel))) || V[0];
    if (d.pdf) {
      if (!V.length) {
        V = [{ id: uid(), label: d.verLabel || '', url: '', pdfs: [] }];
      }
      const t = tgt || V[0];
      const k = normKey(d.key) || '';
      t.pdfs = [...(t.pdfs || []).filter(x => x.key !== k), { key: k, pdf: d.pdf }];
    }
    return { doc: writeVers(base, V), tgt };
  };
  if (wiz.edit) {
    const so = byId('songs', wiz.edit);
    if (!so) {
      closeWizard();
      return;
    }
    const { doc } = putVer(so, {
      ...so,
      title: d.title.trim() || so.title,
      author: d.author.trim(),
      key: d.key || '',
      keyPending: !d.key,
      cifra: isUrl(d.cifra) ? d.cifra.trim() : so.cifra || '',
    });
    const id = await save('songs', doc);
    if (!id) {
      wiz.busy = false;
      drawWizard();
      return;
    }
    closeWizard();
    if (d.key && !normKey(so.key)) await fillKeyInSets(doc, d.key);
    const miss = songMissing(doc);
    toast(miss.length ? `Guardado. A “${doc.title}” todavía le falta: ${miss.join(', ')}.` : `Listo: “${doc.title}” quedó completa.`);
    return render();
  }
  if (wiz.addTo) {
    const so = byId('songs', wiz.addTo);
    if (!so) {
      closeWizard();
      return;
    }
    const before = songVersions(so).length;
    const { doc, tgt } = putVer(so, { ...so, cifra: so.cifra || (isUrl(d.cifra) ? d.cifra.trim() : ''), orig: so.orig || d.orig || '' });
    const id = await save('songs', doc);
    if (!id) {
      wiz.busy = false;
      drawWizard();
      return;
    }
    const nv = doc.versions.length > before;
    const msg = [
      nv ? 'la versión “' + verTitle(tgt) + '”' : '',
      d.pdf ? 'PDF en ' + (d.key || 'ese tono') + (nv ? '' : ' para ' + verTitle(tgt)) : '',
    ].filter(Boolean);
    closeWizard();
    toast(
      msg.length
        ? 'Listo: “' + so.title + '” ya tiene ' + msg.join(' con ') + '.'
        : isUrl(d.url)
          ? 'Listo: link guardado.'
          : 'No agregaste nada nuevo.',
    );
    return render();
  }
  const { doc } = putVer(null, {
    title: d.title.trim(),
    author: d.author.trim(),
    key: d.key,
    keyPending: !d.key,
    cifra: isUrl(d.cifra) ? d.cifra.trim() : '',
    drive: '',
    voice: '',
    notes: '',
  });
  const id = await save('songs', doc);
  if (!id) {
    wiz.busy = false;
    drawWizard();
    return;
  }
  const after = wiz.after;
  closeWizard();
  ui.libQ = '';
  if (after) {
    await after(doc);
    toast('Listo: “' + doc.title + '” está en la biblioteca y en este culto.');
    return render();
  }
  toast('Listo: “' + doc.title + '” está en la biblioteca.');
  render();
}
function wizClick(e) {
  const b = e.target.closest('[data-wz],[data-wzkey],[data-wzver],[data-wzverid]');
  if (!b || !wiz) return;
  if (b.dataset.wzver !== undefined) {
    const same = !wiz.d.verId && wiz.d.verLabel === b.dataset.wzver;
    if (wiz.d.verId) wiz.d.url = '';
    else {
      const u = document.getElementById('wz-url');
      if (u) wiz.d.url = u.value;
    }
    wiz.d.verId = '';
    wiz.d.verLabel = same ? '' : b.dataset.wzver;
    return drawWizard();
  }
  if (b.dataset.wzverid !== undefined) {
    const v = songVersions(byId('songs', wiz.addTo || wiz.edit)).find(x => x.id === b.dataset.wzverid);
    if (v) Object.assign(wiz.d, { verId: v.id, verLabel: v.label, url: v.url });
    return drawWizard();
  }
  if (b.dataset.wzkey) {
    if (b.dataset.wzkey === '__none') {
      wiz.d.key = '';
      wiz.d.nokey = true;
      return drawWizard();
    }
    wiz.d.nokey = false;
    wiz.d.key = wiz.d.key === b.dataset.wzkey ? '' : b.dataset.wzkey;
    return drawWizard();
  }
  const a = b.dataset.wz;
  if (a === 'close') return closeWizard();
  if (a === 'back') {
    wiz.step = Math.max(0, wiz.step - 1);
    if (wiz.step === 0 && wiz.addTo) {
      wiz.addTo = null;
      wiz.d.key = '';
    }
    return drawWizard(true);
  }
  if (a === 'verClear') {
    wiz.d.verLabel = '';
    return drawWizard();
  }
  if (a === 'dupOk') {
    wiz.allowDup = true;
    return drawWizard();
  }
  if (a === 'dupUndo') {
    wiz.allowDup = false;
    return drawWizard();
  }
  if (a === 'addKey') {
    const so = byId('songs', b.dataset.id);
    if (!so) return;
    const typed = wiz.d.author.trim();
    wiz.addTo = so.id;
    Object.assign(wiz.d, {
      title: so.title,
      author: so.author || '',
      url: '',
      verLabel: typed && norm(typed) !== norm(so.author || '') ? (/philly/i.test(typed) ? 'Original de Philly' : typed) : '',
      verId: '',
      cifra: so.cifra || '',
      orig: normKey(so.orig) || '',
      key: '',
    });
    if (!wiz.d.verLabel) {
      const v0 = songVersions(so)[0];
      if (v0) Object.assign(wiz.d, { verId: v0.id, verLabel: v0.label, url: v0.url });
    }
    wiz.step = 1;
    return drawWizard(true);
  }
  if (a === 'next') return wizNext();
  if (a === 'tpose') {
    const w = wiz;
    openTranspose({
      mode: 'wizard',
      title: w.d.title,
      to: w.d.key,
      sources: [{ key: '', pdf: w.d.pdf, label: 'El PDF que subiste' }],
      onDone: pdf => {
        if (wiz === w) {
          w.d.pdf = pdf;
          drawWizard();
        }
      },
    });
    return;
  }
  if (a === 'skip') {
    wiz.step++;
    return drawWizard(true);
  }
  if (a === 'save') return wizSave();
  if (a === 'openDup') {
    const so = byId('songs', b.dataset.id);
    closeWizard();
    if (so) editSong(so);
  }
}
function wizInput(e) {
  if (!wiz) return;
  if (e.target.id === 'wz-verlabel' && wiz.d.verId) {
    wiz.d.verId = '';
    wiz.d.url = '';
  }
  const m = { 'wz-title': 'title', 'wz-author': 'author', 'wz-url': 'url', 'wz-cifra': 'cifra', 'wz-verlabel': 'verLabel' }[e.target.id];
  if (!m) return;
  wiz.d[m] = e.target.value;
  if (m === 'title') {
    wiz.allowDup = false;
    const dup = wizDup(),
      sim = dup ? [] : wizSimilar();
    const box = document.getElementById('wz-dup');
    if (box) box.innerHTML = dupBox(dup, sim);
    const nb = document.querySelector('.wz-f [data-wz="next"]');
    if (nb) nb.disabled = !wiz.d.title.trim() || dupBlocks();
  }
}
async function wizChange(e) {
  if (!wiz) return;
  if (e.target.id === 'wz-orig') {
    wiz.d.orig = e.target.value;
    return;
  }
  if (e.target.id !== 'wz-file') return;
  const file = e.target.files && e.target.files[0];
  if (!file || !ASSETS) return;
  const type = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? 'application/pdf' : file.type;
  if (!['application/pdf', 'image/png', 'image/jpeg'].includes(type)) {
    toast('Sube un PDF o una foto (JPG o PNG).');
    return;
  }
  wiz.busy = true;
  drawWizard();
  let res;
  try {
    res = await ASSETS.upload(file, { type });
  } catch (err) {
    wiz && (wiz.busy = false);
    assetErr(err);
    return drawWizard();
  }
  if (!wiz) return;
  wiz.busy = false;
  wiz.d.pdf = { id: res.id, type: res.contentType || type, name: file.name };
  drawWizard();
}
/* ---------- Redes: Philly + Taber Olocuilta ---------- */
const SOC_IC = {
  listen:
    '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  watch: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
  photos: '<rect x="3" y="6" width="18" height="14" rx="3"/><circle cx="12" cy="13" r="3.5"/><path d="M8.5 6l1.5-2.2h4L15.5 6"/>',
  people:
    '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.4"/><path d="M15.5 14.2A4.6 4.6 0 0 1 21 19"/>',
  share: '<path d="M12 3v12"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
};
const socIc = k =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SOC_IC[k]}</svg>`;
const SOCIAL = [
  {
    id: 'philly',
    name: 'Philly',
    sub: 'Ministerio de alabanza',
    img: '335bb339fe3ebae4c320e69482dc0310',
    links: [
      ['listen', 'Escuchar', 'en Spotify', 'https://open.spotify.com/intl-es/artist/0YIcI1fi0nmXYfONLVjRNR'],
      ['watch', 'Ver', 'en YouTube', 'https://www.youtube.com/@Phillysv'],
      ['photos', 'Seguir', 'en Instagram', 'https://www.instagram.com/philly.sv'],
    ],
    invite:
      'Escucha a Philly, el ministerio de alabanza de Taber Olocuilta 🎶\n\nSpotify: https://open.spotify.com/intl-es/artist/0YIcI1fi0nmXYfONLVjRNR\nYouTube: https://www.youtube.com/@Phillysv\nInstagram: https://www.instagram.com/philly.sv',
  },
  {
    id: 'taber',
    name: 'Taber Olocuilta',
    sub: 'Tabernáculo Bíblico Bautista',
    img: '8a6442e7336bc24640b0a4cb2f9df304',
    links: [
      ['watch', 'Cultos', 'en YouTube', 'https://www.youtube.com/@TaberOlocuilta'],
      ['people', 'Comunidad', 'en Facebook', 'https://www.facebook.com/taberolocuilta'],
      ['photos', 'Fotos', 'en Instagram', 'https://www.instagram.com/olocuiltataber/'],
    ],
    invite:
      'Te invito a Taber Olocuilta 🙌 Mira los cultos y lo que Dios está haciendo:\n\nYouTube: https://www.youtube.com/@TaberOlocuilta\nFacebook: https://www.facebook.com/taberolocuilta\nInstagram: https://www.instagram.com/olocuiltataber/',
  },
];
function socialPanel() {
  return `<section class="soc" aria-labelledby="soc-h"><div class="soc-top"><h2 id="soc-h">Síguenos</h2><p>Comparte lo que Dios hace en Philly y en Taber.</p></div><div class="soc-g">${SOCIAL.map(
    o => `<article class="socc soc-${o.id}">
    <header><img src="${assetUrl(o.img)}" alt=""><div><b>${esc(o.name)}</b><small>${esc(o.sub)}</small></div></header>
    <ul>${o.links.map(([ic, v, w, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${socIc(ic)}<span><b>${esc(v)}</b> ${esc(w)}</span><i aria-hidden="true">↗</i></a></li>`).join('')}</ul>
    <button class="soc-inv" data-socshare="${o.id}">${socIc('share')}Invitar a alguien</button></article>`,
  ).join('')}</div></section>`;
}
async function socShare(id) {
  const o = SOCIAL.find(x => x.id === id);
  if (!o) return;
  if (navigator.share) {
    try {
      await navigator.share({ title: o.name, text: o.invite });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(o.invite), '_blank', 'noopener');
}
/* ---------- Arrastrar para ordenar (orden del servicio y lista de canciones) ---------- */
var DRAG = null;
document.addEventListener(
  'pointerdown',
  e => {
    const g = e.target.closest && e.target.closest('[data-grip]');
    if (!g) return;
    const row = g.closest('[data-dix]'),
      box = row && row.closest('[data-drag]');
    if (!row || !box) return;
    e.preventDefault();
    const rect = row.getBoundingClientRect();
    DRAG = {
      row,
      box,
      start: e.clientY,
      off: e.clientY - rect.top,
      from: [...box.querySelectorAll(':scope > [data-dix]')].map(r => r.dataset.dix).join(','),
      id: e.pointerId,
      moved: false,
    };
    row.classList.add('dragging');
    box.classList.add('is-drag');
    try {
      g.setPointerCapture(e.pointerId);
    } catch (_) {}
    if (navigator.vibrate)
      try {
        navigator.vibrate(8);
      } catch (_) {}
  },
  { passive: false },
);
document.addEventListener(
  'pointermove',
  e => {
    if (!DRAG || e.pointerId !== DRAG.id) return;
    e.preventDefault();
    const { row, box } = DRAG;
    const y = e.clientY;
    DRAG.moved = true;
    const sibs = [...box.querySelectorAll(':scope > [data-dix]')].filter(r => r !== row);
    let before = null;
    for (const r of sibs) {
      const b = r.getBoundingClientRect();
      if (y < b.top + b.height / 2) {
        before = r;
        break;
      }
    }
    if (before) {
      if (row.nextElementSibling !== before) box.insertBefore(row, before);
    } else if (box.lastElementChild !== row) box.appendChild(row);
    const vh = window.innerHeight;
    if (y < 80) window.scrollBy(0, -12);
    else if (y > vh - 110) window.scrollBy(0, 12);
  },
  { passive: false },
);
async function endDrag(e) {
  if (!DRAG || (e && e.pointerId !== DRAG.id)) return;
  const { row, box, from } = DRAG;
  DRAG = null;
  row.classList.remove('dragging');
  box.classList.remove('is-drag');
  const order = [...box.querySelectorAll(':scope > [data-dix]')].map(r => Number(r.dataset.dix));
  if (order.join(',') === from) return;
  const svc = svcLookup(box.dataset.sid || ui.serviceId);
  if (!svc) return render();
  if (box.dataset.drag === 'items') {
    const items = svc.items || [];
    await save('services', { ...svc, items: order.map(i => items[i]).filter(Boolean) });
    return render();
  }
  if (box.dataset.drag === 'setlist') {
    const rows = svc.setlist || [];
    return setRows(svc, order.map(i => rows[i]).filter(Boolean));
  }
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', e => {
  if (DRAG) {
    const b = DRAG.box;
    DRAG = null;
    b.classList.remove('is-drag');
    render();
  }
});
/* ---------- Tour guiado ---------- */
const TOUR_VERSION = 2;
const TOUR_STEPS = [
  {
    v: 1,
    t: null,
    h: '¡Bienvenido a Arca{name}!',
    b: 'Es la app del ministerio de alabanza de Philly. Te enseño en 1 minuto dónde está cada cosa.',
  },
  {
    v: 1,
    t: 'nav:turno',
    route: 'turno',
    h: 'Tú',
    b: 'Tu pestaña personal: cuándo te toca servir, las canciones con sus acordes y tus tareas. Si aparece un número naranja, tienes algo pendiente.',
  },
  {
    v: 1,
    t: '.tsvc',
    route: 'turno',
    h: 'Tus servicios',
    b: 'Toca para abrir tu próximo culto. Ahí confirmas con “Sí, confirmo” o avisas con “No puedo ir”. Arriba puedes cambiar de fecha.',
  },
  { v: 1, t: 'nav:inicio', h: 'Inicio', b: 'La semana de Philly de un vistazo: próximos cultos, cumpleaños del mes y nuestras redes.' },
  { v: 1, t: 'nav:servicios', h: 'Servicios', b: 'Cada culto con su orden, sus canciones y quién sirve. También el rol de voces del mes.' },
  {
    v: 1,
    t: 'nav:alabanzas',
    h: 'Alabanzas',
    b: 'La biblioteca de canciones: búscala, escúchala y abre los acordes en el tono que la tocamos.',
  },
  { v: 1, t: 'nav:personas', h: 'Personas', b: 'Los contactos del equipo, sus fotos y cumpleaños.' },
  { v: 1, t: 'nav:equipos', h: 'Equipos', b: 'Voces, Músicos y los demás equipos, con quién forma parte de cada uno.' },
  { v: 1, t: 'nav:calendario', h: 'Calendario', b: 'Todos los cultos y eventos del mes en un solo lugar.' },
  {
    v: 1,
    t: 'nav:tareas',
    h: 'Tareas',
    b: 'Los proyectos del ministerio. Si tienes una tarea, das tus actualizaciones desde Tú → Tus tareas.',
  },
  {
    v: 2,
    t: 'nav:devocionales',
    h: 'Devocionales',
    b: 'Cada semana el ministerio sube un devocional corto en video. Míralo aquí, deja tu comentario y ve quién más ya lo vio.',
  },
  {
    v: 1,
    t: null,
    h: '¡Listo!',
    b: 'Puedes repetir este tour cuando quieras desde Tú → Ajustes → “¿Cómo se usa Arca?”. ¡Dios te bendiga!',
  },
];
let TOUR = null;
const tourSeenV = () => {
  const p = ME && byId('people', ME);
  let l = 0;
  try {
    l = Number(localStorage.getItem('arca.tourV.' + (ME || 'x')) || 0);
  } catch (_) {}
  return Math.max(Number(p && p.tourV) || 0, l);
};
function startTour(onlyNew) {
  const from = onlyNew ? tourSeenV() : 0;
  const steps = TOUR_STEPS.filter(s => s.v > from);
  if (!steps.length) return;
  TOUR = { steps, i: 0, news: onlyNew && from > 0, prevRoute: ui.route };
  drawTour();
}
async function endTour() {
  if (!TOUR) return;
  TOUR = null;
  const r = document.getElementById('tourRoot');
  if (r) r.innerHTML = '';
  window.removeEventListener('resize', drawTour);
  try {
    localStorage.setItem('arca.tourV.' + (ME || 'x'), String(TOUR_VERSION));
    localStorage.setItem('arca.tourHint', '1');
  } catch (_) {}
  const p = ME && byId('people', ME);
  if (p && (Number(p.tourV) || 0) < TOUR_VERSION) await save('people', { ...p, tourV: TOUR_VERSION });
  render();
}
function tourTarget(t) {
  if (!t) return null;
  if (t.startsWith('nav:')) {
    const k = t.slice(4);
    const els = [...document.querySelectorAll(`#navItems [data-go="${k}"]`)].filter(e => e.offsetParent !== null);
    const mo = document.querySelector('#navItems .nav-more');
    return els[0] || (mo && mo.offsetParent !== null ? mo : null);
  }
  const e = document.querySelector(t);
  return e && e.offsetParent !== null ? e : null;
}
function drawTour() {
  if (!TOUR) return;
  const st = TOUR.steps[TOUR.i];
  if (st.route && ui.route !== st.route) {
    ui.route = st.route;
    render();
  }
  let r = document.getElementById('tourRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'tourRoot';
    document.body.appendChild(r);
  }
  const el = tourTarget(st.t);
  if (el && !el.closest('#navItems')) el.scrollIntoView({ block: 'center' });
  const rc = el ? el.getBoundingClientRect() : null;
  const vw = innerWidth,
    vh = innerHeight,
    pad = 6;
  const me = ME && byId('people', ME);
  const name = me ? ', ' + me.name.split(/\s+/)[0] : '';
  const n = TOUR.steps.length,
    last = TOUR.i === n - 1;
  let pos = '';
  if (rc) {
    const cw = Math.min(340, vw - 32);
    if (rc.top > vh * 0.6) {
      pos = `left:${Math.max(16, Math.min(vw - cw - 16, rc.left + rc.width / 2 - cw / 2))}px;bottom:${vh - rc.top + 14}px;width:${cw}px`;
    } else if (rc.right < vw * 0.4) {
      pos = `left:${rc.right + 16}px;top:${Math.max(16, Math.min(vh - 260, rc.top - 10))}px;width:${cw}px`;
    } else {
      pos = `left:${Math.max(16, Math.min(vw - cw - 16, rc.left + rc.width / 2 - cw / 2))}px;top:${Math.min(vh - 240, rc.bottom + 14)}px;width:${cw}px`;
    }
  }
  r.innerHTML = `<div class="tour-block"></div>${rc ? `<div class="tour-hole" style="left:${rc.left - pad}px;top:${rc.top - pad}px;width:${rc.width + pad * 2}px;height:${rc.height + pad * 2}px"></div>` : '<div class="tour-dim"></div>'}
    <div class="tour-card ${rc ? '' : 'center'}" role="dialog" aria-modal="true" aria-labelledby="tour-h" style="${pos}">
      ${TOUR.news ? '<p class="tour-k">Novedad en Arca</p>' : ''}<h2 id="tour-h">${esc(st.h.replace('{name}', name))}</h2><p>${esc(st.b)}</p>
      <div class="tour-dots" aria-label="Paso ${TOUR.i + 1} de ${n}">${TOUR.steps.map((_, i) => `<i class="${i === TOUR.i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tour-f">${last ? '<span></span>' : '<button class="linkb" data-tour="skip">Saltar</button>'}<span class="row">${TOUR.i ? '<button class="btn ghost sm" data-tour="back">Atrás</button>' : ''}<button class="btn primary sm" data-tour="${last ? 'end' : 'next'}">${last ? 'Terminar' : TOUR.i === 0 ? 'Empezar' : 'Siguiente'}</button></span></div></div>`;
  r.querySelectorAll('[data-tour]').forEach(
    b =>
      (b.onclick = () => {
        const a = b.dataset.tour;
        if (a === 'skip' || a === 'end') return endTour();
        TOUR.i += a === 'next' ? 1 : -1;
        drawTour();
      }),
  );
  const f = r.querySelector('[data-tour="next"],[data-tour="end"]');
  if (f) f.focus();
  window.removeEventListener('resize', drawTour);
  window.addEventListener('resize', drawTour);
}
document.addEventListener('keydown', e => {
  if (!TOUR) return;
  if (e.key === 'Escape') endTour();
  else if (e.key === 'ArrowRight' && TOUR.i < TOUR.steps.length - 1) {
    TOUR.i++;
    drawTour();
  } else if (e.key === 'ArrowLeft' && TOUR.i > 0) {
    TOUR.i--;
    drawTour();
  }
});
function maybeTourAfterPick() {
  if (SPACE !== 'philly') return;
  const p = ME && byId('people', ME);
  if (p && !tourSeenV()) setTimeout(() => startTour(false), 350);
}
function maybeNews() {
  if (SPACE !== 'philly' || TOUR || !ME) return;
  const v = tourSeenV();
  if (v > 0 && v < TOUR_VERSION) setTimeout(() => startTour(true), 600);
}
