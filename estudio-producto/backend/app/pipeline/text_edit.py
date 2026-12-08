"""Etapa E: detección (OCR) y sustitución localizada de textos.

Sólo se modifican los píxeles dentro de la región elegida. El fondo local se
reconstruye por inpainting (Telea) usando únicamente los píxeles de la propia
etiqueta, y el texto nuevo se dibuja con antialiasing. No se regenera el producto.
"""
from __future__ import annotations

import logging
import os
import sys
import threading
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from ..config import settings

log = logging.getLogger(__name__)
_ocr = None
_ocr_lock = threading.Lock()


# --------------------------------------------------------------------------- OCR
def ocr_disponible() -> bool:
    if not settings.ocr_enabled:
        return False
    try:
        import rapidocr  # noqa: F401

        return True
    except ImportError:
        return False


def detectar_textos(rgb: np.ndarray) -> list[dict]:
    """Devuelve [{"texto", "confianza", "x", "y", "w", "h"}] usando RapidOCR (ONNX, local)."""
    global _ocr
    if not ocr_disponible():
        raise RuntimeError("OCR no disponible: instala 'rapidocr' (ver README). "
                           "Puedes seleccionar la región manualmente.")
    from rapidocr import RapidOCR

    with _ocr_lock:
        if _ocr is None:
            _ocr = RapidOCR()
        res = _ocr(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    cajas = getattr(res, "boxes", None)
    if cajas is None:
        return []
    salida = []
    for caja, txt, conf in zip(cajas, res.txts, res.scores):
        pts = np.asarray(caja, dtype=np.float32)
        x0, y0 = pts.min(axis=0)
        x1, y1 = pts.max(axis=0)
        # Margen alrededor de la caja del OCR para que la región incluya el antialias del texto.
        m = 0.15 * (y1 - y0)
        x0, y0 = max(0.0, x0 - m), max(0.0, y0 - m)
        x1, y1 = min(rgb.shape[1], x1 + m), min(rgb.shape[0], y1 + m)
        salida.append({"texto": str(txt), "confianza": round(float(conf), 3), "x": int(x0), "y": int(y0),
                       "w": int(np.ceil(x1 - x0)), "h": int(np.ceil(y1 - y0))})
    return salida


# --------------------------------------------------------------------- Tipografías
_CANDIDATAS = {
    "Sans": ["arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf", "Helvetica.ttc"],
    "Sans negrita": ["arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"],
    "Serif": ["times.ttf", "DejaVuSerif.ttf", "LiberationSerif-Regular.ttf"],
    "Serif negrita": ["timesbd.ttf", "DejaVuSerif-Bold.ttf", "LiberationSerif-Bold.ttf"],
    "Condensada": ["arialn.ttf", "DejaVuSansCondensed.ttf", "LiberationSansNarrow-Regular.ttf"],
    "Didone (Bodoni)": ["BOD_R.TTF", "bodoni.ttf"],
    "Geométrica (Century Gothic)": ["GOTHIC.TTF", "gothic.ttf"],
}


def _dirs_fuentes() -> list[Path]:
    dirs = [Path(__file__).resolve().parent.parent / "fonts"]
    if settings.font_path:
        dirs.append(Path(settings.font_path).parent)
    if sys.platform == "win32":
        dirs.append(Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts")
    else:
        dirs += [Path("/usr/share/fonts"), Path("/usr/local/share/fonts"), Path.home() / ".fonts",
                 Path("/System/Library/Fonts"), Path("/Library/Fonts")]
    return [d for d in dirs if d.exists()]


@lru_cache(maxsize=1)
def fuentes_disponibles() -> dict[str, str]:
    encontradas: dict[str, str] = {}
    if settings.font_path and Path(settings.font_path).exists():
        encontradas["Personalizada"] = str(settings.font_path)
    for nombre, archivos in _CANDIDATAS.items():
        for d in _dirs_fuentes():
            hit = next((p for a in archivos for p in d.rglob(a)), None)
            if hit:
                encontradas[nombre] = str(hit)
                break
    return encontradas


def _fuente(nombre: str | None, tam: int) -> tuple[ImageFont.FreeTypeFont | ImageFont.ImageFont, str]:
    disp = fuentes_disponibles()
    ruta = disp.get(nombre or "") or next(iter(disp.values()), None)
    if ruta:
        return ImageFont.truetype(ruta, tam), Path(ruta).name
    return ImageFont.load_default(size=tam), "Pillow (predeterminada)"


# ------------------------------------------------------------------ Sustitución
def _hex_a_rgb(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def analizar_region(rgb: np.ndarray, x: int, y: int, w: int, h: int) -> dict:
    """Separa el texto del fondo de la etiqueta dentro de la región (umbral de Otsu en Lab)."""
    rec = rgb[y:y + h, x:x + w]
    lab = cv2.cvtColor(rec, cv2.COLOR_RGB2LAB).astype(np.float32)
    # Color de la etiqueta: anillo de 3 px justo FUERA de la región (si la caja roza las letras,
    # el borde interior estaría contaminado por el propio texto).
    H, W = rgb.shape[:2]
    x0, y0, x1, y1 = max(0, x - 3), max(0, y - 3), min(W, x + w + 3), min(H, y + h + 3)
    entorno = cv2.cvtColor(rgb[y0:y1, x0:x1], cv2.COLOR_RGB2LAB).astype(np.float32)
    anillo = np.ones(entorno.shape[:2], bool)
    anillo[y - y0:y - y0 + h, x - x0:x - x0 + w] = False
    marco = entorno[anillo] if anillo.any() else np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    fondo = np.median(marco, axis=0)
    d = np.linalg.norm(lab - fondo, axis=2)
    d8 = np.clip(d * 3, 0, 255).astype(np.uint8)
    umbral, _ = cv2.threshold(d8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    mascara = (d8 > max(umbral, 24)).astype(np.uint8)
    filas = np.where(mascara.any(axis=1))[0]
    cols = np.where(mascara.any(axis=0))[0]
    if len(filas) == 0:
        return {"mascara": mascara, "color_texto": None, "caja_texto": None}
    texto_px = rec[mascara > 0]
    lejanos = d[mascara > 0] > np.percentile(d[mascara > 0], 60)  # núcleo del trazo, sin antialias
    color = np.median(texto_px[lejanos] if lejanos.any() else texto_px, axis=0)
    return {"mascara": mascara, "color_texto": [int(c) for c in color],
            "caja_texto": [int(cols[0]), int(filas[0]), int(cols[-1] - cols[0] + 1), int(filas[-1] - filas[0] + 1)]}


def _ajustar_tamano(fuente: str | None, texto: str, alto_obj: int, ancho_max: int) -> int:
    """Mayor tamaño cuya altura no supera la del texto original y que cabe en la región."""
    tamano = max(6, int(alto_obj * 2))
    while tamano > 6:
        bb = _fuente(fuente, tamano)[0].getbbox(texto)
        if (bb[3] - bb[1]) <= alto_obj and (bb[2] - bb[0]) <= ancho_max * 0.98:
            break
        tamano -= max(1, tamano // 60)
    return tamano


def _mascara_render(fuente: str | None, texto: str, tamano: int) -> np.ndarray:
    f = _fuente(fuente, tamano)[0]
    bb = f.getbbox(texto)
    lienzo = Image.new("L", (bb[2] - bb[0] + 4, bb[3] - bb[1] + 4), 0)
    ImageDraw.Draw(lienzo).text((2 - bb[0], 2 - bb[1]), texto, font=f, fill=255)
    return (np.asarray(lienzo) > 127).astype(np.uint8)


def _grosor_relativo(mascara: np.ndarray) -> float:
    """Grosor típico del trazo dividido por la altura del texto (distingue regular de negrita)."""
    filas = np.where(mascara.any(axis=1))[0]
    if len(filas) == 0:
        return 0.0
    dt = cv2.distanceTransform(mascara.astype(np.uint8), cv2.DIST_L2, 3)
    return float(2 * np.percentile(dt[mascara > 0], 90) / (filas[-1] - filas[0] + 1))


def reemplazar_texto(rgb: np.ndarray, region: dict, texto: str, tamano: int | None = None,
                     alineacion: str = "centro", color: str | None = None, fuente: str | None = None,
                     dx: int = 0, dy: int = 0, escala: tuple[float, float] = (1.0, 1.0)) -> tuple[np.ndarray, dict]:
    """Sustituye el texto de ``region`` (coordenadas de la imagen original) por ``texto``."""
    sx, sy = escala
    H, W = rgb.shape[:2]
    x = max(0, int(round(region["x"] * sx)))
    y = max(0, int(round(region["y"] * sy)))
    w = min(W - x, int(round(region["w"] * sx)))
    h = min(H - y, int(round(region["h"] * sy)))
    if w < 4 or h < 4:
        raise ValueError("La región seleccionada es demasiado pequeña.")
    an = analizar_region(rgb, x, y, w, h)
    salida = rgb.copy()
    rec = salida[y:y + h, x:x + w]

    # 1) Reconstrucción del fondo local: sólo dentro de la región seleccionada.
    mascara = cv2.dilate(an["mascara"], np.ones((3, 3), np.uint8), iterations=2)
    if mascara.any():
        rec = cv2.inpaint(rec, mascara * 255, 5, cv2.INPAINT_TELEA)

    # 2) Medidas del texto original para igualar tamaño y posición.
    caja = an["caja_texto"] or [0, int(h * 0.2), w, int(h * 0.6)]
    alto_obj = caja[3]
    if fuente is None and an["caja_texto"]:
        # Sin tipografía indicada: elige la disponible cuyo grosor de trazo se parece más al original.
        objetivo = _grosor_relativo(an["mascara"])
        fuente = min(fuentes_disponibles() or {"": ""}, key=lambda nf: abs(
            _grosor_relativo(_mascara_render(nf, texto, tamano or _ajustar_tamano(nf, texto, alto_obj, w))) - objetivo))
    if tamano is None:
        tamano = _ajustar_tamano(fuente, texto, alto_obj, w)
    f, nombre_fuente = _fuente(fuente, int(tamano))
    col = _hex_a_rgb(color) if color else tuple(an["color_texto"] or (20, 20, 20))

    capa = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dib = ImageDraw.Draw(capa)
    bb = f.getbbox(texto)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    if alineacion == "izquierda":
        px = caja[0]
    elif alineacion == "derecha":
        px = caja[0] + caja[2] - tw
    else:
        px = caja[0] + (caja[2] - tw) / 2
    py = caja[1] + (caja[3] - th) / 2
    dib.text((px - bb[0] + dx * sx, py - bb[1] + dy * sy), texto, font=f, fill=(*col, 255))

    base = Image.fromarray(rec).convert("RGBA")
    base.alpha_composite(capa)
    salida[y:y + h, x:x + w] = np.asarray(base.convert("RGB"))
    info = {
        "region_px": [x, y, w, h], "texto_nuevo": texto, "tamano": int(tamano), "fuente": nombre_fuente,
        "color": "#%02x%02x%02x" % col, "pixeles_reconstruidos": int(mascara.sum()), "ejecucion": "local",
        "aviso": "La tipografía original no se identifica automáticamente. Compara la vista previa y "
                 "ajusta fuente, tamaño, color o posición si no coincide.",
    }
    return salida, info
