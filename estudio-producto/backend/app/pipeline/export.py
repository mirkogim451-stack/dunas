"""Fase 7: exportación y verificación del archivo final.

La cuadrícula de transparencia es sólo un elemento de la interfaz: aquí se escribe
el canal alfa real, nunca un patrón dibujado.
"""
from __future__ import annotations

import hashlib
import io

import numpy as np
from PIL import Image


def _redimensionar(rgba: np.ndarray, ancho: int | None, alto: int | None, margen: int) -> tuple[Image.Image, dict]:
    img = Image.fromarray(rgba, "RGBA")
    w, h = img.size
    info: dict = {"resolucion_origen": [w, h]}
    if ancho or alto:
        lienzo_w, lienzo_h = ancho or round(w * alto / h), alto or round(h * ancho / w)  # type: ignore[operator]
        disp_w, disp_h = max(1, lienzo_w - 2 * margen), max(1, lienzo_h - 2 * margen)
        factor = min(disp_w / w, disp_h / h)  # mantiene la relación de aspecto, nunca recorta
        nw, nh = max(1, round(w * factor)), max(1, round(h * factor))
        if (nw, nh) != (w, h):
            # Redimensionado en alfa premultiplicado para no crear bordes oscuros.
            img = img.convert("RGBa").resize((nw, nh), Image.LANCZOS).convert("RGBA")
        lienzo = Image.new("RGBA", (lienzo_w, lienzo_h), (0, 0, 0, 0))
        lienzo.paste(img, ((lienzo_w - nw) // 2, (lienzo_h - nh) // 2))
        img = lienzo
        info["factor_escala"] = round(factor, 4)
        if factor > 1:
            info["aviso_ampliacion"] = (f"Se amplió {factor:.2f}× desde {w}×{h} px por interpolación Lanczos; "
                                        "no se añade detalle real. Usa la etapa de mejora para superresolución.")
    elif margen:
        lienzo = Image.new("RGBA", (w + 2 * margen, h + 2 * margen), (0, 0, 0, 0))
        lienzo.paste(img, (margen, margen))
        img = lienzo
    return img, info


def exportar(rgba: np.ndarray, formato: str = "png", ancho: int | None = None, alto: int | None = None,
             margen: int = 0, color_fondo: str = "#ffffff", icc: bytes | None = None,
             calidad: int = 95) -> tuple[bytes, dict]:
    formato = formato.lower()
    img, info = _redimensionar(rgba, ancho, alto, margen)
    buf = io.BytesIO()
    extra = {"icc_profile": icc} if icc else {}
    if formato == "png":
        img.save(buf, format="PNG", optimize=True, compress_level=9, **extra)
        mime = "image/png"
    elif formato == "webp":
        img.save(buf, format="WEBP", lossless=True, quality=100, method=6, exact=True, **extra)
        mime = "image/webp"
    elif formato in ("jpg", "jpeg"):
        c = color_fondo.lstrip("#")
        fondo = Image.new("RGB", img.size, tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)))
        fondo.paste(img, mask=img.getchannel("A"))
        fondo.save(buf, format="JPEG", quality=calidad, subsampling=0, optimize=True, **extra)
        mime = "image/jpeg"
        formato = "jpg"
    else:
        raise ValueError("Formato de exportación no admitido (png, webp o jpg).")
    datos = buf.getvalue()
    info.update(verificar(datos, formato))
    info.update({"formato": formato, "mime": mime, "bytes": len(datos), "sha256": hashlib.sha256(datos).hexdigest(),
                 "perfil_icc_conservado": bool(icc)})
    return datos, info


def verificar(datos: bytes, formato: str) -> dict:
    """Reabre el archivo exportado y comprueba transparencia real y producto completo."""
    img = Image.open(io.BytesIO(datos))
    img.load()
    res: dict = {"ancho": img.width, "alto": img.height, "modo": img.mode, "abre_correctamente": True}
    if formato == "jpg":
        res["canal_alfa"] = False
        return res
    if img.mode not in ("RGBA", "LA"):
        res["canal_alfa"] = False
        res["errores"] = ["El archivo no contiene canal alfa."]
        return res
    a = np.asarray(img.getchannel("A"))
    res["canal_alfa"] = True
    opaco = a > 8
    errores: list[str] = []
    if not opaco.any():
        errores.append("La imagen es completamente transparente.")
    else:
        ys, xs = np.where(opaco)
        res["caja_producto"] = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
        exterior = np.ones_like(opaco)
        exterior[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = False
        res["exterior_transparente_%"] = round(float((a[exterior] == 0).mean() * 100), 3) if exterior.any() else 100.0
        bordes = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
        res["producto_toca_borde"] = bool((bordes > 8).any())
        if res["producto_toca_borde"]:
            errores.append("El producto toca el borde del lienzo: podría estar recortado. Añade margen.")
        esquinas = [a[0, 0], a[0, -1], a[-1, 0], a[-1, -1]]
        res["esquinas_transparentes"] = all(int(e) == 0 for e in esquinas)
    res["errores"] = errores
    return res
