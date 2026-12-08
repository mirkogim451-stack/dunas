"""API de procesamiento (FastAPI).

Ejecutar en desarrollo:  uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field

from .config import settings
from .engine import Proyecto, ProyectoNoEncontrado, limpiar_antiguos
from .pipeline import enhance, generative, segmentation, text_edit
from .pipeline.analysis import ImagenInvalida

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def _ciclo_vida(_: FastAPI):
    limpiar_antiguos()  # elimina proyectos temporales caducados
    yield


app = FastAPI(title="Estudio de Producto – API", version="1.0.0", lifespan=_ciclo_vida)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"],
                   expose_headers=["X-Info-Exportacion", "Content-Disposition"])


# ---------------------------------------------------------------- errores
@app.exception_handler(ProyectoNoEncontrado)
async def _no_encontrado(_: Request, __: Exception):
    return JSONResponse(status_code=404, content={"detail": "El proyecto o recurso no existe (o expiró)."})


@app.exception_handler(ImagenInvalida)
@app.exception_handler(ValueError)
async def _invalido(_: Request, exc: Exception):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.exception_handler(generative.ServicioExternoDeshabilitado)
async def _externo(_: Request, exc: Exception):
    return JSONResponse(status_code=403, content={"detail": str(exc)})


@app.exception_handler(segmentation.ModeloNoDisponible)
@app.exception_handler(RuntimeError)
async def _runtime(_: Request, exc: Exception):
    return JSONResponse(status_code=503, content={"detail": str(exc)})


# ---------------------------------------------------------------- modelos
class Punto(BaseModel):
    x: float
    y: float
    conservar: bool = True


class ParamsFondo(BaseModel):
    metodo: Literal["auto", "ia", "color", "sam"] = "auto"
    modelo: str | None = None
    tolerancia: float = Field(12, ge=2, le=60)
    huecos_interiores: bool = False
    refinar_bordes: bool = True
    vidrio: float = Field(0, ge=0, le=1)
    contraer: int = Field(0, ge=-10, le=10)
    suavizado: float = Field(0, ge=0, le=4)
    puntos: list[Punto] | None = None


class Trazo(BaseModel):
    modo: Literal["conservar", "eliminar"]
    radio: float = Field(10, gt=0, le=500)
    puntos: list[tuple[float, float]]


class ParamsPincel(BaseModel):
    trazos: list[Trazo] = Field(min_length=1)


class ParamsMejora(BaseModel):
    modo: Literal["conservador", "equilibrado", "alta_calidad"] = "equilibrado"
    escala: Literal[1, 2, 3, 4] = 1
    metodo_escala: Literal["auto", "realesrgan", "clasico"] = "auto"
    ruido: float | None = Field(None, ge=0, le=1)
    nitidez: float | None = Field(None, ge=0, le=1)
    anclar_color: bool = True
    intensidad_ia: float = Field(1.0, ge=0, le=1)  # 1 = sólo Real-ESRGAN, 0 = sólo Lanczos


class Region(BaseModel):
    x: float = Field(ge=0)
    y: float = Field(ge=0)
    w: float = Field(gt=0)
    h: float = Field(gt=0)


class ParamsTexto(BaseModel):
    region: Region
    texto: str = Field(min_length=1, max_length=200)
    tamano: int | None = Field(None, ge=4, le=2000)
    alineacion: Literal["izquierda", "centro", "derecha"] = "centro"
    color: str | None = Field(None, pattern=r"^#[0-9a-fA-F]{6}$")
    fuente: str | None = None
    dx: int = 0
    dy: int = 0


class ParamsGenerativo(BaseModel):
    modo: Literal["restaurar", "retoque"] = "retoque"
    instrucciones: str = Field("", max_length=2000)
    modelo: str | None = Field(None, pattern=r"^[a-z0-9.\-]{3,60}$")
    region: Region | None = None
    consentimiento: bool = False


class ParamsExportar(BaseModel):
    formato: Literal["png", "webp", "jpg"] = "png"
    ancho: int | None = Field(None, ge=16, le=16000)
    alto: int | None = Field(None, ge=16, le=16000)
    margen: int = Field(0, ge=0, le=2000)
    color_fondo: str = Field("#ffffff", pattern=r"^#[0-9a-fA-F]{6}$")
    calidad: int = Field(95, ge=50, le=100)


def _dump(m: BaseModel) -> dict:
    return m.model_dump(mode="json", exclude_none=True)


# ---------------------------------------------------------------- rutas
@app.get("/api/estado")
def estado_servicios() -> dict:
    """Qué funciones están disponibles en este equipo y dónde se ejecutan."""
    sr = enhance.realesrgan_disponible()
    return {
        "segmentacion": {"modelo_predeterminado": settings.rembg_model, "ejecucion": "local"},
        "superresolucion": {"realesrgan": bool(sr), "ruta": str(sr) if sr else None, "ejecucion": "local"},
        "ocr": {"disponible": text_edit.ocr_disponible(), "motor": "RapidOCR (ONNX)", "ejecucion": "local"},
        "fuentes": list(text_edit.fuentes_disponibles().keys()),
        "generativo": generative.estado(),
        "limites": {"max_upload_mb": settings.max_upload_mb, "max_pixeles": settings.max_pixels},
    }


@app.post("/api/proyectos")
async def crear(archivo: UploadFile = File(...)) -> dict:
    datos = await archivo.read(settings.max_upload_mb * 1024 * 1024 + 1)
    p = await run_in_threadpool(Proyecto.crear, datos, archivo.filename or "imagen")
    return p.resumen()


@app.get("/api/proyectos/{pid}")
def obtener(pid: str) -> dict:
    return Proyecto(pid).resumen()


@app.get("/api/proyectos/{pid}/original")
def original(pid: str):
    p = Proyecto(pid)
    return FileResponse(p.dir / p.meta["archivo_original"], headers={"Cache-Control": "no-store"})


@app.get("/api/proyectos/{pid}/imagen")
def imagen(pid: str, estado: int | None = None):
    return FileResponse(Proyecto(pid).ruta_final(estado), media_type="image/png", headers={"Cache-Control": "no-store"})


@app.post("/api/proyectos/{pid}/fondo")
async def fondo(pid: str, params: ParamsFondo) -> dict:
    p = Proyecto(pid)
    op = await run_in_threadpool(p.quitar_fondo, _dump(params))
    return {"operacion": op, "proyecto": p.resumen()}


@app.post("/api/proyectos/{pid}/mascara")
async def mascara(pid: str, params: ParamsPincel) -> dict:
    p = Proyecto(pid)
    op = await run_in_threadpool(p.pincel, _dump(params))
    return {"operacion": op, "proyecto": p.resumen()}


@app.post("/api/proyectos/{pid}/mejora")
async def mejora(pid: str, params: ParamsMejora) -> dict:
    p = Proyecto(pid)
    op = await run_in_threadpool(p.mejorar, _dump(params))
    return {"operacion": op, "proyecto": p.resumen()}


@app.post("/api/proyectos/{pid}/ocr")
async def ocr(pid: str) -> dict:
    p = Proyecto(pid)
    e = p.estado()
    textos = await run_in_threadpool(text_edit.detectar_textos, e["final"][..., :3])
    sx, sy = e["escala"]
    # Se devuelven en coordenadas de la imagen original, como el resto de la API.
    for t in textos:
        t.update(x=t["x"] / sx, y=t["y"] / sy, w=t["w"] / sx, h=t["h"] / sy)
    return {"textos": textos, "ejecucion": "local"}


@app.post("/api/proyectos/{pid}/texto/vista-previa")
async def texto_previa(pid: str, params: ParamsTexto) -> dict:
    return await run_in_threadpool(Proyecto(pid).vista_previa_texto, _dump(params))


@app.post("/api/proyectos/{pid}/texto")
async def texto(pid: str, params: ParamsTexto) -> dict:
    p = Proyecto(pid)
    op = await run_in_threadpool(p.editar_texto, _dump(params))
    return {"operacion": op, "proyecto": p.resumen()}


@app.post("/api/proyectos/{pid}/generativo")
async def generativo_proponer(pid: str, params: ParamsGenerativo) -> dict:
    return await run_in_threadpool(Proyecto(pid).proponer_generativo, _dump(params))


@app.get("/api/proyectos/{pid}/generativo/{token}")
def generativo_ver(pid: str, token: str):
    ruta = Proyecto(pid).ruta_propuesta(token)
    if not ruta.exists():
        raise ProyectoNoEncontrado(token)
    return FileResponse(ruta, media_type="image/png")


@app.post("/api/proyectos/{pid}/generativo/{token}/{decision}")
def generativo_resolver(pid: str, token: str, decision: Literal["aceptar", "rechazar"]) -> dict:
    p = Proyecto(pid)
    op = p.resolver_propuesta(token, decision == "aceptar")
    return {"operacion": op, "proyecto": p.resumen()}


@app.post("/api/proyectos/{pid}/deshacer")
def deshacer(pid: str) -> dict:
    p = Proyecto(pid)
    p.mover(p.puntero - 1)
    return p.resumen()


@app.post("/api/proyectos/{pid}/rehacer")
def rehacer(pid: str) -> dict:
    p = Proyecto(pid)
    p.mover(p.puntero + 1)
    return p.resumen()


@app.post("/api/proyectos/{pid}/ir/{n}")
def ir(pid: str, n: int) -> dict:
    """Restaurar original = ir a 0. Las operaciones posteriores siguen disponibles para rehacer."""
    p = Proyecto(pid)
    p.mover(n)
    return p.resumen()


@app.get("/api/proyectos/{pid}/informe")
async def informe(pid: str) -> dict:
    return await run_in_threadpool(Proyecto(pid).informe)


@app.get("/api/proyectos/{pid}/diferencias")
async def diferencias(pid: str):
    datos = await run_in_threadpool(Proyecto(pid).diferencias_png)
    return Response(datos, media_type="image/png")


@app.post("/api/proyectos/{pid}/exportar")
async def exportar(pid: str, params: ParamsExportar):
    import base64
    import json

    p = Proyecto(pid)
    datos, info = await run_in_threadpool(p.exportar, _dump(params))
    base = p.meta["nombre"].rsplit(".", 1)[0] or "producto"
    nombre = f"{base}_estudio.{info['formato']}"
    cabecera = base64.b64encode(json.dumps(info, ensure_ascii=False).encode()).decode()
    return Response(datos, media_type=info["mime"], headers={
        "Content-Disposition": f'attachment; filename="{nombre.encode("ascii", "ignore").decode() or "producto.png"}"',
        "X-Info-Exportacion": cabecera})
