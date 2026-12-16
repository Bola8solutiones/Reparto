// Convierte texto de dirección en un punto del mapa.
// 1) Georef (oficial, buena con calles argentinas).  2) OpenStreetMap como respaldo.
import type { Candidato, Localidad, Parada } from '../types'
import { distanciaMetros, fetchJson } from '../lib/geo'
import { normalizar } from '../lib/colores'
import { buscarDireccionGeoref } from './georef'

/** Dos resultados a menos de esta distancia se consideran el mismo lugar. */
const MISMO_LUGAR_M = 200
/** Para barrios dentro de un partido grande: más lejos que esto del centro es sospechoso. */
const RADIO_BARRIO_M = 4500

const MARCAS_DETALLE =
  /\s*(?:\b(?:piso|dpto|depto|departamento|dto|timbre|entre|esq(?:uina)?\.?\s+con|local)\b|\be\/|\bpb\b|\(|\s-\s)/i

/**
 * Separa lo que sirve para ubicar (calle y altura) de lo demás (piso, depto, aclaraciones).
 * "Belgrano N° 123 piso 2 dto B, timbre roto" → busqueda "Belgrano 123", detalle "piso 2 dto B, timbre roto"
 */
export function limpiarDireccion(texto: string): { busqueda: string; detalle?: string } {
  let t = texto.replace(/\s+/g, ' ').trim()
  const extras: string[] = []

  const coma = t.indexOf(',')
  if (coma > 0) {
    extras.push(t.slice(coma + 1).trim())
    t = t.slice(0, coma)
  }
  const marca = t.search(MARCAS_DETALLE)
  if (marca > 0) {
    extras.unshift(t.slice(marca).trim())
    t = t.slice(0, marca)
  }
  t = t
    .replace(/\b(?:n[°ºo]\.?|nro\.?|num(?:ero)?\.?|#)\s*(?=\d)/gi, '')
    .replace(/[°º]/g, '')
    .trim()

  const detalle = extras.filter(Boolean).join(', ')
  return { busqueda: t, detalle: detalle || undefined }
}

function esBarrioDePartido(localidad: Localidad) {
  // Ej.: Ramos Mejía (0642701009) está dentro de la zona censal "La Matanza" (06427010).
  return localidad.id !== localidad.censalId
}

/** Agrupa resultados que son el mismo punto y los ordena por cercanía al centro de la localidad. */
function agrupar(candidatos: Candidato[]): Candidato[] {
  const grupos: Candidato[] = []
  for (const c of [...candidatos].sort((a, b) => a.distanciaCentro - b.distanciaCentro)) {
    if (!grupos.some((g) => distanciaMetros(g, c) < MISMO_LUGAR_M)) grupos.push(c)
  }
  return grupos
}

const PALABRAS_COMUNES = new Set(
  'av avda avenida bv bvd bvard boulevard bulevar gral general calle pje pasaje dr doctor ing cnel coronel pte presidente tte teniente de del la las los el'.split(' '),
)

/** Palabras significativas del nombre de una calle: "Av. Gral. Belgrano 123" → "belgrano". */
function palabrasCalle(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^\d+$/.test(w) && !PALABRAS_COMUNES.has(w))
    .sort()
    .join(' ')
}

/**
 * Georef también trae calles parecidas ("Crucero Gral Belgrano" al buscar "Belgrano").
 * Si alguna coincide exacto con lo escrito, nos quedamos solo con esas.
 */
function preferirMismaCalle(candidatos: Candidato[], texto: string): Candidato[] {
  if (/\s(y|e)\s/i.test(texto)) return candidatos // esquinas: no aplica
  const buscada = palabrasCalle(texto)
  const exactos = candidatos.filter((c) => c.calle && palabrasCalle(c.calle) === buscada)
  return exactos.length ? exactos : candidatos
}

async function candidatosGeoref(texto: string, localidad: Localidad): Promise<Candidato[]> {
  const res = await buscarDireccionGeoref(texto, localidad)
  return res
    .filter((d) => d.ubicacion.lat != null && d.ubicacion.lon != null)
    .map((d) => {
      const punto = { lat: d.ubicacion.lat as number, lon: d.ubicacion.lon as number }
      return {
        ...punto,
        etiqueta: d.nomenclatura,
        fuente: 'georef' as const,
        calle: d.calle.nombre ?? undefined,
        distanciaCentro: distanciaMetros(punto, localidad.centroide),
      }
    })
}

// ---- OpenStreetMap (Nominatim): máximo 1 consulta por segundo según sus reglas de uso ----
let colaOsm: Promise<unknown> = Promise.resolve()
function enColaOsm<T>(tarea: () => Promise<T>): Promise<T> {
  const siguiente = colaOsm.then(async () => {
    const r = await tarea()
    await new Promise((res) => setTimeout(res, 1100))
    return r
  })
  colaOsm = siguiente.catch(() => undefined)
  return siguiente
}

interface ResultadoOsm {
  lat: string
  lon: string
  display_name: string
  address?: { road?: string; house_number?: string }
}

async function candidatosOsm(
  texto: string,
  localidad: Localidad,
): Promise<(Candidato & { conAltura: boolean })[]> {
  const { lat, lon } = localidad.centroide
  const d = 0.25 // ~25 km alrededor de la localidad
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: `${texto}, ${localidad.nombre}, ${localidad.provinciaNombre}, Argentina`,
    countrycodes: 'ar',
    viewbox: `${lon - d},${lat + d},${lon + d},${lat - d}`,
    bounded: '1',
    addressdetails: '1',
    limit: '5',
    'accept-language': 'es',
  })
  const res = await enColaOsm(() =>
    fetchJson<ResultadoOsm[]>(`https://nominatim.openstreetmap.org/search?${params}`),
  )
  return res.map((r) => {
    const punto = { lat: Number(r.lat), lon: Number(r.lon) }
    return {
      ...punto,
      etiqueta: r.display_name.split(',').slice(0, 3).join(',').trim(),
      fuente: 'osm' as const,
      distanciaCentro: distanciaMetros(punto, localidad.centroide),
      conAltura: Boolean(r.address?.house_number),
      calle: r.address?.road,
    }
  })
}

/**
 * Cuando Georef da varios lugares para la misma dirección (pasa mucho cuando la numeración
 * se repite en distintos tramos de una calle), se consulta OpenStreetMap: si conoce ese número
 * exacto en esa misma calle, se usa su punto, que es más preciso.
 */
async function desempatarConOsm(texto: string, grupos: Candidato[], localidad: Localidad): Promise<Candidato | null> {
  let osm: Awaited<ReturnType<typeof candidatosOsm>>
  try {
    osm = await candidatosOsm(texto, localidad)
  } catch {
    return null
  }
  const callesGeoref = grupos.map((g) => palabrasCalle(g.calle ?? '').split(' ').filter(Boolean))
  const mismaCalle = (calleOsm?: string) => {
    const palabras = palabrasCalle(calleOsm ?? '').split(' ').filter(Boolean)
    return callesGeoref.some((c) => c.some((w) => palabras.includes(w)))
  }
  const exacto = osm.find((o) => o.conAltura && mismaCalle(o.calle))
  if (!exacto) return null
  // Se conserva el texto prolijo de Georef (el de la opción más cercana al punto de OSM).
  const cercano = [...grupos].sort((a, b) => distanciaMetros(a, exacto) - distanciaMetros(b, exacto))[0]
  return { lat: exacto.lat, lon: exacto.lon, etiqueta: cercano.etiqueta, fuente: 'osm', distanciaCentro: exacto.distanciaCentro }
}

type ResultadoGeo = Pick<Parada, 'estado' | 'ubicacion' | 'etiqueta' | 'fuente' | 'motivo' | 'candidatos'>

export async function geocodificar(texto: string, localidad: Localidad): Promise<ResultadoGeo> {
  if (!texto.trim()) return { estado: 'no_encontrada', motivo: 'La dirección está vacía' }
  const barrio = esBarrioDePartido(localidad)
  const tieneAltura = /\d/.test(texto)

  let grupos: Candidato[] = []
  try {
    grupos = agrupar(preferirMismaCalle(await candidatosGeoref(texto, localidad), texto))
  } catch {
    // Si Georef falla seguimos con OpenStreetMap.
  }

  if (grupos.length > 0) {
    const mejor = grupos[0]
    const base = { ubicacion: { lat: mejor.lat, lon: mejor.lon }, etiqueta: mejor.etiqueta, fuente: mejor.fuente }
    if (grupos.length > 1) {
      const elegido = await desempatarConOsm(texto, grupos, localidad)
      if (elegido && !(barrio && elegido.distanciaCentro > RADIO_BARRIO_M)) {
        return { ubicacion: { lat: elegido.lat, lon: elegido.lon }, etiqueta: elegido.etiqueta, fuente: 'osm', estado: 'ok' }
      }
      return {
        ...base,
        estado: 'dudosa',
        motivo: `Hay ${grupos.length} lugares posibles con esa dirección. Elegí el correcto.`,
        candidatos: grupos.slice(0, 5),
      }
    }
    if (barrio && mejor.distanciaCentro > RADIO_BARRIO_M) {
      return {
        ...base,
        estado: 'dudosa',
        motivo: `Queda lejos de ${localidad.nombre}. Revisá que sea la correcta.`,
        candidatos: grupos,
      }
    }
    return { ...base, estado: 'ok' }
  }

  // Respaldo: OpenStreetMap
  let osm: Awaited<ReturnType<typeof candidatosOsm>> = []
  try {
    osm = await candidatosOsm(texto, localidad)
  } catch {
    return {
      estado: 'no_encontrada',
      motivo: 'No se pudo consultar el servicio de mapas. Probá de nuevo en un rato.',
    }
  }
  const gruposOsm = agrupar(osm)
  if (gruposOsm.length === 0) {
    return { estado: 'no_encontrada', motivo: 'No encontramos esta dirección. Corregila o marcala en el mapa.' }
  }
  const mejor = osm.find((c) => c.distanciaCentro === gruposOsm[0].distanciaCentro) ?? osm[0]
  const base = {
    ubicacion: { lat: mejor.lat, lon: mejor.lon },
    etiqueta: mejor.etiqueta,
    fuente: 'osm' as const,
    candidatos: gruposOsm.slice(0, 5).map(({ lat, lon, etiqueta, fuente, distanciaCentro }) => ({
      lat,
      lon,
      etiqueta,
      fuente,
      distanciaCentro,
    })),
  }
  if (tieneAltura && !mejor.conAltura) {
    return { ...base, estado: 'dudosa', motivo: 'Solo encontramos la calle, no la altura exacta. Ajustá el punto en el mapa.' }
  }
  if (gruposOsm.length > 1) {
    return { ...base, estado: 'dudosa', motivo: `Hay ${gruposOsm.length} lugares posibles. Elegí el correcto.` }
  }
  if (barrio && mejor.distanciaCentro > RADIO_BARRIO_M) {
    return { ...base, estado: 'dudosa', motivo: `Queda lejos de ${localidad.nombre}. Revisá que sea la correcta.` }
  }
  return { ...base, candidatos: undefined, estado: 'ok' }
}

/** Sugerencias mientras se escribe (solo Georef: OpenStreetMap no permite autocompletar). */
export async function sugerencias(texto: string, localidad: Localidad): Promise<Candidato[]> {
  const { busqueda } = limpiarDireccion(texto)
  if (busqueda.length < 4 || !/\d/.test(busqueda)) return []
  try {
    return agrupar(await candidatosGeoref(busqueda, localidad)).slice(0, 5)
  } catch {
    return []
  }
}
