(function () {
  const { OPC, esc, armazon, imagen, enlaceWhatsApp, medidas, WA } = Comun;
  const $ = (id) => document.getElementById(id);
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const sinFiltros = () => ({ q: '', tipo: '', marca: '', para: '', forma: '', material: '' });
  let lentes = [], f = sinFiltros(), abierta = null, foto = 0;

  document.querySelectorAll('.js-wa').forEach((a) => { a.href = enlaceWhatsApp(); a.insertAdjacentHTML('afterbegin', WA); });
  document.querySelectorAll('.js-obras').forEach((b) => {
    b.hidden = !(OPTICA.obrasSociales || []).length;
    b.onclick = () => { $('obras').showModal(); $('obras').scrollTop = 0; };
  });
  // Menú de tres puntitos (celular): se despliega desde la cabecera
  const menu = $('menu'), mb = $('menu-btn'), velo = document.createElement('div');
  velo.className = 'velo'; document.body.append(velo);
  menu.hidden = false; menu.classList.add('cerrado');
  function menuAbierto(si) {
    menu.classList.toggle('cerrado', !si); document.documentElement.classList.toggle('menu-abierto', si);
    mb.setAttribute('aria-expanded', si); mb.setAttribute('aria-label', si ? 'Cerrar menú' : 'Abrir menú');
    if (si) menu.querySelector('a, button').focus({ preventScroll: true });
  }
  mb.onclick = () => menuAbierto(mb.getAttribute('aria-expanded') !== 'true');
  velo.onclick = () => menuAbierto(false);
  menu.onclick = (e) => { if (e.target.closest('a, button')) menuAbierto(false); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && mb.getAttribute('aria-expanded') === 'true') { menuAbierto(false); mb.focus(); } });
  matchMedia('(min-width: 861px)').addEventListener('change', (e) => { if (e.matches) menuAbierto(false); });
  $('obras').onclick = (e) => { if (e.target === $('obras') || e.target.closest('.cerrar')) $('obras').close(); };
  $('obras-lista').innerHTML = (OPTICA.obrasSociales || []).map(([nombre, archivo, ancho, alto]) =>
    `<li><img src="assets/obras/${esc(archivo)}.webp" alt="${esc(nombre)}" width="${ancho}" height="${alto}" loading="lazy"></li>`).join('');
  $('obras-wa').href = enlaceWhatsApp(null, 'Quiero consultar por mi cobertura. Mi obra social es: ');
  $('obras-wa').insertAdjacentHTML('afterbegin', WA);
  $('tel').textContent = OPTICA.whatsappVisible;
  $('mapa').textContent = OPTICA.direccion;
  if (OPTICA.instagram) {
    $('ig').hidden = false;
    $('ig').href = 'https://www.instagram.com/' + encodeURIComponent(OPTICA.instagram) + '/';
    $('ig').querySelector('span').textContent = '@' + OPTICA.instagram;
    $('ig').setAttribute('aria-label', `Instagram de ${OPTICA.nombre}: @${OPTICA.instagram}`);
  }
  const lugar = [OPTICA.direccion.split(',')[0], OPTICA.ciudad].filter(Boolean).join(', '); // calle y número, sin la galería
  $('mapa').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${OPTICA.nombre}, ${lugar}`);
  // Mapa embebido de Google Maps (no necesita clave) y botón para abrir el recorrido
  $('mapa-iframe').src = 'https://maps.google.com/maps?q=' + encodeURIComponent(lugar) + '&z=17&hl=es&output=embed';
  $('mapa-ir').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(lugar);
  $('mapa-caja').hidden = false;

  $('formas').innerHTML = OPC.forma.map((x) => `<button type="button" data-forma="${x}">${armazon(x, '#ffffff', false, 11)}${x}</button>`).join('');
  // La portada muestra un lente real de la forma elegida.
  let vidriera = null;
  function probar() {
    const hay = lentes.filter((l) => l.fotos && l.fotos.length && !l.agotado);
    const candidatos = f.forma ? hay.filter((l) => l.forma === f.forma) : hay;
    const l = candidatos.find((x) => x.fotos && x.fotos.length) || candidatos[0] || lentes[0];
    $('probador').hidden = !l;
    const cuantos = f.forma ? candidatos.length : 0;
    $('ver').textContent = cuantos ? `Ver ${cuantos} de forma ${f.forma.toLowerCase()}` : 'Ver lentes';
    if (!l || (vidriera && vidriera.id === l.id && vidriera.foto === (l.fotos || [])[0])) return;
    vidriera = { id: l.id, foto: (l.fotos || [])[0] };
    $('probador').innerHTML = `${imagen(l).replace(' loading="lazy"', '')}<span><small>${esc(l.marca)}</small> ${esc(l.modelo)}</span>`;
    $('probador').setAttribute('aria-label', `Ver ${l.marca} ${l.modelo}`);
  }
  $('probador').onclick = () => { if (vidriera) abrir(vidriera.id); };
  $('formas').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    f.forma = f.forma === b.dataset.forma ? '' : b.dataset.forma;
    pintar();
  };
  const extra = (l) => ((l.descripcion || '').match(/polarizado/i) || [''])[0].toLowerCase();

  function filtrados() {
    const q = norm(f.q).split(/\s+/).filter(Boolean);
    return lentes.filter((l) => ['tipo', 'marca', 'forma', 'material'].every((k) => !f[k] || l[k] === f[k])
      && (!f.para || l.para === f.para || (l.para === 'Unisex' && f.para !== 'Niños'))
      && q.every((p) => norm([l.marca, l.modelo, l.codigo, l.color, l.forma].join(' ')).includes(p)));
  }

  // Cada lente entra con una mini transición la primera vez que aparece en pantalla.
  const vistos = new Set();
  const menos = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ojo = 'IntersectionObserver' in window && Element.prototype.animate ? new IntersectionObserver((es) => {
    es.filter((e) => e.isIntersecting).forEach(({ target: t }, i) => {
      ojo.unobserve(t);
      vistos.add(t.dataset.id);
      t.classList.remove('espera');
      // Con animaciones apagadas en el equipo: solo un fundido
      t.animate([menos ? { opacity: 0 } : { opacity: 0, transform: 'translateY(40px) scale(.95)' }, { opacity: 1, transform: 'none' }],
        { duration: menos ? 600 : 750, delay: Math.min(i, 5) * 110, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
    });
  }, { threshold: .12 }) : null;
  function aparecer() {
    if (!ojo) return;
    ojo.disconnect();
    $('grilla').querySelectorAll('.lente').forEach((t) => {
      if (vistos.has(t.dataset.id)) return;
      t.classList.add('espera');
      ojo.observe(t);
    });
  }

  function pintar() {
    const activos = Object.values(f).some(Boolean), r = filtrados();
    probar();
    const marcas = [...new Set(lentes.map((l) => l.marca))].sort();
    const opciones = { ...OPC, marca: marcas.length > 1 || f.marca ? marcas : [] };
    const tipos = OPC.tipo.filter((t) => f.tipo === t || lentes.some((l) => l.tipo === t));
    $('tipos').innerHTML = ['', ...tipos].map((t) => `<button type="button" data-tipo="${t}" aria-pressed="${f.tipo === t}">${t || 'Todos'}</button>`).join('');
    $('selects').innerHTML = [['marca', 'Marca'], ['para', 'Para'], ['forma', 'Forma'], ['material', 'Material']].filter(([k]) => opciones[k].length && (f[k] || lentes.some((l) => l[k]))).map(([k, t]) =>
      `<select id="s-${k}" data-k="${k}" aria-label="${t}"><option value="">${t}</option>${opciones[k].filter((o) => f[k] === o || lentes.some((l) => l[k] === o || (k === 'para' && l.para === 'Unisex'))).map((o) => `<option${f[k] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`).join('');
    document.querySelectorAll('#formas button').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.forma === f.forma); b.hidden = !lentes.some((l) => l.forma === b.dataset.forma); });
    $('limpiar').hidden = !activos;
    $('cuenta').textContent = r.length === 1 ? '1 modelo' : `${r.length} modelos`;
    $('grilla').innerHTML = r.map((l) => `<article class="lente${l.agotado ? ' agotado' : ''}" data-id="${esc(l.id)}">${l.agotado ? '<span class="sin-stock">Sin stock</span>' : ''}
      <button type="button" class="corazon" data-fav="${esc(l.id)}" aria-pressed="false">${CORA}</button>
      <button class="foto" data-id="${esc(l.id)}" aria-label="Ver ${esc(l.marca)} ${esc(l.modelo)}">${imagen(l)}${l.fotos && l.fotos[1] && !l.agotado ? `<img class="segunda" src="${esc(l.fotos[1])}" alt="" loading="lazy">` : ''}</button>
      <div><h3><small>${esc(l.marca)}</small>${esc(l.modelo)}</h3><div class="detalle"><span>${esc([l.tipo, l.color.toLowerCase()].filter(Boolean).join(', '))}</span><span>${esc(extra(l) || medidas(l))}</span></div></div>
      <a class="boton" href="${esc(enlaceWhatsApp(l))}" target="_blank" rel="noopener" aria-label="${l.agotado ? 'Pedir aviso' : 'Consultar'} por ${esc(l.marca)} ${esc(l.modelo)} en WhatsApp">${WA}${l.agotado ? 'Avisame' : 'Consultar'}</a></article>`).join('');
    aparecer();
    marcarCorazones();
    $('vacio').hidden = r.length > 0;
    if (!r.length) {
      $('vacio').innerHTML = `${armazon('Redonda', '#8fb9bc', false)}<p>${activos ? 'No hay lentes con esos filtros. Quitá alguno o preguntanos qué tenemos.' : 'Estamos preparando el catálogo. Escribinos y te mostramos lo que hay.'}</p>
        <a class="boton" href="${esc(enlaceWhatsApp())}" target="_blank" rel="noopener">${WA}Preguntar por WhatsApp</a>`;
    }
  }

  function ficha() {
    const l = lentes.find((x) => x.id === abierta), d = $('ficha');
    if (!l) { if (d.open) d.close(); return; }
    const fotos = l.fotos || [];
    if (foto >= fotos.length) foto = 0;
    const dato = (t, v) => (v ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '');
    const med = [['Calibre', l.calibre], ['Puente', l.puente], ['Varilla', l.varilla]].filter((m) => m[1]);
    const orden = ordenFicha(), pos = orden.findIndex((x) => x.id === l.id);
    const otros = lentes.filter((x) => x.marca === l.marca && x.modelo === l.modelo);
    const etiqueta = (x) => [x.color, otros.some((o) => o.tipo !== x.tipo) ? x.tipo : ''].filter(Boolean).join(' · ') || x.codigo;
    d.innerHTML = `<div class="ficha"><div class="ficha-foto">${fotos.length ? `<div class="zoom" title="Tocá para ampliar">${imagen({ ...l, fotos: fotos.slice(foto, foto + 1) }).replace(' loading="lazy"', ' decoding="async"')}<span class="lupa" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/></svg></span></div>` : imagen(l)}
      ${fotos.length > 1 ? `<div class="minis">${fotos.map((s, i) => `<button data-foto="${i}" aria-label="Foto ${i + 1}" aria-pressed="${i === foto}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : ''}</div>
      <div class="ficha-txt"><div class="ficha-cab">${orden.length > 1 && pos > -1 ? `<div class="ficha-nav"><button type="button" data-mover="-1" aria-label="Lente anterior">‹</button><span>${pos + 1} de ${orden.length}</span><button type="button" data-mover="1" aria-label="Lente siguiente">›</button></div>` : '<span></span>'}<button class="cerrar" aria-label="Cerrar">×</button></div><h2 id="ficha-t"><small>${esc(l.marca)}</small>${esc(l.modelo)}</h2>${l.agotado ? '<p class="aviso-agotado">Sin stock por ahora. Escribinos y te avisamos cuando vuelva.</p>' : ''}
      ${l.descripcion ? `<p>${esc(l.descripcion)}</p>` : ''}
      ${otros.length > 1 ? `<div class="variantes"><p>Este modelo también en</p><div>${otros.map((x) => `<button type="button" data-otro="${esc(x.id)}" aria-pressed="${x.id === l.id}" aria-label="${esc(etiqueta(x))}">${imagen(x, false)}<span>${esc(etiqueta(x))}</span></button>`).join('')}</div></div>` : ''}
      <dl>${dato('Tipo', l.tipo)}${dato('Para', l.para)}${dato('Forma', l.forma)}${dato('Material', l.material)}${dato('Color', l.color)}</dl>
      ${med.length ? `<div class="medidas">${med.map((m) => `<div><b>${esc(m[1])}</b>${m[0]} (mm)</div>`).join('')}</div>` : ''}
      <div class="ficha-acc"><button type="button" class="boton claro guardar" data-fav="${esc(l.id)}" aria-pressed="false">${CORA}<span class="txt">Guardar</span></button><a class="boton" href="${esc(enlaceWhatsApp(l))}" target="_blank" rel="noopener">${WA}${l.agotado ? 'Avisame cuando vuelva' : 'Consultar por WhatsApp'}</a></div></div>${parecidos(l)}</div>`;
    marcarCorazones();
    if (!d.open) d.showModal();
    precargar();
  }
  // "También te pueden gustar": mismo tipo y forma primero, después marca y material. Nunca el mismo modelo.
  function parecidos(l) {
    const mezcla = (id) => [...(id + l.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); // orden fijo pero distinto por lente
    const puntos = (x) => (x.tipo && x.tipo === l.tipo ? 3 : 0) + (x.forma && x.forma === l.forma ? 2 : 0) + (x.marca === l.marca ? 1 : 0) + (x.material && x.material === l.material ? 1 : 0);
    const r = lentes.filter((x) => (x.modelo !== l.modelo || x.marca !== l.marca) && !x.agotado)
      .map((x) => [x, puntos(x), mezcla(x.id)]).filter(([, p]) => p > 0)
      .sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([x]) => x)
      .filter((x, i, arr) => arr.findIndex((y) => y.marca === x.marca && y.modelo === x.modelo) === i).slice(0, 4); // un color por modelo
    if (!r.length) return '';
    return `<section class="parecidos" aria-labelledby="par-t"><h3 id="par-t">También te pueden gustar</h3><div>${r.map((x) => `<button type="button" data-otro="${esc(x.id)}" data-dir="1"><span class="par-foto">${imagen(x)}</span><small>${esc(x.marca)}</small><b>${esc(x.modelo)}</b><span class="par-det">${esc([x.tipo, x.color.toLowerCase()].filter(Boolean).join(', '))}</span></button>`).join('')}</div></section>`;
  }
  // Orden para pasar de lente: lo filtrado en el catálogo, o todos
  function ordenFicha() {
    const r = filtrados();
    return r.some((x) => x.id === abierta) ? r : lentes;
  }
  // Cambia de lente dentro de la ficha, con un deslizamiento hacia el lado elegido
  function irA(id, dir) {
    if (!id || id === abierta) return;
    abierta = id; foto = 0;
    history.replaceState(null, '', '#lente-' + id);
    zoom = null;
    ficha();
    $('ficha').scrollTop = 0;
    entrar($('ficha').querySelector('.ficha'), dir);
  }
  function mover(dir) {
    const o = ordenFicha(), i = o.findIndex((x) => x.id === abierta);
    if (i < 0 || o.length < 2) return;
    irA(o[(i + dir + o.length) % o.length].id, dir);
  }
  // Pantallas: inicio, lentes y lentes de contacto. El local queda abajo en todas.
  const VISTAS = [...document.querySelectorAll('[data-vista]')];
  let vista = null;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function vistaDe(h) {
    if (/^#(lente-|catalogo$|lentes$)/.test(h)) return 'lentes';
    if (h === '#contacto') return 'contacto';
    if (h === '#local') return vista || 'inicio';
    return 'inicio';
  }
  function mostrar(v) {
    if (v === vista) return false;
    const primera = vista === null; vista = v;
    const cambiar = () => {
      VISTAS.forEach((s) => { s.hidden = s.dataset.vista !== v; });
      document.querySelectorAll('[data-ir]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.ir === v));
      if (!primera && location.hash !== '#local') scrollTo({ top: 0, behavior: 'instant' });
    };
    if (primera) { cambiar(); return true; }
    if (document.startViewTransition && !quieto) document.startViewTransition(cambiar);
    else {
      cambiar();
      const s = VISTAS.find((x) => x.dataset.vista === v);
      s.animate([{ opacity: 0, transform: quieto ? 'none' : 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: quieto ? 400 : 500, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }
    return true;
  }
  function ruta() {
    mostrar(vistaDe(location.hash));
    porHash();
    // Al salir de la ficha, la lista queda donde estaba
    if (altura !== null && !location.hash.startsWith('#lente-')) {
      const y = altura; altura = null;
      scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' }));
    }
  }
  addEventListener('hashchange', ruta);
  // Tocar el enlace de la pantalla en la que ya estás: vuelve arriba
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-ir]'); if (a && a.dataset.ir === vista && location.hash === a.getAttribute('href')) scrollTo({ top: 0, behavior: 'smooth' }); });
  mostrar(vistaDe(location.hash));

  let empujada = false, altura = null; // la ficha agregó una entrada al historial; dónde estaba la lista
  function abrir(id) { altura = scrollY; history.pushState(null, '', '#lente-' + id); empujada = true; porHash(); }
  function porHash() {
    const m = location.hash.match(/^#lente-(.+)$/);
    abierta = m ? m[1] : null;
    foto = 0;
    ficha();
  }
  $('grilla').onclick = (e) => {
    const h = e.target.closest('[data-fav]');
    if (h) { alternar(h.dataset.fav, h.closest('.lente').querySelector('.foto')); return; }
    const b = e.target.closest('.foto');
    if (b) abrir(b.dataset.id);
  };
  $('ficha').onclick = (e) => {
    const g = e.target.closest('[data-fav]');
    if (g) { alternar(g.dataset.fav, $('ficha').querySelector('.ficha-foto')); return; }
    const mv = e.target.closest('[data-mover]'), ot = e.target.closest('[data-otro]');
    if (mv) { mover(+mv.dataset.mover); return; }
    if (ot) { irA(ot.dataset.otro, +(ot.dataset.dir || 0)); return; }
    const z = e.target.closest('.zoom');
    if (z) { if (arrastre < 8) ampliar(z, e); return; }
    const m = e.target.closest('[data-foto]');
    if (m) { foto = +m.dataset.foto; zoom = null; ficha(); $('ficha').querySelector(`[data-foto="${foto}"]`).focus(); }
    else if (e.target === $('ficha') || e.target.closest('.cerrar')) $('ficha').close();
  };
  // Zoom: un toque amplía en ese punto; arrastrando se recorre la foto (sigue al dedo); otro toque lo cierra
  const ESCALA = 2.4;
  let zoom = null; // { z, img, tx, ty, w, h }
  const limitar = (v, max) => Math.min(max, Math.max(-max, v));
  function ubicar(sinTransicion) {
    const { img, tx, ty } = zoom;
    img.style.transition = sinTransicion ? 'none' : '';
    img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${ESCALA})`;
  }
  function apuntar(x, y) { // deja el punto (x, y) de la pantalla en su lugar
    const r = zoom.z.getBoundingClientRect(), mx = (ESCALA - 1) * r.width / 2, my = (ESCALA - 1) * r.height / 2;
    zoom.tx = limitar((r.left + r.width / 2 - x) * (ESCALA - 1), mx);
    zoom.ty = limitar((r.top + r.height / 2 - y) * (ESCALA - 1), my);
  }
  function ampliar(z, e) {
    if (zoom && zoom.z === z) {
      zoom.img.style.transition = ''; zoom.img.style.transform = '';
      z.classList.remove('ampliada'); z.title = 'Tocá para ampliar'; zoom = null; return;
    }
    zoom = { z, img: z.querySelector('img'), tx: 0, ty: 0 };
    apuntar(e.clientX, e.clientY); ubicar(false);
    z.classList.add('ampliada'); z.title = 'Tocá para achicar';
  }
  let cuadro = 0, mx0 = 0, my0 = 0;
  $('ficha').addEventListener('mousemove', (e) => {
    if (!zoom || !e.target.closest('.zoom')) return;
    mx0 = e.clientX; my0 = e.clientY;
    if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; if (zoom) { apuntar(mx0, my0); ubicar(true); } });
  });

  // Gestos con el dedo: la ficha (o la foto) sigue al dedo y al soltar pasa o vuelve a su lugar
  let arrastre = 0, g = null;
  $('ficha').addEventListener('mousedown', () => { arrastre = 0; });
  $('ficha').addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) { g = null; return; }
    const t = e.touches[0], foto0 = e.target.closest('.ficha-foto');
    arrastre = 0;
    g = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, t0: performance.now(), eje: null,
      zona: e.target.closest('.zoom.ampliada') ? 'zoom' : foto0 ? 'foto' : e.target.closest('.variantes, .minis, .ficha-nav') ? null : 'lente' };
    if (g.zona === 'zoom') { g.tx = zoom.tx; g.ty = zoom.ty; }
  }, { passive: true });
  $('ficha').addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0]; g.x = t.clientX; g.y = t.clientY;
    const dx = g.x - g.x0, dy = g.y - g.y0;
    arrastre = Math.max(arrastre, Math.abs(dx), Math.abs(dy));
    if (g.zona === 'zoom') {
      const r = zoom.z.getBoundingClientRect();
      zoom.tx = limitar(g.tx + dx, (ESCALA - 1) * r.width / 2); zoom.ty = limitar(g.ty + dy, (ESCALA - 1) * r.height / 2);
      if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; if (zoom) ubicar(true); });
      return;
    }
    if (!g.eje && arrastre > 10) g.eje = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    if (g.eje !== 'h' || !g.zona) return;
    const el = blanco(g.zona);
    if (!el) return;
    if (!cuadro) cuadro = requestAnimationFrame(() => {
      cuadro = 0; if (!g) return;
      const d = g.x - g.x0;
      el.style.transition = 'none';
      el.style.transform = `translate3d(${d}px, 0, 0)`;
      el.style.opacity = g.zona === 'lente' ? 1 - Math.min(.45, Math.abs(d) / 700) : '';
    });
  }, { passive: true });
  function blanco(zona) {
    if (zona === 'lente') return $('ficha').querySelector('.ficha');
    const l = lentes.find((x) => x.id === abierta);
    return l && l.fotos.length > 1 ? $('ficha').querySelector('.zoom > img') : null;
  }
  $('ficha').addEventListener('touchend', () => {
    if (!g) return;
    const gg = g; g = null;
    if (gg.zona === 'zoom' || gg.eje !== 'h' || !gg.zona) return;
    const el = blanco(gg.zona);
    if (!el) return;
    const dx = gg.x - gg.x0, vel = Math.abs(dx) / Math.max(1, performance.now() - gg.t0), sigue = Math.abs(dx) > 80 || (vel > .45 && Math.abs(dx) > 30);
    const volver = () => { el.style.transition = 'transform .28s cubic-bezier(.2, .8, .2, 1), opacity .28s'; el.style.transform = ''; el.style.opacity = ''; };
    if (!sigue) { volver(); return; }
    const dir = dx < 0 ? 1 : -1, ancho = el.getBoundingClientRect().width;
    el.style.transition = 'transform .2s cubic-bezier(.4, 0, 1, 1), opacity .2s';
    el.style.transform = `translate3d(${-dir * ancho * .6}px, 0, 0)`; el.style.opacity = '0';
    setTimeout(() => {
      if (gg.zona === 'lente') mover(dir);
      else { const l = lentes.find((x) => x.id === abierta); foto = (foto + dir + l.fotos.length) % l.fotos.length; ficha(); entrar($('ficha').querySelector('.zoom > img'), dir); }
    }, 190);
  });
  // La nueva entra desde el lado contrario, cuando la imagen ya está lista
  function entrar(el, dir) {
    if (!el || !el.animate) return;
    const img = el.tagName === 'IMG' ? el : el.querySelector('.zoom > img');
    const ir = () => el.animate([{ opacity: 0, transform: quieto || !dir ? 'none' : `translate3d(${dir * 60}px, 0, 0)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    if (img && img.decode && !img.complete) { el.style.opacity = '0'; img.decode().catch(() => {}).then(() => { el.style.opacity = ''; ir(); }); } else ir();
  }
  // Las fotos de los lentes de al lado quedan precargadas para que el cambio sea instantáneo
  function precargar() {
    const o = ordenFicha(), i = o.findIndex((x) => x.id === abierta);
    if (i < 0) return;
    [o[(i + 1) % o.length], o[(i - 1 + o.length) % o.length]].forEach((l) => { if (l && l.fotos && l.fotos[0]) { const im = new Image(); im.src = l.fotos[0]; } });
  }
  addEventListener('keydown', (e) => {
    if (!$('ficha').open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight') mover(1);
    if (e.key === 'ArrowLeft') mover(-1);
  });
  $('ficha').onclose = () => {
    abierta = null;
    if (location.hash.startsWith('#lente-')) {
      if (empujada) history.back(); // así el botón atrás no queda repetido
      else history.replaceState(null, '', vista === 'lentes' ? '#catalogo' : vista === 'contacto' ? '#contacto' : location.pathname + location.search);
    }
    empujada = false;
  };
  $('tipos').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) { f.tipo = b.dataset.tipo; pintar(); $('tipos').querySelector('[aria-pressed=true]').focus(); }
  };
  $('selects').onchange = (e) => {
    const k = e.target.dataset.k;
    f[k] = e.target.value;
    pintar();
    $('s-' + k).focus();
  };
  $('buscar').oninput = (e) => { f.q = e.target.value; pintar(); };
  $('filtros').onsubmit = (e) => e.preventDefault();
  $('filtros').onreset = () => { f = sinFiltros(); pintar(); };

  // Lentes de contacto: marcas en stock y verificador de graduación
  const CL = OPTICA.contacto;
  if (!CL) $('contacto').remove();
  else {
    const lenteSvg = '<svg class="cl-dibujo" viewBox="0 0 200 150" aria-hidden="true"><ellipse cx="100" cy="88" rx="74" ry="30" fill="#dff1f2"/><path d="M26 86C30 46 62 28 100 28s70 18 74 58" fill="none" stroke="#009599" stroke-width="6" stroke-linecap="round"/><path d="M40 84c6-30 30-44 60-44" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/></svg>';
    $('marcas').innerHTML = CL.marcas.map((m) => `<article class="marca-cl">${m.foto ? `<img src="assets/contacto/${esc(m.foto)}" alt="Caja de ${esc(m.nombre)}" loading="lazy">` : lenteSvg}<div><h3>${esc(m.nombre)}</h3><p>${esc(m.detalle)}</p><span class="en-stock">En stock</span></div></article>`).join('');
    const fmt = (n) => (n > 0 ? '+' : '') + n.toFixed(2).replace('.', ',');
    const pasos = [];
    for (let n = -12; n <= 8; n += Math.abs(n) > 6 ? 0.5 : 0.25) pasos.push(Math.round(n * 100) / 100);
    const opciones = '<option value="">Elegí</option>' + pasos.map((n) => `<option value="${n}">${n === 0 ? '0,00 (neutro)' : fmt(n)}</option>`).join('');
    $('od').innerHTML = opciones; $('oi').innerHTML = opciones;
    $('cmarca').innerHTML = ['Cualquiera de las dos', ...CL.marcas.map((m) => m.nombre)].map((m) => `<option>${esc(m)}</option>`).join('');
    const enStock = (n) => CL.stock.some(([a, b]) => n >= a && n <= b);
    function revisar() {
      const ojos = [['Ojo derecho', $('od').value], ['Ojo izquierdo', $('oi').value]].filter(([, v]) => v !== '');
      let html = '';
      if (!ojos.length) html = '<p class="nota">Elegí la graduación de al menos un ojo.</p>';
      else {
        html = '<ul>' + ojos.map(([o, v]) => { const ok = enStock(+v); return `<li class="${ok ? 'ok' : 'pedido'}"><span>${o} <b>${fmt(+v)}</b></span><span>${ok ? 'En stock' : 'Por pedido'}</span></li>`; }).join('') + '</ul>';
      }
      $('veredicto').innerHTML = html;
      // El mensaje lleva solo lo que la persona eligió
      const marca = $('cmarca').selectedIndex > 0 ? $('cmarca').value : '';
      const t = [
        `Quiero consultar por lentes de contacto${marca ? ' ' + marca : ''}.`,
        ...ojos.map(([o, v]) => `${o}: ${fmt(+v)} (${enStock(+v) ? 'figura en stock' : 'figura por pedido'})`),
      ].filter(Boolean).join('\n');
      $('cwa').href = enlaceWhatsApp(null, t);
    }
    $('cwa').insertAdjacentHTML('afterbegin', WA);
    $('medir').addEventListener('change', revisar);
    $('medir').onsubmit = (e) => e.preventDefault();
    revisar();
  }

  // Mi selección: corazones guardados en este navegador y consulta conjunta por WhatsApp
  const CORA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.7 4 7.3 4c2 0 3.5 1.1 4.7 2.8C13.2 5.1 14.7 4 16.7 4c3.6 0 5.9 3.6 4.6 7.1-1.8 4.8-9.3 9.4-9.3 9.4Z"/></svg>';
  const CLAVE_SEL = 'ocn_seleccion';
  let elegidos = [];
  try { elegidos = JSON.parse(localStorage.getItem(CLAVE_SEL)) || []; } catch (e) { elegidos = []; }
  const guardarSel = () => { try { localStorage.setItem(CLAVE_SEL, JSON.stringify(elegidos)); } catch (e) { /* sin almacenamiento: dura mientras esté abierta */ } };
  const visibles = () => elegidos.map((id) => lentes.find((l) => l.id === id)).filter(Boolean);
  function marcarCorazones() {
    document.querySelectorAll('[data-fav]').forEach((b) => {
      const si = elegidos.includes(b.dataset.fav), l = lentes.find((x) => x.id === b.dataset.fav);
      b.setAttribute('aria-pressed', si);
      const nom = l ? `${l.marca} ${l.modelo}` : 'este lente';
      b.setAttribute('aria-label', si ? `Quitar ${nom} de mi selección` : `Guardar ${nom} en mi selección`);
      const t = b.querySelector('.txt'); if (t) t.textContent = si ? 'Guardado' : 'Guardar';
    });
    const n = visibles().length;
    $('sel-cuenta').hidden = !n; $('sel-cuenta').textContent = n;
    $('sel-btn').setAttribute('aria-label', n ? `Mi selección, ${n} ${n === 1 ? 'lente' : 'lentes'}` : 'Mi selección, vacía');
    if ($('seleccion').open) pintarSel();
  }
  // El lente vuela hasta el corazón de la cabecera
  function volar(desde) {
    const img = desde && desde.querySelector('img'), meta = $('sel-btn');
    if (!img || quieto || !img.animate) return;
    const a = img.getBoundingClientRect(), d = meta.getBoundingClientRect();
    const c = img.cloneNode(); c.className = 'volando'; c.removeAttribute('loading');
    Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    document.body.append(c);
    const dx = d.left + d.width / 2 - (a.left + a.width / 2), dy = d.top + d.height / 2 - (a.top + a.height / 2);
    c.animate([{ transform: 'none', opacity: 1, borderRadius: '20px' }, { transform: `translate(${dx * .35}px, ${dy * .35 - 60}px) scale(.55)`, opacity: 1, offset: .45 }, { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: .4, borderRadius: '50%' }],
      { duration: 750, easing: 'cubic-bezier(.5, 0, .3, 1)' }).onfinish = () => { c.remove(); meta.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' }); };
  }
  function alternar(id, origen) {
    const si = !elegidos.includes(id);
    elegidos = si ? [...elegidos, id] : elegidos.filter((x) => x !== id);
    guardarSel(); marcarCorazones();
    if (si) { volar(origen); try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* sin vibración */ } }
  }
  function pintarSel() {
    const v = visibles();
    $('sel-sub').textContent = v.length ? `${v.length} ${v.length === 1 ? 'lente guardado' : 'lentes guardados'}` : 'Guardá los que te gusten';
    $('sel-lista').hidden = !v.length; $('sel-pie').hidden = !v.length; $('sel-vacia').hidden = !!v.length;
    $('sel-lista').innerHTML = v.map((l) => `<li><button type="button" class="sel-foto" data-ver="${esc(l.id)}" aria-label="Ver ${esc(l.marca)} ${esc(l.modelo)}">${imagen(l)}</button>
      <div><small>${esc(l.marca)}</small><b>${esc(l.modelo)}</b><span>${esc([l.tipo, l.color.toLowerCase()].filter(Boolean).join(', '))}${l.agotado ? ' · sin stock' : ''}</span></div>
      <button type="button" class="sel-quitar" data-quitar="${esc(l.id)}" aria-label="Quitar ${esc(l.marca)} ${esc(l.modelo)}">×</button></li>`).join('');
    const t = 'Me interesan estos lentes que vi en el catálogo:\n' + v.map((l, i) => `${i + 1}. *${l.marca} ${l.modelo}*, ${l.color.toLowerCase() || 'sin color'} (código ${l.codigo})`).join('\n');
    $('sel-wa').href = enlaceWhatsApp(null, t);
  }
  $('sel-wa').insertAdjacentHTML('afterbegin', WA);
  $('sel-btn').onclick = () => { pintarSel(); $('seleccion').showModal(); $('seleccion').scrollTop = 0; };
  $('seleccion').onclick = (e) => {
    const d = $('seleccion'), q = e.target.closest('[data-quitar]'), ver = e.target.closest('[data-ver]');
    if (q) {
      const li = q.closest('li'), id = q.dataset.quitar;
      const fin = () => { elegidos = elegidos.filter((x) => x !== id); guardarSel(); marcarCorazones(); };
      if (li.animate && !quieto) li.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(40px)' }], { duration: 220, easing: 'ease-in' }).onfinish = fin; else fin();
    } else if (ver) { d.close(); abrir(ver.dataset.ver); }
    else if (e.target.closest('#sel-vaciar')) { elegidos = []; guardarSel(); marcarCorazones(); }
    else if (e.target.closest('#sel-ver') || e.target === d || e.target.closest('.cerrar')) d.close();
  };
  addEventListener('storage', (e) => { if (e.key === CLAVE_SEL) { try { elegidos = JSON.parse(e.newValue) || []; } catch (x) { elegidos = []; } marcarCorazones(); } });

  async function cargar() { lentes = await Datos.publicos(); pintar(); if (abierta) ficha(); }
  Datos.alCambiar(cargar);
  cargar().then(porHash);
})();
