# Panel de vida

Mi panel personal: lo abro por la mañana y veo mi día y cómo voy en todo (agenda, lo que vence, dinero, suscripciones, hábitos, salud, objetivos, gente y huchas).

## Para quién es
Para mí. No soy programador: explícame cada cambio en una frase y sin jerga.

## Cómo está hecho
- HTML, CSS y JavaScript normales. **Sin instalar nada**: se abre con doble clic en `index.html`.
- `js/datos.js` y `js/calendario.js`: solo datos de ejemplo, generados a partir de la fecha de hoy. Se publican en GitHub: nunca reciben datos reales.
- `datos/mis-datos.js`: mis datos de verdad. Empieza con `PANEL.misDatos = true;` y cada apartado que ponga (`PANEL.dinero = {…}`) sustituye entero al de ejemplo.
- `datos/mi-calendario.js`: mi agenda de verdad (ver «Actualiza el panel»). Si he conectado Google Calendar en Ajustes, manda la de Google.
- `js/google.js`: la conexión con Google Calendar desde el navegador (Ajustes → Google Calendar), solo de lectura. Funciona en la dirección publicada (https://zagio92.github.io/PanelDia/), no con doble clic en `index.html`. `PANEL.googleId` es un identificador público; **nunca pongas ahí ni en ningún archivo un «secreto de cliente»**. La agenda leída se queda en el navegador (`panel2:google`) y el permiso no se guarda. En Ajustes elijo qué calendarios se ven (`panel2:calElegidos`): de los apagados no se piden los eventos y los ya leídos se borran. El identificador real de un calendario suele ser un correo, así que se guarda solo un resumen.
- `js/sync.js` y `js/nube.js`: sincronizar dispositivos (Ajustes, opcional), con una base de datos de Supabase y la cuenta de Google de cada persona.
  - El panel sigue guardando en el navegador como siempre. `js/sync.js` compara lo guardado con lo último sincronizado (`panel2sync:estado`) y envía solo los cambios y los borrados. Si dos dispositivos cambian lo mismo, pregunta: nunca pisa nada en silencio.
  - **Todo se cifra en el dispositivo** con la clave de sincronización de cada persona (`panel2sync:clave`). Quien administra la base no puede leer nada. No añadas nunca datos sin cifrar, ni envíes la clave a ningún sitio.
  - `js/nube.js` lleva la dirección y la clave **pública** (publishable). Nunca una clave `secret` ni `service_role`. Si están vacías, la sincronización no se ve.
  - `supabase/tablas.sql`: las tablas y permisos. Se pega a mano en Supabase.
  - Si guardas algo con una clave `panel2:` nueva, además de en `COPIA` va en `SUELTOS`, `MAPAS` o `LISTAS` de `js/sync.js`; si no, no se sincroniza. El tema y la vista del calendario son de cada dispositivo.
- `js/graficos.js`: los gráficos, dibujados a mano en SVG (sin librerías).
- `js/app.js`: pinta cada tarjeta y responde a los clics. Lo que marco se guarda en el navegador (localStorage).
- Vencimientos, hábitos, cumpleaños, objetivos, huchas y suscripciones se añaden, editan y borran desde el panel. En el navegador se guardan solo los cambios sobre los datos de partida (`panel2:venceLista`, `panel2:habitosLista`, `panel2:personas`, `panel2:objetivosLista`, `panel2:huchasLista`, `panel2:suscripcionesLista`), y lo marcado aparte (`panel2:habitos`, por id). **Nunca cambies el `id` de un hábito**: ahí cuelga su historial.
- Un objetivo de ahorro puede llevar `hucha` (el id de una hucha): lo que lleva sale de ella con `conSuHucha()`, no se apunta dos veces.
- Garaje (`panel2:garaje`): una ficha por vehículo, con sus datos, `itv` y su histórico `itvs`, `seguro`, y `revFecha`/`revKm` con su histórico `revisiones`. La próxima ITV, el cobro del seguro y la revisión con fecha se ven en «Lo que vence» con `citasGaraje()`: no se copian allí, se leen de aquí. Si apago la sección, tampoco salen allí.
- Ajustes (en el menú): mi nombre y mi ciudad (`panel2:ajustes`, mandan sobre los de `datos/mis-datos.js` y los de ejemplo), y qué secciones se ven (`panel2:secciones`, solo las apagadas). Con «Personalizar el panel» (al final de la página) cambio los nombres (`panel2:nombres`) y el orden (`panel2:orden`); en el panel, `colocar()` pone cada tarjeta en el primer sitio libre para que una lista larga no deje huecos al lado (en el modo personalización el ancho lo reparte `repartir()`). El menú lateral junta secciones parecidas según `GRUPOS`. Apagar una sección nunca borra sus datos. Los tipos de «Lo que vence» también se cambian en Ajustes (`panel2:tiposVence`); «Otros» (`reloj`) no se puede quitar. «Eliminar los datos de ejemplo» (`panel2:sinEjemplos`) vacía solo lo que no venga de `datos/`: cada tarjeta tiene que saber pintarse sin datos. Una sección nueva se añade a `SECCIONES` en `js/app.js`.
- Copia de seguridad (Ajustes): «Crear copia» descarga un `.json` con lo guardado en el navegador y «Restaurar copia» lo pone en otro dispositivo, sustituyendo lo que haya. No incluye la agenda de Google ni lo que esté en `datos/`. Si guardas algo con una clave `panel2:` nueva, añádela a `COPIA` en `js/app.js`. Una copia lleva datos personales: nunca va al repositorio.
- `privacidad.html`: la política de privacidad que Google exige para publicar la conexión. Si cambia qué datos se leen o adónde van, hay que actualizarla.
- `js/version.js`: el número de versión. El panel lo compara con el publicado en GitHub y avisa si hay uno mayor (en la dirección publicada, con un botón para recargar). `PANEL.apk` es la app de Android mínima que necesita: solo sube cuando cambia la propia app, y entonces quien tenga una más antigua ve «Descargar».
- `css/estilos.css`: el diseño. Móvil hasta 760 px (barra abajo), tablet hasta 1320 px (menú estrecho, 2 columnas) y PC. Cada tarjeta se adapta a su propio ancho con `@container`. Colores en variables al principio, con modo oscuro y claro.
- `datos/`: lo privado. Además de esos dos archivos, los que te dejo para que los leas (movimientos del banco, exportación de salud, pólizas…). Está en `.gitignore`: no se sube a Git.

## «Actualiza el panel»
Cuando te lo diga, mete en `datos/mi-calendario.js` (con el mismo formato que `js/calendario.js`) mis eventos de hoy a dentro de 30 días (y los de esta semana que ya han pasado), con `actualizado` = ahora y la `fuente` de donde salen:
- Si tengo el conector de **Google Calendar**: léelo con él, de todos mis calendarios (`fuente: 'google'`).
- Si tengo el conector de **Microsoft 365**: lee mi calendario de Outlook, que es el mismo que el de Teams (`fuente: 'outlook'`).
- Si en `datos/calendario-secreto.txt` hay un enlace iCal/ICS: descárgalo y léelo (`fuente: 'ical'`). Ese enlace es privado: no lo copies en ningún otro archivo ni lo enseñes.

Solo título, hora, lugar y calendario: nada de descripciones, enlaces ni invitados. Pon cada evento en el calendario que mejor le encaje (trabajo, familia, personal, salud, casa, cumples) y dime en una frase cuántos has metido.

## «Actualiza la versión»
Cuando te lo diga, trae la última versión del programa desde GitHub (https://github.com/Zagio92/PanelDia):
1. Mira `git status`. Si hay cambios sin guardar, para y dímelo.
2. Ejecuta `git pull --ff-only origin main`. Si falla, para y dímelo: no fuerces nada.
3. No toques la carpeta `datos/`.
4. Dime en una frase qué versión tengo ahora y qué ha cambiado.

## Reglas
- Cada vez que publiques una versión nueva en GitHub, sube el número de `js/version.js` y pon el mismo en los `?v=` de `index.html`: así el móvil no se queda con archivos antiguos guardados.
- **El repositorio de GitHub es público.** Mis datos personales van solo en `datos/`, nunca en ningún archivo que se suba. Antes de cada push, comprueba que no va ninguno.
- Antes de un cambio grande, **primero el plan** y espera a que te diga que sí.
- **Un cambio cada vez.** Cuando funcione, guárdalo con un commit de Git con un mensaje en español.
- Compruébalo en el navegador (portátil y móvil) antes de decirme que está.
- Nada de librerías ni servidores salvo que te lo pida.
- Todo en español de España: fechas y euros en formato español (1.284 €, 13 de noviembre).
- El panel no envía mis datos a ningún sitio, salvo que active la sincronización: entonces van cifrados a Supabase. Si conecto Google Calendar, lee mi agenda directamente de Google; si no, a Google solo se le pide el programa de acceso al abrir Ajustes en la dirección publicada. Aparte de eso, a internet solo salen tres consultas: la ciudad, para buscarla y ver el tiempo (Open-Meteo, sin cuenta); los tipos de letra (Google Fonts); y el número de la última versión (GitHub).
