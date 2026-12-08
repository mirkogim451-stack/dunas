(function () {
  const COLORES = {
    Negro: '#1d2729', Carey: '#80502b', Dorado: '#b48a3c', Plateado: '#8a979b', Gris: '#5d686b', 'Marrón': '#7a4a30', Cristal: '#a9c9cc', Azul: '#264e80',
    'Bordó': '#722640', Verde: '#2a6150', Rosa: '#c58791', Blanco: '#c9d3d3', Rojo: '#b3322f', Otro: '#00626e',
  };
  const OPC = {
    tipo: ['Receta', 'Sol', 'Clip-on', 'Lectura', 'Deportivo'],
    para: ['Mujer', 'Hombre', 'Unisex', 'Niños'],
    forma: ['Redonda', 'Cuadrada', 'Rectangular', 'Ovalada', 'Cat eye', 'Aviador'],
    material: ['Acetato', 'Metal', 'G-Flex', 'TR90', 'Titanio', 'Combinado'],
    color: Object.keys(COLORES),
  };
  const AROS = {
    Redonda: 'circle cx="122" cy="104" r="57"',
    Cuadrada: 'rect x="62" y="52" width="120" height="102" rx="28"',
    Rectangular: 'rect x="54" y="68" width="130" height="74" rx="22"',
    Ovalada: 'ellipse cx="120" cy="104" rx="62" ry="42"',
    'Cat eye': 'path d="M44 56C84 48 150 52 180 72C188 106 168 152 122 152C78 152 62 116 44 56Z"',
    Aviador: 'path d="M62 62C92 52 150 54 178 66C186 100 164 160 118 160C74 160 54 106 62 62Z"',
  };
  // Dónde nace la varilla en cada forma
  const BISAGRA = { Redonda: [66, 92], Cuadrada: [62, 76], Rectangular: [54, 86], Ovalada: [58, 100], 'Cat eye': [44, 56], Aviador: [60, 76] };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Dibujo del armazón: se usa cuando el lente todavía no tiene foto.
  let n = 0;
  function armazon(forma, color, sol, grosor = 8) {
    const id = 'a' + n++;
    const f = AROS[forma] ? forma : 'Cuadrada';
    const borde = color === 'Carey' ? `url(#${id}c)` : COLORES[color] || color;
    const [bx, by] = BISAGRA[f];
    const doble = f === 'Aviador' ? '<path d="M166 62Q200 52 234 62"/>' : '';
    const lado = `<${AROS[f]} fill="${sol ? `url(#${id}s)` : 'rgba(0,149,153,.07)'}"/>
      <path d="M${bx} ${by}L${bx - 22} ${by - 5}Q${bx - 29} ${by - 5} ${bx - 29} ${by + 5}V${by + 18}"/>
      <path d="M96 122L130 80M114 130L146 92" stroke="#fff" stroke-width="4" opacity="${sol ? 0.22 : 0.75}"/>`;
    return `<svg class="armazon" viewBox="0 0 400 200" aria-hidden="true"><defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#14282c" stop-opacity=".94"/><stop offset="1" stop-color="#2b5d63" stop-opacity=".72"/></linearGradient>
      <pattern id="${id}c" width="34" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><rect width="34" height="26" fill="#9a6434"/><ellipse cx="9" cy="8" rx="9" ry="5" fill="#3f2412"/><ellipse cx="26" cy="19" rx="7" ry="4" fill="#5b351a"/></pattern></defs>
      <g fill="none" stroke="${borde}" stroke-width="${grosor}" stroke-linecap="round" stroke-linejoin="round">
      ${lado}<g transform="translate(400 0) scale(-1 1)">${lado}</g><path d="M180 94Q200 70 220 94"/>${doble}</g></svg>`;
  }
  function imagen(l, alt = true) {
    if (l.fotos && l.fotos[0]) return `<img src="${esc(l.fotos[0])}" alt="${alt ? esc(`${l.marca} ${l.modelo}, ${l.color}`) : ''}" loading="lazy">`;
    if (!l.forma) return '<span class="sinfoto">Sin foto</span>';
    return armazon(l.forma, l.color, l.tipo === 'Sol', l.material === 'Metal' || l.material === 'Titanio' ? 4.5 : 9);
  }
  function enlaceWhatsApp(l, texto) {
    let t = `Hola ${OPTICA.nombre}! `;
    if (texto) t += texto;
    else if (!l) t += 'Estoy viendo el catálogo y quiero hacer una consulta.';
    else {
      t += `${l.agotado ? 'Vi que este lente figura sin stock. ¿Me avisan cuando vuelva?' : 'Quiero consultar por este lente:'}\n*${l.marca} ${l.modelo}*\nCódigo: ${l.codigo}\nColor: ${l.color}`;
      if (location.protocol === 'https:') t += `\n${location.origin}${location.pathname}#lente-${l.id}`;
    }
    return `https://wa.me/${OPTICA.whatsapp}?text=${encodeURIComponent(t)}`;
  }
  const medidas = (l) => (l.calibre && l.puente ? `${l.calibre}□${l.puente}${l.varilla ? '–' + l.varilla : ''}` : '');
  const WA = '<svg class="wa" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 21l1.400-4.900A9 9 0 1 1 8 19.700Z"/><path fill="currentColor" stroke="none" d="M8.700 7.500c.3-.3.8-.3 1 .1l.8 1.700c.1.300.1.600-.1.800l-.6.700c.7 1.400 1.800 2.400 3.200 3l.7-.8c.2-.3.5-.3.800-.2l1.700.8c.4.200.5.600.4 1-.3 1.300-1.500 1.900-2.700 1.700-3.400-.6-6-3.200-6.600-6.300-.2-1 .3-1.900 1.400-2.500Z"/></svg>';
  window.Comun = { OPC, esc, armazon, imagen, enlaceWhatsApp, medidas, WA };
})();
