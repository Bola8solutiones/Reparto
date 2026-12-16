import { useCallback, useEffect, useMemo, useRef } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Candidato, LatLon, Parada, PuntoSalida, Repartidor, Resultado } from '../types'
import { COLOR_ESTADO, colorRepartidor } from '../lib/colores'

interface Props {
  centro: LatLon | null
  salida: PuntoSalida | null
  paradas: Parada[]
  resultado: Resultado | null
  repartidores: Repartidor[]
  /** Si hay un repartidor elegido, se muestra solo su ruta. */
  soloRepartidor: string | null
  seleccionada: string | null
  marcando: boolean
  onClickMapa: (p: LatLon) => void
  onSeleccionar: (id: string) => void
  onMoverParada: (id: string, p: LatLon) => void
  onMoverSalida: (p: LatLon) => void
  onElegirCandidato: (id: string, c: Candidato) => void
}

export const LETRAS = 'ABCDEFGH'

const ARGENTINA: [number, number] = [-38.4, -63.6]

const iconoCache = new Map<string, L.DivIcon>()
function icono(texto: string, color: string, grande = false) {
  const clave = `${texto}|${color}|${grande}`
  let ic = iconoCache.get(clave)
  if (!ic) {
    const t = grande ? 34 : 26
    ic = L.divIcon({
      className: '',
      html: `<div class="pin${grande ? ' pin-grande' : ''}" style="background:${color}">${texto}</div>`,
      iconSize: [t, t],
      iconAnchor: [t / 2, t / 2],
    })
    iconoCache.set(clave, ic)
  }
  return ic
}

const iconoSalida = L.divIcon({
  className: '',
  html: '<div class="pin pin-salida-mapa">⌂</div>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
})

function Clicks({ onClick }: { onClick: (p: LatLon) => void }) {
  useMapEvents({ click: (e) => onClick({ lat: e.latlng.lat, lon: e.latlng.lng }) })
  return null
}

const visible = (map: L.Map) => map.getContainer().clientWidth > 0 && map.getContainer().clientHeight > 0

/** Encuadra el mapa cuando cambia el conjunto de puntos, o cuando el mapa vuelve a ser visible (celular). */
function Encuadre({ puntos, clave, centro }: { puntos: [number, number][]; clave: string; centro: LatLon | null }) {
  const map = useMap()
  const datos = useRef({ puntos, centro })
  useEffect(() => {
    datos.current = { puntos, centro }
  })

  const encuadrar = useCallback(() => {
    const { puntos, centro } = datos.current
    if (!visible(map)) return
    if (puntos.length >= 2) map.fitBounds(L.latLngBounds(puntos), { padding: [40, 40], maxZoom: 16 })
    else if (puntos.length === 1) map.setView(puntos[0], 15)
    else if (centro) map.setView([centro.lat, centro.lon], 14)
  }, [map])

  useEffect(() => {
    // Esperar a que el efecto de arriba actualice los datos.
    const t = setTimeout(encuadrar, 0)
    return () => clearTimeout(t)
  }, [clave, encuadrar])

  useEffect(() => {
    let anchoAnterior = map.getContainer().clientWidth
    const obs = new ResizeObserver(() => {
      const ancho = map.getContainer().clientWidth
      map.invalidateSize()
      if (anchoAnterior === 0 && ancho > 0) encuadrar()
      anchoAnterior = ancho
    })
    obs.observe(map.getContainer())
    return () => obs.disconnect()
  }, [map, encuadrar])
  return null
}

function IrA({ punto, opciones }: { punto: LatLon | null; opciones: LatLon[] }) {
  const map = useMap()
  useEffect(() => {
    // Con el mapa oculto (celular, vista de lista) no tiene tamaño: moverlo rompe Leaflet.
    if (!visible(map)) return
    if (opciones.length > 1) {
      map.flyToBounds(L.latLngBounds(opciones.map((o) => [o.lat, o.lon] as [number, number])), { padding: [70, 70], maxZoom: 16, duration: 0.6 })
    } else if (punto) map.flyTo([punto.lat, punto.lon], Math.max(map.getZoom(), 16), { duration: 0.6 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [punto, opciones.length, map])
  return null
}

export function Mapa(p: Props) {
  const conUbicacion = p.paradas.filter((x) => x.ubicacion)
  const porId = useMemo(() => new Map(p.paradas.map((x) => [x.id, x])), [p.paradas])

  // En modo ruta: número de orden y color de cada parada.
  const enRuta = useMemo(() => {
    const m = new Map<string, { orden: number; color: string; repartidorId: string }>()
    p.resultado?.rutas.forEach((r) => {
      const idx = p.repartidores.findIndex((x) => x.id === r.repartidorId)
      r.paradas.forEach((id, k) => m.set(id, { orden: k + 1, color: colorRepartidor(idx), repartidorId: r.repartidorId }))
    })
    return m
  }, [p.resultado, p.repartidores])

  const puntosEncuadre: [number, number][] = [
    ...(p.salida ? [[p.salida.lat, p.salida.lon] as [number, number]] : []),
    ...conUbicacion
      .filter((x) => !p.soloRepartidor || enRuta.get(x.id)?.repartidorId === p.soloRepartidor)
      .map((x) => [x.ubicacion!.lat, x.ubicacion!.lon] as [number, number]),
  ]
  const claveEncuadre = `${p.centro?.lat}|${conUbicacion.length}|${p.resultado?.creado ?? ''}|${p.soloRepartidor ?? ''}|${p.salida ? 1 : 0}`
  const paradaSel = p.seleccionada ? porId.get(p.seleccionada) : undefined
  const sel = paradaSel?.ubicacion ?? null
  const opciones = paradaSel?.estado === 'dudosa' && !p.resultado ? paradaSel.candidatos ?? [] : []

  return (
    <MapContainer
      center={p.centro ? [p.centro.lat, p.centro.lon] : ARGENTINA}
      zoom={p.centro ? 14 : 4}
      className={`mapa ${p.marcando ? 'marcando' : ''}`}
      zoomControl
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Clicks onClick={p.onClickMapa} />
      <Encuadre puntos={puntosEncuadre} clave={claveEncuadre} centro={p.centro} />
      <IrA punto={sel} opciones={opciones} />

      {p.resultado?.rutas.map((r) => {
        if (p.soloRepartidor && p.soloRepartidor !== r.repartidorId) return null
        const idx = p.repartidores.findIndex((x) => x.id === r.repartidorId)
        return r.geometria.length ? (
          <Polyline key={r.repartidorId} positions={r.geometria} pathOptions={{ color: colorRepartidor(idx), weight: 5, opacity: 0.8 }} />
        ) : null
      })}

      {p.salida && (
        <Marker
          position={[p.salida.lat, p.salida.lon]}
          icon={iconoSalida}
          draggable
          zIndexOffset={1000}
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng()
              p.onMoverSalida({ lat: ll.lat, lon: ll.lng })
            },
          }}
        >
          <Tooltip direction="top" offset={[0, -14]}>
            Salida: {p.salida.etiqueta}
          </Tooltip>
        </Marker>
      )}

      {opciones.length > 1 &&
        opciones.map((c, k) => (
          <Marker
            key={`op-${k}`}
            position={[c.lat, c.lon]}
            icon={icono(LETRAS[k], '#d97706', true)}
            zIndexOffset={1100}
            eventHandlers={{ click: () => p.onElegirCandidato(paradaSel!.id, c) }}
          >
            <Tooltip direction="top" offset={[0, -14]} permanent={k === 0}>
              Opción {LETRAS[k]}: {c.etiqueta} · tocá para elegirla
            </Tooltip>
          </Marker>
        ))}

      {conUbicacion.map((x) => {
        if (opciones.length > 1 && x.id === paradaSel?.id) return null
        const info = enRuta.get(x.id)
        if (p.soloRepartidor && info?.repartidorId !== p.soloRepartidor) return null
        const indice = p.paradas.indexOf(x) + 1
        const elegida = p.seleccionada === x.id
        const color = info ? info.color : COLOR_ESTADO[x.estado]
        const texto = info ? String(info.orden) : String(indice)
        return (
          <Marker
            key={x.id}
            position={[x.ubicacion!.lat, x.ubicacion!.lon]}
            icon={icono(texto, color, elegida)}
            draggable={elegida}
            zIndexOffset={elegida ? 900 : 0}
            eventHandlers={{
              click: () => p.onSeleccionar(x.id),
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng()
                p.onMoverParada(x.id, { lat: ll.lat, lon: ll.lng })
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -12]}>
              {x.original}
              {elegida && <div className="chico">Arrastrá para ajustar</div>}
            </Tooltip>
          </Marker>
        )
      })}
    </MapContainer>
  )
}
