"""Arma combinadas a partir de las selecciones candidatas de cada partido."""
from collections import Counter

# (nombre, prob. mínima por selección, prob. máxima, cantidad de selecciones, categorías permitidas)
TIPOS = [
    ("Segura", 0.80, 0.93, 3, None),
    ("Media", 0.66, 0.82, 4, None),
    ("Arriesgada", 0.45, 0.68, 4, None),
    ("Especial atajadas y remates", 0.70, 0.90, 3, {"atajadas", "remates"}),
]
TIPO_PICANTE = ("Especial partido picante", 0.64, 0.88, 3, {"faltas", "tarjetas", "quites"})


def _armar(candidatos, nombre, p_min, p_max, cantidad, categorias, max_por_partido):
    elegidas, usados, por_partido, por_mercado = [], set(), Counter(), Counter()
    pool = [c for c in candidatos if p_min <= c["prob"] <= p_max
            and (categorias is None or c["categoria"] in categorias)]
    pool.sort(key=lambda c: -c["puntaje"])
    for c in pool:
        clave = (c["fixture"], c["sujeto"], c["categoria"])
        if clave in usados or por_partido[c["fixture"]] >= max_por_partido:
            continue
        if por_mercado[c["mercado"]] >= 2:  # variedad: no más de 2 del mismo mercado
            continue
        elegidas.append(c)
        usados.add(clave)
        por_partido[c["fixture"]] += 1
        por_mercado[c["mercado"]] += 1
        if len(elegidas) == cantidad:
            break
    if len(elegidas) < 2:
        return None
    prob = 1.0
    for c in elegidas:
        prob *= c["prob"]
    return {"nombre": nombre, "selecciones": elegidas, "prob": prob, "cuota_justa": 1 / prob,
            "mismo_partido": any(v > 1 for v in por_partido.values())}


def armar_combinadas(analisis):
    candidatos = [c for a in analisis for c in a.get("candidatos", [])]
    partidos = len({c["fixture"] for c in candidatos})
    max_por_partido = 2 if partidos >= 3 else (3 if partidos == 2 else 4)
    resultado = []
    for nombre, p_min, p_max, cantidad, categorias in TIPOS:
        comb = _armar(candidatos, nombre, p_min, p_max, cantidad, categorias, max_por_partido)
        if comb:
            resultado.append(comb)

    picantes = {a["id"] for a in analisis if a.get("picante", {}).get("es")}
    if picantes:
        de_picantes = [c for c in candidatos if c["fixture"] in picantes]
        tope = 2 if len(picantes) >= 3 else (3 if len(picantes) == 2 else 4)
        comb = _armar(de_picantes, *TIPO_PICANTE, tope)
        if comb:
            resultado.append(comb)
    return resultado
