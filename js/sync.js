// Sincronizar dispositivos (Ajustes → Sincronizar mis dispositivos). Es opcional.
// - El panel sigue guardando en este navegador, como siempre. Aquí se compara lo guardado con lo último que se sincronizó,
//   y de ahí salen los cambios y los borrados que hay que enviar.
// - Todo se cifra aquí antes de salir, con la clave de sincronización de cada persona. La base de datos solo ve texto ilegible.
// - Si dos dispositivos cambian el mismo dato, no se pisa ninguno: se guarda como «conflicto» y se pregunta.
window.SYNC = (function () {
  const N = (window.PANEL && PANEL.nube) || {};
  const APP = 'panel';
  const fallo = (motivo) => Object.assign(new Error(motivo), { motivo });
  const esObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

  // ── Lo que guarda este navegador para sincronizar ────────────────────
  // Con «panel2sync:» y no «panel2:»: ni «Empezar de cero» ni las copias de seguridad lo tocan.
  const caja = {
    leer(k) { try { return JSON.parse(localStorage.getItem('panel2sync:' + k)); } catch (e) { return null; } },
    poner(k, v) { localStorage.setItem('panel2sync:' + k, JSON.stringify(v)); },
    quitar(k) { localStorage.removeItem('panel2sync:' + k); },
  };

  // ── De lo guardado a registros sueltos, y al revés ───────────────────
  // El tema y la vista del calendario son de cada dispositivo: no están aquí.
  const SUELTOS = ['ajustes', 'sinEjemplos', 'nota', 'orden'];
  const MAPAS = ['secciones', 'nombres', 'calElegidos', 'vence'];
  const LISTAS = ['tiposVence', 'venceLista', 'habitosLista', 'personas', 'objetivosLista', 'huchasLista', 'suscripcionesLista', 'garaje'];
  const CLAVES = [...SUELTOS, ...MAPAS, ...LISTAS, 'gastos', 'habitos'];

  // Si algo guardado no se entiende, falla: tomarlo por vacío borraría esos datos en los demás dispositivos
  function leerLocal(k) {
    const t = localStorage.getItem('panel2:' + k);
    if (t === null) return undefined;
    try { const v = JSON.parse(t); return v === null ? undefined : v; } catch (e) { throw fallo('datos-danados'); }
  }

  function descomponer(leer = leerLocal) {
    const r = new Map();
    SUELTOS.forEach((k) => { const v = leer(k); if (v !== undefined) r.set(k, v); });
    MAPAS.forEach((k) => Object.entries(leer(k) || {}).forEach(([id, v]) => r.set(`${k}/${id}`, v)));
    LISTAS.forEach((k) => {
      const v = leer(k) || {}, editados = { ...v.editados };
      (v.nuevos || []).forEach((x) => { r.set(`${k}/n/${x.id}`, { ...x, ...editados[x.id] }); delete editados[x.id]; });
      Object.entries(editados).forEach(([id, x]) => r.set(`${k}/e/${id}`, x));
      (v.borrados || []).forEach((id) => r.set(`${k}/b/${id}`, true));
    });
    (leer('gastos') || []).forEach((g) => r.set(`gastos/${g.id}`, g));
    // Los hábitos, por meses: un registro por día serían miles
    Object.entries(leer('habitos') || {}).forEach(([id, dias]) => Object.entries(dias).forEach(([f, v]) => {
      const clave = `habitos/${id}/${f.slice(0, 7)}`;
      if (!r.has(clave)) r.set(clave, {});
      r.get(clave)[f] = v;
    }));
    return r;
  }

  function componer(r, leer = leerLocal) {
    const s = {};
    const de = (prefijo) => [...r].filter(([id]) => id.startsWith(prefijo)).map(([id, v]) => [id.slice(prefijo.length), v]);
    // Lo que ya estaba conserva su orden; lo que llega va detrás
    const enOrden = (nuevos, antes) => {
      const sitio = new Map((antes || []).map((x, i) => [x.id, i])), lugar = (x) => (sitio.has(x.id) ? sitio.get(x.id) : Infinity);
      return nuevos.sort((a, b) => (lugar(a) === lugar(b) ? (a.id < b.id ? -1 : 1) : lugar(a) - lugar(b)));
    };
    SUELTOS.forEach((k) => { if (r.has(k)) s[k] = r.get(k); });
    MAPAS.forEach((k) => { const x = de(k + '/'); if (x.length) s[k] = Object.fromEntries(x); });
    LISTAS.forEach((k) => {
      const nuevos = de(k + '/n/').map(([, v]) => v), editados = de(k + '/e/'), borrados = de(k + '/b/').map(([id]) => id);
      if (nuevos.length || editados.length || borrados.length) s[k] = { editados: Object.fromEntries(editados), borrados, nuevos: enOrden(nuevos, (leer(k) || {}).nuevos) };
    });
    const gastos = de('gastos/').map(([, v]) => v);
    if (gastos.length) s.gastos = enOrden(gastos, leer('gastos'));
    de('habitos/').forEach(([resto, dias]) => { const id = resto.slice(0, resto.lastIndexOf('/')); s.habitos = s.habitos || {}; s.habitos[id] = { ...s.habitos[id], ...dias }; });
    return s;
  }

  // ── Comparar y juntar ────────────────────────────────────────────────
  const texto = (v) => (v === undefined ? '' : JSON.stringify(v, (k, x) => (esObjeto(x) ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x)));
  const igual = (a, b) => texto(a) === texto(b);
  // Junta dos versiones si cambian campos distintos. Devuelve null si chocan.
  function fusionar(base, mio, suyo) {
    if (!esObjeto(mio) || !esObjeto(suyo)) return null;
    const b = esObjeto(base) ? base : {}, junto = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(mio), ...Object.keys(suyo)])) {
      let v;
      if (igual(mio[k], suyo[k]) || igual(suyo[k], b[k])) v = mio[k];
      else if (igual(mio[k], b[k])) v = suyo[k];
      else return null;
      if (v !== undefined) junto[k] = v;
    }
    return junto;
  }

  // ── Cifrado ──────────────────────────────────────────────────────────
  // La clave son 26 letras y números al azar (130 bits), sin las que se confunden (I, L, O, U).
  const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const crearClave = () => [...crypto.getRandomValues(new Uint8Array(26))].map((b) => LETRAS[b & 31]).join('');
  const limpiarClave = (t) => String(t).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const enseñarClave = (c) => c.match(/.{1,5}/g).join('-');
  const bytes = (t) => new TextEncoder().encode(t);
  const aB64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  const deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

  async function cifrador(clave, usuario) {
    const semilla = await crypto.subtle.importKey('raw', bytes(clave), 'HKDF', false, ['deriveKey']);
    const derivar = (uso, tipo, usos) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: bytes(usuario), info: bytes('panel-de-vida ' + uso) }, semilla, tipo, false, usos);
    const kDatos = await derivar('datos', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']);
    const kNombres = await derivar('nombres', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']);
    // El nombre del registro diría si es un hábito o un vencimiento: se guarda solo su huella
    const nombre = async (app, id) => [...new Uint8Array(await crypto.subtle.sign('HMAC', kNombres, bytes(app + '|' + id)))].slice(0, 20).map((b) => b.toString(16).padStart(2, '0')).join('');
    return {
      nombre,
      async cerrar(app, id, valor) {
        const fila = await nombre(app, id), iv = crypto.getRandomValues(new Uint8Array(12));
        let t = JSON.stringify(valor === undefined ? { i: id, x: 1 } : { i: id, v: valor });
        const largo = bytes(t).length; t += ' '.repeat((128 - largo % 128) % 128); // el tamaño exacto también daría pistas
        const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(app + '|' + fila) }, kDatos, bytes(t)));
        const todo = new Uint8Array(12 + c.length); todo.set(iv); todo.set(c, 12);
        return { id: fila, contenido: aB64(todo) };
      },
      async abrir(app, fila) {
        try {
          const u = deB64(fila.contenido);
          const j = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: bytes(app + '|' + fila.id) }, kDatos, u.subarray(12))));
          return { id: j.i, valor: j.x ? undefined : j.v };
        } catch (e) { throw fallo('clave-mala'); }
      },
    };
  }

  // ── Hablar con Supabase ──────────────────────────────────────────────
  async function pedir(ruta, cuerpo, permiso) {
    let r;
    const ctl = new AbortController(), reloj = setTimeout(() => ctl.abort(), 20000);
    try {
      r = await fetch(N.url + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: N.clave, ...(permiso ? { Authorization: 'Bearer ' + permiso } : {}) }, body: JSON.stringify(cuerpo || {}), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal });
      const t = await r.text();
      if (r.ok) return t ? JSON.parse(t) : null;
    } catch (e) { throw fallo('sin-conexion'); } finally { clearTimeout(reloj); }
    if (r.status === 401 || r.status === 403) throw fallo('sin-sesion');
    if (r.status === 400 && ruta.startsWith('/auth/')) throw fallo('sin-sesion');
    throw fallo(r.status === 507 || r.status === 413 ? 'lleno' : 'servidor');
  }
  const guardarSesion = (j) => caja.poner('sesion', { acceso: j.access_token, refresco: j.refresh_token, caduca: Date.now() + Number(j.expires_in || 3600) * 1000, usuario: j.user.id, correo: j.user.email || '' });
  // Dos pestañas no pueden renovar el permiso a la vez: la segunda se quedaría fuera
  const enFila = (nombre, f) => (navigator.locks ? navigator.locks.request('panel2sync-' + nombre, f) : f());
  const permiso = () => enFila('sesion', async () => {
    const s = caja.leer('sesion');
    if (!s) throw fallo('sin-sesion');
    if (s.caduca > Date.now() + 60e3) return s.acceso;
    guardarSesion(await pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresco }));
    return caja.leer('sesion').acceso;
  });
  const llamar = async (funcion, datos) => pedir('/rest/v1/rpc/' + funcion, datos, await permiso());

  // ── Entrar con Google ────────────────────────────────────────────────
  const b64url = (u) => aB64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const casa = () => location.origin + location.pathname.replace(/index\.html$/, '');
  async function entrar() {
    const secreto = b64url(crypto.getRandomValues(new Uint8Array(32)));
    caja.poner('entrada', { secreto, busqueda: location.search, hora: Date.now() });
    const reto = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(secreto))));
    location.assign(N.url + '/auth/v1/authorize?' + new URLSearchParams({ provider: 'google', redirect_to: casa(), code_challenge: reto, code_challenge_method: 's256', prompt: 'select_account' }));
  }
  // Al volver de Google la dirección trae un código. Se quita enseguida, antes de que el panel lea la dirección.
  const vuelta = (() => {
    const e = caja.leer('entrada'), q = new URLSearchParams(location.search);
    if (!e || !(q.has('code') || q.has('error'))) return null;
    caja.quitar('entrada');
    history.replaceState(null, '', location.pathname + (e.busqueda || ''));
    return Date.now() - e.hora < 15 * 6e4 && q.has('code') ? { codigo: q.get('code'), secreto: e.secreto } : { mal: true };
  })();
  async function terminarEntrada() {
    if (vuelta.mal) throw fallo('no-entro');
    const j = await pedir('/auth/v1/token?grant_type=pkce', { auth_code: vuelta.codigo, code_verifier: vuelta.secreto });
    const e = caja.leer('estado');
    if (e && e.usuario !== j.user.id) { caja.quitar('estado'); caja.quitar('clave'); } // otra persona: no se mezcla con lo anterior
    guardarSesion(j);
  }

  // ── La clave de sincronización ───────────────────────────────────────
  // En la nube hay un registro de prueba: si la clave lo abre, es la buena.
  const comprobador = async () => (await llamar('leer_registros', { p_app: 'comun', p_desde: 0, p_limite: 1 }))[0] || null;
  async function estrenarClave(clave) {
    const u = caja.leer('sesion').usuario, c = await cifrador(clave, u);
    const [r] = await llamar('guardar_registros', { p_app: 'comun', p_cambios: [{ ...await c.cerrar('comun', 'comprobador', true), version: 0 }] });
    // Otro dispositivo la ha creado justo antes
    if (!r.ok || (await comprobador()).id !== r.id) throw fallo('ya-hay-clave');
    caja.poner('clave', clave); nuevoEstado(u);
  }
  // Comprueba la clave escrita. No empieza a sincronizar hasta «usarClave».
  async function probarClave(escrita) {
    const clave = limpiarClave(escrita), u = caja.leer('sesion').usuario;
    if (clave.length !== 26) throw fallo('clave-corta');
    const fila = await comprobador();
    if (!fila) throw fallo('no-hay-clave');
    await (await cifrador(clave, u)).abrir('comun', fila);
    return clave;
  }
  function usarClave(clave) {
    const u = caja.leer('sesion').usuario;
    caja.poner('clave', clave);
    if ((caja.leer('estado') || {}).usuario !== u) nuevoEstado(u);
  }
  // «base» es cada registro tal como se sincronizó por última vez: { id: { v: versión, d: dato } }. Sin «d», está borrado.
  const nuevoEstado = (usuario) => caja.poner('estado', { usuario, desde: 0, base: {}, conflictos: {} });

  // ── Sincronizar ──────────────────────────────────────────────────────
  // «puedoCambiar» dice si se puede recargar el panel ahora (si no estás escribiendo). «validar» mira lo que llega antes de guardarlo.
  let puedoCambiar = () => true, validar = () => true, recargar = () => location.reload(), cerrado = false;

  // Pone en el panel lo que ha llegado y lo recarga. Sin pausas en medio: así no se cuela un cambio a medio guardar.
  function aplicar(registros, estado) {
    const s = componer(registros);
    if (!Object.entries(s).every(([k, v]) => validar(k, v))) throw fallo('datos-danados');
    const antes = CLAVES.map((k) => localStorage.getItem('panel2:' + k));
    try {
      CLAVES.forEach((k) => { if (s[k] === undefined) localStorage.removeItem('panel2:' + k); else localStorage.setItem('panel2:' + k, JSON.stringify(s[k])); });
      caja.poner('estado', estado);
    } catch (e) {
      CLAVES.forEach((k) => localStorage.removeItem('panel2:' + k));
      CLAVES.forEach((k, i) => { if (antes[i] !== null) localStorage.setItem('panel2:' + k, antes[i]); });
      throw fallo('sin-sitio');
    }
    cerrado = true;
    recargar();
  }

  // Compara lo que llega con lo de aquí. No guarda nada.
  function recibir(llegan, e, local) {
    let cambia = false;
    llegan.forEach(({ id, valor, version }) => {
      const b = e.base[id];
      if (b && b.v >= version) return;
      const mio = local.get(id), antes = b ? b.d : undefined;
      const hecho = (final) => {
        e.base[id] = valor === undefined ? { v: version } : { v: version, d: valor };
        delete e.conflictos[id];
        if (igual(final, mio)) return;
        if (final === undefined) local.delete(id); else local.set(id, final);
        cambia = true;
      };
      if (igual(mio, valor) || igual(mio, antes)) hecho(valor);
      else if (b && igual(valor, antes)) hecho(mio);
      else {
        const junto = fusionar(antes, mio, valor);
        if (junto) hecho(junto); else e.conflictos[id] = valor === undefined ? { v: version } : { v: version, d: valor };
      }
    });
    return cambia;
  }
  const pendientes = (e, local) => [...new Set([...local.keys(), ...Object.keys(e.base)])].filter((id) => !e.conflictos[id] && !igual(local.get(id), (e.base[id] || {}).d));

  let c = null, cDe = '';
  async function vuelta1(forzar) {
    const clave = caja.leer('clave'), usuario = caja.leer('estado').usuario;
    if (cDe !== clave + usuario) { c = await cifrador(clave, usuario); cDe = clave + usuario; }
    // 1. Lo que han cambiado los demás
    for (let mas = true; mas;) {
      const filas = await llamar('leer_registros', { p_app: APP, p_desde: caja.leer('estado').desde, p_limite: 500 });
      mas = filas.length === 500;
      if (!filas.length) break;
      const llegan = await Promise.all(filas.map(async (f) => ({ ...await c.abrir(APP, f), version: f.version })));
      const e = caja.leer('estado'), local = descomponer();
      if (!e || e.usuario !== usuario) return 'fuera';
      const cambia = recibir(llegan, e, local);
      e.desde = filas[filas.length - 1].serie;
      if (cambia) {
        if (!forzar && !puedoCambiar()) return 'esperando';
        aplicar(local, e);
        return 'recarga';
      }
      caja.poner('estado', e);
    }
    // 2. Lo que ha cambiado aquí
    for (let vez = 0; vez < 300; vez++) {
      const e = caja.leer('estado'), local = descomponer();
      if (!e || e.usuario !== usuario) return 'fuera';
      // Un conflicto deja de serlo si aquí se ha acabado poniendo lo mismo
      Object.entries(e.conflictos).forEach(([id, x]) => { if (igual(local.get(id), x.d)) { e.base[id] = x; delete e.conflictos[id]; caja.poner('estado', e); } });
      const ids = pendientes(e, local).slice(0, 100);
      if (!ids.length) return 'bien';
      const envio = await Promise.all(ids.map(async (id) => ({ ...await c.cerrar(APP, id, local.get(id)), version: (e.base[id] || { v: 0 }).v })));
      const r = await llamar('guardar_registros', { p_app: APP, p_cambios: envio });
      const e2 = caja.leer('estado');
      if (!e2 || e2.usuario !== usuario) return 'fuera';
      ids.forEach((id, i) => { if (r[i].ok) e2.base[id] = local.has(id) ? { v: r[i].version, d: local.get(id) } : { v: r[i].version }; });
      caja.poner('estado', e2);
      if (r.some((x) => !x.ok)) return 'otra'; // otro dispositivo se ha adelantado: hay que leer primero lo suyo
    }
    return 'otra';
  }

  let situacion = { estado: 'parado' };
  const oyentes = [];
  const decir = (s) => { situacion = s; oyentes.forEach((f) => f(s)); };
  const activo = () => !!(caja.leer('sesion') && caja.leer('clave') && caja.leer('estado'));
  let enMarcha = null;
  function sincronizar(forzar = false) {
    if (!activo() || cerrado) return Promise.resolve();
    if (enMarcha) return forzar ? enMarcha.then(() => sincronizar(true)) : enMarcha;
    enMarcha = enFila('datos', async () => {
      try {
        let r = 'otra';
        for (let i = 0; i < 4 && r === 'otra'; i++) r = await vuelta1(forzar);
        decir({ estado: r === 'otra' ? 'esperando' : r, hora: Date.now() });
      } catch (e) {
        if (!e.motivo && e.name !== 'QuotaExceededError') console.error('Sincronizar:', e);
        decir({ estado: 'fallo', motivo: e.motivo || (e.name === 'QuotaExceededError' ? 'sin-sitio' : 'servidor') });
      }
    }).finally(() => { enMarcha = null; });
    return enMarcha;
  }

  // ── Conflictos ───────────────────────────────────────────────────────
  function conflictos() {
    const e = caja.leer('estado');
    if (!e || !Object.keys(e.conflictos).length) return [];
    const local = descomponer();
    return Object.entries(e.conflictos).map(([id, x]) => ({ id, mio: local.get(id), suyo: x.d }));
  }
  // «valor» es lo elegido (undefined = borrado). La base pasa a ser lo del otro, así que lo elegido se envía si es distinto.
  function resolver(id, valor) {
    const e = caja.leer('estado'), local = descomponer(), x = e.conflictos[id];
    if (!x) return;
    const mio = local.get(id);
    e.base[id] = x; delete e.conflictos[id];
    if (igual(valor, mio)) { caja.poner('estado', e); return; }
    if (valor === undefined) local.delete(id); else local.set(id, valor);
    aplicar(local, e);
  }

  // ── Unir y separar este dispositivo ──────────────────────────────────
  const hayEnNube = async () => (await llamar('leer_registros', { p_app: APP, p_desde: 0, p_limite: 1 })).length > 0;
  const hayAqui = () => descomponer().size > 0;
  // Este dispositivo se queda con lo de la nube: se vacía sin que cuente como borrado
  function vaciarAqui() { CLAVES.forEach((k) => localStorage.removeItem('panel2:' + k)); cerrado = true; }
  function salir() {
    const s = caja.leer('sesion');
    ['sesion', 'clave', 'estado', 'entrada'].forEach((k) => caja.quitar(k));
    if (s) pedir('/auth/v1/logout?scope=local', {}, s.acceso).catch(() => {});
    decir({ estado: 'parado' });
  }
  async function borrarNube() { await llamar('borrar_mi_cuenta', {}); ['sesion', 'clave', 'estado', 'entrada'].forEach((k) => caja.quitar(k)); decir({ estado: 'parado' }); }

  return {
    disponible: () => /^https?:\/\//.test(N.url || '') && !!N.clave && (location.protocol === 'https:' || location.hostname === 'localhost') && !!(window.crypto && crypto.subtle),
    CLAVES, descomponer, componer, fusionar, igual, crearClave, enseñarClave, cifrador, recibir, pendientes,
    activo, sincronizar, conflictos, resolver, entrar, vuelve: !!vuelta, terminarEntrada, comprobador, estrenarClave, probarClave, usarClave, hayEnNube, hayAqui, vaciarAqui, salir, borrarNube,
    sesion: () => caja.leer('sesion'), clave: () => caja.leer('clave'),
    cuantos: () => { try { const e = caja.leer('estado'); return e ? pendientes(e, descomponer()).length : 0; } catch (e) { return 0; } },
    situacion: () => situacion, alCambiar: (f) => oyentes.push(f), cerrado: () => cerrado,
    preparar: (o) => { puedoCambiar = o.puedoCambiar; validar = o.validar; recargar = o.recargar; },
  };
})();
