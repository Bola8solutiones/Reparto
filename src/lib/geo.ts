import type { LatLon } from '../types'

/** Distancia en línea recta, en metros. */
export function distanciaMetros(a: LatLon, b: LatLon): number {
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function formatoKm(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`
  return `${(metros / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} km`
}

export function formatoDuracion(segundos: number): string {
  const min = Math.round(segundos / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export function nuevoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

export async function fetchJson<T>(url: string, init?: RequestInit, intentos = 2): Promise<T> {
  let ultimoError: unknown
  for (let i = 0; i < intentos; i++) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20000)
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal })
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)))
        ultimoError = new Error('Demasiadas consultas, reintentando')
        continue
      }
      if (!res.ok) throw new Error(`El servicio respondió ${res.status}`)
      return (await res.json()) as T
    } catch (e) {
      ultimoError = e
      if (i < intentos - 1) await new Promise((r) => setTimeout(r, 800))
    } finally {
      clearTimeout(timer)
    }
  }
  throw ultimoError instanceof Error ? ultimoError : new Error('Error de red')
}

/** Ejecuta tareas con un máximo de N en paralelo. */
export async function enParalelo<T>(items: T[], limite: number, tarea: (item: T) => Promise<void>) {
  let i = 0
  const trabajadores = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (i < items.length) {
      const actual = items[i++]
      await tarea(actual)
    }
  })
  await Promise.all(trabajadores)
}
