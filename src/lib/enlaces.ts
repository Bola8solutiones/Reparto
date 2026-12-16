import type { LatLon } from '../types'
import { formatoDuracion, formatoKm } from './geo'

/** Google Maps acepta hasta 9 paradas intermedias por enlace: se arma un enlace por tramo. */
const INTERMEDIAS_MAX = 9

const punto = (p: LatLon) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`

export function enlacesGoogleMaps(puntos: LatLon[]): string[] {
  const enlaces: string[] = []
  const porTramo = INTERMEDIAS_MAX + 2
  for (let i = 0; i < puntos.length - 1; i += porTramo - 1) {
    const tramo = puntos.slice(i, i + porTramo)
    if (tramo.length < 2) break
    const params = new URLSearchParams({
      api: '1',
      origin: punto(tramo[0]),
      destination: punto(tramo[tramo.length - 1]),
      travelmode: 'driving',
    })
    const intermedias = tramo.slice(1, -1)
    if (intermedias.length) params.set('waypoints', intermedias.map(punto).join('|'))
    enlaces.push(`https://www.google.com/maps/dir/?${params}`)
  }
  return enlaces
}

export function enlaceWaze(p: LatLon) {
  return `https://waze.com/ul?ll=${punto(p)}&navigate=yes`
}

export function mensajeWhatsApp(opts: {
  repartidor: string
  paradas: { texto: string; detalle?: string }[]
  distancia: number
  duracion: number
  enlaces: string[]
}): string {
  const lineas = [
    `*Ruta de ${opts.repartidor}*`,
    `${opts.paradas.length} entregas · ${formatoKm(opts.distancia)} · ~${formatoDuracion(opts.duracion)} de manejo`,
    '',
    ...opts.paradas.map((p, i) => `${i + 1}. ${p.texto}${p.detalle ? ` (${p.detalle})` : ''}`),
    '',
    opts.enlaces.length > 1 ? '*Navegar (por tramos):*' : '*Navegar:*',
    ...opts.enlaces.map((e, i) => (opts.enlaces.length > 1 ? `Tramo ${i + 1}: ${e}` : e)),
  ]
  return lineas.join('\n')
}

export function enlaceWhatsApp(texto: string, telefono?: string) {
  const numero = (telefono ?? '').replace(/\D/g, '')
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
}
