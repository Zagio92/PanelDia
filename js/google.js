// Conexión con Google Calendar desde el navegador (botón «Conectar» de Ajustes).
// - Solo lectura: pide permiso para ver los eventos y la lista de calendarios. No puede cambiar nada.
// - Habla directamente con Google. El permiso dura cerca de una hora y vive en la memoria de la página: no se guarda.
// - La agenda leída se guarda solo en este navegador. De cada evento: título, hora, lugar y calendario.
window.PANEL = window.PANEL || {};

// Identificador del panel en Google Cloud. No es una contraseña: Google solo lo acepta desde la dirección publicada.
// Aquí nunca va un «secreto de cliente».
PANEL.googleId = '411612916866-s098pohp02bisu5qajrhskthi0faobhv.apps.googleusercontent.com';

window.GOOGLE_CAL = (function () {
  const PERMISOS = ['https://www.googleapis.com/auth/calendar.events.readonly', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly'];
  const API = 'https://www.googleapis.com/calendar/v3/';
  let permiso = null; // { token, caduca }
  let programa = null; // la descarga del programa de acceso de Google

  const listoParaUsar = () => !!PANEL.googleId;
  const direccionValida = () => location.protocol === 'https:' || location.hostname === 'localhost';
  const vigente = () => !!permiso && permiso.caduca > Date.now() + 60e3;
  const fallo = (motivo) => Object.assign(new Error(motivo), { motivo });

  // Se descarga antes de pulsar el botón: si no, el móvil bloquearía la ventana de Google
  function preparar() {
    if (!listoParaUsar() || !direccionValida()) return Promise.reject(fallo('no-disponible'));
    if (!programa) {
      programa = new Promise((bien, mal) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
        s.onload = () => (window.google && google.accounts && google.accounts.oauth2 ? bien() : mal(fallo('sin-conexion')));
        s.onerror = () => { s.remove(); mal(fallo('sin-conexion')); };
        document.head.append(s);
      });
      programa.catch(() => { programa = null; });
    }
    return programa;
  }

  // Abre la ventana de Google. Hay que llamarla desde un clic.
  function pedirPermiso(cuenta) {
    return new Promise((bien, mal) => {
      google.accounts.oauth2.initTokenClient({
        client_id: PANEL.googleId, scope: PERMISOS.join(' '), prompt: cuenta ? '' : 'select_account', login_hint: cuenta || undefined,
        callback: (r) => {
          if (!r || r.error || !r.access_token) { mal(fallo('denegado')); return; }
          if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...PERMISOS)) { mal(fallo('incompleto')); return; }
          permiso = { token: r.access_token, caduca: Date.now() + Number(r.expires_in || 0) * 1000 };
          bien();
        },
        error_callback: (e) => mal(fallo(e && e.type === 'popup_failed_to_open' ? 'ventana-bloqueada' : 'cancelado')),
      }).requestAccessToken();
    });
  }

  async function pedir(ruta, datos) {
    const todo = [];
    let pagina = '';
    do {
      const q = new URLSearchParams(datos); if (pagina) q.set('pageToken', pagina);
      const ctl = new AbortController(); const reloj = setTimeout(() => ctl.abort(), 15000);
      let j;
      try {
        const r = await fetch(API + ruta + '?' + q, { headers: { Authorization: 'Bearer ' + permiso.token }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl.signal });
        if (r.status === 401) { permiso = null; throw fallo('caducado'); }
        if (!r.ok) throw fallo(r.status === 403 ? 'sin-acceso' : 'google');
        j = await r.json();
      } catch (e) { throw e.motivo ? e : fallo('sin-conexion'); } finally { clearTimeout(reloj); }
      todo.push(...(j.items || []));
      pagina = j.nextPageToken || '';
    } while (pagina);
    return todo;
  }

  const dos = (n) => String(n).padStart(2, '0');
  const dia = (d) => d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
  const local = (d) => dia(d) + 'T' + dos(d.getHours()) + ':' + dos(d.getMinutes());
  const fecha = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const manana = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

  // Un evento de Google → uno o varios del panel (si dura varios días, uno por día)
  function traducir(e, calendario, desde, hasta) {
    if (e.status === 'cancelled' || e.eventType === 'workingLocation' || !e.start) return [];
    if ((e.attendees || []).some((a) => a.self && a.responseStatus === 'declined')) return [];
    const base = { titulo: e.summary || 'Sin título', calendario };
    if (e.location) base.lugar = e.location;
    const trozos = [];
    if (e.start.date) {
      const fin = e.end && e.end.date ? fecha(e.end.date) : manana(fecha(e.start.date));
      let d = fecha(e.start.date); if (d < desde) d = new Date(desde);
      do { trozos.push({ ...base, inicio: dia(d), todoElDia: true }); d = manana(d); } while (d < fin && d < hasta);
      return trozos;
    }
    const ini = new Date(e.start.dateTime), fin = new Date((e.end && e.end.dateTime) || e.start.dateTime);
    let d = ini < desde ? new Date(desde) : ini;
    do {
      const corte = manana(d);
      const entero = d.getHours() + d.getMinutes() === 0 && fin >= corte;
      trozos.push(entero ? { ...base, inicio: dia(d), todoElDia: true } : { ...base, inicio: local(d), fin: fin < corte ? local(fin) : dia(d) + 'T23:59' });
      d = corte;
    } while (d < fin && d < hasta);
    return trozos;
  }

  // El identificador de un calendario suele ser un correo: para recordar cuáles se ven se guarda solo este resumen, que no lo enseña
  function resumen(id) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (const l of id) { const c = l.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 'c' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // Lee los calendarios elegidos, entre dos fechas, y los cumpleaños de un año. De los demás solo se sabe el nombre: sus eventos no se piden.
  // «elegidos» es { resumen: true o false }. Lo que no se ha tocado sigue a Google: se ven los que allí están marcados.
  async function leer(desde, hasta, elegidos = {}) {
    const seVe = (clave, enGoogle) => (typeof elegidos[clave] === 'boolean' ? elegidos[clave] : enGoogle);
    const todos = (await pedir('users/me/calendarList', { maxResults: 250, fields: 'nextPageToken,items(id,summary,summaryOverride,backgroundColor,primary,selected,hidden)' }))
      .filter((c) => c.primary || !c.hidden).sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
    const principal = todos.find((c) => c.primary);
    let haySalud = false;
    const disponibles = todos.map((c) => {
      const nombre = c.summaryOverride || c.summary || 'Calendario';
      const clave = resumen(c.id), salud = !haySalud && /^salud$/i.test(nombre.trim());
      if (salud) haySalud = true;
      return { clave, enGoogle: !!(c.primary || c.selected), id: salud ? 'salud' : clave, nombre: c.primary && nombre.includes('@') ? 'Principal' : nombre, color: /^#[0-9a-f]{6}$/i.test(c.backgroundColor || '') ? c.backgroundColor : 'azul' };
    });
    const lista = todos.filter((c, i) => seVe(disponibles[i].clave, disponibles[i].enGoogle));
    const calendarios = disponibles.filter((c) => seVe(c.clave, c.enGoogle)).map(({ id, nombre, color }) => ({ id, nombre, color }));
    // Los cumpleaños de Google no son un calendario de la lista, pero se eligen igual
    if (principal) disponibles.push({ clave: 'cumples', enGoogle: true, id: 'cumples', nombre: disponibles.some((c) => /^cumpleaños$/i.test(c.nombre.trim())) ? 'Cumpleaños de contactos' : 'Cumpleaños', color: 'rosa' });
    const campos = 'nextPageToken,items(status,summary,location,start,end,eventType,birthdayProperties(type),attendees(self,responseStatus))';
    const hoy = new Date(), unAnio = new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate() + 1);
    const ruta = (c) => 'calendars/' + encodeURIComponent(c.id) + '/events';
    const esCumple = (e) => e.eventType === 'birthday' && (!e.birthdayProperties || ['birthday', 'self'].includes(e.birthdayProperties.type));
    let fallidos = 0;
    const partes = await Promise.all([
      ...lista.map((c, i) => pedir(ruta(c), { singleEvents: true, orderBy: 'startTime', maxResults: 2500, maxAttendees: 1, timeMin: desde.toISOString(), timeMax: hasta.toISOString(), fields: campos })
        .then((evs) => evs.filter((e) => !esCumple(e)).flatMap((e) => traducir(e, calendarios[i].id, desde, hasta)))
        // Si falla un calendario suelto, se enseñan los demás
        .catch((e) => { if (c.primary || e.motivo !== 'google' && e.motivo !== 'sin-acceso') throw e; fallidos++; return []; })),
      principal && seVe('cumples', true) ? pedir(ruta(principal), { singleEvents: true, orderBy: 'startTime', maxResults: 2500, eventTypes: 'birthday', timeMin: desde.toISOString(), timeMax: unAnio.toISOString(), fields: campos })
        .then((evs) => evs.filter(esCumple).flatMap((e) => traducir(e, 'cumples', desde, unAnio))) : [],
    ]);
    const eventos = partes.flat();
    if (eventos.some((e) => e.calendario === 'cumples')) calendarios.push({ id: 'cumples', nombre: disponibles.find((c) => c.id === 'cumples').nombre, color: 'rosa' });
    return { fuente: 'google', actualizado: local(new Date()), cuenta: principal ? principal.id : '', calendarios, disponibles, eventos, fallidos };
  }

  // Retira el permiso en Google (si aún está vigente) y lo olvida
  function olvidar() {
    if (vigente() && window.google) { try { google.accounts.oauth2.revoke(permiso.token, () => {}); } catch (e) { /* da igual: caduca solo */ } }
    permiso = null;
  }

  return { listoParaUsar, direccionValida, vigente, preparar, pedirPermiso, leer, olvidar };
})();
