"""Flujo completo a través de la API: cargar, quitar fondo, editar texto, deshacer y exportar."""
from __future__ import annotations

import base64
import io
import json

import numpy as np
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from tests.conftest import png_bytes
from tests.sinteticas import frasco

cliente = TestClient(app)


def _subir(img=None):
    ref = frasco()
    datos = png_bytes(img or ref.imagen)
    r = cliente.post("/api/proyectos", files={"archivo": ("perfume.png", datos, "image/png")})
    assert r.status_code == 200, r.text
    return r.json(), ref, datos


def test_flujo_completo():
    p, ref, datos = _subir()
    pid = p["id"]
    assert p["analisis"]["ancho"] == 600 and p["puntero"] == 0

    r = cliente.post(f"/api/proyectos/{pid}/fondo", json={"metodo": "color"})
    assert r.status_code == 200, r.text
    assert r.json()["operacion"]["info"]["ejecucion"] == "local"

    x, y, w, h = ref.etiqueta
    region = {"x": x, "y": y, "w": w, "h": h}
    previa = cliente.post(f"/api/proyectos/{pid}/texto/vista-previa", json={"region": region, "texto": "105ML"})
    assert previa.status_code == 200 and previa.json()["despues"].startswith("data:image/png")
    assert cliente.get(f"/api/proyectos/{pid}").json()["puntero"] == 1  # la vista previa no aplica nada

    r = cliente.post(f"/api/proyectos/{pid}/texto", json={"region": region, "texto": "105ML"})
    assert r.status_code == 200
    assert r.json()["operacion"]["info"]["cambios_fuera_region"] == 0

    inf = cliente.get(f"/api/proyectos/{pid}/informe").json()
    fallidas = [c for c in inf["comprobaciones"] if not c["ok"]]
    assert not fallidas, fallidas

    # Deshacer / rehacer / restaurar original
    assert cliente.post(f"/api/proyectos/{pid}/deshacer").json()["puntero"] == 1
    assert cliente.post(f"/api/proyectos/{pid}/rehacer").json()["puntero"] == 2
    assert cliente.post(f"/api/proyectos/{pid}/ir/0").json()["puntero"] == 0
    assert cliente.post(f"/api/proyectos/{pid}/rehacer").status_code == 200
    assert cliente.post(f"/api/proyectos/{pid}/ir/2").json()["puntero"] == 2

    r = cliente.post(f"/api/proyectos/{pid}/exportar", json={"formato": "png", "margen": 20})
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    info = json.loads(base64.b64decode(r.headers["X-Info-Exportacion"]))
    assert info["canal_alfa"] and not info["errores"]
    img = Image.open(io.BytesIO(r.content))
    assert img.mode == "RGBA" and img.size == (640, 840)

    # El original sigue intacto y se puede descargar idéntico.
    assert cliente.get(f"/api/proyectos/{pid}/original").content == datos


def test_nueva_operacion_tras_deshacer_descarta_futuro():
    p, ref, _ = _subir()
    pid = p["id"]
    cliente.post(f"/api/proyectos/{pid}/fondo", json={"metodo": "color"})
    cliente.post(f"/api/proyectos/{pid}/mejora", json={"modo": "conservador", "escala": 2})
    assert cliente.get(f"/api/proyectos/{pid}").json()["tamano_actual"] == [1200, 1600]
    cliente.post(f"/api/proyectos/{pid}/deshacer")
    r = cliente.post(f"/api/proyectos/{pid}/mascara",
                     json={"trazos": [{"modo": "eliminar", "radio": 10, "puntos": [[300, 180]]}]}).json()
    assert r["proyecto"]["total_estados"] == 3 and r["proyecto"]["puntero"] == 2
    final = np.asarray(Image.open(io.BytesIO(cliente.get(f"/api/proyectos/{pid}/imagen").content)))
    assert final[180, 300, 3] == 0


def test_texto_tras_ampliar_usa_coordenadas_originales():
    p, ref, _ = _subir()
    pid = p["id"]
    cliente.post(f"/api/proyectos/{pid}/mejora", json={"modo": "conservador", "escala": 2})
    x, y, w, h = ref.etiqueta
    r = cliente.post(f"/api/proyectos/{pid}/texto", json={"region": {"x": x, "y": y, "w": w, "h": h}, "texto": "105ML"})
    info = r.json()["operacion"]["info"]
    assert info["region_px"] == [2 * x, 2 * y, 2 * w, 2 * h]
    assert info["cambios_fuera_region"] == 0


def test_generativo_bloqueado_sin_consentimiento_ni_configuracion():
    p, _, _ = _subir()
    r = cliente.post(f"/api/proyectos/{p['id']}/generativo", json={"instrucciones": "mejorar brillo"})
    assert r.status_code == 403 and "confirmar" in r.json()["detail"]
    r = cliente.post(f"/api/proyectos/{p['id']}/generativo", json={"instrucciones": "mejorar brillo",
                                                                    "consentimiento": True})
    assert r.status_code == 403 and "desactivados" in r.json()["detail"]


def test_errores_claros():
    r = cliente.post("/api/proyectos", files={"archivo": ("x.png", b"no", "image/png")})
    assert r.status_code == 422 and "No se pudo leer" in r.json()["detail"]
    assert cliente.get("/api/proyectos/noexiste").status_code == 404
    assert cliente.get("/api/proyectos/..%2F..%2Fetc").status_code == 404
    p, _, _ = _subir()
    assert cliente.post(f"/api/proyectos/{p['id']}/deshacer").status_code == 422


def test_estado_servicios_no_expone_claves():
    r = cliente.get("/api/estado").json()
    assert "openai_api_key" not in json.dumps(r).lower()
    assert r["generativo"]["proveedor"].startswith("OpenAI")


def test_restauracion_generativa_conserva_resolucion_y_verifica(monkeypatch):
    """API de OpenAI simulada: devuelve el lienzo enviado ampliado. Se comprueba el recorte, que la
    resolución obtenida NO se reduce al tamaño original y que la propuesta sólo se aplica al aceptarla."""
    import httpx as _httpx

    from app.config import settings
    from app.pipeline import generative

    monkeypatch.setattr(settings, "allow_external_services", True)
    monkeypatch.setattr(settings, "openai_api_key", "sk-prueba")
    enviado = {}

    def falso_post(url, headers, data, files, timeout):
        enviado.update(data=data)
        img = Image.open(io.BytesIO(files[0][1][1])).convert("RGBA")
        buf = io.BytesIO()
        img.save(buf, "PNG")
        return _httpx.Response(200, json={"data": [{"b64_json": base64.b64encode(buf.getvalue()).decode()}],
                                          "usage": {"total_tokens": 1}})

    monkeypatch.setattr(generative.httpx, "post", falso_post)
    ref = frasco(tam=(375, 500))
    p, _, _ = _subir(ref.imagen)
    r = cliente.post(f"/api/proyectos/{p['id']}/generativo", json={"modo": "restaurar", "consentimiento": True})
    assert r.status_code == 200, r.text
    info = r.json()["info"]
    assert enviado["data"]["size"] == "1024x1536" and enviado["data"]["background"] == "opaque"
    w, h = info["resolucion_final"]
    assert w > 375 * 2 and abs(w / h - 375 / 500) < 0.01, "debe conservar la resolución y la proporción"
    assert info["verificacion"]["similitud_estructural"] > 0.9
    assert cliente.get(f"/api/proyectos/{p['id']}").json()["puntero"] == 0  # sólo propuesta
    r = cliente.post(f"/api/proyectos/{p['id']}/generativo/{r.json()['token']}/aceptar").json()
    assert r["proyecto"]["tamano_actual"] == [w, h] and r["proyecto"]["puntero"] == 1
    # Tras aceptar, se puede quitar el fondo de la versión restaurada.
    assert cliente.post(f"/api/proyectos/{p['id']}/fondo", json={"metodo": "color"}).status_code == 200
