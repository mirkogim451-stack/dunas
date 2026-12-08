"""Descarga y comprueba los modelos que usa la aplicación.

    python scripts/descargar_modelos.py                 # modelo predeterminado + comprobaciones
    python scripts/descargar_modelos.py --rembg birefnet-general sam
    python scripts/descargar_modelos.py --solo-rembg    # usado por el Dockerfile

- rembg guarda los modelos en ~/.rembg (o en $REMBG_HOME).
- RapidOCR incluye sus modelos ONNX dentro del paquete.
- Real-ESRGAN (ncnn-vulkan) es un ejecutable aparte: este script sólo comprueba si está.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rembg", nargs="*", default=[settings.rembg_model],
                    help="Modelos de rembg: isnet-general-use, birefnet-general, u2net, sam…")
    ap.add_argument("--solo-rembg", action="store_true")
    a = ap.parse_args()

    from rembg import new_session

    for nombre in a.rembg:
        print(f"· rembg '{nombre}': descargando/verificando…", flush=True)
        new_session(nombre)
        print("  listo")
    if a.solo_rembg:
        return 0

    from app.pipeline import enhance, text_edit

    sr = enhance.realesrgan_disponible()
    print(f"· Real-ESRGAN: {'encontrado en ' + str(sr) if sr else 'NO instalado (se usará Lanczos). Ver README.'}")
    if text_edit.ocr_disponible():
        import numpy as np

        text_edit.detectar_textos(np.full((64, 256, 3), 255, np.uint8))
        print("· OCR (RapidOCR): listo")
    else:
        print("· OCR: no instalado (pip install rapidocr)")
    print(f"· Tipografías encontradas: {', '.join(text_edit.fuentes_disponibles()) or 'ninguna (se usará la de Pillow)'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
