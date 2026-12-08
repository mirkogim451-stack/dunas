import { useState } from "react";
import {
  api,
  formatoBytes,
  type EstadoServicios,
  type Informe,
  type Operacion,
  type Proyecto,
  type Region,
  type TextoDetectado,
  type Trazo,
} from "../api";
import type { PuntoSam } from "./Visor";

type Ejecutar = (etiqueta: string, fn: () => Promise<Proyecto | void>) => Promise<void>;

const Etiqueta = ({ externo }: { externo?: boolean }) =>
  externo ? <span className="chip externo">Servicio externo</span> : <span className="chip local">Local</span>;

// ------------------------------------------------------------------ Progreso
const ETAPAS: { clave: string; nombre: string }[] = [
  { clave: "analisis", nombre: "Análisis" },
  { clave: "fondo", nombre: "Fondo" },
  { clave: "mascara", nombre: "Bordes" },
  { clave: "mejora", nombre: "Mejora" },
  { clave: "texto", nombre: "Texto" },
  { clave: "exportar", nombre: "Exportación" },
];

export function Progreso({ proyecto, activa, exportado }: { proyecto: Proyecto; activa: string | null; exportado: boolean }) {
  const hechas = new Set(["analisis", ...proyecto.operaciones.slice(0, proyecto.puntero).map((o) => o.tipo)]);
  if (exportado) hechas.add("exportar");
  return (
    <ol className="progreso" aria-label="Etapas del proceso">
      {ETAPAS.map((e) => (
        <li key={e.clave} className={activa === e.clave ? "activa" : hechas.has(e.clave) ? "hecha" : ""}>
          {e.nombre}
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------ Fondo
export function PanelFondo(props: {
  proyecto: Proyecto;
  ejecutar: Ejecutar;
  trazos: Trazo[];
  setTrazos: (t: Trazo[]) => void;
  pincel: { modo: Trazo["modo"]; radio: number };
  setPincel: (p: { modo: Trazo["modo"]; radio: number }) => void;
  puntos: PuntoSam[];
  setPuntos: (p: PuntoSam[]) => void;
  herramienta: string;
  setHerramienta: (h: "ninguna" | "pincel" | "puntos") => void;
}) {
  const [metodo, setMetodo] = useState("auto");
  const [tolerancia, setTolerancia] = useState(12);
  const [vidrio, setVidrio] = useState(0);
  const [contraer, setContraer] = useState(0);
  const [suavizado, setSuavizado] = useState(0);
  const [huecos, setHuecos] = useState(false);
  const { proyecto: p, ejecutar } = props;
  const ultimo = p.operaciones.slice(0, p.puntero).filter((o) => o.tipo === "fondo").pop();

  const aplicar = () =>
    ejecutar("fondo", async () => {
      const r = await api.fondo(p.id, {
        metodo,
        tolerancia,
        vidrio,
        contraer,
        suavizado,
        huecos_interiores: huecos,
        puntos: metodo === "sam" ? props.puntos : undefined,
      });
      props.setPuntos([]);
      return r.proyecto;
    });

  return (
    <section className="panel">
      <h3>
        Eliminar fondo <Etiqueta />
      </h3>
      <label>
        Método
        <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
          <option value="auto">Automático (IA + color)</option>
          <option value="ia">Sólo IA (rembg)</option>
          <option value="color">Clave de color (fondo de estudio uniforme)</option>
          <option value="sam">Guiado por puntos (SAM)</option>
        </select>
      </label>
      {metodo === "sam" && (
        <div className="ayuda">
          <button className={props.herramienta === "puntos" ? "activo" : ""} onClick={() => props.setHerramienta("puntos")}>
            Marcar puntos
          </button>
          <span>
            Clic = producto · Mayús+clic o clic derecho = fondo ({props.puntos.length} puntos)
          </span>
          {props.puntos.length > 0 && <button onClick={() => props.setPuntos([])}>Borrar puntos</button>}
        </div>
      )}
      <label>
        Tolerancia del fondo: {tolerancia}
        <input type="range" min={4} max={40} value={tolerancia} onChange={(e) => setTolerancia(+e.target.value)} />
      </label>
      <label>
        Transparencia del vidrio: {Math.round(vidrio * 100)}%
        <input type="range" min={0} max={1} step={0.05} value={vidrio} onChange={(e) => setVidrio(+e.target.value)} />
      </label>
      <label>
        Contraer borde: {contraer} px
        <input type="range" min={-3} max={5} value={contraer} onChange={(e) => setContraer(+e.target.value)} />
      </label>
      <label>
        Suavizar borde: {suavizado}
        <input type="range" min={0} max={3} step={0.25} value={suavizado} onChange={(e) => setSuavizado(+e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={huecos} onChange={(e) => setHuecos(e.target.checked)} />
        Vaciar huecos interiores (cadenas, asas)
      </label>
      <button className="primario" onClick={aplicar}>
        {p.tiene_fondo_eliminado ? "Volver a calcular el fondo" : "Eliminar fondo"}
      </button>
      {ultimo && (
        <p className="nota">
          {String(ultimo.info.metodo)} · halo {String(ultimo.info["indice_halo_%"])}% · fondo detectado rgb(
          {(ultimo.info.color_fondo as number[]).join(", ")}){ultimo.info.aviso ? ` · ${ultimo.info.aviso}` : ""}
        </p>
      )}

      <h4>Refinar con pincel</h4>
      <div className="fila">
        <button
          className={props.herramienta === "pincel" && props.pincel.modo === "conservar" ? "activo" : ""}
          onClick={() => {
            props.setPincel({ ...props.pincel, modo: "conservar" });
            props.setHerramienta("pincel");
          }}
        >
          Conservar
        </button>
        <button
          className={props.herramienta === "pincel" && props.pincel.modo === "eliminar" ? "activo" : ""}
          onClick={() => {
            props.setPincel({ ...props.pincel, modo: "eliminar" });
            props.setHerramienta("pincel");
          }}
        >
          Eliminar
        </button>
        <button onClick={() => props.setHerramienta("ninguna")}>Soltar pincel</button>
      </div>
      <label>
        Tamaño del pincel: {props.pincel.radio} px
        <input
          type="range"
          min={2}
          max={120}
          value={props.pincel.radio}
          onChange={(e) => props.setPincel({ ...props.pincel, radio: +e.target.value })}
        />
      </label>
      <div className="fila">
        <button
          className="primario"
          disabled={!props.trazos.length}
          onClick={() =>
            ejecutar("mascara", async () => {
              const r = await api.mascara(p.id, props.trazos);
              props.setTrazos([]);
              return r.proyecto;
            })
          }
        >
          Aplicar {props.trazos.length || ""} trazos
        </button>
        <button disabled={!props.trazos.length} onClick={() => props.setTrazos(props.trazos.slice(0, -1))}>
          Quitar último
        </button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Mejora
export function PanelMejora({ proyecto: p, ejecutar, servicios }: { proyecto: Proyecto; ejecutar: Ejecutar; servicios: EstadoServicios | null }) {
  const [modo, setModo] = useState("equilibrado");
  const [escala, setEscala] = useState(2);
  const [metodo, setMetodo] = useState("auto");
  const [intensidadIa, setIntensidadIa] = useState(0.7);
  const ultimo = p.operaciones.slice(0, p.puntero).filter((o) => o.tipo === "mejora").pop();
  const [w, h] = p.tamano_actual;
  const sr = servicios?.superresolucion.realesrgan;

  return (
    <section className="panel">
      <h3>
        Mejorar calidad <Etiqueta />
      </h3>
      <label>
        Modo
        <select value={modo} onChange={(e) => setModo(e.target.value)}>
          <option value="conservador">Conservador</option>
          <option value="equilibrado">Equilibrado</option>
          <option value="alta_calidad">Alta calidad</option>
        </select>
      </label>
      <label>
        Ampliación
        <select value={escala} onChange={(e) => setEscala(+e.target.value)}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "Sin ampliar" : `×${n} → ${w * n} × ${h * n} px`}
            </option>
          ))}
        </select>
      </label>
      <label>
        Método de ampliación
        <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
          <option value="auto">Automático</option>
          <option value="realesrgan" disabled={!sr}>
            Real-ESRGAN (IA){sr ? "" : " – no instalado"}
          </option>
          <option value="clasico">Lanczos (clásico)</option>
        </select>
      </label>
      {sr && metodo !== "clasico" && escala > 1 && (
        <label>
          Intensidad de la IA: {Math.round(intensidadIa * 100)}%
          <input type="range" min={0} max={1} step={0.05} value={intensidadIa} onChange={(e) => setIntensidadIa(+e.target.value)} />
          <span className="nota">
            100% = sólo Real-ESRGAN (más nitidez, puede inventar textura en cristales, logotipos o letras pequeñas). Valores
            menores mezclan con la interpolación clásica para ser más fieles al original.
          </span>
        </label>
      )}
      <p className="nota">
        Resolución actual: {w} × {h} px (origen {p.analisis.ancho} × {p.analisis.alto}).{" "}
        {sr ? "Real-ESRGAN disponible." : "Real-ESRGAN no está instalado: se ampliará por interpolación, sin añadir detalle."}
      </p>
      {p.escala[0] > 1.001 && escala > 1 && (
        <p className="aviso">
          La imagen ya está ampliada ×{+p.escala[0].toFixed(2)} respecto al original. Ampliar otra vez no añade detalle y acumula
          nitidez y suavizado: es mejor volver al paso anterior en el Historial y aplicar una sola ampliación.
        </p>
      )}
      <button
        className="primario"
        onClick={() => ejecutar("mejora", async () => (await api.mejora(p.id, { modo, escala, metodo_escala: metodo, intensidad_ia: intensidadIa })).proyecto)}
      >
        Aplicar mejora
      </button>
      {ultimo && (
        <p className="nota">
          {ultimo.info.metodo_escala} · {ultimo.info.resolucion_origen.join("×")} → {ultimo.info.resolucion_final.join("×")} px ·
          desviación de color {ultimo.info.desviacion_color_media_lab} · PSNR {ultimo.info.psnr_vs_original_db} dB
          {(ultimo.info.avisos as string[]).map((a) => (
            <span key={a} className="aviso">
              {a}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Texto
export function PanelTexto(props: {
  proyecto: Proyecto;
  ejecutar: Ejecutar;
  servicios: EstadoServicios | null;
  region: Region | null;
  setRegion: (r: Region | null) => void;
  textos: TextoDetectado[];
  setTextos: (t: TextoDetectado[]) => void;
  setHerramienta: (h: "ninguna" | "region") => void;
  setError: (e: string) => void;
}) {
  const { proyecto: p, region } = props;
  const [texto, setTexto] = useState("");
  const [tamano, setTamano] = useState<number | "">("");
  const [alineacion, setAlineacion] = useState("centro");
  const [color, setColor] = useState("");
  const [fuente, setFuente] = useState("");
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [previa, setPrevia] = useState<{ antes: string; despues: string; info: Record<string, any> } | null>(null);
  const [cargando, setCargando] = useState(false);

  const params = () => ({
    region,
    texto,
    tamano: tamano === "" ? undefined : tamano,
    alineacion,
    color: color || undefined,
    fuente: fuente || undefined,
    dx,
    dy,
  });

  const verPrevia = async () => {
    setCargando(true);
    try {
      setPrevia(await api.previaTexto(p.id, params()));
    } catch (e) {
      props.setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="panel">
      <h3>
        Editar texto <Etiqueta />
      </h3>
      <div className="fila">
        <button
          disabled={!props.servicios?.ocr.disponible}
          onClick={() =>
            props.ejecutar("texto", async () => {
              const r = await api.ocr(p.id);
              props.setTextos(r.textos);
              if (!r.textos.length) props.setError("No se detectaron textos. Selecciona la región manualmente.");
            })
          }
        >
          Detectar textos (OCR)
        </button>
        <button onClick={() => props.setHerramienta("region")}>Seleccionar región</button>
      </div>
      {props.textos.length > 0 && (
        <ul className="lista-textos">
          {props.textos.map((t, i) => (
            <li key={i}>
              <button onClick={() => props.setRegion({ x: t.x, y: t.y, w: t.w, h: t.h })}>
                «{t.texto}» <small>{Math.round(t.confianza * 100)}%</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {region ? (
        <>
          <p className="nota">
            Región: x {Math.round(region.x)}, y {Math.round(region.y)}, {Math.round(region.w)} × {Math.round(region.h)} px. Sólo se
            modificarán estos píxeles.
          </p>
          <div className="rejilla">
            {(["x", "y", "w", "h"] as const).map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number"
                  value={Math.round(region[k])}
                  onChange={(e) => props.setRegion({ ...region, [k]: Math.max(k === "w" || k === "h" ? 4 : 0, +e.target.value) })}
                />
              </label>
            ))}
          </div>
          <label>
            Texto nuevo
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="p. ej. 105ML" maxLength={200} />
          </label>
          <div className="rejilla">
            <label>
              Tamaño (px)
              <input type="number" value={tamano} placeholder="auto" onChange={(e) => setTamano(e.target.value ? +e.target.value : "")} />
            </label>
            <label>
              Alineación
              <select value={alineacion} onChange={(e) => setAlineacion(e.target.value)}>
                <option value="izquierda">Izquierda</option>
                <option value="centro">Centro</option>
                <option value="derecha">Derecha</option>
              </select>
            </label>
            <label>
              Color
              <span className="fila">
                <input type="color" value={color || "#202020"} onChange={(e) => setColor(e.target.value)} />
                <button onClick={() => setColor("")} title="Usar el color detectado">
                  auto
                </button>
              </span>
            </label>
            <label>
              Tipografía
              <select value={fuente} onChange={(e) => setFuente(e.target.value)}>
                <option value="">Automática</option>
                {props.servicios?.fuentes.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label>
              Mover X
              <input type="number" value={dx} onChange={(e) => setDx(+e.target.value)} />
            </label>
            <label>
              Mover Y
              <input type="number" value={dy} onChange={(e) => setDy(+e.target.value)} />
            </label>
          </div>
          <div className="fila">
            <button disabled={!texto || cargando} onClick={verPrevia}>
              {cargando ? "Generando…" : "Vista previa"}
            </button>
            <button
              className="primario"
              disabled={!texto || !previa}
              onClick={() =>
                props.ejecutar("texto", async () => {
                  const r = await api.texto(p.id, params());
                  setPrevia(null);
                  props.setRegion(null);
                  props.setTextos([]);
                  props.setHerramienta("ninguna");
                  return r.proyecto;
                })
              }
            >
              Aplicar cambio
            </button>
            <button onClick={() => (props.setRegion(null), setPrevia(null))}>Cancelar</button>
          </div>
          {previa && (
            <div className="previa">
              <figure>
                <img src={previa.antes} alt="Antes" />
                <figcaption>Antes</figcaption>
              </figure>
              <figure>
                <img src={previa.despues} alt="Después" />
                <figcaption>Después</figcaption>
              </figure>
              <p className="nota">
                Fuente {previa.info.fuente} · {previa.info.tamano} px · color {previa.info.color} · píxeles fuera de la región
                modificados: {previa.info.cambios_fuera_region}
                <span className="aviso">{previa.info.aviso}</span>
              </p>
            </div>
          )}
        </>
      ) : (
        <p className="nota">Detecta los textos o arrastra sobre la imagen para seleccionar la región que quieres cambiar.</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Generativo
export function PanelGenerativo(props: {
  proyecto: Proyecto;
  servicios: EstadoServicios | null;
  ejecutar: Ejecutar;
  region: Region | null;
  propuesta: string | null;
  setPropuesta: (t: string | null) => void;
  setModo: (m: "resultado" | "comparar") => void;
}) {
  const g = props.servicios?.generativo;
  const [instrucciones, setInstrucciones] = useState("");
  const [consentimiento, setConsentimiento] = useState(false);
  const [usarRegion, setUsarRegion] = useState(false);
  const [modo, setModo] = useState<"restaurar" | "retoque">("restaurar");
  const [modelo, setModelo] = useState("gpt-image-2");
  const [info, setInfo] = useState<Record<string, any> | null>(null);
  const disponible = g?.habilitado_en_servidor && g.clave_configurada;
  const { proyecto: p } = props;
  const v = info?.verificacion;

  return (
    <section className="panel">
      <h3>
        IA generativa (opcional) <Etiqueta externo />
      </h3>
      <p className="aviso">
        Envía la imagen a {g?.proveedor ?? "un servicio externo"}. Tiene coste por uso y el producto se redibuja: puede alterar
        formas, textos o logotipos. El resultado es una propuesta que se verifica automáticamente y sólo se aplica si la aceptas.
      </p>
      {!disponible ? (
        <p className="nota">
          Desactivado. Para usarlo, define <code>OPENAI_API_KEY</code> y <code>EP_ALLOW_EXTERNAL_SERVICES=true</code> en el servidor
          (archivo <code>.env</code>).
        </p>
      ) : props.propuesta ? (
        <>
          {info && (
            <div className="resultado-export">
              <p>
                <strong>
                  {info.modelo} · {info.resolucion_origen?.join("×")} → {info.resolucion_final?.join("×")} px
                </strong>
              </p>
              {v && (
                <ul>
                  <li className={v.similitud_estructural >= 0.75 ? "ok" : "mal"}>
                    Similitud de forma con el original: {Math.round(v.similitud_estructural * 100)}%
                  </li>
                  <li className={v.diferencia_color_media < 12 ? "ok" : "mal"}>Diferencia de color media: {v.diferencia_color_media}</li>
                  {v.textos_original && (
                    <li className={!v.textos_perdidos?.length && !v.textos_nuevos?.length ? "ok" : "mal"}>
                      Textos original: {v.textos_original.join(" · ") || "—"} | propuesta: {v.textos_propuesta.join(" · ") || "—"}
                    </li>
                  )}
                </ul>
              )}
              {v?.avisos?.map((a: string) => (
                <p key={a} className="aviso">
                  {a}
                </p>
              ))}
              <p className="nota">Usa «Antes / después» y «Original» para revisar letra por letra antes de aceptar.</p>
            </div>
          )}
          <div className="fila">
            <button
              className="primario"
              onClick={() =>
                props.ejecutar("generativo", async () => {
                  const r = await api.resolverPropuesta(p.id, props.propuesta!, true);
                  props.setPropuesta(null);
                  setInfo(null);
                  return r.proyecto;
                })
              }
            >
              Aceptar propuesta
            </button>
            <button
              onClick={() =>
                props.ejecutar("generativo", async () => {
                  await api.resolverPropuesta(p.id, props.propuesta!, false);
                  props.setPropuesta(null);
                  setInfo(null);
                })
              }
            >
              Rechazar
            </button>
          </div>
          {info?.modo === "restaurar" && (
            <p className="nota">Tras aceptar, ve a la pestaña Fondo para obtener el PNG transparente.</p>
          )}
        </>
      ) : (
        <>
          <label>
            Tipo
            <select value={modo} onChange={(e) => setModo(e.target.value as "restaurar" | "retoque")}>
              <option value="restaurar">Restauración de estudio (como ChatGPT)</option>
              <option value="retoque">Retoque con instrucciones</option>
            </select>
          </label>
          <label>
            Modelo
            <select value={modelo} onChange={(e) => setModelo(e.target.value)}>
              <option value="gpt-image-2">gpt-image-2 (más reciente)</option>
              <option value="gpt-image-1.5">gpt-image-1.5</option>
              <option value="gpt-image-1">gpt-image-1 (fidelidad de entrada alta)</option>
            </select>
          </label>
          <label>
            {modo === "restaurar" ? "Instrucciones adicionales (opcional)" : "Instrucciones"}
            <textarea
              rows={3}
              value={instrucciones}
              onChange={(e) => setInstrucciones(e.target.value)}
              placeholder={modo === "restaurar" ? "p. ej. Mantén el texto rojo «ELIXIR» exactamente igual" : "p. ej. Elimina el polvo del cristal sin cambiar nada más"}
            />
          </label>
          {modo === "retoque" && (
            <label className="check">
              <input type="checkbox" checked={usarRegion} disabled={!props.region} onChange={(e) => setUsarRegion(e.target.checked)} />
              Limitar a la región seleccionada
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={consentimiento} onChange={(e) => setConsentimiento(e.target.checked)} />
            Autorizo enviar esta imagen al servicio externo (con coste)
          </label>
          <button
            className="primario"
            disabled={!consentimiento || (modo === "retoque" && instrucciones.length < 3)}
            onClick={() =>
              props.ejecutar("generativo", async () => {
                const r = await api.generativo(p.id, {
                  modo,
                  modelo,
                  instrucciones,
                  consentimiento,
                  region: usarRegion && modo === "retoque" ? props.region : undefined,
                });
                setInfo(r.info);
                props.setPropuesta(r.token);
                props.setModo("comparar");
              })
            }
          >
            {modo === "restaurar" ? "Restaurar con IA" : "Generar propuesta"}
          </button>
          <p className="nota">Tarda entre 30 s y 2 min.</p>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Exportar
export function PanelExportar({ proyecto: p, setError, onExportado }: { proyecto: Proyecto; setError: (e: string) => void; onExportado: () => void }) {
  const [formato, setFormato] = useState("png");
  const [ancho, setAncho] = useState<number | "">("");
  const [alto, setAlto] = useState<number | "">("");
  const [margen, setMargen] = useState(0);
  const [colorFondo, setColorFondo] = useState("#ffffff");
  const [info, setInfo] = useState<Record<string, any> | null>(null);
  const [cargando, setCargando] = useState(false);
  const [w, h] = p.tamano_actual;

  const descargar = async () => {
    setCargando(true);
    try {
      const r = await api.exportar(p.id, {
        formato,
        ancho: ancho || undefined,
        alto: alto || undefined,
        margen,
        color_fondo: colorFondo,
      });
      setInfo(r.info);
      const url = URL.createObjectURL(r.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.nombre;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      onExportado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="panel">
      <h3>
        Exportar <Etiqueta />
      </h3>
      <label>
        Formato
        <select value={formato} onChange={(e) => setFormato(e.target.value)}>
          <option value="png">PNG con transparencia (recomendado)</option>
          <option value="webp">WebP sin pérdida con transparencia</option>
          <option value="jpg">JPG con fondo de color</option>
        </select>
      </label>
      {formato === "jpg" && (
        <label>
          Color de fondo del JPG
          <input type="color" value={colorFondo} onChange={(e) => setColorFondo(e.target.value)} />
        </label>
      )}
      <div className="rejilla">
        <label>
          Ancho (px)
          <input type="number" placeholder={String(w)} value={ancho} onChange={(e) => setAncho(e.target.value ? +e.target.value : "")} />
        </label>
        <label>
          Alto (px)
          <input type="number" placeholder={String(h)} value={alto} onChange={(e) => setAlto(e.target.value ? +e.target.value : "")} />
        </label>
        <label>
          Margen (px)
          <input type="number" min={0} value={margen} onChange={(e) => setMargen(Math.max(0, +e.target.value))} />
        </label>
      </div>
      <p className="nota">
        Tamaño actual {w} × {h} px. Si indicas ancho y alto, el producto se encaja sin deformarse ni recortarse.
      </p>
      <button className="primario" onClick={descargar} disabled={cargando}>
        {cargando ? "Exportando…" : "Descargar"}
      </button>
      {info && (
        <div className="resultado-export">
          <p>
            <strong>
              {info.ancho} × {info.alto} px · {formatoBytes(info.bytes)} · {String(info.formato).toUpperCase()}
            </strong>
          </p>
          <ul>
            <li className={info.abre_correctamente ? "ok" : "mal"}>El archivo se abre correctamente</li>
            {formato !== "jpg" && <li className={info.canal_alfa ? "ok" : "mal"}>Canal alfa real</li>}
            {info["exterior_transparente_%"] !== undefined && (
              <li className={info["exterior_transparente_%"] > 99 ? "ok" : "mal"}>
                Exterior transparente: {info["exterior_transparente_%"]}%
              </li>
            )}
            {info.producto_toca_borde !== undefined && (
              <li className={!info.producto_toca_borde ? "ok" : "mal"}>
                {info.producto_toca_borde ? "El producto toca el borde" : "Producto completo dentro del lienzo"}
              </li>
            )}
            <li className={info.perfil_icc_conservado ? "ok" : ""}>
              Perfil de color {info.perfil_icc_conservado ? "conservado" : "no presente en el original (sRGB)"}
            </li>
          </ul>
          {info.aviso_ampliacion && <p className="aviso">{info.aviso_ampliacion}</p>}
          {(info.errores as string[] | undefined)?.map((e) => (
            <p key={e} className="aviso">
              {e}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Historial
const NOMBRES: Record<Operacion["tipo"], string> = {
  fondo: "Eliminar fondo",
  mascara: "Pincel de máscara",
  mejora: "Mejora de calidad",
  texto: "Cambio de texto",
  generativo: "Retoque generativo (externo)",
};

export function Historial({ proyecto: p, ejecutar }: { proyecto: Proyecto; ejecutar: Ejecutar }) {
  return (
    <section className="panel">
      <h3>Historial</h3>
      <div className="fila">
        <button disabled={p.puntero === 0} onClick={() => ejecutar("", () => api.deshacer(p.id))}>
          ↶ Deshacer
        </button>
        <button disabled={p.puntero >= p.total_estados - 1} onClick={() => ejecutar("", () => api.rehacer(p.id))}>
          ↷ Rehacer
        </button>
        <button disabled={p.puntero === 0} onClick={() => ejecutar("", () => api.ir(p.id, 0))}>
          Restaurar original
        </button>
      </div>
      <ol className="historial">
        <li className={p.puntero === 0 ? "actual" : ""}>
          <button onClick={() => ejecutar("", () => api.ir(p.id, 0))}>Original ({p.analisis.ancho} × {p.analisis.alto})</button>
        </li>
        {p.operaciones.map((o, i) => (
          <li key={i} className={`${p.puntero === i + 1 ? "actual" : ""} ${i + 1 > p.puntero ? "deshecha" : ""}`}>
            <button onClick={() => ejecutar("", () => api.ir(p.id, i + 1))}>
              {NOMBRES[o.tipo]}
              {o.tipo === "texto" && ` → «${o.parametros.texto}»`}
              {o.tipo === "mejora" && ` (${o.parametros.modo}, ×${o.parametros.escala})`}
              <small>{o.info.ejecucion === "externa" ? " · externo" : " · local"}</small>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ------------------------------------------------------------------ Informe
export function PanelInforme({ proyecto: p, setError }: { proyecto: Proyecto; setError: (e: string) => void }) {
  const [inf, setInf] = useState<Informe | null>(null);
  const [version, setVersion] = useState("");
  const cargar = async () => {
    try {
      setInf(await api.informe(p.id));
      setVersion(p.version);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="panel">
      <h3>Informe de calidad</h3>
      <button onClick={cargar}>{inf ? "Actualizar informe" : "Generar informe"}</button>
      {inf && (
        <>
          {version !== p.version && <p className="aviso">La imagen cambió desde este informe: actualízalo.</p>}
          <ul className="informe">
            {inf.comprobaciones.map((c) => (
              <li key={c.comprobacion} className={c.ok ? "ok" : "mal"}>
                <strong>{c.comprobacion}</strong>
                <span>{c.detalle}</span>
              </li>
            ))}
          </ul>
          <p className="nota">{inf.nota}</p>
        </>
      )}
    </section>
  );
}
