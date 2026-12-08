"""Etapa A: carga, validación y análisis de la imagen de origen."""
from __future__ import annotations

import hashlib
import io
from dataclasses import asdict, dataclass

import numpy as np
from PIL import Image, ImageOps

from ..config import settings


class ImagenInvalida(ValueError):
    """Error de validación con mensaje legible para el usuario."""


@dataclass
class Analisis:
    formato: str
    ancho: int
    alto: int
    modo_original: str
    orientacion_exif: int
    orientacion_corregida: bool
    tiene_perfil_icc: bool
    nombre_perfil_icc: str | None
    tiene_transparencia: bool
    porcentaje_transparente: float
    color_fondo_estimado: list[int]
    uniformidad_fondo: float  # desviación típica del borde; < 8 = fondo de estudio uniforme
    nitidez_laplaciana: float
    ruido_estimado: float
    sha256: str
    bytes: int

    def to_dict(self) -> dict:
        return asdict(self)


def validar_y_cargar(datos: bytes) -> tuple[Image.Image, str, int, bytes | None]:
    """Valida el archivo y devuelve (imagen RGBA con orientación corregida, formato, orientación EXIF, icc)."""
    if len(datos) > settings.max_upload_mb * 1024 * 1024:
        raise ImagenInvalida(f"El archivo supera el límite de {settings.max_upload_mb} MB.")
    Image.MAX_IMAGE_PIXELS = settings.max_pixels
    try:
        img = Image.open(io.BytesIO(datos))
        img.verify()  # detecta archivos truncados o corruptos
        img = Image.open(io.BytesIO(datos))
        img.load()
    except Image.DecompressionBombError as e:
        raise ImagenInvalida("La imagen tiene demasiados píxeles para procesarse con seguridad.") from e
    except Exception as e:  # noqa: BLE001 - cualquier fallo de decodificación es un archivo inválido
        raise ImagenInvalida("No se pudo leer la imagen. Usa un archivo JPG, PNG o WebP válido.") from e

    formato = img.format or ""
    if formato not in settings.allowed_formats:
        raise ImagenInvalida(f"Formato no admitido: {formato or 'desconocido'}. Usa JPG, PNG o WebP.")

    orientacion = 1
    try:
        orientacion = int(img.getexif().get(0x0112, 1))
    except Exception:  # noqa: BLE001
        pass
    icc = img.info.get("icc_profile")
    img = ImageOps.exif_transpose(img)
    img.info["modo_original"] = img.mode
    if img.mode != "RGBA":
        # Conversión sin pérdida a RGBA (P, LA, L, RGB). CMYK pasa por RGB.
        modo = img.mode
        img = (img.convert("RGB") if modo == "CMYK" else img).convert("RGBA")
        img.info["modo_original"] = modo
    return img, formato, orientacion, icc


def estimar_fondo(rgb: np.ndarray, alpha: np.ndarray | None = None, borde: int = 0) -> tuple[np.ndarray, float]:
    """Estima el color de fondo con la mediana de los píxeles del borde de la imagen."""
    h, w = rgb.shape[:2]
    b = borde or max(2, min(h, w) // 50)
    tiras = [rgb[:b].reshape(-1, 3), rgb[-b:].reshape(-1, 3), rgb[:, :b].reshape(-1, 3), rgb[:, -b:].reshape(-1, 3)]
    pix = np.concatenate(tiras).astype(np.float32)
    if alpha is not None:
        a = np.concatenate([alpha[:b].ravel(), alpha[-b:].ravel(), alpha[:, :b].ravel(), alpha[:, -b:].ravel()])
        if (a > 200).sum() > 10:
            pix = pix[a > 200]
    color = np.median(pix, axis=0)
    dispersion = float(np.mean(np.std(pix, axis=0)))
    return color, dispersion


def analizar(img: Image.Image, formato: str, orientacion: int, icc: bytes | None, datos: bytes) -> Analisis:
    import cv2

    arr = np.asarray(img)
    rgb, alpha = arr[..., :3], arr[..., 3]
    transparente = float((alpha < 250).mean() * 100)
    color, disp = estimar_fondo(rgb, alpha)
    gris = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    nitidez = float(cv2.Laplacian(gris, cv2.CV_64F).var())
    # Ruido: diferencia entre la imagen y su versión suavizada, en zonas planas.
    suave = cv2.GaussianBlur(gris, (0, 0), 1.2)
    ruido = float(np.median(np.abs(gris.astype(np.int16) - suave.astype(np.int16))))
    nombre_icc = None
    if icc:
        try:
            from PIL import ImageCms

            nombre_icc = ImageCms.getProfileDescription(ImageCms.ImageCmsProfile(io.BytesIO(icc))).strip()
        except Exception:  # noqa: BLE001
            nombre_icc = "perfil incrustado"
    return Analisis(
        formato=formato,
        ancho=img.width,
        alto=img.height,
        modo_original=img.info.get("modo_original", img.mode),
        orientacion_exif=orientacion,
        orientacion_corregida=orientacion not in (0, 1),
        tiene_perfil_icc=bool(icc),
        nombre_perfil_icc=nombre_icc,
        tiene_transparencia=transparente > 0.01,
        porcentaje_transparente=round(transparente, 3),
        color_fondo_estimado=[int(round(c)) for c in color],
        uniformidad_fondo=round(disp, 2),
        nitidez_laplaciana=round(nitidez, 1),
        ruido_estimado=round(ruido, 2),
        sha256=hashlib.sha256(datos).hexdigest(),
        bytes=len(datos),
    )
