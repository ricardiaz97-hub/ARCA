/* Corre DENTRO del navegador de pruebas en lugar de la librería de Supabase: guarda todo en memoria. */
export function supabaseFalso({ registros, miembros, correo }) {
  const db = { arca_records: structuredClone(registros), arca_members: structuredClone(miembros) };
  window.__db = db;
  window.__escrituras = [];
  const llaves = { arca_records: ['space', 'collection', 'id'], arca_members: ['space', 'email'] };
  class Consulta {
    constructor(t) {
      this.t = t;
      this.f = [];
      this.op = 'select';
    }
    select() {
      return this;
    }
    eq(k, v) {
      this.f.push([k, v]);
      return this;
    }
    maybeSingle() {
      this.uno = true;
      return this;
    }
    upsert(f) {
      this.op = 'upsert';
      this.filas = [].concat(f);
      return this;
    }
    delete() {
      this.op = 'delete';
      return this;
    }
    correr() {
      const L = db[this.t],
        ok = r => this.f.every(([k, v]) => r[k] === v);
      if (this.op === 'upsert') {
        for (const n of this.filas) {
          const i = L.findIndex(r => llaves[this.t].every(k => r[k] === n[k]));
          if (i >= 0) L[i] = structuredClone(n);
          else L.push(structuredClone(n));
        }
        window.__escrituras.push(['upsert', this.t, structuredClone(this.filas)]);
        return { data: null, error: null };
      }
      if (this.op === 'delete') {
        db[this.t] = L.filter(r => !ok(r));
        window.__escrituras.push(['delete', this.t, this.f]);
        return { data: null, error: null };
      }
      const d = structuredClone(L.filter(ok));
      return { data: this.uno ? d[0] || null : d, error: null };
    }
    then(a, b) {
      return Promise.resolve(this.correr()).then(a, b);
    }
  }
  const canal = () => {
    const c = {
      on: () => c,
      subscribe: f => {
        setTimeout(() => f && f('SUBSCRIBED'), 0);
        return c;
      },
      unsubscribe() {},
    };
    return c;
  };
  const session = correo ? { access_token: 'x', user: { id: 'u-' + correo, email: correo, user_metadata: {} } } : null;
  window.supabase = {
    createClient: () => ({
      from: t => new Consulta(t),
      rpc: async () => ({ data: false, error: null }),
      channel: canal,
      removeChannel() {},
      realtime: { setAuth() {} },
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange() {
          return { data: { subscription: { unsubscribe() {} } } };
        },
        signOut: async () => ({}),
        updateUser: async () => ({ data: {}, error: null }),
        signInWithPassword: async () => ({ data: {}, error: { message: 'Invalid login credentials' } }),
        signUp: async () => ({ data: {}, error: { message: 'x' } }),
      },
    }),
  };
}
