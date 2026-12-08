"""Fase 8: retoque generativo OPCIONAL mediante la API de edición de imágenes de OpenAI.

Esta es la ÚNICA parte de la aplicación que envía la imagen a un servicio externo.
Requisitos para que se ejecute:
  1. ``EP_ALLOW_EXTERNAL_SERVICES=true`` en el servidor.
  2. ``OPENAI_API_KEY`` definida en el servidor (nunca se expone al navegador).
  3. El usuario confirma explícitamente en la interfaz (``consentimiento=True``).

Dos modos:
- ``restaurar``: redibuja la foto completa con calidad de estudio (lo que hace ChatGPT).
  Se envía la foto con su fondo, sobre un lienzo con la proporción que admite la API,
  y se recorta de vuelta sin reducir la resolución obtenida.
- ``retoque``: edición libre con instrucciones, opcionalmente limitada a una región.

El resultado es siempre una *propuesta*: se verifica automáticamente (forma, color y
textos por OCR frente al original) y no entra en el historial hasta que el usuario lo acepta.
"""
from __future__ import annotations

import base64
import io
import re

import cv2
import httpx
import numpy as np
from PIL import Image

from ..config import settings

API_URL = "https://api.openai.com/v1/images/edits"
TAMANOS = [(1024, 1024), (1024, 1536), (1536, 1024)]  # tamaños de salida admitidos por la API

INSTRUCCIONES_FIDELIDAD = (
    "Edit only what is requested. Preserve the exact product shape, proportions, perspective, cap position, "
    "glass color, metallic ornaments, chains, gems, reflections, logos, all printed text and numbers (same words, "
    "same spelling, same fonts, same colors) and label placement. Do not redesign the packaging and do not add "
    "or remove any element."
)

PROMPT_RESTAURAR = (
    "Restore this exact product photograph to high-end commercial studio quality. Remove blur, noise, JPEG "
    "compression artifacts and smudges; render every edge, engraving, chain link and gem crisp and clean; render "
    "all printed text sharp and perfectly legible, reproducing the existing words letter by letter with the same "
    "typefaces, weights, sizes, colors and positions. Keep the same camera angle, framing, lighting direction and "
    "realistic glossy reflections. Place the product on a pure white seamless studio background with no props."
)


class ServicioExternoDeshabilitado(PermissionError):
    pass


def estado() -> dict:
    return {
        "habilitado_en_servidor": settings.allow_external_services,
        "clave_configurada": bool(settings.openai_api_key),
        "modelo": settings.openai_image_model,
        "proveedor": "OpenAI Images API (servicio externo)",
    }


def _lienzo(img: np.ndarray, relleno: tuple) -> tuple[np.ndarray, tuple[int, int], tuple[float, float, float, float]]:
    """Coloca la imagen centrada en un lienzo con la proporción del tamaño de salida más parecido.

    Devuelve (lienzo, tamaño API, caja de la imagen en fracciones del lienzo) para recortar después.
    """
    h, w = img.shape[:2]
    tw, th = min(TAMANOS, key=lambda s: abs(np.log((s[0] / s[1]) / (w / h))))
    if w / h > tw / th:
        cw, ch = w, round(w * th / tw)
    else:
        cw, ch = round(h * tw / th), h
    lienzo = np.empty((ch, cw, img.shape[2]), np.uint8)
    lienzo[:] = relleno
    x0, y0 = (cw - w) // 2, (ch - h) // 2
    lienzo[y0:y0 + h, x0:x0 + w] = img
    return lienzo, (tw, th), (x0 / cw, y0 / ch, (x0 + w) / cw, (y0 + h) / ch)


def editar(imagen: np.ndarray, instrucciones: str, mascara: np.ndarray | None, consentimiento: bool,
           modo: str = "retoque", modelo: str | None = None) -> tuple[np.ndarray, dict]:
    """``imagen``: RGB (restaurar) o RGBA (retoque). ``mascara``: 255 = zona editable.

    Devuelve (RGBA propuesto a la resolución obtenida, info).
    """
    if not consentimiento:
        raise ServicioExternoDeshabilitado("Debes confirmar el envío de la imagen a un servicio externo.")
    if not settings.allow_external_services:
        raise ServicioExternoDeshabilitado("Los servicios externos están desactivados en el servidor "
                                           "(EP_ALLOW_EXTERNAL_SERVICES=false).")
    if not settings.openai_api_key:
        raise ServicioExternoDeshabilitado("Falta OPENAI_API_KEY en el servidor.")
    if modo == "retoque" and not instrucciones.strip():
        raise ValueError("Describe el retoque que quieres aplicar.")

    restaurar = modo == "restaurar"
    if restaurar:
        imagen = imagen[..., :3]
        relleno: tuple = (255, 255, 255)
        prompt = PROMPT_RESTAURAR + (f"\nAdditional instructions: {instrucciones.strip()}" if instrucciones.strip() else "")
    else:
        relleno = (0, 0, 0, 0) if imagen.shape[2] == 4 else (255, 255, 255)
        prompt = instrucciones.strip()
    lienzo, (tw, th), caja = _lienzo(imagen, relleno)
    # Se envía al tamaño de salida (mejor aprovechamiento del modelo que una imagen pequeña).
    interp = cv2.INTER_LANCZOS4 if lienzo.shape[1] < tw else cv2.INTER_AREA
    envio = cv2.resize(lienzo, (tw, th), interpolation=interp)

    archivos = [("image[]", ("producto.png", _png(envio), "image/png"))]
    if mascara is not None:
        m_lienzo, _, _ = _lienzo(mascara[..., None], (0,))
        m = cv2.resize(m_lienzo[..., 0], (tw, th), interpolation=cv2.INTER_NEAREST)
        # En la API, las zonas transparentes de la máscara son las que se pueden editar.
        rgba_m = np.zeros((th, tw, 4), np.uint8)
        rgba_m[..., 3] = np.where(m > 127, 0, 255)
        archivos.append(("mask", ("mascara.png", _png(rgba_m), "image/png")))
    modelo = modelo or settings.openai_image_model
    datos = {
        "model": modelo,
        "prompt": f"{prompt}\n\n{INSTRUCCIONES_FIDELIDAD}",
        "size": f"{tw}x{th}",
        "quality": "high",
        "background": "opaque" if restaurar else "transparent",
        "output_format": "png",
        "n": "1",
    }
    if modelo == "gpt-image-1":
        datos["input_fidelity"] = "high"  # conserva rasgos y texto de la imagen de entrada
    r = httpx.post(API_URL, headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                   data=datos, files=archivos, timeout=settings.openai_timeout_s)
    if r.status_code != 200:
        try:
            msg = r.json().get("error", {}).get("message", r.text)
        except ValueError:
            msg = r.text
        raise RuntimeError(f"La API de OpenAI devolvió {r.status_code}: {msg[:300]}")
    cuerpo = r.json()
    img = Image.open(io.BytesIO(base64.b64decode(cuerpo["data"][0]["b64_json"]))).convert("RGBA")
    W, H = img.size
    x0, y0, x1, y1 = caja
    recorte = img.crop((round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H)))
    h, w = imagen.shape[:2]
    info = {"ejecucion": "externa", "proveedor": "OpenAI", "modelo": modelo, "modo": modo,
            "uso": cuerpo.get("usage"), "resolucion_origen": [w, h], "resolucion_final": list(recorte.size),
            "advertencia": "Resultado generativo: el producto se ha redibujado. Revisa forma, textos, logotipos "
                           "y reflejos antes de aceptarlo."}
    return np.asarray(recorte), info


# ------------------------------------------------------------------ verificación
def _ssim(a: np.ndarray, b: np.ndarray) -> float:
    a, b = a.astype(np.float32), b.astype(np.float32)
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    mu_a, mu_b = cv2.GaussianBlur(a, (11, 11), 1.5), cv2.GaussianBlur(b, (11, 11), 1.5)
    va = cv2.GaussianBlur(a * a, (11, 11), 1.5) - mu_a ** 2
    vb = cv2.GaussianBlur(b * b, (11, 11), 1.5) - mu_b ** 2
    cov = cv2.GaussianBlur(a * b, (11, 11), 1.5) - mu_a * mu_b
    m = ((2 * mu_a * mu_b + c1) * (2 * cov + c2)) / ((mu_a ** 2 + mu_b ** 2 + c1) * (va + vb + c2))
    return float(m.mean())


def _normalizar(t: str) -> str:
    return re.sub(r"[^0-9A-Z]", "", t.upper())


def verificar(original: np.ndarray, propuesta: np.ndarray) -> dict:
    """Compara la propuesta con el original: estructura, color y textos (OCR)."""
    from .text_edit import detectar_textos, ocr_disponible

    h, w = original.shape[:2]
    prop = propuesta[..., :3]
    if propuesta.shape[2] == 4:  # aplanar sobre blanco para comparar
        a = propuesta[..., 3:4].astype(np.float32) / 255
        prop = (prop * a + 255 * (1 - a)).astype(np.uint8)
    reducida = cv2.resize(prop, (w, h), interpolation=cv2.INTER_AREA)
    g_o = cv2.GaussianBlur(cv2.cvtColor(original, cv2.COLOR_RGB2GRAY), (0, 0), 1.0)
    g_p = cv2.GaussianBlur(cv2.cvtColor(reducida, cv2.COLOR_RGB2GRAY), (0, 0), 1.0)
    lab_o = cv2.cvtColor(original, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab_p = cv2.cvtColor(reducida, cv2.COLOR_RGB2LAB).astype(np.float32)
    res: dict = {"similitud_estructural": round(_ssim(g_o, g_p), 3),
                 "diferencia_color_media": round(float(np.linalg.norm(lab_o - lab_p, axis=2).mean()), 2)}
    avisos = []
    if res["similitud_estructural"] < 0.75:
        avisos.append("La forma o el encuadre difieren bastante del original.")
    if ocr_disponible():
        try:
            t_o = [t["texto"] for t in detectar_textos(original) if t["confianza"] > 0.6]
            t_p = [t["texto"] for t in detectar_textos(prop) if t["confianza"] > 0.6]
            n_o, n_p = {_normalizar(t) for t in t_o} - {""}, {_normalizar(t) for t in t_p} - {""}
            res.update(textos_original=t_o, textos_propuesta=t_p,
                       textos_perdidos=sorted(n_o - n_p), textos_nuevos=sorted(n_p - n_o))
            if res["textos_perdidos"]:
                avisos.append("Textos del original que no se leen igual en la propuesta: "
                              + ", ".join(res["textos_perdidos"]) + ". Pueden estar cambiados o ser más legibles "
                              "ahora que antes; compruébalo.")
            if res["textos_nuevos"]:
                avisos.append("Textos en la propuesta que no se leían en el original: " + ", ".join(res["textos_nuevos"])
                              + ". Revisa que no se hayan inventado o alterado.")
        except Exception as e:  # noqa: BLE001
            res["ocr_error"] = str(e)
    res["avisos"] = avisos
    return res


def _png(arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="PNG")
    return buf.getvalue()
