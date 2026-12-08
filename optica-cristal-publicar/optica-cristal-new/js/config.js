// Datos de la óptica. Se cambian acá y se actualizan en todo el sitio.
window.OPTICA = {
  nombre: 'Óptica Cristal New',
  whatsapp: '5492915770844', // formato internacional, sin + ni espacios
  whatsappVisible: '291 577-0844',
  // Base de datos online (Supabase). La clave es la pública: solo deja leer el catálogo.
  supabase: { url: 'https://ukdsvurgxqjklnjnpgkq.supabase.co', clave: 'sb_publishable_ZIMQK16hjF8-hzrCAXKabQ_hG9g7sOW' },
  instagram: 'opticacristalnew', // usuario, sin @
  direccion: 'San Martín 216, Galería Visión 2000, local 94',
  ciudad: 'Bahía Blanca, Buenos Aires', // para el mapa
  // Lentes de contacto. foto: archivo en assets/contacto (vacío = se muestra un dibujo).
  contacto: {
    marcas: [
      { nombre: 'Acuvue 2', detalle: 'Reemplazo mensual', foto: 'acuvue-2.webp' },
      { nombre: 'Acuvue Oasys', detalle: 'Con Hydraclear Plus. Reemplazo mensual', foto: 'acuvue-oasys.webp' },
    ],
    // Graduaciones esféricas en stock: [desde, hasta]
    stock: [[-12, -0.5], [1, 6]],
  },
  // Para sacar una obra social, borrá su línea. [nombre, archivo en assets/obras, ancho, alto]
  obrasSociales: [
    ['AMFFA Salud', 'amffa', 153, 47],
    ['Bonacorsi', 'bonacorsi', 156, 42],
    ['Capitanes de Ultramar y Oficiales de la Marina Mercante', 'capitanes-ultramar', 85, 84],
    ['Cardinal Assistance', 'cardinal', 146, 49],
    ['Centro de Jefes y Oficiales Maquinistas Navales', 'oficiales', 85, 85],
    ['DASUTeN', 'dasuten', 105, 68],
    ['Ensalud', 'ensalud', 128, 56],
    ['Futbolistas Argentinos Agremiados', 'futbolista', 104, 69],
    ['Jerárquicos Salud', 'jerarquicos', 156, 40],
    ['La Fraternidad', 'la-fraternidad', 85, 85],
    ['OSDIPP', 'osdipp', 156, 24],
    ['OSIAD Salud', 'osiad-salud', 107, 67],
    ['OSJERA', 'osjera', 103, 70],
    ['OSPF, Personal de Farmacia', 'personal-de-farmacia', 156, 33],
    ['OSPIDA', 'ospida', 148, 49],
    ['OSPJN, Poder Judicial de la Nación', 'ospjn', 156, 44],
    ['OSPSIP', 'ospsip', 65, 92],
    ['SanCor Salud', 'sancor-salud', 156, 36],
    ['SCIS Medicina Privada', 'scis', 132, 55],
    ['SOSUNS', 'sos-uns', 150, 48],
    ['SUTEBA', 'suteba', 140, 52],
    ['UDOCBA', 'udocba', 85, 85],
    ['Visitar', 'visitar', 126, 57],
  ],
};
