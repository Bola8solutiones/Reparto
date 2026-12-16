// Distancias y recorridos por calle (OSRM sobre datos de OpenStreetMap).
// El servidor público es de demostración: sirve para uso chico. Para publicar la app,
// se cambia BASE por un servidor propio o un servicio pago sin tocar el resto.
import type { LatLon } from '../types'
import { fetchJson } from '../lib/geo'

const BASE = 'https://router.project-osrm.org'
/** Máximo de puntos por consulta que acepta el servidor público. */
const BLOQUE = 50
const SIN_CAMINO = 1e9

const coords = (pts: LatLon[]) => pts.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';')

export interface Matriz {
  distancia: number[][] // metros
  duracion: number[][] // segundos
}

interface TablaOsrm {
  code: string
  distances: (number | null)[][]
  durations: (number | null)[][]
}

/** Distancia y tiempo por calle entre todos los pares de puntos (puede no ser simétrica: hay calles de una mano). */
export async function obtenerMatriz(puntos: LatLon[], alAvanzar?: (hecho: number, total: number) => void): Promise<Matriz> {
  const n = puntos.length
  const distancia = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  const duracion = Array.from({ length: n }, () => new Array<number>(n).fill(0))

  const bloques: number[][] = []
  for (let i = 0; i < n; i += BLOQUE) bloques.push(Array.from({ length: Math.min(BLOQUE, n - i) }, (_, k) => i + k))

  const total = bloques.length * bloques.length
  let hecho = 0
  for (const origen of bloques) {
    for (const destino of bloques) {
      const indices = origen === destino ? origen : [...origen, ...destino]
      const sources = origen.map((_, k) => k).join(';')
      const destinations = (origen === destino ? origen.map((_, k) => k) : destino.map((_, k) => origen.length + k)).join(';')
      const url = `${BASE}/table/v1/driving/${coords(indices.map((i) => puntos[i]))}?annotations=distance,duration&sources=${sources}&destinations=${destinations}`
      const data = await fetchJson<TablaOsrm>(url, undefined, 3)
      if (data.code !== 'Ok') throw new Error('No se pudieron calcular las distancias')
      origen.forEach((i, a) =>
        destino.forEach((j, b) => {
          distancia[i][j] = data.distances[a][b] ?? SIN_CAMINO
          duracion[i][j] = data.durations[a][b] ?? SIN_CAMINO
        }),
      )
      alAvanzar?.(++hecho, total)
    }
  }
  return { distancia, duracion }
}

interface RutaOsrm {
  code: string
  routes: {
    distance: number
    duration: number
    geometry: { coordinates: [number, number][] }
    legs: { distance: number; duration: number }[]
  }[]
}

export interface Recorrido {
  geometria: [number, number][] // [lat, lon]
  tramos: { distancia: number; duracion: number }[]
}

/** Recorrido dibujable que pasa por los puntos en el orden dado. */
export async function obtenerRecorrido(puntos: LatLon[]): Promise<Recorrido> {
  const geometria: [number, number][] = []
  const tramos: Recorrido['tramos'] = []
  // Se parte en pedazos que comparten el punto de unión.
  for (let i = 0; i < puntos.length - 1; i += BLOQUE - 1) {
    const parte = puntos.slice(i, i + BLOQUE)
    if (parte.length < 2) break
    const data = await fetchJson<RutaOsrm>(
      `${BASE}/route/v1/driving/${coords(parte)}?overview=full&geometries=geojson`,
      undefined,
      3,
    )
    if (data.code !== 'Ok' || !data.routes[0]) throw new Error('No se pudo dibujar el recorrido')
    const r = data.routes[0]
    geometria.push(...r.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]))
    tramos.push(...r.legs.map((l) => ({ distancia: l.distance, duracion: l.duration })))
  }
  return { geometria, tramos }
}
