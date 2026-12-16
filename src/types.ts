export interface LatLon {
  lat: number
  lon: number
}

export interface Provincia {
  id: string
  nombre: string
}

/** Localidad elegida por el usuario (lista detallada de Georef). */
export interface Localidad {
  id: string
  nombre: string
  provinciaId: string
  provinciaNombre: string
  departamentoNombre: string
  /** Zona censal que la contiene; Georef filtra direcciones por esta zona. */
  censalId: string
  centroide: LatLon
}

export type EstadoParada = 'pendiente' | 'buscando' | 'ok' | 'dudosa' | 'no_encontrada'

export interface Candidato extends LatLon {
  etiqueta: string
  fuente: 'georef' | 'osm'
  /** Nombre de la calle según Georef (para comparar con lo escrito). */
  calle?: string
  /** Distancia en metros al centro de la localidad elegida. */
  distanciaCentro: number
}

export interface Parada {
  id: string
  /** Texto tal como lo cargó el usuario. */
  original: string
  /** Texto que se usa para buscar (el usuario lo puede corregir). */
  busqueda: string
  /** Datos extra: nombre del cliente, piso, observaciones… */
  detalle?: string
  estado: EstadoParada
  ubicacion?: LatLon
  /** Dirección normalizada que se encontró. */
  etiqueta?: string
  fuente?: 'georef' | 'osm' | 'manual'
  motivo?: string
  candidatos?: Candidato[]
}

export interface Repartidor {
  id: string
  nombre: string
  telefono?: string
  activo: boolean
}

export interface PuntoSalida extends LatLon {
  etiqueta: string
}

export type ModoReparto = 'paquetes' | 'km' | 'eficiente'

export interface RutaRepartidor {
  repartidorId: string
  /** Ids de paradas en orden de visita. */
  paradas: string[]
  distancia: number // metros
  duracion: number // segundos
  /** Distancia y tiempo acumulados al llegar a cada parada. */
  llegadas: { distancia: number; duracion: number }[]
  geometria: [number, number][] // [lat, lon]
}

export interface Resultado {
  creado: string
  modo: ModoReparto
  vuelve: boolean
  rutas: RutaRepartidor[]
}
