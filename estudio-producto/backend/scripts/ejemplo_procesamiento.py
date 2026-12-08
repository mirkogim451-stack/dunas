"""Procesa una fotografía de producto de principio a fin, sin interfaz.

Uso:
    python scripts/ejemplo_procesamiento.py FOTO.jpg [--salida carpeta] [--metodo auto|ia|color]
        [--escala 1|2|4] [--vidrio 0..1] [--texto "REGION_X,Y,W,H=105ML"]

Genera en la carpeta de salida: el PNG transparente final, una lámina comparativa
(original / resultado sobre cuadrícula / resultado sobre negro), el mapa de
diferencias y el informe de calidad en JSON. Todo se ejecuta en local.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image, ImageDraw  # noqa: E402

from app.engine import Proyecto  # noqa: E402


def cuadricula(w: int, h: int, paso: int = 16) -> Image.Image:
    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    for y in range(0, h, paso):
        for x in range((y // paso) % 2 * paso, w, 2 * paso):
            d.rectangle([x, y, x + paso - 1, y + paso - 1], fill=(220, 220, 220))
    return img


def lamina(original: Image.Image, final: Image.Image) -> Image.Image:
    """Original | resultado sobre cuadrícula | resultado sobre negro (sólo para revisar)."""
    alto = 600
    ref = final.resize((round(final.width * alto / final.height), alto), Image.LANCZOS)
    org = original.convert("RGB").resize(ref.size, Image.LANCZOS)
    c = cuadricula(*ref.size)
    c.paste(ref, mask=ref.getchannel("A"))
    n = Image.new("RGB", ref.size, (0, 0, 0))
    n.paste(ref, mask=ref.getchannel("A"))
    out = Image.new("RGB", (ref.width * 3 + 20, alto), (128, 128, 128))
    for i, im in enumerate((org, c, n)):
        out.paste(im, (i * (ref.width + 10), 0))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("foto", type=Path)
    ap.add_argument("--salida", type=Path, default=Path("ejemplo_salida"))
    ap.add_argument("--metodo", default="auto", choices=["auto", "ia", "color"])
    ap.add_argument("--escala", type=int, default=1, choices=[1, 2, 3, 4])
    ap.add_argument("--modo", default="conservador", choices=["conservador", "equilibrado", "alta_calidad"])
    ap.add_argument("--vidrio", type=float, default=0.0)
    ap.add_argument("--margen", type=int, default=0)
    ap.add_argument("--texto", help='Sustitución de texto: "x,y,w,h=NUEVO" en píxeles de la foto original')
    a = ap.parse_args()
    a.salida.mkdir(parents=True, exist_ok=True)
    nombre = a.foto.stem

    t0 = time.time()
    p = Proyecto.crear(a.foto.read_bytes(), a.foto.name)
    print(f"[A] Análisis: {json.dumps(p.meta['analisis'], ensure_ascii=False)}")
    if a.escala > 1:  # se amplía antes de recortar: la segmentación trabaja con más detalle
        op = p.mejorar({"modo": a.modo, "escala": a.escala})
        print(f"[C] Mejora: {op['info']['metodo_escala']} {op['info']['resolucion_origen']} -> "
              f"{op['info']['resolucion_final']} | desviación color {op['info']['desviacion_color_media_lab']}")
        for aviso in op["info"]["avisos"]:
            print(f"    aviso: {aviso}")
    op = p.quitar_fondo({"metodo": a.metodo, "vidrio": a.vidrio})
    print(f"[B] Fondo: {op['info']['metodo']} | halo {op['info']['indice_halo_%']}% | "
          f"producto {op['info']['cobertura_producto_%']}% del lienzo{' | ' + op['info']['aviso'] if 'aviso' in op['info'] else ''}")
    if a.texto:
        caja, nuevo = a.texto.split("=", 1)
        x, y, w, h = (float(v) for v in caja.split(","))
        op = p.editar_texto({"region": {"x": x, "y": y, "w": w, "h": h}, "texto": nuevo})
        print(f"[E] Texto -> «{nuevo}»: {op['info']['cambios_fuera_region']} píxeles cambiados fuera de la región")

    datos, info = p.exportar({"formato": "png", "margen": a.margen})
    (a.salida / f"{nombre}_transparente.png").write_bytes(datos)
    final = Image.open(a.salida / f"{nombre}_transparente.png")
    lamina(Image.open(a.foto), final).save(a.salida / f"{nombre}_comparativa.png")
    (a.salida / f"{nombre}_diferencias.png").write_bytes(p.diferencias_png())
    informe = p.informe()
    (a.salida / f"{nombre}_informe.json").write_text(json.dumps({"exportacion": info, "calidad": informe},
                                                                ensure_ascii=False, indent=2), "utf-8")
    print(f"[F] Exportado {info['ancho']}x{info['alto']} px, {info['bytes'] / 1024:.0f} KB, alfa={info['canal_alfa']}, "
          f"exterior transparente {info.get('exterior_transparente_%')}%, errores={info.get('errores')}")
    for c in informe["comprobaciones"]:
        print(f"    {'OK ' if c['ok'] else 'NO '} {c['comprobacion']}: {c['detalle']}")
    print(f"Listo en {time.time() - t0:.1f} s -> {a.salida.resolve()}")
    # El original se conserva intacto en el proyecto.
    assert p.original_intacto()


if __name__ == "__main__":
    main()
