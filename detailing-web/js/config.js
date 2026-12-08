/* =========================================================================
   CONFIGURACIÓN DEL TALLER — único archivo a editar con los datos reales.
   Todo lo marcado como PENDIENTE se muestra en la web como "a confirmar".
   ========================================================================= */
window.TALLER = {
  // Confirmado por el logo del taller
  nombre: "Garejo Detail 21",
  rubro: "Car Detailing · Estética vehicular",

  // PENDIENTE: número con código de país, sin + ni espacios. Ej: "5492914000000"
  whatsapp: "5492915041814", // 291 504-1814 en formato internacional (54 + 9 + número)
  mensajeWhatsapp: "Hola, quiero solicitar un presupuesto para mi vehículo.",

  // PENDIENTE: usuario de Instagram sin @
  instagram: "garejo.detail21",

  // PENDIENTE: dirección y link de Google Maps (dejar "" si no se publican)
  direccion: "Chiclana 1861",
  ciudad: "Bahía Blanca",
  mapsUrl: "https://maps.google.com/?cid=234007656388014070", // ficha del taller en Google Maps (GAREJODETAIL)
  // Transición al pasar de una página a otra: "columnas" (franjas escalonadas) o "cortina" (sube entera con el logo)
  transicion: "columnas",

  nombreMaps: "GAREJODETAIL", // nombre con el que figura en Google Maps (para el mapa del pie)

  // PENDIENTE: horarios. Ej: [["Lunes a viernes", "9 a 18 h"], ["Sábados", "9 a 13 h"]]
  horarios: [],

  /* Fotos: copiar los archivos a assets/fotos/ y escribir el nombre acá.
     "posicion" controla el encuadre si la foto se recorta (ej. "center 60%"). */
  hero: {
    src: "assets/fotos/correccion-ceramico-negro-1.jpg",
    alt: "Sedán negro con corrección de barniz y protección cerámica dentro del estudio",
    posicion: "center 62%",
  },
  nosotros: {
    src: "assets/fotos/sellador-ceramico-corsa-frente.jpg",
    alt: "Estudio del taller con un vehículo terminado bajo la iluminación",
  },

  servicios: [
    {
      nombre: "Abrillantado",
      descripcion:
        "Pulido de la pintura para recuperar brillo, profundidad y uniformidad en el acabado de toda la carrocería.",
      foto: "assets/fotos/abrillantado-capot.jpg",
      posicion: "center 45%",
    },
    {
      nombre: "Corrección media de barniz",
      descripcion:
        "Pulido en etapas para reducir marcas, micro rayas y hologramas del barniz, devolviendo nitidez a los reflejos.",
      foto: "assets/fotos/correccion-barniz-corolla.jpg",
      posicion: "center 62%",
    },
    {
      // PENDIENTE: confirmar en qué se diferencia de "Tratamiento cerámico"
      nombre: "Protección cerámica",
      descripcion:
        "Capa protectora sobre la pintura preparada que aporta repelencia al agua y facilita el mantenimiento diario.",
      foto: "assets/fotos/correccion-ceramico-negro-2.jpg",
      posicion: "center 64%",
    },
    {
      // PENDIENTE: confirmar en qué se diferencia de "Protección cerámica"
      nombre: "Tratamiento cerámico",
      descripcion:
        "Aplicación de recubrimiento cerámico sobre superficies descontaminadas y corregidas, para realzar el brillo y sumar protección.",
      foto: "assets/fotos/tratamiento-ceramico.jpg",
      posicion: "center 68%",
    },
    {
      nombre: "Detallado de motor",
      descripcion:
        "Limpieza minuciosa y acondicionamiento del vano motor, cuidando plásticos, conexiones y cada componente.",
      foto: "assets/fotos/detallado-motor.jpg",
      posicion: "center 55%",
    },
  ],

  /* Reseñas reales de Google Maps (copiadas el 8/12/2026; nombre + inicial del apellido).
     Actualizar "promedio" y "total" a mano cuando cambien en Google. */
  resenas: {
    promedio: "5,0",
    total: 16,
    items: [
      { autor: "Camila M.", texto: "Excelente servicio de detailing. Dejaron mi auto impecable, con un nivel de detalle que realmente se nota. Trabaja con mucha dedicación y profesionalismo, explica cada proceso y cumplen con los tiempos acordados. La diferencia antes y después es impresionante. Sin dudas lo recomiendo y volvería a elegirlo ✨" },
      { autor: "Enzo P.", texto: "Se nota la dedicación que tiene en cada auto en el que trabaja. Recomendable" },
      { autor: "Paula R.", texto: "Muy detallista y prolijo. Te deja el auto reluciente 🤩 Lo súper recomiendo, sin duda, ama lo que hace." },
      { autor: "Juan M.", texto: "Muy buena atención! Y lo mejor el laburo al detalle que realizan! Muy recomendable" },
    ],
  },

  /* Galería. categoria: abrillantado | correccion | ceramico | motor
     posicion: encuadre si la foto se recorta (en la galería se ve completa). */
  galeria: [
    { src: "assets/fotos/correccion-ceramico-negro-1.jpg", alt: "Corrección media de barniz y protección cerámica", categoria: "correccion" },
    { src: "assets/fotos/abrillantado-capot.jpg", alt: "Abrillantado · reflejos sobre el capot", categoria: "abrillantado" },
    { src: "assets/fotos/sellador-ceramico-corsa.jpg", alt: "Aplicación de sellador cerámico", categoria: "ceramico" },
    { src: "assets/fotos/detallado-motor.jpg", alt: "Detallado de motor", categoria: "motor" },
    { src: "assets/fotos/correccion-barniz-corolla.jpg", alt: "Corrección intermedia de barniz", categoria: "correccion" },
    { src: "assets/fotos/abrillantado-corsa-rojo.jpg", alt: "Abrillantado", categoria: "abrillantado" },
    { src: "assets/fotos/tratamiento-ceramico.jpg", alt: "Tratamiento cerámico", categoria: "ceramico" },
    { src: "assets/fotos/correccion-ceramico-negro-2.jpg", alt: "Corrección media de barniz y protección cerámica", categoria: "correccion" },
    { src: "assets/fotos/sellador-ceramico-corsa-frente.jpg", alt: "Aplicación de sellador cerámico", categoria: "ceramico" },
  ],
};
