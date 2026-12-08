"""Informe de calidad: mide las diferencias entre el original y el resultado.

Las métricas son objetivas; el informe nunca declara una edición "perfecta":
sólo indica qué comprobaciones pasaron y cuáles no.
"""
from __future__ import annotations

import cv2
import numpy as np

from .segmentation import distancia_al_fondo


def indice_halo(rgb: np.ndarray, alfa: np.ndarray, fondo: np.ndarray) -> float:
    """% de píxeles del contorno cuyo color se parece al fondo mucho más que el interior vecino."""
    opaco = (alfa > 127).astype(np.uint8)
    if opaco.sum() == 0:
        return 0.0
    k = np.ones((5, 5), np.uint8)
    contorno = (opaco > 0) & (cv2.erode(opaco, k) == 0)
    interior = cv2.erode(opaco, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    num = cv2.GaussianBlur(rgb.astype(np.float32) * interior[..., None], (0, 0), 4)
    den = cv2.GaussianBlur(interior.astype(np.float32), (0, 0), 4)[..., None]
    media_int = np.clip(num / np.maximum(den, 1e-4), 0, 255).astype(np.uint8)
    d_borde = distancia_al_fondo(rgb, fondo)
    d_int = distancia_al_fondo(media_int, fondo)
    valido = contorno & (d_int > 30) & (den[..., 0] > 0.05)
    if valido.sum() == 0:
        return 0.0
    halo = valido & (d_borde < 0.35 * d_int)
    return round(float(halo.sum() / valido.sum() * 100), 3)


def mapa_diferencias(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Mapa de calor (RGB) de |a − b| tras llevar ``b`` al tamaño de ``a``."""
    if a.shape[:2] != b.shape[:2]:
        b = cv2.resize(b, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_AREA)
    d = np.abs(a.astype(np.int16) - b.astype(np.int16)).max(axis=2).astype(np.uint8)
    return cv2.cvtColor(cv2.applyColorMap(np.clip(d * 4, 0, 255).astype(np.uint8), cv2.COLORMAP_INFERNO),
                        cv2.COLOR_BGR2RGB)


def informe(original_rgba: np.ndarray, rgb_base: np.ndarray, rgb: np.ndarray, alfa: np.ndarray,
            fondo: np.ndarray | None, original_intacto: bool, operaciones: list[dict]) -> dict:
    h0, w0 = original_rgba.shape[:2]
    h, w = alfa.shape
    comprobaciones: list[dict] = []

    def chk(nombre: str, ok: bool, detalle: str) -> None:
        comprobaciones.append({"comprobacion": nombre, "ok": bool(ok), "detalle": detalle})

    chk("Original intacto", original_intacto, "Hash SHA-256 del archivo original sin cambios." if original_intacto
        else "El archivo original almacenado no coincide con el hash inicial.")
    sx, sy = w / w0, h / h0
    chk("Proporciones conservadas", abs(sx - sy) < 0.002,
        f"Escala horizontal {sx:.4f}, vertical {sy:.4f} (origen {w0}×{h0}, resultado {w}×{h}).")

    orig_rgb = original_rgba[..., :3]
    reducida = cv2.resize(rgb_base, (w0, h0), interpolation=cv2.INTER_AREA) if (w, h) != (w0, h0) else rgb_base
    a_red = cv2.resize(alfa, (w0, h0), interpolation=cv2.INTER_AREA) if (w, h) != (w0, h0) else alfa
    zona = (a_red > 200) & (original_rgba[..., 3] > 200)
    lab_o = cv2.cvtColor(orig_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab_r = cv2.cvtColor(reducida, cv2.COLOR_RGB2LAB).astype(np.float32)
    de = np.linalg.norm(lab_o - lab_r, axis=2)
    de_medio = float(de[zona].mean()) if zona.any() else 0.0
    chk("Color fiel al original", de_medio < 6.0, f"Diferencia media de color en el producto: {de_medio:.2f} (Lab, "
        "valores < 3 son prácticamente imperceptibles).")

    hay_fondo = fondo is not None
    datos: dict = {"resolucion_origen": [w0, h0], "resolucion_resultado": [w, h], "diferencia_color_media": round(de_medio, 3)}
    if hay_fondo:
        transparente = float((alfa == 0).mean() * 100)
        semi = float(((alfa > 0) & (alfa < 255)).mean() * 100)
        datos.update({"transparente_%": round(transparente, 2), "semitransparente_%": round(semi, 2)})
        chk("Canal alfa válido", transparente > 0.5, f"{transparente:.2f}% de píxeles totalmente transparentes, "
            f"{semi:.2f}% semitransparentes.")
        bordes = np.concatenate([alfa[0], alfa[-1], alfa[:, 0], alfa[:, -1]])
        toca = float((bordes > 8).mean() * 100)
        chk("Producto completo (no toca el borde)", toca < 0.5, f"{toca:.2f}% del borde del lienzo tiene opacidad. "
            "Si el producto ya estaba cortado en la foto original, esto no se puede corregir.")
        halo = indice_halo(rgb, alfa, fondo)
        datos["indice_halo_%"] = halo
        chk("Sin halos visibles", halo < 3.0, f"{halo:.2f}% de los píxeles del contorno conservan el color del fondo.")
        partes = cv2.connectedComponents((alfa > 127).astype(np.uint8))[0] - 1
        datos["piezas_separadas"] = int(partes)

    for op in operaciones:
        if op["tipo"] == "texto" and "cambios_fuera_region" in op.get("info", {}):
            fuera = op["info"]["cambios_fuera_region"]
            chk(f"Texto «{op['parametros'].get('texto')}»: sólo cambia la región", fuera == 0,
                f"{fuera} píxeles modificados fuera de la región seleccionada.")
        if op["tipo"] == "mejora":
            i = op.get("info", {})
            chk("Mejora sin desviación de color", i.get("desviacion_color_media_lab", 0) < 4,
                f"Método: {i.get('metodo_escala')}. Desviación Lab media {i.get('desviacion_color_media_lab')}, "
                f"PSNR {i.get('psnr_vs_original_db')} dB.")
        if op["tipo"] == "generativo":
            chk("Sin edición generativa", False, "Se aceptó un retoque generativo externo: revisa textos y logotipos "
                "manualmente; la fidelidad no está garantizada.")

    return {"comprobaciones": comprobaciones, "metricas": datos,
            "todas_superadas": all(c["ok"] for c in comprobaciones),
            "nota": "Las comprobaciones automáticas no sustituyen la revisión visual del producto."}
