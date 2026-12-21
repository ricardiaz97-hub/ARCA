/* Arca · Navegación: el botón Atrás del teléfono, dónde ibas en cada pantalla, la pantalla mientras carga y el foco de las ventanas. */

/* ---------- Carga ---------- */
/* 'cargando' hasta la primera lectura de datos; 'lista' cuando ya se puede confiar en lo que se ve; 'fallo' si no se pudo leer. */
let CARGA = 'cargando';
function cargaFallo() {
  if (CARGA !== 'lista') CARGA = 'fallo';
  render();
}
const vCarga = () =>
  CARGA === 'fallo'
    ? `<div class="empty"><b>No se pudieron cargar los datos</b><p>Revisa tu internet. Arca no perdió nada de lo guardado.</p><button class="btn primary" type="button" onclick="location.reload()">Reintentar</button></div>`
    : '<div class="esq" role="status" aria-label="Cargando"><i></i><i></i><i></i><i></i></div>';

/* ---------- Historial ----------
   render() llama a anotaVista() al terminar. Si la pantalla es otra, se guarda en el historial del navegador,
   así Atrás regresa a la pantalla anterior (y a la misma altura) en lugar de salirse de Arca.
   Al abrir una ventana u hoja se guarda una “capa”: Atrás la cierra sin moverte de pantalla. */
const VISTA_IDS = ['serviceId', 'devoId', 'comidaId', 'eventoId', 'jevActId', 'jevPropId', 'ventaId'];
const HIST = { clave: null, n: 0, y: new Map() };
const vistaActual = () => {
  const v = { sp: SPACE, route: ui.route, svcEdit: !!(ui.serviceId && ui.svcEdit) };
  for (const k of VISTA_IDS) if (ui[k]) v[k] = ui[k];
  return v;
};
const vistaClave = v => [v.sp, v.route, v.svcEdit ? 1 : 0, ...VISTA_IDS.map(k => v[k] || '')].join('|');
const vistaUrl = v => location.pathname + location.search + '#' + v.route;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* antes = clave que tenía la pantalla al empezar a dibujar; y = altura en la que estaba */
function anotaVista(antes, y) {
  const v = vistaActual(),
    k = vistaClave(v);
  if (k === HIST.clave) return;
  const st = history.state;
  /* Se reemplaza en vez de agregar: la primera pantalla, el recorrido guiado, y cuando la pantalla se corrigió sola (algo ya no existe) */
  const cambiaSola = antes !== k;
  if (HIST.clave != null && !cambiaSola && !TOUR) {
    HIST.y.set(HIST.n, y);
    HIST.n++;
    if (st && st.capa) history.replaceState({ v, n: HIST.n }, '', vistaUrl(v));
    else history.pushState({ v, n: HIST.n }, '', vistaUrl(v));
  } else history.replaceState({ v, n: HIST.n }, '', vistaUrl(v));
  HIST.clave = k;
}

/* Ventanas abiertas, de la que está más arriba a la de más abajo: [está abierta, cerrarla] */
const llena = id => !!document.getElementById(id)?.firstChild;
const CAPAS = [
  [() => !!pal, () => closePalette()],
  [() => !!document.getElementById('pdfRoot'), () => closePdf()],
  [() => document.getElementById('moreSheet')?.hidden === false, () => moreSheet(false)],
  [() => !!TOUR, () => endTour()],
  [() => llena('tpRoot'), () => closeTranspose()],
  ...['pwRoot', 'ntRoot', 'updRoot'].map(id => [() => llena(id), () => cerrarVentana(document.getElementById(id))]),
  [() => llena('bulkRoot'), () => document.querySelector('#bulkRoot [data-bulkx]')?.click()],
  [() => llena('wizRoot'), () => closeWizard()],
  [() => llena('slRoot'), () => slClose()],
  [() => drawerOpen, () => closeDrawer()],
];
const capaAbierta = () => CAPAS.find(c => c[0]());
function anotaCapa() {
  if (mode !== 'live' || HIST.clave == null || !capaAbierta()) return;
  const st = history.state;
  if (st && st.capa) return;
  history.pushState({ v: vistaActual(), n: HIST.n, capa: 1 }, '', vistaUrl(vistaActual()));
}
for (const ev of ['click', 'keyup']) document.addEventListener(ev, () => setTimeout(anotaCapa, 0), true);

addEventListener('popstate', async e => {
  if (mode !== 'live' || !ME_USER) return;
  const c = capaAbierta();
  if (c) {
    c[1]();
    anotaCapa();
    return;
  }
  let st = e.state;
  if (!st || !st.v) {
    /* Alguien escribió otra dirección (#cuentas, por ejemplo) */
    const r = (location.hash || '').slice(1);
    if (!r) return;
    st = { v: { sp: SPACE, route: r }, n: HIST.n };
    history.replaceState(st, '', vistaUrl(st.v));
  } else if (vistaClave(st.v) === HIST.clave) {
    /* Capa de una ventana que ya se cerró con ✕: no hay nada que deshacer, se sigue hacia atrás */
    if (!st.capa && st.n === HIST.n) history.back();
    return;
  }
  const atras = st.n < HIST.n;
  HIST.y.set(HIST.n, scrollY);
  HIST.n = st.n;
  HIST.clave = vistaClave(st.v);
  if (st.v.sp !== SPACE) return void switchSpace(st.v.sp, st.v);
  ponVista(st.v);
  render(atras ? -1 : 1);
  scrollTo(0, HIST.y.get(st.n) || 0);
});
function ponVista(v) {
  ui.route = v.route;
  ui.svcEdit = !!v.svcEdit;
  for (const k of VISTA_IDS) ui[k] = v[k] || null;
}

/* ---------- Dibujar sin repetir ----------
   Cuando llegan muchos cambios seguidos de otros teléfonos, se dibuja una sola vez. */
function pideRender() {
  if (pideRender.t) return;
  pideRender.t = setTimeout(() => {
    pideRender.t = 0;
    render();
  }, 60);
}

/* ---------- Foco: con el teclado no te sales de la ventana abierta ---------- */
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const D = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(d => !d.closest('[inert],[hidden],.closing'));
  const d = D.find(x => x.contains(document.activeElement)) || D[D.length - 1];
  if (!d) return;
  const F = [...d.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex="0"]')].filter(
    x => !x.disabled && x.offsetParent !== null,
  );
  if (!F.length) return;
  const i = F.indexOf(document.activeElement);
  if (e.shiftKey ? i <= 0 : i === F.length - 1 || i < 0) {
    e.preventDefault();
    F[e.shiftKey ? F.length - 1 : 0].focus();
  }
});
