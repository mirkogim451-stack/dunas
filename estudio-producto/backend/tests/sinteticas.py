"""Imágenes de referencia generadas por código, con su máscara real (ground truth).

Se generan en vez de usar fotos para que las pruebas sean reproducibles y para
conocer exactamente qué píxeles pertenecen al producto. Cubren: vidrio azul y
oscuro, vidrio transparente, tapa metálica con reflejos, cadena fina, etiqueta
con texto pequeño, sombra, fondo blanco, de color y negro.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from app.pipeline.text_edit import fuentes_disponibles


@dataclass
class Referencia:
    imagen: Image.Image  # RGB
    producto: np.ndarray  # bool: píxeles que pertenecen al producto
    cadena: np.ndarray  # bool: píxeles de la cadena (piezas finas)
    vidrio_claro: np.ndarray  # bool: zona de vidrio transparente
    etiqueta: tuple[int, int, int, int]  # caja (x, y, w, h) del texto "200ML"
    fondo: tuple[int, int, int]


def _fuente(tam: int):
    rutas = fuentes_disponibles()
    ruta = rutas.get("Sans negrita") or next(iter(rutas.values()), None)
    return ImageFont.truetype(ruta, tam) if ruta else ImageFont.load_default(size=tam)


def frasco(fondo=(250, 250, 250), vidrio=(30, 70, 170), transparente=False, tam=(600, 800),
           sombra=True, texto="200ML") -> Referencia:
    W, H = tam
    img = Image.new("RGB", tam, fondo)
    mascara = Image.new("L", tam, 0)
    cadena = Image.new("L", tam, 0)
    claro = Image.new("L", tam, 0)
    d, m = ImageDraw.Draw(img), ImageDraw.Draw(mascara)

    if sombra:  # sombra suave sobre el suelo (NO es producto)
        s = Image.new("L", tam, 0)
        ImageDraw.Draw(s).ellipse([150, 700, 450, 740], fill=40)
        s = s.filter(ImageFilter.GaussianBlur(12))
        sombra_rgb = Image.new("RGB", tam, tuple(int(c * 0.9) for c in fondo))
        img = Image.composite(sombra_rgb, img, s)
        d = ImageDraw.Draw(img)

    cuerpo = [160, 300, 440, 710]
    if transparente:
        # Vidrio claro: casi del color del fondo, con bordes más oscuros y líquido ámbar abajo.
        tinte = tuple(int(c * 0.94) for c in fondo)
        d.rounded_rectangle(cuerpo, 40, fill=tinte, outline=(120, 130, 140), width=6)
        d.rounded_rectangle([172, 520, 428, 698], 30, fill=(225, 170, 80))
        ImageDraw.Draw(claro).rectangle([185, 330, 415, 500], fill=255)
    else:
        # Vidrio de color con degradado vertical y un reflejo especular.
        for y in range(cuerpo[1], cuerpo[3]):
            t = (y - cuerpo[1]) / (cuerpo[3] - cuerpo[1])
            col = tuple(int(c * (1.15 - 0.45 * t)) for c in vidrio)
            d.line([(cuerpo[0], y), (cuerpo[2], y)], fill=tuple(min(255, c) for c in col))
        rec = Image.new("L", tam, 0)
        ImageDraw.Draw(rec).rounded_rectangle(cuerpo, 40, fill=255)
        img = Image.composite(img, Image.new("RGB", tam, fondo), rec)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle([190, 330, 215, 640], 10, fill=tuple(min(255, c + 120) for c in vidrio))
    m.rounded_rectangle(cuerpo, 40, fill=255)

    # Cuello y tapa metálica con degradado y brillo.
    d.rectangle([260, 250, 340, 300], fill=(150, 150, 155))
    m.rectangle([260, 250, 340, 300], fill=255)
    for x in range(230, 371):
        t = abs(x - 300) / 70
        v = int(235 - 140 * t)
        d.line([(x, 120), (x, 250)], fill=(v, int(v * 0.92), int(v * 0.6)))
    d.rectangle([255, 130, 265, 240], fill=(255, 252, 235))
    m.rectangle([230, 120, 370, 250], fill=255)

    # Cadena fina: eslabones de 2 px que sobresalen del cuerpo.
    dc = ImageDraw.Draw(cadena)
    for i in range(14):
        cx, cy = 300 + int(150 * np.cos(np.pi * i / 13)), 285 + int(40 * np.sin(np.pi * i / 13))
        caja = [cx - 7, cy - 5, cx + 7, cy + 5]
        d.ellipse(caja, outline=(200, 170, 60), width=2)
        m.ellipse(caja, outline=255, width=2)
        dc.ellipse(caja, outline=255, width=2)

    # Etiqueta con texto pequeño y volumen.
    d.rectangle([200, 420, 400, 560], fill=(245, 240, 230))
    m.rectangle([200, 420, 400, 560], fill=255)
    d.text((300, 450), "EAU DE PARFUM", font=_fuente(16), fill=(40, 40, 40), anchor="mm")
    f = _fuente(40)
    d.text((300, 510), texto, font=f, fill=(25, 25, 25), anchor="mm")
    bb = d.textbbox((300, 510), texto, font=f, anchor="mm")
    caja_txt = (bb[0] - 6, bb[1] - 6, bb[2] - bb[0] + 12, bb[3] - bb[1] + 12)

    return Referencia(img, np.asarray(mascara) > 127, np.asarray(cadena) > 127, np.asarray(claro) > 127,
                      caja_txt, fondo)


def catalogo() -> dict[str, Referencia]:
    return {
        "azul_fondo_blanco": frasco(),
        "oscuro_fondo_gris": frasco(fondo=(205, 205, 208), vidrio=(25, 25, 35)),
        "azul_fondo_color": frasco(fondo=(235, 190, 60), vidrio=(30, 70, 170)),
        "dorado_fondo_negro": frasco(fondo=(8, 8, 10), vidrio=(190, 140, 40), sombra=False),
        "transparente_fondo_blanco": frasco(transparente=True),
    }
