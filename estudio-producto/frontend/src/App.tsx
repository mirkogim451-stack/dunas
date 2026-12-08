import { useEffect, useRef, useState } from "react";
import { api, formatoBytes, type EstadoServicios, type Proyecto, type Region, type TextoDetectado, type Trazo } from "./api";
import {
  Historial,
  PanelExportar,
  PanelFondo,
  PanelGenerativo,
  PanelInforme,
  PanelMejora,
  PanelTexto,
  Progreso,
} from "./components/Paneles";
import { Visor, type FondoVista, type Herramienta, type ModoVista, type PuntoSam } from "./components/Visor";

type Pestana = "fondo" | "mejora" | "texto" | "generativo" | "exportar";

export default function App() {
  const [servicios, setServicios] = useState<EstadoServicios | null>(null);
  const [proyecto, setProyecto] = useState<Proyecto | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoVista>("resultado");
  const [fondoVista, setFondoVista] = useState<FondoVista>("cuadricula");
  const [pestana, setPestana] = useState<Pestana>("fondo");
  const [herramienta, setHerramienta] = useState<Herramienta>("ninguna");
  const [pincel, setPincel] = useState<{ modo: Trazo["modo"]; radio: number }>({ modo: "conservar", radio: 12 });
  const [trazos, setTrazos] = useState<Trazo[]>([]);
  const [region, setRegion] = useState<Region | null>(null);
  const [textos, setTextos] = useState<TextoDetectado[]>([]);
  const [puntos, setPuntos] = useState<PuntoSam[]>([]);
  const [propuesta, setPropuesta] = useState<string | null>(null);
  const [exportado, setExportado] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.estado().then(setServicios).catch((e) => setError(e.message));
    // Recupera el proyecto de la URL (#p=<id>) para no perder el trabajo al recargar.
    const id = /p=([a-f0-9]+)/.exec(location.hash)?.[1];
    if (id) api.obtener(id).then(setProyecto).catch(() => history.replaceState(null, "", location.pathname));
  }, []);

  useEffect(() => {
    if (proyecto) history.replaceState(null, "", `#p=${proyecto.id}`);
  }, [proyecto?.id]);

  // Atajos de teclado: Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!proyecto || !(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches("input, textarea")) return;
      if (e.key.toLowerCase() === "z" && proyecto.puntero > 0) ejecutar("", () => api.deshacer(proyecto.id));
      if (e.key.toLowerCase() === "y" && proyecto.puntero < proyecto.total_estados - 1) ejecutar("", () => api.rehacer(proyecto.id));
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });

  const ejecutar = async (etiqueta: string, fn: () => Promise<Proyecto | void>) => {
    setError("");
    setOcupado(etiqueta || "historial");
    try {
      const r = await fn();
      if (r) {
        setProyecto(r);
        setExportado(false);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const subir = (archivo?: File) => {
    if (!archivo) return;
    if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) {
      setError("Formato no admitido. Usa JPG, PNG o WebP.");
      return;
    }
    if (servicios && archivo.size > servicios.limites.max_upload_mb * 1024 * 1024) {
      setError(`El archivo supera ${servicios.limites.max_upload_mb} MB.`);
      return;
    }
    setTrazos([]);
    setRegion(null);
    setTextos([]);
    setPuntos([]);
    setPropuesta(null);
    setModo("resultado");
    ejecutar("analisis", () => api.subir(archivo));
  };

  const a = proyecto?.analisis;

  return (
    <div className="app">
      <header>
        <h1>Estudio de Producto</h1>
        <p>Fondo transparente real, mejora fiel al original y edición precisa de textos.</p>
        {proyecto && (
          <button className="secundario" onClick={() => entrada.current?.click()}>
            Cargar otra imagen
          </button>
        )}
      </header>

      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          subir(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && (
        <div className="error" role="alert">
          {error}
          <button onClick={() => setError("")} aria-label="Cerrar">
            ×
          </button>
        </div>
      )}

      {!proyecto ? (
        <div
          className={`carga ${arrastrando ? "arrastrando" : ""}`}
          onClick={() => entrada.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastrando(false);
            subir(e.dataTransfer.files[0]);
          }}
        >
          <strong>{ocupado ? "Analizando imagen…" : "Arrastra aquí la fotografía del producto"}</strong>
          <span>o haz clic para elegirla · JPG, PNG o WebP · máx. {servicios?.limites.max_upload_mb ?? 40} MB</span>
          <span className="nota">Todo se procesa en este equipo salvo que actives el retoque generativo externo.</span>
        </div>
      ) : (
        <main>
          <div className="zona-visor">
            <Progreso proyecto={proyecto} activa={ocupado} exportado={exportado} />
            <div className="barra">
              <div className="segmentado" role="tablist">
                {(
                  [
                    ["resultado", propuesta ? "Propuesta" : "Resultado"],
                    ["original", "Original"],
                    ["comparar", "Antes / después"],
                    ["diferencias", "Diferencias"],
                  ] as [ModoVista, string][]
                ).map(([m, t]) => (
                  <button key={m} className={modo === m ? "activo" : ""} onClick={() => setModo(m)}>
                    {t}
                  </button>
                ))}
              </div>
              <label className="fondo-selector">
                Fondo de vista
                <select value={fondoVista} onChange={(e) => setFondoVista(e.target.value as FondoVista)}>
                  <option value="cuadricula">Cuadrícula</option>
                  <option value="blanco">Blanco</option>
                  <option value="gris">Gris</option>
                  <option value="negro">Negro</option>
                </select>
              </label>
            </div>
            <div className={ocupado ? "cargando" : ""}>
              <Visor
                proyecto={proyecto}
                modo={modo}
                fondoVista={fondoVista}
                herramienta={herramienta}
                pincel={pincel}
                trazos={trazos}
                onTrazos={setTrazos}
                region={region}
                onRegion={setRegion}
                textos={pestana === "texto" ? textos : []}
                puntos={puntos}
                onPuntos={setPuntos}
                propuesta={propuesta ? api.urlPropuesta(proyecto.id, propuesta) : null}
              />
              {ocupado && <div className="spinner">Procesando…</div>}
            </div>
            <p className="nota">
              La cuadrícula es sólo una ayuda visual: nunca se incluye en el archivo exportado.{" "}
              {herramienta !== "ninguna" && `Herramienta activa: ${herramienta}.`}
            </p>
            {a && (
              <details className="analisis">
                <summary>
                  Análisis de la imagen: {a.ancho} × {a.alto} px · {a.formato} · {formatoBytes(a.bytes)}
                </summary>
                <ul>
                  <li>Modo original: {a.modo_original}</li>
                  <li>Orientación EXIF: {a.orientacion_corregida ? "corregida" : "correcta"}</li>
                  <li>Perfil de color: {a.tiene_perfil_icc ? a.nombre_perfil_icc : "sin perfil (se asume sRGB)"}</li>
                  <li>Transparencia previa: {a.tiene_transparencia ? "sí" : "no"}</li>
                  <li>
                    Fondo estimado: rgb({a.color_fondo_estimado.join(", ")}) ·{" "}
                    {a.uniformidad_fondo < 8 ? "uniforme (estudio)" : "con variaciones"}
                  </li>
                  <li>
                    Nitidez (varianza laplaciana): {a.nitidez_laplaciana} · ruido estimado: {a.ruido_estimado}
                  </li>
                </ul>
              </details>
            )}
          </div>

          <aside>
            <nav className="pestanas">
              {(
                [
                  ["fondo", "Fondo"],
                  ["mejora", "Calidad"],
                  ["texto", "Texto"],
                  ["generativo", "IA generativa"],
                  ["exportar", "Exportar"],
                ] as [Pestana, string][]
              ).map(([k, t]) => (
                <button
                  key={k}
                  className={pestana === k ? "activo" : ""}
                  onClick={() => {
                    setPestana(k);
                    setHerramienta("ninguna");
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
            {pestana === "fondo" && (
              <PanelFondo
                proyecto={proyecto}
                ejecutar={ejecutar}
                trazos={trazos}
                setTrazos={setTrazos}
                pincel={pincel}
                setPincel={setPincel}
                puntos={puntos}
                setPuntos={setPuntos}
                herramienta={herramienta}
                setHerramienta={(h) => {
                  setHerramienta(h);
                  if (h !== "ninguna") setModo("resultado");
                }}
              />
            )}
            {pestana === "mejora" && <PanelMejora proyecto={proyecto} ejecutar={ejecutar} servicios={servicios} />}
            {pestana === "texto" && (
              <PanelTexto
                proyecto={proyecto}
                ejecutar={ejecutar}
                servicios={servicios}
                region={region}
                setRegion={setRegion}
                textos={textos}
                setTextos={setTextos}
                setHerramienta={(h) => {
                  setHerramienta(h);
                  if (h !== "ninguna") setModo("resultado");
                }}
                setError={setError}
              />
            )}
            {pestana === "generativo" && (
              <PanelGenerativo
                proyecto={proyecto}
                servicios={servicios}
                ejecutar={ejecutar}
                region={region}
                propuesta={propuesta}
                setPropuesta={setPropuesta}
                setModo={setModo}
              />
            )}
            {pestana === "exportar" && (
              <>
                <PanelExportar proyecto={proyecto} setError={setError} onExportado={() => setExportado(true)} />
                <PanelInforme proyecto={proyecto} setError={setError} />
              </>
            )}
            <Historial proyecto={proyecto} ejecutar={ejecutar} />
          </aside>
        </main>
      )}
    </div>
  );
}
