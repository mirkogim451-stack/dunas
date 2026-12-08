"""Pruebas de calidad de cada etapa con imágenes de referencia sintéticas."""
from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image, ImageFilter

from app.pipeline import analysis, enhance, export, matting, quality, segmentation, text_edit
from tests.conftest import png_bytes
from tests.sinteticas import catalogo, frasco

CATALOGO = catalogo()


def _quitar_fondo(ref, vidrio=0.0):
    alfa, info = segmentation.segmentar(ref.imagen.convert("RGBA"), "color")
    rgb = np.asarray(ref.imagen)
    fondo = np.array(info["color_fondo"], np.float32)
    alfa = matting.refinar_bordes(rgb, alfa, fondo)
    alfa = matting.transparencia_vidrio(rgb, alfa, fondo, vidrio)
    return rgb, alfa, fondo


# ---------------------------------------------------------------- Etapa A
def test_corrige_orientacion_exif():
    img = Image.new("RGB", (300, 200), (200, 10, 10))
    exif = Image.Exif()
    exif[0x0112] = 6  # rotada 90°
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    cargada, formato, orientacion, _ = analysis.validar_y_cargar(buf.getvalue())
    assert formato == "JPEG" and orientacion == 6
    assert cargada.size == (200, 300)


def test_detecta_transparencia_y_fondo():
    img = Image.new("RGBA", (100, 100), (255, 255, 255, 0))
    img.paste((0, 0, 255, 255), (30, 30, 70, 70))
    datos = png_bytes(img)
    cargada, f, o, icc = analysis.validar_y_cargar(datos)
    a = analysis.analizar(cargada, f, o, icc, datos)
    assert a.tiene_transparencia and a.porcentaje_transparente > 50


def test_rechaza_archivos_invalidos(monkeypatch):
    with pytest.raises(analysis.ImagenInvalida):
        analysis.validar_y_cargar(b"esto no es una imagen")
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, format="BMP")
    with pytest.raises(analysis.ImagenInvalida, match="Formato no admitido"):
        analysis.validar_y_cargar(buf.getvalue())
    from app.config import settings

    monkeypatch.setattr(settings, "max_upload_mb", 0)
    with pytest.raises(analysis.ImagenInvalida, match="límite"):
        analysis.validar_y_cargar(png_bytes(Image.new("RGB", (10, 10))))


# ---------------------------------------------------------------- Etapa B
@pytest.mark.parametrize("nombre", list(CATALOGO))
def test_segmentacion_no_recorta_producto(nombre):
    ref = CATALOGO[nombre]
    _, alfa, _ = _quitar_fondo(ref)
    producto = ref.producto
    recall = (alfa[producto] > 127).mean()
    falsos = (alfa[~producto] > 127).mean()
    assert recall > 0.995, f"faltan partes del producto ({recall:.4f})"
    assert falsos < 0.005, f"quedan restos de fondo ({falsos:.4f})"
    # Fuera del producto el alfa debe ser 0 real (no gris ni blanco).
    lejos = ~np.asarray(Image.fromarray(producto.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))).astype(bool)
    assert (alfa[lejos] == 0).mean() > 0.999


@pytest.mark.parametrize("nombre", ["azul_fondo_blanco", "oscuro_fondo_gris", "dorado_fondo_negro"])
def test_conserva_cadena_y_piezas_finas(nombre):
    ref = CATALOGO[nombre]
    _, alfa, _ = _quitar_fondo(ref)
    assert (alfa[ref.cadena] > 64).mean() > 0.97


def test_sombra_no_se_considera_producto():
    ref = CATALOGO["azul_fondo_blanco"]
    _, alfa, _ = _quitar_fondo(ref)
    zona_sombra = np.zeros_like(ref.producto)
    zona_sombra[715:740, 150:450] = True
    zona_sombra &= ~ref.producto
    assert (alfa[zona_sombra] > 127).mean() < 0.02


@pytest.mark.parametrize("nombre", list(CATALOGO))
def test_sin_halos_tras_descontaminar(nombre):
    ref = CATALOGO[nombre]
    rgb, alfa, fondo = _quitar_fondo(ref)
    limpio = matting.descontaminar(rgb, alfa, fondo)
    assert quality.indice_halo(limpio, alfa, fondo) < 3.0
    # Los píxeles opacos no se alteran al descontaminar.
    opaco = alfa >= 250
    assert np.array_equal(limpio[opaco], rgb[opaco])


def test_vidrio_transparente_queda_semitransparente():
    ref = CATALOGO["transparente_fondo_blanco"]
    _, alfa, _ = _quitar_fondo(ref, vidrio=0.6)
    vidrio = alfa[ref.vidrio_claro]
    assert vidrio.min() >= int(0.35 * 255) - 1, "el vidrio no debe agujerearse"
    assert (vidrio < 250).mean() > 0.9, "el vidrio claro debe dejar ver el fondo"
    # El líquido ámbar y la tapa siguen opacos.
    assert alfa[600, 300] > 250 and alfa[180, 300] > 250


def test_pincel_conservar_y_eliminar():
    alfa = np.zeros((100, 100), np.uint8)
    alfa = matting.aplicar_pinceladas(alfa, [{"modo": "conservar", "radio": 5, "puntos": [[20, 20], [80, 20]]}])
    assert alfa[20, 50] == 255 and alfa[60, 50] == 0
    alfa = matting.aplicar_pinceladas(alfa, [{"modo": "eliminar", "radio": 3, "puntos": [[50, 20]]}], (1.0, 1.0))
    assert alfa[20, 50] == 0 and alfa[20, 30] == 255


# ---------------------------------------------------------------- Etapa C
@pytest.mark.parametrize("modo", ["conservador", "equilibrado", "alta_calidad"])
def test_mejora_conserva_geometria_y_color(modo):
    rgb = np.asarray(CATALOGO["azul_fondo_blanco"].imagen.resize((300, 400)))
    r = enhance.mejorar(rgb, modo, escala=2)
    assert r.rgb.shape == (800, 600, 3)
    assert r.info["metodo_escala"].startswith("Interpolación Lanczos")
    assert any("No se añaden detalles" in a for a in r.info["avisos"])
    assert r.info["desviacion_color_media_lab"] < 3.0
    assert r.info["psnr_vs_original_db"] > 30


def test_nitidez_sin_sobreoscilacion():
    rgb = np.zeros((40, 40, 3), np.uint8)
    rgb[:, 20:] = 200
    out = enhance.enfocar(rgb, 1.0)
    assert out.min() >= 0 and out.max() <= 200  # no aparecen halos más claros/oscuros que el entorno


def test_realesrgan_obligatorio_falla_con_mensaje():
    with pytest.raises(RuntimeError, match="Real-ESRGAN no está instalado"):
        enhance.mejorar(np.zeros((10, 10, 3), np.uint8), escala=2, metodo_escala="realesrgan")


# ---------------------------------------------------------------- Etapa E
def test_reemplazo_texto_solo_modifica_region():
    ref = CATALOGO["azul_fondo_blanco"]
    rgb = np.asarray(ref.imagen)
    x, y, w, h = ref.etiqueta
    nuevo, info = text_edit.reemplazar_texto(rgb, {"x": x, "y": y, "w": w, "h": h}, "105ML")
    cambio = np.any(nuevo != rgb, axis=2)
    dentro = np.zeros_like(cambio)
    dentro[y:y + h, x:x + w] = True
    assert cambio[dentro].any(), "el texto debería cambiar"
    assert not cambio[~dentro].any(), "no debe cambiar nada fuera de la región"
    # El texto pequeño "EAU DE PARFUM" (fuera de la región) queda idéntico.
    assert np.array_equal(nuevo[435:465, 200:400], rgb[435:465, 200:400])
    # El color del texto se estima del original (casi negro).
    assert max(int(info["color"][i:i + 2], 16) for i in (1, 3, 5)) < 80


def test_reemplazo_texto_coincide_con_render_de_referencia():
    """El resultado debe parecerse al mismo frasco dibujado directamente con "105ML"."""
    ref = CATALOGO["azul_fondo_blanco"]
    esperado = np.asarray(frasco(texto="105ML").imagen).astype(np.int16)
    x, y, w, h = ref.etiqueta
    nuevo, _ = text_edit.reemplazar_texto(np.asarray(ref.imagen), {"x": x, "y": y, "w": w, "h": h}, "105ML",
                                          fuente="Sans negrita")
    # Se compara tras un ligero desenfoque: desplazamientos subpíxel del antialias no cuentan.
    import cv2

    suave = lambda a: cv2.GaussianBlur(a[y:y + h, x:x + w].astype(np.float32), (0, 0), 1.5)
    dif = np.abs(suave(nuevo) - suave(esperado)).mean()
    assert dif < 8, f"diferencia media {dif:.1f}"


def test_ocr_detecta_volumen():
    if not text_edit.ocr_disponible():
        pytest.skip("RapidOCR no instalado")
    try:
        textos = text_edit.detectar_textos(np.asarray(CATALOGO["azul_fondo_blanco"].imagen))
    except Exception as e:  # noqa: BLE001 - p. ej. sin red para descargar modelos la primera vez
        pytest.skip(f"OCR no pudo inicializarse: {e}")
    assert any("200" in t["texto"] for t in textos), textos


# ---------------------------------------------------------------- Exportación
def _rgba_recortado():
    ref = CATALOGO["azul_fondo_blanco"]
    rgb, alfa, fondo = _quitar_fondo(ref)
    return np.dstack([matting.descontaminar(rgb, alfa, fondo), alfa])


def test_exporta_png_con_alfa_real_y_reproducible():
    rgba = _rgba_recortado()
    a, info = export.exportar(rgba, "png")
    b, _ = export.exportar(rgba, "png")
    assert a == b, "la exportación debe ser reproducible byte a byte"
    img = Image.open(io.BytesIO(a))
    assert img.format == "PNG" and img.mode == "RGBA"
    assert info["canal_alfa"] and info["esquinas_transparentes"] and not info["errores"]
    assert info["exterior_transparente_%"] > 99.9
    # Sin cuadrícula ni color: las esquinas son alfa 0 de verdad.
    assert np.asarray(img)[0, 0, 3] == 0
    # PNG sin pérdida: los píxeles coinciden exactamente.
    assert np.array_equal(np.asarray(img), rgba)


def test_exporta_webp_y_jpg():
    rgba = _rgba_recortado()
    w, info = export.exportar(rgba, "webp")
    assert Image.open(io.BytesIO(w)).mode == "RGBA" and info["canal_alfa"]
    j, info = export.exportar(rgba, "jpg", color_fondo="#000000")
    img = Image.open(io.BytesIO(j))
    assert img.mode == "RGB" and max(img.getpixel((0, 0))) < 10


def test_exportar_redimensiona_sin_recortar_y_avisa_ampliacion():
    rgba = _rgba_recortado()  # 600x800
    datos, info = export.exportar(rgba, "png", ancho=1000, alto=1000, margen=50)
    assert (info["ancho"], info["alto"]) == (1000, 1000)
    assert not info["producto_toca_borde"]
    # El alto disponible (1000 − 2·50) limita la escala: 900 / 800 = 1,125.
    assert info["factor_escala"] == 1.125
    ys = np.where(rgba[..., 3] > 8)[0]
    assert abs(info["caja_producto"][3] - (ys.max() - ys.min() + 1) * 1.125) <= 3
    assert "aviso_ampliacion" in info
    pequeño, info2 = export.exportar(rgba, "png", ancho=300)
    assert info2["alto"] == 400 and "aviso_ampliacion" not in info2


def test_detecta_producto_cortado():
    rgba = np.zeros((50, 50, 4), np.uint8)
    rgba[10:50, 10:40] = 255
    _, info = export.exportar(rgba, "png")
    assert info["producto_toca_borde"] and info["errores"]


# ---------------------------------------------------------------- IA (opcional)
@pytest.mark.ia
def test_segmentacion_ia_rembg():
    import os

    if os.environ.get("EP_TEST_IA") != "1":
        pytest.skip("Activa con EP_TEST_IA=1 (descarga el modelo de rembg)")
    ref = CATALOGO["azul_fondo_blanco"]
    alfa, info = segmentation.segmentar(ref.imagen.convert("RGBA"), "auto")
    assert "IA" in info["metodo"]
    assert (alfa[ref.producto] > 127).mean() > 0.98


def test_auto_recupera_piezas_que_la_ia_pierde_y_quita_neblina():
    """Simula una máscara de IA con el cuello metálico perdido y neblina alrededor de la cadena."""
    ref = CATALOGO["azul_fondo_blanco"]
    rgb = np.asarray(ref.imagen)
    ia = np.where(ref.producto, 255, 0).astype(np.uint8)
    ia[255:298, 258:342] = 30  # la IA tomó el cuello por fondo
    neblina = np.zeros_like(ia)
    neblina[240:330, 120:200] = 40  # alfa bajo espurio sobre el fondo
    ia = np.maximum(ia, np.where(ref.producto, 0, neblina)).astype(np.uint8)
    fondo = np.array([250, 250, 250], np.float32)
    alfa = segmentation._combinar(ia, rgb, fondo, 12.0, 0.0)
    assert (alfa[255:298, 262:338] > 250).all(), "el cuello debe recuperarse completo"
    assert (alfa[(neblina > 0) & ~ref.producto] == 0).mean() > 0.97, "la neblina de la IA debe desaparecer"


def test_intensidad_ia_mezcla_con_lanczos(monkeypatch):
    """Con un Real-ESRGAN simulado, 0 % debe igualar a Lanczos y 50 % quedar a medio camino."""
    import cv2
    from pathlib import Path

    rgb = np.asarray(CATALOGO["azul_fondo_blanco"].imagen.resize((150, 200)))
    monkeypatch.setattr(enhance, "realesrgan_disponible", lambda: Path("falso"))
    monkeypatch.setattr(enhance, "_realesrgan", lambda img, _b: np.full((800, 600, 3), 255, np.uint8))
    lanczos = cv2.resize(rgb, (600, 800), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)

    def ampliar(intensidad):
        r = enhance.mejorar(rgb, "conservador", 4, ruido=0, nitidez=0, anclar_color=False, intensidad_ia=intensidad)
        return r.rgb.astype(np.float32), r.info

    sin_ia, info0 = ampliar(0.0)
    assert np.abs(sin_ia - lanczos).max() <= 1
    mitad, info5 = ampliar(0.5)
    assert np.abs(mitad - (lanczos + 255) / 2).max() <= 1
    assert "al 50% + Lanczos" in info5["metodo_escala"] and info5["intensidad_ia"] == 0.5
    solo_ia, info1 = ampliar(1.0)
    assert solo_ia.min() == 255 and "Lanczos" not in info1["metodo_escala"]
