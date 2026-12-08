"""Prueba el bot con una temporada ya jugada (modo gratis), partido por partido, sin mirar el resultado
antes de opinar. Mide cuánto acierta y si habría ganado plata contra las cuotas de Bet365.
Uso: python probar_temporada.py [temporada]      ejemplo: python probar_temporada.py 2526"""
import collections
import sys

import combinadas
import gratis
import modelo

TEMPORADA = sys.argv[1] if len(sys.argv) > 1 else "2526"
MIN_PARTIDOS = 5  # no opina hasta que cada equipo tenga al menos 5 partidos previos


def resultado(fx):
    gl, gv = fx["goals"]["home"], fx["goals"]["away"]
    return "1" if gl > gv else ("X" if gl == gv else "2")


def acerto(c, fx):
    if c["mercado"] == "resultado":
        return resultado(fx) in c["linea"]
    sL, sV = modelo._stats_partido(fx, fx["teams"]["home"]["id"])
    if c["tipo"] == "equipo":
        v = (sL if c["sujeto"].startswith("L") else sV)[c["mercado"]]
    else:
        v = sL[c["mercado"]] + sV[c["mercado"]]
    return v < c["linea"] if c["por_debajo"] else v > c["linea"]


def acerto_valor(v, fx):
    goles = fx["goals"]["home"] + fx["goals"]["away"]
    if v["clave"] in ("1", "X", "2"):
        return resultado(fx) == v["clave"]
    return goles > 2.5 if v["clave"] == "mas2.5" else goles < 2.5


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    print(f"Probando la temporada {TEMPORADA[:2]}/{TEMPORADA[2:]} en {', '.join(gratis.LIGAS.values())}...")
    analizados = []  # (analisis, partido real)
    for div, nombre in gratis.LIGAS.items():
        jugados = gratis.historial(div, TEMPORADA)
        temporada = [gratis.a_partido(f, div) for f in gratis._bajar(f"mmz4281/{TEMPORADA}/{div}.csv", 24 * 30)]
        temporada = [p for p in temporada if p["statistics"]]
        n = 0
        for fx in temporada:
            a = gratis.analizar(fx, jugados)
            if "perfil" not in a or min(a["perfil"]["L"]["n"], a["perfil"]["V"]["n"]) < MIN_PARTIDOS:
                continue
            analizados.append((a, fx))
            n += 1
        print(f"  {nombre}: {n} partidos analizados")

    # 1) Calibración
    print("\n¿CUANDO EL BOT DICE X%, SALE X%?  (todas las selecciones posibles)")
    franjas = [(0.40, 0.55), (0.55, 0.65), (0.65, 0.75), (0.75, 0.85), (0.85, 0.94)]
    for lo, hi in franjas:
        res = [acerto(c, fx) for a, fx in analizados for c in a["candidatos"] if lo <= c["prob"] < hi]
        print(f"  dijo {lo * 100:.0f}-{hi * 100:.0f}%: salieron {sum(res) / len(res) * 100:.1f}%  ({len(res)} selecciones)")

    print("\nPOR MERCADO (selecciones de 70% o más)")
    por_cat = collections.defaultdict(list)
    for a, fx in analizados:
        for c in a["candidatos"]:
            if c["prob"] >= 0.70:
                por_cat[c["categoria"]].append((c["prob"], acerto(c, fx)))
    for cat, lista in sorted(por_cat.items()):
        esperado = sum(p for p, _ in lista) / len(lista)
        real = sum(ok for _, ok in lista) / len(lista)
        print(f"  {cat:10s}: salieron {real * 100:.1f}%  (el bot esperaba {esperado * 100:.1f}%, {len(lista)} selecciones)")

    # 2) Plata: apuestas con valor contra Bet365
    print("\n¿HUBIERA GANADO PLATA?  (apostando $100 a cada selección con valor contra Bet365)")
    for umbral in (0.0, 0.05, 0.10, 0.20):
        apuestas = [(v, acerto_valor(v, fx)) for a, fx in analizados for v in gratis.valores(a) if v["valor"] >= umbral]
        if not apuestas:
            continue
        ganancia = sum((v["cuota"] - 1) * 100 if ok else -100 for v, ok in apuestas)
        aciertos = sum(ok for _, ok in apuestas)
        print(f"  valor ≥ {umbral * 100:.0f}%: {len(apuestas)} apuestas, acertó {aciertos} "
              f"({aciertos / len(apuestas) * 100:.0f}%), resultado ${ganancia:+,.0f} (rendimiento {ganancia / len(apuestas):+.1f}%)")
    print("  Detalle con valor ≥ 5%:")
    for claves, etiqueta in ((("1", "2"), "Ganador"), (("X",), "Empate"), (("mas2.5",), "Más de 2.5 goles"),
                             (("menos2.5",), "Menos de 2.5 goles")):
        apuestas = [(v, acerto_valor(v, fx)) for a, fx in analizados for v in gratis.valores(a)
                    if v["valor"] >= 0.05 and v["clave"] in claves]
        if apuestas:
            ganancia = sum((v["cuota"] - 1) * 100 if ok else -100 for v, ok in apuestas)
            print(f"    {etiqueta:20s}: {len(apuestas):4d} apuestas, resultado ${ganancia:+,.0f} "
                  f"(rendimiento {ganancia / len(apuestas):+.1f}%)")

    # 3) Combinadas del bot, una tanda por día
    print("\nCOMBINADAS DEL BOT (una tanda por día de partidos)")
    por_dia = collections.defaultdict(list)
    reales = {}
    for a, fx in analizados:
        por_dia[a["fecha"][:10]].append(a)
        reales[a["id"]] = fx
    tipos = collections.defaultdict(lambda: [0, 0, 0.0])
    for dia, lista in por_dia.items():
        for c in combinadas.armar_combinadas(lista):
            gano = all(acerto(s, reales[s["fixture"]]) for s in c["selecciones"])
            t = tipos[c["nombre"]]
            t[0] += 1
            t[1] += gano
            t[2] += c["prob"]
    for nombre, (jugadas, ganadas, prob) in tipos.items():
        print(f"  {nombre:30s}: ganó {ganadas}/{jugadas} = {ganadas / jugadas * 100:.0f}%  "
              f"(el bot esperaba {prob / jugadas * 100:.0f}%)")


if __name__ == "__main__":
    main()
