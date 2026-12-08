# Estudio de Producto

Aplicación web para preparar fotografías de productos comerciales (perfumes, cosméticos, frascos de vidrio, productos de lujo) con calidad de catálogo:

- elimina el fondo y genera **transparencia real** (canal alfa), sin cuadrícula ni colores pintados;
- corrige halos y conserva piezas finas (cadenas, adornos, bordes de tapa) y la semitransparencia del vidrio;
- mejora resolución y nitidez **sin rediseñar el envase**: geometría y color anclados al original;
- cambia **sólo** el texto que elijas (p. ej. «200ML» → «105ML») y verifica que no se tocó nada más;
- compara antes/después, genera un informe de calidad y exporta PNG/WebP con alfa o JPG con fondo.

Todo se ejecuta **en tu equipo**. El único paso que usa un servicio externo es el retoque generativo opcional: está desactivado por defecto, necesita una clave en el servidor y tu confirmación explícita cada vez.

---

## 1. Arquitectura

```
Navegador (React + TypeScript)                       Servidor (FastAPI, Python)
┌──────────────────────────────┐   /api (JSON/PNG)   ┌──────────────────────────────────────────┐
│ Carga (arrastrar y soltar)   │ ──────────────────► │ main.py  – rutas, validación, errores    │
│ Visor: resultado / original /│                     │ engine.py – proyectos, historial, estados│
│   antes-después / diferencias│                     │ pipeline/                                │
│ Pincel conservar/eliminar    │                     │   analysis.py     Etapa A  análisis      │
│ Selección de región / OCR    │                     │   segmentation.py Etapa B  fondo (rembg) │
│ Paneles: fondo, calidad,     │                     │   matting.py      Fase 3   bordes/halos  │
│   texto, generativo, exportar│                     │   enhance.py      Etapa C  mejora / SR   │
│ Historial (deshacer/rehacer) │                     │   text_edit.py    Etapa E  OCR + texto   │
│ Informe de calidad           │                     │   generative.py   Fase 8   OpenAI (opc.) │
└──────────────────────────────┘                     │   export.py       Fase 7   exportación   │
                                                     │   quality.py      informe de calidad     │
                                                     └──────────────────────────────────────────┘
```

**Historial no destructivo.** Cada proyecto guarda el archivo original en sólo lectura (con su SHA‑256) y una lista de operaciones. Cada operación crea un estado nuevo en PNG sin pérdida con dos capas:

- `base`: la «fotografía» RGB con el fondo original detrás (es lo que procesan la mejora y la edición de texto);
- `final`: RGBA con transparencia real y bordes descontaminados (lo que se ve y se exporta).

Deshacer, rehacer y «Restaurar original» sólo mueven un puntero. Una operación nueva tras deshacer descarta el «futuro», como en cualquier editor. Todas las coordenadas que envía la interfaz (trazos, regiones, puntos) están en píxeles de la imagen **original**; el servidor las escala si la imagen se amplió.

**Por defecto no hay IA generativa.** El fondo se elimina con una máscara (segmentación + clave de color), la mejora es procesamiento de píxeles y el texto se sustituye sólo dentro de la región elegida. Ningún paso por defecto regenera el producto.

## 2. Estructura de carpetas

```
estudio-producto/
├── README.md
├── .env.example               configuración de ejemplo (cópiala como .env)
├── docker-compose.yml
├── backend/
│   ├── requirements.txt       dependencias fijadas
│   ├── requirements-dev.txt   + pytest
│   ├── Dockerfile
│   ├── pytest.ini
│   ├── app/
│   │   ├── config.py          ajustes (variables de entorno EP_*)
│   │   ├── main.py            API FastAPI
│   │   ├── engine.py          proyectos, historial y orquestación
│   │   └── pipeline/          analysis, segmentation, matting, enhance,
│   │                          text_edit, generative, export, quality
│   ├── scripts/
│   │   ├── descargar_modelos.py      descarga/verifica modelos
│   │   └── ejemplo_procesamiento.py  procesa una foto de principio a fin (CLI)
│   └── tests/
│       ├── sinteticas.py      imágenes de referencia con máscara real
│       ├── test_pipeline.py   pruebas por etapa
│       └── test_api.py        flujo completo vía API
├── frontend/
│   ├── package.json, vite.config.ts, tsconfig.json, index.html
│   ├── Dockerfile, nginx.conf
│   └── src/
│       ├── api.ts             cliente de la API y tipos
│       ├── App.tsx            pantalla principal
│       ├── styles.css         diseño adaptable (móvil/tableta/escritorio)
│       └── components/
│           ├── Visor.tsx      visor, comparador, pincel, regiones, puntos
│           └── Paneles.tsx    fondo, calidad, texto, generativo, exportar,
│                              historial, informe, progreso
└── ejemplos/
    ├── entrada/               fotos de ejemplo
    └── salida/                resultados reales generados por el script
```

## 3. Dependencias, modelos y licencias

| Componente | Uso | Licencia | ¿Dónde se ejecuta? |
|---|---|---|---|
| Python ≥ 3.11 (probado con 3.14) | backend | PSF | local |
| FastAPI, Uvicorn, Pydantic | API | MIT / BSD | local |
| Pillow, NumPy, OpenCV (headless) | procesamiento de píxeles | HPND / BSD / Apache‑2.0 | local |
| rembg 2.0.85 + onnxruntime | segmentación | MIT | local (CPU; GPU opcional) |
| Modelo `isnet-general-use` (predeterminado, ~170 MB) | máscara del producto | Apache‑2.0 | local |
| Modelo `birefnet-general` (opcional, ~900 MB, más preciso) | máscara | MIT | local |
| Modelo `sam` (opcional, guiado por puntos) | corrección de contornos | Apache‑2.0 | local |
| RapidOCR 3.10 (modelos PP‑OCR incluidos) | detectar textos | Apache‑2.0 | local |
| Real‑ESRGAN ncnn‑vulkan (opcional) | superresolución ×4 | BSD‑3‑Clause | local (GPU Vulkan) |
| API de imágenes de OpenAI (opcional) | retoque generativo | términos de OpenAI | **externo, de pago** |
| React 18, Vite 5, TypeScript 5 | interfaz | MIT / Apache‑2.0 | navegador |

Las versiones exactas están en `backend/requirements.txt` y `frontend/package.json`.

**Tipografías.** Para editar textos se usan las fuentes instaladas en el sistema (en Windows, Arial, Times, Bodoni, Century Gothic…). Las fuentes de Windows tienen licencia propia: para distribuir imágenes no hay problema, pero no las incluyas en el proyecto. En Docker se instalan DejaVu y Liberation (libres). Puedes fijar una tipografía concreta con `EP_FONT_PATH`.

**Sobre SAM 2.** SAM 2 necesita PyTorch y no se integró para mantener la instalación ligera. Se usa en su lugar SAM (v1) a través de rembg/onnxruntime para la segmentación guiada por puntos, junto con el pincel manual de conservar/eliminar.

## 4. Requisitos de hardware

- **Mínimo:** CPU de 4 núcleos, 8 GB de RAM, 3 GB libres (dependencias + modelo predeterminado). Todo funciona sin GPU.
- **Tiempos orientativos medidos en este equipo (CPU):** foto de 600×800 → fondo con IA ≈ 2–3 s; flujo completo del script de ejemplo ≈ 4 s. Con fotos de 4000×5000 px cuenta con decenas de segundos por paso.
- **Superresolución con Real‑ESRGAN:** GPU compatible con Vulkan (NVIDIA GTX 9xx o posterior, AMD, Intel Arc). Una ×4 de una foto de 1000 px puede usar 2–4 GB de VRAM.
- **Memoria:** una ampliación ×4 de una foto de 3000 px produce 12000 px de lado (~580 MB por estado en RAM mientras se procesa). Por eso el límite predeterminado es de 64 Mpx de entrada.

## 5. Instalación paso a paso (local)

### 5.1 Backend (Windows PowerShell)

```powershell
cd estudio-producto\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python scripts\descargar_modelos.py      # descarga isnet-general-use (~170 MB) y comprueba OCR
copy ..\.env.example ..\.env             # opcional: ajusta la configuración
uvicorn app.main:app --port 8000
```

En Linux/macOS los comandos son equivalentes (`source .venv/bin/activate`, `cp`).

### 5.2 Frontend

Necesitas Node.js 18 o posterior.

```powershell
cd estudio-producto\frontend
npm install
npm run dev
```

Abre <http://localhost:5173>. En desarrollo, Vite redirige `/api` al backend del puerto 8000.

### 5.3 Modelos opcionales

**Segmentación más precisa (BiRefNet)**

```powershell
python scripts\descargar_modelos.py --rembg birefnet-general sam
```

Después pon `EP_REMBG_MODEL=birefnet-general` en `.env`. `sam` sólo hace falta para el método «Guiado por puntos».

**GPU NVIDIA para la segmentación.** Sustituye `rembg[cpu]` por `rembg[gpu]` (instala onnxruntime‑gpu). Requiere CUDA y cuDNN compatibles con tu versión de onnxruntime.

**Real‑ESRGAN.**
1. Descarga `realesrgan-ncnn-vulkan-…-windows.zip` (o la versión para Linux/macOS) desde la página de *releases* del repositorio oficial `xinntao/Real-ESRGAN` en GitHub.
2. Descomprímelo, por ejemplo, en `backend/modelos/realesrgan/`. La carpeta `models/` con `realesrgan-x4plus` viene incluida.
3. En `.env`: `EP_REALESRGAN_BIN=C:/…/backend/modelos/realesrgan/realesrgan-ncnn-vulkan.exe`
4. Comprueba con `python scripts\descargar_modelos.py`. La interfaz mostrará «Real‑ESRGAN disponible».

Sin Real‑ESRGAN, la ampliación usa interpolación Lanczos y la aplicación lo dice explícitamente: no se inventa detalle.

### 5.4 Retoque generativo (opcional, de pago)

En `.env` del servidor:

```
EP_ALLOW_EXTERNAL_SERVICES=true
OPENAI_API_KEY=sk-...
EP_OPENAI_IMAGE_MODEL=gpt-image-1
```

La clave sólo la lee el backend: `/api/estado` informa de si está configurada, pero nunca la devuelve. Aun así, cada envío exige marcar «Autorizo enviar esta imagen al servicio externo». El resultado llega como **propuesta**: se compara con el original y sólo entra en el historial si pulsas «Aceptar». El informe de calidad marca siempre que hubo una edición generativa.

## 6. Ejecución con Docker

```bash
cp .env.example .env
docker compose up --build
```

Abre <http://localhost:8080>. La imagen del backend descarga el modelo de segmentación al construirse. Real‑ESRGAN no se incluye en Docker, porque necesita la GPU del anfitrión con Vulkan.

> Los Dockerfile están escritos pero **no se han probado** en este equipo, porque Docker no está instalado aquí. La instalación local sí está verificada.

## 7. Uso

1. **Cargar:** arrastra la foto (JPG, PNG o WebP, máx. 40 MB). Se corrige la orientación EXIF y se muestra el análisis: dimensiones, perfil ICC, transparencia previa, color y uniformidad del fondo, nitidez y ruido.
2. **Fondo:**
   - *Automático* combina la IA con la clave de color. Recupera piezas que la IA pierde (p. ej. un cuello metálico) y elimina la «neblina» de baja opacidad que la IA deja alrededor.
   - *Clave de color* es determinista e ideal para fondos de estudio uniformes.
   - *Transparencia del vidrio* vuelve semitransparente el vidrio claro, sin bajar nunca del 35 % de opacidad.
   - Ajusta el contorno con *contraer* y *suavizar*.
   - Usa el **pincel** de conservar/eliminar para correcciones manuales.
3. **Calidad:** modos conservador, equilibrado y alta calidad, con ampliación ×1–×4. Se muestran la resolución de origen y la final, el método utilizado, la desviación de color y el PSNR.
4. **Texto:**
   - Pulsa «Detectar textos (OCR)» o arrastra para seleccionar una región, y ajusta x/y/ancho/alto.
   - Escribe el texto nuevo. Tamaño, color y tipografía se estiman del original (el grosor del trazo decide entre regular y negrita). Puedes cambiar tamaño, alineación, color, tipografía y posición.
   - **Vista previa** antes de aplicar. La previa muestra cuántos píxeles cambiarían fuera de la región; siempre debe ser 0.
5. **Antes/después y Diferencias:** deslizador comparativo y mapa de calor de cambios respecto al original.
6. **Exportar:**
   - PNG (predeterminado, sin pérdida, perfil ICC conservado), WebP sin pérdida, o JPG con el fondo que elijas.
   - Opcionalmente, ancho/alto/margen: el producto se encaja sin deformarse ni recortarse.
   - Tras exportar, el archivo se reabre y se verifica: canal alfa, exterior transparente, producto sin tocar el borde, dimensiones y peso.
7. **Historial:** deshacer/rehacer (también con Ctrl+Z / Ctrl+Y), saltar a cualquier paso o restaurar el original. El proyecto queda en la URL (`#p=…`), así que recargar no pierde el trabajo. Los proyectos se borran automáticamente a las 24 h (`EP_PROJECT_TTL_HOURS`).

### Uso sin interfaz (CLI)

```powershell
python scripts\ejemplo_procesamiento.py FOTO.jpg --salida resultados --metodo auto --escala 2 --margen 30 --texto "232,489,135,41=105ML"
```

## 8. Pruebas automatizadas

```powershell
cd backend
pytest                       # 38 pruebas; la de IA se omite
$env:EP_TEST_IA="1"; pytest   # incluye la segmentación con el modelo real de rembg
```

**Resultado real en este equipo** (Windows 10, Python 3.14, CPU): `39 passed` con `EP_TEST_IA=1`.

Las imágenes de referencia (`tests/sinteticas.py`) se generan por código con su máscara exacta. Incluyen:

- vidrio azul y oscuro, vidrio transparente con líquido;
- tapa metálica con brillo;
- cadena de eslabones de 2 px;
- etiqueta con texto pequeño;
- sombra en el suelo;
- fondos blanco, gris, de color y negro.

Se comprueba que:

- no faltan partes (recall > 99,5 %) ni quedan restos de fondo (< 0,5 %);
- la cadena se conserva y la sombra no se toma por producto;
- no hay halos y los píxeles opacos no se alteran al descontaminar;
- el vidrio claro queda semitransparente sin agujerearse;
- la mejora conserva la geometría y el color, sin sobreoscilación de nitidez;
- el texto cambia sólo dentro de la región, el texto vecino queda idéntico y el reemplazo se parece al render de referencia;
- el OCR detecta «200ML»;
- el PNG tiene alfa real, es reproducible byte a byte y sin pérdida;
- WebP y JPG funcionan, el redimensionado no recorta y avisa al ampliar, y se detecta un producto cortado;
- el flujo completo por la API funciona: deshacer/rehacer, original intacto y descargable idéntico, bloqueo del generativo sin consentimiento ni configuración, errores claros y ninguna clave expuesta.

Limitación de las pruebas: las imágenes sintéticas son más limpias que una foto real. Por eso hay también ejemplos con fotos reales (sección 9).

**Interfaz:** se comprobó manualmente en el navegador: carga del proyecto, eliminación del fondo, OCR → vista previa → aplicar «105ML», informe de calidad y diseño móvil (375 px, sin desplazamiento horizontal). No hay pruebas automáticas del frontend (sólo comprobación de tipos con `npm run typecheck`).

## 9. Ejemplos reales de procesamiento

En `ejemplos/salida/` está todo lo que genera `scripts/ejemplo_procesamiento.py`:

- el PNG transparente;
- la lámina comparativa (original | cuadrícula | negro);
- el mapa de diferencias;
- el informe JSON;
- el registro de consola.

| Entrada | Proceso | Resultado del informe |
|---|---|---|
| `perfume_sintetico.jpg` (600×800) | fondo auto + «200ML»→«105ML» | todas las comprobaciones OK; 0 píxeles cambiados fuera de la región |
| `perfume_azul_miniatura.png` (42×59, foto real) | ×4 (Lanczos) + fondo auto | OK; halo 0,36 %; sobre negro se aprecia un borde suave por la baja resolución de origen |
| `perfume_dorado_miniatura.png` (42×62, foto real) | ×4 + fondo auto | **2 comprobaciones fallan**: se conserva parte del reflejo del suelo (halo 4,5 %) y el producto toca el borde, porque el recorte de origen ya lo cortaba. Se corrige con el pincel «eliminar» y margen. |

Las dos fotos reales son miniaturas recortadas de una captura de pantalla: sirven para demostrar el flujo y el informe, no la calidad máxima. Con una foto de estudio de 2000 px o más, los bordes son mucho más limpios.

## 10. Limitaciones conocidas

- **Vidrio transparente:** con una sola foto sobre fondo claro no se puede separar físicamente la luz que atraviesa el vidrio. El modo vidrio es una aproximación (alfa proporcional a la diferencia con el fondo). Para máxima fidelidad, fotografía el producto sobre fondo negro y blanco y combina ambas tomas (no implementado).
- **Reflejos en el suelo y sombras de contacto:** si contrastan mucho con el fondo, la clave de color puede conservarlos. Elimínalos con el pincel.
- **Producto del mismo color que el fondo** (tapa blanca sobre fondo blanco): la clave de color no los distingue y depende de la IA. Revisa el contorno y usa el pincel o el modo SAM.
- **Fuentes muy pequeñas o borrosas:** los bordes de la máscara salen más suaves. La ampliación no recupera información que no estaba en la foto. Real‑ESRGAN sintetiza textura plausible; Lanczos sólo interpola.
- **Edición de texto:**
  - no identifica la tipografía exacta: elige entre las instaladas la de grosor más parecido;
  - texto curvo, en perspectiva, grabado en relieve o con efectos metálicos no se reproduce fielmente;
  - el fondo local se reconstruye por inpainting, bien para etiquetas lisas y peor sobre degradados o texturas complejas.

  Revisa siempre la vista previa.
- **OCR:** puede detectar falsos positivos (p. ej. eslabones como «000»). Se muestra la confianza y la selección es manual.
- **Perfil de color:** se conserva el ICC al exportar, pero el procesamiento se hace en los valores RGB del archivo, sin convertir a sRGB.
- **Concurrencia:** pensado como herramienta de un usuario o un equipo pequeño. Los estados se guardan en disco sin base de datos.
- **Generativo:** puede alterar formas, textos o logotipos aunque se le pida lo contrario; por eso se presenta sólo como propuesta. Si el servicio devuelve otro tamaño, se reescala al original y se avisa. Esta integración **no se ha probado contra la API real** en este equipo, porque no había clave configurada; sí está probado que se bloquea sin consentimiento ni configuración.

## 11. Costes potenciales

- **Modo local:** sin coste por uso. Sólo electricidad y hardware. Los modelos se descargan una vez (~170 MB el predeterminado; ~900 MB BiRefNet; ~350 MB SAM).
- **Retoque generativo (OpenAI):** se factura por uso según el modelo, el tamaño y la calidad de la imagen (entrada + salida). Las tarifas cambian: consulta la página oficial de precios de la API de OpenAI antes de activarlo. La respuesta incluye el consumo (`uso`) y se guarda en la operación del historial.

## 12. Seguridad

- Límite de tamaño (`EP_MAX_UPLOAD_MB`) y de píxeles (`EP_MAX_PIXELS`, contra bombas de descompresión).
- Validación real del formato con Pillow, no por la extensión.
- Identificadores de proyecto alfanuméricos: no hay rutas arbitrarias.
- El original se guarda en sólo lectura y se verifica por hash.
- Limpieza automática de proyectos caducados al arrancar.
- Claves sólo en variables de entorno del servidor.
- CORS restringido al origen de la interfaz.
- Cada respuesta y cada paso del historial indican si la operación se ejecutó en local o en un servicio externo.
