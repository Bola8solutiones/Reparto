import { useState } from 'react'
import type { Localidad, PuntoSalida, Repartidor } from '../types'
import { SelectorLocalidad } from './SelectorLocalidad'
import { BuscadorDireccion } from './BuscadorDireccion'
import { geocodificar, limpiarDireccion } from '../services/geocodificar'
import { colorRepartidor } from '../lib/colores'
import { nuevoId } from '../lib/geo'
import { Ayuda } from './Guia'

interface Props {
  localidad: Localidad | null
  onLocalidad: (l: Localidad) => void
  salida: PuntoSalida | null
  onSalida: (s: PuntoSalida | null) => void
  vuelve: boolean
  onVuelve: (v: boolean) => void
  repartidores: Repartidor[]
  onRepartidores: (r: Repartidor[]) => void
  onQuitarRepartidor: (r: Repartidor) => void
  marcandoSalida: boolean
  onMarcarSalida: () => void
  onSeguir: () => void
}

export function PasoConfiguracion(p: Props) {
  const [buscando, setBuscando] = useState(false)
  const [avisoSalida, setAvisoSalida] = useState('')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')

  const buscarSalida = async (texto: string) => {
    if (!p.localidad) return
    setBuscando(true)
    setAvisoSalida('')
    const r = await geocodificar(limpiarDireccion(texto).busqueda, p.localidad)
    setBuscando(false)
    if (r.ubicacion) {
      p.onSalida({ ...r.ubicacion, etiqueta: r.etiqueta ?? texto })
      if (r.estado !== 'ok') setAvisoSalida(`${r.motivo ?? ''} Si no es ahí, arrastrá el punto en el mapa.`)
    } else setAvisoSalida(r.motivo ?? 'No encontramos esa dirección. Marcala en el mapa.')
  }

  const usarMiUbicacion = () => {
    if (!navigator.geolocation) return setAvisoSalida('Este dispositivo no permite obtener la ubicación.')
    navigator.geolocation.getCurrentPosition(
      (pos) => p.onSalida({ lat: pos.coords.latitude, lon: pos.coords.longitude, etiqueta: 'Mi ubicación' }),
      () => setAvisoSalida('No se pudo obtener tu ubicación (¿diste permiso?).'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const agregarRepartidor = () => {
    if (!nombre.trim()) return
    p.onRepartidores([...p.repartidores, { id: nuevoId(), nombre: nombre.trim(), telefono: telefono.trim() || undefined, activo: true }])
    setNombre('')
    setTelefono('')
  }

  const activos = p.repartidores.filter((r) => r.activo).length
  const listo = p.localidad && p.salida && activos > 0

  return (
    <div className="paso">
      <section>
        <Ayuda id="localidad" titulo="Empezá por acá">
          Elegí la provincia y escribí el nombre de tu localidad. Las direcciones se van a buscar ahí.
        </Ayuda>
        <h2>¿Dónde repartimos?</h2>
        <SelectorLocalidad localidad={p.localidad} onCambiar={p.onLocalidad} />
      </section>

      {p.localidad && (
        <section>
          <Ayuda id="salida" titulo="¿Desde dónde salen?">
            Escribí la dirección del depósito o de tu casa y elegí la sugerencia. También podés tocar el mapa o usar tu
            ubicación. Si los repartidores vuelven al terminar, tildá la opción de abajo.
          </Ayuda>
          <h2>Punto de salida</h2>
          <p className="tenue">Depósito, casa o desde donde arranca el reparto.</p>
          {p.salida ? (
            <div className="tarjeta-salida">
              <span className="pin-salida">⌂</span>
              <div className="crece">
                <strong>{p.salida.etiqueta}</strong>
                <div className="tenue chico">Podés arrastrar el punto en el mapa para ajustarlo.</div>
              </div>
              <button type="button" className="link" onClick={() => p.onSalida(null)}>
                Cambiar
              </button>
            </div>
          ) : (
            <>
              <BuscadorDireccion
                localidad={p.localidad}
                placeholder="Dirección del depósito o casa"
                textoBoton={buscando ? 'Buscando…' : 'Usar'}
                onElegir={(texto, c) => p.onSalida({ lat: c.lat, lon: c.lon, etiqueta: c.etiqueta || texto })}
                onTexto={buscarSalida}
              />
              <div className="fila botones-sec">
                <button type="button" className={p.marcandoSalida ? 'activo' : ''} onClick={p.onMarcarSalida}>
                  {p.marcandoSalida ? 'Tocá el mapa…' : 'Marcar en el mapa'}
                </button>
                <button type="button" onClick={usarMiUbicacion}>
                  Usar mi ubicación
                </button>
              </div>
            </>
          )}
          {avisoSalida && <p className="aviso">{avisoSalida}</p>}
          <label className="check">
            <input type="checkbox" checked={p.vuelve} onChange={(e) => p.onVuelve(e.target.checked)} />
            Al terminar, vuelven al punto de salida
          </label>
        </section>
      )}

      {p.localidad && (
        <section>
          <Ayuda id="repartidores" titulo="¿Quiénes reparten?">
            Agregá a cada repartidor con su WhatsApp (es opcional, sirve para mandarle la ruta). Tildá los que salen
            hoy: si son varios, la app reparte las entregas entre ellos.
          </Ayuda>
          <h2>Repartidores</h2>
          <p className="tenue">Tildá los que salen hoy. Si son varios, las entregas se reparten entre ellos.</p>
          <ul className="repartidores">
            {p.repartidores.map((r, i) => (
              <li key={r.id}>
                <label className="check crece">
                  <input
                    type="checkbox"
                    checked={r.activo}
                    onChange={(e) =>
                      p.onRepartidores(p.repartidores.map((x) => (x.id === r.id ? { ...x, activo: e.target.checked } : x)))
                    }
                  />
                  <span className="punto-color" style={{ background: colorRepartidor(i) }} />
                  <span>
                    {r.nombre}
                    {r.telefono && <span className="tenue chico"> · {r.telefono}</span>}
                  </span>
                </label>
                <button
                  type="button"
                  className="link peligro"
                  onClick={() => p.onQuitarRepartidor(r)}
                  aria-label={`Quitar a ${r.nombre}`}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
          {activos === 0 && (
            <p className="aviso">
              {p.repartidores.length
                ? 'No hay repartidores tildados: tildá al menos uno para seguir.'
                : 'No hay repartidores cargados: agregá al menos uno para seguir.'}
            </p>
          )}
          <form
            className="fila nuevo-repartidor"
            onSubmit={(e) => {
              e.preventDefault()
              agregarRepartidor()
            }}
          >
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" />
            <input
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="WhatsApp (opcional)"
              inputMode="tel"
            />
            <button type="submit" disabled={!nombre.trim()}>
              Agregar
            </button>
          </form>
          <p className="tenue chico">El WhatsApp sirve para mandarle su ruta. Con código de país, ej.: 5493492123456</p>
        </section>
      )}

      <div className="pie-paso">
        <button type="button" className="primario grande" disabled={!listo} onClick={p.onSeguir}>
          Seguir: cargar direcciones →
        </button>
        {!listo && p.localidad && (
          <p className="tenue chico">
            Falta {!p.salida ? 'el punto de salida' : 'al menos un repartidor tildado'}.
          </p>
        )}
      </div>
    </div>
  )
}
