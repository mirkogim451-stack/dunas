"""Genera el reporte HTML que se abre en el navegador."""
import datetime
import html
import os

import gratis
from modelo import prob_mas_de, DISPERSION

CSS = """
:root{--bg:#0f1419;--card:#1a2129;--borde:#2a333d;--txt:#e6e9ec;--suave:#8b96a3;--verde:#3fb950;
--amarillo:#d29922;--rojo:#f85149;--azul:#58a6ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:15px/1.5 Segoe UI,Arial,sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px}h1{margin:0 0 4px}h2{margin:32px 0 12px}
.suave{color:var(--suave)}.card{background:var(--card);border:1px solid var(--borde);border-radius:10px;padding:16px;margin:12px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:6px 8px;border-bottom:1px solid var(--borde);text-align:left}
th{color:var(--suave);font-weight:600}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.tag{display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;font-weight:600}
.Segura{background:#173d22;color:var(--verde)}.Media{background:#3d3215;color:var(--amarillo)}
.Arriesgada{background:#3d1a1a;color:var(--rojo)}.Especial{background:#152a45;color:var(--azul)}
.total{display:flex;gap:24px;margin-top:10px;font-size:16px}.total b{font-size:20px}
.barra{height:10px;background:var(--borde);border-radius:99px;overflow:hidden;margin:6px 0}
.barra div{height:100%;background:linear-gradient(90deg,var(--amarillo),var(--rojo))}
.aviso{color:var(--amarillo)}.scroll{overflow-x:auto}
"""


def _pct(p):
    return f"{p * 100:.0f}%"


def _hora(fecha_iso):
    try:
        return datetime.datetime.fromisoformat(fecha_iso).strftime("%d/%m %H:%M")
    except ValueError:
        return fecha_iso


def _clase(nombre):
    return nombre.split()[0] if nombre.split()[0] in ("Segura", "Media", "Arriesgada") else "Especial"


def _combinada(c):
    filas = "".join(
        f"<tr><td>{html.escape(s['partido'])}</td><td>{html.escape(s['texto'])}</td>"
        f"<td class=n>{_pct(s['prob'])}</td><td class=n>{s['cuota_justa']:.2f}</td></tr>"
        for s in c["selecciones"])
    nota = ("<p class='suave'>Tiene 2 o más selecciones del mismo partido: fijate que tu casa lo permita "
            "(a veces solo como 'crear apuesta').</p>" if c["mismo_partido"] else "")
    return (f"<div class=card><span class='tag {_clase(c['nombre'])}'>{html.escape(c['nombre'])}</span>"
            f"<div class=scroll><table><tr><th>Partido</th><th>Selección</th><th class=n>Prob.</th>"
            f"<th class=n>Cuota justa</th></tr>{filas}</table></div>"
            f"<div class=total><span>Probabilidad: <b>{_pct(c['prob'])}</b></span>"
            f"<span>Cuota justa: <b>{c['cuota_justa']:.2f}</b></span></div>{nota}</div>")


def _partido(a):
    partes = [f"<h2>{html.escape(a['nombre'])}</h2><p class=suave>{html.escape(a['liga'])} · "
              f"{_hora(a['fecha'])} · Árbitro: {html.escape(a['arbitro'])}"
              f"{' · ' + html.escape(a['estadio']) if a['estadio'] else ''}</p>"]
    for av in a["avisos"]:
        partes.append(f"<p class=aviso>⚠ {html.escape(av)}</p>")
    if "esperado" not in a:
        return "".join(partes)

    pic = a["picante"]
    motivos = "<br>".join(html.escape(m) for m in pic["motivos"]) or "Partido de tono normal."
    partes.append(f"<div class=card><b>{'🌶️ PARTIDO PICANTE' if pic['es'] else 'Temperatura del partido'}</b>"
                  f" — índice {pic['indice']}/100<div class=barra><div style='width:{pic['indice']}%'></div></div>"
                  f"<span class=suave>{motivos}</span></div>")

    eL, eV = a["esperado"]["L"], a["esperado"]["V"]
    filas = ""
    for k, etiqueta in (("goles", "Goles"), ("remates", "Remates"), ("remates_arco", "Remates al arco"),
                        ("atajadas", "Atajadas"), ("faltas", "Faltas cometidas"), ("quites", "Quites"),
                        ("corners", "Corners"), ("tarjetas", "Tarjetas")):
        if eL.get(k, 0) + eV.get(k, 0) == 0:
            continue
        filas += (f"<tr><td>{etiqueta}</td><td class=n>{eL[k]:.1f}</td><td class=n>{eV[k]:.1f}</td>"
                  f"<td class=n>{eL[k] + eV[k]:.1f}</td></tr>")
    tabla_esperado = (f"<div class=card><b>Lo que se espera</b><table><tr><th></th>"
                      f"<th class=n>{html.escape(a['local'])}</th><th class=n>{html.escape(a['visitante'])}</th>"
                      f"<th class=n>Total</th></tr>{filas}</table></div>")

    picks = "".join(f"<tr><td>{html.escape(c['texto'])}</td><td class=n>{_pct(c['prob'])}</td>"
                    f"<td class=n>{c['cuota_justa']:.2f}</td></tr>"
                    for c in [c for c in a["candidatos"] if 0.62 <= c["prob"] <= 0.90][:12])
    tabla_picks = (f"<div class=card><b>Mejores selecciones del partido</b><table><tr><th>Selección</th>"
                   f"<th class=n>Prob.</th><th class=n>Cuota justa</th></tr>{picks}</table></div>")
    partes.append(f"<div class=grid>{tabla_esperado}{tabla_picks}</div>")

    valores = gratis.valores(a)
    if valores:
        filas = "".join(
            f"<tr><td>{html.escape(v['texto'])}</td><td class=n>{_pct(v['prob'])}</td><td class=n>{1 / v['prob']:.2f}</td>"
            f"<td class=n>{v['cuota']:.2f}</td><td>{'✅ Tiene valor' if v['valor'] >= 0.05 else ('➖ Justa' if v['valor'] > -0.05 else '❌ No conviene')}</td></tr>"
            for v in valores)
        partes.append(f"<div class='card scroll'><b>Resultado y goles contra las cuotas de Bet365</b>"
                      f"<p class=aviso>Solo como referencia: en la prueba con toda la temporada 25/26, apostar a "
                      f"las que el bot marcaba 'con valor' en estos mercados perdió un 10%. Las casas los calculan muy bien.</p><table><tr>"
                      f"<th>Apuesta</th><th class=n>Prob. bot</th><th class=n>Cuota justa</th><th class=n>Bet365</th>"
                      f"<th>Opinión</th></tr>{filas}</table></div>")

    titulo = "Alineaciones confirmadas" if a["alineacion_confirmada"] else "Probables titulares (según últimos partidos)"
    for lado, equipo in (("L", a["local"]), ("V", a["visitante"])):
        if not a["jugadores"].get(lado):
            continue
        filas = ""
        for j in a["jugadores"].get(lado, []):
            if j["pos"] == "G":
                lam = j.get("atajadas", 0)
                extra = " · ".join(f"+{l}: {_pct(prob_mas_de(lam, l, DISPERSION['atajadas']))}" for l in (1.5, 2.5, 3.5))
                filas += (f"<tr><td>🧤 {html.escape(j['nombre'])}</td><td colspan=5>Atajadas esperadas "
                          f"<b>{lam:.1f}</b> <span class=suave>({extra})</span></td></tr>")
                continue
            filas += (f"<tr><td>{html.escape(j['nombre'])} <span class=suave>{j['pos']}</span></td>"
                      + "".join(f"<td class=n>{j.get(k, 0):.2f}</td>" for k in
                                ("remates", "remates_arco", "faltas_cometidas", "faltas_recibidas", "quites"))
                      + "</tr>")
        partes.append(f"<div class='card scroll'><b>{html.escape(equipo)}</b> <span class=suave>— {titulo}, "
                      f"promedios esperados para este partido</span><table><tr><th>Jugador</th>"
                      f"<th class=n>Remates</th><th class=n>Al arco</th><th class=n>Faltas com.</th>"
                      f"<th class=n>Faltas rec.</th><th class=n>Quites</th></tr>{filas}</table></div>")

    les = a["lesionados"]
    if les["L"] or les["V"]:
        partes.append(f"<div class=card><b>Bajas</b><br>{html.escape(a['local'])}: "
                      f"{html.escape(', '.join(les['L']) or 'ninguna')}<br>{html.escape(a['visitante'])}: "
                      f"{html.escape(', '.join(les['V']) or 'ninguna')}</div>")
    if a["h2h"]:
        filas = "".join(f"<tr><td>{h['fecha']}</td><td>{html.escape(h['marcador'])}</td>"
                        f"<td class=n>{h.get('faltas', '-')}</td><td class=n>{h.get('tarjetas', '-')}</td></tr>"
                        for h in a["h2h"])
        partes.append(f"<div class=card><b>Últimos cruces</b><table><tr><th>Fecha</th><th>Resultado</th>"
                      f"<th class=n>Faltas</th><th class=n>Tarjetas</th></tr>{filas}</table></div>")
    return "".join(partes)


def _opinion(r):
    filas = ""
    for s in r["selecciones"]:
        alt = f"<br><span class=suave>Más seguro: {html.escape(s['alternativa'])}</span>" if s.get("alternativa") else ""
        filas += (f"<tr><td>{html.escape(s['descripcion'])}<br><span class=suave>{html.escape(s['partido'])}</span></td>"
                  f"<td class=n>{_pct(s['prob'])}</td><td class=n>{s['cuota_justa']:.2f}</td>"
                  f"<td class=n>{s['cuota']:.2f}</td>" if s["cuota"] else
                  f"<tr><td>{html.escape(s['descripcion'])}<br><span class=suave>{html.escape(s['partido'])}</span></td>"
                  f"<td class=n>{_pct(s['prob'])}</td><td class=n>{s['cuota_justa']:.2f}</td><td class=n>-</td>")
        filas += f"<td>{html.escape(s['veredicto'])}{alt}</td></tr>"
    errores = "".join(f"<p class=aviso>⚠ {html.escape(e)}</p>" for e in r["errores"])
    total = ""
    if r["selecciones"]:
        casa = f"<span>Cuota de tu casa: <b>{r['cuota_casa']:.2f}</b></span>" if "cuota_casa" in r else ""
        total = (f"<div class=total><span>Probabilidad: <b>{_pct(r['prob'])}</b></span>"
                 f"<span>Cuota justa: <b>{r['cuota_justa']:.2f}</b></span>{casa}</div>"
                 f"<p><b>{html.escape(r['opinion'])}</b></p>")
    return (f"<h2>Tu combinada</h2><div class='card scroll'>{errores}<table><tr><th>Selección</th>"
            f"<th class=n>Prob.</th><th class=n>Cuota justa</th><th class=n>Tu cuota</th><th>Opinión</th></tr>"
            f"{filas}</table>{total}</div>")


def generar(analisis, combinadas, carpeta, opinion=None, pie=""):
    os.makedirs(carpeta, exist_ok=True)
    ahora = datetime.datetime.now()
    cuerpo = [f"<h1>Análisis y combinadas</h1><p class=suave>Generado el {ahora:%d/%m/%Y %H:%M}. "
              "<b>Cuota justa</b> = la cuota mínima que tiene sentido aceptar. Si tu casa paga <b>más</b> "
              f"que la cuota justa, la apuesta tiene valor; si paga menos, no conviene. {html.escape(pie)}</p>"]
    if opinion:
        cuerpo.append(_opinion(opinion))
    cuerpo.append("<h2>Combinadas recomendadas</h2>")
    cuerpo += [_combinada(c) for c in combinadas] or ["<p>No hubo suficientes selecciones para armar combinadas.</p>"]
    cuerpo += [_partido(a) for a in analisis]
    cuerpo.append("<p class=suave style='margin-top:40px'>Las probabilidades son estimaciones estadísticas, "
                  "no certezas. Apostá solo lo que estés dispuesto a perder.</p>")
    documento = (f"<!doctype html><html lang=es><head><meta charset=utf-8>"
                 f"<meta name=viewport content='width=device-width,initial-scale=1'><title>Combinadas</title>"
                 f"<style>{CSS}</style></head><body><main>{''.join(cuerpo)}</main></body></html>")
    ruta = os.path.join(carpeta, f"reporte_{ahora:%Y-%m-%d_%H%M}.html")
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(documento)
    return ruta
