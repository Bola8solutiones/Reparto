import { useState } from 'react'
import type { ModoReparto, Parada, PuntoSalida, Repartidor, Resultado } from '../types'
import { colorRepartidor } from '../lib/colores'
import { formatoDuracion, formatoKm } from '../lib/geo'
import { Ayuda } from './Guia'
import { enlaceWhatsApp, enlacesGoogleMaps, mensajeWhatsApp } from '../lib/enlaces'

interface Props {
  modo: ModoReparto
  onModo: (m: ModoReparto) => void
  repartidores: Repartidor[]
  paradas: Parada[]
  salida: PuntoSalida
  resultado: Resultado | null
  desactualizado: boolean
  calculando: string | null
  error: string
  onCalcular: () => void
  soloRepartidor: string | null
  onSoloRepartidor: (id: string | null) => void
  onSeleccionar: (id: string) => void
}

/** El detalle solo se muestra si no está ya escrito en la dirección original. */
const extra = (x: Parada) => (x.detalle && !x.original.includes(x.detalle) ? x.detalle : undefined)

const MODOS: { id: ModoReparto; titulo: string; texto: string }[] = [
  { id: 'paquetes', titulo: 'Parejo por paquetes', texto: 'Cada uno lleva casi la misma cantidad de entregas.' },
  { id: 'km', titulo: 'Parejo por kilómetros', texto: 'Recorridos de largo parecido, aunque varíe la cantidad.' },
  { id: 'eficiente', titulo: 'Lo más eficiente', texto: 'Menos kilómetros entre todos, aunque quede desparejo.' },
]

export function PasoRuta(p: Props) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const activos = p.repartidores.filter((r) => r.activo)
  const porId = new Map(p.paradas.map((x) => [x.id, x]))
  const varios = activos.length > 1

  return (
    <div className="paso">
      <Ayuda id="modos" titulo="Armá la ruta">
        {varios
          ? 'Elegí cómo repartir entre los repartidores: parejo por paquetes, parejo por kilómetros o lo más eficiente. Después tocá "Calcular ruta".'
          : 'Tocá "Calcular ruta" y la app busca el mejor orden de entrega.'}
      </Ayuda>

      {varios && (
        <section>
          <h2>¿Cómo repartimos entre {activos.length} repartidores?</h2>
          <div className="modos">
            {MODOS.map((m) => (
              <label key={m.id} className={`modo ${p.modo === m.id ? 'activo' : ''}`}>
                <input type="radio" name="modo" checked={p.modo === m.id} onChange={() => p.onModo(m.id)} />
                <strong>{m.titulo}</strong>
                <span className="tenue chico">{m.texto}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      <section>
        <button type="button" className="primario grande" disabled={!!p.calculando} onClick={p.onCalcular}>
          {p.calculando ?? (p.resultado ? 'Recalcular ruta' : 'Calcular ruta')}
        </button>
        {p.error && <p className="aviso error">{p.error}</p>}
        {p.resultado && p.desactualizado && !p.calculando && (
          <p className="aviso">Cambiaste datos desde el último cálculo. Recalculá para actualizar la ruta.</p>
        )}
      </section>

      {p.resultado && (
        <section>
          <Ayuda id="enviar" titulo="¡Listo! Mandá la ruta">
            Cada repartidor tiene su color en el mapa. Con <b>Enviar por WhatsApp</b> le llega la lista en orden con los
            links para navegar en Google Maps. {varios && 'Podés cambiar la forma de repartir y recalcular para comparar.'}
          </Ayuda>
          <h2>Resultado</h2>
          <ResumenTotal resultado={p.resultado} />
          <ul className="rutas">
            {p.resultado.rutas.map((r) => {
              const idx = p.repartidores.findIndex((x) => x.id === r.repartidorId)
              const rep = p.repartidores[idx]
              if (!rep) return null
              const paradas = r.paradas.map((id) => porId.get(id)).filter((x): x is Parada => !!x)
              const puntos = [p.salida, ...paradas.map((x) => x.ubicacion!), ...(p.resultado!.vuelve ? [p.salida] : [])]
              const enlaces = paradas.length ? enlacesGoogleMaps(puntos) : []
              const mensaje = mensajeWhatsApp({
                repartidor: rep.nombre,
                paradas: paradas.map((x) => ({ texto: x.original, detalle: extra(x) })),
                distancia: r.distancia,
                duracion: r.duracion,
                enlaces,
              })
              const expandida = abierta === r.repartidorId
              const soloEsta = p.soloRepartidor === r.repartidorId
              return (
                <li key={r.repartidorId} className="ruta" style={{ borderLeftColor: colorRepartidor(idx) }}>
                  <div className="ruta-cabecera">
                    <span className="punto-color" style={{ background: colorRepartidor(idx) }} />
                    <strong className="crece">{rep.nombre}</strong>
                    {paradas.length ? (
                      <span className="chico">
                        {paradas.length} entregas · {formatoKm(r.distancia)} · ~{formatoDuracion(r.duracion)}
                      </span>
                    ) : (
                      <span className="tenue chico">Sin entregas en este reparto</span>
                    )}
                  </div>
                  {paradas.length > 0 && (
                    <>
                      <div className="acciones">
                        <button type="button" onClick={() => setAbierta(expandida ? null : r.repartidorId)}>
                          {expandida ? 'Ocultar paradas' : 'Ver paradas'}
                        </button>
                        {varios && (
                          <button
                            type="button"
                            className={soloEsta ? 'activo' : ''}
                            onClick={() => p.onSoloRepartidor(soloEsta ? null : r.repartidorId)}
                          >
                            {soloEsta ? 'Ver todas en el mapa' : 'Ver solo esta en el mapa'}
                          </button>
                        )}
                        <a className="boton whatsapp" href={enlaceWhatsApp(mensaje, rep.telefono)} target="_blank" rel="noreferrer">
                          Enviar por WhatsApp
                        </a>
                      </div>
                      <div className="enlaces">
                        {enlaces.map((e, k) => (
                          <a key={k} className="boton" href={e} target="_blank" rel="noreferrer">
                            {enlaces.length > 1 ? `Google Maps · tramo ${k + 1}` : 'Abrir en Google Maps'}
                          </a>
                        ))}
                      </div>
                      {enlaces.length > 1 && (
                        <p className="tenue chico">
                          Google Maps acepta hasta 10 paradas por enlace: abrí el tramo siguiente cuando termines el anterior.
                        </p>
                      )}
                      {expandida && (
                        <ol className="orden">
                          <li className="tenue">Salida: {p.salida.etiqueta}</li>
                          {paradas.map((x, k) => (
                            <li key={x.id} onClick={() => p.onSeleccionar(x.id)}>
                              <span className="crece">
                                {x.original}
                                {extra(x) && <span className="tenue chico"> · {extra(x)}</span>}
                              </span>
                              <span className="tenue chico">
                                {formatoKm(r.llegadas[k]?.distancia ?? 0)} · {formatoDuracion(r.llegadas[k]?.duracion ?? 0)}
                              </span>
                            </li>
                          ))}
                          {p.resultado!.vuelve && <li className="tenue">Vuelta a la salida</li>}
                        </ol>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="tenue chico">
            Los tiempos son de manejo estimado, sin contar el tiempo de cada entrega.
          </p>
        </section>
      )}
    </div>
  )
}

function ResumenTotal({ resultado }: { resultado: Resultado }) {
  const total = resultado.rutas.reduce((s, r) => s + r.distancia, 0)
  const conEntregas = resultado.rutas.filter((r) => r.paradas.length)
  const masLarga = Math.max(...resultado.rutas.map((r) => r.duracion))
  return (
    <div className="totales">
      <div>
        <span className="tenue chico">Total recorrido</span>
        <strong>{formatoKm(total)}</strong>
      </div>
      <div>
        <span className="tenue chico">Repartidores</span>
        <strong>{conEntregas.length}</strong>
      </div>
      <div>
        <span className="tenue chico">Termina el último</span>
        <strong>~{formatoDuracion(masLarga)}</strong>
      </div>
    </div>
  )
}
