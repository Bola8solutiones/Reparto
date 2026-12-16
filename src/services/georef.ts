// API pública de Georef (Gobierno de Argentina): https://apis.datos.gob.ar/georef
import type { Localidad, Provincia } from '../types'
import { fetchJson } from '../lib/geo'

const BASE = 'https://apis.datos.gob.ar/georef/api'

export async function obtenerProvincias(): Promise<Provincia[]> {
  const data = await fetchJson<{ provincias: Provincia[] }>(
    `${BASE}/provincias?campos=id,nombre&orden=nombre&max=30`,
  )
  return data.provincias
}

interface LocalidadApi {
  id: string
  nombre: string
  categoria: string
  centroide: { lat: number; lon: number }
  provincia: { id: string; nombre: string }
  departamento: { id: string | null; nombre: string | null }
  localidad_censal: { id: string | null; nombre: string | null }
}

const cacheLocalidades = new Map<string, Localidad[]>()

export async function obtenerLocalidades(provinciaId: string): Promise<Localidad[]> {
  const enCache = cacheLocalidades.get(provinciaId)
  if (enCache) return enCache
  const campos = 'id,nombre,categoria,centroide,provincia,departamento,localidad_censal'
  const data = await fetchJson<{ localidades: LocalidadApi[] }>(
    `${BASE}/localidades?provincia=${provinciaId}&campos=${campos}&max=5000&orden=nombre`,
  )
  const lista = data.localidades
    // Sin zona censal no se pueden buscar direcciones dentro (son parajes rurales).
    .filter((l) => l.localidad_censal?.id)
    .map<Localidad>((l) => ({
      id: l.id,
      nombre: l.nombre,
      provinciaId: l.provincia.id,
      provinciaNombre: l.provincia.nombre,
      departamentoNombre: l.departamento?.nombre ?? '',
      censalId: l.localidad_censal.id as string,
      centroide: { lat: l.centroide.lat, lon: l.centroide.lon },
    }))
  // Georef a veces repite una ciudad: la "localidad simple" y una subdivisión con el mismo
  // nombre y la misma zona (ej.: Bahía Blanca). Se deja una sola, la que coincide con la zona.
  const unica = (l: Localidad) =>
    l.id === l.censalId || !lista.some((o) => o !== l && o.nombre === l.nombre && o.censalId === l.censalId && o.id === o.censalId)
  const depurada = lista.filter(unica)
  cacheLocalidades.set(provinciaId, depurada)
  return depurada
}

export interface DireccionApi {
  nomenclatura: string
  calle: { nombre: string | null }
  altura: { valor: number | null }
  ubicacion: { lat: number | null; lon: number | null }
}

export async function buscarDireccionGeoref(
  texto: string,
  localidad: Localidad,
  max = 10,
): Promise<DireccionApi[]> {
  const params = new URLSearchParams({
    direccion: texto,
    localidad_censal: localidad.censalId,
    max: String(max),
    campos: 'nomenclatura,calle.nombre,altura.valor,ubicacion',
  })
  const data = await fetchJson<{ direcciones: DireccionApi[] }>(`${BASE}/direcciones?${params}`)
  return data.direcciones
}
