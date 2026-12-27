/* npm run prueba — abre Arca con datos inventados y revisa que todo siga funcionando.
   No toca Supabase, Drive ni WhatsApp. Si algo falla, dice qué y termina con error. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playwright, servir, abrir } from './navegador.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMUNES = ['turno', 'inicio', 'personas', 'tareas', 'cuentas', 'asistencia', 'venta'];
const RUTAS = {
  philly: [...COMUNES, 'servicios', 'alabanzas', 'equipos', 'calendario', 'devocionales', 'evento', 'comida', 'vigilia'],
  jev: [...COMUNES, 'actividades', 'ideas', 'cumples'],
};
const nav = await playwright().chromium.launch();
const web = await servir(raiz);
const fallas = [];
let hechas = 0;
const igual = (a, b, q) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${q}: se esperaba ${JSON.stringify(b)} y salió ${JSON.stringify(a)}`);
};
const espera = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 4000 });
async function prueba(nombre, op, hacer) {
  const p = await abrir(nav, web.url, op);
  try {
    await hacer(p);
    const E = p.errores.filter(e => !/Service Worker registration blocked/.test(e));
    if (E.length) throw new Error('errores en la página: ' + [...new Set(E)].join(' | '));
  } catch (e) {
    fallas.push(`✗ ${nombre}\n    ${e.message.split('\n')[0]}`);
  }
  hechas++;
  await p.context().close();
}

const T = [];
/* 1. Todas las pestañas, en los dos espacios, para admin y servidor, en celular y computadora */
for (const espacio of ['philly', 'jev'])
  for (const quien of ['admin', 'servidor'])
    for (const ancho of [360, 1280])
      T.push([
        `pestañas ${espacio} ${quien} ${ancho}`,
        { espacio, quien, ancho },
        async p => {
          for (const r of RUTAS[espacio]) {
            const x = await p.evaluate(r => {
              go(r);
              const m = document.querySelector('#main');
              return {
                texto: m.innerText.trim().length,
                roto: /undefined|\[object|NaN/.test(m.innerText),
                sobra: document.documentElement.scrollWidth - innerWidth,
              };
            }, r);
            if (x.texto < 20) throw new Error(`“${r}” salió vacía`);
            if (x.roto) throw new Error(`“${r}” muestra undefined, NaN u [object]`);
            if (x.sobra > 1) throw new Error(`“${r}” se sale ${x.sobra}px de la pantalla`);
          }
        },
      ]);

/* 2. Botón Atrás */
const cel = { quieto: false, ancho: 390 };
const ruta = p => p.evaluate(() => ui.route + (ui.serviceId ? ':' + ui.serviceId : ''));
T.push([
  'Atrás vuelve a la pantalla anterior y a la misma altura',
  cel,
  async p => {
    await p.locator('#navItems [data-go="inicio"]').click();
    await p.evaluate(() => scrollTo(0, 300));
    await p.evaluate(() => document.querySelector('#main [data-svc]').click());
    igual((await ruta(p)).startsWith('servicios:'), true, 'culto abierto');
    igual(await p.evaluate(() => scrollY), 0, 'el culto abre arriba');
    await p.goBack();
    await espera(p, () => ui.route === 'inicio');
    igual(await p.evaluate(() => scrollY), 300, 'altura');
    await p.goBack();
    await espera(p, () => ui.route === 'turno');
    await p.goForward();
    await espera(p, () => ui.route === 'inicio');
  },
]);
T.push([
  'Atrás cierra lo que está abierto sin cambiar de pantalla',
  cel,
  async p => {
    await p.locator('#navItems [data-go="servicios"]').click();
    for (const [abre, abierta] of [
      ["editPerson(byId('people','ana'))", 'drawerOpen'],
      ['openSongWizard()', "!!document.getElementById('wizRoot')?.firstChild"],
      ['openPalette()', '!!pal'],
      ["openUpdate('t1')", "!!document.getElementById('updRoot')?.firstChild"],
    ]) {
      await p.evaluate(a => {
        const b = document.createElement('button');
        b.id = 'abre';
        b.style.cssText = 'position:fixed;top:0;left:0;z-index:999';
        b.textContent = 'abrir';
        b.onclick = () => ((0, eval)(a), b.remove());
        document.body.appendChild(b);
      }, abre);
      await p.locator('#abre').click();
      await espera(p, () => history.state.capa === 1);
      igual(await p.evaluate(abierta), true, abre);
      await p.goBack();
      await espera(p, a => !(0, eval)(a), abierta);
      igual(await ruta(p), 'servicios', 'sigue en Servicios después de ' + abre);
      await p.waitForTimeout(250);
    }
    await p.goBack();
    await espera(p, () => ui.route === 'turno');
  },
]);
T.push([
  'Cerrar con ✕ y luego Atrás no deja un paso muerto',
  cel,
  async p => {
    await p.locator('#navItems [data-go="inicio"]').click();
    await p.locator('#navItems [data-more]').click();
    await espera(p, () => history.state.capa === 1);
    await p.locator('#moreSheet .icon-btn').click();
    await espera(p, () => document.getElementById('moreSheet').hidden);
    await p.goBack();
    await espera(p, () => ui.route === 'turno');
  },
]);
T.push([
  'Atrás entre espacios',
  cel,
  async p => {
    await p.locator('#navItems [data-go="servicios"]').click();
    await p.evaluate(() => switchSpace('jev'));
    igual(await p.evaluate(() => SPACE + '/' + ui.route), 'jev/inicio', 'cambió a JEV+');
    await p.goBack();
    await espera(p, () => SPACE === 'philly' && ui.route === 'servicios' && S.people.length > 0 && CARGA === 'lista');
  },
]);

/* 3. Animaciones */
T.push([
  'La pantalla entra una vez y no repite la entrada al guardar',
  cel,
  async p => {
    const n = await p.evaluate(
      () =>
        (document.querySelector('#navItems [data-go="inicio"]').click(), document.getAnimations()).filter(
          a => a.animationName === 'mov-entra',
        ).length,
    );
    if (n < 3) throw new Error('no hubo entrada en cascada');
    await p.waitForTimeout(900);
    igual(await p.evaluate(() => document.querySelector('#main').classList.contains('entra')), false, 'clase entra');
    igual(
      await p.evaluate(() => (render(), document.getAnimations().filter(a => a.animationName === 'mov-entra').length)),
      0,
      'entradas repetidas',
    );
  },
]);
T.push([
  'Con “reducir movimiento” nada se desplaza',
  { ancho: 390, quieto: true },
  async p => {
    const n = await p.evaluate(() => {
      go('inicio');
      return document.getAnimations().filter(a => a.effect.getKeyframes().some(k => k.translate && k.translate !== 'none')).length;
    });
    igual(n, 0, 'animaciones con desplazamiento');
  },
]);
T.push([
  'La hoja se cierra al bajarla con el dedo y vuelve si solo se mueve poco',
  cel,
  async p => {
    const abre = () => p.evaluate(() => editPerson(byId('people', 'ana')));
    await abre();
    await p.waitForTimeout(450);
    const arrastra = async (dy, pasos) => {
      const c = await p.locator('#drawerRoot .drawer-h h2').boundingBox();
      await p.mouse.move(c.x + 20, c.y + 8);
      await p.mouse.down();
      for (let i = 1; i <= pasos; i++) {
        await p.mouse.move(c.x + 20, c.y + 8 + (dy * i) / pasos);
        await p.waitForTimeout(30);
      }
      await p.mouse.up();
    };
    await arrastra(40, 6);
    igual(await p.evaluate(() => drawerOpen), true, 'sigue abierta');
    await p.waitForTimeout(450);
    await arrastra(400, 5);
    igual(await p.evaluate(() => drawerOpen), false, 'se cerró');
    await p.waitForTimeout(350);
    igual(await p.evaluate(() => document.querySelector('#drawerRoot').innerHTML), '', 'quedó vacía');
    await abre();
    await p.waitForTimeout(450);
    const y = await p.locator('#drawerRoot .drawer').boundingBox();
    if (y.y > 800) throw new Error('la hoja no volvió a aparecer');
  },
]);

/* 4. Guardar y ver el cambio */
T.push([
  'Un cambio en un culto se guarda y se ve',
  { ancho: 390 },
  async p => {
    await p.evaluate(() => save('services', { ...byId('services', 'svc1'), title: 'Culto cambiado' }));
    const w = await p.evaluate(() => window.__escrituras.at(-1));
    igual(
      [w[0], w[1], w[2][0].space, w[2][0].collection, w[2][0].id],
      ['upsert', 'arca_records', 'philly', 'services', 'svc1'],
      'lo guardado',
    );
    await p.evaluate(() => ((ui.route = 'servicios'), (ui.serviceId = 'svc1'), render()));
    if (!(await p.locator('#main').innerText()).toUpperCase().includes('CULTO CAMBIADO')) throw new Error('no se ve el cambio');
  },
]);
T.push([
  'Un formulario crea una tarea',
  { ancho: 390 },
  async p => {
    await p.evaluate(() => (go('tareas'), editTask({})));
    await p.locator('#drawerForm input[type=text]').first().fill('Tarea de prueba');
    await p.locator('#drawerForm button[type=submit]').click();
    await espera(p, () => S.tasks.some(t => t.title === 'Tarea de prueba'));
    await espera(p, () => !drawerOpen);
  },
]);
T.push([
  'Reportes de comida: por persona y para el restaurante',
  { ancho: 360 },
  async p => {
    const x = await p.evaluate(() => {
      const o = { ...byId('comidas', 'co1'), status: 'pidiendo', winner: 'o2', delivery: 2 };
      const it = (id, name, qty, price, note = '') => ({ id, name, qty, price, note });
      const [a, b] = S.people.map(q => q.id);
      S.comidas = [
        o,
        {
          id: 'co1~' + a,
          kind: 'me',
          order: 'co1',
          pid: a,
          ans: 'como',
          items: [it('1', 'Pupusas de queso', 2, 1), it('2', 'Soda', 1, '')],
        },
        { id: 'co1~' + b, kind: 'me', order: 'co1', pid: b, ans: 'como', items: [it('3', 'pupusa de Queso ', 3, 1, 'sin curtido')] },
      ];
      ui.comidaId = 'co1';
      go('comida');
      const n = window.__escrituras.length;
      document.querySelector('[data-fdx="repkit"]').click();
      return {
        k: fdForKitchen(o),
        kt: fdKitchenText(o),
        pt: fdPeopleText(o),
        nombres: [pName(a), pName(b)],
        ve: document.querySelector('.fd-kit').innerText,
        sobra: document.documentElement.scrollWidth - innerWidth,
        escribio: window.__escrituras.length - n,
      };
    });
    igual(
      [x.k.total, x.k.list.map(g => [g.qty, g.name, g.note, g.sum])],
      [
        6,
        [
          [2, 'Pupusas de queso', '', 2],
          [3, 'Pupusas de queso', 'sin curtido', 3],
          [1, 'Soda', '', 0],
        ],
      ],
      'sumas',
    );
    igual(
      x.nombres.some(n => x.kt.includes(n)),
      false,
      'el del restaurante lleva nombres',
    );
    igual(
      x.kt.includes('• *3 × Pupusas de queso* (sin curtido) — $3.00') && x.kt.includes('*TOTAL: $5.00 + 1 sin precio*'),
      true,
      'precios del restaurante',
    );
    igual(x.nombres.every(n => x.pt.includes(n)) && x.pt.includes('*TOTAL: $7.00*'), true, 'el de personas');
    igual([x.ve.includes('$5.00 + 1 sin precio'), x.sobra, x.escribio], [true, 0, 0], 'pantalla');
  },
]);
/* 5. Sin internet al abrir: aviso con “Reintentar”, nunca se queda cargando */
T.push([
  'Si no cargan los datos hay botón para reintentar',
  { ancho: 390 },
  async p => {
    await p.evaluate(() => {
      CARGA = 'cargando';
      render();
    });
    igual(await p.locator('#main .esq').count(), 1, 'esqueleto');
    await p.evaluate(() => cargaFallo());
    igual(await p.getByRole('button', { name: 'Reintentar' }).count(), 1, 'botón');
  },
]);

const cola = [...T];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    let t;
    while ((t = cola.shift())) await prueba(...t);
  }),
);
await nav.close();
web.cerrar();
console.log(fallas.length ? fallas.join('\n') : 'Todo bien.');
console.log(`${hechas - fallas.length} de ${hechas} pruebas pasaron.`);
process.exit(fallas.length ? 1 : 0);
