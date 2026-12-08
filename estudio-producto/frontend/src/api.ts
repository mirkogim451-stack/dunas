// Cliente de la API. El navegador nunca recibe claves: todo pasa por el backend.

export interface Analisis {
  formato: string;
  ancho: number;
  alto: number;
  modo_original: string;
  orientacion_corregida: boolean;
  tiene_perfil_icc: boolean;
  nombre_perfil_icc: string | null;
  tiene_transparencia: boolean;
  color_fondo_estimado: number[];
  uniformidad_fondo: number;
  nitidez_laplaciana: number;
  ruido_estimado: number;
  bytes: number;
}

export interface Operacion {
  tipo: "fondo" | "mascara" | "mejora" | "texto" | "generativo";
  parametros: Record<string, unknown>;
  info: Record<string, any>;
  fecha: number;
}

export interface Proyecto {
  id: string;
  nombre: string;
  analisis: Analisis;
  puntero: number;
  total_estados: number;
  operaciones: Operacion[];
  tamano_actual: [number, number];
  escala: [number, number];
  tiene_fondo_eliminado: boolean;
  version: string;
}

export interface EstadoServicios {
  segmentacion: { modelo_predeterminado: string };
  superresolucion: { realesrgan: boolean };
  ocr: { disponible: boolean; motor: string };
  fuentes: string[];
  generativo: { habilitado_en_servidor: boolean; clave_configurada: boolean; modelo: string; proveedor: string };
  limites: { max_upload_mb: number };
}

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Trazo {
  modo: "conservar" | "eliminar";
  radio: number;
  puntos: [number, number][];
}

export interface TextoDetectado extends Region {
  texto: string;
  confianza: number;
}

export interface Comprobacion {
  comprobacion: string;
  ok: boolean;
  detalle: string;
}

export interface Informe {
  comprobaciones: Comprobacion[];
  metricas: Record<string, unknown>;
  todas_superadas: boolean;
  nota: string;
}

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch {
    throw new Error("No se pudo conectar con el servidor. ¿Está en marcha el backend (puerto 8000)?");
  }
  if (!r.ok) {
    let detalle = `Error ${r.status}`;
    try {
      const j = await r.json();
      detalle = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(detalle);
  }
  return r.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

type ResOp = { operacion: Operacion | null; proyecto: Proyecto };
const base = (id: string) => `/api/proyectos/${id}`;

export const api = {
  estado: () => pedir<EstadoServicios>("/api/estado"),
  subir: (archivo: File) => {
    const fd = new FormData();
    fd.append("archivo", archivo);
    return pedir<Proyecto>("/api/proyectos", { method: "POST", body: fd });
  },
  obtener: (id: string) => pedir<Proyecto>(base(id)),
  urlImagen: (p: Proyecto) => `${base(p.id)}/imagen?v=${p.version}`,
  urlOriginal: (p: Proyecto) => `${base(p.id)}/original`,
  urlDiferencias: (p: Proyecto) => `${base(p.id)}/diferencias?v=${p.version}`,
  fondo: (id: string, params: object) => pedir<ResOp>(`${base(id)}/fondo`, json(params)),
  mascara: (id: string, trazos: Trazo[]) => pedir<ResOp>(`${base(id)}/mascara`, json({ trazos })),
  mejora: (id: string, params: object) => pedir<ResOp>(`${base(id)}/mejora`, json(params)),
  ocr: (id: string) => pedir<{ textos: TextoDetectado[] }>(`${base(id)}/ocr`, { method: "POST" }),
  previaTexto: (id: string, params: object) =>
    pedir<{ antes: string; despues: string; info: Record<string, any> }>(`${base(id)}/texto/vista-previa`, json(params)),
  texto: (id: string, params: object) => pedir<ResOp>(`${base(id)}/texto`, json(params)),
  generativo: (id: string, params: object) =>
    pedir<{ token: string; info: Record<string, any> }>(`${base(id)}/generativo`, json(params)),
  urlPropuesta: (id: string, token: string) => `${base(id)}/generativo/${token}`,
  resolverPropuesta: (id: string, token: string, aceptar: boolean) =>
    pedir<ResOp>(`${base(id)}/generativo/${token}/${aceptar ? "aceptar" : "rechazar"}`, { method: "POST" }),
  deshacer: (id: string) => pedir<Proyecto>(`${base(id)}/deshacer`, { method: "POST" }),
  rehacer: (id: string) => pedir<Proyecto>(`${base(id)}/rehacer`, { method: "POST" }),
  ir: (id: string, n: number) => pedir<Proyecto>(`${base(id)}/ir/${n}`, { method: "POST" }),
  informe: (id: string) => pedir<Informe>(`${base(id)}/informe`),
  exportar: async (id: string, params: object) => {
    const r = await fetch(`${base(id)}/exportar`, json(params));
    if (!r.ok) {
      const j = await r.json().catch(() => ({ detail: `Error ${r.status}` }));
      throw new Error(j.detail);
    }
    const info = JSON.parse(decodeURIComponent(escape(atob(r.headers.get("X-Info-Exportacion") ?? "e30="))));
    const nombre = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? "producto.png";
    return { blob: await r.blob(), info, nombre };
  },
};

export const formatoBytes = (b: number) =>
  b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
