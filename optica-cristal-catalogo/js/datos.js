/* Capa de datos. El catálogo y el panel solo hablan con window.Datos, así que
   al pasar a una base online se reemplaza este archivo y nada más.
   Por ahora guarda en este navegador (modo demo) y avisa a las demás pestañas. */
(function () {
  const CLAVE = 'ocn_catalogo_v2';
  const oyentes = new Set();
  let memoria = null;

  // Stock 1 es provisorio: falta que la óptica pase las cantidades.
  const vulk = (codigo, modelo, tipo, forma, material, color, descripcion, foto) => ({
    id: 'vulk-' + codigo, marca: 'Vulk', modelo, codigo, tipo, para: '', forma, material, color,
    calibre: null, puente: null, varilla: null, stock: 1, minimo: 0, visible: true,
    descripcion, fotos: ['assets/lentes/' + foto, 'assets/lentes/' + foto.replace('.webp', '-lado.webp')],
  });
  // De las listas de la óptica, a la espera de foto. Forma, material y stock real sin definir.
  const pend = (marca, modelo, codigo, tipo, color, calibre, descripcion) => ({
    id: `${marca}-${codigo}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), marca, modelo, codigo, tipo, para: '', forma: '', material: '', color,
    calibre, puente: null, varilla: null, stock: 1, minimo: 0, visible: true, descripcion, fotos: [],
  });
  // Fotos conseguidas en tiendas de ópticas: pedir autorización antes de publicar.
  const CON_FOTO = {
    '110210': { fotos: ['assets/lentes/rusty-aches-110210.webp', 'assets/lentes/rusty-aches-110210-lado.webp'], forma: 'Rectangular' },
    '194293': { fotos: ['assets/lentes/rusty-ardigan-194293.webp', 'assets/lentes/rusty-ardigan-194293-lado.webp'], forma: 'Redonda' },
    '970032': { fotos: ['assets/lentes/rusty-decloc-970032.webp', 'assets/lentes/rusty-decloc-970032-lado.webp'], forma: 'Ovalada', material: 'Metal', color: 'Dorado' },
    '100500': { fotos: ['assets/lentes/rusty-dolls-100500-frente.webp', 'assets/lentes/rusty-dolls-100500.webp'], forma: 'Rectangular' },
    '970042': { fotos: ['assets/lentes/rusty-fiyuz-970042.webp', 'assets/lentes/rusty-fiyuz-970042-lado.webp'], forma: 'Ovalada', color: 'Marrón' },
    '969402': { fotos: ['assets/lentes/rusty-gotry-969402-frente.webp', 'assets/lentes/rusty-gotry-969402.webp'], forma: 'Rectangular' },
    '113106': { fotos: ['assets/lentes/rusty-gover-113106-frente.webp', 'assets/lentes/rusty-gover-113106.webp'], forma: 'Cuadrada' },
    '969440': { fotos: ['assets/lentes/rusty-napal-969440.webp', 'assets/lentes/rusty-napal-969440-lado.webp'], forma: 'Rectangular', color: 'Negro' },
    '968080': { fotos: ['assets/lentes/rusty-pro30-receta-968080-frente.webp', 'assets/lentes/rusty-pro30-receta-968080.webp'], forma: 'Rectangular', material: 'G-Flex' },
    '126416': { fotos: ['assets/lentes/rusty-pro30-sol-126416.webp', 'assets/lentes/rusty-pro30-sol-126416-lado.webp'], forma: 'Rectangular' },
    '969303': { fotos: ['assets/lentes/rusty-pro40-969303.webp', 'assets/lentes/rusty-pro40-969303-lado.webp'], forma: 'Rectangular' },
    '958231': { fotos: ['assets/lentes/rusty-scott-958231.webp', 'assets/lentes/rusty-scott-958231-lado.webp'], forma: 'Rectangular', color: 'Negro' },
    '194143': { fotos: ['assets/lentes/rusty-sittin-194143.webp', 'assets/lentes/rusty-sittin-194143-lado.webp'], forma: 'Rectangular' },
    '125755': { fotos: ['assets/lentes/rusty-spell-125755-frente.webp', 'assets/lentes/rusty-spell-125755.webp'], forma: 'Rectangular', material: 'G-Flex' },
    '960170': { fotos: ['assets/lentes/rusty-surp-960170-frente.webp', 'assets/lentes/rusty-surp-960170.webp'], forma: 'Rectangular', color: 'Negro' },
    '128820': { fotos: ['assets/lentes/rusty-terdey-128820.webp', 'assets/lentes/rusty-terdey-128820-lado.webp'], forma: 'Rectangular' },
    '110204': { fotos: ['assets/lentes/rusty-valley-110204-frente.webp', 'assets/lentes/rusty-valley-110204.webp'], forma: 'Rectangular' },
    '128740': { fotos: ['assets/lentes/rusty-zion-128740-frente.webp', 'assets/lentes/rusty-zion-128740.webp'], forma: 'Redonda' },
    'ST-LINCOLN-C2': { fotos: ['assets/lentes/stetson-lincoln.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    'SL-ALMA-C3': { fotos: ['assets/lentes/sophia-loren-alma-frente.webp', 'assets/lentes/sophia-loren-alma.webp'], forma: 'Redonda', color: 'Otro', tipo: 'Receta' },
    'SL-NELLA-C1': { fotos: ['assets/lentes/sophia-loren-nella-c1.webp', 'assets/lentes/sophia-loren-nella-c1-2.webp'], forma: 'Cat eye', color: 'Rosa', tipo: 'Receta' },
    'SL-FLAVIA-C3': { fotos: ['assets/lentes/sophia-loren-flavia-c3.webp'], forma: 'Redonda', tipo: 'Receta' },
    'SL-GALIA-C2': { fotos: ['assets/lentes/sophia-loren-galia-c2.webp'], forma: 'Cuadrada', tipo: 'Receta' },
    'SL-NURIA-C1': { fotos: ['assets/lentes/sophia-loren-nuria-c1.webp', 'assets/lentes/sophia-loren-nuria-c1-2.webp'], forma: 'Cuadrada' },
    'SL-NURIA-C2': { fotos: ['assets/lentes/sophia-loren-nuria-c2.webp', 'assets/lentes/sophia-loren-nuria-c2-2.webp'], forma: 'Cuadrada', color: 'Marrón' },
    'SL-ROSELLA-C1': { fotos: ['assets/lentes/sophia-loren-rosella-c1.webp', 'assets/lentes/sophia-loren-rosella-c1-2.webp'], forma: 'Cuadrada', color: 'Negro', tipo: 'Clip-on' },
    'SL-LOURDES-C1': { fotos: ['assets/lentes/sophia-loren-lourdes-c1.webp'], forma: 'Redonda' },
    'SL-SABRINA-C1': { fotos: ['assets/lentes/sophia-loren-sabrina-c1.webp'], forma: 'Cuadrada' },
    'SL-SABRINA-C2': { fotos: ['assets/lentes/sophia-loren-sabrina-c2.webp'], forma: 'Cuadrada' },
    'SL-SELMA-C2': { fotos: ['assets/lentes/sophia-loren-selma-c2.webp', 'assets/lentes/sophia-loren-selma-c2-2.webp'], forma: 'Cuadrada' },
    'ST-BRONX-C1': { fotos: ['assets/lentes/stetson-bronx-c1.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-BRONX-C3': { fotos: ['assets/lentes/stetson-bronx-c3.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-LINCOLN-C3': { fotos: ['assets/lentes/stetson-lincoln-c3.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    'ST-DANNY-C2': { fotos: ['assets/lentes/stetson-danny-c2.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-GERALD-C2': { fotos: ['assets/lentes/stetson-gerald-c2.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-HOWARD-C1': { fotos: ['assets/lentes/stetson-howard-c1.webp'], forma: 'Aviador', tipo: 'Receta' },
    'ST-JESSE-C3': { fotos: ['assets/lentes/stetson-jesse-c3.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-MATTHEW-C2': { fotos: ['assets/lentes/stetson-matthew-c2.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-TODD-C2': { fotos: ['assets/lentes/stetson-todd-c2.webp'], forma: 'Rectangular', material: 'Metal', color: 'Marrón', tipo: 'Receta' },
    'ST-CBRUCE-C2': { fotos: ['assets/lentes/stetson-cbruce-c2.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    'ST-CETHAN-C3': { fotos: ['assets/lentes/stetson-cethan-c3.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    'ST-BILLY-C1': { fotos: ['assets/lentes/stetson-billy-c1.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-BILLY-C2': { fotos: ['assets/lentes/stetson-billy-c2.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-BILLY-C3': { fotos: ['assets/lentes/stetson-billy-c3.webp'], forma: 'Rectangular', material: 'Metal', tipo: 'Receta' },
    'ST-BRANDON-C6': { fotos: ['assets/lentes/stetson-brandon-c6.webp'], forma: 'Rectangular' },
    'ST-JEREMY-C1': { fotos: ['assets/lentes/stetson-jeremy-c1.webp'], forma: 'Rectangular' },
    'ST-JEREMY-C2': { fotos: ['assets/lentes/stetson-jeremy-c2.webp'], forma: 'Rectangular' },
    'ST-JEREMY-C3': { fotos: ['assets/lentes/stetson-jeremy-c3.webp'], forma: 'Rectangular' },
    'ST-FENIX-C2': { fotos: ['assets/lentes/stetson-x-fenix-c2.webp', 'assets/lentes/stetson-x-fenix-c2-2.webp'], tipo: 'Deportivo' },
    'ST-FENIX-C3': { fotos: ['assets/lentes/stetson-x-fenix-c3.webp', 'assets/lentes/stetson-x-fenix-c3-2.webp'], tipo: 'Deportivo' },
    'ST-ROGER-C3': { fotos: ['assets/lentes/stetson-roger-c3.webp'], forma: 'Rectangular', tipo: 'Receta' },
    'SL-NATALINA-C1': { fotos: ['assets/lentes/sophia-loren-natalina-c1.webp', 'assets/lentes/sophia-loren-natalina-c1-2.webp'], forma: 'Cuadrada', color: 'Cristal', tipo: 'Receta' },
    'SL-NATALINA-C2': { fotos: ['assets/lentes/sophia-loren-natalina-c2.webp', 'assets/lentes/sophia-loren-natalina-c2-2.webp'], forma: 'Cat eye', color: 'Negro', tipo: 'Receta' },
    'SL-CATERINA-C1': { fotos: ['assets/lentes/sophia-loren-caterina-c1.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    'ST-CIAN-C1': { fotos: ['assets/lentes/stetson-cian-c1.webp'], forma: 'Redonda', material: 'Metal', tipo: 'Receta' },
    'ST-TOM-C1': { fotos: ['assets/lentes/stetson-tom-c1.webp'], forma: 'Cuadrada' },
    'ST-TOM-C2': { fotos: ['assets/lentes/stetson-tom-c2.webp'], forma: 'Cuadrada' },
    '113271': { fotos: ['assets/lentes/rusty-arms-113271.webp', 'assets/lentes/rusty-arms-113271-2.webp'], forma: 'Rectangular' },
    '960185': { fotos: ['assets/lentes/rusty-r-cy-02-960185.webp', 'assets/lentes/rusty-r-cy-02-960185-2.webp'], forma: 'Rectangular' },
    '128811': { fotos: ['assets/lentes/rusty-blozon-128811.webp', 'assets/lentes/rusty-blozon-128811-2.webp'], forma: 'Rectangular' },
    '103529': { fotos: ['assets/lentes/rusty-crim-103529.webp', 'assets/lentes/rusty-crim-103529-2.webp'], forma: 'Rectangular' },
    '112902': { fotos: ['assets/lentes/rusty-dulins-112902.webp', 'assets/lentes/rusty-dulins-112902-2.webp'], forma: 'Rectangular' },
    '112884': { fotos: ['assets/lentes/rusty-esvep-112884.webp', 'assets/lentes/rusty-esvep-112884-2.webp'], forma: 'Rectangular' },
    '100044': { fotos: ['assets/lentes/rusty-exile-100044.webp'], forma: 'Rectangular' },
    '128923': { fotos: ['assets/lentes/rusty-marilyn-23-128923.webp', 'assets/lentes/rusty-marilyn-23-128923-2.webp'], forma: 'Ovalada', color: 'Marrón' },
    '958221': { fotos: ['assets/lentes/rusty-midwest-958221.webp', 'assets/lentes/rusty-midwest-958221-2.webp'], forma: 'Rectangular', color: 'Negro' },
    '960080': { fotos: ['assets/lentes/rusty-pro24-960080.webp', 'assets/lentes/rusty-pro24-960080-2.webp'], forma: 'Cuadrada' },
    '129241': { fotos: ['assets/lentes/rusty-pro25-129241.webp', 'assets/lentes/rusty-pro25-129241-2.webp'], forma: 'Rectangular' },
    '125750': { fotos: ['assets/lentes/rusty-spell-125750.webp', 'assets/lentes/rusty-spell-125750-2.webp'], forma: 'Cuadrada' },
    '24120': { fotos: ['assets/lentes/rusty-the-lux-24120.webp', 'assets/lentes/rusty-the-lux-24120-2.webp'], forma: 'Rectangular' },
    '2120': { fotos: ['assets/lentes/rusty-tv-show-2120.webp'], forma: 'Rectangular' },
    '970013': { fotos: ['assets/lentes/rusty-lemanss-970013.webp', 'assets/lentes/rusty-lemanss-970013-2.webp'], forma: 'Ovalada', material: 'Metal', color: 'Dorado' },
    '960096': { fotos: ['assets/lentes/rusty-reserved-960096.webp', 'assets/lentes/rusty-reserved-960096-2.webp'], forma: 'Rectangular' },
    '970052': { fotos: ['assets/lentes/rusty-lokhda-970052.webp', 'assets/lentes/rusty-lokhda-970052-2.webp'], forma: 'Cuadrada', color: 'Negro' },
    'ST-CANDY-C3': { fotos: ['assets/lentes/stetson-candy-c3.webp'], forma: 'Cuadrada', material: 'Metal', tipo: 'Receta' },
    '194174': { fotos: ['assets/lentes/vulk-crimson-194174.webp', 'assets/lentes/vulk-crimson-194174-lado.webp'], forma: 'Cuadrada', material: 'G-Flex' },
    '956513': { fotos: ['assets/lentes/vulk-ethereal-956513.webp', 'assets/lentes/vulk-ethereal-956513-lado.webp'], forma: 'Rectangular', material: 'G-Flex' },
    '125324': { fotos: ['assets/lentes/vulk-harry-125324.webp', 'assets/lentes/vulk-harry-125324-lado.webp'], forma: 'Cuadrada', material: 'G-Flex' },
    '958345': { fotos: ['assets/lentes/vulk-ombuxe-958345.webp', 'assets/lentes/vulk-ombuxe-958345-lado.webp'], forma: 'Cuadrada', material: 'Acetato' },
    '958553': { fotos: ['assets/lentes/vulk-tattoo-you-958553.webp', 'assets/lentes/vulk-tattoo-you-958553-lado.webp'], forma: 'Cuadrada', material: 'Acetato' },
    '112806': { fotos: ['assets/lentes/vulk-sai-pas-112806.webp', 'assets/lentes/vulk-sai-pas-112806-lado.webp'], forma: 'Cuadrada', material: 'G-Flex' },
    '839650': { fotos: ['assets/lentes/vulk-tacket-839650.webp', 'assets/lentes/vulk-tacket-839650-lado.webp'], forma: 'Rectangular', material: 'Metal' },
    '125725': { fotos: ['assets/lentes/vulk-the-trial-125725.webp', 'assets/lentes/vulk-the-trial-125725-lado.webp'], forma: 'Aviador', material: 'G-Flex' },
    '969380': { fotos: ['assets/lentes/vulk-voices-969380.webp', 'assets/lentes/vulk-voices-969380-lado.webp'], forma: 'Ovalada', material: 'G-Flex' },
    '969773': { fotos: ['assets/lentes/vulk-yester-969773.webp', 'assets/lentes/vulk-yester-969773-lado.webp'], forma: 'Redonda' },
    '968302': { fotos: ['assets/lentes/vulk-danv-968302.webp', 'assets/lentes/vulk-danv-968302-lado.webp'], forma: 'Cuadrada', material: 'Acetato' },
    '109094': { fotos: ['assets/lentes/vulk-the-guardian-109094.webp', 'assets/lentes/vulk-the-guardian-109094-lado.webp'], forma: 'Cuadrada', material: 'G-Flex' },
    'VK-CINEMA-LPINK': { fotos: ['assets/lentes/vulk-cinema-lpink.webp', 'assets/lentes/vulk-cinema-lpink-lado.webp'], forma: 'Redonda' },
    '127044': { fotos: ['assets/lentes/rusty-dileri-127044.webp', 'assets/lentes/rusty-dileri-127044-lado.webp'], forma: 'Cuadrada', material: 'G-Flex' },
    '957065': { fotos: ['assets/lentes/rusty-ruchill-957065.webp', 'assets/lentes/rusty-ruchill-957065-lado.webp'], forma: 'Rectangular' },
    '126430': { fotos: ['assets/lentes/rusty-seeds-126430.webp', 'assets/lentes/rusty-seeds-126430-lado.webp'], forma: 'Ovalada', material: 'Metal' },
    '957091': { fotos: ['assets/lentes/rusty-kraien-957091.webp', 'assets/lentes/rusty-kraien-957091-lado.webp'], forma: 'Rectangular' },
    '968452': { fotos: ['assets/lentes/rusty-vrast-968452.webp', 'assets/lentes/rusty-vrast-968452-lado.webp'], forma: 'Aviador', material: 'Metal' },
    '968453': { fotos: ['assets/lentes/rusty-vrast-968453.webp', 'assets/lentes/rusty-vrast-968453-lado.webp'], forma: 'Aviador', material: 'Metal' },
    'REEF-128-C16': { fotos: ['assets/lentes/reef-128-016.webp'], forma: 'Aviador', material: 'Metal' },
    'REEF-128-C20': { fotos: ['assets/lentes/reef-128-020.webp'], forma: 'Aviador', material: 'Metal' },
    'REEF-309-C5': { fotos: ['assets/lentes/reef-309-005.webp', 'assets/lentes/reef-309-005-lado.webp'], forma: 'Rectangular' },
    'REEF-314-C1': { fotos: ['assets/lentes/reef-314-001.webp', 'assets/lentes/reef-314-001-lado.webp'], forma: 'Cuadrada' },
    'REEF-302-C4': { fotos: ['assets/lentes/reef-302-004.webp', 'assets/lentes/reef-302-004-lado.webp'], forma: 'Rectangular' },
    'REEF-294-C1': { fotos: ['assets/lentes/reef-294-001.webp', 'assets/lentes/reef-294-001-lado.webp'], forma: 'Rectangular' },
    'REEF-258-C2': { fotos: ['assets/lentes/reef-258-002.webp'], forma: 'Rectangular' },
    'REEF-274-C2': { fotos: ['assets/lentes/reef-274-002.webp'], forma: 'Rectangular' },
    'REEF-269-C3': { fotos: ['assets/lentes/reef-269-003.webp'], forma: 'Rectangular' },
    'REEF-304-C1': { fotos: ['assets/lentes/reef-304-001.webp', 'assets/lentes/reef-304-001-lado.webp'], forma: 'Rectangular' },
    'REEF-219-C1': { fotos: ['assets/lentes/reef-219-001.webp'], forma: 'Rectangular' },
    'REEF-292-C4': { fotos: ['assets/lentes/reef-292-004.webp', 'assets/lentes/reef-292-004-lado.webp'], forma: 'Cuadrada' },
  };
  // Completa solo lo que está vacío: no pisa lo que cargó la óptica.
  function sumarFotos(l) {
    const n = CON_FOTO[l.codigo];
    if (!n || l.fotos.length) return l;
    Object.entries(n).forEach(([k, v]) => { if (!l[k] || !l[k].length) l[k] = Array.isArray(v) ? [...v] : v; });
    return l;
  }
  const pendientes = () => [
    pend('Rusty', 'Aches', '110210', 'Sol', 'Negro', null, 'MBLK/S08, polarizado'),
    pend('Rusty', 'Ardigan', '194293', 'Sol', 'Rosa', null, 'L.PINK-MBLK/DRT03'),
    pend('Rusty', 'Arms', '113271', 'Receta', 'Negro', null, 'MBLK'),
    pend('Rusty', 'Blozon', '128811', 'Sol', 'Negro', null, 'SBLK/S10, polarizado'),
    pend('Rusty', 'Crim', '103529', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'Decloc', '970032', 'Sol', '', null, 'C3, polarizado'),
    pend('Rusty', 'Dolls', '100500', 'Sol', 'Negro', null, 'SBLK/S10, polarizado'),
    pend('Rusty', 'Dulins', '112902', 'Sol', 'Negro', null, 'SBLK/S10, polarizado'),
    pend('Rusty', 'Esvep', '112884', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'Exile', '100044', 'Sol', 'Negro', null, 'SBLK S10, polarizado'),
    pend('Rusty', 'Fiyuz', '970042', 'Sol', '', null, 'C3, polarizado'),
    pend('Rusty', 'Gotry', '969402', 'Sol', 'Gris', null, 'GREY SILVER, polarizado'),
    pend('Rusty', 'Gover', '113106', 'Receta', 'Negro', null, 'MBLK'),
    pend('Rusty', 'Lemanss', '970013', 'Sol', '', null, 'C4, polarizado'),
    pend('Rusty', 'Lokhda', '970052', 'Sol', '', null, 'C3, polarizado'),
    pend('Rusty', 'Marilyn \'23', '128923', 'Sol', '', null, 'SBH/UB14, polarizado'),
    pend('Rusty', 'Midwest', '958221', 'Receta', '', null, 'C2'),
    pend('Rusty', 'Napal', '969440', 'Sol', '', null, 'C1, polarizado'),
    pend('Rusty', 'Pro24', '960080', 'Receta', 'Negro', null, 'MBLK-BLKRED'),
    pend('Rusty', 'Pro25', '129241', 'Receta', 'Negro', null, 'MBLK-BLKBLUE'),
    pend('Rusty', 'Pro30', '968080', 'Receta', 'Negro', null, 'MBLK, filtro de luz azul'),
    pend('Rusty', 'Pro30', '126416', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'Pro40', '969303', 'Receta', 'Gris', null, 'GREY, filtro de luz azul'),
    pend('Rusty', 'R-CY 02', '960185', 'Receta', 'Negro', null, 'MBLK'),
    pend('Rusty', 'Reserved', '960096', 'Receta', 'Azul', null, 'STEELBLUE'),
    pend('Rusty', 'Scott', '958231', 'Receta', '', null, 'C6'),
    pend('Rusty', 'Sittin', '194143', 'Sol', 'Negro', null, 'MBLK/DRWS08, polarizado'),
    pend('Rusty', 'Spell', '125755', 'Receta', 'Negro', null, 'MBLK'),
    pend('Rusty', 'Spell', '125750', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'Surp', '960170', 'Receta', '', null, 'C1'),
    pend('Rusty', 'Terdey', '128820', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'The Lux', '24120', 'Sol', 'Negro', null, 'MBLK S10, polarizado'),
    pend('Rusty', 'TV Show', '2120', 'Sol', 'Negro', null, 'MBLK S10, polarizado'),
    pend('Rusty', 'Valley', '110204', 'Sol', 'Negro', null, 'MBLK-GREY, fotocromático'),
    pend('Rusty', 'Zion', '128740', 'Sol', 'Negro', null, 'SBLK-D.GUN/S10, polarizado'),
    pend('Sophia Loren', 'Rosella', 'SL-ROSELLA-C1', '', '', null, 'C1'),
    pend('Stetson', 'Bronx', 'ST-BRONX-C1', '', 'Plateado', 58, 'C1 ACERO'),
    pend('Stetson', 'Bronx', 'ST-BRONX-C3', '', 'Gris', 58, 'C3 PELTRE'),
    pend('Stetson', 'Billy', 'ST-BILLY-C1', '', 'Gris', 56, 'C1 PELTRE'),
    pend('Stetson', 'Billy', 'ST-BILLY-C2', '', 'Azul', 56, 'C2 AZUL METALIZ'),
    pend('Stetson', 'Billy', 'ST-BILLY-C3', '', 'Negro', 56, 'C3 NEGRO'),
    pend('Stetson', 'Roger', 'ST-ROGER-C3', '', 'Carey', 55, 'C3 CAREY'),
    pend('Stetson', 'Candy', 'ST-CANDY-C3', '', 'Negro', 52, 'C3 N.M.C/ACERO'),
    pend('Stetson', 'Cbruce', 'ST-CBRUCE-C2', '', 'Plateado', 56, 'C2 ACERO MATE'),
    pend('Stetson', 'Cethan', 'ST-CETHAN-C3', '', 'Negro', 56, 'C3 NEGRO'),
    pend('Stetson', 'Cian', 'ST-CIAN-C1', '', 'Negro', 53, 'C1 NEGRO MATE'),
    pend('Stetson', 'X Fenix', 'ST-FENIX-C2', '', 'Rosa', null, 'C2 ROSA MATE C/ROSA'),
    pend('Stetson', 'X Fenix', 'ST-FENIX-C3', '', 'Negro', null, 'C3 NEGRO MATE C/ORO'),
    pend('Sophia Loren', 'Galia', 'SL-GALIA-C2', '', 'Cristal', 52, 'C2 CRISTAL'),
    pend('Stetson', 'Lincoln', 'ST-LINCOLN-C2', '', 'Marrón', 60, 'C2 MARRON M'),
    pend('Stetson', 'Lincoln', 'ST-LINCOLN-C3', '', 'Verde', 60, 'C3 VERDE M'),
    pend('Stetson', 'Gerald', 'ST-GERALD-C2', '', 'Azul', 55, 'C2 AZUL MATE'),
    pend('Stetson', 'Jesse', 'ST-JESSE-C3', '', 'Plateado', null, 'C3 ACERO METALIZ'),
    pend('Stetson', 'Todd', 'ST-TODD-C2', '', '', null, 'C2 COBRE METALIZ'),
    pend('Stetson', 'Matthew', 'ST-MATTHEW-C2', '', 'Negro', 58, 'C2 NEGRO'),
    pend('Stetson', 'Danny', 'ST-DANNY-C2', '', 'Plateado', 60, 'C2 ACERO MATE'),
    pend('Stetson', 'Howard', 'ST-HOWARD-C1', '', 'Negro', 56, 'C1 NEGRO'),
    pend('Sophia Loren', 'Natalina', 'SL-NATALINA-C1', '', '', 54, 'C1'),
    pend('Sophia Loren', 'Natalina', 'SL-NATALINA-C2', '', '', 54, 'C2'),
    pend('Sophia Loren', 'Alma', 'SL-ALMA-C3', '', '', null, 'C3'),
    pend('Sophia Loren', 'Nella', 'SL-NELLA-C1', '', '', 55, 'C1'),
    pend('Sophia Loren', 'Caterina', 'SL-CATERINA-C1', '', 'Verde', null, 'C1 VERDE MATE'),
    pend('Sophia Loren', 'Flavia', 'SL-FLAVIA-C3', '', 'Marrón', null, 'C3 MARRON/CRISTAL'),
    pend('Stetson', 'Tom', 'ST-TOM-C1', 'Clip-on', 'Negro', null, 'C1 NEGRO MATE, con clip'),
    pend('Stetson', 'Tom', 'ST-TOM-C2', 'Clip-on', 'Azul', null, 'C2 AZUL MATE, con clip'),
    pend('Sophia Loren', 'Nuria', 'SL-NURIA-C1', 'Sol', 'Negro', null, 'C1 NEGRO C/GRIS POL'),
    pend('Sophia Loren', 'Nuria', 'SL-NURIA-C2', 'Sol', '', null, 'C2 NUDE C/SEPIA POL'),
    pend('Stetson', 'Brandon', 'ST-BRANDON-C6', 'Clip-on', 'Gris', null, 'C6 GRIS M, con clip'),
    pend('Stetson', 'Jeremy', 'ST-JEREMY-C2', 'Clip-on', 'Verde', null, 'C2 VERDE M, con clip'),
    pend('Stetson', 'Jeremy', 'ST-JEREMY-C3', 'Clip-on', 'Marrón', null, 'C3 MARR. M, con clip'),
    pend('Stetson', 'Jeremy', 'ST-JEREMY-C1', 'Clip-on', 'Negro', null, 'C1 NEGRO, con clip'),
    pend('Sophia Loren', 'Lourdes', 'SL-LOURDES-C1', 'Clip-on', 'Marrón', null, 'C1 MARRON DEGR, con clip'),
    pend('Sophia Loren', 'Selma', 'SL-SELMA-C2', 'Clip-on', 'Rosa', null, 'C2 ROSA DEGR, con clip'),
    pend('Sophia Loren', 'Sabrina', 'SL-SABRINA-C1', 'Clip-on', 'Gris', null, 'C1 GRIS MATE, con clip'),
    pend('Sophia Loren', 'Sabrina', 'SL-SABRINA-C2', 'Clip-on', 'Marrón', null, 'C2 MARRON, con clip'),
    // Lista con stock del 25/11/2026
    pend('Vulk', 'Crimson', '194174', 'Sol', 'Negro', null, 'MBLK/DRT-25, polarizado'),
    pend('Vulk', 'Ethereal', '956513', 'Sol', 'Gris', null, 'L.GREY/SG3228'),
    pend('Vulk', 'Harry', '125324', 'Sol', 'Negro', null, 'MBLK/S10'),
    pend('Vulk', 'Ombuxe', '958345', 'Sol', 'Negro', null, 'C16'),
    pend('Vulk', 'RS Tattoo You', '958553', 'Sol', 'Negro', null, 'C4'),
    pend('Vulk', 'Sai Pas', '112806', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Vulk', 'Tacket', '839650', 'Sol', 'Dorado', null, 'LG/UB18, polarizado'),
    pend('Vulk', 'The Trial', '125725', 'Sol', 'Negro', null, 'MBLK-053/S15, antiempañante'),
    pend('Vulk', 'Voices', '969380', 'Sol', 'Negro', null, 'MBLK/B30, polarizado'),
    pend('Vulk', 'Yester', '969773', 'Sol', 'Carey', null, 'MDEMI/B10, polarizado'),
    pend('Vulk', 'Danv', '968302', 'Sol', 'Negro', null, 'C3'),
    pend('Vulk', 'The Guardian', '109094', 'Sol', 'Verde', null, 'OLIVE GREEN/GS9'),
    pend('Vulk', 'Cinema', 'VK-CINEMA-LPINK', 'Sol', 'Rosa', null, 'L.PINK/G.GREY, polarizado'),
    pend('Rusty', 'Dileri', '127044', 'Sol', 'Negro', null, 'MBLK/BG26, polarizado'),
    pend('Rusty', 'Ruchill', '957065', 'Sol', 'Negro', null, 'SBLK/S10, polarizado'),
    pend('Rusty', 'Seeds', '126430', 'Sol', 'Dorado', null, 'LG/B15, polarizado'),
    pend('Rusty', 'Kraien', '957091', 'Sol', 'Negro', null, 'MBLK/S10, polarizado'),
    pend('Rusty', 'Vrast', '968452', 'Sol', 'Plateado', null, 'C3, polarizado'),
    pend('Rusty', 'Vrast', '968453', 'Sol', 'Dorado', null, 'C4, polarizado'),
    // Reef, ingreso del 27/11/2026
    pend('Reef', 'Yin', 'REEF-128-C16', 'Sol', 'Dorado', null, 'C16, polarizado'),
    pend('Reef', 'Yin', 'REEF-128-C20', 'Sol', 'Negro', null, 'C20, polarizado'),
    pend('Reef', '309', 'REEF-309-C5', 'Sol', 'Negro', null, 'C5, polarizado'),
    pend('Reef', '314', 'REEF-314-C1', 'Sol', 'Negro', null, 'C1, polarizado'),
    pend('Reef', '302', 'REEF-302-C4', 'Sol', 'Gris', null, 'C4, polarizado'),
    pend('Reef', '294', 'REEF-294-C1', 'Sol', 'Negro', null, 'C1'),
    pend('Reef', 'Wrydom', 'REEF-258-C2', 'Sol', 'Negro', null, 'C2, polarizado'),
    pend('Reef', '274', 'REEF-274-C2', 'Sol', 'Gris', null, 'C2, polarizado'),
    pend('Reef', 'Drift', 'REEF-269-C3', 'Sol', 'Negro', null, 'C3'),
    pend('Reef', '304', 'REEF-304-C1', 'Sol', 'Negro', null, 'C1'),
    pend('Reef', 'Pupukea', 'REEF-219-C1', 'Sol', 'Negro', null, 'C1'),
    pend('Reef', '292', 'REEF-292-C4', 'Sol', 'Negro', null, 'C4, polarizado'),
  ].map(sumarFotos);
  const inicial = () => ({
    version: 8,
    lentes: [
      vulk('112940', 'Arvin', 'Sol', 'Cuadrada', 'G-Flex', 'Negro', 'MBLK/S10, polarizado', 'vulk-arvin-112940.webp'),
      vulk('958004', 'Booping', 'Sol', 'Redonda', 'G-Flex', 'Negro', 'MBLK/DRT-03, polarizado', 'vulk-booping-958004.webp'),
      vulk('969861', 'Core', 'Sol', 'Rectangular', 'Acetato', 'Negro', 'C2, polarizado', 'vulk-core-969861.webp'),
      vulk('110220', 'Demond', 'Receta', 'Cuadrada', 'G-Flex', 'Negro', 'MBLK', 'vulk-demond-110220.webp'),
      vulk('958871', 'Ended', 'Receta', 'Cuadrada', 'Acetato', 'Gris', 'C2, filtro de luz azul', 'vulk-ended-958871.webp'),
      vulk('123053', 'Fans', 'Sol', 'Redonda', 'G-Flex', 'Negro', 'MBLK-056/DRLB14, polarizado', 'vulk-fans-123053.webp'),
      vulk('129512', 'Fixt', 'Receta', 'Redonda', 'G-Flex', 'Rosa', 'L.ROSE', 'vulk-fixt-129512.webp'),
      vulk('116383', 'Glory Box', 'Sol', 'Rectangular', 'G-Flex', 'Carey', 'SDEMI-SBLK/BROWN', 'vulk-glory-box-116383.webp'),
      vulk('119904', 'Henry XL', 'Receta', 'Redonda', 'Acetato', 'Negro', 'C4, filtro de luz azul', 'vulk-henry-xl-119904.webp'),
      vulk('125906', 'Katleen', 'Receta', 'Cuadrada', 'G-Flex', 'Marrón', 'M0292', 'vulk-katleen-125906.webp'),
      vulk('125907', 'Katleen', 'Sol', 'Cuadrada', 'G-Flex', 'Negro', 'MBLK/S10, polarizado', 'vulk-katleen-125907.webp'),
      vulk('125265', 'Le Groupie', 'Sol', 'Redonda', 'G-Flex', 'Negro', 'MBLK/S10, polarizado', 'vulk-le-groupie-125265.webp'),
      vulk('968322', 'Nova', 'Sol', 'Ovalada', 'Metal', 'Dorado', 'C3, polarizado', 'vulk-nova-968322.webp'),
      vulk('116291', 'Platz', 'Sol', 'Rectangular', 'G-Flex', 'Negro', 'SBLK/S10, polarizado', 'vulk-platz-116291.webp'),
      vulk('116290', 'Platz', 'Sol', 'Rectangular', 'G-Flex', 'Carey', 'SDEMI-SBLK/L.BROWN', 'vulk-platz-116290.webp'),
      vulk('100942', 'Predict', 'Sol', 'Redonda', 'G-Flex', 'Marrón', 'TAN/B15, polarizado', 'vulk-predict-100942.webp'),
      vulk('968370', 'Pulse', 'Sol', 'Ovalada', 'Acetato', 'Negro', 'C1', 'vulk-pulse-968370.webp'),
      vulk('969950', 'Reverb', 'Sol', 'Aviador', 'Metal', 'Dorado', 'C1, polarizado', 'vulk-reverb-969950.webp'),
      vulk('969952', 'Reverb', 'Sol', 'Aviador', 'Metal', 'Plateado', 'C3, polarizado', 'vulk-reverb-969952.webp'),
      vulk('969363', 'Vartis', 'Receta', 'Cuadrada', 'G-Flex', 'Carey', 'MDEMI, filtro de luz azul', 'vulk-vartis-969363.webp'),
      vulk('969364', 'Vartis', 'Sol', 'Cuadrada', 'G-Flex', 'Negro', 'SBLK/DT04, polarizado', 'vulk-vartis-969364.webp'),
      vulk('129271', 'Wars Fly', 'Sol', 'Cuadrada', 'G-Flex', 'Marrón', 'BROWN/DRT-02, polarizado', 'vulk-wars-fly-129271.webp'),
      vulk('129280', 'Wocket', 'Sol', 'Rectangular', 'G-Flex', 'Negro', 'MBLK/S08, polarizado', 'vulk-wocket-129280.webp'),
    ],
    movimientos: [],
  });
  function conPendientes(d) { d.lentes.push(...pendientes()); return d; }

  function leer() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { /* sin almacenamiento */ }
    if (d && Array.isArray(d.lentes)) {
      // Datos guardados antes de sumar la foto de costado: se agrega sin tocar el stock.
      d.lentes.forEach((l) => {
        if (l.fotos.length === 1 && /^assets\/lentes\/vulk-.*\d\.webp$/.test(l.fotos[0])) l.fotos.push(l.fotos[0].replace('.webp', '-lado.webp'));
      });
      if (!d.version || d.version < 8) { // se suman los lentes nuevos de las listas, sin tocar los que ya están
        const ya = new Set(d.lentes.map((l) => l.codigo.toLowerCase()));
        d.lentes.push(...pendientes().filter((l) => !ya.has(l.codigo.toLowerCase())));
      }
      if (!d.version || d.version < 8) {
        d.lentes.forEach(sumarFotos);
        // Segunda foto: solo si la única que tiene es la original. No toca el stock ni las fotos de la óptica.
        d.lentes.forEach((l) => {
          const n = CON_FOTO[l.codigo];
          if (n && l.fotos.length === 1 && n.fotos.includes(l.fotos[0])) l.fotos = [...n.fotos];
        });
        d.version = 8;
      }
      return d;
    }
    return structuredClone(memoria || (memoria = conPendientes(inicial())));
  }
  function guardar(d) {
    try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) {
      throw new Error('No hay más espacio en este navegador. Quitá alguna foto y probá de nuevo.');
    }
    avisar();
  }
  const avisar = () => oyentes.forEach((f) => f());
  window.addEventListener('storage', (e) => { if (e.key === CLAVE || e.key === null) avisar(); });

  function anotar(d, lente, antes, despues) {
    if (antes === despues) return;
    d.movimientos.unshift({ fecha: Date.now(), nombre: `${lente.marca} ${lente.modelo}`, antes, despues });
    d.movimientos.length = Math.min(d.movimientos.length, 60);
  }
  function tocar(id, cambio) {
    const d = leer();
    const l = d.lentes.find((x) => x.id === id);
    if (!l) throw new Error('Ese lente ya no existe.');
    const antes = l.stock;
    cambio(l);
    anotar(d, l, antes, l.stock);
    guardar(d);
  }

  // Lo que ve el público: sin códigos de color de la lista ni filtro azul en receta.
  // El panel conserva el texto completo, y lo que escribe la óptica no se recorta.
  const deLista = new Map([...inicial().lentes, ...pendientes()].map((l) => [l.codigo, l.descripcion]));
  function paraPublico(l) {
    let partes = (l.descripcion || '').split(', ');
    if (deLista.get(l.codigo) === l.descripcion) partes = partes.map((p) => (/ POL$/.test(p) ? 'polarizado' : p)).filter((p) => /[a-záéíóúñ]/.test(p));
    if (l.tipo === 'Receta') partes = partes.filter((p) => !/^filtro (de luz )?azul\.?$/i.test(p.trim()));
    const t = partes.join(', ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  window.Datos = {
    // El público solo recibe lo publicado, con foto y con stock, sin las cantidades.
    async publicos() {
      return leer().lentes.filter((l) => l.visible && l.stock > 0 && l.fotos.length > 0)
        .map(({ stock, minimo, ...resto }) => ({ ...resto, descripcion: paraPublico(resto) }));
    },
    async todos() { return leer().lentes; },
    async movimientos() { return leer().movimientos; },
    async ajustarStock(id, delta) { tocar(id, (l) => { l.stock = Math.max(0, l.stock + delta); }); },
    async fijarStock(id, n) { tocar(id, (l) => { l.stock = Math.max(0, n); }); },
    async mostrar(id, si) { tocar(id, (l) => { l.visible = si; }); },
    async guardarLente(lente) {
      const d = leer();
      if (d.lentes.some((x) => x.id !== lente.id && x.codigo.toLowerCase() === lente.codigo.toLowerCase())) {
        throw new Error(`El código ${lente.codigo} ya lo usa otro lente.`);
      }
      if (lente.id) {
        const i = d.lentes.findIndex((x) => x.id === lente.id);
        if (i < 0) throw new Error('Ese lente ya no existe.');
        anotar(d, lente, d.lentes[i].stock, lente.stock);
        d.lentes[i] = { ...d.lentes[i], ...lente };
      } else {
        const nuevo = { ...lente, id: 'l' + Date.now().toString(36) };
        anotar(d, nuevo, 0, nuevo.stock);
        d.lentes.unshift(nuevo);
      }
      guardar(d);
    },
    async borrar(id) { const d = leer(); d.lentes = d.lentes.filter((l) => l.id !== id); guardar(d); },
    alCambiar(f) { oyentes.add(f); },
  };
})();
