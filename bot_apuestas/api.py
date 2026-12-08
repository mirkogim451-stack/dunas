"""Cliente de API-Football (api-sports.io) con caché en disco para ahorrar consultas."""
import hashlib
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://v3.football.api-sports.io"
CARPETA = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(CARPETA, "cache")
CACHE_PARTIDOS = os.path.join(CACHE, "partidos")
TERMINADOS = {"FT", "AET", "PEN"}


class ErrorAPI(Exception):
    pass


class ClienteAPI:
    def __init__(self, key, limite_por_minuto=10):
        self.key = key
        self.limite_por_minuto = max(1, limite_por_minuto)
        self.llamadas = 0
        self.restantes_hoy = None
        self._recientes = []
        self.sin_ids = False
        os.makedirs(CACHE_PARTIDOS, exist_ok=True)

    def _esperar_turno(self):
        # Respeta el límite de consultas por minuto del plan.
        ahora = time.time()
        self._recientes = [t for t in self._recientes if ahora - t < 60]
        if len(self._recientes) >= self.limite_por_minuto - 1:
            espera = 61 - (ahora - self._recientes[0])
            if espera > 0:
                print(f"   (esperando {int(espera)} s por el límite por minuto de la API...)")
                time.sleep(espera)
        self._recientes.append(time.time())

    def get(self, endpoint, params, horas_cache=12):
        """Devuelve la lista 'response' del endpoint. Usa caché si está fresca."""
        consulta = endpoint + "?" + urllib.parse.urlencode(sorted(params.items()))
        archivo = os.path.join(CACHE, hashlib.md5(consulta.encode()).hexdigest() + ".json")
        if horas_cache and os.path.exists(archivo):
            if time.time() - os.path.getmtime(archivo) < horas_cache * 3600:
                with open(archivo, encoding="utf-8") as f:
                    return json.load(f)

        req = urllib.request.Request(BASE + "/" + consulta, headers={"x-apisports-key": self.key})
        for _ in range(3):
            self._esperar_turno()
            try:
                with urllib.request.urlopen(req, timeout=40) as r:
                    datos = json.loads(r.read().decode("utf-8"))
                    restantes = r.headers.get("x-ratelimit-requests-remaining")
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    time.sleep(61)
                    continue
                raise ErrorAPI(f"La API respondió con error HTTP {e.code}")
            except urllib.error.URLError as e:
                raise ErrorAPI(f"No se pudo conectar a la API ({e.reason}). ¿Hay internet?")

            self.llamadas += 1
            if restantes is not None:
                self.restantes_hoy = restantes

            errores = datos.get("errors")
            if errores:
                if isinstance(errores, dict) and "rateLimit" in errores:
                    time.sleep(61)
                    continue
                texto = "; ".join(errores.values()) if isinstance(errores, dict) else str(errores)
                raise ErrorAPI(texto)

            respuesta = datos.get("response", [])
            if horas_cache:
                with open(archivo, "w", encoding="utf-8") as f:
                    json.dump(respuesta, f)
            return respuesta
        raise ErrorAPI("La API rechazó demasiadas consultas seguidas. Probá de nuevo en un rato.")

    def detalles(self, ids):
        """Detalle completo (estadísticas + jugadores) de varios partidos, de a 20 por consulta.
        Los partidos terminados se guardan para siempre; los que no, por 30 minutos."""
        resultado, faltan = {}, []
        for i in dict.fromkeys(ids):
            archivo = os.path.join(CACHE_PARTIDOS, f"{i}.json")
            if os.path.exists(archivo):
                with open(archivo, encoding="utf-8") as f:
                    fx = json.load(f)
                terminado = fx["fixture"]["status"]["short"] in TERMINADOS
                if terminado or time.time() - os.path.getmtime(archivo) < 1800:
                    resultado[i] = fx
                    continue
            faltan.append(i)

        nuevos = []
        if not self.sin_ids:
            try:
                for k in range(0, len(faltan), 20):
                    nuevos += self.get("fixtures", {"ids": "-".join(map(str, faltan[k:k + 20]))}, horas_cache=0)
            except ErrorAPI as e:
                if "Ids" not in str(e):
                    raise
                self.sin_ids = True  # el plan gratis no deja pedir varios juntos: van de a uno
        if self.sin_ids:
            yaestan = {fx["fixture"]["id"] for fx in nuevos}
            pendientes = [i for i in faltan if i not in yaestan]
            if pendientes:
                print(f"   (bajando {len(pendientes)} partidos de a uno...)")
            for i in pendientes:
                nuevos += self.get("fixtures", {"id": i}, horas_cache=0)

        for fx in nuevos:
            i = fx["fixture"]["id"]
            with open(os.path.join(CACHE_PARTIDOS, f"{i}.json"), "w", encoding="utf-8") as f:
                json.dump(fx, f)
            resultado[i] = fx
        return resultado
