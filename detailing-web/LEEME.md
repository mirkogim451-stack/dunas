# Web Car Detailing — Garejo Detail 21

Sitio de 4 páginas: `index.html` (Inicio), `servicios.html`, `trabajos.html`, `contacto.html`.
El encabezado y el pie están repetidos en cada página: si se cambia el menú, hay que cambiarlo en las 4.
La versión anterior de una sola página quedó en `_originales/index-una-pagina.html`.

Sitio estático (HTML + CSS + JS, sin dependencias). Todos los datos del negocio se editan en **`js/config.js`**.

## Cargar fotos reales
1. Copiar las fotos a `assets/fotos/` (ideal: JPG/WebP, lado mayor ~2000 px, < 400 KB).
2. En `js/config.js` completar:
   - `hero.src` → foto principal de portada (horizontal, auto con buena luz).
   - `nosotros.src` → foto del taller o de un proceso (vertical funciona mejor).
   - `servicios[n].foto` → una foto por servicio.
   - `galeria` → una línea por foto: `src`, `alt`, `categoria` (abrillantado | correccion | ceramico | motor).
3. La galería respeta la proporción original de cada foto (no recorta). El lightbox se activa solo.

## Estado de las fotos (8/12/2026)
- Las 9 capturas originales están en `_originales/` (no se publican). Las versiones limpias (sin flechas ni puntos del carrusel de Instagram) y optimizadas están en `assets/fotos/`.
- Son capturas de ~670 px: se ven bien en tamaño medio, pero para una portada más nítida conviene pedir los archivos originales de la cámara.
- Logo de letras (sin efectos): `assets/logo-letras.webp` / `.png`, fuente en `_originales/logo-letras.webp`. Favicon "21" en `assets/favicon.png`. Color de marca: celeste `#00F3FA` (variable `--accent` en css/styles.css).

## Reseñas y mapa
- La sección "Opiniones" (Inicio) usa reseñas reales de la ficha de Google Maps "GAREJODETAIL", copiadas el 8/12/2026. Están en `resenas` de `js/config.js`: para sumar o cambiar alguna, editar esa lista; el promedio y el total se actualizan a mano.
- El mapa del pie (las 4 páginas) se arma solo con `nombreMaps`, `direccion` y `ciudad`. "Cómo llegar" y el recuadro de calificación abren la ficha de Google (`mapsUrl`).

## Datos pendientes
- Horarios (WhatsApp, Instagram y dirección ya cargados).
- Confirmar diferencia entre **Protección cerámica** y **Tratamiento cerámico** (hoy figuran separados).
- Historia, años de trabajo o productos utilizados (sección Estudio), si el taller quiere mostrarlos.

Mientras falten, la web muestra "A confirmar" y espacios marcados "Foto pendiente".

## Ver en local
`python -m http.server 4210 --directory detailing-web` y abrir http://localhost:4210
