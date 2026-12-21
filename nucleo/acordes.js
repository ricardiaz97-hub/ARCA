/* Arca · Transpositor de acordes y “Mi capo”. */
/* ================= Transpositor de acordes =================
   Lee el texto del PDF (Word, Cifra Club, LaCuerda), separa líneas de acordes y de letra,
   transpone conservando las columnas y arma un PDF nuevo. */
const TSH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  TFL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const TNI = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};
const CH_RE =
  /^([A-G])([#b]?)((?:maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-)?[0-9]*(?:\([^)]*\))?(?:(?:sus|add|maj|M|b|#|\+|-)?[0-9]*(?:\([^)]*\))?)*?(?:\/[0-9]+)?)(?:\/([A-G])([#b]?))?$/;
const tpN = (l, a) => TNI[(l + (a || '')).toUpperCase()];
const tpCore = tok => {
  const m = /^([(\[]*)(.*?)([)\]]*)$/.exec(tok);
  if (!m) return m;
  let [all, a, core, z] = m;
  while (z && core.split('(').length - 1 > core.split(')').length - 1 && z[0] === ')') {
    core += ')';
    z = z.slice(1);
  }
  return [all, a, core, z];
};
const LAT = { DO: 'C', RE: 'D', MI: 'E', FA: 'F', SOL: 'G', LA: 'A', SI: 'B' },
  LAT_N = { C: 'DO', D: 'RE', E: 'MI', F: 'FA', G: 'SOL', A: 'LA', B: 'SI' };
const LAT_RE = /^(DO|RE|MI|FA|SOL|LA|SI|Do|Re|Mi|Fa|Sol|La|Si)(.*)$/;
// Cifrado latino (Do Re Mi…): lo paso a letras para leerlo; luego lo devuelvo igual que venía (RE o Re).
function tpLat(core) {
  const m = LAT_RE.exec(core);
  if (!m) return null;
  const caps = m[1] === m[1].toUpperCase();
  const std =
    LAT[m[1].toUpperCase()] + m[2].replace(/\/(DO|RE|MI|FA|SOL|LA|SI|Do|Re|Mi|Fa|Sol|La|Si)/, (x, n) => '/' + LAT[n.toUpperCase()]);
  return CH_RE.test(std) ? { std, caps } : null;
}
const tpToLat = (c, caps) =>
  c.replace(/^([A-G])|\/([A-G])/g, (x, a, b) => {
    const n = LAT_N[a || b];
    const w = caps ? n : n[0] + n.slice(1).toLowerCase();
    return a ? w : '/' + w;
  });
const tpStd = core => (CH_RE.test(core) ? core : (tpLat(core) || {}).std || null);
const tpParts = core => {
  if (tpStd(core)) return [core];
  if (core.includes('-')) {
    const ps = core.split('-');
    if (ps.every(x => x && tpStd(x))) return ps;
  }
  return null;
};
const tpIsChord = tok => {
  const m = tpCore(tok);
  return !!m && !!tpParts(m[2]);
};
function tpChordAny(core, semi, flat) {
  const ps = tpParts(core);
  if (!ps) return core;
  return ps
    .map(c => {
      if (CH_RE.test(c)) return tpChord(c, semi, flat);
      const L = tpLat(c);
      return tpToLat(tpChord(L.std, semi, flat), L.caps);
    })
    .join('-');
}
const tpFlat = k => ['F', 'Bb', 'D#', 'G#', 'Eb', 'Ab', 'Db'].includes(k);
function tpChord(tok, semi, flat) {
  const m = CH_RE.exec(tok);
  if (!m) return tok;
  const S = flat ? TFL : TSH;
  return S[(tpN(m[1], m[2]) + semi + 120) % 12] + m[3] + (m[4] ? '/' + S[(tpN(m[4], m[5]) + semi + 120) % 12] : '');
}
const TP_NOISE = /^(\|+|x\d+|\(?x?\d+\)?|[-–—.:~*]+|%|\/)$/i;
function tpIsChordLine(line) {
  let t = String(line || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!t.length) return false;
  if (/:$/.test(t[0]) && !tpIsChord(t[0].slice(0, -1))) t = t.slice(1);
  t = t.filter(x => !TP_NOISE.test(x));
  if (!t.length) return false;
  const c = t.filter(tpIsChord).length;
  return c > 0 && c / t.length >= 0.7;
}
function tpLine(line, semi, flat) {
  let out = '',
    last = 0;
  const re = /\S+/g;
  let m;
  while ((m = re.exec(line))) {
    const tok = m[0];
    const mm = tpCore(tok);
    let nt = tok;
    if (mm && tpParts(mm[2])) nt = mm[1] + tpChordAny(mm[2], semi, flat) + mm[3];
    const sp = Math.max(m.index - out.length, out.length ? 1 : 0);
    out += ' '.repeat(m.index === 0 ? 0 : sp) + nt;
    last = m.index + tok.length;
  }
  return out;
}
function tpDetect(lines) {
  // 1) Si el PDF dice el tono (Cifra Club: "Tom: G", LaCuerda/Word: "Tono: G", "Key: G"), se usa ese.
  for (const l of lines.slice(0, 25)) {
    const m = /(?:^|\s)(?:tono|tom|key|tonalidad|nota)\s*[:=]\s*([A-G][#b]?)(m(?!aj))?(?=[\s.,;)]|$)/i.exec(l.s);
    if (m) {
      const k = normKey(m[1]);
      if (k) return m[2] ? NOTAS[(NOTAS.indexOf(k) + 3) % 12] : k;
    }
  }
  // 2) Si no, por los acordes: cuánto encajan en cada tono + cuántas veces aparece la tónica + primer y último acorde.
  const roots = [];
  lines
    .filter(l => l.t === 'c')
    .forEach(l =>
      l.s
        .trim()
        .split(/\s+/)
        .forEach(tok => {
          const mm = tpCore(tok);
          ((mm && tpParts(mm[2])) || []).forEach(c => {
            const m = CH_RE.exec(tpStd(c));
            if (m) roots.push({ r: tpN(m[1], m[2]), min: /^(m(?!aj)|-)/.test(m[3]) });
          });
        }),
    );
  if (!roots.length) return '';
  let best = -1,
    bk = 0;
  const Q = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm' };
  const firstR = roots[0],
    lastR = roots[roots.length - 1];
  for (let k = 0; k < 12; k++) {
    let sc = 0;
    roots.forEach(c => {
      const d = (c.r - k + 12) % 12,
        q = Q[d];
      if (q) {
        sc += 1;
        sc += (q === 'm') === c.min ? 0.5 : -0.6;
      } else if (d === 10 && !c.min) sc += 0.4;
      else sc -= 0.3;
      if (d === 0 && !c.min) sc += 0.8;
    });
    if (firstR.r === k && !firstR.min) sc += 2;
    if (lastR.r === k && !lastR.min) sc += 2;
    if (sc > best) {
      best = sc;
      bk = k;
    }
  }
  return NOTAS[bk];
}
const tpMed = a => {
  a = a.filter(x => isFinite(x) && x > 0).sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
};
async function tpRead(url) {
  const lib = await loadPdfJs();
  const buf = url instanceof Blob ? await url.arrayBuffer() : await fetchAsset(url);
  const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p);
    const tc = await pg.getTextContent();
    const it = tc.items
      .filter(i => i.str && i.str.trim())
      .map(i => ({ s: i.str.replace(/\t/g, ' '), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 10 }));
    if (!it.length) continue;
    const cw =
      tpMed(it.filter(i => i.s.trim().length >= 3).map(i => i.w / i.s.length)) || tpMed(it.map(i => i.w / Math.max(1, i.s.length))) || 5;
    // ¿Página a dos columnas? Busca un canal vertical en el centro que casi ninguna línea cruce.
    const x0 = Math.min(...it.map(i => i.x)),
      x1 = Math.max(...it.map(i => i.x + i.w));
    let split = null;
    if (it.length > 12) {
      let bestC = null;
      for (let f = 0.3; f <= 0.7; f += 0.01) {
        const X = x0 + (x1 - x0) * f;
        const cross = it.filter(i => i.x < X - 1 && i.x + i.w > X + 1).length,
          right = it.filter(i => i.x >= X).length,
          left = it.filter(i => i.x + i.w <= X).length;
        if (right >= 6 && left >= 6 && cross <= Math.max(2, it.length * 0.04)) {
          const gap = Math.min(...it.filter(i => i.x >= X).map(i => i.x)) - X;
          if (!bestC || cross < bestC.cross || (cross === bestC.cross && gap > bestC.gap)) bestC = { X, cross, gap };
        }
      }
      if (bestC) {
        const X = bestC.X,
          rightIt = it.filter(i => i.x >= X);
        const ys = new Set(rightIt.map(i => Math.round(i.y)));
        if (ys.size >= 5) split = X;
      }
    }
    const emit = its => {
      if (!its.length) return;
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      const rows = [];
      for (const i of its) {
        const r = rows.find(r => Math.abs(r.y - i.y) < Math.max(2, i.h * 0.35));
        if (r) r.items.push(i);
        else rows.push({ y: i.y, items: [i] });
      }
      rows.sort((a, b) => b.y - a.y);
      const minX = Math.min(...its.map(i => i.x));
      const lh = tpMed(rows.slice(1).map((r, k) => rows[k].y - r.y)) || 14;
      let prevY = null;
      for (const r of rows) {
        if (prevY != null && prevY - r.y > lh * 1.6) out.push('');
        r.items.sort((a, b) => a.x - b.x);
        let line = '',
          prev = null;
        for (const i of r.items) {
          const col = Math.max(0, Math.round((i.x - minX) / cw));
          if (col > line.length) line += ' '.repeat(col - line.length);
          else if (prev && i.x - (prev.x + prev.w) > cw * 0.3 && !line.endsWith(' ')) line += ' ';
          line += i.s;
          prev = i;
        }
        out.push(line.replace(/\s+$/, ''));
        prevY = r.y;
      }
    };
    if (split == null) emit(it);
    else {
      emit(it.filter(i => i.x < split));
      out.push('');
      emit(it.filter(i => i.x >= split));
    }
    if (p < doc.numPages) out.push('');
  }
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}
const tpClassify = arr => arr.map(s => ({ s, t: !/^\s*(afinaci[oó]n|tuning|capo|cejilla)\b/i.test(s) && tpIsChordLine(s) ? 'c' : 'l' }));
function tpOut() {
  const S = tpSemi();
  const flat = tpFlat(tpShapeKey());
  return tp.lines.map(l => ({ t: l.t, s: l.t === 'c' ? tpLine(l.s, S, flat) : l.s }));
}
const tpIdx = k => NOTAS.indexOf(normKey(k));
function tpSemi() {
  if (tp.mode === 'capo') return -(tp.capo || 0);
  const a = tpIdx(tp.from),
    b = tpIdx(tp.to);
  if (a < 0 || b < 0) return 0;
  let d = (b - a + 12) % 12;
  return d > 6 ? d - 12 : d;
}
function tpShapeKey() {
  if (tp.mode === 'capo') {
    const a = tpIdx(tp.from);
    return a < 0 ? '' : NOTAS[(a - (tp.capo || 0) + 12) % 12];
  }
  return normKey(tp.to);
}
function tpNote() {
  if (tp.mode === 'capo') return tp.capo ? `Capo ${tp.capo}  ·  acordes en ${tpShapeKey()}  ·  suena en ${tp.from}` : `Tono: ${tp.from}`;
  return `Tono: ${tp.to}` + (tp.from && tp.from !== tp.to ? `   (transpuesta desde ${tp.from})` : '');
}
const tpClean = x =>
  String(x ?? '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
async function tpFonts(doc, L) {
  const { StandardFonts } = L;
  return {
    mono: await doc.embedFont(StandardFonts.Courier),
    monoB: await doc.embedFont(StandardFonts.CourierBold),
    hb: await doc.embedFont(StandardFonts.HelveticaBold),
    hf: await doc.embedFont(StandardFonts.Helvetica),
  };
}
// Escribe una canción (líneas ya transpuestas) en páginas nuevas del documento. Devuelve cuántas páginas usó.
function tpWrite(doc, L, F, title, note, out) {
  const { rgb } = L;
  const W = 612,
    H = 792,
    M = 44,
    ink = rgb(0.09, 0.08, 0.07),
    acc = rgb(0.64, 0.25, 0),
    gray = rgb(0.42, 0.38, 0.33),
    clean = tpClean;
  const maxc = Math.max(24, ...out.map(l => l.s.length));
  const fs = Math.max(6.5, Math.min(12.5, (W - 2 * M) / (0.6 * maxc)));
  const lh = fs * 1.3;
  let n = 0;
  let pg, y;
  const head = first => {
    pg = doc.addPage([W, H]);
    n++;
    y = H - M;
    if (first) {
      pg.drawText(clean(title || 'Canción').slice(0, 70), { x: M, y: y - 6, size: 19, font: F.hb, color: ink });
      y -= 28;
      pg.drawText(clean(note), { x: M, y, size: 10.5, font: F.hf, color: acc });
      y -= 10;
      pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: rgb(0.85, 0.8, 0.72) });
      y -= 20;
    } else {
      pg.drawText(clean((title || '') + '  ·  ' + note).slice(0, 110), { x: M, y, size: 8.5, font: F.hf, color: gray });
      y -= 18;
    }
  };
  head(true);
  for (let i = 0; i < out.length; i++) {
    const l = out[i];
    const need = l.t === 'c' && out[i + 1] && out[i + 1].t !== 'c' ? 2 : 1;
    if (y - lh * need < M) head(false);
    if (l.s.trim()) pg.drawText(clean(l.s), { x: M, y, size: fs, font: l.t === 'c' ? F.monoB : F.mono, color: l.t === 'c' ? acc : ink });
    y -= lh;
  }
  return n;
}
async function tpPdf() {
  const L = await loadPdfLib();
  const doc = await L.PDFDocument.create();
  const F = await tpFonts(doc, L);
  tpWrite(doc, L, F, tp.title, tpNote(), tpOut());
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
/* ---------- Mi capo: cada músico elige, solo para él, en qué canciones usa capo ---------- */
const capoKey = r =>
  norm(r.song || '') + '|' + (normKey(r.key) || normKey(r.pdfKey) || '') + (r.verId && r.verId !== 'main' ? '|' + r.verId : '');
function myCapos() {
  const p = ME && byId('people', ME);
  let loc = {};
  try {
    loc = JSON.parse(localStorage.getItem('arca.capos.' + (ME || 'anon')) || '{}') || {};
  } catch (e) {}
  let only = false;
  try {
    only = localStorage.getItem('arca.capos.only.' + (ME || 'anon')) === '1';
  } catch (e) {}
  return p && p.capos && !only ? { ...p.capos } : loc;
}
const myCapo = r => Number(myCapos()[capoKey(r)]) || 0;
async function setMyCapo(r, n) {
  const k = capoKey(r),
    c = myCapos();
  if (n) c[k] = n;
  else delete c[k];
  try {
    localStorage.setItem('arca.capos.' + (ME || 'anon'), JSON.stringify(c));
  } catch (e) {}
  const p = ME && byId('people', ME);
  let ok = false;
  if (p && CANWRITE !== false) {
    ok = !!(await save('people', { ...p, capos: c }));
  }
  try {
    localStorage.setItem('arca.capos.only.' + (ME || 'anon'), ok ? '0' : '1');
  } catch (e) {}
  toast(n ? `Listo: ${r.song} con capo ${n} (solo para ti).` : `Listo: ${r.song} sin capo.`);
  render();
}
const soundKey = r => normKey(r.key) || normKey(r.pdfKey) || '';
const shapeOf = (k, n) => {
  const a = NOTAS.indexOf(normKey(k));
  return a < 0 ? '' : NOTAS[(a - n + 144) % 12];
};
const isPdfRow = r => r.pdf && r.pdf.id && /pdf/.test(r.pdf.type || 'pdf');
// Lee el PDF de una fila y lo deja como debe tocarlo esta persona: en el tono del culto y con su capo.
async function rowLines(r, n) {
  const arr = await tpRead(assetUrl(r.pdf.id));
  if (!arr.some(tpIsChordLine)) return null;
  const lines = tpClassify(arr);
  const sound = soundKey(r) || tpDetect(lines),
    from = normKey(r.pdfKey) || tpDetect(lines) || sound;
  if (!sound || !from) return null;
  const shape = shapeOf(sound, n);
  let d = (NOTAS.indexOf(shape) - NOTAS.indexOf(from) + 12) % 12;
  if (d > 6) d -= 12;
  const flat = tpFlat(shape);
  return {
    out: lines.map(l => ({ t: l.t, s: l.t === 'c' ? tpLine(l.s, d, flat) : l.s })),
    note: n
      ? `Capo ${n}  ·  acordes en ${shape}  ·  suena en ${sound}`
      : `Tono: ${sound}` + (from !== sound ? `   (transpuesta desde ${from})` : ''),
    shape,
    sound,
  };
}
const rowNeedsTp = (r, n) => n > 0 || (normKey(r.pdfKey) && soundKey(r) && normKey(r.pdfKey) !== soundKey(r));
async function viewMySong(sid, rid) {
  const sv = svcLookup(sid);
  const r = sv && (sv.setlist || []).find(x => x.id === rid);
  if (!r) return;
  const n = myCapo(r);
  const t = r.song + (n ? ' · capo ' + n : r.key ? ' · ' + r.key : '');
  if (!rowNeedsTp(r, n)) return openPdf(assetUrl(r.pdf.id), t);
  toast('Preparando tus acordes…');
  try {
    const L = await loadPdfLib();
    const x = await rowLines(r, n);
    if (!x) {
      toast('No pude leer los acordes de este PDF; te muestro el original.');
      return openPdf(assetUrl(r.pdf.id), r.song);
    }
    const doc = await L.PDFDocument.create();
    const F = await tpFonts(doc, L);
    tpWrite(doc, L, F, r.song, x.note, x.out);
    openPdf(new Blob([await doc.save()], { type: 'application/pdf' }), t, { file: t + '.pdf' });
  } catch (e) {
    toast(e && e.code === 'lost' ? LOST_MSG : 'No se pudo preparar el PDF. Revisa tu conexión.');
  }
}
// Todo el culto en un PDF: índice + cada canción como la toca esta persona.
async function buildMySetPdf(sid) {
  const svc = svcLookup(sid);
  if (!svc) return;
  const rows = svc.setlist || [];
  if (!rows.some(r => r.pdf && r.pdf.id)) {
    toast('Este culto todavía no tiene PDFs de acordes.');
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
  const { PDFDocument, rgb } = L;
  const out = await PDFDocument.create();
  const F = await tpFonts(out, L);
  const W = 612,
    H = 792,
    gray = rgb(0.38, 0.36, 0.33),
    ink = rgb(0.09, 0.08, 0.07),
    acc = rgb(0.64, 0.25, 0);
  const fit = (t, f, sz, max) => {
    t = tpClean(t);
    if (f.widthOfTextAtSize(t, sz) <= max) return t;
    while (t && f.widthOfTextAtSize(t + '...', sz) > max) t = t.slice(0, -1);
    return t + '...';
  };
  const parts = [];
  let failed = 0,
    anyCapo = false;
  for (const r of rows) {
    const p = { r, n: 0, capo: myCapo(r) };
    parts.push(p);
    if (p.capo) anyCapo = true;
    if (!r.pdf || !r.pdf.id) continue;
    const before = out.getPageCount();
    try {
      if (isPdfRow(r) && rowNeedsTp(r, p.capo)) {
        const x = await rowLines(r, p.capo);
        if (x) {
          tpWrite(out, L, F, r.song, x.note, x.out);
          p.shape = x.shape;
        } else p.raw = true;
      } else p.raw = true;
      if (p.raw) {
        const buf = await fetchAsset(assetUrl(r.pdf.id));
        if (isPdfRow(r)) {
          const src = await PDFDocument.load(buf, { ignoreEncryption: true });
          (await out.copyPages(src, src.getPageIndices())).forEach(pg => out.addPage(pg));
          if (p.capo) p.noTp = true;
        } else {
          const img = (r.pdf.type || '').includes('png') ? await out.embedPng(buf) : await out.embedJpg(buf);
          const pg = out.addPage([W, H]);
          const m = 24,
            sc = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
          pg.drawImage(img, { x: (W - img.width * sc) / 2, y: H - m - img.height * sc, width: img.width * sc, height: img.height * sc });
          if (p.capo) p.noTp = true;
        }
      }
      p.start = before;
      p.n = out.getPageCount() - before;
    } catch (e) {
      console.error('Arca PDF', r.song, e);
      failed++;
      p.err = e && e.code === 'lost' ? 'lost' : true;
      while (out.getPageCount() > before) out.removePage(out.getPageCount() - 1);
    }
  }
  const per = 16,
    coverPages = Math.max(1, Math.ceil(rows.length / per));
  const me = ME && byId('people', ME);
  for (let c = 0; c < coverPages; c++) {
    const pg = out.insertPage(c, [W, H]);
    let y = H - 64;
    if (c === 0) {
      pg.drawText(fit(svc.title, F.hb, 22, W - 100), { x: 50, y, size: 22, font: F.hb, color: ink });
      y -= 20;
      pg.drawText(
        fit(
          fDate(svc.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (svc.time ? ' · ' + ampm(svc.time) : ''),
          F.hf,
          11,
          W - 100,
        ),
        { x: 50, y, size: 11, font: F.hf, color: gray },
      );
      y -= 16;
      if (me)
        pg.drawText(fit('Versión de ' + me.name + (anyCapo ? ' · con sus capos' : ''), F.hf, 10, W - 100), {
          x: 50,
          y,
          size: 10,
          font: F.hf,
          color: acc,
        });
      y -= 26;
    }
    [
      ['#', 50],
      ['Canción', 74],
      ['Suena en', 326],
      ['Capo', 396],
      ['Pág.', 530],
    ].forEach(([t, x]) => pg.drawText(t, { x, y, size: 8.5, font: F.hb, color: gray }));
    y -= 8;
    pg.drawLine({ start: { x: 50, y }, end: { x: W - 50, y }, thickness: 0.6, color: rgb(0.85, 0.8, 0.72) });
    y -= 20;
    parts.slice(c * per, (c + 1) * per).forEach((p, k) => {
      const r = p.r,
        i = c * per + k;
      pg.drawText(String(i + 1), { x: 50, y, size: 11, font: F.hf, color: gray });
      pg.drawText(fit(r.song, F.hb, 12, 240), { x: 74, y, size: 12, font: F.hb, color: ink });
      const sub = [r.artist, r.voice].filter(Boolean).join(' · ');
      if (sub) pg.drawText(fit(sub, F.hf, 9, 240), { x: 74, y: y - 13, size: 9, font: F.hf, color: gray });
      pg.drawText(tpClean(soundKey(r) || '-'), { x: 326, y, size: 12, font: F.hb, color: ink });
      pg.drawText(
        p.capo ? (p.noTp ? 'Capo ' + p.capo + ' (original)' : 'Capo ' + p.capo + ' · ' + (p.shape || shapeOf(soundKey(r), p.capo))) : '-',
        { x: 396, y, size: 10, font: p.capo ? F.hb : F.hf, color: p.capo ? acc : gray },
      );
      pg.drawText(p.n ? String(p.start + coverPages + 1) : p.err === 'lost' ? 'subir de nuevo' : p.err ? 'error' : 'sin PDF', {
        x: 530,
        y,
        size: p.n ? 11 : 9,
        font: F.hf,
        color: p.n ? ink : rgb(0.56, 0.35, 0),
      });
      y -= 36;
    });
  }
  const blob = new Blob([await out.save()], { type: 'application/pdf' });
  const name = `${svc.title} ${svc.date}${me ? ' - ' + me.name.split(/\s+/)[0] : ''}.pdf`;
  openPdf(blob, svc.title + ' · todo el culto', { file: name });
  if (failed)
    toast(
      parts.some(p => p.err === 'lost')
        ? `${failed} PDF(s) se subieron antes de Google Drive y ya no existen: vuelve a subirlos en la canción.`
        : `${failed} PDF(s) no se pudieron leer.`,
    );
  if (rows.some(r => myCapo(r) && isPdfRow(r)) && parts.some(p => p.noTp))
    toast('Algunas canciones no se pudieron pasar a capo; van en su PDF original.');
}
let tp = null;
function tpSourcesFor(so, verId) {
  const many = songVersions(so).length > 1;
  return songPdfs(so)
    .filter(x => !verId || x.verId === verId)
    .map(x => ({
      key: x.key,
      pdf: x.pdf,
      verId: x.verId,
      label: 'PDF ' + (many ? verTitle({ label: x.verLabel }) + ' · ' : '') + 'en ' + (x.key || 'tono sin marcar'),
    }));
}
function openTranspose(o) {
  tp = { mode: 'save', step: 0, lines: null, busy: false, edit: false, capo: 0, from: '', to: '', ...o };
  tp.src = (tp.sources && tp.sources[0]) || null;
  if (tp.src && tp.src.key && !tp.from) tp.from = tp.src.key;
  let r = document.getElementById('tpRoot');
  if (!r) {
    r = document.createElement('div');
    r.id = 'tpRoot';
    document.body.appendChild(r);
    r.addEventListener('click', tpClick);
    r.addEventListener('change', tpChange);
    r.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeTranspose();
    });
  }
  document.body.style.overflow = 'hidden';
  if (tp.mode === 'capo' && tp.src) {
    tp.step = 1;
    tpLoad();
  } else tpDraw();
}
function closeTranspose() {
  const r = document.getElementById('tpRoot');
  cerrarVentana(r);
  tp = null;
  if (!document.getElementById('wizRoot') || !document.getElementById('wizRoot').innerHTML) document.body.style.overflow = '';
}
async function tpLoad() {
  if (!tp) return;
  tp.busy = true;
  tpDraw();
  try {
    const arr = await tpRead(tp.file || assetUrl(tp.src.pdf.id));
    if (!tp) return;
    if (!arr.length || !arr.some(tpIsChordLine)) {
      tp.busy = false;
      tp.err = arr.length
        ? 'No encontré acordes en este PDF. Búscala abajo en LaCuerda o Cifra Club y pega los acordes, o sube otro PDF.'
        : 'Este PDF no tiene texto que se pueda leer.';
      tp.step = 0;
      return tpDraw();
    }
    tp.lines = tpClassify(arr);
    tp.detected = tpDetect(tp.lines);
    if (!tp.from) tp.from = tp.detected;
    tp.err = '';
    if (tp.step === 0) tp.step = 1;
  } catch (e) {
    if (!tp) return;
    tp.err = e && e.code === 'lost' ? LOST_MSG : 'No se pudo leer el PDF. Revisa tu conexión e inténtalo de nuevo.';
    tp.step = 0;
  }
  tp.busy = false;
  tpDraw();
}
function tpSR() {
  const so = (tp.songId && byId('songs', tp.songId)) || S.songs.find(x => norm(x.title) === norm(tp.title || ''));
  return { song: tp.title || (so && so.title) || '', artist: (so && so.author) || '' };
}
function tpCifra() {
  const so = (tp.songId && byId('songs', tp.songId)) || S.songs.find(x => norm(x.title) === norm(tp.title || ''));
  const sv = tp.sid && svcLookup(tp.sid);
  const r = sv && (sv.setlist || []).find(x => x.id === tp.rid);
  return [r && r.cifra, so && so.cifra].find(isUrl) || '';
}
function tpFromText() {
  const arr = String(tp.paste || '')
    .replace(/\t/g, '    ')
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map(x => x.replace(/\s+$/, ''));
  while (arr.length && !arr[0].trim()) arr.shift();
  while (arr.length && !arr[arr.length - 1].trim()) arr.pop();
  if (!arr.some(tpIsChordLine)) {
    tp.err = 'No encontré acordes en el texto pegado. Copia la parte que tiene los acordes encima de la letra.';
    return tpDraw();
  }
  tp.lines = tpClassify(arr);
  tp.detected = tpDetect(tp.lines);
  tp.from = tp.detected || (tp.src && tp.src.key) || '';
  tp.err = '';
  tp.step = 1;
  tpDraw();
}
function tpBody() {
  const S = tpSemi();
  if (tp.step === 0)
    return `<h2 class="wz-q">¿Qué PDF transponemos?</h2>${tp.err ? `<div class="info warn" style="margin-bottom:12px">${esc(tp.err)}</div>` : ''}
    ${tp.sources && tp.sources.length ? `<div class="tp-src">${tp.sources.map((x, i) => `<label class="tp-opt"><input type="radio" name="tpsrc" value="${i}" ${!tp.file && tp.src === x ? 'checked' : ''}>${esc(x.label)}</label>`).join('')}</div>` : ''}
    <label class="wz-up ${tp.file ? 'ok' : ''}"><input type="file" id="tp-file" accept="application/pdf" hidden>${tp.file ? '✓ ' + esc(tp.file.name) + ' · cambiar' : 'Subir un PDF de acordes (Word, Cifra Club o LaCuerda)'}</label>
    <div class="tp-web"><p class="wz-l" style="margin:14px 0 6px">¿No la tienes en PDF? Copia los acordes de internet</p>
      ${tpCifra() ? `<a class="tb" style="display:flex;margin-bottom:8px" href="${esc(tpCifra())}" target="_blank" rel="noopener">Abrir la cifra guardada (${chordSite(tpCifra())})</a>` : ''}
      <div class="wz-2"><a class="tb" href="${cfSearch(tpSR())}" target="_blank" rel="noopener">Buscar en Cifra Club</a><a class="tb" href="${lcSearch(tpSR())}" target="_blank" rel="noopener">Buscar en LaCuerda</a></div>
      <button class="btn sm ${tp.pasteOpen ? 'primary' : 'ghost'}" style="margin-top:8px" data-tppaste aria-expanded="${!!tp.pasteOpen}">Pegar acordes</button>
      ${tp.pasteOpen ? `<p class="small" style="margin:8px 0 6px">Abre la canción en LaCuerda o Cifra Club, selecciona la letra con los acordes, cópiala y pégala aquí.</p><textarea id="tp-paste" class="wz-in tp-ta" style="min-height:180px" spellcheck="false" placeholder="Pega aquí los acordes con la letra…">${esc(tp.paste || '')}</textarea>` : ''}</div>
    <label class="wz-l" style="margin-top:14px">Título en el PDF<input id="tp-title" class="wz-in" value="${esc(tp.title || '')}" autocomplete="off"></label>`;
  if (tp.step === 1) {
    if (tp.mode === 'capo')
      return `<h2 class="wz-q">¿En qué traste pones el capo?</h2><p class="small" style="margin-top:-6px">La canción suena en <b>${esc(tp.from || '?')}</b>. Arca te muestra los acordes que vas a tocar.</p>
      <div class="tp-capo" role="group" aria-label="Capo">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<button class="wz-key ${tp.capo === n ? 'on' : ''}" data-tpcapo-n="${n}" aria-pressed="${tp.capo === n}">${n || 'Sin'}</button>`).join('')}</div>
      <p class="tp-semi">${tp.capo ? `<b>Capo ${tp.capo}</b> tocas en ${esc(tpShapeKey())} y suena en ${esc(tp.from)}` : 'Sin capo: los acordes quedan igual'}</p>
      <label class="wz-l" style="margin-top:12px">La canción está en <span class="wz-opt">(${tp.detected ? 'detecté ' + esc(tp.detected) : 'no pude detectarlo'})</span><select id="tp-from" class="wz-in">${NOTAS.map(n => `<option ${tp.from === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    const up = S > 0,
      txt = S === 0 ? 'Mismo tono' : `${up ? '+' : ''}${S} semitono${Math.abs(S) === 1 ? '' : 's'}`;
    return `<h2 class="wz-q">¿A qué tono la pasamos?</h2>
      <label class="wz-l">Está en <span class="wz-opt">${tp.detected ? (tp.src && tp.src.key && tp.src.key === tp.from ? '(según Arca)' : '(detectado: ' + esc(tp.detected) + ')') : '(no pude detectarlo, elígelo)'}</span><select id="tp-from" class="wz-in"><option value="">Elige…</option>${NOTAS.map(n => `<option ${tp.from === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <p class="wz-l" style="margin:6px 0">Pasar a</p><div class="wz-keys" role="group" aria-label="Tono nuevo">${NOTAS.map(n => `<button class="wz-key ${tp.to === n ? 'on' : ''}" data-tpto="${n}" aria-pressed="${tp.to === n}">${n}</button>`).join('')}</div>
      ${tp.from && tp.to ? `<p class="tp-semi"><b>${txt}</b>${S === 0 ? '' : Math.abs(S) % 2 === 0 ? Math.abs(S) / 2 + (Math.abs(S) === 2 ? ' tono ' : ' tonos ') + (up ? 'arriba' : 'abajo') : up ? 'hacia arriba' : 'hacia abajo'}</p>` : ''}`;
  }
  const out = tpOut();
  return `<div class="tp-head"><h2 class="wz-q" style="margin:0">${esc(tp.title || 'Canción')}</h2><button class="btn sm" data-tpedit>${tp.edit ? 'Listo de corregir' : 'Corregir texto'}</button></div>
    <p class="small" style="margin:0 0 8px">${esc(tpNote())}. Toca una línea si la marqué mal: cambia entre <b style="color:#A33F00">acordes</b> y letra.</p>
    ${tp.edit ? `<textarea id="tp-ta" class="wz-in tp-ta" spellcheck="false">${esc(tp.lines.map(l => l.s).join('\n'))}</textarea>` : `<div class="tp-prev">${out.map((l, i) => `<button class="tp-ln ${l.t}" data-tpln="${i}" aria-label="Línea ${i + 1}: ${l.t === 'c' ? 'acordes' : 'letra'}">${esc(l.s) || ' '}</button>`).join('')}</div>`}`;
}
function tpDraw(focus) {
  if (!tp) return;
  const r = document.getElementById('tpRoot');
  const st = tp.step,
    last = st === 2;
  const can = st === 0 ? !!(tp.file || tp.src || tp.pasteOpen) : st === 1 ? (tp.mode === 'capo' ? !!tp.from : !!(tp.from && tp.to)) : true;
  const fin =
    tp.mode === 'capo'
      ? `<button class="btn primary" data-tpgo="view">Ver PDF con ${tp.capo ? 'capo ' + tp.capo : 'estos acordes'}</button>`
      : tp.mode === 'wizard'
        ? `<button class="btn primary" data-tpgo="use" ${tp.busy ? 'disabled' : ''}>Usar este PDF en ${esc(tp.to)}</button>`
        : `<button class="btn ghost" data-tpgo="view">Ver</button>${ASSETS ? `<button class="btn primary" data-tpgo="save" ${tp.busy ? 'disabled' : ''}>Guardar PDF en ${esc(tp.to)}</button>` : ''}`;
  pintarVentana(
    r,
    `<div class="wz-scrim" data-tpx></div><div class="wz" role="dialog" aria-modal="true" aria-labelledby="tp-t">
    <div class="wz-h"><b id="tp-t">${tp.mode === 'capo' ? 'Tocar con capo' : 'Transponer acordes'}</b><button class="wz-x" data-tpx aria-label="Cerrar">✕</button></div>
    <ol class="wz-prog">${['Canción', tp.mode === 'capo' ? 'Capo' : 'Tono', 'Listo'].map((x, i) => `<li class="${i < st ? 'done' : i === st ? 'on' : ''}"><span>${x}</span></li>`).join('')}</ol>
    <div class="wz-b">${tp.busy ? '<p class="big" style="margin:20px 0">Leyendo el PDF…</p>' : tpBody()}</div>
    <div class="wz-f">${st && !(tp.mode === 'capo' && st === 1) ? '<button class="btn ghost" data-tpgo="back">← Atrás</button>' : '<span></span>'}<span class="row">${last ? fin : `<button class="btn primary" data-tpgo="next" ${can && !tp.busy ? '' : 'disabled'}>Siguiente →</button>`}</span></div></div>`,
    st,
  );
}
async function tpFinish(kind) {
  if (!tp) return;
  const blob = await tpPdf();
  const name = `${tp.title || 'Cancion'} (${tp.mode === 'capo' ? 'capo ' + tp.capo : tp.to}).pdf`;
  if (kind === 'view') {
    const t = (tp.title || 'Canción') + ' · ' + (tp.mode === 'capo' && tp.capo ? 'capo ' + tp.capo : tp.mode === 'capo' ? tp.from : tp.to);
    if (tp.mode === 'capo') closeTranspose();
    openPdf(blob, t);
    return;
  }
  if (!ASSETS) {
    toast('Para guardar PDFs necesitas acceso de Editor.');
    return;
  }
  tp.busy = true;
  tpDraw();
  let res;
  try {
    res = await ASSETS.upload(blob, { type: 'application/pdf' });
  } catch (e) {
    if (tp) {
      tp.busy = false;
      tpDraw();
    }
    assetErr(e);
    return;
  }
  const pdf = { id: res.id, type: 'application/pdf', name };
  const o = tp;
  closeTranspose();
  if (kind === 'use') {
    if (o.onDone) o.onDone(pdf);
    toast('Listo: se usará el PDF en ' + o.to + '.');
    return;
  }
  const so = o.songId ? byId('songs', o.songId) : S.songs.find(x => norm(x.title) === norm(o.title));
  if (so) await save('songs', withSongPdf(so, o.to, pdf, o.verId || (o.src && o.src.verId)));
  if (o.sid && o.rid) {
    const sv = svcLookup(o.sid);
    if (sv) {
      const rows = (sv.setlist || []).map(r =>
        r.id === o.rid || (norm(r.song) === norm(o.title) && normKey(r.key) === o.to && !(r.pdf && r.pdf.id))
          ? { ...r, pdf, pdfKey: o.to }
          : r,
      );
      await setRows(sv, rows);
    }
  }
  toast(`Listo: “${o.title}” ya tiene PDF en ${o.to}.`);
  render();
}
function tpClick(e) {
  if (!tp) return;
  const b = e.target.closest('button,[data-tpx]');
  if (!b) return;
  const d = b.dataset;
  if ('tpx' in d) return closeTranspose();
  if (d.tpto) {
    tp.to = d.tpto;
    return tpDraw();
  }
  if ('tppaste' in d) {
    const pa = document.getElementById('tp-paste');
    if (pa) tp.paste = pa.value;
    const ti = document.getElementById('tp-title');
    if (ti) tp.title = ti.value.trim();
    tp.pasteOpen = !tp.pasteOpen;
    tpDraw();
    const t2 = document.getElementById('tp-paste');
    if (t2) t2.focus();
    return;
  }
  if (d.tpcapoN !== undefined) {
    tp.capo = Number(d.tpcapoN);
    return tpDraw();
  }
  if (d.tpln !== undefined) {
    const l = tp.lines[Number(d.tpln)];
    if (l) {
      l.t = l.t === 'c' ? 'l' : 'c';
      tpDraw();
    }
    return;
  }
  if ('tpedit' in d) {
    if (tp.edit) {
      const ta = document.getElementById('tp-ta');
      if (ta) tp.lines = tpClassify(ta.value.replace(/\t/g, '    ').split(/\r?\n/));
    }
    tp.edit = !tp.edit;
    return tpDraw();
  }
  const g = d.tpgo;
  if (!g) return;
  if (g === 'back') {
    tp.step = Math.max(0, tp.step - 1);
    return tpDraw();
  }
  if (g === 'next') {
    if (tp.step === 0) {
      const ti = document.getElementById('tp-title');
      if (ti) tp.title = ti.value.trim();
      const pa = document.getElementById('tp-paste');
      if (pa) tp.paste = pa.value;
      tp.lines = null;
      if (tp.pasteOpen && String(tp.paste || '').trim()) return tpFromText();
      if (tp.pasteOpen && !tp.file && !tp.src) {
        tp.err = 'Pega los acordes primero.';
        return tpDraw();
      }
      tp.from = tp.file ? '' : (tp.src && tp.src.key) || '';
      return tpLoad();
    }
    if (tp.step === 1) {
      tp.step = 2;
      return tpDraw();
    }
  }
  if (g === 'view' || g === 'save' || g === 'use') return tpFinish(g);
}
function tpChange(e) {
  if (!tp) return;
  const t = e.target;
  if (t.name === 'tpsrc') {
    tp.src = tp.sources[Number(t.value)];
    tp.file = null;
    tp.pasteOpen = false;
    return tpDraw();
  }
  if (t.id === 'tp-file') {
    const f = t.files && t.files[0];
    if (!f) return;
    if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name)) {
      toast('Sube un PDF (de Word, Cifra Club o LaCuerda).');
      return;
    }
    tp.file = f;
    tp.src = null;
    tp.pasteOpen = false;
    const ti = document.getElementById('tp-title');
    if (ti) tp.title = ti.value.trim();
    return tpDraw();
  }
  if (t.id === 'tp-from') {
    tp.from = t.value;
    return tpDraw();
  }
  if (t.id === 'tp-title') {
    tp.title = t.value.trim();
  }
}
function sheetTable(svc) {
  return (svc.setlist || []).length
    ? `<div class="tablewrap"><table class="sheet"><thead><tr><th>#</th><th>Canción</th><th>Artista</th><th>Versión</th><th>Nota</th><th>Cifra</th><th>Voz</th><th>PDF · Drive</th><th><span style="position:absolute;left:-9999px">Acciones</span></th></tr></thead><tbody data-drag="setlist" data-sid="${svc.id}">${sheetRows(svc)}</tbody></table></div>`
    : '';
}
function quickAdd(svc) {
  return `<div class="qa"><input type="text" class="qa-in" id="qa_${svc.id}" data-qa="${svc.id}" placeholder="${(svc.setlist || []).length ? 'Agregar otra canción…' : 'Escribe una canción…'}" aria-label="Agregar canción a ${esc(svc.title)}" autocomplete="off" enterkeyhint="search"><button type="button" class="btn sm qa-go" data-qgo="${svc.id}">Buscar</button><span class="hint">Aparecen las de la biblioteca mientras escribes</span><div class="qa-sug" id="qs_${svc.id}" role="listbox" aria-label="Canciones sugeridas"></div></div>`;
}
