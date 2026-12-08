"""Etapa C: mejora de calidad (superresolución, reducción de ruido y nitidez controlada).

Principios:
- La geometría nunca cambia: el escalado es uniforme y se verifica la relación de aspecto.
- Los colores se anclan al original con una corrección de baja frecuencia
  (back-projection), de modo que la superresolución sólo añade detalle fino.
- La nitidez se limita al rango local de cada píxel para no crear halos.
- Se informa siempre del método real utilizado; la interpolación clásica no
  "recupera" detalles: sólo amplía.
"""
from __future__ import annotations

import logging
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from ..config import settings

log = logging.getLogger(__name__)

PRESETS = {
    "conservador": {"ruido": 0.15, "nitidez": 0.25},
    "equilibrado": {"ruido": 0.3, "nitidez": 0.45},
    "alta_calidad": {"ruido": 0.4, "nitidez": 0.6},
}


@dataclass
class ResultadoMejora:
    rgb: np.ndarray
    info: dict


def realesrgan_disponible() -> Path | None:
    if settings.realesrgan_bin and Path(settings.realesrgan_bin).exists():
        return Path(settings.realesrgan_bin)
    encontrado = shutil.which("realesrgan-ncnn-vulkan")
    return Path(encontrado) if encontrado else None


def _realesrgan(rgb: np.ndarray, binario: Path) -> np.ndarray:
    """Ejecuta Real-ESRGAN (ncnn-vulkan) x4. Funciona en GPU NVIDIA/AMD/Intel con Vulkan."""
    with tempfile.TemporaryDirectory(prefix="ep_sr_") as tmp:
        ent, sal = Path(tmp) / "in.png", Path(tmp) / "out.png"
        cv2.imwrite(str(ent), cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
        modelos = binario.parent / "models"
        cmd = [str(binario), "-i", str(ent), "-o", str(sal), "-n", settings.realesrgan_model, "-s", "4"]
        if modelos.exists():
            cmd += ["-m", str(modelos)]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=900, cwd=binario.parent)
        if proc.returncode != 0 or not sal.exists():
            raise RuntimeError(f"Real-ESRGAN falló: {proc.stderr.strip()[-400:]}")
        out = cv2.imread(str(sal), cv2.IMREAD_COLOR)
        return cv2.cvtColor(out, cv2.COLOR_BGR2RGB)


def _anclar_color(original: np.ndarray, ampliada: np.ndarray, sigma: float = 2.0) -> np.ndarray:
    """Corrige la baja frecuencia de la ampliación para que coincida con el original."""
    h, w = original.shape[:2]
    H, W = ampliada.shape[:2]
    reducida = cv2.resize(ampliada.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
    dif = cv2.GaussianBlur(original.astype(np.float32) - reducida, (0, 0), sigma)
    correccion = cv2.resize(dif, (W, H), interpolation=cv2.INTER_CUBIC)
    return np.clip(ampliada.astype(np.float32) + correccion, 0, 255).astype(np.uint8)


def reducir_ruido(rgb: np.ndarray, intensidad: float) -> np.ndarray:
    if intensidad <= 0:
        return rgb
    h = 2 + 8 * intensidad
    return cv2.fastNlMeansDenoisingColored(rgb, None, h, h, 5, 15)


def enfocar(rgb: np.ndarray, intensidad: float, umbral: float = 2.0) -> np.ndarray:
    """Máscara de enfoque con umbral y limitador de sobreoscilación (sin halos)."""
    if intensidad <= 0:
        return rgb
    f = rgb.astype(np.float32)
    sigma = 1.0
    detalle = f - cv2.GaussianBlur(f, (0, 0), sigma)
    detalle[np.abs(detalle) < umbral] = 0
    res = f + intensidad * 1.5 * detalle
    k = np.ones((3, 3), np.uint8)
    res = np.clip(res, cv2.erode(rgb, k).astype(np.float32), cv2.dilate(rgb, k).astype(np.float32))
    return res.astype(np.uint8)


def mejorar(rgb: np.ndarray, modo: str = "equilibrado", escala: int = 1, metodo_escala: str = "auto",
            ruido: float | None = None, nitidez: float | None = None, anclar_color: bool = True,
            intensidad_ia: float = 1.0) -> ResultadoMejora:
    if modo not in PRESETS:
        raise ValueError(f"Modo desconocido: {modo}")
    if escala not in (1, 2, 3, 4):
        raise ValueError("La escala debe ser 1, 2, 3 o 4.")
    p = PRESETS[modo]
    ruido = p["ruido"] if ruido is None else float(ruido)
    nitidez = p["nitidez"] if nitidez is None else float(nitidez)
    h, w = rgb.shape[:2]
    info: dict = {"modo": modo, "resolucion_origen": [w, h], "escala": escala, "reduccion_ruido": ruido,
                  "nitidez": nitidez, "ejecucion": "local", "avisos": []}

    base = reducir_ruido(rgb, ruido)
    if escala > 1:
        binario = realesrgan_disponible() if metodo_escala in ("auto", "realesrgan") else None
        if metodo_escala == "realesrgan" and binario is None:
            raise RuntimeError("Real-ESRGAN no está instalado. Consulta el README (sección Modelos).")
        if binario is not None:
            x4 = _realesrgan(base, binario)
            salida = x4 if escala == 4 else cv2.resize(x4, (w * escala, h * escala), interpolation=cv2.INTER_AREA)
            intensidad_ia = float(np.clip(intensidad_ia, 0.0, 1.0))
            if intensidad_ia < 1.0:
                # Mezcla con la interpolación clásica: menos textura inventada, más fidelidad.
                lanczos = cv2.resize(base, (w * escala, h * escala), interpolation=cv2.INTER_LANCZOS4)
                salida = cv2.addWeighted(salida, intensidad_ia, lanczos, 1.0 - intensidad_ia, 0)
            info["intensidad_ia"] = intensidad_ia
            info["metodo_escala"] = (f"Real-ESRGAN ({settings.realesrgan_model}, ncnn-vulkan)"
                                     + (f" al {round(intensidad_ia * 100)}% + Lanczos" if intensidad_ia < 1.0 else ""))
            info["avisos"].append("La superresolución por IA sintetiza textura plausible; no recupera "
                                  "información que no existía en la fotografía original.")
        else:
            salida = cv2.resize(base, (w * escala, h * escala), interpolation=cv2.INTER_LANCZOS4)
            info["metodo_escala"] = "Interpolación Lanczos (clásica, sin IA)"
            info["avisos"].append("Real-ESRGAN no está disponible: se amplió por interpolación. "
                                  "No se añaden detalles nuevos.")
        if anclar_color:
            salida = _anclar_color(base, salida)
    else:
        salida = base
        info["metodo_escala"] = "sin ampliación"
    salida = enfocar(salida, nitidez)

    H, W = salida.shape[:2]
    if abs(W / H - w / h) > 1e-3:
        raise RuntimeError("La mejora alteró la relación de aspecto; se cancela la operación.")
    reducida = cv2.resize(salida, (w, h), interpolation=cv2.INTER_AREA)
    info["resolucion_final"] = [W, H]
    info["psnr_vs_original_db"] = round(float(cv2.PSNR(rgb, reducida)), 2)
    lab_o = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab_r = cv2.cvtColor(reducida, cv2.COLOR_RGB2LAB).astype(np.float32)
    info["desviacion_color_media_lab"] = round(float(np.mean(np.linalg.norm(lab_o - lab_r, axis=2))), 2)
    return ResultadoMejora(salida, info)
