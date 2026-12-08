import { useRef, useState, type PointerEvent } from "react";
import { api, type Proyecto, type Region, type TextoDetectado, type Trazo } from "../api";

export type ModoVista = "resultado" | "original" | "comparar" | "diferencias";
export type Herramienta = "ninguna" | "pincel" | "region" | "puntos";
export type FondoVista = "cuadricula" | "blanco" | "negro" | "gris";

export interface PuntoSam {
  x: number;
  y: number;
  conservar: boolean;
}

interface Props {
  proyecto: Proyecto;
  modo: ModoVista;
  fondoVista: FondoVista;
  herramienta: Herramienta;
  pincel: { modo: Trazo["modo"]; radio: number };
  trazos: Trazo[];
  onTrazos: (t: Trazo[]) => void;
  region: Region | null;
  onRegion: (r: Region | null) => void;
  textos: TextoDetectado[];
  puntos: PuntoSam[];
  onPuntos: (p: PuntoSam[]) => void;
  propuesta?: string | null;
}

/**
 * Muestra la imagen y las herramientas de edición. Todas las coordenadas de los
 * trazos, regiones y puntos se expresan en píxeles de la imagen ORIGINAL (el SVG
 * superpuesto usa ese sistema mediante su viewBox), aunque se haya ampliado.
 */
export function Visor(p: Props) {
  const { ancho, alto } = p.proyecto.analisis;
  const svg = useRef<SVGSVGElement>(null);
  const [corte, setCorte] = useState(50);
  const [arrastre, setArrastre] = useState<{ x: number; y: number } | null>(null);
  const [trazoActual, setTrazoActual] = useState<Trazo | null>(null);

  const coords = (e: PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * ancho;
    const y = ((e.clientY - r.top) / r.height) * alto;
    return [Math.max(0, Math.min(ancho, x)), Math.max(0, Math.min(alto, y))];
  };

  const abajo = (e: PointerEvent<SVGSVGElement>) => {
    if (p.herramienta === "ninguna") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = coords(e);
    if (p.herramienta === "pincel") setTrazoActual({ ...p.pincel, puntos: [[x, y]] });
    if (p.herramienta === "region") {
      setArrastre({ x, y });
      p.onRegion({ x, y, w: 1, h: 1 });
    }
    if (p.herramienta === "puntos") p.onPuntos([...p.puntos, { x, y, conservar: !e.shiftKey && e.button !== 2 }]);
  };
  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const [x, y] = coords(e);
    if (trazoActual) setTrazoActual({ ...trazoActual, puntos: [...trazoActual.puntos, [x, y]] });
    if (arrastre)
      p.onRegion({ x: Math.min(x, arrastre.x), y: Math.min(y, arrastre.y), w: Math.abs(x - arrastre.x), h: Math.abs(y - arrastre.y) });
  };
  const arriba = () => {
    if (trazoActual) p.onTrazos([...p.trazos, trazoActual]);
    setTrazoActual(null);
    setArrastre(null);
  };

  const resultado = p.propuesta ?? api.urlImagen(p.proyecto);
  const trazosVisibles = trazoActual ? [...p.trazos, trazoActual] : p.trazos;
  const grosor = Math.max(1.5, ancho / 400);

  return (
    <div className={`visor fondo-${p.fondoVista}`}>
      <div className="lienzo" style={{ aspectRatio: `${ancho} / ${alto}`, maxWidth: `calc(78vh * ${ancho / alto})` }}>
        {p.modo === "original" && <img src={api.urlOriginal(p.proyecto)} alt="Imagen original" />}
        {p.modo === "resultado" && <img src={resultado} alt="Resultado" />}
        {p.modo === "diferencias" && <img src={api.urlDiferencias(p.proyecto)} alt="Mapa de diferencias" />}
        {p.modo === "comparar" && (
          <>
            <img src={api.urlOriginal(p.proyecto)} alt="Antes" />
            <img src={resultado} alt="Después" style={{ clipPath: `inset(0 0 0 ${corte}%)` }} />
            <div className="separador" style={{ left: `${corte}%` }}>
              <span>Antes</span>
              <span>Después</span>
            </div>
            <input
              className="deslizador"
              type="range"
              min={0}
              max={100}
              value={corte}
              onChange={(e) => setCorte(+e.target.value)}
              aria-label="Comparar antes y después"
            />
          </>
        )}
        {p.modo !== "comparar" && (
          <svg
            ref={svg}
            viewBox={`0 0 ${ancho} ${alto}`}
            className={`capa herr-${p.herramienta}`}
            onPointerDown={abajo}
            onPointerMove={mover}
            onPointerUp={arriba}
            onContextMenu={(e) => p.herramienta === "puntos" && e.preventDefault()}
          >
            {trazosVisibles.map((t, i) =>
              t.puntos.length === 1 ? (
                <circle key={i} cx={t.puntos[0][0]} cy={t.puntos[0][1]} r={t.radio} className={`trazo ${t.modo}`} />
              ) : (
                <polyline
                  key={i}
                  points={t.puntos.map((q) => q.join(",")).join(" ")}
                  strokeWidth={t.radio * 2}
                  className={`trazo ${t.modo}`}
                />
              ),
            )}
            {p.textos.map((t, i) => (
              <rect
                key={i}
                x={t.x}
                y={t.y}
                width={t.w}
                height={t.h}
                className="caja-ocr"
                strokeWidth={grosor}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  p.onRegion({ x: t.x, y: t.y, w: t.w, h: t.h });
                }}
              >
                <title>{`${t.texto} (${Math.round(t.confianza * 100)}%)`}</title>
              </rect>
            ))}
            {p.region && (
              <rect x={p.region.x} y={p.region.y} width={p.region.w} height={p.region.h} className="region" strokeWidth={grosor} />
            )}
            {p.puntos.map((q, i) => (
              <circle key={i} cx={q.x} cy={q.y} r={grosor * 4} className={q.conservar ? "punto conservar" : "punto eliminar"} />
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
