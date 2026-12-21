/* Arca · Movimiento: cómo entra, sale y se acomoda cada cosa.
   Sigue las reglas y los tiempos de Animate UI (animate-ui.com), hechos con las animaciones propias del navegador:
   - cada animación dice algo: de dónde viene, qué cambió o que el toque se sintió;
   - corta (menos de medio segundo) y nunca impide tocar;
   - con “reducir movimiento” o en Modo ligero solo quedan apariciones suaves.
   Los tiempos viven en movimiento.css (--res-…) para que CSS y JS usen los mismos. */
const MOV = (() => {
  const css = getComputedStyle(document.documentElement);
  const v = n => css.getPropertyValue(n).trim() || 'ease-out';
  /* Teléfonos viejos sin linear(): usan una curva normal */
  const ok = window.CSS && CSS.supports('transition-timing-function', 'linear(0, 1)');
  const res = n => (ok ? v(n) : 'cubic-bezier(0.23, 1, 0.32, 1)');
  return {
    desliza: { duration: 390, easing: res('--res-desliza') },
    acomoda: { duration: 245, easing: res('--res-acomoda') },
    salta: { duration: 365, easing: res('--res-salta') },
    aparece: { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    seVa: { duration: 180, easing: 'cubic-bezier(0.33, 0.17, 0.67, 0.5)' },
  };
})();
const movQuieto = () => RM.matches || document.documentElement.classList.contains('lite');
const animar = (el, cuadros, op) => (el && el.animate ? el.animate(cuadros, op) : null);

/* ---------- Pantalla nueva: el contenido entra en cascada, desde el lado de la pestaña que tocaste ---------- */
function entraPantalla(dir) {
  const m = $('#main');
  if (!m) return;
  if (movQuieto()) return void animar(m, [{ opacity: 0 }, { opacity: 1 }], MOV.aparece);
  m.style.setProperty('--dir', dir || 0);
  m.classList.add('entra');
  clearTimeout(entraPantalla.t);
  entraPantalla.t = setTimeout(() => m.classList.remove('entra'), 650);
}

/* ---------- Antes y después de dibujar ----------
   Arca vuelve a escribir toda la pantalla en cada cambio. Aquí se anota dónde estaba cada cosa para que, al redibujar,
   las filas se deslicen a su lugar, lo nuevo aparezca y no se pierda dónde ibas en las filas que se deslizan. */
const MOV_FILAS = '.tk[data-open], li[data-svc], li[data-task], [data-mueve]';
const MOV_RIELES = '.avisos-row, .pjstrip, .weekwrap, .seg, .jv-chips';
function movFilas(m) {
  const out = new Map(),
    n = {};
  for (const el of m.querySelectorAll(MOV_FILAS)) {
    const d = el.dataset,
      k0 = d.mueve || d.open || d.svc || d.task;
    n[k0] = (n[k0] || 0) + 1;
    out.set(k0 + '#' + n[k0], el);
    if (out.size > 150) break;
  }
  return out;
}
const segActivo = s => s.querySelector(':scope > [aria-pressed="true"]');
function movAntes() {
  const m = $('#main'),
    nav = document.querySelector('#navItems .nav[aria-current="page"]');
  const f = { nav: nav && nav.getBoundingClientRect(), badge: document.querySelector('#navItems .nbadge')?.textContent || '' };
  f.rieles = [...m.querySelectorAll(MOV_RIELES)].map(r => [r.className, r.scrollLeft]);
  /* Plegables que no guardan su estado en FOLD: siguen abiertos si la pantalla es la misma */
  f.abiertos = [...m.querySelectorAll('details:not([data-fold]):not([data-grp])')].map(d => [d.className, d.open]);
  if (movQuieto()) return f;
  f.segs = [...m.querySelectorAll('.seg')].map(s => {
    const b = segActivo(s);
    return b && { t: b.textContent, r: b.getBoundingClientRect() };
  });
  f.filas = new Map([...movFilas(m)].map(([k, el]) => [k, el.getBoundingClientRect()]));
  return f;
}
function movDespues(f, cambio, dir) {
  const m = $('#main');
  /* Un cambio que llega mientras la pantalla entra no repite la entrada */
  m.classList.remove('entra');
  if (!cambio) {
    [...m.querySelectorAll(MOV_RIELES)].forEach((r, i) => {
      const a = f.rieles[i];
      if (a && a[0] === r.className && a[1]) r.scrollLeft = a[1];
    });
    const D = [...m.querySelectorAll('details:not([data-fold]):not([data-grp])')];
    if (D.length === f.abiertos.length) D.forEach((d, i) => f.abiertos[i][0] === d.className && f.abiertos[i][1] && (d.open = true));
  }
  const nav = document.querySelector('#navItems .nav[aria-current="page"]');
  if (movQuieto()) {
    if (cambio) entraPantalla();
    return;
  }
  /* El rombo del menú viaja de una pestaña a la otra */
  if (nav && f.nav && f.nav.width) {
    const r = nav.getBoundingClientRect(),
      dx = f.nav.left + f.nav.width / 2 - (r.left + r.width / 2),
      dy = f.nav.top - r.top;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2)
      animar(nav, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { ...MOV.desliza, pseudoElement: '::before' });
  }
  const bd = document.querySelector('#navItems .nbadge');
  if (bd && bd.textContent !== f.badge)
    animar(
      bd,
      [
        { scale: 0.5, opacity: 0 },
        { scale: 1, opacity: 1 },
      ],
      MOV.salta,
    );
  /* Selector de opciones: el fondo se desliza a la opción nueva */
  const S2 = [...m.querySelectorAll('.seg')];
  if (S2.length === f.segs.length)
    S2.forEach((s, i) => {
      const a = f.segs[i],
        b = segActivo(s);
      if (!a || !b || a.t === b.textContent) return;
      const r = b.getBoundingClientRect(),
        dx = a.r.left - r.left;
      if (dx && Math.abs(a.r.top - r.top) < 4)
        animar(
          b,
          [
            { translate: `${dx}px 0`, scale: `${a.r.width / r.width} 1` },
            { translate: '0 0', scale: '1 1' },
          ],
          {
            ...MOV.desliza,
            pseudoElement: '::before',
          },
        );
    });
  if (cambio) return entraPantalla(dir);
  /* Filas: las que se movieron se deslizan, las nuevas aparecen */
  if (!f.filas.size) return;
  const vh = innerHeight;
  const ahora = [...movFilas(m)].map(([k, el]) => [el, f.filas.get(k), el.getBoundingClientRect()]);
  const nuevas = ahora.filter(x => !x[1]).length;
  for (const [el, a, b] of ahora) {
    if (b.bottom < 0 || b.top > vh || !b.height) continue;
    if (!a) {
      if (nuevas <= 12)
        animar(
          el,
          [
            { opacity: 0, translate: '0 8px' },
            { opacity: 1, translate: '0 0' },
          ],
          MOV.acomoda,
        );
      continue;
    }
    if (!a.height) continue;
    const dx = a.left - b.left,
      dy = a.top - b.top;
    if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && Math.abs(dy) < vh)
      animar(el, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], MOV.desliza);
  }
}

/* ---------- Ventanas (asistente, transpositor, contraseñas, setlists) ----------
   pintarVentana escribe el contenido y solo anima la primera vez, no en cada paso. cerrarVentana la vacía y deja una copia que se va. */
const esCel = () => matchMedia('(max-width: 760px)').matches;
function pintarVentana(r, html, paso) {
  const nueva = !r.firstChild,
    antes = Number(r.dataset.paso);
  r.innerHTML = html;
  if (paso != null) r.dataset.paso = paso;
  if (nueva) {
    animar(r.querySelector('.wz-scrim'), [{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease' });
    animar(
      r.querySelector('.wz'),
      movQuieto()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : esCel()
          ? [{ translate: '0 100%' }, { translate: '0 0' }]
          : [
              { opacity: 0, scale: 0.94, translate: '0 12px' },
              { opacity: 1, scale: 1, translate: '0 0' },
            ],
      { ...MOV.desliza, easing: esCel() ? 'cubic-bezier(0.32, 0.72, 0, 1)' : MOV.desliza.easing },
    );
  } else if (paso != null && paso !== antes && !movQuieto())
    animar(
      r.querySelector('.wz-b'),
      [
        { opacity: 0, translate: `${paso > antes ? 24 : -24}px 0` },
        { opacity: 1, translate: '0 0' },
      ],
      MOV.acomoda,
    );
}
function cerrarVentana(r) {
  if (!r || !r.firstChild) return;
  const g = document.createElement('div');
  g.id = r.id + '-va';
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  g.append(...r.childNodes);
  /* Sin ids: si la ventana se abre otra vez enseguida, nada se confunde con la copia */
  g.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
  const caja = g.querySelector('.wz');
  if (!caja || !caja.animate) return;
  document.body.appendChild(g);
  g.style.cssText = 'position:relative;z-index:65;pointer-events:none';
  animar(g.querySelector('.wz-scrim'), [{ opacity: 1 }, { opacity: 0 }], { ...MOV.seVa, fill: 'forwards' });
  const a = animar(
    caja,
    movQuieto()
      ? [{ opacity: 1 }, { opacity: 0 }]
      : esCel()
        ? [{ translate: '0 0' }, { translate: '0 100%' }]
        : [
            { opacity: 1, scale: 1 },
            { opacity: 0, scale: 0.96 },
          ],
    {
      ...MOV.seVa,
      fill: 'forwards',
    },
  );
  a.onfinish = a.oncancel = () => g.remove();
}

/* ---------- Bajar la hoja con el dedo ---------- */
{
  let j = null;
  const hoja = e =>
    esCel() &&
    e.target.closest &&
    e.target.closest('#drawerRoot .drawer-h, #drawerRoot .grab') &&
    !e.target.closest('button') &&
    e.target.closest('.drawer');
  document.addEventListener('pointerdown', e => {
    const h = !j && e.isPrimary && drawerOpen && hoja(e);
    if (!h) return;
    j = { h, y: e.clientY, t: performance.now(), d: 0, id: e.pointerId };
    try {
      e.target.setPointerCapture(e.pointerId);
    } catch (_) {}
  });
  document.addEventListener('pointermove', e => {
    if (!j || e.pointerId !== j.id) return;
    const d = e.clientY - j.y;
    /* Hacia arriba casi no cede: se siente que ya llegó */
    j.d = d > 0 ? d : d / 8;
    j.h.style.transition = 'none';
    j.h.style.translate = `0 ${j.d}px`;
  });
  const suelta = e => {
    if (!j || e.pointerId !== j.id) return;
    const { h, d, t } = j;
    j = null;
    h.style.transition = '';
    const rapido = d / Math.max(1, performance.now() - t) > 0.5;
    if (e.type === 'pointerup' && (d > h.offsetHeight * 0.3 || (rapido && d > 30))) return closeDrawer();
    h.style.translate = '';
    if (d) animar(h, [{ translate: `0 ${d}px` }, { translate: '0 0' }], MOV.desliza);
  };
  document.addEventListener('pointerup', suelta);
  document.addEventListener('pointercancel', suelta);
}
