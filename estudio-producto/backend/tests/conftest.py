import io
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


@pytest.fixture(autouse=True)
def _datos_temporales(tmp_path, monkeypatch):
    """Cada prueba usa su propio directorio de datos: nunca toca proyectos reales."""
    from app.config import settings
    from app.pipeline import enhance

    monkeypatch.setattr(settings, "data_dir", tmp_path)
    monkeypatch.setattr(settings, "allow_external_services", False)
    # Sin Real-ESRGAN: los resultados son deterministas en cualquier equipo.
    monkeypatch.setattr(enhance, "realesrgan_disponible", lambda: None)


def png_bytes(img) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
