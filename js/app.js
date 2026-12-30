// Panel de vida 2.0: pinta cada tarjeta y responde a los clics.
(function () {
  const P = window.PANEL;
  const G = window.GRAFICOS;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ── Opciones de la dirección (para grabar o probar) ──────────────────
  // ?hora=11:40 → el panel cree que es esa hora · ?tiempo=ejemplo → no consulta el tiempo
  const params = new URLSearchParams(location.search);
  const AHORA = (() => {
    const d = new Date();
    const h = params.get('hora');
    if (h && /^\d{1,2}:\d{2}$/.test(h)) { const [hh, mm] = h.split(':').map(Number); d.setHours(hh, mm, 0, 0); }
    return d;
  })();
  const HOY = new Date(AHORA); HOY.setHours(0, 0, 0, 0);

  // ── Guardar en el navegador ──────────────────────────────────────────
  const NUBE = window.SYNC;
  let abrirNube = () => {}; // al abrir Ajustes
  let hayCambios = () => {}; // avisa a la sincronización, si está encendida (prepararNube)
  const almacen = {
    leer(k, def) { try { const v = localStorage.getItem('panel2:' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
    // Si la sincronización acaba de cambiar los datos y el panel se está recargando, lo que hay en pantalla ya es viejo: no se guarda
    guardar(k, v) { if (NUBE.cerrado()) return; try { localStorage.setItem('panel2:' + k, JSON.stringify(v)); } catch (e) {} hayCambios(); },
    borrar(k) { if (NUBE.cerrado()) return; try { localStorage.removeItem('panel2:' + k); } catch (e) {} hayCambios(); },
    // Borra lo marcado y apuntado. Los ajustes y la personalización se conservan.
    borrarTodo() { const conservar = ['ajustes', 'secciones', 'nombres', 'orden', 'sinEjemplos', 'tema', 'google', 'calElegidos', 'tiposVence'].map((k) => 'panel2:' + k); try { Object.keys(localStorage).filter((k) => k.startsWith('panel2:') && !conservar.includes(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) {} },
  };

  // La agenda leída de Google Calendar en este navegador sustituye a la de ejemplo y a datos/mi-calendario.js
  const esAgenda = (g) => !!g && Array.isArray(g.calendarios) && Array.isArray(g.eventos);
  const CAL_DE_PARTIDA = P.calendario;
  const deGoogle = almacen.leer('google', null);
  // Qué calendarios de Google se ven: { resumen: true o false }, solo los que se han tocado en Ajustes
  const calElegidos = () => { const v = almacen.leer('calElegidos', {}); return v && typeof v === 'object' ? v : {}; };
  // Quita de una agenda los calendarios apagados, con sus eventos
  const soloElegidos = (agenda) => {
    const si = calElegidos(), fuera = (Array.isArray(agenda.disponibles) ? agenda.disponibles : []).filter((c) => si[c.clave] === false).map((c) => c.id);
    return { ...agenda, calendarios: agenda.calendarios.filter((c) => !fuera.includes(c.id)), eventos: agenda.eventos.filter((e) => !fuera.includes(e.calendario)) };
  };
  if (esAgenda(deGoogle)) P.calendario = soloElegidos(deGoogle);

  // «Eliminar los datos de ejemplo» (Ajustes): vacía solo las partes que siguen siendo las de ejemplo.
  // Lo tuyo no cambia: ni datos/, ni lo que has añadido o editado en el panel.
  const SIN_EJEMPLOS = almacen.leer('sinEjemplos', false) === true;
  if (SIN_EJEMPLOS) {
    const E = P.ejemplo || {};
    const editados = (clave) => Object.keys((almacen.leer(clave, null) || {}).editados || {});
    const vaciar = (clave, vacio) => { if (P[clave] === E[clave]) P[clave] = vacio; };
    const misHabitos = editados('habitosLista'), misPersonas = editados('personas'), misVence = editados('venceLista');
    vaciar('persona', { ...P.persona, nombre: '', foco: '' }); // la ciudad se queda, para el tiempo
    vaciar('vence', E.vence.filter((v) => misVence.includes(v.id))); vaciar('suscripciones', E.suscripciones.filter((x) => editados('suscripcionesLista').includes(x.id))); vaciar('ahorro', E.ahorro.filter((a) => editados('huchasLista').includes(a.id))); vaciar('objetivos', E.objetivos.filter((o) => editados('objetivosLista').includes(o.id)));
    vaciar('salud', { sueno: [], peso: [] });
    vaciar('dinero', { presupuesto: 0, categorias: E.dinero.categorias.map((c) => ({ ...c, presupuesto: 0 })), gastos: [], mesPasadoHastaHoy: 0 });
    vaciar('habitos', E.habitos.filter((h) => misHabitos.includes(h.id)).map((h) => ({ ...h, dias: {} })));
    vaciar('gente', E.gente.filter((p) => misPersonas.includes(p.id)));
    if (CAL_DE_PARTIDA.fuente === 'ejemplo') CAL_DE_PARTIDA.eventos = [];
  }
  const sinDatos = (que) => `<div class="vacio-tarjeta"><p>Aún no hay datos. Dile a Claude: «pon ${que}».</p></div>`;

  // Lo que pones en Ajustes manda sobre los datos de ejemplo y sobre datos/mis-datos.js
  Object.assign(P.persona, almacen.leer('ajustes', {}));

  // ── Formatos en español ──────────────────────────────────────────────
  const nf0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
  const nf2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
  const eur = (n, dec = false) => (dec ? nf2.format(n) : nf0.format(Math.round(n))) + ' €';
  const num = (n) => nf0.format(n);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const DIAS_C = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const desdeIso = (s) => { const [a, m, d] = s.slice(0, 10).split('-').map(Number); const f = new Date(a, m - 1, d); if (s.length > 10) { const [hh, mm] = s.slice(11, 16).split(':').map(Number); f.setHours(hh, mm); } return f; };
  const masDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const diasEntre = (a, b) => Math.round((desdeIso(iso(b)) - desdeIso(iso(a))) / 864e5);
  const hm = (d) => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const fechaCorta = (d) => d.getDate() + ' ' + MESES_C[d.getMonth()];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const duracion = (min) => { const h = Math.floor(min / 60); const m = Math.round(min % 60); return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`; };
  const cuando = (n) => n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 1 && n < 7 ? 'el ' + DIAS[masDias(HOY, n).getDay()] : n > 0 ? 'en ' + n + ' días' : 'hace ' + -n + ' días';
  const colorVar = (c) => (c && c.startsWith('#') ? c : `var(--${c || 'acento'})`);
  const semanaIso = (d) => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - n); const a = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - a) / 864e5 + 1) / 7); };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ── Iconos (trazo de 24×24) ──────────────────────────────────────────
  const I = {
    hoy: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    calendario: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    vence: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>',
    dinero: '<rect x="2.5" y="6" width="19" height="13" rx="3"/><path d="M2.5 10h19M16.5 14.5h2"/>',
    suscripciones: '<path d="M4 7h16M4 12h16M4 17h10"/><circle cx="18.5" cy="17" r="2.5"/>',
    habitos: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.6 2.5L16 9.5"/>',
    salud: '<path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7.3 4.5 4.5 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>',
    objetivos: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    gente: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    ahorro: '<path d="M5 11a7 6 0 0 1 13.5-1.5H20v4h-1.7A7 6 0 0 1 15 17v2.5h-3V18h-2v1.5H7V17A6 6 0 0 1 5 11Z"/><path d="M15 10h.01"/>',
    datos: '<path d="M4 19V5M4 19h16"/><path d="m7.5 14.5 3.5-4 3 2.5 5-6"/>',
    nota: '<path d="M15.5 4.5 19.5 8.5 9 19H5v-4L15.5 4.5Z"/>',
    sol: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    nube: '<path d="M7 18.5h10a4.5 4.5 0 0 0 .4-9A6 6 0 0 0 6 9.8a4.4 4.4 0 0 0 1 8.7Z"/>',
    solnube: '<path d="M8.5 4.2v1.3M3.7 9H2.4M4.8 5.3l.9.9M12.3 6.2l.9-.9"/><path d="M5.6 11.7A3.6 3.6 0 0 1 11.5 8"/><path d="M9 19.5h8.5a3.8 3.8 0 0 0 .3-7.6 5 5 0 0 0-9.6 1.2A3.2 3.2 0 0 0 9 19.5Z"/>',
    lluvia: '<path d="M7 15.5h10a4.5 4.5 0 0 0 .4-9A6 6 0 0 0 6 6.8a4.4 4.4 0 0 0 1 8.7Z"/><path d="m8 18-1 2.5M12.5 18l-1 2.5M17 18l-1 2.5"/>',
    nieve: '<path d="M7 15.5h10a4.5 4.5 0 0 0 .4-9A6 6 0 0 0 6 6.8a4.4 4.4 0 0 0 1 8.7Z"/><path d="M8 19h.01M12 20.5h.01M16 19h.01"/>',
    tormenta: '<path d="M7 15.5h10a4.5 4.5 0 0 0 .4-9A6 6 0 0 0 6 6.8a4.4 4.4 0 0 0 1 8.7Z"/><path d="m12.5 15-2 3.5h3l-2 3.5"/>',
    niebla: '<path d="M4 9h16M3 13h18M5 17h14"/>',
    paraguas: '<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9Z"/><path d="M12 12v6.5a2 2 0 0 1-4 0"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    aviso: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4M12 17h.01"/>',
    regalo: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8Zm0 0s1.5-4.5 4-3.5S15 8 12 8Z"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    llama: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.3-5.4 3.6-7.8.4 1.6 1.2 2.6 2.4 3.2C11.8 7 13 4.6 15 3c.3 3.4 3.5 5.6 3.5 10.6 0 4.3-2.6 7.4-6.5 7.4Z"/>',
    luna: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    pasos: '<path d="M8.5 3.5c1.5 0 2.5 1.6 2.5 4s-.9 4.5-2.5 4.5S6 10 6 7.5s1-4 2.5-4ZM15.5 9c1.5 0 2.5 1.6 2.5 4s-.9 4.5-2.5 4.5S13 15.5 13 13s1-4 2.5-4ZM6.5 14.5h4M13.5 20h4"/>',
    libro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>',
    gota: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"/>',
    pesa: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
    telefono: '<path d="M5 3.5h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.6 6.6l1.4-2.3 4.5 1.8V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2Z"/>',
    coche: '<path d="M5 16.5h14M5.5 16.5V12l2-5h9l2 5v4.5M3.5 11.5h17"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
    casa: '<path d="M4 10.5 12 4l8 6.5V20H4v-9.5Z"/><path d="M10 20v-5.5h4V20"/>',
    papeles: '<path d="M7 3h7l4 4v14H7V3Z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    etiqueta: '<path d="M3.5 12.5v-9h9l8 8-9 9-8-8Z"/><circle cx="8" cy="8" r="1.4"/>',
    anterior: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    siguiente: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    bajada: '<path d="M7 7l10 10M17 9v8H9"/>',
    subida: '<path d="M7 17 17 7M9 7h8v8"/>',
    tema: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    temaClaro: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
    ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    garaje: '<path d="M3 20V9.5L12 4l9 5.5V20"/><path d="M7 20v-8h10v8M7 16h10"/>',
    lapiz: '<path d="M15.5 4.5 19.5 8.5 9 19H5v-4L15.5 4.5Z"/>',
    subir: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    bajar: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    asa: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="2.8"/>',
    personalizar: '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
    google: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M9 14.5h6M12 11.5v6"/>',
  };
  const ico = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  // id = el de la sección. Si le has puesto otro nombre en el modo personalización, se usa ese.
  const cabecera = (id, titulo, extra = '', cola = '') => `<header class="t-cabeza"><h2>${ico(id)}<span>${estado.nombres[id] ? esc(estado.nombres[id]) : titulo}${cola}</span></h2>${extra}</header>`;
  const chip = (txt, cls = '') => `<span class="chip ${cls}">${txt}</span>`;

  // ── Estado guardado ──────────────────────────────────────────────────
  const estado = {
    habitos: almacen.leer('habitos', {}), // { idHabito: { fecha: 1|0 } } cambios sobre los datos de ejemplo
    vence: almacen.leer('vence', {}), // { id: true }
    gastos: almacen.leer('gastos', []),
    nota: almacen.leer('nota', ''),
    vistaCal: almacen.leer('vistaCal', 'semana'),
    secciones: almacen.leer('secciones', {}) || {}, // { id: false } las apagadas
    nombres: almacen.leer('nombres', {}) || {}, // { id: 'nombre puesto por ti' }
    orden: almacen.leer('orden', []) || [], // ids en el orden elegido
  };
  const activa = (id) => estado.secciones[id] !== false;

  // ── Listas que se pueden editar ──────────────────────────────────────
  // En el navegador solo se guardan los cambios sobre los datos de partida:
  // { editados: { id: {…} }, borrados: [id], nuevos: [{…}] }. El id nunca cambia: así no se pierde el historial.
  function listaEditable(clave, base) {
    const leido = almacen.leer(clave, null) || {};
    const c = {
      editados: leido.editados && typeof leido.editados === 'object' ? leido.editados : {},
      borrados: Array.isArray(leido.borrados) ? leido.borrados : [],
      nuevos: Array.isArray(leido.nuevos) ? leido.nuevos.filter((x) => x && x.id) : [],
    };
    const guardar = () => almacen.guardar(clave, c);
    return {
      todos: () => [...base, ...c.nuevos].filter((x) => !c.borrados.includes(x.id)).map((x) => ({ ...x, ...c.editados[x.id] })),
      anadir(datos) { c.nuevos.push({ ...datos, id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }); guardar(); },
      editar(id, datos) { c.editados[id] = { ...c.editados[id], ...datos }; guardar(); },
      borrar(id) {
        const i = c.nuevos.findIndex((x) => x.id === id);
        if (i >= 0) c.nuevos.splice(i, 1); else if (!c.borrados.includes(id)) c.borrados.push(id);
        delete c.editados[id]; guardar();
      },
      recuperar(id) { c.borrados = c.borrados.filter((x) => x !== id); delete c.editados[id]; guardar(); },
    };
  }
  const COLORES = { verde: 'Verde', ambar: 'Ámbar', violeta: 'Violeta', cian: 'Cian', coral: 'Coral', rosa: 'Rosa', azul: 'Azul' };
  const opcion = (tipo, nombre, valor, texto, dentro) => `<label class="opcion" title="${texto}"><input type="${tipo}" name="${nombre}" value="${valor}" aria-label="${texto}"><span>${dentro}</span></label>`;
  const HABITOS = listaEditable('habitosLista', P.habitos || []);

  // Personas y cumpleaños. De los registros antiguos solo se leen el nombre y la fecha de cumpleaños: el resto se ignora.
  const sinAcentos = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const leerCumple = (s) => { const m = /^(?:\d{4}-)?(\d{2})-(\d{2})$/.exec(String(s || '')); return m && m[1] >= '01' && m[1] <= '12' && m[2] >= '01' && Number(m[2]) <= new Date(2024, Number(m[1]), 0).getDate() ? `${m[1]}-${m[2]}` : null; };
  const leerAnio = (s) => { const n = Number(s); return Number.isInteger(n) && n >= 1900 && n <= HOY.getFullYear() ? n : null; };
  const PERSONAS = listaEditable('personas', (P.gente || []).filter((p) => p && p.nombre).map((p) => ({
    id: p.id || sinAcentos(p.nombre), nombre: String(p.nombre), color: p.color || 'rosa', cumple: leerCumple(p.cumple),
    anio: leerAnio(p.anio) || (/^\d{4}-/.test(p.cumple || '') ? leerAnio(p.cumple.slice(0, 4)) : null),
  })));
  // El 29 de febrero se celebra el 28 los años que no son bisiestos
  const cumpleEn = (p, anio) => { const [m, d] = p.cumple.split('-').map(Number); return new Date(anio, m - 1, Math.min(d, new Date(anio, m, 0).getDate())); };
  const proximoCumple = (p) => { let a = HOY.getFullYear(); if (cumpleEn(p, a) < HOY) a++; return { fecha: cumpleEn(p, a), edad: p.anio ? a - p.anio : null }; };

  const VENCE = listaEditable('venceLista', (P.vence || []).filter((v) => v && v.id && v.fecha));

  // Objetivos, huchas y suscripciones. Si los de datos/mis-datos.js no traen id, se usa el nombre.
  const conId = (lista) => {
    const vistos = {};
    return (lista || []).filter((x) => x && x.nombre).map((x) => {
      const base = x.id || sinAcentos(x.nombre); vistos[base] = (vistos[base] || 0) + 1;
      return { ...x, id: vistos[base] > 1 ? `${base}-${vistos[base]}` : base };
    });
  };
  const OBJETIVOS = listaEditable('objetivosLista', conId(P.objetivos));
  const HUCHAS = listaEditable('huchasLista', conId(P.ahorro));
  const GARAJE = listaEditable('garaje', conId((P.garaje || []).map((v) => ({ nombre: [v.marca, v.modelo].filter(Boolean).join(' '), ...v }))));
  const SUSCRIPCIONES = listaEditable('suscripcionesLista', conId(P.suscripciones));

  // Números escritos a la española: 1.284,50 · 1284,5 · 1284.5
  const cifra = (n) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' }).format(n);
  const leerNumero = (s) => {
    let t = String(s).replace(/[\s€]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 100) / 100 : NaN;
  };

  const conectarLista = (el, abrir) => {
    $('[data-nuevo]', el).addEventListener('click', () => abrir());
    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => abrir(b.dataset.editar)));
  };
  // Ventana para añadir, editar o borrar en una lista. «leer» devuelve los datos ya revisados, o el aviso de lo que falta.
  function ventana(nombre, lista, v) {
    const m = $('#modal-' + nombre), form = $('#form-' + nombre), error = $(`#${nombre}-error`), borrar = $(`#${nombre}-borrar`);
    let abierto = null; // id del que se edita, o null si es nuevo
    $('[data-colores]', form).innerHTML = Object.entries(COLORES).map(([k, t]) => opcion('radio', 'color', k, t, `<i class="muestra" style="--c:var(--${k})"></i>`)).join('');
    $(`#${nombre}-cancelar`).addEventListener('click', () => m.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, String(x).trim()]));
      const datos = v.leer(d, lista.todos().find((y) => y.id === abierto));
      if (typeof datos === 'string') { error.textContent = datos; return; }
      if (d.color) datos.color = d.color; // sin elegir, se queda el que tenía
      if (abierto) lista.editar(abierto, datos); else lista.anadir(datos);
      m.close(); v.pintar(); avisar(abierto ? v.guardado : v.anadido);
      if (!abierto && v.despues) v.despues(lista.todos().at(-1).id);
    });
    borrar.addEventListener('click', async () => {
      const x = lista.todos().find((y) => y.id === abierto);
      if (!x || !await confirmar(v.borrar, `Se borrará «${x.nombre}». No se puede deshacer.`, 'Borrar')) return;
      if (v.alBorrar) v.alBorrar(x);
      lista.borrar(x.id); m.close(); v.pintar(); avisar(v.borrado);
    });
    return (id = null) => {
      const x = lista.todos().find((y) => y.id === id);
      abierto = x ? x.id : null;
      form.reset(); error.textContent = '';
      $(`#${nombre}-titulo`).textContent = x ? v.editar : v.nuevo;
      borrar.hidden = !x;
      const datos = x ? v.alAbrir(x) : { color: Object.keys(COLORES)[lista.todos().length % Object.keys(COLORES).length], ...v.alNacer() };
      [...form.elements].forEach((c) => { if (!c.name) return; if (c.type === 'radio') c.checked = c.value === datos.color; else if (datos[c.name] !== undefined && datos[c.name] !== null) c.value = datos[c.name]; });
      if (v.alMostrar) v.alMostrar();
      abrirVentana(m, !!x);
    };
  }

  // Abre una ventana de datos. En pantallas táctiles, al editar no salta el teclado hasta que se toca un campo.
  function abrirVentana(m, editando) {
    const titulo = m.querySelector('h3'); // la ventana activa lo primero que admite el foco
    if (editando && matchMedia('(pointer: coarse)').matches) titulo.tabIndex = -1; else titulo.removeAttribute('tabindex');
    m.showModal();
    m.scrollTop = 0;
  }

  // Con el teclado del móvil abierto, las ventanas se quedan en el hueco que deja libre.
  // Android encoge la página él solo (interactive-widget, en index.html); el iPhone no, y aquí se mide.
  function prepararTeclado() {
    const vv = window.visualViewport, raiz = document.documentElement, alturas = {};
    if (!vv) return;
    let antes = false;
    const medir = () => {
      if (Math.abs(vv.scale - 1) > .01) return; // con zoom, las medidas no dicen nada del teclado
      const total = alturas[innerWidth] = Math.max(alturas[innerWidth] || 0, innerHeight);
      const abierto = total - vv.height > 150 && !!document.activeElement && document.activeElement.matches('input, textarea, select');
      const tapado = Math.max(0, innerHeight - vv.height - vv.offsetTop);
      raiz.classList.toggle('con-teclado', abierto);
      if (abierto && innerHeight - vv.height > 50) {
        raiz.style.setProperty('--hueco-arriba', `${vv.offsetTop}px`);
        raiz.style.setProperty('--hueco-abajo', `${tapado}px`);
        raiz.style.setProperty('--hueco-alto', `${vv.height}px`);
      } else ['arriba', 'abajo', 'alto'].forEach((x) => raiz.style.removeProperty(`--hueco-${x}`));
      if (abierto && !antes && document.activeElement.closest('.modal')) document.activeElement.scrollIntoView({ block: 'nearest' });
      antes = abierto;
    };
    vv.addEventListener('resize', medir);
    vv.addEventListener('scroll', medir);
    medir();
  }

  // Pregunta antes de borrar. Devuelve true solo si se acepta.
  function confirmar(titulo, texto, boton) {
    const m = $('#modal-confirmar');
    $('#confirmar-titulo').textContent = titulo;
    $('#confirmar-texto').textContent = texto;
    $('#confirmar-si').textContent = boton;
    return new Promise((listo) => {
      let vale = false;
      $('#confirmar-si').onclick = () => { vale = true; m.close(); };
      $('#confirmar-no').onclick = () => m.close();
      m.onclose = () => listo(vale);
      m.showModal();
    });
  }

  // ── Agenda ───────────────────────────────────────────────────────────
  let CAL = P.calendario;
  const nombreCal = () => ({ google: 'Google Calendar', outlook: 'Outlook', ical: 'Tu calendario' }[CAL.fuente] || 'Google Calendar');
  const conGoogle = () => CAL !== CAL_DE_PARTIDA; // conectado desde Ajustes
  const colorCal = (id) => colorVar((CAL.calendarios.find((c) => c.id === id) || {}).color);
  let delCalendario = [];
  const nombreCumple = (t) => String(t).replace(/^cumple(años)?\s+(de\s+)?/i, '').trim() || String(t);
  // Cumpleaños del calendario que no están ya en «Gente que importa»
  const cumplesDelCalendario = () => {
    const ya = new Set((activa('gente') ? PERSONAS.todos() : []).filter((p) => p.cumple).map((p) => sinAcentos(p.nombre) + p.cumple));
    return delCalendario.filter((e) => e.calendario === 'cumples' && !ya.has(sinAcentos(nombreCumple(e.titulo)) + iso(e.ini).slice(5)));
  };
  // La agenda que se pinta: el calendario más los cumpleaños de «Gente que importa»
  let eventos = [], deHoy = [];
  function montarEventos() {
    delCalendario = CAL.eventos.map((e) => ({ ...e, ini: desdeIso(e.inicio), fin: e.fin ? desdeIso(e.fin) : null }));
    const a = HOY.getFullYear();
    const deGente = (activa('gente') ? PERSONAS.todos() : []).filter((p) => p.cumple).flatMap((p) => [a - 1, a, a + 1].map((x) => ({ titulo: 'Cumple de ' + p.nombre, calendario: 'cumples', ini: cumpleEn(p, x), fin: null, todoElDia: true })));
    eventos = [...delCalendario.filter((e) => e.calendario !== 'cumples'), ...cumplesDelCalendario(), ...deGente].sort((x, y) => x.ini - y.ini);
    deHoy = eventosDe(HOY).filter((e) => !e.todoElDia);
  }
  const eventosDe = (d) => eventos.filter((e) => iso(e.ini) === iso(d));
  montarEventos();

  // ── Tiempo (Open-Meteo, sin clave). Solo sale a internet la ciudad. ──
  const TIEMPO_EJEMPLO = {
    actual: { temp: 14, codigo: 3 },
    max: 16, min: 8,
    horas: [ { h: 12, temp: 15, codigo: 2, lluvia: 5 }, { h: 15, temp: 16, codigo: 3, lluvia: 20 }, { h: 18, temp: 13, codigo: 61, lluvia: 70 }, { h: 21, temp: 10, codigo: 61, lluvia: 60 } ],
    dias: [[61, 14, 9, 80], [3, 15, 8, 20], [2, 16, 7, 5], [0, 17, 6, 0], [80, 13, 8, 65]].map(([codigo, max, min, lluvia], i) => ({ fecha: iso(masDias(HOY, i + 1)), codigo, max, min, lluvia })),
    lluviaDesde: 18,
    ejemplo: true,
  };
  const textoTiempo = (c) => c === 0 ? 'Despejado' : c <= 2 ? 'Algo de nubes' : c === 3 ? 'Nublado' : c <= 48 ? 'Niebla' : c <= 57 ? 'Llovizna' : c <= 67 ? 'Lluvia' : c <= 77 ? 'Nieve' : c <= 82 ? 'Chubascos' : 'Tormenta';
  const iconoTiempo = (c) => c === 0 ? 'sol' : c <= 2 ? 'solnube' : c === 3 ? 'nube' : c <= 48 ? 'niebla' : c <= 67 ? 'lluvia' : c <= 77 ? 'nieve' : c <= 82 ? 'lluvia' : 'tormenta';

  // De la respuesta de Open-Meteo a lo que se pinta. Se guarda entera para poder contar las horas desde la que sea en cada momento.
  function entenderTiempo(j) {
    const hAhora = AHORA.getHours();
    // Las próximas horas, de tres en tres. De noche siguen en el día de mañana (las posiciones 24 en adelante)
    const horas = [1, 4, 7, 10].map((k) => hAhora + k).map((i) => ({ h: i % 24, temp: Math.round(j.hourly.temperature_2m[i]), codigo: j.hourly.weather_code[i], lluvia: j.hourly.precipitation_probability[i] ?? 0 }));
    const dias = j.daily.time.slice(1).map((fecha, i) => ({ fecha, codigo: j.daily.weather_code[i + 1], max: Math.round(j.daily.temperature_2m_max[i + 1]), min: Math.round(j.daily.temperature_2m_min[i + 1]), lluvia: j.daily.precipitation_probability_max[i + 1] ?? 0 }));
    let lluviaDesde = null;
    for (let h = hAhora; h <= 23; h++) if (j.hourly.precipitation_probability[h] >= 50) { lluviaDesde = h; break; }
    return { actual: { temp: Math.round(j.current.temperature_2m), codigo: j.current.weather_code }, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), horas, dias, lluviaDesde, respuesta: j };
  }

  async function cargarTiempo() {
    if (params.get('tiempo') === 'ejemplo') return TIEMPO_EJEMPLO;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${P.persona.lat}&longitude=${P.persona.lon}&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid')}&forecast_days=6`;
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 3500);
      const r = await fetch(u, { signal: ctl.signal });
      return entenderTiempo(await r.json());
    } catch (e) {
      return TIEMPO_EJEMPLO;
    }
  }

  // ── ¿Hay una versión nueva? ──────────────────────────────────────────
  // Solo lee el número publicado en GitHub: no envía datos ni ejecuta lo que descarga. Si falla, no dice nada.
  const URL_VERSION = 'https://raw.githubusercontent.com/Zagio92/PanelDia/main/js/version.js';
  const esMayor = (a, b) => {
    const x = a.split('.').map(Number); const y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  };
  const EN_LA_WEB = location.protocol === 'https:' || location.hostname === 'localhost';
  const ESPERA_VERSION = 10 * 6e4; // GitHub guarda los archivos publicados unos 10 minutos
  const URL_APK = 'https://github.com/Zagio92/PanelDia/raw/apk/PanelDeVida.apk';
  // Enseña el aviso de arriba. «accion» es el botón o el enlace, si lo lleva.
  function avisarVersion(texto, accion) {
    const el = $('#version-nueva'), span = document.createElement('span');
    span.textContent = texto;
    el.replaceChildren(span, ...(accion ? [accion] : []));
    el.hidden = false;
  }
  // La app de Android abre el panel con ?apk=su número. Solo se avisa si esta versión del panel necesita una app más nueva.
  function appAntigua() {
    const n = params.get('apk') || '';
    return /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(n) && esMayor(P.apk, n);
  }
  async function comprobarVersion() {
    if (appAntigua()) {
      const a = document.createElement('a');
      a.className = 'boton boton-fuerte'; a.href = URL_APK; a.textContent = 'Descargar';
      avisarVersion('Hay una app nueva. Descárgala e instálala encima: tus datos se conservan.', a);
      return;
    }
    const ctl = new AbortController(); const reloj = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(URL_VERSION, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
      if (!r.ok) return;
      const m = (await r.text()).match(/^PANEL\.version = '(\d{1,4}\.\d{1,4}\.\d{1,4})';\s*$/m);
      if (!m || !esMayor(m[1], P.version)) return;
      if (!EN_LA_WEB) { avisarVersion(`Hay una versión nueva (${m[1]}). Dile a Claude: «actualiza la versión»`); return; }
      const pedida = almacen.leer('versionPedida', null) || {};
      if (pedida.version === m[1] && Date.now() - pedida.hora < ESPERA_VERSION) { avisarVersion(`La versión ${m[1]} tardará unos minutos en llegar.`); return; }
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'boton boton-fuerte'; b.textContent = 'Actualizar';
      b.addEventListener('click', () => { almacen.guardar('versionPedida', { version: m[1], hora: Date.now() }); location.reload(); });
      avisarVersion(`Hay una versión nueva (${m[1]}).`, b);
    } catch (e) { /* sin conexión: no pasa nada */ } finally { clearTimeout(reloj); }
  }

  // ── Menú lateral ─────────────────────────────────────────────────────
  function pintarUsuario() {
    $('#usuario-nombre').textContent = P.persona.nombre || 'Pon tu nombre';
    $('#avatar').textContent = (P.persona.nombre || '?').charAt(0).toUpperCase();
  }
  pintarUsuario();
  // Todas las secciones del panel, en el orden en que se ven: id, nombre e icono
  const SECCIONES = [
    ['hoy', 'Hoy', 'hoy'], ['calendario', 'Calendario', 'calendario'], ['vence', 'Lo que vence', 'vence'], ['dinero', 'Dinero', 'dinero'],
    ['habitos', 'Hábitos', 'habitos'], ['salud', 'Salud', 'salud'], ['garaje', 'Garaje', 'garaje'], ['suscripciones', 'Suscripciones', 'suscripciones'], ['objetivos', 'Objetivos', 'objetivos'],
    ['gente', 'Gente que importa', 'gente'], ['ahorro', 'Huchas', 'ahorro'], ['datos', 'Tus datos', 'datos'], ['nota', 'Notas', 'nota'],
  ];
  // En el orden elegido y con los nombres elegidos. Las que no están en la lista guardada van al final.
  const seccionesOrdenadas = () => {
    const puesto = (id) => { const i = estado.orden.indexOf(id); return i < 0 ? 100 + SECCIONES.findIndex((s) => s[0] === id) : i; };
    return [...SECCIONES].sort((a, b) => puesto(a[0]) - puesto(b[0])).map(([id, txt, ic]) => [id, estado.nombres[id] || txt, ic, txt]);
  };
  const seccionesActivas = () => seccionesOrdenadas().filter(([id]) => activa(id));

  // Ancho de cada tarjeta para que no queden huecos. En PC, 12 columnas; en tablet, 2.
  const ANCHO = { hoy: 12, calendario: 12, vence: 4, dinero: 8, habitos: 8, salud: 4, garaje: 4, suscripciones: 4, objetivos: 4, gente: 4, ahorro: 4, datos: 4, nota: 4 };
  function repartir(ids, buscar) {
    const filas = [];
    ids.forEach((id) => {
      const fila = filas[filas.length - 1];
      if (fila && fila.reduce((s, x) => s + ANCHO[x], 0) + ANCHO[id] <= 12) fila.push(id); else filas.push([id]);
    });
    // Una tarjeta pequeña que se queda sola se junta con la última de la fila de arriba
    const ultima = filas[filas.length - 1], previa = filas[filas.length - 2];
    if (previa && previa.length > 2 && ultima.length === 1 && ANCHO[ultima[0]] < 7) ultima.unshift(previa.pop());
    filas.forEach((fila) => {
      const total = fila.reduce((s, x) => s + ANCHO[x], 0);
      const anchos = fila.map((x) => Math.floor((ANCHO[x] * 12) / total));
      for (let falta = 12 - anchos.reduce((s, x) => s + x, 0), i = 0; falta > 0; falta--, i++) anchos[i % anchos.length]++;
      fila.forEach((id, i) => buscar(id).style.setProperty('--pc', anchos[i]));
    });
    for (let i = 0; i < ids.length; i++) {
      const media = (id) => id && ANCHO[id] < 7;
      const pareja = media(ids[i]) && media(ids[i + 1]);
      buscar(ids[i]).style.setProperty('--tab', pareja ? 1 : 2);
      if (pareja) buscar(ids[++i]).style.setProperty('--tab', 1);
    }
  }
  // Coloca las tarjetas como piezas: cada una mide lo que ocupa su contenido y la siguiente sube al sitio más alto que quede libre.
  // Así una lista larga no deja un hueco en la de al lado. En PC, 3 columnas; en tablet, 2; en el móvil van seguidas y no hace falta.
  function colocar() {
    const caja = $('#rejilla');
    if (caja.hidden || matchMedia('(max-width: 760px)').matches) return;
    const columnas = matchMedia('(max-width: 1320px)').matches ? 2 : 3, hueco = columnas === 2 ? 16 : 20;
    const ids = seccionesActivas().map(([id]) => id), piezas = ids.map((id) => ({ el: document.getElementById(id), ancho: Math.min(columnas, ANCHO[id] / 4), id }));
    // Tandas entre tarjetas de lado a lado. Si una tanda no llena la fila, se ensancha.
    const tandas = [];
    piezas.forEach((p) => { const t = tandas[tandas.length - 1]; if (p.ancho === columnas || !t || t[0].ancho === columnas) tandas.push([p]); else t.push(p); });
    tandas.forEach((t) => { for (let falta = columnas - t.reduce((s, p) => s + p.ancho, 0), i = 0; falta > 0; falta--, i++) t[i % t.length].ancho++; });
    const poner = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); };
    piezas.forEach((p) => { poner(p.el, '--ancho', String(p.ancho / columnas)); p.el.style.removeProperty('--alto'); });
    piezas.forEach((p) => { p.alto = p.el.offsetHeight; }); // todas a la vez, con su ancho ya puesto
    let suelo = 0;
    tandas.forEach((t) => {
      const alturas = Array(columnas).fill(suelo), ultima = [];
      t.forEach((p) => {
        let mejor = null;
        for (let c = 0; c + p.ancho <= columnas; c++) { const y = Math.max(...alturas.slice(c, c + p.ancho)); if (!mejor || y < mejor.y - 1) mejor = { c, y }; }
        poner(p.el, '--col', String(mejor.c / columnas)); poner(p.el, '--y', `${mejor.y}px`);
        for (let c = mejor.c; c < mejor.c + p.ancho; c++) { alturas[c] = mejor.y + p.alto + hueco; ultima[c] = p; }
      });
      suelo = Math.max(...alturas);
      // La última de cada columna baja hasta el final si le falta poco, o si es la de notas, donde ese sitio se aprovecha
      new Set(ultima).forEach((p) => {
        if (!p) return;
        const falta = suelo - Math.max(...alturas.filter((_, c) => ultima[c] === p));
        if (falta > 0 && (falta <= 40 || p.id === 'nota')) poner(p.el, '--alto', `${p.alto + falta}px`);
      });
    });
    poner(caja, '--total', `${suelo - hueco}px`);
  }
  // El menú lateral junta las secciones parecidas para que quepa entero. Un grupo con una sola sección encendida se ve como esa sección.
  const GRUPOS = [
    { id: 'economia', nombre: 'Economía', icono: 'dinero', de: ['dinero', 'suscripciones', 'ahorro'] },
    { id: 'bienestar', nombre: 'Bienestar', icono: 'salud', de: ['habitos', 'salud'] },
    { id: 'apuntes', nombre: 'Notas y datos', icono: 'nota', de: ['nota', 'datos'] },
  ];
  let grupoAbierto = null;
  function pintarLateralMenu(activas, enlace) {
    const vistos = new Set();
    $('#menu').innerHTML = activas.map((s) => {
      const g = GRUPOS.find((x) => x.de.includes(s[0])), suyas = g ? activas.filter(([id]) => g.de.includes(id)) : [];
      if (suyas.length < 2) return enlace(s);
      if (vistos.has(g.id)) return '';
      vistos.add(g.id);
      const abierto = grupoAbierto === g.id;
      return `<div class="menu-grupo"><button type="button" class="menu-boton" data-grupo="${g.id}" aria-expanded="${abierto}">${ico(g.icono)}<span>${g.nombre}</span>${ico('siguiente', 'menu-flecha')}</button>
        <div class="menu-sub" ${abierto ? '' : 'hidden'}>${suyas.map(enlace).join('')}</div></div>`;
    }).join('');
    $$('#menu [data-grupo]').forEach((b) => b.addEventListener('click', () => abrirGrupo(grupoAbierto === b.dataset.grupo ? null : b.dataset.grupo)));
  }
  function abrirGrupo(id) {
    grupoAbierto = id;
    $$('#menu [data-grupo]').forEach((b) => { const si = b.dataset.grupo === id; b.setAttribute('aria-expanded', si); b.nextElementSibling.hidden = !si; });
    verSiHayMas();
  }
  // Si aun así no cabe, el borde del menú se difumina para que se note que sigue
  function verSiHayMas() {
    const m = $('#menu');
    m.classList.toggle('hay-mas', m.scrollHeight - m.clientHeight - m.scrollTop > 4);
  }
  let seccionAbierta = 'hoy'; // la que se está viendo
  let vigia = null;
  // La que se elige en el menú sigue marcada hasta que se mueve la página a mano (al lado puede haber otra igual de a la vista)
  let elegida = false;
  ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { elegida = false; }, { passive: true }));
  function marcarAbierta(id) {
    seccionAbierta = id;
    const enBarra = $(`#barra-movil [data-seccion="${id}"]`);
    $$('#barra-movil button').forEach((b) => b.classList.toggle('activo', !enBarra && activa(id)));
    $$('[data-seccion]').forEach((a) => a.classList.toggle('activo', a.dataset.seccion === id));
    $$('#menu [data-grupo]').forEach((b) => b.classList.toggle('activo', GRUPOS.find((g) => g.id === b.dataset.grupo).de.includes(id)));
  }
  function irA(id) {
    if (!$('#personalizar').hidden) personalizar(false);
    const s = document.getElementById(id);
    if (!s) return;
    history.replaceState(null, '', '#' + id);
    s.scrollIntoView({ block: 'start' });
    elegida = true;
    marcarAbierta(id);
  }
  function pintarMenu() {
    const activas = seccionesActivas();
    // Barra de abajo en el móvil: las cuatro primeras y «Más», con todas
    const enlace = ([id, txt, ic]) => `<a href="#${id}" data-seccion="${id}">${ico(ic)}<span>${esc(txt)}</span></a>`;
    pintarLateralMenu(activas, enlace);
    $('#barra-movil').innerHTML = activas.slice(0, 4).map(enlace).join('') + `<button type="button" id="abrir-menu">${ico('menu')}<span>Más</span></button>`;
    $('#menu-hoja').innerHTML = activas.map(enlace).join('');
    $('#abrir-menu').addEventListener('click', () => $('#modal-menu').showModal());
    // Resalta la sección que estás viendo
    if (vigia) vigia.disconnect();
    vigia = new IntersectionObserver((ents) => { ents.forEach((en) => { if (en.isIntersecting && !elegida) marcarAbierta(en.target.id); }); }, { rootMargin: '-35% 0px -60% 0px' });
    activas.forEach(([id]) => vigia.observe(document.getElementById(id)));
    marcarAbierta(seccionAbierta);
    $$('a[data-seccion]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); $('#modal-menu').close(); if (!a.closest('.menu-sub')) abrirGrupo(null); irA(a.dataset.seccion); }));
    verSiHayMas();
  }
  // Enseña u oculta cada sección. Los datos no se tocan.
  function aplicarSecciones() {
    seccionesOrdenadas().forEach(([id]) => { const s = document.getElementById(id); s.hidden = !activa(id); $('#rejilla').append(s); });
    const activas = seccionesActivas();
    $('#nada').hidden = activas.length > 0;
    $('#pie').hidden = !activas.length;
    $('#rejilla').hidden = !activas.length;
    $('#sync').hidden = !activa('calendario');
    colocar();
    pintarMenu();
  }
  function cambiarSeccion(id, si) {
    const eraAbierta = seccionAbierta === id;
    if (si) delete estado.secciones[id]; else estado.secciones[id] = false;
    almacen.guardar('secciones', estado.secciones);
    aplicarSecciones();
    // Lo que se nombra en otras tarjetas también aparece o desaparece
    montarEventos(); pintarHoy(TIEMPO); pintarCalendario(); pintarVence(); pintarSalud(); pintarDatos();
    if (!$('#personalizar').hidden) personalizar(true);
    const primera = seccionesActivas()[0];
    if ($('#personalizar').hidden && primera && (!si && eraAbierta || !activa(seccionAbierta))) irA(primera[0]);
  }

  // ── Modo personalización: nombres y orden ────────────────────────────
  // Mientras está abierto se ven fichas en lugar de tarjetas, con el mismo reparto que tendrá el panel.
  function pintarFichas() {
    const activas = seccionesActivas();
    $('#fichas').innerHTML = activas.map(([id, txt, ic, original], i) => `<div class="ficha" data-ficha="${id}">
      <button type="button" class="ficha-asa" title="Arrastrar" aria-label="Arrastrar ${esc(txt)}" tabindex="-1">${ico('asa')}</button>${ico(ic)}
      <input value="${esc(txt)}" placeholder="${original}" maxlength="30" aria-label="Nombre de la sección ${original}" autocomplete="off">
      <div class="ficha-mover"><button type="button" data-paso="-1" aria-label="Subir ${esc(txt)}" ${i ? '' : 'disabled'}>${ico('subir')}</button><button type="button" data-paso="1" aria-label="Bajar ${esc(txt)}" ${i < activas.length - 1 ? '' : 'disabled'}>${ico('bajar')}</button></div></div>`).join('');
    repartir(activas.map(([id]) => id), (id) => $(`[data-ficha="${id}"]`));
  }
  // Pone una sección en el sitio de otra. Las apagadas conservan su lugar.
  function moverSeccion(id, destino) {
    const ids = seccionesOrdenadas().map((s) => s[0]);
    const de = ids.indexOf(id), a = ids.indexOf(destino);
    if (de < 0 || a < 0 || de === a) return;
    ids.splice(de, 1); ids.splice(a, 0, id);
    estado.orden = ids; almacen.guardar('orden', ids);
    pintarFichas();
  }
  function personalizar(si) {
    $('#personalizar').hidden = !si;
    $('#pie').hidden = si;
    if (si) { $('#rejilla').hidden = true; pintarFichas(); } else { pintarTodo(); aplicarSecciones(); }
    window.scrollTo({ top: 0, behavior: 'instant' });
    (si ? $('#personalizar-listo') : $('#abrir-personalizar')).focus({ preventScroll: true });
  }
  function prepararPersonalizar() {
    const caja = $('#fichas');
    $('#abrir-personalizar').innerHTML = ico('personalizar') + 'Personalizar el panel';
    $('#abrir-personalizar').addEventListener('click', () => personalizar(true));
    $('#menu-cerrar').innerHTML = ico('cerrar');
    $('#menu-cerrar').addEventListener('click', () => $('#modal-menu').close());
    $('#menu-personalizar').innerHTML = ico('personalizar') + '<span>Personalizar</span>';
    $('#menu-personalizar').addEventListener('click', () => { $('#modal-menu').close(); personalizar(true); });
    $('#personalizar-listo').addEventListener('click', () => { personalizar(false); avisar('Panel personalizado'); });
    $('#personalizar-original').addEventListener('click', async () => {
      if (!await confirmar('¿Volver al original?', 'Las secciones recuperan su nombre y su orden de fábrica. Tus datos no cambian.', 'Volver al original')) return;
      estado.nombres = {}; estado.orden = []; almacen.guardar('nombres', {}); almacen.guardar('orden', []);
      pintarFichas(); pintarMenu();
    });
    caja.addEventListener('input', (ev) => {
      const id = ev.target.closest('[data-ficha]').dataset.ficha;
      const txt = ev.target.value.trim();
      if (txt && txt !== ev.target.placeholder) estado.nombres[id] = txt; else delete estado.nombres[id];
      almacen.guardar('nombres', estado.nombres); pintarMenu();
    });
    caja.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-paso]');
      if (!b) return;
      const id = b.closest('[data-ficha]').dataset.ficha, paso = Number(b.dataset.paso);
      const ids = seccionesActivas().map((s) => s[0]);
      moverSeccion(id, ids[ids.indexOf(id) + paso]); pintarMenu();
      const ficha = $(`[data-ficha="${id}"]`);
      ficha.scrollIntoView({ block: 'nearest' });
      ($(`[data-paso="${paso}"]:not(:disabled)`, ficha) || $('[data-paso]:not(:disabled)', ficha)).focus({ preventScroll: true });
    });
    // Arrastrar, con el ratón o con el dedo: la ficha ocupa el sitio de aquella donde la sueltas
    let mueve = null, destino = null;
    const soltar = (vale) => {
      if (!mueve) return;
      const id = mueve.dataset.ficha, a = destino && destino.dataset.ficha;
      mueve.classList.remove('moviendo'); if (destino) destino.classList.remove('destino');
      mueve = destino = null;
      if (vale && a) { moverSeccion(id, a); pintarMenu(); }
    };
    caja.addEventListener('pointerdown', (ev) => {
      const asa = ev.target.closest('.ficha-asa');
      if (!asa || ev.button) return;
      ev.preventDefault(); asa.setPointerCapture(ev.pointerId);
      mueve = asa.closest('.ficha'); mueve.classList.add('moviendo');
    });
    caja.addEventListener('pointermove', (ev) => {
      if (!mueve) return;
      if (ev.clientY < 110) window.scrollBy({ top: -14, behavior: 'instant' }); else if (ev.clientY > innerHeight - 90) window.scrollBy({ top: 14, behavior: 'instant' });
      const bajo = document.elementFromPoint(ev.clientX, ev.clientY);
      const f = bajo && bajo.closest('.ficha');
      if (destino && destino !== f) destino.classList.remove('destino');
      destino = f && f !== mueve ? f : null;
      if (destino) destino.classList.add('destino');
    });
    caja.addEventListener('pointerup', () => soltar(true));
    caja.addEventListener('pointercancel', () => soltar(false));
  }

  function pintarLateral() {
    const inicioAno = new Date(HOY.getFullYear(), 0, 1);
    const finAno = new Date(HOY.getFullYear() + 1, 0, 1);
    const pct = (AHORA - inicioAno) / (finAno - inicioAno);
    const quedan = diasEntre(HOY, finAno);
    $('#ano').innerHTML = `<div class="ano-texto"><span>${HOY.getFullYear()}</span><strong>${Math.round(pct * 100)} %</strong></div>
      <div class="barra"><span style="--p:${pct}"></span></div><small>Quedan ${quedan} días</small>`;
    const real = CAL.fuente !== 'ejemplo';
    const act = CAL.actualizado ? desdeIso(CAL.actualizado) : null;
    $('#sync').innerHTML = `<span class="sync-punto ${real ? 'ok' : ''}"></span>
      <div><strong>${nombreCal()}</strong><small>${real && act ? 'Actualizado ' + cuando(diasEntre(HOY, act)) + ' a las ' + hm(act) : SIN_EJEMPLOS ? 'Sin conectar' : 'Agenda de ejemplo'}</small></div>`;
  }

  // ── Hoy ──────────────────────────────────────────────────────────────
  function franja() {
    const h = AHORA.getHours();
    return h < 6 ? 'noche' : h < 13 ? 'manana' : h < 20 ? 'tarde' : 'noche';
  }
  function saludo() {
    const h = AHORA.getHours();
    return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  }

  // Con «callado» se cambia solo lo que depende de la hora, sin repetir las animaciones
  function pintarHoy(tiempo, callado = false) {
    const el = $('#hoy');
    el.dataset.franja = franja();
    const ahoraEv = deHoy.find((e) => e.ini <= AHORA && e.fin > AHORA);
    const siguiente = deHoy.find((e) => e.ini > AHORA);
    const libre = libresHoy();
    const vencePronto = venceOrdenado().find((v) => !estado.vence[v.id]);
    const cumple = eventos.find((e) => e.calendario === 'cumples' && e.ini >= HOY && diasEntre(HOY, e.ini) <= 7);

    const lineas = [];
    const agenda = activa('calendario');
    const todoElDia = eventosDe(HOY).filter((e) => e.todoElDia && e.calendario !== 'cumples');
    if (agenda) lineas.push(`${ico('calendario')}<span>${deHoy.length ? `Hoy tienes <b>${deHoy.length} ${deHoy.length === 1 ? 'cosa' : 'cosas'}</b>` : 'Hoy no tienes nada'} en la agenda.${textoLibre(libre)}</span>`);
    if (agenda && todoElDia.length) lineas.push(`${ico('calendario')}<span>Todo el día: <b>${todoElDia.slice(0, 2).map((e) => esc(e.titulo)).join('</b> y <b>')}</b>${todoElDia.length > 2 ? ` y ${todoElDia.length - 2} más` : ''}.</span>`);
    if (agenda && ahoraEv) lineas.push(`${ico('reloj')}<span>Ahora: <b>${esc(ahoraEv.titulo)}</b>${siguiente ? `. Después, <b>${esc(siguiente.titulo)}</b> a las ${hm(siguiente.ini)}` : ''}.</span>`);
    else if (agenda && siguiente) { const m = Math.round((siguiente.ini - AHORA) / 6e4); lineas.push(`${ico('reloj')}<span>Lo siguiente: <b>${esc(siguiente.titulo)}</b> ${m < 90 ? `en <b>${m} min</b>` : `a las <b>${hm(siguiente.ini)}</b>`}.</span>`); }
    if (tiempo && tiempo.lluviaDesde !== null && tiempo.lluviaDesde !== undefined) lineas.push(`${ico('paraguas')}<span><b>Lluvia desde las ${tiempo.lluviaDesde}:00</b>: coge paraguas.</span>`);
    if (activa('vence') && vencePronto) { const n = diasEntre(HOY, desdeIso(vencePronto.fecha)); lineas.push(`${ico('aviso')}<span>${n < 0 ? `<b>Se ha pasado</b>: ${esc(vencePronto.que)}` : n === 0 ? `<b>Hoy vence</b>: ${esc(vencePronto.que)}` : `<b>${n === 1 ? '1 día' : n + ' días'}</b> para: ${esc(vencePronto.que)}`}.</span>`); }
    if (activa('gente') && cumple) lineas.push(`${ico('regalo')}<span>${esc(cumple.titulo)} <b>${cuando(diasEntre(HOY, cumple.ini))}</b>.</span>`);

    const fecha = `${cap(DIAS[HOY.getDay()])}, ${HOY.getDate()} de ${MESES[HOY.getMonth()]} · semana ${semanaIso(HOY)}`;
    const t = tiempo || TIEMPO_EJEMPLO;

    const html = `
      <div class="hero-fondo" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="hero-cuerpo">
        <div class="hero-texto">
          <p class="hero-fecha">${fecha}</p>
          <h1>${saludo()}${P.persona.nombre ? `, <em>${esc(P.persona.nombre)}</em>` : ''}</h1>
          <ul class="resumen">${lineas.map((l, i) => `<li style="--i:${i}">${l}</li>`).join('')}</ul>
        </div>
        <div class="tiempo" title="${t.ejemplo ? 'Tiempo de ejemplo' : 'Tiempo de Open-Meteo'}">
          <div class="tiempo-ahora">${ico(iconoTiempo(t.actual.codigo), 'tiempo-ico')}<div><strong>${t.actual.temp}°</strong><span>${textoTiempo(t.actual.codigo)}</span></div></div>
          <p class="tiempo-mm">${t.ejemplo ? 'Tiempo de ejemplo' : esc(P.persona.ciudad)} · máx ${t.max}° · mín ${t.min}°</p>
          <div class="tiempo-horas">${t.horas.map((h) => `<div class="${h.lluvia >= 50 ? 'llueve' : ''}"><small>${h.h}:00</small>${ico(iconoTiempo(h.codigo))}<b>${h.temp}°</b><em>${h.lluvia} %</em></div>`).join('')}</div>
          <ul class="tiempo-dias" aria-label="Próximos días">${t.dias.map((d) => {
            const f = desdeIso(d.fecha);
            return `<li><b>${diasEntre(HOY, f) === 1 ? 'Mañana' : `${cap(DIAS[f.getDay()].slice(0, 3))} ${f.getDate()}`}</b><span title="${textoTiempo(d.codigo)}">${ico(iconoTiempo(d.codigo))}</span><em class="${d.lluvia >= 50 ? 'llueve' : ''}" title="Probabilidad de lluvia">${d.lluvia} %</em><span><b>${d.max}°</b> <small>${d.min}°</small></span></li>`;
          }).join('')}</ul>
        </div>
      </div>
      ${agenda ? lineaDelDia(libre) : ''}
      ${P.persona.foco ? `<div class="hero-foco">${ico('objetivos')}<span>Foco de la semana: <b>${esc(P.persona.foco)}</b></span></div>` : ''}`;
    const suave = callado && el.classList.contains('visto');
    el.classList.toggle('quieto', suave);
    if (!suave) { el.innerHTML = html; return; }
    const nuevo = document.createElement('template'); nuevo.innerHTML = html;
    ['.hero-cuerpo', '.linea-dia'].forEach((s) => {
      const viejo = $(s, el), otro = $(s, nuevo.content);
      if (!viejo || !otro) return;
      const corrido = viejo.scrollLeft; viejo.replaceWith(otro); otro.scrollLeft = corrido;
    });
  }

  // Lo que ocupa algún rato de hoy, también si empezó ayer (un turno de noche)
  const ocupanHoy = () => eventos.filter((e) => !e.todoElDia && e.fin && e.fin > HOY && e.ini < masDias(HOY, 1));

  // Huecos libres de más de 45 min entre las 8:00 y el final del día
  function libresHoy() {
    const ini = new Date(HOY); ini.setHours(8, 0, 0, 0);
    const fin = masDias(HOY, 1);
    const huecos = [];
    let t = ini;
    ocupanHoy().forEach((e) => {
      if (e.ini > t) huecos.push({ a: new Date(t), b: new Date(Math.min(e.ini, fin)) });
      if (e.fin > t) t = e.fin;
    });
    if (t < fin) huecos.push({ a: new Date(t), b: fin });
    return huecos.map((h) => ({ ...h, min: (h.b - h.a) / 6e4 })).filter((h) => h.min >= 45);
  }

  // «Tiempo libre: de 15:00 a 23:59 (9 h).» Solo cuenta lo que queda de día.
  function textoLibre(libre) {
    const quedan = libre.map((h) => (h.a < AHORA ? { a: null, b: h.b, min: Math.ceil((h.b - AHORA) / 6e4) } : h)).filter((h) => h.min >= 15);
    if (!quedan.length) return AHORA.getHours() < 23 ? ' Sin huecos libres en lo que queda de día.' : '';
    const hasta = (d) => (d > HOY && iso(d) !== iso(HOY) ? '23:59' : hm(d)); // la medianoche se dice 23:59
    const ratos = quedan.slice(0, 3).map((h) => `<b>${h.a ? `de ${hm(h.a)} a ${hasta(h.b)}` : `desde ahora hasta las ${hasta(h.b)}`}</b>`);
    if (quedan.length > 3) ratos.push(quedan.length === 4 ? 'un hueco más' : `${quedan.length - 3} huecos más`);
    const ultimo = ratos.pop();
    return ` Tiempo libre: ${ratos.length ? `${ratos.join(', ')} y ` : ''}${ultimo} (${duracion(quedan.reduce((s, h) => s + h.min, 0))}${quedan.length > 1 ? ' en total' : ''}).`;
  }

  function lineaDelDia(libre) {
    const H0 = 7, H1 = 24;
    const x = (d) => (((d - HOY) / 36e5 - H0) / (H1 - H0)) * 100, dentro = (d) => Math.min(100, Math.max(0, x(d)));
    const marcas = [];
    for (let h = H0; h <= 21; h += 2) marcas.push(`<span class="ld-marca" style="left:${((h - H0) / (H1 - H0)) * 100}%">${h}:00</span>`);
    marcas.push('<span class="ld-marca" style="left:100%">23:59</span>');
    const bloques = ocupanHoy().filter((e) => dentro(e.fin) > dentro(e.ini)).map((e, i) => {
      const pasado = e.fin <= AHORA, ahora = e.ini <= AHORA && e.fin > AHORA;
      return `<div class="ld-ev ${pasado ? 'pasado' : ''} ${ahora ? 'ahora' : ''}" style="left:${dentro(e.ini)}%;width:${dentro(e.fin) - dentro(e.ini)}%;--c:${colorCal(e.calendario)};--i:${i}">
        <b>${esc(e.titulo)}</b><small>${hm(e.ini)} · ${duracion((e.fin - e.ini) / 6e4)}</small></div>`;
    }).join('');
    const huecos = libre.filter((h) => h.b > AHORA && h.min >= 60).map((h) =>
      `<div class="ld-libre" style="left:${x(h.a)}%;width:${x(h.b) - x(h.a)}%"><span>Libre · ${duracion(h.min)}</span></div>`).join('');
    const pAhora = x(AHORA);
    const ahora = pAhora >= 0 && pAhora <= 100 ? `<div class="ld-ahora" style="left:${pAhora}%"><span>${hm(AHORA)}</span></div>` : '';
    return `<div class="linea-dia" aria-label="Tu día de 7:00 a 23:59">
      <div class="ld-pista">${huecos}${bloques}${ahora}</div>
      <div class="ld-marcas">${marcas.join('')}</div>
    </div>`;
  }

  // ── Calendario ───────────────────────────────────────────────────────
  let salto = 0; // semanas (o meses) de distancia a hoy. No se guarda: al abrir el panel siempre se ve la actual
  // Primer y último día de la semana o del mes que se ve
  const periodo = (n) => {
    if (estado.vistaCal === 'mes') return { a: new Date(HOY.getFullYear(), HOY.getMonth() + n, 1), b: new Date(HOY.getFullYear(), HOY.getMonth() + n + 1, 0) };
    const a = masDias(HOY, -((HOY.getDay() + 6) % 7) + n * 7);
    return { a, b: masDias(a, 6) };
  };
  // Solo se puede ir adonde la agenda está leída: más allá parecería que no tienes nada
  const hayAgenda = ({ a, b }) => {
    const dias = delCalendario.filter((e) => e.calendario !== 'cumples').map((e) => iso(e.ini)).concat(iso(HOY)).sort();
    return iso(b) >= (CAL.desde || dias[0]) && iso(a) <= (CAL.hasta || dias[dias.length - 1]);
  };
  function navegacion() {
    const { a, b } = periodo(salto), mes = estado.vistaCal === 'mes', que = mes ? 'Mes' : 'Semana';
    const anio = b.getFullYear() === HOY.getFullYear() && a.getFullYear() === HOY.getFullYear() ? '' : ' ' + b.getFullYear();
    const titulo = mes ? `${cap(MESES[a.getMonth()])} ${a.getFullYear()}` : `${a.getMonth() === b.getMonth() ? a.getDate() : fechaCorta(a)} – ${fechaCorta(b)}${anio}`;
    const boton = (paso, icono, txt) => `<button type="button" class="boton-icono" data-salto="${paso}" aria-label="${que} ${txt}" title="${que} ${txt}" ${hayAgenda(periodo(salto + paso)) ? '' : 'disabled'}>${ico(icono)}</button>`;
    return `<div class="cal-nav">${boton(-1, 'anterior', 'anterior')}${boton(1, 'siguiente', 'siguiente')}
      <strong aria-live="polite">${titulo}</strong>${salto ? '<button type="button" class="boton boton-suave" data-salto="0">Hoy</button>' : ''}</div>`;
  }
  function pintarCalendario() {
    const el = $('#calendario');
    const vista = estado.vistaCal;
    if (salto && !hayAgenda(periodo(salto))) salto = 0;
    const real = CAL.fuente !== 'ejemplo';
    const extra = `<div class="t-acciones">
      ${conGoogle() || !real ? `<button type="button" class="insignia-google" data-google ${googleOcupado ? 'disabled' : ''} title="${conGoogle() ? 'Volver a leer tu Google Calendar' : 'Ver tu agenda de verdad'}">${ico('google')}${googleOcupado ? 'Leyendo…' : conGoogle() ? 'Actualizar' : 'Conectar'}</button>`
        : `<span class="insignia-google" title="Tu agenda de verdad">${ico('google')}${nombreCal()}</span>`}
      <div class="segmento" role="tablist">
        <button role="tab" data-vista="semana" aria-selected="${vista === 'semana'}">Semana</button>
        <button role="tab" data-vista="mes" aria-selected="${vista === 'mes'}">Mes</button>
      </div></div>`;
    el.innerHTML = cabecera('calendario', 'Calendario', extra) + navegacion() + (vista === 'semana' ? vistaSemana() : vistaMes()) +
      `<div class="leyenda">${CAL.calendarios.map((c) => `<span><i style="background:${colorVar(c.color)}"></i>${esc(c.nombre)}</span>`).join('')}${conGoogle() ? '<button type="button" class="enlace" data-elegir>Elegir calendarios</button>' : ''}</div>`;
    const elegir = $('[data-elegir]', el); if (elegir) elegir.addEventListener('click', () => abrirGoogle());
    $$('[data-dia]', el).forEach((b) => b.addEventListener('click', () => abrirDia(b.dataset.dia)));
    if (diaAbierto) pintarDia();
    const g = $('[data-google]', el); if (g) g.addEventListener('click', () => (conGoogle() ? leerGoogle() : abrirGoogle()));
    $$('.segmento button', el).forEach((b) => b.addEventListener('click', () => {
      estado.vistaCal = b.dataset.vista; almacen.guardar('vistaCal', estado.vistaCal); salto = 0; pintarCalendario();
    }));
    $$('[data-salto]', el).forEach((b) => b.addEventListener('click', () => {
      const paso = Number(b.dataset.salto);
      salto = paso ? salto + paso : 0; pintarCalendario();
      const foco = $(`[data-salto="${paso}"]:not(:disabled)`, el) || $('[data-salto]:not(:disabled)', el);
      if (foco) foco.focus({ preventScroll: true });
    }));
  }

  function vistaSemana() {
    const lunes = periodo(salto).a;
    const cols = [];
    for (let i = 0; i < 7; i++) {
      const d = masDias(lunes, i);
      const evs = eventosDe(d);
      const esHoy = iso(d) === iso(HOY);
      const pasado = d < HOY;
      cols.push(`<div class="sem-dia ${esHoy ? 'hoy' : ''} ${pasado ? 'pasado' : ''}">
        <div class="sem-cab"><small>${DIAS[d.getDay()].slice(0, 3)}</small><strong>${d.getDate()}</strong></div>
        <div class="sem-evs">${evs.map((e, k) => e.todoElDia
          ? `<div class="sem-ev todo" style="--c:${colorCal(e.calendario)};--i:${k}">${ico(e.calendario === 'cumples' ? 'regalo' : 'calendario')}<b>${esc(e.titulo)}</b></div>`
          : `<div class="sem-ev ${e.fin && e.fin <= AHORA ? 'hecho' : ''}" style="--c:${colorCal(e.calendario)};--i:${k}"><small>${hm(e.ini)}</small><b>${esc(e.titulo)}</b></div>`).join('') || '<div class="sem-vacio">Libre</div>'}</div>
      </div>`);
    }
    return `<div class="semana">${cols.join('')}</div>`;
  }

  // Un día del mes: se abre con todos sus eventos
  let diaAbierto = null;
  function pintarDia() {
    const d = desdeIso(diaAbierto), evs = eventosDe(d).sort((a, b) => !!b.todoElDia - !!a.todoElDia || a.ini - b.ini);
    $('#dia-titulo').textContent = `${cap(DIAS[d.getDay()])}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
    $('#dia-cuerpo').innerHTML = !evs.length ? '<p class="dia-nada">No hay nada en la agenda este día.</p>' : `<ul class="dia-lista">${evs.map((e) => {
      const cal = CAL.calendarios.find((c) => c.id === e.calendario), cumple = e.calendario === 'cumples';
      return `<li style="--c:${cumple && !cal ? 'var(--rosa)' : colorCal(e.calendario)}"><small>${e.todoElDia ? 'Todo el día' : hm(e.ini) + (e.fin && e.fin > e.ini ? ' – ' + hm(e.fin) : '')}</small>
        <b>${cumple ? ico('regalo') : ''}${esc(e.titulo)}</b><span>${[e.lugar, cal ? cal.nombre : cumple ? 'Cumpleaños' : ''].filter(Boolean).map(esc).join(' · ')}</span></li>`;
    }).join('')}</ul>`;
  }
  function abrirDia(fecha) { diaAbierto = fecha; pintarDia(); $('#modal-dia').showModal(); }
  function prepararDia() {
    const m = $('#modal-dia');
    $('#dia-cerrar').innerHTML = ico('cerrar');
    $('#dia-cerrar').addEventListener('click', () => m.close());
    m.addEventListener('click', (ev) => { if (ev.target === m) m.close(); });
    m.addEventListener('close', () => { diaAbierto = null; });
  }

  function vistaMes() {
    const primero = periodo(salto).a;
    const inicio = masDias(primero, -((primero.getDay() + 6) % 7));
    const celdas = [];
    for (let i = 0; i < 42; i++) {
      const d = masDias(inicio, i);
      if (i >= 35 && d.getMonth() !== primero.getMonth()) break;
      const evs = eventosDe(d);
      const fuera = d.getMonth() !== primero.getMonth();
      const cumple = evs.find((e) => e.calendario === 'cumples');
      celdas.push(`<button type="button" data-dia="${iso(d)}" aria-label="${d.getDate()} de ${MESES[d.getMonth()]}, ${evs.length ? evs.length + (evs.length === 1 ? ' evento' : ' eventos') : 'sin eventos'}" class="mes-dia ${fuera ? 'fuera' : ''} ${iso(d) === iso(HOY) ? 'hoy' : ''} ${d < HOY ? 'pasado' : ''}">
        <strong>${d.getDate()}</strong>
        ${cumple ? `<span class="mes-cumple">${ico('regalo')}${esc(nombreCumple(cumple.titulo))}</span>` : ''}
        <span class="mes-puntos">${evs.filter((e) => e.calendario !== 'cumples').slice(0, 5).map((e) => `<i style="background:${colorCal(e.calendario)}"></i>`).join('')}</span>
      </button>`);
    }
    return `<div class="mes">
      <div class="mes-cab">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="mes-rejilla">${celdas.join('')}</div></div>`;
  }

  // ── Lo que vence ─────────────────────────────────────────────────────
  const venceOrdenado = () => [...VENCE.todos(), ...citasGaraje()].sort((a, b) => a.fecha.localeCompare(b.fecha));
  function pintarVence() {
    const el = $('#vence');
    const lista = venceOrdenado().sort((a, b) => (estado.vence[a.id] ? 1 : 0) - (estado.vence[b.id] ? 1 : 0));
    const boton = `<button class="boton boton-fuerte" data-nuevo-vence>${ico('mas')}Añadir</button>`;
    const mes = lista.filter((v) => !estado.vence[v.id] && diasEntre(HOY, desdeIso(v.fecha)) <= 31).length;
    el.innerHTML = cabecera('vence', 'Lo que vence', `<div class="t-acciones">${mes ? chip(`${mes} en 31 días`, 'chip-aviso') : ''}${boton}</div>`) +
      (lista.length ? '' : '<div class="vacio-tarjeta"><p>No hay nada pendiente. Añade un seguro, la ITV o lo que no quieras olvidar.</p></div>') +
      `<ul class="vence-lista">${lista.map((v, i) => {
        const n = diasEntre(HOY, desdeIso(v.fecha));
        const hecho = !!estado.vence[v.id];
        const nivel = hecho ? 'hecho' : n <= 7 ? 'urgente' : n <= 31 ? 'pronto' : 'tranquilo';
        return `<li class="vence ${nivel}" style="--i:${i}">
          <div class="vence-dias"><strong>${hecho ? ico('check') : Math.abs(n)}</strong><small>${hecho ? 'hecho' : n < 0 ? 'tarde' : n === 1 ? 'día' : 'días'}</small></div>
          <div class="vence-texto"><b>${ico(tipoVence(v.tipo).icono)}${esc(v.que)}</b>${v.detalle ? `<span>${esc(v.detalle)}</span>` : ''}<small>${cap(DIAS[desdeIso(v.fecha).getDay()])}, ${fechaCorta(desdeIso(v.fecha))}</small></div>
          <button class="boton-editar" data-editar="${esc(v.id)}" aria-label="Editar ${esc(v.que)}">${ico('lapiz')}</button>
          <button class="boton-check ${hecho ? 'si' : ''}" data-id="${esc(v.id)}" aria-label="${hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}">${ico('check')}</button>
        </li>`;
      }).join('')}</ul>`;
    $('[data-nuevo-vence]', el).addEventListener('click', () => abrirVence());
    // Las citas del garaje se cambian en la ficha del vehículo
    const delGaraje = (id) => lista.find((v) => v.id === id && v.vehiculo);
    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => { const g = delGaraje(b.dataset.editar); if (g) abrirGaraje(g.clase, g.vehiculo); else abrirVence(b.dataset.editar); }));
    $$('.boton-check', el).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.id, g = delGaraje(id);
      // La ITV y la revisión hechas pasan al histórico
      if (g && g.clase !== 'seguro') { abrirGaraje(g.clase + 'Hecha', g.vehiculo, null, true); return; }
      if (estado.vence[id]) delete estado.vence[id]; else { estado.vence[id] = true; avisar('Hecho. Uno menos.'); }
      almacen.guardar('vence', estado.vence); pintarVence(); pintarHoy(TIEMPO);
    }));
  }

  // Ventana para añadir o editar un vencimiento
  // Los tipos se añaden, renombran y quitan en Ajustes. «reloj» (Otros) no se quita: recoge lo que se queda sin tipo.
  const TIPOS_DE_PARTIDA = Object.entries({ coche: 'Coche', casa: 'Casa', papeles: 'Papeles', salud: 'Salud', dinero: 'Dinero', reloj: 'Otros' }).map(([id, nombre]) => ({ id, nombre, icono: id }));
  const TIPOS_VENCE = listaEditable('tiposVence', TIPOS_DE_PARTIDA);
  // Los nuevos, antes de «Otros»
  const tiposVence = () => TIPOS_VENCE.todos().sort((a, b) => (a.id === 'reloj') - (b.id === 'reloj'));
  const tipoVence = (id) => { const t = tiposVence(); return t.find((x) => x.id === id) || t[t.length - 1]; };
  function prepararTipos() {
    const lista = $('#tipos-lista'), form = $('#form-tipo'), error = $('#tipos-error');
    const repetido = (nombre, id) => tiposVence().some((t) => t.id !== id && sinAcentos(t.nombre) === sinAcentos(nombre));
    const pintar = () => {
      lista.innerHTML = tiposVence().map((t) => `<li>${ico(t.icono)}<input value="${esc(t.nombre)}" maxlength="24" data-tipo="${esc(t.id)}" aria-label="Nombre del tipo ${esc(t.nombre)}" autocomplete="off">
        ${t.id === 'reloj' ? '' : `<button type="button" class="boton-icono" data-quitar="${esc(t.id)}" aria-label="Quitar ${esc(t.nombre)}">${ico('cerrar')}</button>`}</li>`).join('');
    };
    lista.addEventListener('change', (ev) => {
      const { tipo: id } = ev.target.dataset, nombre = ev.target.value.trim();
      error.textContent = !nombre ? 'El tipo necesita un nombre.' : repetido(nombre, id) ? `Ya hay un tipo «${nombre}».` : '';
      if (error.textContent) { ev.target.value = tipoVence(id).nombre; return; }
      TIPOS_VENCE.editar(id, { nombre }); avisar('Tipo guardado');
    });
    lista.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.target.blur(); });
    lista.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-quitar]'); if (!b) return;
      const t = tipoVence(b.dataset.quitar), n = VENCE.todos().filter((v) => v.tipo === t.id).length;
      const otros = tipoVence('reloj').nombre;
      if (!await confirmar('¿Quitar este tipo?', `Se quitará «${t.nombre}» de la lista.${n ? ` ${n === 1 ? 'Hay 1 vencimiento con este tipo: no se borra, pasa' : `Hay ${n} vencimientos con este tipo: no se borran, pasan`} a «${otros}».` : ''}`, 'Quitar')) return;
      error.textContent = ''; TIPOS_VENCE.borrar(t.id); pintar(); pintarVence();
    });
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const nombre = form.elements.nombre.value.trim();
      error.textContent = !nombre ? 'Escribe el nombre del tipo.' : repetido(nombre) ? `Ya hay un tipo «${nombre}».` : '';
      if (error.textContent) return;
      // Si es uno de los de partida que se había quitado, vuelve con su icono
      const antes = TIPOS_DE_PARTIDA.find((t) => sinAcentos(t.nombre) === sinAcentos(nombre) && !tiposVence().some((x) => x.id === t.id));
      if (antes) TIPOS_VENCE.recuperar(antes.id); else TIPOS_VENCE.anadir({ nombre, icono: 'etiqueta' });
      form.reset(); pintar(); pintarVence(); avisar('Tipo añadido');
    });
    pintar();
  }
  let venceAbierto = null; // id del que se edita, o null si es nuevo
  function abrirVence(id = null) {
    const v = VENCE.todos().find((x) => x.id === id);
    venceAbierto = v ? v.id : null;
    const form = $('#form-vence');
    form.reset();
    $('#vence-error').textContent = '';
    $('#vence-titulo').textContent = v ? 'Editar vencimiento' : 'Nuevo vencimiento';
    $('#vence-borrar').hidden = !v;
    $('#vence-tipo').innerHTML = tiposVence().map((t) => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join('');
    if (v) { form.elements.que.value = v.que; form.elements.fecha.value = v.fecha; form.elements.tipo.value = tipoVence(v.tipo).id; form.elements.detalle.value = v.detalle || ''; }
    abrirVentana($('#modal-vence'), !!v);
  }
  function prepararVence() {
    const m = $('#modal-vence'), form = $('#form-vence');
    const pintar = () => { pintarVence(); pintarHoy(TIEMPO); };
    $('#vence-cancelar').addEventListener('click', () => m.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      const datos = { que: String(f.get('que')).trim(), fecha: String(f.get('fecha')), tipo: f.get('tipo'), detalle: String(f.get('detalle')).trim() };
      if (!datos.que) { $('#vence-error').textContent = 'Escribe qué vence.'; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha)) { $('#vence-error').textContent = 'Elige una fecha.'; return; }
      const era = venceAbierto;
      if (era) VENCE.editar(era, datos); else VENCE.anadir(datos);
      m.close(); pintar(); avisar(era ? 'Vencimiento guardado' : 'Vencimiento añadido');
    });
    $('#vence-borrar').addEventListener('click', async () => {
      const v = VENCE.todos().find((x) => x.id === venceAbierto);
      if (!v || !await confirmar('¿Borrar este vencimiento?', `Se borrará «${v.que}». No se puede deshacer.`, 'Borrar')) return;
      VENCE.borrar(v.id); delete estado.vence[v.id]; almacen.guardar('vence', estado.vence);
      m.close(); pintar(); avisar('Vencimiento borrado');
    });
  }

  // ── Dinero ───────────────────────────────────────────────────────────
  // Solo cuentan los gastos del mes en curso
  const todosGastos = () => [...P.dinero.gastos, ...estado.gastos].filter((g) => g.fecha.slice(0, 7) === iso(HOY).slice(0, 7)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  function pintarDinero() {
    const el = $('#dinero');
    const D = P.dinero;
    const gastos = todosGastos();
    const total = gastos.reduce((s, g) => s + g.importe, 0);
    const diasMes = new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0).getDate();
    const d = HOY.getDate();
    const quedan = D.presupuesto - total;
    const diasQuedan = diasMes - d + 1;
    const prevision = total + (total - gastos.filter((g) => g.importe >= 300).reduce((s, g) => s + g.importe, 0)) / d * (diasMes - d);
    const dif = total - D.mesPasadoHastaHoy;

    // Gasto acumulado por día
    const acum = []; let s = 0;
    for (let i = 1; i <= d; i++) { s += gastos.filter((g) => desdeIso(g.fecha).getDate() === i).reduce((a, g) => a + g.importe, 0); acum.push({ x: (i - 1) / (diasMes - 1), y: s }); }
    const hay = D.presupuesto > 0; // sin presupuesto no se compara con nada
    const max = Math.max(D.presupuesto, prevision, 1) * 1.05;
    const a = G.area(acum, { ancho: 600, alto: 170, min: 0, max, color: 'var(--coral)', id: 'dinero' });
    const yPres = a.py(D.presupuesto), xHoy = a.px(acum[acum.length - 1].x), yHoy = a.py(total), yPrev = a.py(prevision);
    const extra = `${hay ? `<line x1="0" x2="600" y1="${yPres}" y2="${yPres}" class="linea-presupuesto"/>` : ''}
      <line x1="${xHoy}" y1="${yHoy}" x2="600" y2="${yPrev}" class="linea-prevision"/>
      <circle cx="${xHoy}" cy="${yHoy}" r="5" class="punto-hoy"/>`;
    const svg = a.svg.replace('</svg>', extra + '</svg>');

    const cats = D.categorias.map((c) => ({ ...c, gastado: gastos.filter((g) => g.categoria === c.id).reduce((s2, g) => s2 + g.importe, 0) }));
    const ultimos = gastos.slice(-4).reverse();

    el.innerHTML = cabecera('dinero', 'Dinero', `<button class="boton boton-fuerte" id="boton-gasto">${ico('mas')}Gasto</button>`, ` · ${MESES[HOY.getMonth()]}`) + `
      <div class="dinero-cima">
        <div class="dinero-grande">
          <p><strong data-contar="${total}" data-formato="eur">${eur(total)}</strong><span>${hay ? 'de ' + eur(D.presupuesto) : 'este mes'}</span></p>
          <p class="dinero-sub">${!hay ? (gastos.length ? `Son <b>${eur(total / d)} al día</b> de media.` : 'Apunta el primero con «+ Gasto».') : quedan >= 0 ? `Te quedan <b>${eur(quedan)}</b> para ${diasQuedan} días: <b>${eur(quedan / diasQuedan)} al día</b>.` : `Te has pasado <b>${eur(-quedan)}</b> del presupuesto.`}</p>
          <div class="dinero-chips">
            ${!(D.mesPasadoHastaHoy > 0) ? '' : chip(`${ico(dif <= 0 ? 'bajada' : 'subida')}${eur(Math.abs(dif))} ${dif <= 0 ? 'menos' : 'más'} que el mes pasado a estas alturas`, dif <= 0 ? 'chip-bien' : 'chip-mal')}
            ${gastos.length ? chip(`Previsión: ${eur(prevision)}`, !hay || prevision <= D.presupuesto ? '' : 'chip-mal') : ''}
          </div>
        </div>
        <div class="dinero-graf">${svg}<div class="dinero-ejes"><span>1 ${MESES_C[HOY.getMonth()]}</span><span>${hay ? 'Presupuesto ' + eur(D.presupuesto) : ''}</span><span>${diasMes} ${MESES_C[HOY.getMonth()]}</span></div></div>
      </div>
      <div class="dinero-pie">
        <ul class="categorias">${cats.map((c, i) => {
          const p = c.presupuesto > 0 ? c.gastado / c.presupuesto : total ? c.gastado / total : 0; // sin presupuesto, su parte del total
          return `<li style="--i:${i}"><div><span><i style="background:${colorVar(c.color)}"></i>${esc(c.nombre)}</span><b class="${p > 1 ? 'mal' : ''}">${eur(c.gastado)}${c.presupuesto > 0 ? ` <small>/ ${eur(c.presupuesto)}</small>` : ''}</b></div>
            <div class="barra fina"><span style="--p:${Math.min(1, p)};background:${p > 1 ? 'var(--rojo)' : colorVar(c.color)}"></span></div></li>`;
        }).join('')}</ul>
        <div class="movimientos"><h3>Últimos movimientos</h3><ul>${!ultimos.length ? '<li>Ninguno este mes</li>' : ''}${ultimos.map((g) => `<li><span><i style="background:${colorVar((D.categorias.find((c) => c.id === g.categoria) || {}).color)}"></i>${esc(g.concepto)}<small>${cuando(diasEntre(HOY, desdeIso(g.fecha)))}</small></span><b>−${eur(g.importe, true)}</b></li>`).join('')}</ul></div>
      </div>`;
    $('#boton-gasto').addEventListener('click', abrirGasto);
  }

  function abrirGasto() {
    const m = $('#modal-gasto');
    $('#gasto-categoria').innerHTML = P.dinero.categorias.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
    $('#form-gasto').reset();
    m.showModal();
    setTimeout(() => m.querySelector('input').focus(), 30);
  }
  function prepararModal() {
    const m = $('#modal-gasto');
    $('#gasto-cancelar').addEventListener('click', () => m.close());
    $('#form-gasto').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const importe = parseFloat(String(f.get('importe')).replace(/\./g, '').replace(',', '.'));
      if (!(importe > 0)) { avisar('Pon un importe, por ejemplo 24,90'); return; }
      estado.gastos.push({ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: iso(HOY), concepto: String(f.get('concepto')).trim() || 'Gasto', importe, categoria: f.get('categoria') });
      almacen.guardar('gastos', estado.gastos);
      m.close();
      pintarDinero(); pintarDatos();
      avisar(`Apuntado: ${eur(importe, true)}`);
    });
  }

  // ── Ajustes: nombre, ciudad y secciones ──────────────────────────────
  // La ciudad se busca en Open-Meteo (el mismo servicio del tiempo) solo al pulsar «Buscar» o «Guardar».
  async function buscarCiudades(texto) {
    const ctl = new AbortController(); const reloj = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto)}&count=30&language=es&format=json`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return ((await r.json()).results || []).filter((c) => c.name && Number.isFinite(c.latitude) && Number.isFinite(c.longitude))
        .sort((a, b) => (b.country_code === 'ES') - (a.country_code === 'ES')).slice(0, 6); // las de España, primero
    } finally { clearTimeout(reloj); }
  }
  function prepararAjustes() {
    const m = $('#modal-ajustes'), form = $('#form-ajustes'), campo = $('#ajustes-ciudad'), lista = $('#ajustes-ciudades'), estadoTxt = $('#ajustes-estado');
    const actual = () => ({ ciudad: P.persona.ciudad, lat: P.persona.lat, lon: P.persona.lon });
    let elegida = null; // { ciudad, lat, lon }
    let turno = 0; // para ignorar respuestas de búsquedas anteriores
    const limpiar = () => { turno++; lista.innerHTML = ''; estadoTxt.textContent = ''; };
    const abrir = (aSecciones) => {
      limpiar();
      pintarGoogle(); window.GOOGLE_CAL.preparar().catch(() => {});
      abrirNube();
      elegida = actual();
      $('#interruptores').innerHTML = seccionesOrdenadas().map(([id, txt, ic]) => `<label class="interruptor"><span>${ico(ic)}${esc(txt)}</span><input type="checkbox" role="switch" data-interruptor="${id}" ${activa(id) ? 'checked' : ''}></label>`).join('');
      form.elements.nombre.value = P.persona.nombre;
      campo.value = P.persona.ciudad;
      m.showModal();
      if (aSecciones === true) $('#ajustes-secciones').scrollIntoView({ block: 'start' }); else m.scrollTop = 0;
    };
    const buscar = async () => {
      const texto = campo.value.trim();
      limpiar();
      if (texto.length < 2) { estadoTxt.textContent = 'Escribe el nombre de tu ciudad.'; return; }
      const mio = turno;
      estadoTxt.textContent = 'Buscando…';
      try {
        const ciudades = await buscarCiudades(texto);
        if (mio !== turno) return;
        estadoTxt.textContent = ciudades.length ? 'Elige tu ciudad:' : 'No la encuentro. Prueba a escribirla de otra forma.';
        lista.innerHTML = ciudades.map((c, i) => `<button type="button" data-i="${i}" aria-pressed="false">${esc(c.name)}<small>${esc([...new Set([c.admin2, c.admin1, c.country])].filter(Boolean).join(', '))}</small></button>`).join('');
        $$('button', lista).forEach((b) => b.addEventListener('click', () => {
          const c = ciudades[b.dataset.i];
          elegida = { ciudad: c.name, lat: c.latitude, lon: c.longitude };
          campo.value = c.name;
          estadoTxt.textContent = 'Elegida. Pulsa «Guardar».';
          $$('button', lista).forEach((x) => x.setAttribute('aria-pressed', x === b));
        }));
      } catch (e) {
        if (mio === turno) estadoTxt.textContent = 'No he podido buscar la ciudad. Comprueba la conexión y prueba otra vez.';
      }
    };
    $$('[data-ajustes]').forEach((b) => { b.innerHTML = ico('ajustes') + '<span>Ajustes</span>'; b.addEventListener('click', () => abrir()); });
    $('#abrir-ajustes').addEventListener('click', () => abrir());
    $('#menu-ajustes').innerHTML = ico('ajustes') + '<span>Ajustes</span>';
    $('#menu-ajustes').addEventListener('click', () => { $('#modal-menu').close(); abrir(); });
    abrirGoogle = () => { abrir(); $('#google-titulo').scrollIntoView({ block: 'start' }); };
    $('#nada-ajustes').addEventListener('click', () => abrir(true));
    $('#ajustes-cerrar').innerHTML = ico('cerrar');
    $('#ajustes-version').textContent = P.version;
    $('#ajustes-cerrar').addEventListener('click', () => m.close());
    $('#ejemplos-texto').textContent = SIN_EJEMPLOS
      ? 'Los has eliminado. Si quieres volver a ver cómo queda el panel lleno, puedes recuperarlos.'
      : 'Vacía el panel de los datos inventados. Lo que has añadido o editado tú se queda.';
    const be = $('#ejemplos-boton');
    be.textContent = SIN_EJEMPLOS ? 'Recuperar los datos de ejemplo' : 'Eliminar los datos de ejemplo';
    be.classList.add(SIN_EJEMPLOS ? 'boton-suave' : 'boton-peligro');
    be.addEventListener('click', async () => {
      if (!SIN_EJEMPLOS && !await confirmar('¿Eliminar los datos de ejemplo?', 'El panel se quedará solo con lo tuyo: lo que has añadido o editado, tu nota y tus ajustes. Podrás recuperar los ejemplos desde aquí.', 'Eliminar')) return;
      almacen.guardar('sinEjemplos', !SIN_EJEMPLOS); location.reload();
    });
    $('#interruptores').addEventListener('change', (ev) => cambiarSeccion(ev.target.dataset.interruptor, ev.target.checked));
    $('#ajustes-buscar').addEventListener('click', buscar);
    m.addEventListener('close', limpiar);
    campo.addEventListener('input', () => { elegida = null; limpiar(); });
    campo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); buscar(); } });
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const nombre = form.elements.nombre.value.trim();
      if (!nombre) { estadoTxt.textContent = 'Escribe tu nombre.'; return; }
      if (!elegida && campo.value.trim() === P.persona.ciudad) elegida = actual(); // la misma ciudad no hay que buscarla
      if (!elegida) { buscar(); return; }
      const nueva = elegida;
      const otraCiudad = nueva.lat !== P.persona.lat || nueva.lon !== P.persona.lon;
      Object.assign(P.persona, { nombre }, nueva);
      almacen.guardar('ajustes', { nombre, ...nueva });
      m.close();
      pintarUsuario();
      if (otraCiudad) TIEMPO = null;
      pintarHoy(TIEMPO);
      avisar('Ajustes guardados');
      if (!otraCiudad) return;
      const t = await cargarTiempo();
      if (P.persona.lat === nueva.lat && P.persona.lon === nueva.lon) { TIEMPO = t; pintarHoy(t); }
    });
  }

  // ── Copia de seguridad ───────────────────────────────────────────────
  // Un archivo con lo guardado en este navegador. Fuera quedan la agenda de Google (se conecta de nuevo) y «versionPedida».
  // Todo lo que se guarde con una clave nueva tiene que estar también aquí, o no entrará en la copia.
  const esObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const esLista = (...campos) => (v) => esObjeto(v) && (!v.editados || (esObjeto(v.editados) && Object.values(v.editados).every(esObjeto))) && [v.nuevos, v.borrados].every((x) => !x || Array.isArray(x)) && (v.nuevos || []).every((x) => esObjeto(x) && ['id', ...campos].every((k) => x[k] !== undefined && x[k] !== null));
  const esGaraje = (v) => esLista('nombre')(v) && [...(v.nuevos || []), ...Object.values(v.editados || {})].every((x) =>
    [x.itvs, x.revisiones].every((l) => !l || (Array.isArray(l) && l.every((r) => esObjeto(r) && r.id && r.fecha))) && (!x.seguro || (esObjeto(x.seguro) && !!x.seguro.cobro)));
  const deTextos = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  const COPIA = {
    ajustes: (v) => esObjeto(v) && typeof v.nombre === 'string' && typeof v.ciudad === 'string', secciones: esObjeto,
    nombres: (v) => esObjeto(v) && deTextos(Object.values(v)), orden: deTextos, sinEjemplos: (v) => typeof v === 'boolean',
    calElegidos: (v) => esObjeto(v) && Object.values(v).every((x) => typeof x === 'boolean'), tema: (v) => ['dark', 'light'].includes(v), vistaCal: (v) => ['semana', 'mes'].includes(v), nota: (v) => typeof v === 'string',
    gastos: (v) => Array.isArray(v) && v.every((g) => esObjeto(g) && typeof g.importe === 'number' && typeof g.fecha === 'string'),
    vence: esObjeto, habitos: (v) => esObjeto(v) && Object.values(v).every(esObjeto),
    tiposVence: esLista('nombre'), venceLista: esLista('que', 'fecha'), habitosLista: esLista('nombre'), personas: esLista('nombre'),
    objetivosLista: esLista('nombre', 'hecho', 'meta'), huchasLista: esLista('nombre', 'tengo', 'meta'), suscripcionesLista: esLista('nombre', 'precio', 'cobro'), garaje: esGaraje,
  };
  // Un archivo estropeado o retocado no debe dejar el panel sin abrir: se mira cada dato antes de guardarlo.
  const LIBRES = ['nombre', 'que', 'detalle', 'nota', 'desde', 'unidad', 'concepto', 'ciudad', 'marca', 'modelo', 'matricula', 'compania', 'coberturas', 'trabajo', 'notas'], NUMEROS = ['importe', 'hecho', 'meta', 'tengo', 'precio', 'anio', 'lat', 'lon', 'km', 'revKm', 'coste'], FECHAS = ['fecha', 'cobro', 'inicio', 'hasta', 'itv', 'revFecha', 'kmFecha'];
  function datoSano(v, clave = '') {
    if (v === null || typeof v === 'boolean') return true;
    if (NUMEROS.includes(clave)) return Number.isFinite(v);
    if (clave === 'cumple') return leerCumple(v) === v;
    if (typeof v === 'number') return !LIBRES.includes(clave) && !FECHAS.includes(clave);
    if (typeof v === 'string') return LIBRES.includes(clave) || (FECHAS.includes(clave) ? v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))) : !/[<>"]/.test(v));
    if (LIBRES.includes(clave) || FECHAS.includes(clave)) return false;
    return Array.isArray(v) ? v.every((x) => datoSano(x)) : Object.entries(v).every(([k, x]) => !/[<>"]/.test(k) && datoSano(x, k));
  }
  const valeGuardar = (k, v) => Object.hasOwn(COPIA, k) && COPIA[k](v) && (k === 'nota' || k === 'nombres' || datoSano(v));
  function crearCopia() {
    const datos = {};
    Object.keys(COPIA).forEach((k) => { const v = almacen.leer(k, null); if (v !== null) datos[k] = v; });
    return { tipo: 'copia-panel-de-vida', formato: 1, version: P.version, fecha: iso(new Date()), datos };
  }
  // Devuelve la copia, o un texto con lo que falla
  function leerCopia(texto) {
    let c;
    try { c = JSON.parse(texto); } catch (e) { c = null; }
    if (!esObjeto(c) || c.tipo !== 'copia-panel-de-vida' || !esObjeto(c.datos)) return 'Ese archivo no es una copia de este panel. No se ha cambiado nada.';
    if (c.formato !== 1) return 'Esa copia es de una versión más nueva. Actualiza este panel y prueba otra vez.';
    const datos = Object.fromEntries(Object.entries(c.datos).filter(([k, v]) => Object.hasOwn(COPIA, k) && v !== null));
    if (!Object.entries(datos).every(([k, v]) => valeGuardar(k, v))) return 'El archivo está dañado. No se ha cambiado nada.';
    return { fecha: /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) ? c.fecha : null, datos };
  }
  // Sustituye lo guardado por lo de la copia. Si algo falla (por ejemplo, no cabe), lo deja como estaba.
  function ponerCopia(datos) {
    const claves = Object.keys(COPIA).map((k) => 'panel2:' + k), antes = claves.map((k) => localStorage.getItem(k));
    try {
      claves.forEach((k) => localStorage.removeItem(k));
      Object.entries(datos).forEach(([k, v]) => localStorage.setItem('panel2:' + k, JSON.stringify(v)));
      return true;
    } catch (e) {
      claves.forEach((k) => localStorage.removeItem(k));
      claves.forEach((k, i) => { if (antes[i] !== null) localStorage.setItem(k, antes[i]); });
      return false;
    }
  }
  function prepararCopia() {
    const archivo = $('#copia-archivo'), estadoTxt = $('#copia-estado');
    const decir = (texto, mal = false) => { estadoTxt.textContent = texto; estadoTxt.classList.toggle('mal', mal); };
    $('#copia-crear').addEventListener('click', () => {
      const copia = crearCopia(), nombre = `panel-de-vida-${copia.fecha}.json`;
      const url = URL.createObjectURL(new Blob([JSON.stringify(copia, null, 1)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = nombre; estadoTxt.after(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 6e4);
      decir(`Copia creada: busca «${nombre}» en tus descargas. Lleva tus datos personales sin contraseña: no se la pases a nadie.`);
    });
    $('#copia-restaurar').addEventListener('click', () => { archivo.value = ''; archivo.click(); });
    archivo.addEventListener('change', async () => {
      const f = archivo.files[0];
      if (!f) return;
      const c = f.size > 2e7 ? 'Ese archivo es demasiado grande para ser una copia de este panel.' : leerCopia(await f.text().catch(() => ''));
      if (typeof c === 'string') { decir(c, true); return; }
      const dia = c.fecha ? ` del ${fechaCorta(desdeIso(c.fecha))} de ${c.fecha.slice(0, 4)}` : '';
      if (!await confirmar('¿Restaurar esta copia?', `Lo que hay ahora en este dispositivo se cambiará por la copia${dia}.${NUBE.activo() ? ' También cambiará en tus otros dispositivos.' : ''} No se puede deshacer.`, 'Restaurar')) return;
      if (!ponerCopia(c.datos)) { decir('No se ha podido guardar la copia en este navegador. Todo sigue como estaba.', true); return; }
      try { sessionStorage.setItem('panel2:restaurada', '1'); } catch (e) {}
      location.reload();
    });
    try { if (sessionStorage.getItem('panel2:restaurada')) { sessionStorage.removeItem('panel2:restaurada'); avisar('Copia restaurada', 4000); } } catch (e) {}
  }

  // ── Sincronizar dispositivos ─────────────────────────────────────────
  // La parte que cifra, compara y envía está en js/sync.js. Aquí, lo que se ve.
  const FALLOS_NUBE = {
    'sin-conexion': 'Sin conexión. Lo que apuntes se enviará cuando vuelva.',
    'sin-sesion': 'Hay que volver a entrar con Google.',
    servidor: 'La base de datos no responde. Lo intentaré de nuevo.',
    lleno: 'No cabe más en la nube. Lo nuevo se queda solo en este dispositivo.',
    'sin-sitio': 'Este navegador no tiene sitio para guardar lo que llega.',
    'datos-danados': 'Hay datos que no se entienden y no los he tocado. Haz una copia de seguridad y pide ayuda.',
    'clave-mala': 'Esa clave no abre tus datos. Revisa que esté bien copiada.',
    'clave-corta': 'La clave tiene 26 letras y números. Revisa que esté entera.',
    'ya-hay-clave': 'Otro dispositivo acaba de crear la clave. Escríbela aquí.',
    'no-hay-clave': 'Ya no hay datos en la nube. Empieza de nuevo.',
    'no-entro': 'No se ha terminado de entrar con Google. No ha cambiado nada.',
  };
  const NOMBRES_DATO = { ajustes: 'Tu nombre y tu ciudad', sinEjemplos: 'Datos de ejemplo', nota: 'La nota', orden: 'Orden de las secciones', secciones: 'Sección encendida', nombres: 'Nombre de sección', calElegidos: 'Calendario que se ve', vence: 'Marcado en «Lo que vence»', tiposVence: 'Tipo de vencimiento', venceLista: 'Vencimiento', habitosLista: 'Hábito', personas: 'Cumpleaños', objetivosLista: 'Objetivo', huchasLista: 'Hucha', suscripcionesLista: 'Suscripción', garaje: 'Garaje', gastos: 'Gasto', habitos: 'Días de un hábito' };
  const NOMBRES_CAMPO = { que: 'Qué', nombre: 'Nombre', fecha: 'Fecha', importe: 'Importe', concepto: 'Concepto', categoria: 'Categoría', precio: 'Precio', cobro: 'Próximo cobro', tengo: 'Ahorrado', hecho: 'Llevas', meta: 'Meta', nota: 'Nota', detalle: 'Detalle', tipo: 'Tipo', cumple: 'Cumpleaños', ciudad: 'Ciudad', color: 'Color', icono: 'Icono', km: 'Kilómetros', itv: 'ITV', matricula: 'Matrícula', hasta: 'Plazo', dias: 'Días', lat: '', lon: '', id: '' };
  function contarDato(v, otro) {
    if (v === undefined) return 'Borrado';
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (typeof v !== 'object') return String(v) || '(vacío)';
    if (Array.isArray(v)) return v.map((id) => (SECCIONES.find((x) => x[0] === id) || [0, id])[1]).join(', ');
    const valor = (x) => (x === undefined || x === null || x === '' ? '(vacío)' : /^\d{4}-\d{2}-\d{2}$/.test(x) ? `${fechaCorta(desdeIso(x))} de ${x.slice(0, 4)}` : typeof x === 'number' ? nf2.format(x).replace(/,00$/, '') : Array.isArray(x) ? `${x.length} apuntes` : typeof x === 'object' ? Object.values(x).filter((y) => typeof y !== 'object').join(', ') : String(x));
    const campos = [...new Set([...Object.keys(v), ...Object.keys(otro && typeof otro === 'object' ? otro : {})])].filter((k) => NOMBRES_CAMPO[k] !== '' && !(otro && typeof otro === 'object' && NUBE.igual(v[k], otro[k])));
    return campos.map((k) => (/^\d{4}-\d{2}-\d{2}$/.test(k) ? `${fechaCorta(desdeIso(k))}: ${v[k] === 1 ? 'hecho' : v[k] === 0 ? 'sin hacer' : 'sin marcar'}` : `${NOMBRES_CAMPO[k] || k}: ${valor(v[k])}`)).join('\n');
  }
  function tituloDato({ id, mio, suyo }) {
    const [clave, ...resto] = id.split('/'), x = mio && typeof mio === 'object' ? mio : suyo && typeof suyo === 'object' ? suyo : {};
    const base = clave === 'habitos' ? (HABITOS.todos().find((h) => h.id === resto.slice(0, -1).join('/')) || {}).nombre : clave === 'secciones' || clave === 'nombres' ? (SECCIONES.find((s) => s[0] === resto[0]) || [])[1] : '';
    const nombre = base || x.que || (clave !== 'ajustes' && x.nombre) || x.concepto || '';
    return NOMBRES_DATO[clave] + (nombre ? `: ${nombre}` : '');
  }
  function prepararNube() {
    const caja = $('#nube-seccion'), cuerpo = $('#nube-cuerpo'), linea = $('#nube-linea');
    if (!NUBE.disponible()) return;
    caja.hidden = false;
    $('#ajustes-donde').textContent = 'Todo se guarda en este navegador y, si activas la sincronización, también cifrado en la nube.';
    let mal = '', nueva = '', enNube = null, verClave = false, ocupado = false, ultimaTecla = 0;
    ['input', 'keydown'].forEach((t) => document.addEventListener(t, () => { ultimaTecla = Date.now(); }, true));
    // El panel se recarga para enseñar lo que llega: solo si no estás escribiendo ni tienes una ventana abierta
    const puedoCambiar = () => !$('dialog[open]') && $('#personalizar').hidden && Date.now() - ultimaTecla > 2000 && (document.hidden || !document.activeElement.matches('input, textarea, select'));
    NUBE.preparar({ puedoCambiar, validar: valeGuardar, recargar: () => { try { sessionStorage.setItem('panel2sync:llegado', '1'); } catch (e) {} location.reload(); } });
    try { if (sessionStorage.getItem('panel2sync:llegado')) { sessionStorage.removeItem('panel2sync:llegado'); avisar('Al día con tus otros dispositivos'); } } catch (e) {}

    const frase = () => {
      const s = NUBE.situacion(), n = NUBE.cuantos(), k = NUBE.conflictos().length;
      const faltan = n ? ` ${n === 1 ? 'Hay 1 cambio pendiente' : `Hay ${num(n)} cambios pendientes`}.` : '';
      if (k) return [`${k === 1 ? 'Hay 1 dato distinto' : `Hay ${k} datos distintos`} en tus dispositivos: elige`, 'mal'];
      if (s.estado === 'fallo') return [(FALLOS_NUBE[s.motivo] || FALLOS_NUBE.servidor) + faltan, s.motivo === 'sin-conexion' ? 'espera' : 'mal'];
      if (s.estado === 'esperando') return ['Hay novedades: las verás cuando termines de escribir.', 'espera'];
      if (n || s.estado !== 'bien') return [n ? faltan.trim() : 'Sincronizando…', 'espera'];
      return ['Sincronizado', 'bien'];
    };
    function pintarLinea() {
      linea.hidden = !NUBE.activo();
      if (linea.hidden) return;
      let f; try { f = frase(); } catch (e) { f = [FALLOS_NUBE['datos-danados'], 'mal']; }
      linea.className = 'nube-linea ' + f[1]; linea.textContent = f[0];
      const t = $('#nube-frase'); if (t) { t.textContent = f[0]; t.className = 'ajustes-nota ' + f[1]; }
    }
    const nota = (t) => `<p class="ajustes-nota">${t}</p>`;
    const boton = (que, txt, clase = 'suave') => `<button type="button" class="boton boton-${clase}" data-nube="${que}" ${ocupado ? 'disabled' : ''}>${txt}</button>`;
    const botones = (...b) => `<div class="copia-botones">${b.join('')}</div>`;
    const quien = () => `Has entrado como <strong>${esc(NUBE.sesion().correo)}</strong>.`;
    function pintar() {
      let h;
      if (!NUBE.sesion()) h = nota('Lo que apuntes en un dispositivo aparecerá en los demás. Es opcional. Tus datos se cifran aquí antes de salir y nadie más puede leerlos.') + botones(boton('entrar', 'Entrar con Google', 'fuerte'));
      else if (!NUBE.clave() && enNube === null) h = nota('Mirando si ya tienes datos en la nube…') + botones(boton('mirar', 'Probar otra vez'), boton('salir', 'Salir'));
      else if (!NUBE.clave() && !enNube) {
        nueva = nueva || NUBE.crearClave();
        h = nota(`${quien()} Esta es tu <strong>clave de sincronización</strong>. Te la pediré una vez en cada dispositivo nuevo. Guárdala en tu gestor de contraseñas o en papel: <strong>nadie puede recuperarla por ti</strong>.`)
          + `<output class="nube-clave">${NUBE.enseñarClave(nueva)}</output>` + botones(boton('copiar', 'Copiar la clave'), boton('salir', 'Salir'))
          + `<label class="interruptor nube-guardada"><span>La he guardado en un sitio seguro</span><input type="checkbox" role="switch" id="nube-guardada"></label>`
          + botones(boton('estrenar', 'Empezar a sincronizar', 'fuerte'));
      } else if (!NUBE.clave()) h = nota(`${quien()} Escribe tu clave de sincronización. La puedes ver en otro dispositivo ya conectado: Ajustes → Ver mi clave.`)
          + `<form id="nube-form"><input id="nube-escrita" aria-label="Clave de sincronización" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" placeholder="XXXXX-XXXXX-…"></form>`
          + botones(boton('unir', 'Unir este dispositivo', 'fuerte'), boton('salir', 'Salir')) + `<button type="button" class="enlace" data-nube="perdida">He perdido la clave</button>`;
      else {
        const s = NUBE.situacion();
        h = `<p class="ajustes-nota" id="nube-frase" role="status"></p>` + nota(quien())
          + NUBE.conflictos().map((c, i) => `<div class="nube-conflicto" data-i="${i}"><strong>${esc(tituloDato(c))}</strong><p>Ha cambiado en dos dispositivos. ¿Con cuál te quedas?</p>
            <div class="nube-dos"><div><small>En este</small><pre>${esc(contarDato(c.mio, c.suyo))}</pre>${boton('mio', 'Dejar este')}</div><div><small>En el otro</small><pre>${esc(contarDato(c.suyo, c.mio))}</pre>${boton('suyo', 'Dejar el otro')}</div></div>
            ${c.id === 'nota' && c.mio && c.suyo ? botones(boton('juntar', 'Guardar las dos notas juntas')) : ''}</div>`).join('')
          + (verClave ? `<output class="nube-clave">${NUBE.enseñarClave(NUBE.clave())}</output>` : '')
          + botones(s.motivo === 'sin-sesion' ? boton('entrar', 'Entrar con Google', 'fuerte') : boton('ahora', 'Sincronizar ahora'), boton('ver', verClave ? 'Ocultar mi clave' : 'Ver mi clave'))
          + `<div class="nube-pie"><button type="button" class="enlace" data-nube="dejar">Dejar de sincronizar aquí</button><button type="button" class="enlace" data-nube="borrar">Borrar todo de la nube</button></div>`;
      }
      cuerpo.innerHTML = h + `<p class="modal-error" role="alert">${esc(mal)}</p>`;
      pintarLinea();
    }
    const mirar = async () => { enNube = null; pintar(); enNube = !!await NUBE.comprobador(); };
    const alNube = (texto, si) => confirmar('¿Borrar todo de la nube?', texto, si);
    const ACCIONES = {
      entrar: () => NUBE.entrar(),
      mirar,
      copiar: async () => { try { await navigator.clipboard.writeText(NUBE.enseñarClave(nueva)); avisar('Clave copiada'); } catch (e) { mal = 'No he podido copiarla. Apúntala a mano.'; } },
      estrenar: async () => {
        if (!$('#nube-guardada').checked) { mal = 'Guarda la clave y marca la casilla.'; return; }
        try { await NUBE.estrenarClave(nueva); } catch (e) { if (e.motivo === 'ya-hay-clave') enNube = true; throw e; }
        nueva = ''; NUBE.sincronizar(true);
      },
      unir: async () => {
        const escrita = $('#nube-escrita').value;
        const clave = await NUBE.probarClave(escrita);
        if (NUBE.hayAqui() && await NUBE.hayEnNube() && !await confirmar('¿Qué hago con lo de este dispositivo?', 'Aquí ya hay cosas apuntadas y en la nube también. Puedo juntarlo todo, y si algo no coincide te preguntaré. Si cancelas, me quedo solo con lo de la nube y lo de aquí se borra.', 'Juntarlo todo')) {
          if (!await confirmar('¿Borrar lo de este dispositivo?', 'Se cambiará por lo que tienes en la nube. No se puede deshacer.', 'Usar lo de la nube')) return;
          NUBE.usarClave(clave); NUBE.vaciarAqui(); location.reload(); return;
        }
        NUBE.usarClave(clave); NUBE.sincronizar(true);
      },
      perdida: async () => {
        if (!await alNube('Sin la clave no se puede leer lo que hay en la nube, ni yo ni nadie. Si la ves en otro dispositivo conectado, cancela y úsala. Si no, borro lo de la nube y empiezas con una clave nueva. Lo de tus dispositivos no se borra.', 'Borrar y empezar')) return;
        await NUBE.borrarNube(); enNube = null; avisar('Borrado. Entra otra vez con Google.');
      },
      ahora: () => NUBE.sincronizar(true),
      ver: () => { verClave = !verClave; },
      salir: () => { NUBE.salir(); enNube = null; nueva = ''; },
      dejar: async () => {
        const n = NUBE.cuantos();
        if (!await confirmar('¿Dejar de sincronizar aquí?', `Tus datos se quedan en este dispositivo y en la nube, pero dejarán de ir a la par.${n ? ' Hay cambios sin enviar: no llegarán a los demás.' : ''} Para volver necesitarás tu clave.`, 'Dejar de sincronizar')) return;
        ACCIONES.salir();
      },
      borrar: async () => {
        if (!await alNube('Se borran tu cuenta de sincronización y todo lo guardado en la nube. Cada dispositivo conserva lo que tiene, pero dejarán de ir a la par. No se puede deshacer.', 'Borrar todo')) return;
        await NUBE.borrarNube(); enNube = null; avisar('Borrado de la nube');
      },
    };
    const hacer = async (que, el) => {
      if (ocupado) return;
      mal = '';
      const caso = el && el.closest('.nube-conflicto');
      if (caso) {
        const c = NUBE.conflictos()[caso.dataset.i];
        if (c) NUBE.resolver(c.id, que === 'mio' ? c.mio : que === 'suyo' ? c.suyo : `${c.mio}\n\n${c.suyo}`);
        pintar(); NUBE.sincronizar(true); return;
      }
      ocupado = true; $$('[data-nube]', cuerpo).forEach((b) => { b.disabled = true; });
      try { await ACCIONES[que](); } catch (e) { mal = FALLOS_NUBE[e.motivo] || FALLOS_NUBE.servidor; if (!e.motivo) console.error(e); }
      ocupado = false; pintar();
    };
    cuerpo.addEventListener('click', (ev) => { const b = ev.target.closest('[data-nube]'); if (b) hacer(b.dataset.nube, b); });
    cuerpo.addEventListener('submit', (ev) => { ev.preventDefault(); hacer('unir'); });
    const abrirAqui = () => { $('#abrir-ajustes').click(); $('#nube-titulo').scrollIntoView({ block: 'start' }); };
    linea.addEventListener('click', () => { pintar(); abrirAqui(); });
    let antes = '';
    NUBE.alCambiar((s) => {
      const ahora = s.estado + (s.motivo || '') + NUBE.conflictos().length;
      if (ahora !== antes && !ocupado && !$('#nube-escrita')) pintar(); else pintarLinea();
      antes = ahora;
    });

    // Cuándo se sincroniza: al abrir, al cambiar algo, al volver al panel, al recuperar la conexión y cada 15 segundos si se está viendo
    let reloj, ultima = 0;
    const ya = () => { clearTimeout(reloj); ultima = Date.now(); return NUBE.sincronizar(); };
    hayCambios = () => { if (!NUBE.activo()) return; pintarLinea(); clearTimeout(reloj); reloj = setTimeout(ya, 1200); };
    document.addEventListener('visibilitychange', ya);
    window.addEventListener('online', ya);
    setInterval(() => {
      const s = NUBE.situacion(), espera = s.estado === 'esperando' ? 3e3 : s.estado === 'fallo' && s.motivo !== 'sin-conexion' ? 6e4 : 15e3;
      if (!document.hidden && Date.now() - ultima >= espera) ya();
    }, 3e3);
    // Si otra pestaña cambia los datos, lo que hay en esta ya es viejo: se recarga antes de que lo guarde encima
    window.addEventListener('storage', (ev) => {
      if (!NUBE.activo() || !ev.key || !NUBE.CLAVES.includes(ev.key.replace(/^panel2:/, ''))) return;
      const espera = setInterval(() => { if (puedoCambiar()) { clearInterval(espera); location.reload(); } }, 300);
    });
    ACCIONES.volver = async () => { await NUBE.terminarEntrada(); if (NUBE.activo()) NUBE.sincronizar(true); else await mirar(); };
    pintar();
    // Los botones de Ajustes se preparan después: al volver de Google se espera a que estén
    if (NUBE.vuelve) setTimeout(() => { abrirAqui(); hacer('volver'); }); else if (NUBE.activo()) ya();
    abrirNube = () => { if (ocupado || NUBE.vuelve && !NUBE.sesion()) return; if (NUBE.sesion() && !NUBE.clave() && enNube === null) hacer('mirar'); else pintar(); };
  }

  // ── Google Calendar ──────────────────────────────────────────────────
  let googleOcupado = false;
  let abrirGoogle = () => {}; // abre Ajustes en este apartado
  const FALLOS_GOOGLE = {
    'no-disponible': 'La conexión con Google solo funciona en la dirección publicada del panel.',
    'sin-conexion': 'No he podido hablar con Google. Comprueba la conexión y prueba otra vez.',
    'ventana-bloqueada': 'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes en esta página y prueba otra vez.',
    cancelado: 'No se ha terminado de dar el permiso en Google. No ha cambiado nada.',
    denegado: 'Google no ha dado el permiso. No ha cambiado nada.',
    incompleto: 'Faltan permisos. Prueba otra vez y marca las dos casillas que enseña Google.',
    caducado: 'El permiso de Google ha caducado. Pulsa «Actualizar».',
    'sin-acceso': 'Google no deja leer el calendario. Comprueba que la API de Google Calendar está activada.',
    google: 'Google ha dado un error. Prueba otra vez dentro de un rato.',
  };
  function pintarGoogle(mensaje) {
    const si = conGoogle(), G2 = window.GOOGLE_CAL;
    const puede = G2.listoParaUsar() && G2.direccionValida();
    const act = si ? desdeIso(CAL.actualizado) : null;
    $('#google-texto').textContent = mensaje || (googleOcupado ? 'Leyendo tu agenda…'
      : si ? `Conectado${CAL.cuenta ? ' con ' + CAL.cuenta : ''}. Leído ${cuando(diasEntre(HOY, act))} a las ${hm(act)}.`
      : !G2.listoParaUsar() ? 'Todavía no se puede conectar: falta crear el identificador del panel en Google.'
      : !puede ? FALLOS_GOOGLE['no-disponible']
      : 'Enseña aquí tu agenda de verdad. El panel solo puede leerla, y se guarda en este navegador.');
    const b = $('#google-boton');
    b.textContent = si ? 'Actualizar' : 'Conectar Google Calendar';
    b.disabled = googleOcupado || !puede;
    $('#google-quitar').hidden = !si;
    $('#google-quitar').disabled = googleOcupado;
    pintarElegirCalendarios();
  }
  function pintarElegirCalendarios() {
    const lista = conGoogle() && Array.isArray(CAL.disponibles) ? CAL.disponibles : [], si = calElegidos(), caja = $('#google-lista');
    $('#google-calendarios').hidden = !conGoogle();
    $('#google-lista-nota').textContent = lista.length ? 'Los que apagues dejan de leerse y sus eventos se borran de este dispositivo. En tu Google Calendar no cambia nada.' : 'Pulsa «Actualizar» una vez y aquí podrás elegirlos.';
    const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.calendario : null;
    caja.innerHTML = lista.map((c) => `<label class="interruptor"><span><i style="background:${colorVar(c.color)}"></i>${esc(c.nombre)}</span><input type="checkbox" role="switch" data-calendario="${esc(c.clave)}" ${(typeof si[c.clave] === 'boolean' ? si[c.clave] : c.enGoogle) ? 'checked' : ''} ${googleOcupado ? 'aria-disabled="true"' : ''}></label>`).join('');
    if (foco) { const b = $$('input', caja).find((x) => x.dataset.calendario === foco); if (b) b.focus({ preventScroll: true }); }
  }
  async function cambiarCalendario(clave, ver) {
    if (googleOcupado) { pintarElegirCalendarios(); return; } // se está leyendo: el interruptor vuelve a como estaba
    const guardar = (v) => almacen.guardar('calElegidos', { ...calElegidos(), [clave]: v });
    const { nombre } = CAL.disponibles.find((c) => c.clave === clave);
    guardar(ver);
    if (!ver) {
      const agenda = soloElegidos(CAL);
      almacen.guardar('google', agenda); ponerAgenda(agenda); pintarGoogle();
      avisar(`«${nombre}» ya no se lee`);
    } else if (!await leerGoogle()) { guardar(false); pintarElegirCalendarios(); }
  }
  function ponerAgenda(agenda) {
    CAL = agenda;
    montarEventos();
    pintarLateral(); pintarHoy(TIEMPO); pintarCalendario(); pintarSalud(); pintarGente(); pintarDatos(); contarNumeros();
  }
  // Devuelve si se ha leído. Con «callado» solo se actualiza si el permiso sigue vigente, y no se avisa de los fallos
  async function leerGoogle(callado = false) {
    const G2 = window.GOOGLE_CAL;
    if (googleOcupado || callado && !G2.vigente()) return;
    let mensaje = '', bien = false;
    googleOcupado = true; pintarGoogle(); if (!callado) pintarCalendario();
    try {
      if (!G2.vigente()) { await G2.preparar(); await G2.pedirPermiso(conGoogle() ? CAL.cuenta : ''); }
      // De tres meses atrás a seis por delante, con las semanas de los bordes completas
      const desde = new Date(HOY.getFullYear(), HOY.getMonth() - 3, 1), hasta = new Date(HOY.getFullYear(), HOY.getMonth() + 7, 0);
      const { fallidos, ...agenda } = await G2.leer(masDias(desde, -6), masDias(hasta, 7), calElegidos());
      Object.assign(agenda, { desde: iso(desde), hasta: iso(hasta) });
      almacen.guardar('google', agenda);
      googleOcupado = false; bien = true; ponerAgenda(agenda);
      if (!callado) avisar(fallidos ? 'Agenda actualizada, salvo algún calendario' : 'Agenda actualizada');
    } catch (e) {
      if (!callado) { mensaje = FALLOS_GOOGLE[e.motivo] || FALLOS_GOOGLE.google; if (!$('#modal-ajustes').open) avisar(mensaje, 6000); }
    }
    googleOcupado = false; pintarGoogle(mensaje); pintarCalendario();
    return bien;
  }
  function prepararGoogle() {
    const G2 = window.GOOGLE_CAL;
    $('#google-boton').addEventListener('click', () => leerGoogle());
    $('#google-lista').addEventListener('change', (ev) => cambiarCalendario(ev.target.dataset.calendario, ev.target.checked));
    $('#google-quitar').addEventListener('click', async () => {
      if (!await confirmar('¿Desconectar Google Calendar?', 'La agenda leída se borrará de este navegador. En tu Google Calendar no cambia nada.', 'Desconectar')) return;
      G2.olvidar(); almacen.borrar('google'); ponerAgenda(CAL_DE_PARTIDA); pintarGoogle();
    });
    if (conGoogle()) G2.preparar().catch(() => {});
    // Al volver al panel, si el permiso sigue vigente, se vuelve a leer solo
    document.addEventListener('visibilitychange', () => { if (!document.hidden && conGoogle() && Date.now() - desdeIso(CAL.actualizado) > 5 * 6e4) leerGoogle(true); });
    pintarGoogle();
  }

  // ── Garaje ───────────────────────────────────────────────────────────
  // Una ficha por vehículo. La próxima ITV, el cobro del seguro y la próxima revisión salen solos en «Lo que vence»
  // (citasGaraje): se guardan una sola vez, aquí. En «itvs» y «revisiones» va el histórico.
  const RESULTADOS_ITV = { favorable: 'Favorable', leves: 'Favorable con defectos leves', desfavorable: 'Desfavorable', negativa: 'Negativa' };
  const CADA_CUANTO = { 'año': 'Año', semestre: 'Seis meses', trimestre: 'Tres meses', mes: 'Mes' };
  const AVISO_KM = 1000; // la revisión por kilómetros se avisa cuando faltan menos
  const enKm = (n) => `${num(n)} km`;
  const esFecha = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const conAnio = (s) => `${fechaCorta(desdeIso(s))} ${s.slice(0, 4)}`;
  const precioSeguro = (s) => (s.precio === null || s.precio === undefined ? '' : `${eur(s.precio, !Number.isInteger(s.precio))} ${s.cada === 'semestre' ? 'cada seis meses' : s.cada === 'trimestre' ? 'cada tres meses' : `al ${s.cada}`}`);
  const quedanKm = (v) => (v.revKm && Number.isFinite(v.km) ? v.revKm - v.km : null);
  const porFecha = (lista) => [...(lista || [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const vehiculo = (id) => GARAJE.todos().find((v) => v.id === id);

  // Lo que el garaje pone en «Lo que vence». El id del seguro lleva la fecha: así, el cobro siguiente vuelve a salir pendiente.
  function citasGaraje() {
    if (!activa('garaje')) return [];
    return GARAJE.todos().flatMap((v) => {
      const cita = (clase, que, fecha, detalle, cola = '') => ({ id: `garaje:${v.id}:${clase}${cola}`, que: `${que} · ${v.nombre}`, fecha, detalle, tipo: 'coche', vehiculo: v.id, clase });
      const cobro = v.seguro ? iso(proximoCobro(v.seguro)) : null;
      return [
        v.itv && cita('itv', 'ITV', v.itv, v.matricula),
        cobro && cita('seguro', 'Seguro', cobro, [v.seguro.compania, precioSeguro(v.seguro)].filter(Boolean).join(' · '), `:${cobro}`),
        v.revFecha && cita('rev', 'Revisión', v.revFecha, v.revKm ? `O al llegar a los ${enKm(v.revKm)}` : ''),
      ].filter(Boolean);
    });
  }

  // Lo próximo de cada vehículo: { titulo, texto, pie, nivel }
  function proximoVehiculo(v) {
    const dia = (f) => { const n = diasEntre(HOY, desdeIso(f)); return { texto: conAnio(f), pie: cuando(n), nivel: n < 0 ? 'mal' : n <= 31 ? 'pronto' : '' }; };
    const km = quedanKm(v), rev = v.revFecha ? dia(v.revFecha) : { texto: 'Sin apuntar', pie: '', nivel: '' };
    if (v.revKm) {
      const faltan = km === null ? '' : km > 0 ? `faltan ${enKm(km)}` : km === 0 ? 'ya toca' : `pasada por ${enKm(-km)}`;
      if (v.revFecha) rev.pie += ` · o a los ${enKm(v.revKm)}${km !== null && km < AVISO_KM ? ` (${faltan})` : ''}`;
      else { rev.texto = `A los ${enKm(v.revKm)}`; rev.pie = faltan; }
      if (km !== null && km <= 0) rev.nivel = 'mal'; else if (km !== null && km < AVISO_KM && !rev.nivel) rev.nivel = 'pronto';
    }
    return [
      { titulo: 'ITV', ...(v.itv ? dia(v.itv) : { texto: 'Sin apuntar', pie: '', nivel: '' }) },
      { titulo: 'Seguro', ...(v.seguro ? dia(iso(proximoCobro(v.seguro))) : { texto: 'Sin apuntar', pie: '', nivel: '' }) },
      { titulo: 'Revisión', ...rev },
    ];
  }

  const lineaVehiculo = (v) => [v.anio, Number.isFinite(v.km) ? enKm(v.km) : ''].filter(Boolean).join(' · ');
  function pintarGaraje() {
    const el = $('#garaje'), lista = GARAJE.todos();
    el.innerHTML = cabecera('garaje', 'Garaje', `<div class="t-acciones">${lista.length > 1 ? chip(`${lista.length} vehículos`) : ''}<button class="boton boton-fuerte" data-nuevo>${ico('mas')}Vehículo</button></div>`) +
      (lista.length ? '' : '<div class="vacio-tarjeta"><p>Aún no hay vehículos. Añade el primero y su ITV, su seguro y sus revisiones saldrán también en «Lo que vence».</p></div>') +
      `<ul class="gar-lista">${lista.map((v, i) => `<li style="--i:${i}"><button type="button" class="gar-coche" data-editar="${esc(v.id)}" aria-label="Abrir la ficha de ${esc(v.nombre)}">
          <span class="gar-cab"><span class="gar-logo" style="--c:${colorVar(v.color)}">${ico('coche')}</span><span class="gar-nombre"><b>${esc(v.nombre)}</b><small>${esc(lineaVehiculo(v))}</small></span>${v.matricula ? `<span class="matricula">${esc(v.matricula)}</span>` : ''}</span>
          <span class="gar-datos">${proximoVehiculo(v).map((d) => `<span class="${d.nivel}"><small>${d.titulo}</small><b>${d.texto}</b>${d.pie ? `<em>${d.pie}</em>` : ''}</span>`).join('')}</span>
        </button></li>`).join('')}</ul>`;
    conectarLista(el, (id) => (id ? abrirFicha(id) : abrirVehiculo()));
  }

  // ── La ficha: se lee todo, y cada apartado tiene su botón para cambiarlo
  let fichaAbierta = null;
  function abrirFicha(id) {
    fichaAbierta = id; pintarFicha();
    const m = $('#modal-ficha');
    if (!m.open) m.showModal();
    m.scrollTop = 0;
  }
  function pintarFicha() {
    const m = $('#modal-ficha'), v = vehiculo(fichaAbierta);
    if (!v) { if (m.open) m.close(); return; }
    $('#ficha-titulo').textContent = v.nombre;
    const [itv, , rev] = proximoVehiculo(v), s = v.seguro;
    const boton = (clase, texto, icono = 'lapiz') => `<button type="button" class="boton boton-suave" data-abrir="${clase}">${ico(icono)}${texto}</button>`;
    const dato = (d) => `<p class="ficha-dato ${d.nivel}"><b>${d.texto}</b>${d.pie ? `<span>${d.pie}</span>` : ''}</p>`;
    const historico = (clase, lista, titulo, linea) => (lista && lista.length ? `<h5>Histórico</h5><ul class="ficha-historico">${porFecha(lista).map((r) => `<li><button type="button" data-abrir="${clase}" data-registro="${esc(r.id)}" aria-label="Editar ${titulo} del ${conAnio(r.fecha)}"><b>${conAnio(r.fecha)}</b><span>${linea(r).filter(Boolean).map(esc).join(' · ')}</span>${ico('lapiz')}</button></li>`).join('')}</ul>` : '');
    $('#ficha-cuerpo').innerHTML = `
      <div class="ficha-datos">${v.matricula ? `<span class="matricula">${esc(v.matricula)}</span>` : ''}${v.anio ? `<span>Año ${v.anio}</span>` : ''}<span>${Number.isFinite(v.km) ? `${enKm(v.km)}${v.kmFecha ? ` <small>(${conAnio(v.kmFecha)})</small>` : ''}` : 'Sin kilómetros'}</span></div>
      <div class="ficha-botones">${boton('km', 'Apuntar kilómetros', 'subir')}${boton('datos', 'Editar datos')}</div>
      <section class="ajustes-secciones"><h4>ITV</h4>${dato(itv)}
        <div class="ficha-botones">${boton('itvHecha', 'ITV hecha', 'check')}${boton('itv', v.itv ? 'Cambiar fecha' : 'Próxima fecha', 'calendario')}</div>
        ${historico('itvHecha', v.itvs, 'la ITV', (r) => [RESULTADOS_ITV[r.resultado], r.km !== null && r.km !== undefined && enKm(r.km), r.nota])}</section>
      <section class="ajustes-secciones"><h4>Seguro</h4>${s ? `<p class="ficha-dato ${proximoVehiculo(v)[1].nivel}"><b>${esc(s.compania)}</b><span>${precioSeguro(s)}</span><span>Próximo cobro: ${conAnio(iso(proximoCobro(s)))}, ${proximoVehiculo(v)[1].pie}</span></p>${s.coberturas ? `<p class="ficha-texto">${esc(s.coberturas)}</p>` : ''}` : '<p class="ficha-dato"><b>Sin apuntar</b></p>'}
        <div class="ficha-botones">${s ? boton('seguro', 'Editar seguro') : boton('seguro', 'Añadir seguro', 'mas')}</div></section>
      <section class="ajustes-secciones"><h4>Revisiones</h4>${dato(rev)}
        <div class="ficha-botones">${boton('revHecha', 'Revisión hecha', 'check')}${boton('rev', v.revFecha || v.revKm ? 'Cambiar próxima' : 'Próxima revisión', 'calendario')}</div>
        ${historico('revHecha', v.revisiones, 'la revisión', (r) => [r.trabajo, r.km !== null && r.km !== undefined && enKm(r.km), r.coste !== null && r.coste !== undefined && eur(r.coste, !Number.isInteger(r.coste))])}</section>
      ${v.notas ? `<section class="ajustes-secciones"><h4>Notas</h4><p class="ficha-texto">${esc(v.notas)}</p></section>` : ''}`;
  }
  const garajeCambia = () => { pintarGaraje(); pintarFicha(); pintarVence(); pintarHoy(TIEMPO); };

  const abrirVehiculo = ventana('vehiculo', GARAJE, {
    nuevo: 'Nuevo vehículo', editar: 'Editar vehículo', borrar: '¿Borrar este vehículo?', guardado: 'Vehículo guardado', anadido: 'Vehículo añadido', borrado: 'Vehículo borrado',
    alNacer: () => ({}),
    alAbrir: (v) => ({ ...v, km: Number.isFinite(v.km) ? num(v.km) : '' }),
    leer(d, antes) {
      const km = d.km ? Math.round(leerNumero(d.km)) : null, anio = d.anio ? Number(d.anio) : null;
      if (!d.marca) return 'Escribe la marca.';
      if (anio !== null && !(Number.isInteger(anio) && anio >= 1900 && anio <= HOY.getFullYear() + 1)) return 'Escribe el año con cuatro cifras, o déjalo vacío.';
      if (km !== null && !(km >= 0)) return 'Pon los kilómetros en número, por ejemplo 84.500.';
      const kmFecha = km === null ? null : antes && antes.km === km ? antes.kmFecha || null : iso(HOY);
      return { nombre: [d.marca, d.modelo].filter(Boolean).join(' '), marca: d.marca, modelo: d.modelo, anio, matricula: d.matricula.toUpperCase(), km, kmFecha, notas: d.notas };
    },
    pintar: () => garajeCambia(),
    despues: (id) => abrirFicha(id), // para seguir con la ITV y el seguro
  });

  // ── Los demás apartados comparten una ventana. Cada clase dice sus campos y qué cambia en el vehículo.
  const campo = (nombre, texto, extra = '') => `<label>${texto}<input name="${nombre}" autocomplete="off" ${extra}></label>`;
  const campoFecha = (nombre, texto) => campo(nombre, texto, 'type="date"');
  const campoNumero = (nombre, texto, ejemplo) => campo(nombre, texto, `inputmode="decimal" maxlength="12" placeholder="${ejemplo}"`);
  const campoTexto = (nombre, texto, ejemplo, max) => `<label>${texto}<textarea name="${nombre}" rows="3" maxlength="${max}" placeholder="${ejemplo}"></textarea></label>`;
  const campoLista = (nombre, texto, valores) => `<label>${texto}<select name="${nombre}">${Object.entries(valores).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>`;
  const dos = (...c) => `<div class="modal-dos">${c.join('')}</div>`;
  const nota = (t) => `<p class="ajustes-nota">${t}</p>`;
  const numeroODefecto = (s) => (s ? leerNumero(s) : null); // vacío → null; mal escrito → NaN
  const kmLeidos = (s) => (s ? Math.round(leerNumero(s)) : null);
  const enCampo = (n) => (n === null || n === undefined ? '' : cifra(n));
  // Los kilómetros de un registro ponen al día los del vehículo si son más
  const subirKm = (v, km, fecha) => (km !== null && km > (v.km ?? -1) ? { km, kmFecha: fecha } : {});
  const conRegistro = (lista, r, datos) => (r ? lista.map((x) => (x.id === r.id ? { ...x, ...datos } : x)) : [...(lista || []), { ...datos, id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }]);
  // ¿La fecha que había apuntada es la que se acaba de cumplir? Al añadir una antigua al histórico, la próxima no se toca.
  const cumplida = (fecha, prevista) => !!prevista && diasEntre(desdeIso(fecha), desdeIso(prevista)) <= 60;
  const MAL_KM = 'Pon los kilómetros en número, por ejemplo 84.500.';
  const errorHecha = (d, que) => (!esFecha(d.fecha) ? `Elige la fecha de la ${que}.` : d.fecha > iso(HOY) ? `Esa fecha aún no ha llegado. Para la próxima ${que} hay otro campo.` : d.proxima && d.proxima <= d.fecha ? `La próxima ${que} tiene que ser posterior.` : '');
  const CLASES = {
    km: {
      titulo: () => 'Apuntar kilómetros', campos: () => campoNumero('km', 'Lo que marca ahora', '84.500'), valores: (v) => ({ km: enCampo(v.km) }), hecho: 'Kilómetros apuntados',
      leer(d) { const km = kmLeidos(d.km); return km >= 0 && km !== null ? { km, kmFecha: iso(HOY) } : MAL_KM; },
    },
    itv: {
      titulo: () => 'Próxima ITV', campos: () => campoFecha('fecha', 'Fecha') + nota('Saldrá en «Lo que vence». Déjala vacía para quitarla.'), valores: (v) => ({ fecha: v.itv }), hecho: 'Fecha guardada',
      leer: (d) => ({ itv: d.fecha || null }),
    },
    itvHecha: {
      lista: 'itvs', borrar: '¿Borrar esta ITV del histórico?', hecho: 'ITV guardada en el histórico',
      titulo: (r) => (r ? 'Editar ITV hecha' : 'ITV hecha'),
      campos: (r) => dos(campoFecha('fecha', 'Cuándo se hizo'), campoNumero('km', 'Kilómetros (opcional)', '84.500')) + campoLista('resultado', 'Resultado', RESULTADOS_ITV) + campo('nota', 'Nota (opcional)', 'maxlength="140" placeholder="Cambiar las escobillas"') + (r ? '' : campoFecha('proxima', 'Próxima ITV (opcional)')),
      valores: (v, r) => (r ? { ...r, km: enCampo(r.km) } : { fecha: iso(HOY), resultado: 'favorable' }),
      leer(d, v, r, tachada) {
        const km = kmLeidos(d.km), error = errorHecha(d, 'ITV');
        if (error) return error;
        if (Number.isNaN(km)) return MAL_KM;
        const cambio = { itvs: conRegistro(v.itvs, r, { fecha: d.fecha, resultado: d.resultado, km, nota: d.nota }), ...subirKm(v, km, d.fecha) };
        if (!r) cambio.itv = d.proxima || (tachada || cumplida(d.fecha, v.itv) ? null : v.itv || null);
        return cambio;
      },
    },
    seguro: {
      titulo: (r, v) => (v.seguro ? 'Editar seguro' : 'Añadir seguro'), borrar: '¿Quitar este seguro?', hecho: 'Seguro guardado',
      campos: () => campo('compania', 'Compañía', 'maxlength="40" placeholder="Nombre de la aseguradora"') + dos(campoNumero('precio', 'Precio (€)', '412,50'), campoLista('cada', 'Se paga cada', CADA_CUANTO)) + campoFecha('cobro', 'Próximo cobro') + campoTexto('coberturas', 'Coberturas (opcional)', 'Terceros ampliado, lunas, robo e incendio, asistencia en carretera…', 600) + nota('El cobro saldrá en «Lo que vence» y pasará solo al siguiente.'),
      valores: (v) => (v.seguro ? { ...v.seguro, precio: enCampo(v.seguro.precio), cobro: iso(proximoCobro(v.seguro)) } : { cada: 'año' }),
      leer(d) {
        const precio = numeroODefecto(d.precio);
        if (!d.compania) return 'Escribe la compañía.';
        if (Number.isNaN(precio)) return 'Pon el precio en número, por ejemplo 412,50.';
        if (!esFecha(d.cobro)) return 'Elige la fecha del próximo cobro.';
        return { seguro: { compania: d.compania, precio, cada: d.cada, cobro: d.cobro, coberturas: d.coberturas } };
      },
    },
    rev: {
      titulo: () => 'Próxima revisión', hecho: 'Próxima revisión guardada',
      campos: () => dos(campoFecha('fecha', 'Fecha'), campoNumero('km', 'O a los (km)', '90.000')) + nota('Vale con uno de los dos. La fecha saldrá en «Lo que vence»; los kilómetros se avisan en Garaje cuando falten menos de 1.000. Déjalos vacíos para quitarla.'),
      valores: (v) => ({ fecha: v.revFecha, km: enCampo(v.revKm) }),
      leer(d) { const km = kmLeidos(d.km); return Number.isNaN(km) ? MAL_KM : { revFecha: d.fecha || null, revKm: km || null }; },
    },
    revHecha: {
      lista: 'revisiones', borrar: '¿Borrar esta revisión del histórico?', hecho: 'Revisión guardada en el histórico',
      titulo: (r) => (r ? 'Editar revisión' : 'Revisión hecha'),
      campos: (r) => dos(campoFecha('fecha', 'Cuándo se hizo'), campoNumero('km', 'Kilómetros (opcional)', '84.500')) + campoTexto('trabajo', 'Qué se hizo', 'Aceite, filtros y pastillas de freno', 300) + campoNumero('coste', 'Lo que costó (€, opcional)', '185,40') + (r ? '' : dos(campoFecha('proxima', 'Próxima (opcional)'), campoNumero('proximaKm', 'O a los (km)', '99.500'))),
      valores: (v, r) => (r ? { ...r, km: enCampo(r.km), coste: enCampo(r.coste) } : { fecha: iso(HOY) }),
      leer(d, v, r, tachada) {
        const km = kmLeidos(d.km), coste = numeroODefecto(d.coste), proximaKm = kmLeidos(d.proximaKm), error = errorHecha(d, 'revisión');
        if (error) return error;
        if (Number.isNaN(km) || Number.isNaN(proximaKm)) return MAL_KM;
        if (Number.isNaN(coste)) return 'Pon lo que costó en número, por ejemplo 185,40.';
        if (!d.trabajo) return 'Escribe qué se hizo.';
        const cambio = { revisiones: conRegistro(v.revisiones, r, { fecha: d.fecha, km, trabajo: d.trabajo, coste }), ...subirKm(v, km, d.fecha) };
        if (r) return cambio;
        const kmEntonces = km ?? (d.fecha === iso(HOY) ? v.km : null);
        const ya = tachada || cumplida(d.fecha, v.revFecha) || !!(v.revKm && kmEntonces && kmEntonces >= v.revKm - 2 * AVISO_KM);
        return { ...cambio, revFecha: d.proxima || (ya || proximaKm ? null : v.revFecha || null), revKm: proximaKm || (ya || d.proxima ? null : v.revKm || null) };
      },
    },
  };
  let garajeAbierto = null; // { clase, id, registro, tachada }: «tachada» si se ha marcado como hecha en «Lo que vence»
  function abrirGaraje(clase, id, registro = null, tachada = false) {
    if (clase === 'datos') { abrirVehiculo(id); return; }
    const c = CLASES[clase], v = vehiculo(id), r = registro ? (v[c.lista] || []).find((x) => x.id === registro) : null;
    garajeAbierto = { clase, id, registro: r ? r.id : null, tachada };
    $('#garaje-titulo').textContent = c.titulo(r, v);
    $('#garaje-de').textContent = v.nombre;
    $('#garaje-campos').innerHTML = c.campos(r, v);
    $('#garaje-error').textContent = '';
    $('#garaje-borrar').hidden = !(r || clase === 'seguro' && v.seguro);
    $('#garaje-borrar').textContent = clase === 'seguro' ? 'Quitar' : 'Borrar';
    Object.entries(c.valores(v, r)).forEach(([k, x]) => { const el = $('#form-garaje').elements[k]; if (el) el.value = x ?? ''; });
    abrirVentana($('#modal-garaje'), clase !== 'km');
  }
  function prepararGaraje() {
    const m = $('#modal-garaje'), form = $('#form-garaje');
    $('#ficha-cerrar').innerHTML = ico('cerrar');
    $('#ficha-cerrar').addEventListener('click', () => $('#modal-ficha').close());
    $('#ficha-cuerpo').addEventListener('click', (ev) => { const b = ev.target.closest('[data-abrir]'); if (b) abrirGaraje(b.dataset.abrir, fichaAbierta, b.dataset.registro || null); });
    $('#garaje-cancelar').addEventListener('click', () => m.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const { clase, id, registro, tachada } = garajeAbierto, c = CLASES[clase], v = vehiculo(id);
      const d = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, String(x).trim()]));
      const cambio = c.leer(d, v, registro ? v[c.lista].find((x) => x.id === registro) : null, tachada);
      if (typeof cambio === 'string') { $('#garaje-error').textContent = cambio; return; }
      GARAJE.editar(id, cambio);
      m.close(); garajeCambia(); avisar(c.hecho);
    });
    $('#garaje-borrar').addEventListener('click', async () => {
      const { clase, id, registro } = garajeAbierto, c = CLASES[clase], v = vehiculo(id);
      if (!await confirmar(c.borrar, 'No se puede deshacer.', clase === 'seguro' ? 'Quitar' : 'Borrar')) return;
      GARAJE.editar(id, clase === 'seguro' ? { seguro: null } : { [c.lista]: v[c.lista].filter((x) => x.id !== registro) });
      m.close(); garajeCambia(); avisar(clase === 'seguro' ? 'Seguro quitado' : 'Borrado del histórico');
    });
  }

  // ── Suscripciones ────────────────────────────────────────────────────
  const MESES_DE = { mes: 1, trimestre: 3, semestre: 6, 'año': 12 };
  const alMesDe = (x) => x.precio / (MESES_DE[x.cada] || 1);
  // El siguiente cobro desde hoy: si la fecha guardada ya pasó, avanza de periodo en periodo
  const proximoCobro = (x) => {
    const d = desdeIso(x.cobro), paso = MESES_DE[x.cada] || 1;
    let f = d;
    for (let n = paso; f < HOY; n += paso) { const ultimo = new Date(d.getFullYear(), d.getMonth() + n + 1, 0); f = new Date(ultimo.getFullYear(), ultimo.getMonth(), Math.min(d.getDate(), ultimo.getDate())); }
    return f;
  };
  function pintarSuscripciones() {
    const el = $('#suscripciones');
    const S = SUSCRIPCIONES.todos().map((x) => ({ ...x, fecha: proximoCobro(x) })).sort((a, b) => a.fecha - b.fecha);
    const alMes = S.reduce((s, x) => s + alMesDe(x), 0);
    const mayor = [...S].sort((a, b) => alMesDe(b) - alMesDe(a))[0];
    const boton = `<button class="boton boton-fuerte" data-nuevo>${ico('mas')}Suscripción</button>`;
    el.innerHTML = cabecera('suscripciones', 'Suscripciones', `<div class="t-acciones">${S.length ? chip(S.length + (S.length === 1 ? ' activa' : ' activas')) : ''}${boton}</div>`) + (S.length ? `
      <div class="sus-total"><strong data-contar="${alMes}" data-formato="eur2">${eur(alMes, true)}</strong><span>al mes</span><em>${eur(alMes * 12)} al año</em></div>
      <ul class="sus-lista">${S.map((x, i) => {
        const n = diasEntre(HOY, x.fecha);
        return `<li style="--i:${i}"><span class="sus-logo" style="--c:${colorVar(x.color)}">${esc(x.letra || [...x.nombre][0].toUpperCase())}</span>
          <div><b>${esc(x.nombre)}</b><small>Cobra ${n <= 1 ? `<em>${cuando(n)}</em>` : cuando(n)} · ${fechaCorta(x.fecha)}</small></div>
          <strong>${eur(x.precio, true)}<small>/${esc(x.cada)}</small></strong>
          <button class="boton-editar" data-editar="${esc(x.id)}" aria-label="Editar la suscripción ${esc(x.nombre)}">${ico('lapiz')}</button></li>`;
      }).join('')}</ul>
      ${alMes > 0 ? `<p class="nota-pie">Lo que más pesa: <b>${esc(mayor.nombre)}</b>, el ${Math.round((alMesDe(mayor) / alMes) * 100)} % del total.</p>` : ''}`
      : '<div class="vacio-tarjeta"><p>Aún no hay suscripciones. Añade la primera y verás cuánto suman al mes.</p></div>');
    conectarLista(el, abrirSuscripcion);
  }
  const abrirSuscripcion = ventana('suscripcion', SUSCRIPCIONES, {
    nuevo: 'Nueva suscripción', editar: 'Editar suscripción', borrar: '¿Borrar esta suscripción?', guardado: 'Suscripción guardada', anadido: 'Suscripción añadida', borrado: 'Suscripción borrada',
    alNacer: () => ({ cada: 'mes' }),
    alAbrir: (x) => ({ ...x, precio: nf2.format(x.precio), cobro: iso(proximoCobro(x)) }),
    leer(d) {
      const precio = leerNumero(d.precio);
      if (!d.nombre) return 'Escribe el nombre.';
      if (!(precio >= 0)) return 'Pon el precio en número, por ejemplo 13,99.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.cobro)) return 'Elige la fecha del próximo cobro.';
      return { nombre: d.nombre, precio, cada: d.cada, cobro: d.cobro, letra: [...d.nombre][0].toUpperCase() };
    },
    pintar: () => { pintarSuscripciones(); pintarDatos(); contarNumeros(); },
  });

  // ── Hábitos ──────────────────────────────────────────────────────────
  const hechoHabito = (h, f) => { const c = estado.habitos[h.id]; if (c && f in c) return !!c[f]; return !!(h.dias && h.dias[f]); };
  // Días de la semana que toca (0 = domingo). Cada cambio de frecuencia vale desde su fecha, para no alterar las rachas de antes.
  const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6];
  const diasHabito = (h, f) => { let dias = null; (h.frecuencia || []).forEach((x) => { if (!dias || x.desde <= f) dias = x.dias; }); return dias || TODOS_LOS_DIAS; };
  const tocaHabito = (h, f) => !(h.desde && f < h.desde) && diasHabito(h, f).includes(desdeIso(f).getDay());
  // Los días que no toca no rompen la racha
  const rachaHabito = (h) => {
    let n = 0; let d = hechoHabito(h, iso(HOY)) ? HOY : masDias(HOY, -1);
    for (let i = 0; i < 3650; i++, d = masDias(d, -1)) {
      const f = iso(d);
      if (hechoHabito(h, f)) n++;
      else if (tocaHabito(h, f) || (h.desde && f < h.desde)) break;
    }
    return n;
  };

  function pintarHabitos() {
    const el = $('#habitos');
    const H = HABITOS.todos();
    const botonNuevo = `<button class="boton boton-fuerte" data-nuevo-habito>${ico('mas')}Hábito</button>`;
    if (!H.length) {
      el.innerHTML = cabecera('habitos', 'Hábitos', botonNuevo) + '<div class="vacio-tarjeta"><p>Todavía no tienes hábitos. Añade el primero y márcalo cada día.</p></div>';
      $('[data-nuevo-habito]', el).addEventListener('click', () => abrirHabito());
      return;
    }
    const lunes = masDias(HOY, -((HOY.getDay() + 6) % 7));
    const deHoyH = H.filter((h) => tocaHabito(h, iso(HOY)) || hechoHabito(h, iso(HOY)));
    const hechosHoy = deHoyH.filter((h) => hechoHabito(h, iso(HOY))).length;
    // Mapa de calor: 26 semanas, de lunes a domingo
    const inicio = masDias(lunes, -25 * 7);
    const vals = [];
    for (let c = 0; c < 26; c++) for (let r = 0; r < 7; r++) {
      const d = masDias(inicio, c * 7 + r);
      const f = iso(d); const hechos = H.filter((h) => hechoHabito(h, f)).length; const tocan = H.filter((h) => tocaHabito(h, f)).length;
      vals.push(d > HOY ? null : hechos ? Math.min(1, hechos / Math.max(1, tocan)) : 0);
    }
    // Columnas → filas para la rejilla (7 filas)
    const porFila = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 26; c++) porFila.push(vals[c * 7 + r]);
    let hechosMes = 0, totalMes = 0;
    for (let i = 0; i < 30; i++) { const f = iso(masDias(HOY, -i)); H.forEach((h) => { const si = hechoHabito(h, f); if (si || tocaHabito(h, f)) totalMes++; if (si) hechosMes++; }); }
    const mejor = H.map((h) => ({ h, r: rachaHabito(h) })).sort((a, b) => b.r - a.r)[0];

    el.innerHTML = cabecera('habitos', 'Hábitos', `<div class="t-acciones">${chip(deHoyH.length ? `${hechosHoy} de ${deHoyH.length} hoy` : 'Hoy no toca ninguno', deHoyH.length && hechosHoy === deHoyH.length ? 'chip-bien' : '')}${botonNuevo}</div>`) + `
      <div class="hab-tabla">
        <div class="hab-fila hab-cab"><span></span>${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = masDias(lunes, i); return `<small class="${iso(d) === iso(HOY) ? 'hoy' : ''}">${DIAS_C[d.getDay()]}</small>`; }).join('')}<small>Racha</small></div>
        ${H.map((h, k) => `<div class="hab-fila" style="--i:${k};--c:${colorVar(h.color)}">
          <button class="hab-nombre" data-editar="${esc(h.id)}" aria-label="Editar ${esc(h.nombre)}"><i>${ico(h.icono)}</i><span>${esc(h.nombre)}</span>${ico('lapiz', 'hab-lapiz')}</button>
          ${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = masDias(lunes, i); const f = iso(d); const futuro = d > HOY; const hoy = f === iso(HOY);
            return `<button class="hab-celda ${hechoHabito(h, f) ? 'si' : ''} ${hoy ? 'hoy' : ''} ${tocaHabito(h, f) ? '' : 'libre'}" ${futuro ? 'disabled' : ''} data-h="${esc(h.id)}" data-f="${f}" aria-label="${esc(h.nombre)}, ${DIAS[d.getDay()]}">${ico('check')}</button>`; }).join('')}
          <span class="hab-racha">${ico('llama')}${rachaHabito(h)}</span>
        </div>`).join('')}
      </div>
      <div class="hab-pie">
        <div class="hab-calor"><small>Últimas 26 semanas</small>${G.calor(porFila, { color: 'var(--verde)' })}</div>
        <div class="hab-cifras">
          <div><small>Cumplido en 30 días</small><strong>${totalMes ? Math.round((hechosMes / totalMes) * 100) : 0} %</strong></div>
          <div><small>Racha más larga ahora</small><strong>${mejor.r} <span>días</span></strong><em>${esc(mejor.h.nombre)}</em></div>
        </div>
      </div>`;
    $('[data-nuevo-habito]', el).addEventListener('click', () => abrirHabito());
    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => abrirHabito(b.dataset.editar)));
    $$('.hab-celda', el).forEach((b) => b.addEventListener('click', () => {
      const h = H.find((x) => x.id === b.dataset.h);
      const f = b.dataset.f;
      estado.habitos[h.id] = estado.habitos[h.id] || {};
      estado.habitos[h.id][f] = hechoHabito(h, f) ? 0 : 1;
      almacen.guardar('habitos', estado.habitos);
      pintarHabitos(); pintarDatos();
      if (estado.habitos[h.id][f]) avisar(`${h.nombre}: racha de ${rachaHabito(h)} ${rachaHabito(h) === 1 ? 'día' : 'días'}`);
    }));
  }

  // Ventana para añadir o editar un hábito
  const ICONOS_HABITO = { check: 'Marca', pasos: 'Pasos', pesa: 'Pesa', libro: 'Libro', luna: 'Luna', gota: 'Gota', sol: 'Sol', salud: 'Corazón', nota: 'Lápiz', casa: 'Casa', telefono: 'Teléfono', dinero: 'Cartera' };
  let habitoAbierto = null; // id del que se edita, o null si es nuevo
  function abrirHabito(id = null) {
    const h = HABITOS.todos().find((x) => x.id === id);
    habitoAbierto = h ? h.id : null;
    const form = $('#form-habito');
    form.reset();
    $('#habito-error').textContent = '';
    $('#habito-titulo').textContent = h ? 'Editar hábito' : 'Nuevo hábito';
    $('#habito-borrar').hidden = !h;
    form.elements.nombre.value = h ? h.nombre : '';
    const marcar = (nombre, valor) => { const r = $$(`[name="${nombre}"]`, form); (r.find((x) => x.value === valor) || r[0]).checked = true; };
    marcar('icono', h ? h.icono : 'check');
    marcar('color', h ? h.color : 'verde');
    const dias = h ? diasHabito(h, iso(HOY)) : TODOS_LOS_DIAS;
    $$('[name="dia"]', form).forEach((x) => { x.checked = dias.includes(Number(x.value)); });
    abrirVentana($('#modal-habito'), !!h);
  }
  function prepararHabito() {
    const m = $('#modal-habito'), form = $('#form-habito');
    $('#habito-iconos').innerHTML = Object.entries(ICONOS_HABITO).map(([k, t]) => opcion('radio', 'icono', k, t, ico(k))).join('');
    $('#habito-colores').innerHTML = Object.entries(COLORES).map(([k, t]) => opcion('radio', 'color', k, t, `<i class="muestra" style="--c:var(--${k})"></i>`)).join('');
    $('#habito-dias').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((n) => opcion('checkbox', 'dia', n, cap(DIAS[n]), DIAS_C[n])).join('');
    const pintar = () => { pintarHabitos(); pintarDatos(); };
    $('#habito-cancelar').addEventListener('click', () => m.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      const nombre = String(f.get('nombre')).trim();
      const dias = f.getAll('dia').map(Number).sort();
      if (!nombre) { $('#habito-error').textContent = 'Escribe un nombre.'; return; }
      if (!dias.length) { $('#habito-error').textContent = 'Elige al menos un día.'; return; }
      const datos = { nombre, icono: f.get('icono'), color: f.get('color') };
      const hoy = iso(HOY);
      const h = HABITOS.todos().find((x) => x.id === habitoAbierto);
      if (h) {
        const antes = diasHabito(h, hoy);
        if (antes.length !== dias.length || antes.some((d) => !dias.includes(d))) {
          const previa = h.frecuencia && h.frecuencia.length ? h.frecuencia : [{ desde: '0000-00-00', dias: TODOS_LOS_DIAS }];
          datos.frecuencia = [...previa.filter((x) => x.desde !== hoy), { desde: hoy, dias }];
        }
        HABITOS.editar(h.id, datos);
      } else HABITOS.anadir({ ...datos, desde: hoy, frecuencia: [{ desde: hoy, dias }] });
      m.close(); pintar();
      avisar(h ? 'Hábito guardado' : 'Hábito añadido');
    });
    $('#habito-borrar').addEventListener('click', async () => {
      const h = HABITOS.todos().find((x) => x.id === habitoAbierto);
      if (!h || !await confirmar('¿Borrar este hábito?', `Se borrará «${h.nombre}» con todo su historial y su racha. No se puede deshacer.`, 'Borrar hábito')) return;
      HABITOS.borrar(h.id);
      delete estado.habitos[h.id]; almacen.guardar('habitos', estado.habitos);
      m.close(); pintar(); avisar('Hábito borrado');
    });
  }

  // ── Salud ────────────────────────────────────────────────────────────
  function pintarSalud() {
    const el = $('#salud');
    const S = P.salud;
    if (!S.sueno.length || !S.peso.length) { el.innerHTML = cabecera('salud', 'Salud') + sinDatos('mis datos de salud: sueño, pasos y peso'); return; }
    const medio = S.sueno.reduce((s, x) => s + x.horas, 0) / S.sueno.length;
    const h = Math.floor(medio), m = Math.round((medio - h) * 60);
    const pesoHoy = S.peso[S.peso.length - 1].kg, peso30 = S.peso[0].kg;
    const pa = G.area(S.peso.map((p, i) => ({ x: i / (S.peso.length - 1), y: p.kg })), { ancho: 300, alto: 70, color: 'var(--violeta)', id: 'peso' });
    const cita = activa('calendario') && eventos.find((e) => e.calendario === 'salud' && e.ini >= AHORA && !/gimnasio/i.test(e.titulo));
    el.innerHTML = cabecera('salud', 'Salud', chip(`Sueño: meta ${String(S.suenoMeta).replace('.', ',')} h`)) + `
      <div class="salud-tres">
        <div class="mini"><small>${ico('luna')}Sueño medio</small><strong>${h}<span>h</span> ${String(m).padStart(2, '0')}</strong><em>${medio >= S.suenoMeta ? 'Bien' : `Te faltan ${Math.round((S.suenoMeta - medio) * 60)} min`}</em></div>
        <div class="mini mini-anillo"><small>${ico('pasos')}Pasos hoy</small><div class="mini-fila">${G.anillo(S.pasosHoy / S.pasosMeta, { tam: 40, grosor: 5, color: 'var(--verde)' })}<div><strong data-contar="${S.pasosHoy}">${num(S.pasosHoy)}</strong></div></div><em>de ${num(S.pasosMeta)}</em></div>
        <div class="mini"><small>${ico('salud')}Peso</small><strong>${String(pesoHoy).replace('.', ',')}<span>kg</span></strong><em class="bien">${String((pesoHoy - peso30).toFixed(1)).replace('.', ',')} kg en 30 días</em></div>
      </div>
      <div class="salud-graf">
        <div><small>Últimas 14 noches</small>${G.barras(S.sueno.map((x) => ({ valor: x.horas, clase: x.horas >= S.suenoMeta ? 'bien' : '', titulo: x.horas + ' h' })), { alto: 150, meta: S.suenoMeta, max: 9 })}</div>
        <div><small>Peso, 30 días</small><div class="peso-graf">${pa.svg}</div></div>
      </div>
      ${cita ? `<div class="cita" style="--c:var(--violeta)">${ico('calendario')}<span>Próxima cita: <b>${esc(cita.titulo)}</b>, ${cuando(diasEntre(HOY, cita.ini))} a las ${hm(cita.ini)}${cita.lugar ? ' · ' + esc(cita.lugar) : ''}</span></div>` : ''}`;
  }

  // ── Objetivos ────────────────────────────────────────────────────────
  // Sin fechas propias, el objetivo va del 1 de enero al 31 de diciembre. «desde» es una nota, no una fecha.
  const fechasObjetivo = (o) => ('hasta' in o || 'inicio' in o ? { inicio: o.inicio || null, hasta: o.hasta || null } : { inicio: `${HOY.getFullYear()}-01-01`, hasta: `${HOY.getFullYear()}-12-31` });
  // Parte del plazo que ya ha pasado (de 0 a 1), o null si no tiene plazo
  const ritmoObjetivo = ({ inicio, hasta }) => {
    if (!inicio || !hasta) return null;
    const a = desdeIso(inicio), b = masDias(desdeIso(hasta), 1);
    return Math.max(0, Math.min(1, (HOY - a) / (b - a)));
  };
  const cantidad = (n, unidad) => (unidad === '€' ? eur(n, !Number.isInteger(n)) : `${cifra(n)}${unidad ? ' ' + unidad : ''}`);
  // Un objetivo de ahorro puede ir unido a una hucha: lo que llevas es siempre lo que hay en ella, y se apunta solo allí.
  // Si la hucha no está, se queda con la última cantidad guardada en el objetivo.
  const huchaDe = (o) => (o.hucha && HUCHAS.todos().find((h) => h.id === o.hucha)) || null;
  const conSuHucha = (o) => { const h = huchaDe(o); return h ? { ...o, hecho: h.tengo, unidad: '€', deHucha: h.nombre } : o; };
  function pintarObjetivos() {
    const el = $('#objetivos');
    const lista = OBJETIVOS.todos().map(conSuHucha).map((o) => { const f = fechasObjetivo(o); return { ...o, ...f, ritmo: ritmoObjetivo(f) }; });
    const boton = `<button class="boton boton-fuerte" data-nuevo>${ico('mas')}Objetivo</button>`;
    const delAnio = lista.every((o) => o.hasta === `${HOY.getFullYear()}-12-31`);
    el.innerHTML = cabecera('objetivos', 'Objetivos', `<div class="t-acciones">${lista.some((o) => o.ritmo !== null) ? chip('<i class="marca-ritmo"></i>dónde deberías ir hoy') : ''}${boton}</div>`, delAnio ? ` ${HOY.getFullYear()}` : '') +
      (lista.length ? '' : '<div class="vacio-tarjeta"><p>Aún no hay objetivos. Añade el primero y ve apuntando lo que llevas.</p></div>') +
      `<ul class="obj-lista">${lista.map((o, i) => {
        const falta = o.ritmo === null ? null : o.meta * o.ritmo - o.hecho;
        // Lo que se cuenta de uno en uno (libros, veces) no se parte
        const entero = Number.isInteger(o.meta) && Number.isInteger(o.hecho) && o.unidad !== 'kg';
        const redondo = (n) => (entero ? Math.ceil(n - 0.001) : Math.max(0.1, Math.round(n * 10) / 10));
        const vencido = o.hasta && o.hasta < iso(HOY);
        const [clase, texto] = o.hecho >= o.meta ? ['bien', '¡Conseguido!']
          : falta === null ? ['', `Te faltan ${esc(cantidad(redondo(o.meta - o.hecho), o.unidad))}`]
          : vencido ? ['mal', `Se acabó el plazo: faltan ${esc(cantidad(redondo(o.meta - o.hecho), o.unidad))}`]
          : falta <= 0 ? ['bien', o.ritmo > 0 ? 'Vas por delante' : 'A por ello']
          : ['mal', `Te faltan ${esc(cantidad(redondo(falta), o.unidad))} para ir al día`];
        const plazo = o.hasta && !delAnio ? ` · ${fechaCorta(desdeIso(o.hasta))} ${o.hasta.slice(0, 4)}` : '';
        return `<li style="--i:${i};--c:${colorVar(o.color)}"><div>
          <div class="obj-cab"><b>${esc(o.nombre)}</b><strong>${esc(cantidad(o.hecho, o.unidad))}</strong></div>
          <div class="obj-barra"><span style="--p:${Math.max(0, Math.min(1, o.hecho / o.meta))}"></span>${o.ritmo === null ? '' : `<i style="left:${o.ritmo * 100}%"></i>`}</div>
          <div class="obj-pie"><em class="${clase}">${texto}</em><small>${o.deHucha ? `hucha «${esc(o.deHucha)}» · ` : ''}${o.desde ? esc(o.desde) + ' · ' : ''}meta: ${esc(cantidad(o.meta, o.unidad))}${plazo}</small></div></div>
          <button class="boton-editar" data-editar="${esc(o.id)}" aria-label="Editar el objetivo ${esc(o.nombre)}">${ico('lapiz')}</button>
        </li>`;
      }).join('')}</ul>`;
    conectarLista(el, abrirObjetivo);
  }
  // En la ventana, la hucha solo se ofrece si el objetivo es de ahorrar: va en euros, o lo dice el nombre
  const formObjetivo = () => $('#form-objetivo').elements;
  function opcionesHucha(elegida) {
    $('#objetivo-hucha').innerHTML = `<option value="">Sin vincular</option>${HUCHAS.todos().map((h) => `<option value="${esc(h.id)}">${esc(h.nombre)} · ${eur(h.tengo, !Number.isInteger(h.tengo))}</option>`).join('')}<option value="nueva">+ Crear una hucha nueva</option>`;
    return elegida;
  }
  function verHucha() {
    const f = formObjetivo(), h = HUCHAS.todos().find((x) => x.id === f.hucha.value), nueva = f.hucha.value === 'nueva';
    $('#objetivo-ahorro').hidden = !(h || nueva || /^(€|euros?|eur)$/i.test(f.unidad.value.trim()) || /ahorr|hucha/i.test(f.nombre.value));
    f.hecho.disabled = !!h; f.unidad.disabled = !!h || nueva;
    if (h) f.hecho.value = cifra(h.tengo);
    if (h || nueva) f.unidad.value = '€';
    if (h && !f.meta.value.trim()) f.meta.value = cifra(h.meta);
    $('#objetivo-hucha-nota').textContent = h ? 'Lo que llevas sale de esta hucha. Para cambiarlo, edita la hucha.' : nueva ? 'Se creará una hucha con el nombre, la meta y lo que llevas de este objetivo.' : 'Si eliges una, lo que llevas saldrá solo de ella.';
  }
  function prepararObjetivo() {
    $('#objetivo-hucha').addEventListener('change', verHucha);
    ['nombre', 'unidad'].forEach((k) => formObjetivo()[k].addEventListener('input', verHucha));
  }
  const abrirObjetivo = ventana('objetivo', OBJETIVOS, {
    nuevo: 'Nuevo objetivo', editar: 'Editar objetivo', borrar: '¿Borrar este objetivo?', guardado: 'Objetivo guardado', anadido: 'Objetivo añadido', borrado: 'Objetivo borrado',
    // El plazo que se propone: hasta fin de año, o del que viene si queda poco
    alNacer: () => ({ hucha: opcionesHucha(''), inicio: iso(HOY), hasta: `${HOY.getFullYear() + (HOY.getMonth() >= 10 ? 1 : 0)}-12-31` }),
    alAbrir: (x) => { const o = conSuHucha(x); return { ...o, ...fechasObjetivo(o), hecho: cifra(o.hecho), meta: cifra(o.meta), hucha: opcionesHucha(o.deHucha ? o.hucha : '') }; },
    alMostrar: verHucha,
    leer(d) {
      const h = HUCHAS.todos().find((x) => x.id === d.hucha), deAhorro = !$('#objetivo-ahorro').hidden;
      const hecho = h ? h.tengo : d.hecho ? leerNumero(d.hecho) : 0, meta = leerNumero(d.meta);
      if (!d.nombre) return 'Escribe qué quieres conseguir.';
      if (!(meta > 0)) return 'Pon la meta en número, por ejemplo 20.';
      if (!(hecho >= 0)) return 'Pon lo que llevas en número, por ejemplo 5.';
      if (d.hasta && !d.inicio) return 'Pon también cuándo empieza.';
      if (d.hasta && d.hasta < d.inicio) return 'La fecha final es anterior a la de inicio.';
      let hucha = null;
      if (h) { hucha = h.id; HUCHAS.editar(h.id, {}); } // así no se va al eliminar los datos de ejemplo
      else if (d.hucha === 'nueva' && deAhorro) { HUCHAS.anadir({ nombre: d.nombre, tengo: hecho, meta, nota: '', color: d.color }); hucha = HUCHAS.todos().at(-1).id; }
      return { nombre: d.nombre, hecho, meta, hucha, unidad: hucha || /^(euros?|eur)$/i.test(d.unidad) ? '€' : d.unidad, inicio: d.inicio || null, hasta: d.hasta || null, desde: d.desde };
    },
    pintar: () => { pintarObjetivos(); pintarAhorro(); },
  });

  // ── Gente que importa: cumpleaños ────────────────────────────────────
  function pintarGente() {
    const el = $('#gente');
    const boton = `<button class="boton boton-fuerte" data-nueva-persona>${ico('mas')}Cumpleaños</button>`;
    const lista = [
      ...PERSONAS.todos().map((p) => ({ id: p.id, nombre: p.nombre, color: p.color, ...(p.cumple ? proximoCumple(p) : {}) })),
      ...cumplesDelCalendario().filter((e) => e.ini >= HOY).filter((e, i, t) => t.findIndex((x) => sinAcentos(x.titulo) === sinAcentos(e.titulo)) === i)
        .map((e) => ({ nombre: nombreCumple(e.titulo), color: 'rosa', fecha: e.ini, calendario: true })),
    ].sort((a, b) => (a.fecha || Infinity) - (b.fecha || Infinity));
    const pronto = lista.filter((x) => x.fecha && diasEntre(HOY, x.fecha) <= 30).length;
    el.innerHTML = cabecera('gente', 'Gente que importa', `<div class="t-acciones">${pronto ? chip(`${pronto} en 30 días`) : ''}${boton}</div>`) + (lista.length ? `
      <ul class="gente-lista">${lista.map((x, i) => {
        const n = x.fecha ? diasEntre(HOY, x.fecha) : null;
        const detalle = x.fecha ? `${cap(DIAS[x.fecha.getDay()])}, ${fechaCorta(x.fecha)}${x.edad > 0 ? ` · cumple ${x.edad}` : ''}${x.calendario ? ' · de tu calendario' : ''}` : 'Sin fecha: edítalo para ponerla';
        return `<li style="--i:${i}"><span class="avatar-g" style="--c:${colorVar(x.color)}">${esc([...x.nombre][0].toUpperCase())}</span>
          <div><b>${esc(x.nombre)}</b><small>${detalle}</small></div>
          <span class="gente-cuando ${n !== null && n <= 7 ? 'pronto' : ''}">${n === null ? '' : cap(cuando(n))}</span>
          ${x.calendario ? '' : `<button class="boton-editar" data-editar="${esc(x.id)}" aria-label="Editar el cumpleaños de ${esc(x.nombre)}">${ico('lapiz')}</button>`}</li>`;
      }).join('')}</ul>` : '<div class="vacio-tarjeta"><p>Aún no hay cumpleaños. Añade el primero y te avisaré una semana antes.</p></div>');
    $('[data-nueva-persona]', el).addEventListener('click', () => abrirPersona());
    $$('[data-editar]', el).forEach((b) => b.addEventListener('click', () => abrirPersona(b.dataset.editar)));
  }

  // Ventana para añadir o editar un cumpleaños
  const COLORES_GENTE = ['#3DD68C', '#6E9BFF', '#FF8A65', '#B39DFF', '#FFC24B', '#4FD1E8', '#FF6FA5'];
  let personaAbierta = null; // id de la que se edita, o null si es nueva
  function abrirPersona(id = null) {
    const p = PERSONAS.todos().find((x) => x.id === id);
    personaAbierta = p ? p.id : null;
    const form = $('#form-persona');
    form.reset();
    $('#persona-error').textContent = '';
    $('#persona-titulo').textContent = p ? 'Editar cumpleaños' : 'Nuevo cumpleaños';
    $('#persona-borrar').hidden = !p;
    if (p) {
      form.elements.nombre.value = p.nombre;
      if (p.cumple) { form.elements.mes.value = p.cumple.slice(0, 2); form.elements.dia.value = Number(p.cumple.slice(3)); }
      form.elements.anio.value = p.anio || '';
    }
    abrirVentana($('#modal-persona'), !!p);
  }
  function prepararPersona() {
    const m = $('#modal-persona'), form = $('#form-persona'), error = $('#persona-error');
    $('#persona-mes').innerHTML = MESES.map((x, i) => `<option value="${String(i + 1).padStart(2, '0')}">${cap(x)}</option>`).join('');
    const pintar = () => { montarEventos(); pintarGente(); pintarCalendario(); pintarHoy(TIEMPO); };
    $('#persona-cancelar').addEventListener('click', () => m.close());
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      const nombre = String(f.get('nombre')).trim();
      const cumple = leerCumple(`${f.get('mes')}-${String(f.get('dia')).trim().padStart(2, '0')}`);
      const textoAnio = String(f.get('anio')).trim();
      const anio = textoAnio ? leerAnio(textoAnio) : null;
      if (!nombre) { error.textContent = 'Escribe un nombre.'; return; }
      if (!cumple) { error.textContent = 'Ese día no existe en ese mes.'; return; }
      if (textoAnio && !anio) { error.textContent = 'Escribe el año con cuatro cifras, o déjalo vacío.'; return; }
      const era = PERSONAS.todos().find((x) => x.id === personaAbierta);
      if (era) PERSONAS.editar(era.id, { nombre, cumple, anio });
      else PERSONAS.anadir({ nombre, cumple, anio, color: COLORES_GENTE[PERSONAS.todos().length % COLORES_GENTE.length] });
      m.close(); pintar(); avisar(era ? 'Cumpleaños guardado' : 'Cumpleaños añadido');
    });
    $('#persona-borrar').addEventListener('click', async () => {
      const p = PERSONAS.todos().find((x) => x.id === personaAbierta);
      if (!p || !await confirmar('¿Borrar este cumpleaños?', `Se borrará «${p.nombre}». No se puede deshacer.`, 'Borrar')) return;
      PERSONAS.borrar(p.id); m.close(); pintar(); avisar('Cumpleaños borrado');
    });
  }

  // ── Ahorro ───────────────────────────────────────────────────────────
  function pintarAhorro() {
    const el = $('#ahorro');
    const lista = HUCHAS.todos();
    const total = lista.reduce((s, a) => s + a.tengo, 0);
    const boton = `<button class="boton boton-fuerte" data-nuevo>${ico('mas')}Hucha</button>`;
    el.innerHTML = cabecera('ahorro', 'Huchas', `<div class="t-acciones">${lista.length ? chip(eur(total) + ' ahorrados') : ''}${boton}</div>`) +
      (lista.length ? '' : '<div class="vacio-tarjeta"><p>Aún no hay huchas. Añade una para cada cosa por la que ahorras.</p></div>') +
      `<ul class="huchas">${lista.map((a, i) => {
        const p = a.tengo / a.meta;
        return `<li style="--i:${i};--c:${colorVar(a.color)}">${G.anillo(Math.min(1, p), { tam: 58, grosor: 6, color: colorVar(a.color), centro: `<text x="29" y="33" text-anchor="middle" class="anillo-texto">${Math.floor(p * 100)}%</text>` })}
          <div><b>${esc(a.nombre)}</b><span>${eur(a.tengo, !Number.isInteger(a.tengo))} de ${eur(a.meta, !Number.isInteger(a.meta))}</span><small>${esc([a.nota, ...OBJETIVOS.todos().filter((o) => o.hucha === a.id).map((o) => `objetivo «${o.nombre}»`)].filter(Boolean).join(' · '))}</small></div>
          <button class="boton-editar" data-editar="${esc(a.id)}" aria-label="Editar la hucha ${esc(a.nombre)}">${ico('lapiz')}</button></li>`;
      }).join('')}</ul>`;
    conectarLista(el, abrirHucha);
  }
  const abrirHucha = ventana('hucha', HUCHAS, {
    nuevo: 'Nueva hucha', editar: 'Editar hucha', borrar: '¿Borrar esta hucha?', guardado: 'Hucha guardada', anadido: 'Hucha añadida', borrado: 'Hucha borrada',
    alNacer: () => ({}),
    alAbrir: (a) => ({ ...a, tengo: cifra(a.tengo), meta: cifra(a.meta) }),
    leer(d) {
      const tengo = d.tengo ? leerNumero(d.tengo) : 0, meta = leerNumero(d.meta);
      if (!d.nombre) return 'Escribe para qué ahorras.';
      if (!(tengo >= 0)) return 'Pon lo que tienes en número, por ejemplo 250,50.';
      if (!(meta > 0)) return 'Pon a cuánto quieres llegar, por ejemplo 4.000.';
      return { nombre: d.nombre, tengo, meta, nota: d.nota };
    },
    // Sus objetivos se quedan con lo que había
    alBorrar: (h) => OBJETIVOS.todos().filter((o) => o.hucha === h.id).forEach((o) => OBJETIVOS.editar(o.id, { hucha: null, hecho: h.tengo, unidad: '€' })),
    pintar: () => { pintarAhorro(); pintarObjetivos(); },
  });

  // ── Lo que dicen tus datos ───────────────────────────────────────────
  function pintarDatos() {
    const el = $('#datos');
    const frases = [];
    // Sueño los días que andas
    const H = activa('habitos') ? HABITOS.todos() : [];
    const andar = H.find((h) => h.id === 'andar');
    const con = [], sin = [];
    if (andar && activa('salud')) P.salud.sueno.forEach((s) => { const antes = iso(masDias(desdeIso(s.fecha), -1)); (hechoHabito(andar, antes) ? con : sin).push(s.horas); });
    if (con.length && sin.length) {
      const dif = Math.round(((con.reduce((a, b) => a + b, 0) / con.length) - (sin.reduce((a, b) => a + b, 0) / sin.length)) * 60);
      if (dif > 0) frases.push(['luna', `Los días que cumples «${esc(andar.nombre)}», esa noche duermes <b>${dif} min más</b> de media.`, 'violeta']);
    }
    // Ritmo de gasto
    const gastos = todosGastos();
    const total = gastos.reduce((s, g) => s + g.importe, 0);
    const diasMes = new Date(HOY.getFullYear(), HOY.getMonth() + 1, 0).getDate();
    const prev = total + (total - gastos.filter((g) => g.importe >= 300).reduce((s, g) => s + g.importe, 0)) / HOY.getDate() * (diasMes - HOY.getDate());
    const dif = P.dinero.presupuesto - prev;
    if (activa('dinero') && P.dinero.presupuesto > 0) frases.push(['dinero', `A este ritmo cierras ${MESES[HOY.getMonth()]} en <b>${eur(prev)}</b>: ${dif >= 0 ? `${eur(dif)} por debajo` : `${eur(-dif)} por encima`} del presupuesto.`, dif >= 0 ? 'verde' : 'rojo']);
    // La mejor racha
    const mejor = H.map((h) => ({ h, r: rachaHabito(h) })).sort((a, b) => b.r - a.r)[0];
    if (mejor && mejor.r > 1) frases.push([mejor.h.icono, `Tu mejor racha ahora: <b>${mejor.r} días</b> con «${esc(mejor.h.nombre)}».`, mejor.h.color]);
    // Suscripciones
    const alMes = SUSCRIPCIONES.todos().reduce((s, x) => s + alMesDe(x), 0);
    if (activa('suscripciones') && alMes && P.dinero.presupuesto > 0) frases.push(['suscripciones', `Tus suscripciones son <b>${Math.round((alMes / P.dinero.presupuesto) * 100)} %</b> de lo que gastas al mes.`, 'ambar']);

    el.innerHTML = cabecera('datos', 'Lo que dicen tus datos') +
      (frases.length ? '' : '<div class="vacio-tarjeta"><p>Aquí salen frases sobre tus hábitos, tu salud y tu dinero cuando hay datos en esas secciones y están encendidas.</p></div>') +
      `<ul class="datos-lista">${frases.slice(0, 4).map(([ic, t, c], i) => `<li style="--i:${i};--c:var(--${c})"><span>${ico(ic)}</span><p>${t}</p></li>`).join('')}</ul>`;
  }

  // ── Nota rápida ──────────────────────────────────────────────────────
  function pintarNota() {
    const el = $('#nota');
    el.innerHTML = cabecera('nota', 'Para no olvidarlo', '<small class="guardado" id="nota-estado"></small>') +
      `<textarea id="nota-texto" placeholder="Lo que tengas en la cabeza: se guarda solo.">${esc(estado.nota)}</textarea>`;
    let t;
    $('#nota-texto').addEventListener('input', (ev) => {
      clearTimeout(t);
      t = setTimeout(() => { estado.nota = ev.target.value; almacen.guardar('nota', estado.nota); $('#nota-estado').textContent = 'Guardado'; setTimeout(() => ($('#nota-estado').textContent = ''), 1500); }, 400);
    });
  }

  // ── Tema, avisos y animaciones ───────────────────────────────────────
  function prepararTema() {
    const b = $('#boton-tema');
    const pinta = () => { const oscuro = (document.documentElement.dataset.theme || 'dark') === 'dark'; b.innerHTML = ico(oscuro ? 'temaClaro' : 'tema'); $('#menu-tema').innerHTML = b.innerHTML + `<span>Modo ${oscuro ? 'claro' : 'oscuro'}</span>`; };
    if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = 'dark';
    pinta();
    $('#menu-tema').addEventListener('click', () => b.click());
    b.addEventListener('click', () => {
      const nuevo = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = nuevo; almacen.guardar('tema', nuevo); pinta();
    });
  }

  let tAviso;
  function avisar(txt, ms = 2200) {
    const a = $('#aviso'); a.textContent = txt; a.classList.add('visible');
    clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('visible'), ms);
  }

  function contarNumeros() {
    $$('[data-contar]').forEach((el) => {
      if (el.dataset.contado) return; el.dataset.contado = '1';
      const fin = parseFloat(el.dataset.contar); const fmt = el.dataset.formato;
      const f = (v) => fmt === 'eur' ? eur(v) : fmt === 'eur2' ? eur(v, true) : num(v);
      const t0 = performance.now(); const dur = 1100;
      const paso = (t) => { const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3); el.textContent = f(fin * e); if (k < 1) requestAnimationFrame(paso); else el.textContent = f(fin); };
      requestAnimationFrame(paso);
    });
  }

  function animarEntrada() {
    const tarjetas = $$('.tarjeta');
    const obs = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('visto'); obs.unobserve(en.target); setTimeout(contarNumeros, 80); } });
    }, { threshold: 0.12 });
    tarjetas.forEach((t) => obs.observe(t));
  }

  // ── Arranque ─────────────────────────────────────────────────────────
  let TIEMPO = params.get('tiempo') === 'ejemplo' ? TIEMPO_EJEMPLO : null;
  function pintarTodo() {
    pintarLateral(); pintarHoy(TIEMPO); pintarCalendario(); pintarVence(); pintarDinero(); pintarGaraje(); pintarSuscripciones();
    pintarHabitos(); pintarSalud(); pintarObjetivos(); pintarGente(); pintarAhorro(); pintarDatos(); pintarNota();
  }
  pintarTodo();
  aplicarSecciones();
  prepararTema();
  prepararTeclado();
  prepararCopia();
  prepararNube();
  prepararModal();
  prepararAjustes();
  prepararGoogle();
  prepararHabito();
  prepararPersona();
  prepararVence();
  prepararGaraje();
  prepararObjetivo();
  prepararDia();
  // Las tarjetas se recolocan cuando cambia lo que ocupa alguna, o la pantalla
  const medidor = new ResizeObserver(() => { colocar(); verSiHayMas(); });
  [$('#rejilla'), $('#menu'), ...$$('#rejilla > .tarjeta')].forEach((x) => medidor.observe(x));
  $('#menu').addEventListener('scroll', verSiHayMas, { passive: true });
  prepararTipos();
  prepararPersonalizar();
  if (P.misDatos || SIN_EJEMPLOS) $('#restablecer').textContent = 'Borrar lo que he marcado y apuntado';
  $('#restablecer').addEventListener('click', async () => {
    if (!await confirmar('¿Empezar de cero?', 'Se borrará lo que has marcado, los gastos y la nota que has añadido, y tus cambios en vencimientos, hábitos, cumpleaños, objetivos, huchas y suscripciones, y tu garaje. Tus ajustes y la personalización se conservan.' + (NUBE.activo() ? ' También se borrará en tus otros dispositivos.' : '') + ' No se puede deshacer.', 'Borrar todo')) return;
    almacen.borrarTodo(); location.reload();
  });
  // Si la dirección apunta a una sección apagada, va a la primera encendida
  if (location.hash && seccionesActivas().length && !activa(location.hash.slice(1))) irA(seccionesActivas()[0][0]);
  requestAnimationFrame(() => { document.body.classList.add('listo'); animarEntrada(); });
  comprobarVersion();
  // En el móvil el panel se queda abierto horas o de un día para otro. Al volver, y cada minuto, se pone en hora:
  // el saludo, lo siguiente, el tiempo libre y la previsión. Si ha cambiado el día, se carga de nuevo.
  let tiempoPedido = Date.now();
  async function ponerEnHora() {
    if (document.hidden || params.get('hora') || $('dialog[open]')) return;
    if (iso(new Date()) !== iso(HOY)) { if (!document.activeElement.matches('input, textarea')) location.reload(); return; }
    const antes = new Date(AHORA);
    AHORA.setTime(Date.now());
    if (TIEMPO && TIEMPO.respuesta) TIEMPO = entenderTiempo(TIEMPO.respuesta);
    pintarHoy(TIEMPO, true);
    if (eventos.some((e) => e.fin && e.fin > antes && e.fin <= AHORA)) pintarCalendario();
    // La previsión se vuelve a pedir cada media hora, o a los dos minutos si falló
    if (!TIEMPO || params.get('tiempo') === 'ejemplo' || Date.now() - tiempoPedido < (TIEMPO.ejemplo ? 2 : 30) * 6e4) return;
    tiempoPedido = Date.now();
    const { lat, lon } = P.persona, t = await cargarTiempo();
    if (t.ejemplo || P.persona.lat !== lat || P.persona.lon !== lon) return;
    TIEMPO = t; pintarHoy(t, true);
  }
  document.addEventListener('visibilitychange', ponerEnHora);
  setInterval(ponerEnHora, 6e4);
  if (!TIEMPO) cargarTiempo().then((t) => { TIEMPO = t; pintarHoy(t); $('#hoy').classList.add('visto'); });
})();
