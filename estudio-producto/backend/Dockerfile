FROM python:3.12-slim

# Librerías de sistema para OpenCV/onnxruntime y tipografías libres para editar textos.
RUN apt-get update && apt-get install -y --no-install-recommends \
        libgl1 libglib2.0-0 fonts-dejavu-core fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY scripts ./scripts
# Descarga el modelo de segmentación durante la construcción (no en la primera petición).
ENV REMBG_HOME=/modelos/rembg
RUN python scripts/descargar_modelos.py --solo-rembg

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
