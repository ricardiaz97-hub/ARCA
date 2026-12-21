// Manda avisos al teléfono.
//  · POST (desde Arca, con sesión): asignaciones de servicios, cultos de JEV+ y tareas, encargos de JEV+, actividades
//    nuevas de JEV+, movimientos de la votación de comida y aviso de prueba.
//    El navegador solo dice qué cambió; los textos se arman aquí con lo guardado en Supabase.
//  · GET ?run=dia (Vercel Cron, 11 a. m.): solo el aviso del día de un evento con varios números (la vigilia).
//  · GET (Vercel Cron, una vez al día a las 6 p. m.): “Mañana sirves”, “Tu tarea vence mañana”, “Mañana: actividad de JEV+”,
//    cumpleaños de JEV+, “¿Llegaste al culto?” y el dólar del fondo de la cena de servidores (días 1 y 15).
import { supabaseAdmin } from '../../lib/supabase-admin.js';
import { currentUser } from '../../lib/arca-auth.js';
import { spacesOfEmail } from '../../lib/arca-admins.js';
import { deliver, allSubs } from '../../lib/push.js';

const TZ = 'America/El_Salvador';
const lower = s =>
  String(s || '')
    .trim()
    .toLowerCase();
const first = n =>
  String(n || '')
    .trim()
    .split(/\s+/)[0] || 'Alguien';
const money = n => '$' + (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const pad = n => String(n).padStart(2, '0');
const todayIn = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const addDays = (s, n) => {
  const d = new Date(s + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dow = s => new Date(s + 'T12:00:00Z').getUTCDay();
const fDate = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const ampm = t => {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  return ((h + 11) % 12) + 1 + ':' + pad(m || 0) + (h < 12 ? ' a. m.' : ' p. m.');
};
const norm = x =>
  String(x || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

// Dónde abre el aviso: en JEV+ la app cambia sola de espacio (?sp=jev).
const link = (space, route) => (space === 'jev' ? '/?sp=jev#' : '/#') + route;
// Avisos de JEV+: se nota de qué grupo vienen (hay quien está en los dos).
const dress = (space, t) =>
  space !== 'jev' ? t : { ...t, msg: { ...t.msg, title: 'JEV+ · ' + t.msg.title, icon: '/img/jev-icon-192.png', space: 'jev' } };
const active = p => p && p.status !== 'inactivo';
// Lista de lo que se necesita de una actividad o propuesta (en actividades vive en 'gear'; las cosas viejas sin kind en 'items').
const gearOf = r => [
  ...(Array.isArray(r.gear) ? r.gear : []),
  ...(Array.isArray(r.items) ? r.items : []).filter(x => x && x.kind !== 'item' && x.kind !== 'header'),
];

async function records(sb, space, collection, ids) {
  let q = sb.from('arca_records').select('id,data').eq('space', space).eq('collection', collection);
  if (ids) q = q.in('id', ids);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(r => ({ id: r.id, ...(r.data || {}) }));
}
// Como fillLineup/lineupFor de index.html: un culto recurrente sin equipo propio usa el equipo fijo.
function lineupOf(svc, recById) {
  if (svc.recurringId && !(svc.assignments || []).length && !svc.lineupOff) return recById.get(svc.recurringId)?.lineup || [];
  return svc.assignments || [];
}

/* ---------- Asignaciones ---------- */
async function assigned(sb, space, b, people, actor) {
  const ids = [...new Set((Array.isArray(b.personIds) ? b.personIds : []).map(String))].slice(0, 60);
  if (!ids.length) return [];
  const by = actor ? first(actor.name) : '';
  if (b.collection === 'services') {
    const [svc] = await records(sb, space, 'services', [String(b.id)]);
    if (!svc || svc.cancelled) return [];
    const rec = svc.recurringId ? await records(sb, space, 'recurring', [svc.recurringId]) : [];
    const lu = lineupOf(svc, new Map(rec.map(r => [r.id, r])));
    return ids
      .map(pid => {
        const mine = lu.filter(a => a.personId === pid && a.status !== 'declinado');
        const p = people.get(pid);
        if (!mine.length || !p) return null;
        return {
          personId: pid,
          email: p.email,
          msg: {
            title: `🎶 Te programaron: ${svc.title || 'Servicio'}`,
            body: `${[...new Set(mine.map(a => a.position).filter(Boolean))].join(', ') || 'Servir'} · ${fDate(svc.date)}${svc.time ? ' · ' + ampm(svc.time) : ''}${by ? ' · de ' + by : ''}. Entra a confirmar.`,
            url: '/#turno',
            route: 'turno',
            tag: 'svc-' + svc.id,
          },
        };
      })
      .filter(Boolean);
  }
  if (b.collection === 'jevacts') {
    const [a] = await records(sb, space, 'jevacts', [String(b.id)]);
    if (!a) return [];
    const asg = Array.isArray(a.assignments) ? a.assignments : [];
    return ids
      .map(pid => {
        const mine = asg.filter(x => x.personId === pid && x.status !== 'declinado');
        const p = people.get(pid);
        if (!mine.length || !p) return null;
        return {
          personId: pid,
          email: p.email,
          msg: {
            title: `🙌 Te programaron: ${a.title || 'Culto'}`,
            body: `${[...new Set(mine.map(x => x.position).filter(Boolean))].join(', ') || 'Servir'} · ${fDate(a.date)}${a.time ? ' · ' + ampm(a.time) : ''}${by ? ' · de ' + by : ''}. Entra a confirmar.`,
            url: link(space, 'turno'),
            route: 'turno',
            tag: 'jact-' + a.id,
          },
        };
      })
      .filter(Boolean);
  }
  if (b.collection === 'tasks') {
    const [t] = await records(sb, space, 'tasks', [String(b.id)]);
    if (!t || t.status === 'done') return [];
    const ass = new Set([...(Array.isArray(t.assigneeIds) ? t.assigneeIds : []), t.assigneeId].filter(Boolean));
    return ids
      .filter(pid => ass.has(pid) && people.get(pid))
      .map(pid => ({
        personId: pid,
        email: people.get(pid).email,
        msg: {
          title: '📌 Nueva tarea para ti',
          body: `${t.title || 'Tarea'}${t.due ? ' · vence el ' + fDate(t.due) : ''}${by ? ' · de ' + by : ''}`,
          url: link(space, 'tareas'),
          route: 'tareas',
          tag: 'task-' + t.id,
        },
      }));
  }
  return [];
}

/* ---------- JEV+: actividades nuevas y encargos ---------- */
async function jev(sb, space, b, people, actor) {
  const by = actor ? first(actor.name) : 'Un líder';
  if (b.event === 'newact') {
    const [a] = await records(sb, space, 'jevacts', [String(b.id)]);
    if (!a || !a.date || a.date < todayIn()) return [];
    const msg = {
      title: `📅 Nueva actividad: ${a.title || 'Actividad'}`,
      body: `${fDate(a.date)}${a.time ? ' · ' + ampm(a.time) : ''}${a.place ? ' · ' + a.place : ''}. Entra y toca “Voy a ir”.`,
      url: link(space, 'actividades'),
      route: 'actividades',
      tag: 'jnew-' + a.id,
    };
    return [...people.values()].filter(active).map(p => ({ personId: p.id, email: p.email, msg }));
  }
  if (b.event === 'encargo') {
    const col = b.collection === 'jevprops' ? 'jevprops' : 'jevacts';
    const [r] = await records(sb, space, col, [String(b.id)]);
    if (!r) return [];
    const ids = new Set((Array.isArray(b.itemIds) ? b.itemIds : []).map(String));
    const byWho = new Map();
    for (const it of gearOf(r))
      if (ids.has(String(it.id)) && it.who && people.get(it.who)) byWho.set(it.who, [...(byWho.get(it.who) || []), it]);
    return [...byWho].map(([pid, L]) => ({
      personId: pid,
      email: people.get(pid).email,
      msg: {
        title: `🎒 Te toca llevar: ${L.map(it => it.name + (Number(it.qty) > 1 ? ' ×' + it.qty : '')).join(', ')}`,
        body: `${r.title || 'Actividad'}${r.date ? ' · ' + fDate(r.date) : ''} · te lo encargó ${by}.`,
        url: link(space, 'turno'),
        route: 'turno',
        tag: 'jgear-' + r.id,
      },
    }));
  }
  return [];
}

/* ---------- Comida ---------- */
async function comida(sb, space, b, people, actor) {
  const [o] = await records(sb, space, 'comidas', [String(b.id)]);
  if (!o || o.kind !== 'order') return [];
  const { data, error } = await sb
    .from('arca_records')
    .select('id,data')
    .eq('space', space)
    .eq('collection', 'comidas')
    .like('id', o.id + '~%');
  if (error) throw error;
  const rows = (data || []).map(r => r.data || {}).filter(r => r.kind === 'me' && people.get(r.pid));
  const opt = id => (o.options || []).find(x => x.id === id);
  const w = opt(o.winner);
  const eaters = rows.filter(r => r.ans === 'como');
  const sum = r => (r.items || []).reduce((t, it) => t + (Number(it.price) || 0) * Math.max(1, Number(it.qty) || 1), 0);
  const withFood = eaters.filter(r => (r.items || []).length);
  const extra = Math.max(0, Number(o.delivery) || 0),
    share = withFood.length ? extra / withFood.length : 0;
  const total = withFood.reduce((t, r) => t + sum(r), 0) + extra;
  const who = b.pid && people.get(String(b.pid)) ? String(b.pid) : actor?.id;
  const name = who ? first(people.get(who)?.name) : 'Alguien';
  const row = rows.find(r => r.pid === who) || {};
  const tally = (o.options || []).map(x => ({ x, n: eaters.filter(r => r.vote === x.id).length })).sort((a, c) => c.n - a.n);
  const base = { url: '/#comida', route: 'comida', comidaId: o.id };
  let msg = null,
    only = null;
  switch (b.event) {
    case 'open':
      msg = {
        title: `🍽️ ${o.title || 'Comida del domingo'}: ¡a votar!`,
        body: `${name} abrió la votación: ${(o.options || []).map(x => x.name).join(', ')}.${o.closeTime ? ' Cierra a las ' + ampm(o.closeTime) + '.' : ''}`,
      };
      break;
    case 'vote': {
      const v = opt(row.vote);
      if (!v) return [];
      const lead = tally[0];
      msg = {
        title: `🗳️ ${name} votó por ${v.name}`,
        body: lead && lead.n ? `Va ganando ${lead.x.name} con ${lead.n} voto${lead.n === 1 ? '' : 's'}.` : '',
      };
      break;
    }
    case 'answer': {
      const a = row.ans;
      if (!a) return [];
      msg = {
        title: a === 'como' ? `🍽️ ${name} va a comer con el grupo` : a === 'aparte' ? `🥡 ${name} va a comer aparte` : `🚫 ${name} no va`,
        body: `${eaters.length} comen con el grupo.`,
      };
      break;
    }
    case 'pick': {
      if (!(row.items || []).length) return [];
      const txt = row.items
        .map(
          it =>
            `${Math.max(1, Number(it.qty) || 1) > 1 ? Math.max(1, Number(it.qty) || 1) + ' × ' : ''}${it.name}${Number(it.price) ? ' - ' + money(it.price) : ''}`,
        )
        .join(', ');
      msg = { title: `🍕 ${name} escogió ${txt}`, body: `${withFood.length} de ${eaters.length} ya escogieron · total ${money(total)}` };
      break;
    }
    case 'winner':
      if (!w) return [];
      msg = { title: `🏆 Ganó el restaurante “${w.name}”`, body: 'Entra a Arca y escoge tu comida con su precio.' };
      break;
    case 'ordered':
      msg = { title: `🛵 Pedido hecho${w ? ' en ' + w.name : ''}`, body: `Total ${money(total)}. Entra a ver cuánto te toca.` };
      break;
    case 'paid':
      if (!who) return [];
      only = who;
      msg = {
        title: '✅ Pago recibido',
        body: `${actor ? first(actor.name) : 'El encargado'} marcó que ya pagaste ${money(sum(row) + share)}. ¡Gracias!`,
      };
      break;
    default:
      return [];
  }
  const targets = only ? [only] : [...people.keys()];
  return targets
    .map(pid => {
      const p = people.get(pid);
      if (!p || p.status === 'inactivo') return null;
      if (!only && actor && pid === actor.id) return null;
      let m = { ...base, ...msg };
      if (b.event === 'ordered') {
        const r = withFood.find(x => x.pid === pid);
        if (r && pid !== o.payer)
          m = {
            ...m,
            body: `Te toca ${money(sum(r) + share)}${o.payer && people.get(o.payer) ? ' · dáselo a ' + first(people.get(o.payer).name) : ''}. Total ${money(total)}.`,
          };
      }
      return { personId: pid, email: p.email, msg: m };
    })
    .filter(Boolean);
}

/* ---------- Recordatorios diarios (cron) ---------- */
// Cultos de Philly de un día: los guardados y los que se repiten (como occurrences() de index.html).
function svcsOn(date, services, recurring) {
  const real = services.filter(s => s.date === date && !s.cancelled);
  const ids = new Set(services.filter(s => s.date === date).map(s => s.id));
  const last = new Date(addDays(date, 7) + 'T12:00:00Z').getUTCMonth() !== new Date(date + 'T12:00:00Z').getUTCMonth();
  const virt = recurring
    .filter(r => r.active !== false && Number(r.weekday) === dow(date) && (r.freq === 'last' ? last : !(r.skipLast && last)))
    .map(r => ({ id: 'r-' + r.id + '-' + date, title: r.title, date, time: r.time, recurringId: r.id, assignments: [] }))
    .filter(s => !ids.has(s.id));
  return [...real, ...virt];
}
// “¿Llegaste al culto?”: a las 6 p. m. pregunta por los cultos de hoy que ya pasaron (antes de las 5:30)
// y por los de ayer en la noche. Solo a quien todavía no lo marcó.
function attendance(space, cultos, people, marks) {
  const today = todayIn(),
    yest = addDays(today, -1),
    late = t => String(t || '') > '17:30';
  const out = [];
  for (const c of cultos) {
    const ask = (c.date === today && !late(c.time)) || (c.date === yest && late(c.time));
    if (!ask) continue;
    for (const p of people) {
      if (!active(p) || marks.has(c.id + '~' + p.id)) continue;
      out.push({
        personId: p.id,
        email: p.email,
        msg: {
          title: `🙏 ¿Llegaste al culto${c.date === today ? ' de hoy' : ' de anoche'}?`,
          body: `${c.title || 'Culto'}${c.time ? ' (' + ampm(c.time) + ')' : ''}. Márcalo en Arca: si llegaste a servir o a escuchar.`,
          url: link(space, 'turno'),
          route: 'turno',
          tag: 'asis-' + c.id,
        },
      });
    }
  }
  return out;
}
// Fondo de la cena de servidores 2027 (como CU_FUND de cuentas.js): $1 al mes de enero a diciembre 2027 ($12).
const FUND = { id: 'cena2027', total: 12, monthly: 1, start: '2027-01-01' }; // la cena es en diciembre; en dic 2026 no se recoge
function fundReminders(people, cuentas) {
  const today = todayIn(),
    day = today.slice(8);
  if (today < FUND.start || (day !== '01' && day !== '15')) return [];
  const y = Number(today.slice(0, 4)) - Number(FUND.start.slice(0, 4)),
    m = Number(today.slice(5, 7)) - Number(FUND.start.slice(5, 7));
  const due = Math.min(FUND.total, (y * 12 + m + 1) * FUND.monthly);
  const paid = new Map();
  for (const x of cuentas)
    if (x.kind === 'mov' && x.type === 'in' && x.fund === FUND.id && x.pid)
      paid.set(x.pid, (paid.get(x.pid) || 0) + (Number(x.amount) || 0));
  const out = [];
  for (const p of people) {
    if (!active(p)) continue;
    const got = Math.round((paid.get(p.id) || 0) * 100) / 100,
      left = Math.max(0, FUND.total - got),
      behind = Math.max(0, due - got);
    if (left <= 0 || behind <= 0) continue;
    out.push({
      personId: p.id,
      email: p.email,
      msg: {
        title: day === '01' ? '💵 Este mes toca tu dólar del fondo' : '💵 Recuerda tu dólar del fondo',
        body: `Cena de servidores 2027: te faltan ${money(left)}${behind > FUND.monthly ? ` (vas atrasado ${money(behind)})` : ''}. Entrégalo a quien lleva las cuentas.`,
        url: '/#turno',
        route: 'turno',
        tag: 'fondo-' + today.slice(0, 7),
      },
    });
  }
  return out;
}

async function dailyPhilly(sb) {
  const space = 'philly',
    today = todayIn(),
    tomorrow = addDays(today, 1);
  const [people, services, recurring, tasks, asis, cuentas] = await Promise.all(
    ['people', 'services', 'recurring', 'tasks', 'asistencia', 'cuentas'].map(c => records(sb, space, c)),
  );
  const P = new Map(people.map(p => [p.id, p]));
  const recById = new Map(recurring.map(r => [r.id, r]));
  const rem = [];
  for (const s of svcsOn(tomorrow, services, recurring)) {
    if (s.grupo) continue; // los números de la vigilia van juntos en un solo aviso (grupoReminders)
    const byPerson = new Map();
    for (const a of lineupOf(s, recById)) {
      const p = a.personId && P.get(a.personId);
      if (!p || p.always || p.status === 'inactivo' || a.status === 'declinado') continue;
      const cur = byPerson.get(a.personId) || { pos: [], pend: false };
      if (a.position) cur.pos.push(a.position);
      cur.pend = cur.pend || a.status !== 'confirmado';
      byPerson.set(a.personId, cur);
    }
    for (const [pid, x] of byPerson)
      rem.push({
        personId: pid,
        email: P.get(pid).email,
        msg: {
          title: `⏰ Mañana sirves: ${s.title || 'Servicio'}`,
          body: `${[...new Set(x.pos)].join(', ') || 'Servir'}${s.time ? ' · ' + ampm(s.time) : ''}${x.pend ? ' · aún no confirmas' : ''}`,
          url: '/#turno',
          route: 'turno',
          tag: 'rem-' + s.id,
        },
      });
  }
  for (const t of tasks.filter(t => t.due === tomorrow && t.status !== 'done')) {
    const ass = [...new Set([...(Array.isArray(t.assigneeIds) ? t.assigneeIds : []), t.assigneeId].filter(Boolean))];
    for (const pid of ass)
      if (P.get(pid))
        rem.push({
          personId: pid,
          email: P.get(pid).email,
          msg: { title: '📌 Tu tarea vence mañana', body: t.title || 'Tarea', url: '/#tareas', route: 'tareas', tag: 'due-' + t.id },
        });
  }
  rem.push(...grupoReminders(services, tomorrow, P, 'manana'));
  const cultos = oneByGroup([...svcsOn(today, services, recurring), ...svcsOn(addDays(today, -1), services, recurring)]);
  const marks = new Set(asis.map(r => r.id));
  return { recordatorios: rem, asistencia: attendance(space, cultos, people, marks), fondo: fundReminders(people, cuentas) };
}

// Eventos con varios números (la vigilia: un servicio por número con el mismo `grupo`).
// Un solo aviso por persona con todos sus números, el día antes (6 p. m.) y el mismo día (en la mañana).
const shortTitle = s => String(s.title || '').replace(/^.*? · /, '');
function grupoReminders(services, date, P, when) {
  const groups = new Map();
  for (const s of services.filter(s => s.grupo && s.date === date && !s.cancelled))
    (groups.get(s.grupo) || groups.set(s.grupo, []).get(s.grupo)).push(s);
  const out = [];
  for (const [g, list] of groups) {
    list.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const name = String(list[0].title || 'Evento').split(' · ')[0];
    const mine = new Map();
    for (const s of list)
      for (const a of s.assignments || []) {
        const p = a.personId && P.get(a.personId);
        if (!p || p.status === 'inactivo' || a.status === 'declinado') continue;
        (mine.get(p.id) || mine.set(p.id, []).get(p.id)).push(`${shortTitle(s)} (${ampm(s.time)})`);
      }
    for (const [pid, nums] of mine)
      out.push({
        personId: pid,
        email: P.get(pid).email,
        msg: {
          title: when === 'hoy' ? `🕯️ Hoy es la ${name.toLowerCase()}` : `⏰ Mañana: ${name}`,
          body: `Tocas en ${[...new Set(nums)].join(', ')}. ${when === 'hoy' ? 'Desde las 5:30 p. m. Arca te muestra cuánto falta.' : 'Revisa tus canciones en Arca.'}`,
          url: '/#vigilia',
          route: 'vigilia',
          tag: g + '-' + when,
        },
      });
  }
  return out;
}
// Para “¿Llegaste al culto?”: los números de un mismo evento cuentan como uno (id = grupo, como asistencia.js).
function oneByGroup(cultos) {
  const seen = new Set();
  return cultos
    .slice()
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
    .filter(c => !c.grupo || (!seen.has(c.grupo) && seen.add(c.grupo)))
    .map(c => (c.grupo ? { ...c, id: c.grupo, title: String(c.title || 'Culto').split(' · ')[0] } : c));
}
// En la mañana (segundo cron): solo el aviso del día de un evento con varios números.
async function morning(sb, res) {
  const today = todayIn(),
    services = await records(sb, 'philly', 'services');
  if (!services.some(s => s.grupo && s.date === today && !s.cancelled)) return res.json({ ok: true, date: today, morning: 0 });
  const P = new Map((await records(sb, 'philly', 'people')).map(p => [p.id, p]));
  const targets = grupoReminders(services, today, P, 'hoy');
  const sent = targets.length ? await deliver(targets, 'recordatorios', await allSubs()) : 0;
  return res.json({ ok: true, date: today, morning: targets.length, sent });
}

async function dailyJev(sb) {
  const space = 'jev',
    today = todayIn(),
    tomorrow = addDays(today, 1);
  const [people, acts, tasks, bdays, asis] = await Promise.all(
    ['people', 'jevacts', 'tasks', 'jevbdays', 'asistencia'].map(c => records(sb, space, c)),
  );
  const P = new Map(people.map(p => [p.id, p]));
  const rem = [];
  // Mañana: a quien va, sirve o lleva algo.
  for (const a of acts.filter(a => a.date === tomorrow)) {
    const who = new Map();
    const add = (pid, k, v) => {
      if (!P.get(pid) || !active(P.get(pid))) return;
      const c = who.get(pid) || { pos: [], gear: [], going: false };
      if (k === 'going') c.going = true;
      else c[k].push(v);
      who.set(pid, c);
    };
    for (const pid of a.going || []) add(pid, 'going');
    for (const x of a.assignments || []) if (x.personId && x.status !== 'declinado') add(x.personId, 'pos', x.position || 'Servir');
    for (const pid of a.crew || []) add(pid, 'going');
    for (const it of gearOf(a)) if (it.who && !it.done) add(it.who, 'gear', it.name + (Number(it.qty) > 1 ? ' ×' + it.qty : ''));
    for (const [pid, x] of who)
      rem.push({
        personId: pid,
        email: P.get(pid).email,
        msg: {
          title: `⏰ Mañana: ${a.title || 'Actividad'}`,
          body: [
            a.time ? ampm(a.time) : '',
            a.place,
            x.pos.length ? 'sirves en ' + [...new Set(x.pos)].join(', ') : '',
            x.gear.length ? 'llevas ' + x.gear.join(', ') : '',
          ]
            .filter(Boolean)
            .join(' · '),
          url: link(space, 'turno'),
          route: 'turno',
          tag: 'jrem-' + a.id,
        },
      });
  }
  for (const t of tasks.filter(t => t.due === tomorrow && t.status !== 'done')) {
    const ass = [...new Set([...(Array.isArray(t.assigneeIds) ? t.assigneeIds : []), t.assigneeId].filter(Boolean))];
    for (const pid of ass)
      if (P.get(pid))
        rem.push({
          personId: pid,
          email: P.get(pid).email,
          msg: {
            title: '📌 Tu tarea vence mañana',
            body: t.title || 'Tarea',
            url: link(space, 'tareas'),
            route: 'tareas',
            tag: 'due-' + t.id,
          },
        });
  }
  // Cumpleaños de hoy (personas del equipo y cumpleañeros que no son usuarios).
  const md = today.slice(5),
    mdOf = b => {
      const m = /^(\d{4}-)?(\d{2})-(\d{2})$/.exec(String(b || ''));
      return m ? m[2] + '-' + m[3] : '';
    };
  const cumple = [
    ...people.filter(p => active(p) && mdOf(p.birth) === md).map(p => ({ pid: p.id, name: p.name })),
    ...bdays
      .filter(b => mdOf(b.md || b.birth) === md && !people.some(p => active(p) && mdOf(p.birth) === md && norm(p.name) === norm(b.name)))
      .map(b => ({ pid: '', name: b.name })),
  ];
  for (const c of cumple)
    for (const p of people.filter(active)) {
      const me = c.pid && p.id === c.pid;
      rem.push({
        personId: p.id,
        email: p.email,
        msg: me
          ? {
              title: `🎉 ¡Feliz cumpleaños, ${first(c.name)}!`,
              body: 'Todo JEV+ celebra contigo hoy. ¡Dios te bendiga!',
              url: link(space, 'cumples'),
              route: 'cumples',
              tag: 'bday-' + md,
            }
          : {
              title: `🎂 Hoy cumple ${c.name}`,
              body: 'Mándale un saludo. 🎉',
              url: link(space, 'cumples'),
              route: 'cumples',
              tag: 'bday-' + md + '-' + norm(c.name).slice(0, 20),
            },
      });
    }
  const cultos = acts.filter(a => (a.kind || 'culto') === 'culto' && (a.date === today || a.date === addDays(today, -1)));
  const marks = new Set(asis.map(r => r.id));
  return { recordatorios: rem, asistencia: attendance(space, cultos, people, marks) };
}

async function daily(sb, res) {
  const out = {},
    subs = await allSubs();
  for (const [space, fn] of [
    ['philly', dailyPhilly],
    ['jev', dailyJev],
  ]) {
    try {
      const groups = await fn(sb);
      out[space] = {};
      for (const [cat, list] of Object.entries(groups)) {
        const targets = list.map(t => dress(space, t));
        out[space][cat] = { targets: targets.length, sent: targets.length ? await deliver(targets, cat, subs) : 0 };
      }
    } catch (e) {
      console.error('daily', space, e);
      out[space] = { error: e.message || 'error' };
    }
  }
  return res.json({ ok: true, date: todayIn(), ...out });
}

export default async function handler(req, res) {
  try {
    const sb = supabaseAdmin();
    if (req.method === 'GET') {
      const secret = String(process.env.CRON_SECRET || '').trim();
      if (!secret || req.headers.authorization !== 'Bearer ' + secret) return res.status(401).json({ error: 'unauthorized' });
      if (String((req.query || {}).run || '') === 'dia') return await morning(sb, res);
      return await daily(sb, res);
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: 'not_authenticated', message: 'Inicia sesión en Arca primero.' });
    const b = req.body || {};
    const space = b.space === 'jev' ? 'jev' : 'philly';
    const email = lower(user.email);

    if (b.kind === 'test') {
      // Con espera: así da tiempo de salir de Arca (el iPhone no muestra avisos de la app que tienes abierta).
      const wait = Math.min(15, Math.max(0, Number(b.delay) || 0));
      if (wait) await new Promise(r => setTimeout(r, wait * 1000));
      const subs = await allSubs(),
        errors = [];
      const mine = subs.filter(s => s.email === email || (b.from && s.personId === String(b.from)));
      const here = b.endpoint ? mine.some(s => s.sub.endpoint === b.endpoint) : null;
      const sent = await deliver(
        [
          {
            email,
            personId: String(b.from || ''),
            msg: { title: '🔔 ¡Funciona!', body: 'Así te van a llegar los avisos de Arca.', url: '/#turno', route: 'turno' },
          },
        ],
        null,
        subs,
        errors,
      );
      return res.json({ ok: true, sent, devices: mine.length, here, errors });
    }

    if (!(await spacesOfEmail(sb, email)).includes(space))
      return res.status(403).json({ error: 'no_access', message: 'No perteneces a ese grupo.' });
    const list = await records(sb, space, 'people');
    const people = new Map(list.map(p => [p.id, p]));
    // Quién lo hizo: la persona vinculada a esta cuenta; si no hay, el nombre que eligió en Tú.
    const actor =
      list.find(p => p.auth_user_id === user.id) ||
      list.find(p => email && lower(p.email) === email) ||
      (b.from && people.get(String(b.from))) ||
      null;

    let targets = [],
      cat = '';
    if (b.kind === 'assigned') {
      cat = 'asignaciones';
      targets = await assigned(sb, space, b, people, actor);
    } else if (b.kind === 'comida') {
      cat = 'comida';
      targets = await comida(sb, space, b, people, actor);
    } else if (b.kind === 'jev' && space === 'jev') {
      cat = b.event === 'newact' ? 'actividades' : 'asignaciones';
      targets = await jev(sb, space, b, people, actor);
    } else return res.status(400).json({ error: 'bad_kind' });
    // Nunca te avisa de lo que tú mismo hiciste (salvo un pago que otro marcó por ti).
    if (b.event !== 'paid') targets = targets.filter(t => !(actor && t.personId === actor.id) && !(t.email && lower(t.email) === email));
    targets = targets.map(t => dress(space, t));
    const sent = targets.length ? await deliver(targets, cat) : 0;
    res.json({ ok: true, targets: targets.length, sent });
  } catch (e) {
    console.error(e);
    res
      .status(500)
      .json({
        error: 'push_failed',
        message: /VAPID/.test(e.message || '') ? 'Los avisos aún no están configurados en Vercel.' : 'No se pudo mandar el aviso.',
      });
  }
}
