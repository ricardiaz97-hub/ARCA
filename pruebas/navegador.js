/* Levanta Arca en esta computadora, con reloj fijo y Supabase falso. Lo usan prueba.js y las comparaciones. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { REGISTROS, MIEMBROS, CORREOS } from './datos.js';
import { supabaseFalso } from './supabase-falso.js';
const req = createRequire(import.meta.url);
export function playwright() {
  try {
    return req('playwright');
  } catch {
    return req(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
export function servir(raiz) {
  return new Promise(ok => {
    const s = http
      .createServer((q, r) => {
        const p = new URL(q.url, 'http://x').pathname;
        const f = path.join(raiz, p === '/' ? 'index.html' : path.normalize(p));
        if (p.startsWith('/api/')) {
          r.writeHead(200, { 'Content-Type': 'application/json' });
          return r.end(JSON.stringify(p.endsWith('/status') ? { connected: false, error: 'prueba' } : {}));
        }
        fs.readFile(f, (e, b) => {
          if (e) {
            r.writeHead(404);
            return r.end();
          }
          r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
          r.end(b);
        });
      })
      .listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port, cerrar: () => s.close() }));
  });
}
export async function abrir(
  nav,
  url,
  { quien = 'admin', ancho = 390, alto = 844, hora = '2026-12-22T15:00:00-06:00', espacio = 'philly', ruta = 'turno', quieto = true } = {},
) {
  const ctx = await nav.newContext({
    viewport: { width: ancho, height: alto },
    hasTouch: ancho < 760,
    isMobile: ancho < 760,
    locale: 'es-SV',
    timezoneId: 'America/El_Salvador',
    reducedMotion: quieto ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
  });
  const p = await ctx.newPage();
  p.errores = [];
  p.on('pageerror', e => p.errores.push('error: ' + e.message));
  p.on('console', m => {
    if (['error', 'warning'].includes(m.type()) && !/Failed to load resource|net::ERR/.test(m.text()))
      p.errores.push(m.type() + ': ' + m.text());
  });
  await p.clock.setFixedTime(new Date(hora));
  await p.route(
    u => !String(u).startsWith(url),
    r => (r.request().url().includes('supabase-js') ? r.fulfill({ contentType: 'text/javascript', body: '' }) : r.abort()),
  );
  await p.addInitScript(`(${supabaseFalso})(${JSON.stringify({ registros: REGISTROS, miembros: MIEMBROS, correo: CORREOS[quien] || '' })});
    {let s=7;Math.random=()=>(s=(s*16807)%2147483647)/2147483647}
    try{localStorage.setItem('arca.space','${espacio}');localStorage.setItem('arca.tourHint','1');localStorage.setItem('arca.lite','0')}catch(_){}`);
  await p.goto(url + '/#' + ruta);
  if (CORREOS[quien])
    await p.waitForFunction(() => {
      try {
        return ME && S.people.length > 0;
      } catch (_) {
        return false;
      }
    });
  await p.waitForTimeout(120);
  return p;
}
