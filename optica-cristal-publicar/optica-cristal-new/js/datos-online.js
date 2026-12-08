/* Capa de datos online (Supabase). Reemplaza a datos.js con la misma forma de window.Datos,
   así catálogo y panel no cambian. El catálogo lee solo lo publicado; el panel necesita iniciar sesión. */
(function () {
  const C = OPTICA.supabase;
  const sb = window.supabase.createClient(C.url, C.clave, { auth: { persistSession: true, autoRefreshToken: true } });
  const oyentes = new Set();
  const avisar = () => oyentes.forEach((f) => f());
  const CAMPOS = ['marca', 'modelo', 'codigo', 'tipo', 'para', 'forma', 'material', 'color', 'calibre', 'puente', 'varilla', 'stock', 'minimo', 'visible', 'descripcion', 'nota', 'fotos'];

  function mensaje(error, l) {
    const t = (error && (error.message || error.error_description)) || String(error);
    if (/lentes_codigo_unico|duplicate key/i.test(t)) return `El código ${l ? l.codigo : ''} ya lo usa otro lente.`;
    if (/Failed to fetch|NetworkError|network/i.test(t)) return 'No hay conexión a internet. Revisá el wifi y probá de nuevo.';
    if (/JWT|permission|policy|row-level/i.test(t)) return 'Tu sesión venció o no tenés permiso. Volvé a entrar.';
    return 'No se pudo guardar: ' + t;
  }
  const dato = ({ data, error }, l) => { if (error) throw new Error(mensaje(error, l)); return data; };
  const limpio = (l) => ({ ...l, tipo: l.tipo || '', para: l.para || '', forma: l.forma || '', material: l.material || '', color: l.color || '', descripcion: l.descripcion || '', fotos: l.fotos || [] });

  // Las fotos nuevas llegan del panel como imagen en texto (data:); se suben al almacenamiento y se guarda su dirección.
  async function subirFotos(fotos, base) {
    const out = [];
    for (const f of fotos) {
      if (!f.startsWith('data:')) { out.push(f); continue; }
      const blob = await (await fetch(f)).blob();
      const ruta = `${base}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.webp`;
      dato(await sb.storage.from('lentes').upload(ruta, blob, { contentType: blob.type || 'image/webp', upsert: false }));
      out.push(sb.storage.from('lentes').getPublicUrl(ruta).data.publicUrl);
    }
    return out;
  }
  const idNuevo = (l) => `${l.marca}-${l.codigo}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36).slice(-4);

  let canal = null;
  function escuchar() {
    if (canal) return;
    canal = sb.channel('lentes-panel').on('postgres_changes', { event: '*', schema: 'public', table: 'lentes' }, avisar).subscribe();
  }

  window.Datos = {
    online: true,
    // El público solo recibe lo publicado, con foto y con stock, sin las cantidades.
    async publicos() { return dato(await sb.rpc('catalogo')).map(limpio); },
    async todos() { return dato(await sb.from('lentes').select('*').order('orden').order('creado')).map(limpio); },
    async movimientos() { return dato(await sb.from('movimientos').select('fecha, nombre, antes, despues').order('fecha', { ascending: false }).limit(30)); },
    async ajustarStock(id, delta) { dato(await sb.rpc('ajustar_stock', { p_id: id, p_delta: delta })); avisar(); },
    async fijarStock(id, n) { dato(await sb.from('lentes').update({ stock: Math.max(0, n) }).eq('id', id)); avisar(); },
    async mostrar(id, si) { dato(await sb.from('lentes').update({ visible: si }).eq('id', id)); avisar(); },
    async guardarLente(lente) {
      const id = lente.id || idNuevo(lente);
      const fila = {};
      CAMPOS.forEach((k) => { if (k in lente) fila[k] = lente[k]; });
      fila.fotos = await subirFotos(lente.fotos || [], id);
      if (lente.id) dato(await sb.from('lentes').update(fila).eq('id', id), lente);
      else dato(await sb.from('lentes').insert({ ...fila, id, orden: -Math.floor(Date.now() / 1000) }), lente);
      avisar();
    },
    async borrar(id) { dato(await sb.from('lentes').delete().eq('id', id)); avisar(); },
    alCambiar(f) { oyentes.add(f); },
    // Sesión del personal
    async sesion() { const { data } = await sb.auth.getSession(); return data.session; },
    async esPersonal() { const { data, error } = await sb.rpc('es_personal'); return !error && data === true; },
    async entrar(email, clave) {
      const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: clave });
      if (error) throw new Error(/invalid/i.test(error.message) ? 'Mail o contraseña incorrectos.' : mensaje(error));
      escuchar();
    },
    async cambiarClave(nueva) {
      const { error } = await sb.auth.updateUser({ password: nueva });
      if (error) throw new Error(/different|same/i.test(error.message) ? 'La contraseña nueva tiene que ser distinta de la actual.' : /weak|short|least/i.test(error.message) ? 'La contraseña es muy corta o muy simple.' : mensaje(error));
    },
    async salir() { if (canal) { sb.removeChannel(canal); canal = null; } await sb.auth.signOut(); },
    escuchar,
  };
})();
