// Dónde está la base de datos para sincronizar dispositivos (Ajustes → Sincronizar mis dispositivos).
// Los dos datos son públicos: Supabase los da para ponerlos en la página. Sin iniciar sesión no abren nada.
// Aquí nunca va una clave «secret» ni «service_role». Mientras estén vacíos, el panel no enseña la sincronización.
window.PANEL = window.PANEL || {};
PANEL.nube = { url: 'https://hpcvlvnteeksfotibvcg.supabase.co', clave: 'sb_publishable_zHrzWQeuJWIEZZYrI_2ogw_BCx_C021' };
