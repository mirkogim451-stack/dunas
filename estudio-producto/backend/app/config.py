"""Configuración central. Todos los valores se leen de variables de entorno o de `.env`.

Las claves de API nunca se envían al navegador: sólo el backend las conoce.
"""
from __future__ import annotations

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BASE_DIR / ".env", BASE_DIR.parent / ".env"),
        env_prefix="EP_",
        extra="ignore",
    )

    # --- Archivos y límites -------------------------------------------------
    data_dir: Path = Field(default=BASE_DIR / "data", description="Proyectos y temporales")
    max_upload_mb: int = 40
    max_pixels: int = 64_000_000  # protección contra "bombas de descompresión"
    project_ttl_hours: int = 24  # limpieza automática de proyectos antiguos
    allowed_formats: tuple[str, ...] = ("JPEG", "PNG", "WEBP")

    # --- Segmentación -------------------------------------------------------
    # Modelos de rembg: birefnet-general (máxima calidad, ~900 MB),
    # isnet-general-use (equilibrado, ~170 MB), u2net (ligero).
    rembg_model: str = "isnet-general-use"

    # --- Superresolución ----------------------------------------------------
    # Ruta al ejecutable oficial realesrgan-ncnn-vulkan (GPU vía Vulkan, sin PyTorch).
    realesrgan_bin: Path | None = None
    realesrgan_model: str = "realesrgan-x4plus"

    # --- OCR ---------------------------------------------------------------
    ocr_enabled: bool = True

    # --- Integración generativa opcional (servicio externo) -----------------
    allow_external_services: bool = False
    openai_api_key: str | None = Field(default=None, validation_alias="OPENAI_API_KEY")
    openai_image_model: str = "gpt-image-1"
    openai_timeout_s: int = 180

    # --- Servidor ----------------------------------------------------------
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    font_path: Path | None = None  # tipografía por defecto para editar textos


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
