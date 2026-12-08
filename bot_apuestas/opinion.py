"""Lee una combinada escrita por el usuario y opina sobre cada selección."""
import re

from modelo import DISPERSION, NOMBRE_MERCADO, normalizar, prob_mas_de

# Palabras que puede usar el usuario -> mercado (se buscan en este orden)
PALABRAS = [
    (("remates al arco", "remate al arco", "tiros al arco", "tiro al arco", "al arco", "a puerta"), "remates_arco"),
    (("atajada", "salvada", "paradas", "parada"), "atajadas"),
    (("remate", "tiro", "disparo"), "remates"),
    (("faltas cometidas", "falta cometida", "comete"), "faltas_cometidas"),
    (("faltas recibidas", "falta recibida", "recibe"), "faltas_recibidas"),
    (("falta",), "faltas"),
    (("quite", "entrada", "barrida", "tackle"), "quites"),
    (("corner", "tiro de esquina", "esquina"), "corners"),
    (("tarjeta", "amarilla"), "tarjetas"),
    (("gol",), "goles"),
]
PATRON = re.compile(r"^(.*?)(?:^|\s)(mas de|mas|over|\+|menos de|menos|under)\s*(\d+(?:[.,]\d+)?)\s+(.+?)"
                    r"(?:\s+(?:@|cuota|a)?\s*(\d+(?:[.,]\d+)?))?$")


def leer_linea(texto):
    t = normalizar(texto).replace("-", " ")
    m = PATRON.match(t)
    if not m:
        return None
    sujeto, direccion, linea, resto, cuota = m.groups()
    mercado = None
    for palabras, clave in PALABRAS:
        if any(p in resto for p in palabras):
            mercado = clave
            break
    if not mercado:
        return None
    linea = float(linea.replace(",", "."))
    if linea == int(linea):
        linea += 0.5 if direccion.startswith(("mas", "over", "+")) else -0.5  # "más de 2" = 2.5 / "menos de 3" = 2.5
    return {"texto": texto.strip(), "sujeto": sujeto.strip(), "abajo": direccion.startswith(("menos", "under")),
            "linea": linea, "mercado": mercado, "totales": "total" in resto or "partido" in sujeto,
            "cuota": float(cuota.replace(",", ".")) if cuota else None}


def _buscar(sel, analisis):
    """Devuelve (partido, tipo, lado, fila_jugador, nombre) o un texto de error."""
    sujeto = sel["sujeto"].replace("partido", "").replace("total", "").strip()
    if sel["totales"] or not sujeto:
        candidatos = [a for a in analisis if sujeto and (sujeto in normalizar(a["local"]) or sujeto in normalizar(a["visitante"]))]
        if not sujeto and len(analisis) == 1:
            candidatos = analisis
        if len(candidatos) == 1:
            return candidatos[0], "partido", None, None, "Partido"
        return "No sé de qué partido hablás: escribí, por ejemplo, 'partido boca más 24.5 faltas'."

    for a in analisis:
        for lado, equipo in (("L", a["local"]), ("V", a["visitante"])):
            if sujeto in normalizar(equipo) or normalizar(equipo) in sujeto:
                return a, "equipo", lado, None, equipo
    encontrados = []
    for a in analisis:
        for lado in ("L", "V"):
            for j in a.get("jugadores", {}).get(lado, []):
                nombre = normalizar(j["nombre"])
                if sujeto in nombre or all(p in nombre for p in sujeto.split()):
                    encontrados.append((a, "jugador", lado, j, j["nombre"]))
    if len(encontrados) == 1:
        return encontrados[0]
    if len(encontrados) > 1:
        return "Hay varios jugadores con ese nombre: " + ", ".join(e[4] for e in encontrados) + ". Escribí el nombre completo."
    return (f"No encontré a '{sel['sujeto']}' entre los probables titulares de los partidos analizados "
            "(si es suplente, el bot no lo tiene en cuenta).")


def _lambda(a, tipo, lado, fila, mercado):
    if tipo == "jugador":
        if mercado in ("faltas", "tarjetas", "corners"):
            mercado = {"faltas": "faltas_cometidas"}.get(mercado, mercado)
        if mercado not in fila:
            return None, None, mercado
        return fila[mercado], DISPERSION["atajadas"] if mercado == "atajadas" else DISPERSION["jugador"], mercado
    if mercado in ("faltas_cometidas", "faltas_recibidas"):
        mercado = "faltas"
    if mercado not in DISPERSION or mercado == "jugador":
        return None, None, mercado
    e = a["esperado"]
    if tipo == "equipo":
        return e[lado][mercado], DISPERSION[mercado], mercado
    k = DISPERSION[mercado]
    return e["L"][mercado] + e["V"][mercado], k * 2 if k else None, mercado


def evaluar(textos, analisis):
    analisis = [a for a in analisis if "esperado" in a]
    selecciones, errores = [], []
    for texto in textos:
        sel = leer_linea(texto)
        if not sel:
            errores.append(f"'{texto}': no la entendí. Ejemplo: 'Mbappé más 0.5 remates al arco 1.45'")
            continue
        r = _buscar(sel, analisis)
        if isinstance(r, str):
            errores.append(f"'{texto}': {r}")
            continue
        a, tipo, lado, fila, nombre = r
        lam, k, mercado = _lambda(a, tipo, lado, fila, sel["mercado"])
        if lam is None:
            errores.append(f"'{texto}': el bot no calcula ese mercado para {nombre}.")
            continue
        p = prob_mas_de(lam, sel["linea"], k)
        if sel["abajo"]:
            p = 1 - p
        sel.update({"partido": a["nombre"], "fixture": a["id"], "nombre": nombre, "esperado": lam,
                    "prob": p, "cuota_justa": 1 / p if p > 0 else 999,
                    "descripcion": f'{nombre}: {"menos" if sel["abajo"] else "más"} de {sel["linea"]} {NOMBRE_MERCADO[mercado]}'})

        # Valor contra la cuota de la casa
        if sel["cuota"]:
            sel["valor"] = p * sel["cuota"] - 1
            if sel["valor"] >= 0.05:
                sel["veredicto"] = "Tiene valor: la casa paga más de lo que debería"
            elif sel["valor"] > -0.05:
                sel["veredicto"] = "Cuota justa: ni buena ni mala"
            else:
                sel["veredicto"] = "Mala cuota: la casa paga menos de lo que vale"
        else:
            sel["veredicto"] = f"Aceptala solo si te pagan más de {sel['cuota_justa']:.2f}"
        if p < 0.5:
            sel["veredicto"] += " · Riesgosa: sale menos de la mitad de las veces"

        # Alternativa más segura con la misma idea
        if p < 0.70:
            paso = 1 if sel["abajo"] else -1
            linea = sel["linea"] + paso
            while 0 < linea < 60:
                p2 = prob_mas_de(lam, linea, k)
                p2 = 1 - p2 if sel["abajo"] else p2
                if p2 >= 0.75:
                    sel["alternativa"] = f'{"menos" if sel["abajo"] else "más"} de {linea} ({p2 * 100:.0f}%, cuota justa {1 / p2:.2f})'
                    break
                linea += paso
        selecciones.append(sel)

    resultado = {"selecciones": selecciones, "errores": errores}
    if not selecciones:
        return resultado
    prob = 1.0
    for s in selecciones:
        prob *= s["prob"]
    resultado["prob"] = prob
    resultado["cuota_justa"] = 1 / prob if prob > 0 else 999
    if all(s["cuota"] for s in selecciones):
        cuota = 1.0
        for s in selecciones:
            cuota *= s["cuota"]
        resultado["cuota_casa"] = cuota
        resultado["valor"] = prob * cuota - 1
    peor = min(selecciones, key=lambda s: s.get("valor", s["prob"] - 1) if s["cuota"] else s["prob"] - 1)
    resultado["mas_floja"] = peor
    partidos = [s["fixture"] for s in selecciones]
    resultado["mismo_partido"] = len(partidos) != len(set(partidos))

    if "valor" in resultado:
        v = resultado["valor"]
        resultado["opinion"] = (f"Buena combinada: por cada $100 apostados, a la larga ganarías unos ${v * 100:.0f}." if v >= 0.05
                                else f"Combinada pareja: la cuota es más o menos lo que vale." if v > -0.05
                                else f"No conviene: por cada $100 apostados, a la larga perderías unos ${-v * 100:.0f}.")
    else:
        resultado["opinion"] = (f"Probabilidad total {prob * 100:.0f}%. Jugala solo si la cuota total supera "
                                f"{resultado['cuota_justa']:.2f}.")
    if len(selecciones) > 2 and (peor["prob"] < 0.6 or peor.get("valor", 0) < -0.05):
        resultado["opinion"] += f" La sacaría a '{peor['texto']}', que es la más floja."
    return resultado


def imprimir(r):
    print("\n" + "=" * 60 + "\n   OPINIÓN SOBRE TU COMBINADA\n" + "=" * 60)
    for e in r["errores"]:
        print(f"  ! {e}")
    for s in r["selecciones"]:
        cuota = f" · tu cuota {s['cuota']:.2f}" if s["cuota"] else ""
        print(f"\n  {s['descripcion']}  ({s['partido']})")
        print(f"     Probabilidad {s['prob'] * 100:.0f}% · cuota justa {s['cuota_justa']:.2f}{cuota} · esperado {s['esperado']:.1f}")
        print(f"     -> {s['veredicto']}")
        if s.get("alternativa"):
            print(f"     Más seguro: {s['alternativa']}")
    if r["selecciones"]:
        extra = f" · cuota de tu casa {r['cuota_casa']:.2f}" if "cuota_casa" in r else ""
        print(f"\n  TOTAL: probabilidad {r['prob'] * 100:.0f}% · cuota justa {r['cuota_justa']:.2f}{extra}")
        print(f"  {r['opinion']}")
        if r["mismo_partido"]:
            print("  Ojo: hay selecciones del mismo partido; se calcularon como independientes.")
