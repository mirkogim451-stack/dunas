"""Fase 3: refinamiento de la máscara, corrección de halos y transparencia del vidrio.

Todo es procesamiento de píxeles determinista: no se genera contenido nuevo.
Modelo de composición usado: I = a·F + (1 − a)·B, con B = color de fondo estimado.
"""
from __future__ import annotations

import cv2
import numpy as np


def _media_local(rgb: np.ndarray, peso: np.ndarray, sigma: float) -> np.ndarray:
    """Media de color ponderada (convolución normalizada) para propagar el color interior."""
    w = peso.astype(np.float32)
    num = cv2.GaussianBlur(rgb.astype(np.float32) * w[..., None], (0, 0), sigma)
    den = cv2.GaussianBlur(w, (0, 0), sigma)[..., None]
    return num / np.maximum(den, 1e-4)


def refinar_bordes(rgb: np.ndarray, alfa: np.ndarray, fondo: np.ndarray, ancho: int = 3) -> np.ndarray:
    """Recalcula el alfa en una franja estrecha alrededor del contorno.

    Para cada píxel de la franja estima el color del producto (F) a partir del interior
    cercano y proyecta: a = <I − B, F − B> / |F − B|². Donde F se parece demasiado al
    fondo (p. ej. tapa blanca sobre fondo blanco) se conserva el alfa original para no
    recortar el producto.
    """
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * ancho + 1,) * 2)
    binaria = (alfa > 127).astype(np.uint8)
    interior = cv2.erode(binaria, k)
    exterior = cv2.dilate(binaria, k)
    franja = (exterior > 0) & (interior == 0)
    if not franja.any():
        return alfa
    f_est = _media_local(rgb, interior, sigma=ancho * 1.5)
    i = rgb.astype(np.float32)
    b = fondo.astype(np.float32).reshape(1, 1, 3)
    fb = f_est - b
    den = np.sum(fb * fb, axis=2)
    a = np.sum((i - b) * fb, axis=2) / np.maximum(den, 1e-3)
    fiable = den > 30.0 ** 2  # contraste suficiente entre producto y fondo
    nuevo = alfa.astype(np.float32) / 255.0
    sel = franja & fiable
    nuevo[sel] = np.clip(a[sel], 0, 1)
    return (nuevo * 255 + 0.5).astype(np.uint8)


def transparencia_vidrio(rgb: np.ndarray, alfa: np.ndarray, fondo: np.ndarray, intensidad: float,
                         alfa_minimo: float = 0.35) -> np.ndarray:
    """Asigna alfa parcial a zonas interiores del producto que dejan ver el fondo (vidrio claro).

    ``intensidad`` 0 = desactivado. Los píxeles muy parecidos al color del fondo dentro
    del producto se vuelven semitransparentes, pero nunca bajan de ``alfa_minimo`` para
    no "agujerear" el frasco. Los reflejos brillantes y las zonas coloreadas no cambian.
    """
    if intensidad <= 0:
        return alfa
    from .segmentation import distancia_al_fondo

    d = distancia_al_fondo(rgb, fondo)
    interior = cv2.erode((alfa > 200).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    umbral = 6.0 + 30.0 * intensidad  # distancia Lab a partir de la cual el vidrio se considera opaco
    a_vidrio = np.clip(alfa_minimo + (1 - alfa_minimo) * d / umbral, alfa_minimo, 1.0)
    # Suavizado para evitar moteado por ruido del sensor.
    a_vidrio = cv2.GaussianBlur(a_vidrio.astype(np.float32), (0, 0), 1.0)
    nuevo = alfa.astype(np.float32) / 255.0
    nuevo[interior] = np.minimum(nuevo[interior], a_vidrio[interior])
    return (nuevo * 255 + 0.5).astype(np.uint8)


def descontaminar(rgb: np.ndarray, alfa: np.ndarray, fondo: np.ndarray, umbral_alfa: int = 250) -> np.ndarray:
    """Elimina el color del fondo mezclado en píxeles semitransparentes (halos blancos/negros/de color).

    F = (I − (1 − a)·B) / a. Sólo se aplica donde a < 1; los píxeles opacos quedan intactos.
    """
    a = alfa.astype(np.float32) / 255.0
    sel = (alfa < umbral_alfa) & (alfa > 3)
    salida = rgb.copy()
    if sel.any():
        i = rgb.astype(np.float32)
        b = fondo.astype(np.float32).reshape(1, 1, 3)
        f = (i - (1 - a[..., None]) * b) / np.maximum(a[..., None], 0.05)
        # Mezcla con el color interior cercano para estabilizar valores con alfa muy bajo.
        f_int = _media_local(rgb, alfa >= umbral_alfa, sigma=3.0)
        peso = np.clip(a * 2, 0, 1)[..., None]
        f = peso * f + (1 - peso) * f_int
        salida[sel] = np.clip(f[sel], 0, 255).astype(np.uint8)
    # Los píxeles totalmente transparentes heredan el color vecino del producto: evita
    # bordes oscuros o blancos cuando otras aplicaciones redimensionan el PNG.
    vacio = alfa <= 3
    if vacio.any():
        f_int = _media_local(salida, alfa > 3, sigma=4.0)
        salida[vacio] = np.clip(f_int[vacio], 0, 255).astype(np.uint8)
    return salida


def contraer(alfa: np.ndarray, px: int) -> np.ndarray:
    """Contrae (px > 0) o expande (px < 0) el contorno de la máscara."""
    if px == 0:
        return alfa
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * abs(px) + 1,) * 2)
    return cv2.erode(alfa, k) if px > 0 else cv2.dilate(alfa, k)


def suavizar_borde(alfa: np.ndarray, sigma: float) -> np.ndarray:
    if sigma <= 0:
        return alfa
    borde = cv2.morphologyEx((alfa > 127).astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0
    borde = cv2.dilate(borde.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    suave = cv2.GaussianBlur(alfa, (0, 0), sigma)
    salida = alfa.copy()
    salida[borde] = suave[borde]
    return salida


def aplicar_pinceladas(alfa: np.ndarray, trazos: list[dict], escala: tuple[float, float] = (1.0, 1.0)) -> np.ndarray:
    """Pincel manual. ``trazos``: [{"modo": "conservar"|"eliminar", "radio": px, "puntos": [[x, y], ...]}]

    Las coordenadas están en el espacio de la imagen original y se escalan al tamaño actual.
    """
    salida = alfa.copy()
    sx, sy = escala
    for t in trazos:
        valor = 255 if t.get("modo", "conservar") == "conservar" else 0
        radio = max(1, int(round(float(t.get("radio", 10)) * (sx + sy) / 2)))
        pts = np.array([[p[0] * sx, p[1] * sy] for p in t.get("puntos", [])], dtype=np.int32)
        if len(pts) == 0:
            continue
        if len(pts) == 1:
            cv2.circle(salida, tuple(int(v) for v in pts[0]), radio, valor, -1, lineType=cv2.LINE_AA)
        else:
            cv2.polylines(salida, [pts.reshape(-1, 1, 2)], False, valor, thickness=2 * radio, lineType=cv2.LINE_AA)
    return salida
