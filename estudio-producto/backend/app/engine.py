"""Proyectos, historial de operaciones y aplicación de la canalización.

Cada proyecto guarda el archivo original sin tocar (con su hash) y una lista de
operaciones. Cada operación produce un estado nuevo guardado en PNG sin pérdida:
  - ``base``: la "fotografía" (RGB) con el fondo original detrás del producto,
  - ``final``: el RGBA con transparencia real y bordes descontaminados.
Deshacer/rehacer sólo mueve un puntero; nunca se recalcula ni se pierde el original.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import shutil
import threading
import time
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from .config import settings
from .pipeline import analysis, enhance, export, generative, matting, quality, segmentation, text_edit

_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


class ProyectoNoEncontrado(KeyError):
    pass


def _lock(pid: str) -> threading.Lock:
    with _locks_guard:
        return _locks.setdefault(pid, threading.Lock())


def _guardar_png(ruta: Path, arr: np.ndarray) -> None:
    Image.fromarray(arr).save(ruta, format="PNG", compress_level=1)


def _leer_png(ruta: Path) -> np.ndarray:
    with Image.open(ruta) as im:
        return np.asarray(im.copy())


def limpiar_antiguos() -> int:
    """Elimina proyectos cuyo último uso supera ``project_ttl_hours``."""
    limite = time.time() - settings.project_ttl_hours * 3600
    n = 0
    for d in settings.data_dir.iterdir():
        meta = d / "meta.json"
        if d.is_dir() and meta.exists() and meta.stat().st_mtime < limite:
            shutil.rmtree(d, ignore_errors=True)
            n += 1
    return n


class Proyecto:
    def __init__(self, pid: str):
        if not pid.isalnum():
            raise ProyectoNoEncontrado(pid)
        self.id = pid
        self.dir = settings.data_dir / pid
        if not (self.dir / "meta.json").exists():
            raise ProyectoNoEncontrado(pid)
        self.meta = json.loads((self.dir / "meta.json").read_text("utf-8"))

    # ------------------------------------------------------------ creación
    @classmethod
    def crear(cls, datos: bytes, nombre: str) -> "Proyecto":
        img, formato, orientacion, icc = analysis.validar_y_cargar(datos)
        info = analysis.analizar(img, formato, orientacion, icc, datos)
        pid = uuid.uuid4().hex[:16]
        d = settings.data_dir / pid
        d.mkdir(parents=True)
        ext = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}[formato]
        original = d / f"original.{ext}"
        original.write_bytes(datos)
        original.chmod(0o444)  # copia inalterada, sólo lectura
        if icc:
            (d / "perfil.icc").write_bytes(icc)
        arr = np.asarray(img)
        _guardar_png(d / "estado_0_base.png", np.ascontiguousarray(arr[..., :3]))
        _guardar_png(d / "estado_0_final.png", arr)
        meta = {"id": pid, "nombre": Path(nombre).name[:120], "creado": time.time(), "archivo_original": original.name,
                "analisis": info.to_dict(), "operaciones": [], "puntero": 0,
                "estados": [{"fondo": None, "escala": [1.0, 1.0], "tamano": [img.width, img.height]}]}
        (d / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), "utf-8")
        return cls(pid)

    def _guardar_meta(self) -> None:
        (self.dir / "meta.json").write_text(json.dumps(self.meta, ensure_ascii=False, indent=1), "utf-8")

    # ------------------------------------------------------------ estados
    @property
    def puntero(self) -> int:
        return self.meta["puntero"]

    def estado(self, n: int | None = None) -> dict:
        n = self.puntero if n is None else n
        e = self.meta["estados"][n]
        fondo = np.array(e["fondo"], dtype=np.float32) if e["fondo"] is not None else None
        final = _leer_png(self.dir / f"estado_{n}_final.png")
        return {"base": _leer_png(self.dir / f"estado_{n}_base.png"), "alfa": final[..., 3].copy(),
                "final": final, "fondo": fondo, "escala": tuple(e["escala"]), "n": n}

    def ruta_final(self, n: int | None = None) -> Path:
        return self.dir / f"estado_{self.puntero if n is None else n}_final.png"

    def original_rgba(self) -> np.ndarray:
        return _leer_png(self.dir / "estado_0_final.png")

    def original_intacto(self) -> bool:
        datos = (self.dir / self.meta["archivo_original"]).read_bytes()
        return hashlib.sha256(datos).hexdigest() == self.meta["analisis"]["sha256"]

    def icc(self) -> bytes | None:
        p = self.dir / "perfil.icc"
        return p.read_bytes() if p.exists() else None

    def _nuevo_estado(self, tipo: str, parametros: dict, info: dict, base: np.ndarray, alfa: np.ndarray,
                      fondo: np.ndarray | None, escala: tuple[float, float]) -> dict:
        # Una operación nueva descarta el "futuro" que se hubiera deshecho.
        for k in range(self.puntero + 1, len(self.meta["estados"])):
            for suf in ("base", "final"):
                (self.dir / f"estado_{k}_{suf}.png").unlink(missing_ok=True)
        self.meta["operaciones"] = self.meta["operaciones"][: self.puntero]
        self.meta["estados"] = self.meta["estados"][: self.puntero + 1]

        rgb = matting.descontaminar(base, alfa, fondo) if fondo is not None else base
        final = np.dstack([rgb, alfa]).astype(np.uint8)
        n = self.puntero + 1
        _guardar_png(self.dir / f"estado_{n}_base.png", np.ascontiguousarray(base))
        _guardar_png(self.dir / f"estado_{n}_final.png", final)
        op = {"tipo": tipo, "parametros": parametros, "info": info, "fecha": time.time()}
        self.meta["operaciones"].append(op)
        self.meta["estados"].append({"fondo": None if fondo is None else [float(c) for c in fondo],
                                     "escala": list(escala), "tamano": [int(alfa.shape[1]), int(alfa.shape[0])]})
        self.meta["puntero"] = n
        self._guardar_meta()
        return op

    # ------------------------------------------------------------ operaciones
    def quitar_fondo(self, p: dict) -> dict:
        with _lock(self.id):
            e = self.estado()
            alfa_previo = self.original_rgba()[..., 3]
            if alfa_previo.shape != e["alfa"].shape:
                alfa_previo = cv2.resize(alfa_previo, e["alfa"].shape[::-1], interpolation=cv2.INTER_LINEAR)
            img = Image.fromarray(np.dstack([e["base"], alfa_previo]), "RGBA")
            sx, sy = e["escala"]
            puntos = [{**pt, "x": pt["x"] * sx, "y": pt["y"] * sy} for pt in p.get("puntos") or []]
            alfa, info = segmentation.segmentar(img, p.get("metodo", "auto"), float(p.get("tolerancia", 12)),
                                                bool(p.get("huecos_interiores", False)), p.get("modelo"), puntos)
            fondo = np.array(info["color_fondo"], dtype=np.float32)
            if p.get("refinar_bordes", True):
                alfa = matting.refinar_bordes(e["base"], alfa, fondo)
            alfa = matting.transparencia_vidrio(e["base"], alfa, fondo, float(p.get("vidrio", 0)))
            alfa = matting.contraer(alfa, int(p.get("contraer", 0)))
            alfa = matting.suavizar_borde(alfa, float(p.get("suavizado", 0)))
            info["indice_halo_%"] = quality.indice_halo(matting.descontaminar(e["base"], alfa, fondo), alfa, fondo)
            return self._nuevo_estado("fondo", p, info, e["base"], alfa, fondo, e["escala"])

    def pincel(self, p: dict) -> dict:
        with _lock(self.id):
            e = self.estado()
            fondo = e["fondo"] if e["fondo"] is not None else analysis.estimar_fondo(e["base"])[0]
            alfa = matting.aplicar_pinceladas(e["alfa"], p.get("trazos", []), e["escala"])
            info = {"trazos": len(p.get("trazos", [])), "ejecucion": "local",
                    "pixeles_cambiados": int((alfa != e["alfa"]).sum())}
            return self._nuevo_estado("mascara", p, info, e["base"], alfa, fondo, e["escala"])

    def mejorar(self, p: dict) -> dict:
        with _lock(self.id):
            e = self.estado()
            r = enhance.mejorar(e["base"], p.get("modo", "equilibrado"), int(p.get("escala", 1)),
                                p.get("metodo_escala", "auto"), p.get("ruido"), p.get("nitidez"),
                                bool(p.get("anclar_color", True)), float(p.get("intensidad_ia", 1.0)))
            if int(p.get("escala", 1)) > 1 and e["escala"][0] > 1.001:
                r.info["avisos"].append(f"La imagen ya estaba ampliada ×{e['escala'][0]:g} respecto al original. "
                                        "Encadenar ampliaciones no añade detalle y acumula nitidez y suavizado: "
                                        "es mejor deshacer y aplicar una sola ampliación.")
            H, W = r.rgb.shape[:2]
            alfa = e["alfa"]
            if alfa.shape != (H, W):
                alfa = cv2.resize(alfa, (W, H), interpolation=cv2.INTER_CUBIC)
            f = W / e["alfa"].shape[1]
            escala = (e["escala"][0] * f, e["escala"][1] * f)
            return self._nuevo_estado("mejora", p, r.info, r.rgb, alfa, e["fondo"], escala)

    def _aplicar_texto(self, e: dict, p: dict) -> tuple[np.ndarray, dict]:
        nuevo, info = text_edit.reemplazar_texto(
            e["base"], p["region"], p["texto"], p.get("tamano"), p.get("alineacion", "centro"), p.get("color"),
            p.get("fuente"), int(p.get("dx", 0)), int(p.get("dy", 0)), e["escala"])
        x, y, w, h = info["region_px"]
        cambio = np.any(nuevo != e["base"], axis=2)
        cambio[y:y + h, x:x + w] = False
        info["cambios_fuera_region"] = int(cambio.sum())
        return nuevo, info

    def vista_previa_texto(self, p: dict) -> dict:
        e = self.estado()
        nuevo, info = self._aplicar_texto(e, p)
        x, y, w, h = info["region_px"]
        m = max(16, int(0.5 * max(w, h)))
        H, W = nuevo.shape[:2]
        x0, y0, x1, y1 = max(0, x - m), max(0, y - m), min(W, x + w + m), min(H, y + h + m)
        alfa = e["alfa"][y0:y1, x0:x1]

        def url(rgb: np.ndarray) -> str:
            buf = io.BytesIO()
            Image.fromarray(np.dstack([rgb[y0:y1, x0:x1], alfa])).save(buf, "PNG")
            return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

        return {"antes": url(e["final"][..., :3]), "despues": url(nuevo), "info": info}

    def editar_texto(self, p: dict) -> dict:
        with _lock(self.id):
            e = self.estado()
            nuevo, info = self._aplicar_texto(e, p)
            return self._nuevo_estado("texto", p, info, nuevo, e["alfa"], e["fondo"], e["escala"])

    def proponer_generativo(self, p: dict) -> dict:
        e = self.estado()
        modo = p.get("modo", "retoque")
        mascara = None
        if p.get("region") and modo == "retoque":
            sx, sy = e["escala"]
            r = p["region"]
            mascara = np.zeros(e["alfa"].shape, np.uint8)
            mascara[int(r["y"] * sy):int((r["y"] + r["h"]) * sy), int(r["x"] * sx):int((r["x"] + r["w"]) * sx)] = 255
        # Restaurar trabaja sobre la fotografía con su fondo (como en ChatGPT); el retoque, sobre el RGBA actual.
        entrada = e["base"] if modo == "restaurar" else e["final"]
        rgba, info = generative.editar(entrada, p.get("instrucciones", ""), mascara, bool(p.get("consentimiento")),
                                       modo, p.get("modelo"))
        info["verificacion"] = generative.verificar(self.original_rgba()[..., :3], rgba)
        token = uuid.uuid4().hex[:12]
        _guardar_png(self.dir / f"propuesta_{token}.png", rgba)
        (self.dir / f"propuesta_{token}.json").write_text(json.dumps({"parametros": {k: v for k, v in p.items()
                                                          if k != "consentimiento"}, "info": info}), "utf-8")
        return {"token": token, "info": info}

    def ruta_propuesta(self, token: str) -> Path:
        if not token.isalnum():
            raise ProyectoNoEncontrado(token)
        return self.dir / f"propuesta_{token}.png"

    def resolver_propuesta(self, token: str, aceptar: bool) -> dict | None:
        with _lock(self.id):
            ruta = self.ruta_propuesta(token)
            if not ruta.exists():
                raise ProyectoNoEncontrado(token)
            datos = json.loads(ruta.with_suffix(".json").read_text("utf-8"))
            op = None
            if aceptar:
                rgba = _leer_png(ruta)
                h0, w0 = self.original_rgba().shape[:2]
                escala = (rgba.shape[1] / w0, rgba.shape[0] / h0)  # la propuesta trae su propia resolución
                alfa = rgba[..., 3].copy()
                if (alfa == 255).all():
                    # Restauración opaca sobre fondo blanco: queda como nueva fotografía; el fondo se quita después.
                    op = self._nuevo_estado("generativo", datos["parametros"], datos["info"], rgba[..., :3].copy(),
                                            alfa, None, escala)
                else:
                    blanco = np.array([255, 255, 255], np.float32)
                    a = alfa[..., None].astype(np.float32) / 255
                    base = (rgba[..., :3] * a + blanco * (1 - a)).astype(np.uint8)
                    op = self._nuevo_estado("generativo", datos["parametros"], datos["info"], base, alfa, blanco, escala)
            ruta.unlink(missing_ok=True)
            ruta.with_suffix(".json").unlink(missing_ok=True)
            return op

    # ------------------------------------------------------------ historial
    def mover(self, destino: int) -> None:
        with _lock(self.id):
            if not 0 <= destino < len(self.meta["estados"]):
                raise ValueError("No hay más pasos en esa dirección.")
            self.meta["puntero"] = destino
            self._guardar_meta()

    # ------------------------------------------------------------ salida
    def exportar(self, p: dict) -> tuple[bytes, dict]:
        e = self.estado()
        return export.exportar(e["final"], p.get("formato", "png"), p.get("ancho"), p.get("alto"),
                               int(p.get("margen", 0)), p.get("color_fondo", "#ffffff"), self.icc(),
                               int(p.get("calidad", 95)))

    def informe(self) -> dict:
        e = self.estado()
        ops = self.meta["operaciones"][: self.puntero]
        return quality.informe(self.original_rgba(), e["base"], e["final"][..., :3], e["alfa"], e["fondo"],
                               self.original_intacto(), ops)

    def diferencias_png(self) -> bytes:
        e = self.estado()
        mapa = quality.mapa_diferencias(self.original_rgba()[..., :3], e["final"][..., :3])
        buf = io.BytesIO()
        Image.fromarray(mapa).save(buf, "PNG")
        return buf.getvalue()

    def resumen(self) -> dict:
        e = self.meta["estados"][self.puntero]
        return {"id": self.id, "nombre": self.meta["nombre"], "analisis": self.meta["analisis"],
                "puntero": self.puntero, "total_estados": len(self.meta["estados"]),
                "operaciones": self.meta["operaciones"], "tamano_actual": e["tamano"], "escala": e["escala"],
                "tiene_fondo_eliminado": e["fondo"] is not None, "version": f"{self.puntero}-{len(self.meta['estados'])}"}
