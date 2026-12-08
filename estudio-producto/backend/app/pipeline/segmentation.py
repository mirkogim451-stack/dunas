"""Etapa B: segmentación del producto y generación de la máscara alfa.

Métodos disponibles:
- ``color``: clave de color conectada a los bordes. Determinista, sin modelos, ideal
  para fondos de estudio uniformes (blanco, gris, negro o de color).
- ``ia``: modelo de segmentación de rembg (descarga automática la primera vez).
- ``auto`` (predeterminado): combina ambos. Parte de la máscara de IA y le añade
  las zonas cercanas que difieren claramente del fondo, para no recortar piezas
  finas (cadenas, adornos, bordes de tapa) que el modelo pueda haber perdido.
- ``sam``: segmentación guiada por puntos (SAM vía rembg) para corregir casos difíciles.
"""
from __future__ import annotations

import logging
import threading

import cv2
import numpy as np
from PIL import Image

from ..config import settings
from .analysis import estimar_fondo

log = logging.getLogger(__name__)
_sesiones: dict[str, object] = {}
_lock = threading.Lock()


class ModeloNoDisponible(RuntimeError):
    pass


def _sesion_rembg(nombre: str):
    with _lock:
        if nombre not in _sesiones:
            try:
                from rembg import new_session
            except ImportError as e:  # pragma: no cover - depende de la instalación
                raise ModeloNoDisponible("rembg no está instalado (pip install rembg[cpu]).") from e
            try:
                _sesiones[nombre] = new_session(nombre)
            except Exception as e:  # noqa: BLE001 - fallo de descarga o de onnxruntime
                raise ModeloNoDisponible(f"No se pudo cargar el modelo '{nombre}': {e}") from e
        return _sesiones[nombre]


def distancia_al_fondo(rgb: np.ndarray, fondo: np.ndarray) -> np.ndarray:
    """Distancia de color perceptual aproximada (Lab) de cada píxel al color de fondo."""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    ref = cv2.cvtColor(fondo.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
    return np.linalg.norm(lab - ref, axis=2)


def mascara_color(rgb: np.ndarray, tolerancia: float = 12.0, suavizado: float = 10.0,
                  huecos_interiores: bool = False, fondo: np.ndarray | None = None) -> np.ndarray:
    """Máscara por clave de color: el fondo es la región parecida al color de borde conectada al borde."""
    if fondo is None:
        fondo, _ = estimar_fondo(rgb)
    d = distancia_al_fondo(rgb, fondo)
    cand = (d < tolerancia).astype(np.uint8)
    n, etiquetas = cv2.connectedComponents(cand, connectivity=4)
    borde = np.unique(np.concatenate([etiquetas[0], etiquetas[-1], etiquetas[:, 0], etiquetas[:, -1]]))
    es_fondo = np.isin(etiquetas, borde[borde != 0]) if n > 1 else np.zeros_like(cand, bool)
    if huecos_interiores:
        # Huecos encerrados con el color exacto del fondo (p. ej. entre eslabones de una cadena).
        estricto = (d < tolerancia * 0.6) & (cand > 0) & ~es_fondo
        es_fondo |= estricto
    # Alfa suave sólo en la franja de transición, para conservar bordes antialias.
    alfa = np.clip((d - tolerancia * 0.5) / max(suavizado, 1e-3), 0, 1)
    alfa[~es_fondo] = 1.0
    franja = cv2.dilate(es_fondo.astype(np.uint8), np.ones((3, 3), np.uint8)) & es_fondo
    alfa[es_fondo & ~franja.astype(bool)] = 0.0
    return (alfa * 255).astype(np.uint8)


def mascara_ia(img: Image.Image, modelo: str | None = None) -> np.ndarray:
    from rembg import remove

    sesion = _sesion_rembg(modelo or settings.rembg_model)
    m = remove(img.convert("RGB"), session=sesion, only_mask=True, post_process_mask=False)
    return np.asarray(m.convert("L"), dtype=np.uint8)


def mascara_sam(img: Image.Image, puntos: list[dict]) -> np.ndarray:
    """``puntos``: [{"x":..., "y":..., "conservar": bool}] en coordenadas de la imagen."""
    from rembg import remove

    if not puntos:
        raise ValueError("Marca al menos un punto sobre el producto.")
    prompt = [{"type": "point", "data": [int(p["x"]), int(p["y"])], "label": 1 if p.get("conservar", True) else 0}
              for p in puntos]
    sesion = _sesion_rembg("sam")
    m = remove(img.convert("RGB"), session=sesion, sam_prompt=prompt, only_mask=True)
    return np.asarray(m.convert("L"), dtype=np.uint8)


def segmentar(img: Image.Image, metodo: str = "auto", tolerancia: float = 12.0,
              huecos_interiores: bool = False, modelo: str | None = None,
              puntos: list[dict] | None = None) -> tuple[np.ndarray, dict]:
    """Devuelve (alfa uint8, información del proceso)."""
    arr = np.asarray(img.convert("RGBA"))
    rgb = arr[..., :3]
    fondo, dispersion = estimar_fondo(rgb, arr[..., 3])
    info: dict = {"color_fondo": [int(c) for c in fondo], "dispersion_fondo": round(dispersion, 2),
                  "ejecucion": "local"}

    if metodo == "color":
        alfa = mascara_color(rgb, tolerancia, huecos_interiores=huecos_interiores, fondo=fondo)
        info["metodo"] = "clave de color"
    elif metodo == "sam":
        alfa = mascara_sam(img, puntos or [])
        info["metodo"] = "SAM guiado por puntos (rembg)"
    elif metodo in ("ia", "auto"):
        try:
            ia = mascara_ia(img, modelo)
            info["metodo"] = f"IA ({modelo or settings.rembg_model})"
        except ModeloNoDisponible as e:
            log.warning("Segmentación IA no disponible: %s", e)
            info["aviso"] = f"{e} Se usó la clave de color."
            info["metodo"] = "clave de color (respaldo)"
            ia = None
        if ia is None:
            alfa = mascara_color(rgb, tolerancia, huecos_interiores=huecos_interiores, fondo=fondo)
        elif metodo == "ia":
            alfa = ia
        else:
            alfa = _combinar(ia, rgb, fondo, tolerancia, dispersion)
            info["metodo"] += " + clave de color"
    else:
        raise ValueError(f"Método de segmentación desconocido: {metodo}")

    # Si la imagen ya era transparente, nunca devolvemos opacidad donde no la había.
    alfa = np.minimum(alfa, arr[..., 3])
    alfa = _quitar_islas(alfa)
    info["cobertura_producto_%"] = round(float((alfa > 127).mean() * 100), 2)
    return alfa, info


def _combinar(ia: np.ndarray, rgb: np.ndarray, fondo: np.ndarray, tolerancia: float, dispersion: float) -> np.ndarray:
    """Añade a la máscara de IA los píxeles cercanos que difieren claramente del fondo."""
    if dispersion > 18:
        return ia  # fondo no uniforme: la clave de color no es fiable
    color = mascara_color(rgb, tolerancia, fondo=fondo)
    h, w = ia.shape
    # 1) Zonas que difieren del fondo y están pegadas a la máscara de IA (adornos, eslabones).
    radio = max(3, int(0.02 * max(h, w)))
    zona = cv2.dilate((ia > 64).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * radio + 1,) * 2)) > 0
    # 2) Piezas enteras: si una región conectada distinta del fondo toca la zona segura de la IA,
    #    pertenece al producto completa (p. ej. un cuello metálico que la IA tomó por fondo).
    n, et = cv2.connectedComponents((color > 127).astype(np.uint8), connectivity=8)
    if n > 1:
        tocadas = np.unique(et[(ia > 127) & (et > 0)])
        zona |= np.isin(et, tocadas)
    combinado = np.maximum(ia, np.where(zona, color, 0))
    # 3) Donde la IA duda (alfa bajo) y el color dice "fondo limpio conectado al exterior",
    #    manda el color: elimina neblinas y halos suaves del modelo alrededor del producto.
    combinado[(ia < 128) & (color == 0)] = 0
    return combinado.astype(np.uint8)


def _quitar_islas(alfa: np.ndarray, fraccion_min: float = 0.0005) -> np.ndarray:
    """Elimina manchas aisladas muy pequeñas lejos del producto (polvo, ruido del fondo)."""
    binaria = (alfa > 32).astype(np.uint8)
    n, et, stats, _ = cv2.connectedComponentsWithStats(binaria, connectivity=8)
    if n <= 2:
        return alfa
    minimo = max(16, int(fraccion_min * alfa.size))
    mayor = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    cerca = cv2.dilate((et == mayor).astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
    salida = alfa.copy()
    for i in range(1, n):
        if i == mayor:
            continue
        comp = et == i
        # Las piezas pequeñas cercanas al producto (adornos, eslabones) se conservan.
        if stats[i, cv2.CC_STAT_AREA] < minimo and not cerca[comp].any():
            salida[comp] = 0
    return salida
