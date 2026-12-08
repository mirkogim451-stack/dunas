(() => {
  "use strict";
  document.documentElement.classList.add("js");

  const C = window.TALLER || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pend = (txt = "A confirmar") => `<span class="pendiente">${txt}</span>`;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Mini transición al cambiar de página ---------- */
  const velo = document.createElement("div");
  velo.className = "velo";
  velo.setAttribute("aria-hidden", "true");
  velo.innerHTML = '<img src="assets/logo-letras.webp" alt="" width="1400" height="118">';
  document.body.appendChild(velo);
  const trans = $(".trans");
  // terminada la entrada, las columnas vuelven a su estado normal (listas para la salida)
  const finEntrada = () => document.documentElement.classList.remove("trans-columnas");
  setTimeout(finEntrada, 1300);
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== "_self") return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname)) return;
    if (url.pathname === location.pathname && url.hash) return; // ancla en la misma página
    e.preventDefault();
    try { sessionStorage.setItem("gd21-visto", "1"); } catch (err) {}
    const modo = C.transicion === "cortina" ? "cortina" : "columnas";
    try { sessionStorage.setItem("gd21-trans", modo); } catch (err) {}
    if (modo === "columnas" && trans) { finEntrada(); void trans.offsetWidth; trans.classList.add("is-in"); setTimeout(() => { location.href = url.href; }, 900); }
    else { velo.classList.add("is-on"); setTimeout(() => { location.href = url.href; }, 740); }
  });
  // al volver con "atrás", que no quede el velo puesto
  addEventListener("pageshow", (e) => { if (e.persisted) { velo.classList.remove("is-on"); if (trans) trans.classList.remove("is-in"); } });

  /* ---------- Pantalla de carga ---------- */
  const loader = document.getElementById("loader");
  if (loader) {
    const rapido = document.documentElement.classList.contains("loader-rapido");
    const minimo = rapido ? 0 : 4000; // ms que se ve como mínimo
    const t0 = performance.now();
    let cerrado = false;
    const cerrar = () => {
      if (cerrado) return; cerrado = true;
      setTimeout(() => {
        loader.classList.add("is-done");
        try { sessionStorage.setItem("gd21-visto", "1"); } catch (e) {}
        setTimeout(() => loader.remove(), 900);
      }, Math.max(0, minimo - (performance.now() - t0)));
    };
    if (document.readyState === "complete") cerrar(); else addEventListener("load", cerrar);
    setTimeout(cerrar, 6000); // por si alguna imagen tarda demasiado
  }

  /* ---------- Textos base ---------- */
  $$("[data-t]").forEach((el) => { if (C[el.dataset.t]) el.textContent = C[el.dataset.t]; });
  if (C.nombre) document.title = `${C.nombre} — Car Detailing`;
  const yearEl = $("#year"); if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- WhatsApp ---------- */
  const waNum = (C.whatsapp || "").replace(/\D/g, "");
  const waLink = (msg) => `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
  if (!waNum) console.warn("[config] Falta el número de WhatsApp en js/config.js");
  // todos los botones de WhatsApp del sitio (principal, flotante y cierres de página)
  $$("#waMain, #waFloat, [data-wa]").forEach((a) => { a.href = waLink(C.mensajeWhatsapp || ""); });

  /* ---------- Imágenes de hero y estudio ---------- */
  const img = (src, alt, extra = "") => `<img src="${esc(src)}" alt="${esc(alt)}" ${extra}>`;
  if (C.hero && C.hero.src && $("#heroMedia")) {
    $("#heroMedia").innerHTML = img(C.hero.src, C.hero.alt, `fetchpriority="high" decoding="async" style="object-position:${esc(C.hero.posicion || "center")}"`);
    $("#inicio").classList.add("hero--photo");
  }
  if (C.nosotros && C.nosotros.src && $("#aboutFigure")) {
    $("#aboutFigure").innerHTML = img(C.nosotros.src, C.nosotros.alt, 'loading="lazy" decoding="async"');
  }

  /* ---------- Servicios ---------- */
  const servicios = C.servicios || [];
  const servicesList = $("#servicesList");
  if (servicesList) servicesList.innerHTML = servicios.map((s, i) => `
    <li class="service reveal">
      <span class="service__n">${String(i + 1).padStart(2, "0")}</span>
      <h3 class="service__name">${esc(s.nombre)}</h3>
      <p class="service__desc">${esc(s.descripcion)}</p>
      <div class="service__media">
        ${s.foto ? img(s.foto, s.nombre, `loading="lazy" decoding="async" style="object-position:${esc(s.posicion || "center")}"`) : `<div class="ph" data-ph="${esc(s.nombre)}"></div>`}
      </div>
    </li>`).join("");
  if ($("#f-servicio")) $("#f-servicio").insertAdjacentHTML("beforeend",
    servicios.map((s) => `<option>${esc(s.nombre)}</option>`).join("") + "<option>No estoy seguro / quiero asesoramiento</option>");

  /* ---------- Galería ---------- */
  const catNames = { abrillantado: "Abrillantado", correccion: "Corrección de barniz", ceramico: "Cerámico", motor: "Detallado de motor" };
  const fotos = (C.galeria || []).filter((f) => f && f.src);
  const grid = $("#galleryGrid");

  if (grid) {
  if (fotos.length) {
    grid.innerHTML = fotos.map((f, i) => `
      <button class="g-item g-item--${esc(f.formato || "horizontal")} reveal" data-cat="${esc(f.categoria)}" data-i="${i}" aria-label="Ampliar: ${esc(f.alt || catNames[f.categoria] || "trabajo")}">
        ${img(f.src, f.alt || "", 'loading="lazy" decoding="async" width="670" height="875"')}
        <span class="g-item__cap">${esc(f.alt || catNames[f.categoria] || "")}</span>
      </button>`).join("");
  } else {
    // Maqueta de la composición editorial hasta recibir las fotos reales del taller
    const demo = [
      ["abrillantado", "vertical"], ["correccion", "horizontal"], ["ceramico", "vertical"],
      ["motor", "horizontal"], ["ceramico", "horizontal"], ["correccion", "vertical"],
    ];
    grid.innerHTML = demo.map(([cat, fmt]) => `
      <div class="g-item g-item--${fmt} g-item--ph reveal" data-cat="${cat}">
        <div class="ph" data-ph="${catNames[cat]}"></div>
      </div>`).join("");
    grid.insertAdjacentHTML("afterend", '<p class="gallery__note">Espacio reservado para las fotografías reales del taller.</p>');
  }

  $("#filters").addEventListener("click", (e) => {
    const b = e.target.closest(".filter");
    if (!b) return;
    $$(".filter").forEach((x) => { x.classList.toggle("is-active", x === b); x.setAttribute("aria-pressed", x === b); });
    $$(".g-item", grid).forEach((it) => it.classList.toggle("is-hidden", b.dataset.f !== "todos" && it.dataset.cat !== b.dataset.f));
  });

  /* ---------- Lightbox ---------- */
  const lb = $("#lightbox"), lbImg = $("#lbImg"), lbCap = $("#lbCap");
  let cur = 0, lastFocus = null;
  const visibles = () => $$(".g-item:not(.is-hidden):not(.g-item--ph)", grid);
  const show = (i) => {
    const list = visibles();
    if (!list.length) return;
    cur = (i + list.length) % list.length;
    const f = fotos[+list[cur].dataset.i];
    lbImg.src = f.src; lbImg.alt = f.alt || "";
    lbCap.textContent = f.alt || catNames[f.categoria] || "";
  };
  const openLb = (btn) => {
    lastFocus = btn;
    show(visibles().indexOf(btn));
    lb.hidden = false;
    requestAnimationFrame(() => lb.classList.add("is-open"));
    document.body.style.overflow = "hidden";
    $("#lbClose").focus();
  };
  const closeLb = () => {
    lb.classList.remove("is-open");
    setTimeout(() => { lb.hidden = true; lbImg.removeAttribute("src"); }, 300);
    document.body.style.overflow = "";
    lastFocus && lastFocus.focus();
  };
  grid.addEventListener("click", (e) => { const b = e.target.closest("button.g-item"); if (b) openLb(b); });
  $("#lbClose").onclick = closeLb;
  $("#lbPrev").onclick = () => show(cur - 1);
  $("#lbNext").onclick = () => show(cur + 1);
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.classList.contains("lightbox__figure")) closeLb(); });
  let tx = 0;
  lb.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", (e) => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) show(cur + (d < 0 ? 1 : -1)); });
  document.addEventListener("keydown", (e) => {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowRight") show(cur + 1);
    if (e.key === "ArrowLeft") show(cur - 1);
    if (e.key === "Tab") { // foco atrapado dentro del lightbox
      const f = $$("button", lb), first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  } // fin galería

  /* ---------- Datos de contacto ---------- */
  const ig = (C.instagram || "").replace(/^@/, "");
  if ($("#infoIg")) $("#infoIg").innerHTML = ig ? `<a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">@${esc(ig)}</a>` : pend();
  const dir = [C.direccion, C.ciudad].filter(Boolean).join(", ");
  const maps = C.mapsUrl || (C.direccion && C.ciudad ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${C.direccion}, ${C.ciudad}, Argentina`)}` : "");
  if ($("#infoDir")) $("#infoDir").innerHTML = dir ? (maps ? `<a href="${esc(maps)}" target="_blank" rel="noopener">${esc(dir)} ↗</a>` : esc(dir)) : pend();
  /* Mapa en el pie (carga el iframe recién cuando se acerca a la vista) */
  if ($("#footerMap") && dir) {
    $("#footerMap").hidden = false;
    $("#footerDir").textContent = dir;
    $("#footerMapsLink").href = maps;
    const q = encodeURIComponent([C.nombreMaps, C.direccion, C.ciudad, "Argentina"].filter(Boolean).join(", "));
    const frame = $("#footerMapFrame");
    const load = () => { if (!frame.firstChild) frame.innerHTML = `<iframe src="https://www.google.com/maps?q=${q}&z=16&output=embed" title="Mapa: ${esc(dir)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`; };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { load(); io.disconnect(); } }, { rootMargin: "400px" });
      io.observe(frame);
    } else load();
  }
  /* Reseñas de Google */
  const R = C.resenas;
  if ($("#resenas") && R && (R.items || []).length) {
    const stars = '<span class="stars" aria-hidden="true">★★★★★</span>';
    $("#resenas").hidden = false;
    const score = $("#reviewsScore");
    score.innerHTML = `<strong>${esc(R.promedio)}</strong>${stars}<span>${esc(R.total)} opiniones en Google ↗</span>`;
    score.setAttribute("aria-label", `Calificación ${R.promedio} de 5 en Google, ${R.total} opiniones. Ver todas`);
    if (maps) score.href = maps; else score.removeAttribute("href");
    $("#reviewsList").innerHTML = R.items.map((r) => `
      <li class="review reveal">
        <span class="stars" role="img" aria-label="5 estrellas">★★★★★</span>
        <blockquote><p>${esc(r.texto)}</p></blockquote>
        <p class="review__autor"><span aria-hidden="true">${esc(r.autor.charAt(0))}</span>${esc(r.autor)} <small>· Google</small></p>
      </li>`).join("");
  }
  if ($("#infoHor")) $("#infoHor").innerHTML = (C.horarios || []).length
    ? `<ul>${C.horarios.map(([d, h]) => `<li>${esc(d)} · ${esc(h)}</li>`).join("")}</ul>` : pend();

  /* ---------- Formulario → WhatsApp ---------- */
  if ($("#form")) $("#form").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target, err = $("#formError");
    const nombre = f.nombre.value.trim(), vehiculo = f.vehiculo.value.trim(), servicio = f.servicio.value, msg = f.mensaje.value.trim();
    if (!nombre || !vehiculo || !servicio) {
      err.textContent = "Completá nombre, vehículo y servicio para continuar.";
      (!nombre ? f.nombre : !vehiculo ? f.vehiculo : f.servicio).focus();
      return;
    }
    err.textContent = "";
    const texto = `Hola, soy ${nombre}. Quiero solicitar un presupuesto.\n\n• Vehículo: ${vehiculo}\n• Servicio: ${servicio}${msg ? `\n• Detalle: ${msg}` : ""}`;
    window.open(waLink(texto), "_blank", "noopener");
  });

  /* ---------- SEO: datos estructurados solo con información confirmada ---------- */
  if (C.nombre) {
    const ld = { "@context": "https://schema.org", "@type": "AutoRepair", name: C.nombre, description: "Car detailing y estética vehicular" };
    if (waNum) ld.telephone = `+${waNum}`;
    if (C.direccion) ld.address = { "@type": "PostalAddress", streetAddress: C.direccion, addressLocality: C.ciudad || undefined };
    if (ig) ld.sameAs = [`https://instagram.com/${ig}`];
    ld.image = new URL(C.hero && C.hero.src ? C.hero.src : "assets/og.jpg", location.href).href;
    ld.logo = new URL("assets/logo-letras.png", location.href).href;
    const s = document.createElement("script");
    s.type = "application/ld+json"; s.textContent = JSON.stringify(ld);
    document.head.appendChild(s);
  }

  /* ---------- Header, menú y navegación ---------- */
  const header = $("#header"), burger = $("#burger"), nav = $("#nav"), waFloat = $("#waFloat");
  const hasHero = !!$(".hero");
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY;
    header.classList.toggle("is-scrolled", y > 40);
    header.classList.toggle("is-hidden", y > innerHeight && y > lastY && !nav.classList.contains("is-open"));
    waFloat.classList.toggle("is-visible", !hasHero || y > innerHeight * 0.6);
    lastY = y;
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const setMenu = (open) => {
    nav.classList.toggle("is-open", open);
    header.classList.toggle("menu-open", open);
    burger.setAttribute("aria-expanded", open);
    burger.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  };
  burger.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
  $$("a", nav).forEach((a) => a.addEventListener("click", () => setMenu(false)));
  // cerrar el panel al tocar fuera de él o al desplazarse
  document.addEventListener("click", (e) => { if (nav.classList.contains("is-open") && !nav.contains(e.target) && !burger.contains(e.target)) setMenu(false); });
  addEventListener("scroll", () => { if (nav.classList.contains("is-open")) setMenu(false); }, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { setMenu(false); burger.focus(); } });
  matchMedia("(min-width: 901px)").addEventListener("change", (m) => m.matches && setMenu(false));

  /* ---------- Aparición progresiva ---------- */
  const reveals = $$(".reveal");
  if (reduced || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("is-in"));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const sibs = [...en.target.parentElement.children].filter((c) => c.classList.contains("reveal"));
        en.target.style.transitionDelay = `${Math.min(sibs.indexOf(en.target), 6) * 90}ms`;
        en.target.classList.add("is-in");
        io.unobserve(en.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach((el) => io.observe(el));
  }
})();
