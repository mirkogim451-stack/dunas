(function () {
  const { OPC, esc, imagen, medidas } = Comun;
  const $ = (id) => document.getElementById(id);
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const NOMBRE = { ok: 'Disponible', cero: 'Sin stock' };
  let lentes = [], vista = 'todos', q = '', editando = null, fotos = [], reloj;

  const estado = (l) => (l.stock === 0 ? 'cero' : 'ok'); // manejan una unidad por lente: hay o no hay
  function avisar(t) {
    $('aviso').textContent = t;
    $('aviso').hidden = false;
    clearTimeout(reloj);
    reloj = setTimeout(() => { $('aviso').hidden = true; }, 3500);
  }
  async function hacer(promesa, ok) {
    try { await promesa; if (ok) avisar(ok); } catch (e) { avisar(e.message); cargar(); }
  }

  function pintar() {
    const n = (e) => lentes.filter((l) => estado(l) === e).length;
    $('resumen').innerHTML = [['todos', lentes.length, 'Modelos'], ['ok', n('ok'), 'Disponibles'], ['cero', n('cero'), 'Sin stock'], ['foto', lentes.filter((l) => !l.fotos.length).length, 'Sin foto']]
      .map(([k, v, t]) => `<button class="${k}" data-v="${k}" aria-pressed="${vista === k}"><b>${v}</b><span>${t}</span></button>`).join('');
    const r = lentes.filter((l) => (vista === 'todos' || (vista === 'foto' ? !l.fotos.length : estado(l) === vista)) && norm([l.marca, l.modelo, l.codigo, l.color].join(' ')).includes(norm(q)));
    $('nada').hidden = r.length > 0;
    $('lista').hidden = !r.length;
    // Se conserva el foco al repintar, para poder tocar + varias veces con teclado.
    const a = document.activeElement, fila = a && a.closest('.fila');
    const clave = fila && a.dataset.a ? [fila.dataset.id, a.dataset.a] : null;
    $('lista').innerHTML = r.map((l) => {
      const nom = esc(`${l.marca} ${l.modelo}`);
      return `<li class="fila" data-id="${esc(l.id)}"><div class="mini">${imagen(l, false)}</div>
        <div class="quien"><b>${nom}</b><span>${esc([l.codigo, l.color, medidas(l)].filter(Boolean).join(', '))}</span></div>
        <span class="estado ${estado(l)}">${NOMBRE[estado(l)]}</span>
        <div class="pasos"><button data-a="menos" aria-label="Restar uno a ${nom}"${l.stock ? '' : ' disabled'}>−</button><input data-a="n" type="number" min="0" inputmode="numeric" value="${l.stock}" aria-label="Stock de ${nom}"><button data-a="mas" aria-label="Sumar uno a ${nom}">+</button></div>
        <label class="llave"><input type="checkbox" data-a="ver"${l.visible ? ' checked' : ''} aria-label="Mostrar ${nom} en el catálogo">${!l.visible ? 'Oculto' : !l.fotos.length ? 'Falta foto' : l.stock ? 'Publicado' : 'Sin stock'}</label>
        <button class="editar" data-a="editar" aria-label="Editar ${nom}">Editar</button></li>`;
    }).join('');
    if (clave) {
      const x = $('lista').querySelector(`[data-id="${CSS.escape(clave[0])}"] [data-a="${clave[1]}"]`);
      if (x) x.focus();
    }
  }
  async function cargar() {
    lentes = await Datos.todos();
    pintar();
    const m = await Datos.movimientos();
    $('movs').innerHTML = m.slice(0, 12).map((x) => `<li><span><b>${esc(x.nombre)}</b>: de ${x.antes} a ${x.despues}</span><time>${new Date(x.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</time></li>`).join('') || '<li>Cuando cambies el stock, lo vas a ver acá.</li>';
  }
  $('resumen').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) { vista = b.dataset.v; pintar(); $('resumen').querySelector(`[data-v="${vista}"]`).focus(); }
  };
  $('buscar').oninput = (e) => { q = e.target.value; pintar(); };
  $('lista').onclick = (e) => {
    const b = e.target.closest('button[data-a]');
    if (!b) return;
    const id = b.closest('.fila').dataset.id, a = b.dataset.a;
    if (a === 'editar') editar(lentes.find((l) => l.id === id));
    else hacer(Datos.ajustarStock(id, a === 'mas' ? 1 : -1));
  };
  $('lista').onchange = (e) => {
    const id = e.target.closest('.fila').dataset.id;
    if (e.target.dataset.a === 'ver') hacer(Datos.mostrar(id, e.target.checked));
    if (e.target.dataset.a === 'n') {
      const v = Number(e.target.value);
      if (e.target.value === '' || !Number.isInteger(v) || v < 0) { avisar('El stock tiene que ser un número entero, 0 o más.'); pintar(); }
      else hacer(Datos.fijarStock(id, v));
    }
  };

  /* Alta y edición: [campo, título, control, ancho] */
  const CAMPOS = [['marca', 'Marca', 't', 'a3'], ['modelo', 'Modelo', 't', 'a3'], ['codigo', 'Código', 't'], ['tipo', 'Tipo', 's'], ['para', 'Para', 's'], ['forma', 'Forma', 's'], ['material', 'Material', 's'], ['color', 'Color', 's'],
    ['calibre', 'Calibre (mm)', 'n', 'med'], ['puente', 'Puente (mm)', 'n', 'med'], ['varilla', 'Varilla (mm)', 'n', 'med'], ['stock', 'Stock', 'n', 'a3'],
    ['descripcion', 'Descripción para el catálogo (opcional)', 'x', 'a6'], ['nota', 'Nota interna (no se muestra)', 'x', 'a6'], ['visible', 'Mostrar en el catálogo', 'c']];
  function editar(l) {
    editando = l || null;
    fotos = l ? [...l.fotos] : [];
    $('error').hidden = true;
    const v = l || { stock: 1, visible: true };
    $('ed-t').textContent = l ? `${l.marca} ${l.modelo}` : 'Nuevo lente';
    $('borrar').hidden = !l;
    $('campos').innerHTML = CAMPOS.map(([k, t, c, cl = '']) => {
      const val = esc(v[k] ?? ''), at = `id="c-${k}" name="${k}"`;
      if (c === 'c') return `<label class="llave"><input type="checkbox" ${at}${v[k] ? ' checked' : ''}>${t}</label>`;
      let ctl = `<input ${at} value="${val}"${c === 'n' ? ' type="number" min="0" inputmode="numeric"' : ' autocomplete="off"'}>`;
      if (c === 's') ctl = `<select ${at}>${l && !v[k] ? '<option value="">Sin definir</option>' : ''}${OPC[k].map((o) => `<option${v[k] === o ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
      if (c === 'x') ctl = `<textarea ${at} rows="2">${val}</textarea>`;
      return `<label class="${cl}">${t}${ctl}</label>`;
    }).join('');
    pintarFotos();
    $('editor').showModal();
  }
  function pintarFotos() {
    $('fotos').innerHTML = fotos.map((s, i) => `<figure><img src="${esc(s)}" alt="Foto ${i + 1}"><div>${i ? `<button type="button" data-p="${i}">Principal</button>` : ''}<button type="button" data-q="${i}">Quitar</button></div></figure>`).join('');
  }
  $('fotos').onclick = (e) => {
    const { p, q: x } = e.target.dataset;
    if (p) fotos.unshift(fotos.splice(+p, 1)[0]);
    else if (x) fotos.splice(+x, 1);
    else return;
    pintarFotos();
  };
  async function achicar(archivo) {
    const bmp = await createImageBitmap(archivo), k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.82);
  }
  async function sumar(archivos) {
    const destino = fotos;
    $('error').hidden = true;
    for (const a of archivos) {
      try { destino.push(await achicar(a)); } catch (e) { error(`No se pudo leer ${a.name}. Usá una foto JPG, PNG o WebP.`); }
    }
    if (destino === fotos) pintarFotos();
  }
  $('archivo').onchange = async (e) => { await sumar([...e.target.files]); e.target.value = ''; };
  const s = $('soltar');
  s.ondragover = (e) => { e.preventDefault(); s.classList.add('sobre'); };
  s.ondragleave = () => s.classList.remove('sobre');
  s.ondrop = (e) => { e.preventDefault(); s.classList.remove('sobre'); sumar([...e.dataTransfer.files]); };
  function error(t) { $('error').textContent = t; $('error').hidden = false; $('error').scrollIntoView({ block: 'center' }); }

  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const l = { id: editando ? editando.id : null, fotos };
    for (const [k, t, c] of CAMPOS) {
      const el = $('c-' + k);
      if (c === 'c') { l[k] = el.checked; continue; }
      if (c === 'n') {
        const obligatorio = k === 'stock';
        if (!el.validity.valid || (obligatorio && el.value === '')) { el.focus(); error(`${t}: poné un número entero, 0 o más.`); return; }
        l[k] = el.value === '' ? null : +el.value;
        continue;
      }
      l[k] = el.value.trim();
      if (['marca', 'modelo', 'codigo'].includes(k) && !l[k]) { el.focus(); error(`Falta completar: ${t.toLowerCase()}.`); return; }
    }
    try { await Datos.guardarLente(l); $('editor').close(); avisar(l.visible && !l.fotos.length ? 'Guardado. Se publica cuando le agregues una foto.' : 'Lente guardado'); } catch (x) { error(x.message); }
  };
  $('agregar').onclick = () => editar();
  $('editor').querySelector('.cerrar').onclick = () => $('editor').close();
  $('borrar').onclick = () => { $('cf-t').textContent = `¿Borrar ${editando.marca} ${editando.modelo}?`; $('confirma').showModal(); };
  $('cf-no').onclick = () => $('confirma').close();
  $('cf-si').onclick = async () => { $('confirma').close(); $('editor').close(); await hacer(Datos.borrar(editando.id), 'Lente borrado'); };
  Datos.alCambiar(() => { if (!$('principal').hidden) cargar().catch(() => {}); });

  // Inicio de sesión: sin sesión del personal habilitado no se muestra nada
  function verLogin(msg) {
    $('cargando').hidden = true; $('principal').hidden = true; $('salir').hidden = true; $('cambiar').hidden = true; $('login').hidden = false;
    $('l-error').hidden = !msg; $('l-error').textContent = msg || '';
    // El mail queda recordado en esta computadora; la contraseña la guarda el navegador si se lo permiten
    try { if (!$('l-mail').value) $('l-mail').value = localStorage.getItem('ocn_mail') || ''; } catch (e) { /* sin almacenamiento */ }
    ($('l-mail').value ? $('l-clave') : $('l-mail')).focus();
  }
  async function arrancar() {
    if (!Datos.online) { $('cargando').hidden = true; $('principal').hidden = false; return cargar(); }
    if (!(await Datos.sesion())) return verLogin();
    if (!(await Datos.esPersonal())) { await Datos.salir(); return verLogin('Esta cuenta no está habilitada para el panel. Pedile al encargado que la agregue.'); }
    Datos.escuchar();
    $('login').hidden = true; $('cargando').hidden = true; $('principal').hidden = false; $('salir').hidden = false; $('cambiar').hidden = !Datos.cambiarClave;
    try { await cargar(); } catch (e) { verLogin(e.message); }
  }
  $('f-login').onsubmit = async (e) => {
    e.preventDefault();
    $('l-btn').disabled = true; $('l-btn').textContent = 'Entrando…';
    try {
      await Datos.entrar($('l-mail').value, $('l-clave').value);
      try { localStorage.setItem('ocn_mail', $('l-mail').value.trim().toLowerCase()); } catch (x) { /* sin almacenamiento */ }
      $('l-clave').value = ''; await arrancar();
    }
    catch (x) { verLogin(x.message); }
    finally { $('l-btn').disabled = false; $('l-btn').textContent = 'Entrar'; }
  };
  $('salir').onclick = async () => { await Datos.salir(); verLogin(); };
  // Ojito: muestra u oculta lo que se escribe
  document.addEventListener('click', (e) => {
    const o = e.target.closest('.ojo'); if (!o) return;
    const i = o.parentElement.querySelector('input'), ver = i.type === 'password';
    i.type = ver ? 'text' : 'password';
    o.setAttribute('aria-pressed', ver); o.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
    i.focus();
  });
  // Cambiar la contraseña de la cuenta con la que se entró
  $('cambiar').onclick = () => { $('f-clave').reset(); $('c-error').hidden = true; $('d-clave').showModal(); $('c-nueva').focus(); };
  $('c-no').onclick = () => $('d-clave').close();
  $('f-clave').onsubmit = async (e) => {
    e.preventDefault();
    const a = $('c-nueva').value, b = $('c-otra').value, mal = (t) => { $('c-error').textContent = t; $('c-error').hidden = false; };
    if (a.length < 8) return mal('Usá al menos 8 caracteres.');
    if (a !== b) return mal('Las dos contraseñas no coinciden. Tocá el ojito para revisarlas.');
    $('c-si').disabled = true;
    try { await Datos.cambiarClave(a); $('d-clave').close(); avisar('Contraseña cambiada. Si el navegador pregunta, guardá la nueva.'); }
    catch (x) { mal(x.message); }
    finally { $('c-si').disabled = false; }
  };
  arrancar().catch((e) => verLogin(e.message));
})();
