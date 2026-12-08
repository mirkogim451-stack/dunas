"""Modo gratis: datos de football-data.co.uk (Premier, LaLiga, Serie A y Ligue 1).
Trae estadísticas por equipo (remates, al arco, faltas, corners, tarjetas) y cuotas de Bet365,
pero no datos de jugadores ni bajas."""
import csv
import datetime
import io
import os
import time
import urllib.error
import urllib.request
import zlib

import modelo

BASE = "https://www.football-data.co.uk"
CARPETA = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(CARPETA, "cache", "football-data")

LIGAS = {"E0": "Premier League (Inglaterra)", "SP1": "LaLiga (España)",
         "I1": "Serie A (Italia)", "F1": "Ligue 1 (Francia)", "D1": "Bundesliga (Alemania)"}

# Nombres de football-data -> nombres completos (para buscar equipos y detectar clásicos)
ALIAS = {"Man City": "Manchester City", "Man United": "Manchester United", "Nott'm Forest": "Nottingham Forest",
         "Ath Madrid": "Atletico Madrid", "Ath Bilbao": "Athletic Club", "Betis": "Real Betis",
         "Sociedad": "Real Sociedad", "Espanol": "Espanyol", "Celta": "Celta Vigo", "Vallecano": "Rayo Vallecano",
         "Santander": "Racing Santander", "La Coruna": "Deportivo La Coruna", "Milan": "AC Milan",
         "Roma": "AS Roma", "Paris SG": "Paris Saint Germain", "St Etienne": "Saint Etienne",
         "Bayern Munich": "Bayern Munich", "Dortmund": "Borussia Dortmund", "M'gladbach": "Borussia Monchengladbach",
         "Ein Frankfurt": "Eintracht Frankfurt", "Leverkusen": "Bayer Leverkusen", "FC Koln": "FC Koln"}


def _bajar(ruta, horas):
    os.makedirs(CACHE, exist_ok=True)
    archivo = os.path.join(CACHE, ruta.replace("/", "_"))
    if os.path.exists(archivo) and time.time() - os.path.getmtime(archivo) < horas * 3600:
        with open(archivo, encoding="utf-8-sig") as f:
            texto = f.read()
    else:
        try:
            req = urllib.request.Request(f"{BASE}/{ruta}", headers={"User-Agent": "bot-apuestas-personal"})
            with urllib.request.urlopen(req, timeout=40) as r:
                texto = r.read().decode("utf-8-sig", errors="replace")
            with open(archivo, "w", encoding="utf-8") as f:
                f.write(texto)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return []
            raise
        except urllib.error.URLError:
            if not os.path.exists(archivo):
                raise
            with open(archivo, encoding="utf-8-sig") as f:  # sin internet: uso lo último guardado
                texto = f.read()
    return [fila for fila in csv.DictReader(io.StringIO(texto)) if fila.get("HomeTeam")]


def codigo_temporada(fecha):
    y = fecha.year if fecha.month >= 7 else fecha.year - 1
    return f"{y % 100:02d}{(y + 1) % 100:02d}"


def _anterior(codigo):
    y = int(codigo[:2]) - 1
    return f"{y % 100:02d}{(y + 1) % 100:02d}"


def _num(fila, clave):
    try:
        return float(fila.get(clave) or "")
    except ValueError:
        return None


def _fecha(fila):
    for formato in ("%d/%m/%Y %H:%M", "%d/%m/%y %H:%M"):
        try:
            return datetime.datetime.strptime(f'{fila["Date"]} {fila.get("Time") or "12:00"}', formato)
        except ValueError:
            continue
    return None


def a_partido(fila, div):
    """Convierte una fila del CSV al mismo formato que usa la API, así el modelo funciona igual."""
    local, visit = ALIAS.get(fila["HomeTeam"], fila["HomeTeam"]), ALIAS.get(fila["AwayTeam"], fila["AwayTeam"])
    fecha = _fecha(fila)
    gl, gv = _num(fila, "FTHG"), _num(fila, "FTAG")
    terminado = gl is not None and gv is not None
    stats = []
    if terminado and _num(fila, "HS") is not None:
        for propio, rival, goles_rival in (("H", "A", gv), ("A", "H", gl)):
            tiros_rival = _num(fila, f"{rival}ST") or 0
            stats.append({"team": {"id": local if propio == "H" else visit}, "statistics": [
                {"type": "Total Shots", "value": _num(fila, f"{propio}S")},
                {"type": "Shots on Goal", "value": _num(fila, f"{propio}ST")},
                {"type": "Fouls", "value": _num(fila, f"{propio}F")},
                {"type": "Corner Kicks", "value": _num(fila, f"{propio}C")},
                {"type": "Yellow Cards", "value": _num(fila, f"{propio}Y")},
                {"type": "Red Cards", "value": _num(fila, f"{propio}R")},
                {"type": "Goalkeeper Saves", "value": max(0.0, tiros_rival - goles_rival)},
                {"type": "expected_goals", "value": _num(fila, f"{propio}xG")}]})
    cuotas = {k: _num(fila, c) for k, c in (("1", "B365H"), ("X", "B365D"), ("2", "B365A"),
                                             ("mas2.5", "B365>2.5"), ("menos2.5", "B365<2.5"))}
    return {
        "fixture": {"id": zlib.crc32(f'{div}{fila["Date"]}{local}{visit}'.encode()),
                    "timestamp": int(fecha.timestamp()) if fecha else 0,
                    "date": fecha.isoformat() if fecha else fila["Date"],
                    "referee": fila.get("Referee") or None, "status": {"short": "FT" if terminado else "NS"},
                    "venue": {}},
        "league": {"id": div, "name": LIGAS.get(div, div)},
        "teams": {"home": {"id": local, "name": local}, "away": {"id": visit, "name": visit}},
        "goals": {"home": int(gl) if terminado else None, "away": int(gv) if terminado else None},
        "statistics": stats, "players": [], "lineups": [], "cuotas": cuotas,
    }


def historial(div, temporada, temporadas_atras=2):
    """Partidos jugados de la liga: temporada indicada + anteriores (para tener historial desde la fecha 1)."""
    partidos, codigo = [], temporada
    for i in range(temporadas_atras + 1):
        horas = 6 if i == 0 else 24 * 30
        partidos += [a_partido(f, div) for f in _bajar(f"mmz4281/{codigo}/{div}.csv", horas)]
        codigo = _anterior(codigo)
    jugados = [p for p in partidos if p["fixture"]["status"]["short"] == "FT" and p["statistics"]]
    jugados.sort(key=lambda p: -p["fixture"]["timestamp"])
    return jugados


def proximos():
    filas = _bajar("fixtures.csv", 3)
    partidos = [a_partido(f, f["Div"]) for f in filas if f.get("Div") in LIGAS]
    return sorted(partidos, key=lambda p: p["fixture"]["timestamp"])


def valores(a):
    """Compara las probabilidades del bot (resultado y goles) con las cuotas de Bet365."""
    cuotas = a.get("cuotas") or {}
    if not cuotas or "prob_1x2" not in a:
        return []
    p = dict(a["prob_1x2"])
    p["mas2.5"] = modelo.prob_mas_de(a["esperado"]["L"]["goles"] + a["esperado"]["V"]["goles"], 2.5)
    p["menos2.5"] = 1 - p["mas2.5"]
    textos = {"1": f"Gana {a['local']}", "X": "Empate", "2": f"Gana {a['visitante']}",
              "mas2.5": "Más de 2.5 goles", "menos2.5": "Menos de 2.5 goles"}
    return [{"clave": k, "texto": t, "prob": p[k], "cuota": cuotas[k], "valor": p[k] * cuotas[k] - 1}
            for k, t in textos.items() if cuotas.get(k)]


def analizar(fx, jugados, n=8, n_h2h=4, favoritos=("atajadas", "remates")):
    inicio = fx["fixture"]["timestamp"]
    L, V = fx["teams"]["home"]["id"], fx["teams"]["away"]["id"]
    previos = [p for p in jugados if p["fixture"]["timestamp"] < inicio]
    juega = lambda p, t: t in (p["teams"]["home"]["id"], p["teams"]["away"]["id"])
    hist_L = [p for p in previos if juega(p, L)][:n]
    hist_V = [p for p in previos if juega(p, V)][:n]
    h2h = [p for p in previos if juega(p, L) and juega(p, V)][:n_h2h]
    a = modelo.analizar_partido(fx, hist_L, hist_V, h2h, [], favoritos)
    a["cuotas"] = fx.get("cuotas") or {}
    return a
