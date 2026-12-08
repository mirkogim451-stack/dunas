"""Modelo estadístico: perfiles de equipos y jugadores, valores esperados y probabilidades."""
import math
import unicodedata

# Clásicos y partidos calientes conocidos (nombres como los da la API, en minúscula y sin tildes).
CLASICOS = [
    ("boca juniors", "river plate"), ("racing club", "independiente"),
    ("rosario central", "newells old boys"), ("san lorenzo", "huracan"),
    ("estudiantes l.p.", "gimnasia l.p."), ("velez sarsfield", "huracan"),
    ("real madrid", "barcelona"), ("real madrid", "atletico madrid"), ("sevilla", "real betis"),
    ("barcelona", "espanyol"), ("athletic club", "real sociedad"), ("valencia", "levante"),
    ("inter", "ac milan"), ("as roma", "lazio"), ("juventus", "torino"), ("juventus", "inter"),
    ("napoli", "juventus"), ("paris saint germain", "marseille"), ("lyon", "saint etienne"),
    ("nice", "monaco"), ("arsenal", "tottenham"), ("liverpool", "everton"),
    ("manchester united", "manchester city"), ("liverpool", "manchester united"),
    ("chelsea", "tottenham"), ("arsenal", "chelsea"), ("newcastle", "sunderland"),
]

STATS_EQUIPO = {
    "Total Shots": "remates", "Shots on Goal": "remates_arco", "Fouls": "faltas",
    "Corner Kicks": "corners", "Yellow Cards": "amarillas", "Red Cards": "rojas",
    "Goalkeeper Saves": "atajadas", "expected_goals": "xg",
}

# Dispersión (más chico = más impredecible) para la binomial negativa.
DISPERSION = {"remates": 14, "remates_arco": 10, "faltas": 22, "corners": 9, "tarjetas": 7,
              "atajadas": 9, "quites": 12, "goles": None, "jugador": 5}

NOMBRE_MERCADO = {
    "atajadas": "atajadas", "remates": "remates", "remates_arco": "remates al arco",
    "faltas_cometidas": "faltas cometidas", "faltas_recibidas": "faltas recibidas",
    "quites": "quites (entradas)", "faltas": "faltas", "corners": "corners", "tarjetas": "tarjetas",
    "goles": "goles", "resultado": "resultado",
}
CATEGORIA = {"atajadas": "atajadas", "remates": "remates", "remates_arco": "remates",
             "faltas_cometidas": "faltas", "faltas_recibidas": "faltas", "faltas": "faltas",
             "quites": "quites", "corners": "corners", "tarjetas": "tarjetas",
             "goles": "goles", "resultado": "resultado"}
LINEAS_JUGADOR = {"remates": 3, "remates_arco": 2, "faltas_cometidas": 3,
                  "faltas_recibidas": 3, "quites": 4, "atajadas": 6}


def normalizar(texto):
    t = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode()
    return t.lower().replace("'", "").strip()


def num(v):
    if v is None:
        return 0.0
    if isinstance(v, str):
        try:
            return float(v.replace("%", "").strip())
        except ValueError:
            return 0.0
    return float(v)


def media_ponderada(valores, decaimiento=0.88):
    """Promedio que le da más peso a los partidos más recientes (valores[0] = el último)."""
    if not valores:
        return 0.0
    pesos = [decaimiento ** i for i in range(len(valores))]
    return sum(v * p for v, p in zip(valores, pesos)) / sum(pesos)


# ---------------------------------------------------------------- probabilidades

def _pmf(x, lam, k):
    if k is None:
        return math.exp(-lam + x * math.log(lam) - math.lgamma(x + 1))
    p = k / (k + lam)
    return math.exp(math.lgamma(x + k) - math.lgamma(k) - math.lgamma(x + 1)
                    + k * math.log(p) + x * math.log(1 - p))


def prob_mas_de(lam, linea, k=None):
    """P(valor > linea) para líneas tipo 2.5. Binomial negativa si se da k, si no Poisson."""
    if lam <= 0:
        return 0.0
    hasta = math.floor(linea)
    acumulada = sum(_pmf(x, lam, k) for x in range(hasta + 1))
    return max(0.0, min(1.0, 1 - acumulada))


# ---------------------------------------------------------------- lectura de partidos

def _stats_partido(fx, team_id):
    """(propias, rival) del equipo en ese partido, o None si la API no trae estadísticas."""
    lista = fx.get("statistics") or []
    propias = rival = None
    for bloque in lista:
        d = {}
        for item in bloque.get("statistics") or []:
            clave = STATS_EQUIPO.get(item.get("type"))
            if clave:
                d[clave] = num(item.get("value"))
        if bloque["team"]["id"] == team_id:
            propias = d
        else:
            rival = d
    if not propias or not rival or "remates" not in propias:
        return None
    local = fx["teams"]["home"]["id"] == team_id
    propias["goles"] = fx["goals"]["home" if local else "away"] or 0
    rival["goles"] = fx["goals"]["away" if local else "home"] or 0
    for d in (propias, rival):
        d["tarjetas"] = d.get("amarillas", 0) + d.get("rojas", 0)
    rival_id = fx["teams"]["away" if local else "home"]["id"]
    propias["quites"] = sum(j["quites"] for j in jugadores_partido(fx, team_id))
    rival["quites"] = sum(j["quites"] for j in jugadores_partido(fx, rival_id))
    return propias, rival


def jugadores_partido(fx, team_id):
    for bloque in fx.get("players") or []:
        if bloque["team"]["id"] != team_id:
            continue
        for p in bloque.get("players") or []:
            s = (p.get("statistics") or [{}])[0]
            juego = s.get("games") or {}
            minutos = num(juego.get("minutes"))
            if minutos <= 0:
                continue
            yield {
                "id": p["player"]["id"], "nombre": p["player"]["name"],
                "pos": juego.get("position") or "?", "titular": not juego.get("substitute", False),
                "min": minutos,
                "remates": num((s.get("shots") or {}).get("total")),
                "remates_arco": num((s.get("shots") or {}).get("on")),
                "faltas_cometidas": num((s.get("fouls") or {}).get("committed")),
                "faltas_recibidas": num((s.get("fouls") or {}).get("drawn")),
                "quites": num((s.get("tackles") or {}).get("total")),
                "atajadas": num((s.get("goals") or {}).get("saves")),
                "amarillas": num((s.get("cards") or {}).get("yellow")),
            }


def perfil_equipo(team_id, partidos):
    """Promedios a favor / en contra y datos por jugador de los últimos partidos (partidos[0] = el más reciente)."""
    filas = [r for r in (_stats_partido(fx, team_id) for fx in partidos) if r]
    if not filas:
        return None
    claves = ["remates", "remates_arco", "faltas", "corners", "tarjetas", "atajadas", "goles", "quites", "xg"]
    favor = {k: media_ponderada([f[0].get(k, 0) for f in filas]) for k in claves}
    contra = {k: media_ponderada([f[1].get(k, 0) for f in filas]) for k in claves}
    con_xg = [f for f in filas if f[0].get("xg", 0) > 0]  # el xG no siempre viene: promedio solo donde hay
    favor["xg"] = media_ponderada([f[0]["xg"] for f in con_xg]) if len(con_xg) >= 3 else 0.0
    contra["xg"] = media_ponderada([f[1].get("xg", 0) for f in con_xg]) if len(con_xg) >= 3 else 0.0
    atajadas = sum(f[0].get("atajadas", 0) for f in filas)
    goles_recibidos = sum(f[1]["goles"] for f in filas)
    pct = atajadas / (atajadas + goles_recibidos) if atajadas + goles_recibidos else 0.7

    jugadores = {}
    for orden, fx in enumerate(partidos):
        for j in jugadores_partido(fx, team_id):
            a = jugadores.setdefault(j["id"], {
                "id": j["id"], "nombre": j["nombre"], "pos": j["pos"], "pj": 0, "tit": 0,
                "min": 0.0, "min_tit": 0.0, "ultimo": orden, "tit_ultimos3": 0,
                **{k: 0.0 for k in LINEAS_JUGADOR}, "amarillas": 0.0})
            a["pj"] += 1
            a["min"] += j["min"]
            if j["titular"]:
                a["tit"] += 1
                a["min_tit"] += j["min"]
                if orden < 3:
                    a["tit_ultimos3"] += 1
            for k in list(LINEAS_JUGADOR) + ["amarillas"]:
                a[k] += j[k]
            a["ultimo"] = min(a["ultimo"], orden)

    return {"id": team_id, "n": len(filas), "favor": favor, "contra": contra,
            "pct_atajadas": min(0.85, max(0.55, pct)), "jugadores": jugadores,
            "n_partidos": len(partidos)}


# ---------------------------------------------------------------- análisis del partido

def _esperado_equipo(propio, rival, es_local):
    f_ataque = 1.05 if es_local else 0.95
    f_faltas = 0.97 if es_local else 1.03
    e = {}
    for k, factor in (("remates", f_ataque), ("remates_arco", f_ataque), ("corners", f_ataque),
                      ("faltas", f_faltas), ("tarjetas", f_faltas), ("quites", 1.0)):
        e[k] = (propio["favor"][k] + rival["contra"][k]) / 2 * factor
    # Goles: mezcla goles reales con xG cuando lo hay (el xG es más estable)
    ataque, defensa = propio["favor"]["goles"], rival["contra"]["goles"]
    if propio["favor"]["xg"] > 0 and rival["contra"]["xg"] > 0:
        ataque = (ataque + propio["favor"]["xg"]) / 2
        defensa = (defensa + rival["contra"]["xg"]) / 2
    e["goles"] = (ataque + defensa) / 2 * (1.10 if es_local else 0.90)
    return e


def _probables_titulares(perfil, lesionados_ids, alineacion_ids):
    if alineacion_ids:
        return [j for j in perfil["jugadores"].values() if j["id"] in alineacion_ids]
    n = perfil["n_partidos"]
    titulares = [j for j in perfil["jugadores"].values()
                 if j["id"] not in lesionados_ids and j["tit"] >= max(2, n * 0.5)
                 and j["tit_ultimos3"] >= 1]
    return titulares


def _lineas_equipo(lam, k):
    base = max(1, round(lam))
    return [l + 0.5 for l in range(max(0, base - 4), base + 3)]


def analizar_partido(fx, hist_local, hist_visit, h2h, lesionados, favoritos=("atajadas", "remates")):
    local, visit = fx["teams"]["home"], fx["teams"]["away"]
    nombre = f'{local["name"]} vs {visit["name"]}'
    res = {"id": fx["fixture"]["id"], "nombre": nombre, "local": local["name"], "visitante": visit["name"],
           "liga": fx["league"]["name"], "fecha": fx["fixture"]["date"],
           "arbitro": fx["fixture"].get("referee") or "Sin confirmar",
           "estadio": (fx["fixture"].get("venue") or {}).get("name") or "", "avisos": [], "candidatos": []}

    pL, pV = perfil_equipo(local["id"], hist_local), perfil_equipo(visit["id"], hist_visit)
    if not pL or not pV:
        res["avisos"].append("La API no tiene estadísticas suficientes de uno de los equipos; se omite el partido.")
        return res
    if min(pL["n"], pV["n"]) < 4:
        res["avisos"].append(f"Pocos partidos con datos (local {pL['n']}, visitante {pV['n']}): tomalo con cuidado.")
    res["perfil"] = {"L": pL, "V": pV}

    eL, eV = _esperado_equipo(pL, pV, True), _esperado_equipo(pV, pL, False)
    eL["atajadas"] = 0.6 * eV["remates_arco"] * pL["pct_atajadas"] + 0.4 * pL["favor"]["atajadas"]
    eV["atajadas"] = 0.6 * eL["remates_arco"] * pV["pct_atajadas"] + 0.4 * pV["favor"]["atajadas"]
    res["esperado"] = {"L": eL, "V": eV}

    # Head to head
    filas_h2h = []
    for h in h2h:
        r = _stats_partido(h, h["teams"]["home"]["id"])
        fila = {"fecha": h["fixture"]["date"][:10],
                "marcador": f'{h["teams"]["home"]["name"]} {h["goals"]["home"]}-{h["goals"]["away"]} {h["teams"]["away"]["name"]}'}
        if r:
            fila["faltas"] = r[0].get("faltas", 0) + r[1].get("faltas", 0)
            fila["tarjetas"] = r[0]["tarjetas"] + r[1]["tarjetas"]
        filas_h2h.append(fila)
    res["h2h"] = filas_h2h

    # Índice "picante"
    faltas_tot, tarjetas_tot = eL["faltas"] + eV["faltas"], eL["tarjetas"] + eV["tarjetas"]
    motivos = []
    indice = 40 + (faltas_tot - 22) * 3 + (tarjetas_tot - 4.2) * 8
    par = {normalizar(local["name"]), normalizar(visit["name"])}
    if any(set(c) == par for c in CLASICOS):
        indice += 18
        motivos.append("Es un clásico")
    con_datos = [f for f in filas_h2h if "tarjetas" in f]
    if con_datos:
        prom = sum(f["tarjetas"] for f in con_datos) / len(con_datos)
        indice += (prom - 4.2) * 4
        if prom >= 5:
            motivos.append(f"En los últimos cruces promediaron {prom:.1f} tarjetas")
    if faltas_tot >= 25:
        motivos.append(f"Se esperan muchas faltas ({faltas_tot:.1f})")
    if tarjetas_tot >= 5:
        motivos.append(f"Se esperan muchas tarjetas ({tarjetas_tot:.1f})")
    indice = max(0, min(100, indice))
    picante = indice >= 60
    res["picante"] = {"indice": round(indice), "es": picante, "motivos": motivos}

    # Lesionados y alineaciones
    les = {"L": set(), "V": set()}
    nombres_les = {"L": [], "V": []}
    for item in lesionados or []:
        lado = "L" if item["team"]["id"] == local["id"] else "V"
        les[lado].add(item["player"]["id"])
        nombres_les[lado].append(f'{item["player"]["name"]} ({item["player"].get("reason") or item["player"].get("type") or ""})')
    res["lesionados"] = nombres_les
    alineaciones = {"L": set(), "V": set()}
    for bloque in fx.get("lineups") or []:
        lado = "L" if bloque["team"]["id"] == local["id"] else "V"
        alineaciones[lado] = {p["player"]["id"] for p in bloque.get("startXI") or []}
    res["alineacion_confirmada"] = bool(alineaciones["L"] and alineaciones["V"])

    def bonus(categoria):
        b = 0.03 if categoria in favoritos else 0.0
        if picante and categoria in ("faltas", "tarjetas", "quites"):
            b += 0.04
        return b

    def registrar(p, texto, mercado, tipo, sujeto_id, linea, por_debajo):
        if 0.40 <= p <= 0.93:
            cat = CATEGORIA[mercado]
            res["candidatos"].append({
                "partido": nombre, "fixture": res["id"], "tipo": tipo, "sujeto": sujeto_id,
                "categoria": cat, "mercado": mercado, "linea": linea, "por_debajo": por_debajo,
                "prob": p, "cuota_justa": 1 / p, "texto": texto,
                "puntaje": p + (bonus(cat) if not por_debajo else 0)
                           - (0.05 if por_debajo and picante and cat in ("faltas", "tarjetas") else 0)})

    def agregar(sujeto, descripcion, mercado, linea, lam, k, tipo, sujeto_id, por_debajo=False):
        p = prob_mas_de(lam, linea, k)
        if por_debajo:
            p = 1 - p
        registrar(p, f'{sujeto}: {"menos" if por_debajo else "más"} de {linea} {descripcion}',
                  mercado, tipo, sujeto_id, linea, por_debajo)

    # Jugadores
    res["jugadores"] = {}
    for lado, perfil, esperado, esperado_rival in (("L", pL, eL, eV), ("V", pV, eV, eL)):
        filas = []
        for j in _probables_titulares(perfil, les[lado], alineaciones[lado]):
            if j["min"] < 120:
                continue
            min_esp = min(90, j["min_tit"] / j["tit"]) if j["tit"] else 60
            fila = {"nombre": j["nombre"], "pos": j["pos"], "pj": j["pj"], "min_esp": min_esp}
            referencia = {"remates": (esperado["remates"], perfil["favor"]["remates"]),
                          "remates_arco": (esperado["remates_arco"], perfil["favor"]["remates_arco"]),
                          "faltas_cometidas": (esperado["faltas"], perfil["favor"]["faltas"]),
                          "faltas_recibidas": (esperado_rival["faltas"], perfil["contra"]["faltas"]),
                          "quites": (esperado["quites"], perfil["favor"]["quites"]),
                          "atajadas": (esperado["atajadas"], perfil["favor"]["atajadas"])}
            for mercado, maximo in LINEAS_JUGADOR.items():
                if mercado == "atajadas" and j["pos"] != "G":
                    continue
                if mercado != "atajadas" and j["pos"] == "G":
                    continue
                por90 = j[mercado] / j["min"] * 90
                lam = por90 * min_esp / 90
                esperado_hoy, promedio = referencia[mercado]
                if promedio > 0:
                    lam *= 0.5 + 0.5 * max(0.6, min(1.6, esperado_hoy / promedio))
                fila[mercado] = lam
                if lam < 0.15:
                    continue
                for i in range(maximo):
                    agregar(j["nombre"], NOMBRE_MERCADO[mercado], mercado, i + 0.5, lam,
                            DISPERSION["jugador"] if mercado != "atajadas" else DISPERSION["atajadas"],
                            "jugador", j["id"])
            # Jugador amonestado (más de 0.5 tarjetas)
            # Las amarillas son pocas y muy azarosas: se suman 8 partidos "promedio" del puesto
            # para no dar 0% a quien no vio amarillas últimamente.
            base_puesto = {"D": 0.22, "M": 0.22, "F": 0.12}.get(j["pos"], 0.15)
            lam = (j["amarillas"] + 8 * base_puesto) / (j["min"] / 90 + 8) * min_esp / 90
            if perfil["favor"]["tarjetas"] > 0:
                lam *= 0.5 + 0.5 * max(0.6, min(1.6, esperado["tarjetas"] / perfil["favor"]["tarjetas"]))
            fila["tarjetas"] = lam
            if lam >= 0.15:
                agregar(j["nombre"], "tarjetas", "tarjetas", 0.5, lam, DISPERSION["jugador"], "jugador", j["id"])
            filas.append(fila)
        filas.sort(key=lambda f: (f["pos"] != "G", -f.get("remates", 0)))
        res["jugadores"][lado] = filas

    # Equipos
    for lado, esperado in (("L", eL), ("V", eV)):
        equipo = local["name"] if lado == "L" else visit["name"]
        for mercado in ("remates", "remates_arco", "faltas", "corners", "tarjetas"):
            lam = esperado[mercado]
            for linea in _lineas_equipo(lam, DISPERSION[mercado]):
                for abajo in (False, True):
                    agregar(equipo, NOMBRE_MERCADO[mercado], mercado, linea, lam, DISPERSION[mercado],
                            "equipo", f"{lado}-{mercado}", abajo)

    # Atajadas por equipo cuando no hay datos del arquero (modo gratis)
    for lado, esperado in (("L", eL), ("V", eV)):
        if not any(f["pos"] == "G" for f in res["jugadores"][lado]):
            equipo = local["name"] if lado == "L" else visit["name"]
            for linea in (0.5, 1.5, 2.5, 3.5, 4.5, 5.5):
                agregar(f"Arquero de {equipo}", "atajadas", "atajadas", linea, esperado["atajadas"],
                        DISPERSION["atajadas"], "equipo", f"{lado}-atajadas")

    # Totales del partido
    for mercado in ("remates", "faltas", "corners", "tarjetas"):
        lam = eL[mercado] + eV[mercado]
        for linea in _lineas_equipo(lam, DISPERSION[mercado]):
            for abajo in (False, True):
                agregar("Partido", f"{NOMBRE_MERCADO[mercado]} totales", mercado, linea, lam,
                        DISPERSION[mercado] * 2, "partido", f"P-{mercado}", abajo)

    # Goles y resultado (Poisson)
    gL, gV = eL["goles"], eV["goles"]
    if gL > 0 and gV > 0:
        for linea in (1.5, 2.5, 3.5):
            for abajo in (False, True):
                agregar("Partido", "goles", "goles", linea, gL + gV, None, "partido", "P-goles", abajo)
        pl, pe, pv = prob_1x2(gL, gV)
        res["prob_1x2"] = {"1": pl, "X": pe, "2": pv}
        for texto, p, clave in ((f"Gana {local['name']}", pl, "1"), ("Empate", pe, "X"),
                                (f"Gana {visit['name']}", pv, "2"), (f"{local['name']} o empate", pl + pe, "1X"),
                                (f"{visit['name']} o empate", pv + pe, "X2")):
            registrar(p, f"Resultado: {texto}", "resultado", "partido", "P-resultado", clave, False)

    res["candidatos"].sort(key=lambda c: -c["puntaje"])
    return res


def prob_1x2(gL, gV, maximo=10):
    pl = pe = pv = 0.0
    for i in range(maximo + 1):
        pi = _pmf(i, gL, None)
        for j in range(maximo + 1):
            p = pi * _pmf(j, gV, None)
            if i > j:
                pl += p
            elif i == j:
                pe += p
            else:
                pv += p
    total = pl + pe + pv
    return pl / total, pe / total, pv / total
