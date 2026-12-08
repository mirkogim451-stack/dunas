"""Bot de estadísticas y combinadas de fútbol. Ejecutar con: python apuestas.py"""
import datetime
import json
import os
import sys
import webbrowser

from api import ClienteAPI, ErrorAPI, TERMINADOS
import combinadas
import gratis
import modelo
import opinion
import reporte

CARPETA = os.path.dirname(os.path.abspath(__file__))
ARCHIVO_CONFIG = os.path.join(CARPETA, "config.json")

LIGAS = {128: "Liga Argentina", 140: "LaLiga (España)", 135: "Serie A (Italia)",
         61: "Ligue 1 (Francia)", 39: "Premier League (Inglaterra)", 2: "Champions League"}
EUROPEAS = {140, 135, 61, 39, 2}
AMISTOSOS = {10, 667}

CONFIG_INICIAL = {"api_key": "", "zona_horaria": "America/Argentina/Buenos_Aires",
                  "partidos_por_equipo": 8, "cruces_h2h": 4, "limite_por_minuto": 10,
                  "mercados_favoritos": ["atajadas", "remates"]}


def cargar_config():
    config = dict(CONFIG_INICIAL)
    if os.path.exists(ARCHIVO_CONFIG):
        with open(ARCHIVO_CONFIG, encoding="utf-8") as f:
            config.update(json.load(f))
    with open(ARCHIVO_CONFIG, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2, ensure_ascii=False)
    return config


def temporada(liga, fecha):
    if liga in EUROPEAS:
        return fecha.year if fecha.month >= 7 else fecha.year - 1
    return fecha.year


def pedir_fecha():
    texto = input("\n¿Qué día? [Enter = hoy, m = mañana, o dd/mm]: ").strip().lower()
    hoy = datetime.date.today()
    if not texto:
        return hoy
    if texto == "m":
        return hoy + datetime.timedelta(days=1)
    try:
        dia, mes = (int(x) for x in texto.split("/")[:2])
        return datetime.date(hoy.year, mes, dia)
    except ValueError:
        print("Fecha no válida, uso hoy.")
        return hoy


def partidos_del_dia(cli, fecha, tz):
    todos = []
    for liga, nombre in LIGAS.items():
        try:
            lista = cli.get("fixtures", {"date": fecha.isoformat(), "league": liga,
                                         "season": temporada(liga, fecha), "timezone": tz}, horas_cache=3)
        except ErrorAPI as e:
            print(f"  ! {nombre}: {e}")
            continue
        todos += sorted(lista, key=lambda fx: fx["fixture"]["timestamp"])
    return todos


def elegir(partidos):
    print()
    for i, fx in enumerate(partidos, 1):
        hora = fx["fixture"]["date"][11:16]
        print(f"  {i:>2}. [{LIGAS.get(fx['league']['id'], fx['league']['name'])}] {hora}  "
              f"{fx['teams']['home']['name']} vs {fx['teams']['away']['name']}")
    texto = input("\nElegí partidos (ej: 1,4,7  o  2-5  o  nombres: boca, arsenal  o  todos): ").strip()
    if texto.lower() == "todos":
        return partidos
    elegidos = []
    for parte in (p.strip() for p in texto.split(",") if p.strip()):
        if "-" in parte and all(x.strip().isdigit() for x in parte.split("-")):
            a, b = (int(x) for x in parte.split("-"))
            elegidos += partidos[a - 1:b]
        elif parte.isdigit() and 1 <= int(parte) <= len(partidos):
            elegidos.append(partidos[int(parte) - 1])
        else:
            buscado = modelo.normalizar(parte)
            elegidos += [fx for fx in partidos if buscado in modelo.normalizar(fx["teams"]["home"]["name"])
                         or buscado in modelo.normalizar(fx["teams"]["away"]["name"])]
    return list({fx["fixture"]["id"]: fx for fx in elegidos}.values())


def ultimos_ids(cli, team_id, liga, fecha_partido, antes_de, cantidad):
    temp = temporada(liga, fecha_partido)
    jugados = []
    for t in (temp, temp - 1):
        try:
            lista = cli.get("fixtures", {"team": team_id, "season": t}, horas_cache=12 if t == temp else 24 * 7)
        except ErrorAPI:
            if t == temp:
                raise
            break
        jugados += [fx for fx in lista if fx["fixture"]["status"]["short"] in TERMINADOS
                    and fx["fixture"]["timestamp"] < antes_de and fx["league"]["id"] not in AMISTOSOS]
        if len(jugados) >= cantidad:
            break
    jugados.sort(key=lambda fx: -fx["fixture"]["timestamp"])
    return [fx["fixture"]["id"] for fx in jugados[:cantidad]]


def analizar(cli, fx, config):
    local, visit = fx["teams"]["home"]["id"], fx["teams"]["away"]["id"]
    liga, inicio = fx["league"]["id"], fx["fixture"]["timestamp"]
    fecha = datetime.date.fromtimestamp(inicio)
    n = config["partidos_por_equipo"]
    ids_L = ultimos_ids(cli, local, liga, fecha, inicio, n)
    ids_V = ultimos_ids(cli, visit, liga, fecha, inicio, n)
    try:
        cruces = cli.get("fixtures/headtohead", {"h2h": f"{local}-{visit}"}, horas_cache=24)
    except ErrorAPI as e:
        print(f"  ! No se pudieron traer los cruces anteriores: {e}")
        cruces = []
    cruces = sorted((c for c in cruces if c["fixture"]["status"]["short"] in TERMINADOS
                     and c["fixture"]["timestamp"] < inicio), key=lambda c: -c["fixture"]["timestamp"])
    ids_h2h = [c["fixture"]["id"] for c in cruces[:config["cruces_h2h"]]]

    det = cli.detalles(ids_L + ids_V + ids_h2h + [fx["fixture"]["id"]])
    try:
        lesionados = cli.get("injuries", {"fixture": fx["fixture"]["id"]}, horas_cache=3)
    except ErrorAPI:
        lesionados = []
    actual = det.get(fx["fixture"]["id"], fx)
    return modelo.analizar_partido(actual, [det[i] for i in ids_L if i in det],
                                   [det[i] for i in ids_V if i in det],
                                   [det[i] for i in ids_h2h if i in det], lesionados,
                                   tuple(config["mercados_favoritos"]))


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    print("=" * 60 + "\n   BOT DE ESTADÍSTICAS Y COMBINADAS — FÚTBOL\n" + "=" * 60)
    config = cargar_config()
    print("\nModos:")
    print("  1) GRATIS (football-data.co.uk): Premier, LaLiga, Serie A y Ligue 1.")
    print("     Equipos, arqueros, faltas, corners, tarjetas, goles y resultado + cuotas de Bet365. Sin jugadores.")
    print("  2) COMPLETO (API-Football): las 6 ligas, con jugadores y bajas. Para la temporada actual necesita plan pago.")
    if input("Elegí modo [Enter = 1]: ").strip() == "2":
        analisis, pie = modo_completo(config)
    else:
        analisis, pie = modo_gratis(config)
    if analisis:
        terminar(analisis, pie)


def modo_gratis(config):
    print("\nBajando los próximos partidos de football-data.co.uk...")
    partidos = gratis.proximos()
    texto = input("¿Qué día? [Enter = todos los próximos, m = mañana, o dd/mm]: ").strip().lower()
    if texto:
        hoy = datetime.date.today()
        try:
            dia = hoy + datetime.timedelta(days=1) if texto == "m" else \
                datetime.date(hoy.year, *(int(x) for x in reversed(texto.split("/")[:2])))
            partidos = [p for p in partidos if p["fixture"]["date"][:10] == dia.isoformat()]
        except ValueError:
            print("Fecha no válida, muestro todos.")
    if not partidos:
        print("No hay partidos cargados para ese día (football-data publica los de la semana).")
        return [], ""
    elegidos = elegir(partidos)
    analisis, historiales = [], {}
    for fx in elegidos:
        div = fx["league"]["id"]
        temporada = gratis.codigo_temporada(datetime.date.fromtimestamp(fx["fixture"]["timestamp"]))
        if (div, temporada) not in historiales:
            historiales[(div, temporada)] = gratis.historial(div, temporada)
        print(f"\nAnalizando {fx['teams']['home']['name']} vs {fx['teams']['away']['name']}...")
        a = gratis.analizar(fx, historiales[(div, temporada)], config["partidos_por_equipo"], config["cruces_h2h"],
                            tuple(config["mercados_favoritos"]))
        mostrar_avisos(a)
        analisis.append(a)
    return analisis, "Datos de football-data.co.uk (modo gratis: sin datos de jugadores ni bajas)."


def mostrar_avisos(a):
    for aviso in a["avisos"]:
        print(f"  ! {aviso}")
    if a.get("picante", {}).get("es"):
        print(f"  >> PARTIDO PICANTE (índice {a['picante']['indice']}/100)")


def modo_completo(config):
    if not config["api_key"]:
        print("Necesito tu clave de API-Football (la sacás en https://dashboard.api-football.com).")
        config["api_key"] = input("Pegá tu clave y apretá Enter: ").strip()
        with open(ARCHIVO_CONFIG, "w", encoding="utf-8") as f:
            json.dump(config, f, indent=2, ensure_ascii=False)
    cli = ClienteAPI(config["api_key"], config["limite_por_minuto"])

    fecha = pedir_fecha()
    print(f"Buscando partidos del {fecha:%d/%m/%Y}...")
    partidos = partidos_del_dia(cli, fecha, config["zona_horaria"])
    if not partidos:
        print("No encontré partidos de tus ligas para ese día.")
        return [], ""
    elegidos = elegir(partidos)
    if not elegidos:
        print("No elegiste ningún partido.")
        return [], ""

    analisis = []
    for fx in elegidos:
        nombre = f"{fx['teams']['home']['name']} vs {fx['teams']['away']['name']}"
        print(f"\nAnalizando {nombre}...")
        try:
            a = analizar(cli, fx, config)
        except ErrorAPI as e:
            print(f"  ! No se pudo analizar: {e}")
            continue
        mostrar_avisos(a)
        analisis.append(a)
    pie = f"Consultas a la API usadas: {cli.llamadas}" + (
        f" · te quedan {cli.restantes_hoy} hoy" if cli.restantes_hoy is not None else "")
    return analisis, pie


def terminar(analisis, pie):
    combos = combinadas.armar_combinadas(analisis)
    print("\n" + "=" * 60 + "\n   COMBINADAS\n" + "=" * 60)
    for c in combos:
        print(f"\n[{c['nombre']}]  probabilidad {c['prob'] * 100:.0f}%  ·  cuota justa {c['cuota_justa']:.2f}")
        for s in c["selecciones"]:
            print(f"   - {s['texto']}  ({s['partido']})  {s['prob'] * 100:.0f}%")
    if not combos:
        print("No hubo suficientes selecciones para armar combinadas.")

    opinion_usuario = None
    if analisis and input("\n¿Querés que opine sobre tu propia combinada? (s/n): ").strip().lower().startswith("s"):
        print("Escribí una selección por línea, con la cuota de tu casa al final si la tenés. Ejemplos:")
        print("   Mbappé más 0.5 remates al arco 1.45")
        print("   Courtois más 2.5 atajadas 1.80")
        print("   Barcelona más 4.5 corners")
        print("   partido Real Madrid más 24.5 faltas 1.85")
        print("Cuando termines, apretá Enter en una línea vacía.")
        lineas = []
        while True:
            texto = input("  > ").strip()
            if not texto:
                break
            lineas.append(texto)
        if lineas:
            opinion_usuario = opinion.evaluar(lineas, analisis)
            opinion.imprimir(opinion_usuario)

    ruta = reporte.generar(analisis, combos, os.path.join(CARPETA, "reportes"), opinion_usuario, pie)
    print(f"\nReporte completo: {ruta}")
    print(pie)
    webbrowser.open("file:///" + ruta.replace("\\", "/"))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nCancelado.")
    except ErrorAPI as e:
        print(f"\nError de la API: {e}")
        print("Si dice algo de 'plan' o 'season', tu plan gratis no cubre esa temporada.")
