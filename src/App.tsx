import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  Candidato,
  LatLon,
  Localidad,
  ModoReparto,
  Parada,
  PuntoSalida,
  Repartidor,
  Resultado,
  RutaRepartidor,
} from './types'
import { Mapa } from './components/Mapa'
import { useDialogo } from './components/Dialogo'
import { Ayuda, Bienvenida, GuiaContexto } from './components/Guia'
import { cargarGuia, guardarGuia, ORDEN_AYUDAS, type EstadoGuia, type IdAyuda } from './lib/guia'
import {
  EJEMPLO_DIRECCIONES,
  EJEMPLO_LOCALIDAD,
  EJEMPLO_PROVINCIA,
  EJEMPLO_REPARTIDORES,
  EJEMPLO_SALIDA,
} from './lib/ejemplo'
import { obtenerLocalidades } from './services/georef'
import { PasoConfiguracion } from './components/PasoConfiguracion'
import { CargaDirecciones, type NuevaDireccion } from './components/CargaDirecciones'
import { RevisionDirecciones } from './components/RevisionDirecciones'
import { PasoRuta } from './components/PasoRuta'
import { geocodificar, limpiarDireccion } from './services/geocodificar'
import { obtenerMatriz, obtenerRecorrido } from './services/rutas'
import { enParalelo, nuevoId } from './lib/geo'
import type { EntradaOptimizador } from './lib/optimizador'

type Paso = 'config' | 'direcciones' | 'ruta'

interface Guardado {
  localidad: Localidad | null
  salida: PuntoSalida | null
  vuelve: boolean
  repartidores: Repartidor[]
  modo: ModoReparto
  paradas: Parada[]
  resultado: Resultado | null
  firmaResultado: string
}

const CLAVE = 'reparto:v1'

function cargarGuardado(): Partial<Guardado> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Guardado>
  } catch {
    return {}
  }
}

function optimizarEnSegundoPlano(entrada: EntradaOptimizador): Promise<number[][]> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./lib/optimizador.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (ev: MessageEvent<{ ok: boolean; rutas?: number[][]; error?: string }>) => {
      w.terminate()
      if (ev.data.ok && ev.data.rutas) resolve(ev.data.rutas)
      else reject(new Error(ev.data.error ?? 'Error al optimizar'))
    }
    w.onerror = (e) => {
      w.terminate()
      reject(new Error(e.message || 'Error al optimizar'))
    }
    w.postMessage(entrada)
  })
}

const inicial = cargarGuardado()

export default function App() {
  const [localidad, setLocalidad] = useState<Localidad | null>(inicial.localidad ?? null)
  const [salida, setSalida] = useState<PuntoSalida | null>(inicial.salida ?? null)
  const [vuelve, setVuelve] = useState(inicial.vuelve ?? false)
  const [repartidores, setRepartidores] = useState<Repartidor[]>(inicial.repartidores ?? [])
  const [modo, setModo] = useState<ModoReparto>(inicial.modo ?? 'paquetes')
  const [paradas, setParadas] = useState<Parada[]>(inicial.paradas ?? [])
  const [resultado, setResultado] = useState<Resultado | null>(inicial.resultado ?? null)
  const [firmaResultado, setFirmaResultado] = useState(inicial.firmaResultado ?? '')

  const [paso, setPaso] = useState<Paso>(() =>
    inicial.resultado ? 'ruta' : inicial.paradas?.length ? 'direcciones' : 'config',
  )
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [marcando, setMarcando] = useState<'salida' | string | null>(null)
  const [calculando, setCalculando] = useState<string | null>(null)
  const [errorCalculo, setErrorCalculo] = useState('')
  const [soloRepartidor, setSoloRepartidor] = useState<string | null>(null)
  const [vistaMapa, setVistaMapa] = useState(false) // en celular: alternar panel / mapa
  const { preguntar, dialogo } = useDialogo()
  const [guia, setGuia] = useState<EstadoGuia>(cargarGuia)
  const [ayudaAbierta, setAyudaAbierta] = useState(false) // cartel abierto desde el botón "?"
  const [cargandoEjemplo, setCargandoEjemplo] = useState(false)

  useEffect(() => guardarGuia(guia), [guia])

  // Guardar todo en el navegador.
  useEffect(() => {
    const datos: Guardado = { localidad, salida, vuelve, repartidores, modo, paradas, resultado, firmaResultado }
    localStorage.setItem(CLAVE, JSON.stringify(datos))
  }, [localidad, salida, vuelve, repartidores, modo, paradas, resultado, firmaResultado])

  const actualizar = useCallback((id: string, cambios: Partial<Parada>) => {
    setParadas((ps) => ps.map((x) => (x.id === id ? { ...x, ...cambios } : x)))
  }, [])

  const localidadRef = useRef(localidad)
  useEffect(() => {
    localidadRef.current = localidad
  }, [localidad])

  const buscar = useCallback(
    async (lista: { id: string; busqueda: string }[], localidadExplicita?: Localidad) => {
      const loc = localidadExplicita ?? localidadRef.current
      if (!loc || !lista.length) return
      const ids = new Set(lista.map((x) => x.id))
      setParadas((ps) => ps.map((x) => (ids.has(x.id) ? { ...x, estado: 'buscando' } : x)))
      await enParalelo(lista, 3, async (x) => {
        const r = await geocodificar(x.busqueda, loc)
        actualizar(x.id, { ...r, candidatos: r.candidatos, motivo: r.motivo })
      })
    },
    [actualizar],
  )

  // Si se cerró la página a mitad de una búsqueda, retomarla.
  useEffect(() => {
    const colgadas = paradas.filter((x) => x.estado === 'pendiente' || x.estado === 'buscando')
    if (colgadas.length) buscar(colgadas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const agregar = (items: NuevaDireccion[], localidadExplicita?: Localidad) => {
    const nuevas: Parada[] = items.map((it) => {
      const { busqueda, detalle } = limpiarDireccion(it.texto)
      return {
        id: nuevoId(),
        original: it.texto,
        busqueda,
        detalle: [it.detalle, detalle].filter(Boolean).join(' · ') || undefined,
        estado: 'pendiente',
      }
    })
    setParadas((ps) => [...ps, ...nuevas])
    buscar(nuevas, localidadExplicita)
  }

  const agregarUbicada = (texto: string, c: Candidato) => {
    const { busqueda, detalle } = limpiarDireccion(texto)
    setParadas((ps) => [
      ...ps,
      {
        id: nuevoId(),
        original: texto,
        busqueda,
        detalle,
        estado: 'ok',
        ubicacion: { lat: c.lat, lon: c.lon },
        etiqueta: c.etiqueta,
        fuente: c.fuente,
      },
    ])
  }

  const elegirCandidato = (id: string, c: Candidato) =>
    actualizar(id, {
      ubicacion: { lat: c.lat, lon: c.lon },
      etiqueta: c.etiqueta,
      fuente: c.fuente,
      estado: 'ok',
      motivo: undefined,
      candidatos: undefined,
    })

  const ubicarAMano = (id: string, p: LatLon) =>
    actualizar(id, { ubicacion: p, estado: 'ok', fuente: 'manual', motivo: undefined, candidatos: undefined })

  const cambiarLocalidad = async (l: Localidad) => {
    if (l.id === localidad?.id) return
    if (paradas.length || salida) {
      const r = await preguntar({
        titulo: `¿Cambiar a ${l.nombre}?`,
        mensaje: (
          <p>
            Se borran el punto de salida{paradas.length ? ` y las ${paradas.length} direcciones cargadas` : ''}, porque son de{' '}
            {localidad?.nombre}. Los repartidores se mantienen.
          </p>
        ),
        textoAceptar: 'Cambiar localidad',
        peligro: paradas.length > 0,
      })
      if (r !== 'aceptar') return
    }
    setLocalidad(l)
    setParadas([])
    setSalida(null)
    setResultado(null)
  }

  const quitarRepartidor = async (rep: Repartidor) => {
    const enRuta = resultado?.rutas.find((r) => r.repartidorId === rep.id)?.paradas.length ?? 0
    const r = await preguntar({
      titulo: `¿Quitar a ${rep.nombre}?`,
      mensaje: (
        <>
          <p>Se borra de la lista de repartidores.</p>
          {enRuta > 0 && (
            <p>
              <strong>Tiene {enRuta} entregas en la ruta calculada:</strong> después vas a tener que recalcularla para
              repartirlas entre los demás.
            </p>
          )}
          {rep.activo && (
            <p className="tenue">Si hoy no sale pero vuelve otro día, conviene destildarlo: queda guardado para la próxima.</p>
          )}
        </>
      ),
      textoAceptar: 'Quitar',
      textoAlternativa: rep.activo ? 'Solo destildar' : undefined,
      peligro: true,
    })
    if (r === 'aceptar') setRepartidores((rs) => rs.filter((x) => x.id !== rep.id))
    else if (r === 'alternativa') setRepartidores((rs) => rs.map((x) => (x.id === rep.id ? { ...x, activo: false } : x)))
  }

  const nuevoRecorrido = async () => {
    const r = await preguntar({
      titulo: '¿Empezar un recorrido nuevo?',
      mensaje: (
        <>
          <p>
            Se borran {paradas.length ? `las ${paradas.length} direcciones` : 'las direcciones'}
            {resultado ? ' y la ruta calculada' : ''}.
          </p>
          <p>Se mantienen la localidad, el punto de salida y los repartidores.</p>
        </>
      ),
      textoAceptar: 'Empezar de nuevo',
      peligro: true,
    })
    if (r !== 'aceptar') return
    setParadas([])
    setResultado(null)
    setFirmaResultado('')
    setSeleccionada(null)
    setSoloRepartidor(null)
    setMarcando(null)
    setErrorCalculo('')
    setVistaMapa(false)
    setPaso(localidad && salida && repartidores.some((x) => x.activo) ? 'direcciones' : 'config')
  }

  const cargarEjemplo = async () => {
    if (paradas.length || salida) {
      const r = await preguntar({
        titulo: '¿Cargar el reparto de ejemplo?',
        mensaje: (
          <p>
            Reemplaza la localidad, el punto de salida{paradas.length ? ` y las ${paradas.length} direcciones cargadas` : ''}{' '}
            por un reparto de muestra en Bahía Blanca. Tus repartidores se mantienen.
          </p>
        ),
        textoAceptar: 'Cargar ejemplo',
        peligro: paradas.length > 0,
      })
      if (r !== 'aceptar') return
    }
    setCargandoEjemplo(true)
    try {
      const loc = (await obtenerLocalidades(EJEMPLO_PROVINCIA)).find((l) => l.id === EJEMPLO_LOCALIDAD)
      if (!loc) throw new Error('sin localidad')
      setLocalidad(loc)
      setSalida(EJEMPLO_SALIDA)
      setVuelve(false)
      if (!repartidores.length) setRepartidores(EJEMPLO_REPARTIDORES)
      setResultado(null)
      setFirmaResultado('')
      setSeleccionada(null)
      setSoloRepartidor(null)
      setParadas([])
      agregar(EJEMPLO_DIRECCIONES, loc)
      setPaso('direcciones')
      setVistaMapa(false)
    } catch {
      await preguntar({
        titulo: 'No se pudo cargar el ejemplo',
        mensaje: <p>Revisá la conexión a internet y probá de nuevo.</p>,
        textoAceptar: 'Entendido',
      })
    } finally {
      setCargandoEjemplo(false)
    }
  }

  const cerrarBienvenida = (cambios: Partial<EstadoGuia>) => {
    setGuia((g) => ({ ...g, bienvenidaVista: true, ...cambios }))
    setAyudaAbierta(false)
  }

  const clickMapa = (p: LatLon) => {
    if (marcando === 'salida') setSalida({ ...p, etiqueta: 'Punto marcado en el mapa' })
    else if (marcando) {
      ubicarAMano(marcando, p)
      setSeleccionada(marcando)
    } else return
    setMarcando(null)
    setVistaMapa(false)
  }

  const activos = repartidores.filter((r) => r.activo)
  const modoEfectivo: ModoReparto = activos.length > 1 ? modo : 'eficiente'
  const firmaActual = useMemo(
    () =>
      JSON.stringify([
        salida && [salida.lat, salida.lon],
        vuelve,
        modoEfectivo,
        activos.map((r) => r.id),
        paradas.map((x) => [x.id, x.ubicacion?.lat, x.ubicacion?.lon]),
      ]),
    [salida, vuelve, modoEfectivo, activos, paradas],
  )

  const sinResolver = paradas.filter((x) => x.estado !== 'ok').length

  const calcular = async () => {
    if (!salida) return
    setErrorCalculo('')
    if (!paradas.length) return setErrorCalculo('No hay direcciones cargadas.')
    if (sinResolver) return setErrorCalculo(`Hay ${sinResolver} direcciones sin resolver. Revisalas en el paso anterior.`)
    try {
      const lista = paradas
      const puntos: LatLon[] = [salida, ...lista.map((x) => x.ubicacion!)]
      setCalculando('Midiendo distancias por calle…')
      const matriz = await obtenerMatriz(puntos, (h, t) =>
        setCalculando(t > 1 ? `Midiendo distancias por calle… ${Math.round((h / t) * 100)}%` : 'Midiendo distancias por calle…'),
      )
      setCalculando('Buscando el mejor orden…')
      const indices = await optimizarEnSegundoPlano({
        distancias: matriz.distancia,
        puntos,
        vehiculos: activos.length,
        vuelve,
        modo: modoEfectivo,
        tiempoMaxMs: lista.length <= 12 ? 400 : 2500,
      })
      setCalculando('Dibujando recorridos…')
      const rutas: RutaRepartidor[] = []
      for (let k = 0; k < activos.length; k++) {
        const ids = (indices[k] ?? []).map((i) => lista[i - 1].id)
        if (!ids.length) {
          rutas.push({ repartidorId: activos[k].id, paradas: [], distancia: 0, duracion: 0, llegadas: [], geometria: [] })
          continue
        }
        const pts = [salida, ...(indices[k] ?? []).map((i) => puntos[i]), ...(vuelve ? [salida] : [])]
        const rec = await obtenerRecorrido(pts)
        let d = 0
        let t = 0
        const llegadas = rec.tramos.slice(0, ids.length).map((tr) => ({ distancia: (d += tr.distancia), duracion: (t += tr.duracion) }))
        rutas.push({
          repartidorId: activos[k].id,
          paradas: ids,
          distancia: rec.tramos.reduce((s, tr) => s + tr.distancia, 0),
          duracion: rec.tramos.reduce((s, tr) => s + tr.duracion, 0),
          llegadas,
          geometria: rec.geometria,
        })
      }
      setResultado({ creado: new Date().toISOString(), modo: modoEfectivo, vuelve, rutas })
      setFirmaResultado(firmaActual)
      setSoloRepartidor(null)
    } catch (e) {
      setErrorCalculo(
        `No se pudo calcular la ruta: ${e instanceof Error ? e.message : 'error desconocido'}. Revisá la conexión y probá de nuevo.`,
      )
    } finally {
      setCalculando(null)
    }
  }

  const faltaConfig = !localidad
    ? 'Falta elegir la localidad.'
    : !salida
      ? 'Falta el punto de salida.'
      : !activos.length
        ? repartidores.length
          ? 'No hay repartidores tildados: tildá al menos uno para seguir.'
          : 'No hay repartidores cargados: agregá al menos uno para seguir.'
        : ''

  const condicionAyuda: Record<IdAyuda, boolean> = {
    localidad: paso === 'config' && !localidad,
    salida: paso === 'config' && !!localidad && !salida,
    repartidores: paso === 'config' && !!localidad && !!salida,
    cargar: paso === 'direcciones' && !faltaConfig,
    revisar: paso === 'direcciones' && !faltaConfig && paradas.length > 0,
    modos: paso === 'ruta' && !faltaConfig && !resultado,
    enviar: paso === 'ruta' && !faltaConfig && !!resultado,
  }
  const mostrarBienvenida = ayudaAbierta || (!guia.bienvenidaVista && !guia.apagada)
  const ayudaActual =
    guia.apagada || mostrarBienvenida ? null : (ORDEN_AYUDAS.find((id) => condicionAyuda[id] && !guia.vistas.includes(id)) ?? null)
  // Si un globito estuvo en pantalla y la persona hizo lo que explicaba (y por eso dejó
  // de corresponder), cuenta como visto aunque no haya tocado "Entendido".
  const ayudaMostrada = useRef<IdAyuda | null>(null)
  useEffect(() => {
    const anterior = ayudaMostrada.current
    if (anterior && anterior !== ayudaActual && !condicionAyuda[anterior]) {
      setGuia((g) => (g.vistas.includes(anterior) ? g : { ...g, vistas: [...g.vistas, anterior] }))
    }
    ayudaMostrada.current = ayudaActual
  })

  const contextoGuia = {
    actual: ayudaActual,
    entendido: (id: IdAyuda) => setGuia((g) => ({ ...g, vistas: [...g.vistas, id] })),
    apagar: () => setGuia((g) => ({ ...g, apagada: true })),
  }

  const pasos: { id: Paso; titulo: string; habilitado: boolean }[] = [
    { id: 'config', titulo: 'Configurar', habilitado: true },
    { id: 'direcciones', titulo: 'Direcciones', habilitado: !!(localidad && salida && activos.length) },
    { id: 'ruta', titulo: 'Ruta', habilitado: !!(localidad && salida && activos.length && paradas.length) },
  ]

  return (
    <GuiaContexto.Provider value={contextoGuia}>
    <div className={`app ${vistaMapa ? 'ver-mapa' : ''}`}>
      <header className="cabecera">
        <div className="marca">
          <span className="logo">➜</span> Reparto
          {localidad && <span className="tenue chico"> · {localidad.nombre}, {localidad.provinciaNombre}</span>}
        </div>
        <div className="cabecera-derecha">
        {(paradas.length > 0 || resultado) && (
          <button type="button" className="boton-nuevo" onClick={nuevoRecorrido}>
            + Nuevo recorrido
          </button>
        )}
        <button type="button" className="boton-ayuda" onClick={() => setAyudaAbierta(true)} aria-label="Ayuda" title="Ayuda">
          ?
        </button>
        <nav className="pasos">
          {pasos.map((p, i) => (
            <button
              key={p.id}
              className={paso === p.id ? 'activa' : ''}
              disabled={!p.habilitado}
              onClick={() => {
                setPaso(p.id)
                setMarcando(null)
              }}
            >
              <span className="num">{i + 1}</span> {p.titulo}
            </button>
          ))}
        </nav>
        </div>
      </header>

      <main className="cuerpo">
        <aside className="panel">
          {paso === 'config' && (
            <PasoConfiguracion
              localidad={localidad}
              onLocalidad={cambiarLocalidad}
              salida={salida}
              onSalida={setSalida}
              vuelve={vuelve}
              onVuelve={setVuelve}
              repartidores={repartidores}
              onRepartidores={setRepartidores}
              onQuitarRepartidor={quitarRepartidor}
              marcandoSalida={marcando === 'salida'}
              onMarcarSalida={() => {
                setMarcando(marcando === 'salida' ? null : 'salida')
                setVistaMapa(marcando !== 'salida')
              }}
              onSeguir={() => setPaso('direcciones')}
            />
          )}

          {paso !== 'config' && faltaConfig && (
            <div className="aviso aviso-bloqueo">
              <strong>{faltaConfig}</strong>
              <button type="button" className="primario" onClick={() => setPaso('config')}>
                Ir a Configurar
              </button>
            </div>
          )}

          {paso === 'direcciones' && localidad && (
            <div className="paso">
              <Ayuda id="cargar" titulo="Cargá las direcciones">
                Tres formas: <b>Tipear</b> (con sugerencias mientras escribís), <b>Pegar lista</b> (una por renglón, por
                ejemplo copiada de WhatsApp) o <b>Importar</b> un Excel. El piso, el depto y las aclaraciones se separan
                solos.
              </Ayuda>
              <CargaDirecciones localidad={localidad} onAgregar={(items) => agregar(items)} onAgregarUbicada={agregarUbicada} />
              <Ayuda id="revisar" titulo="Revisá antes de seguir">
                <span className="leyenda verde">Verde</span>: encontrada. <span className="leyenda ambar">Amarillo</span>:
                aparece en varios lugares o es aproximada; elegí la opción correcta o tocá "Está bien así".{' '}
                <span className="leyenda roja">Rojo</span>: no encontrada; corregí el texto o marcala en el mapa. Tocá una
                dirección para verla en el mapa: la seleccionada se puede arrastrar.
              </Ayuda>
              <RevisionDirecciones
                paradas={paradas}
                seleccionada={seleccionada}
                marcando={marcando !== 'salida' ? marcando : null}
                onSeleccionar={setSeleccionada}
                onCorregir={(id, texto) => {
                  // El texto corregido reemplaza al original: es el que ve el repartidor.
                  const { busqueda, detalle } = limpiarDireccion(texto)
                  const previa = paradas.find((x) => x.id === id)
                  // Se conserva el dato extra importado (ej. nombre del cliente) si no estaba en el texto.
                  const importado = previa?.detalle && !previa.original.includes(previa.detalle) ? previa.detalle : undefined
                  actualizar(id, {
                    original: texto,
                    busqueda,
                    detalle: [importado, detalle].filter(Boolean).join(' · ') || undefined,
                    ubicacion: undefined,
                    etiqueta: undefined,
                    fuente: undefined,
                    motivo: undefined,
                    candidatos: undefined,
                  })
                  buscar([{ id, busqueda }])
                }}
                onElegirCandidato={elegirCandidato}
                onConfirmar={(id) => actualizar(id, { estado: 'ok', motivo: undefined, candidatos: undefined })}
                onMarcar={(id) => {
                  setMarcando(marcando === id ? null : id)
                  setSeleccionada(id)
                  setVistaMapa(marcando !== id)
                }}
                onEliminar={(id) => setParadas((ps) => ps.filter((x) => x.id !== id))}
                onEliminarTodas={async () => {
                  const r = await preguntar({
                    titulo: `¿Borrar las ${paradas.length} direcciones?`,
                    mensaje: <p>Se borran todas las direcciones cargadas{resultado ? ' y la ruta calculada' : ''}. No se puede deshacer.</p>,
                    textoAceptar: 'Borrar todas',
                    peligro: true,
                  })
                  if (r === 'aceptar') {
                    setParadas([])
                    setResultado(null)
                  }
                }}
              />
              <div className="pie-paso">
                <button type="button" className="primario grande" disabled={!paradas.length || sinResolver > 0} onClick={() => setPaso('ruta')}>
                  Seguir: armar la ruta →
                </button>
                {paradas.length > 0 && sinResolver > 0 && (
                  <p className="tenue chico">
                    Quedan {sinResolver} direcciones por resolver (buscando, para revisar o no encontradas).
                  </p>
                )}
              </div>
            </div>
          )}

          {paso === 'ruta' && salida && !faltaConfig && (
            <PasoRuta
              modo={modo}
              onModo={setModo}
              repartidores={repartidores}
              paradas={paradas}
              salida={salida}
              resultado={resultado}
              desactualizado={firmaActual !== firmaResultado}
              calculando={calculando}
              error={errorCalculo}
              onCalcular={calcular}
              soloRepartidor={soloRepartidor}
              onSoloRepartidor={setSoloRepartidor}
              onSeleccionar={(id) => {
                setSeleccionada(id)
                setVistaMapa(true)
              }}
            />
          )}
        </aside>

        <div className="zona-mapa">
          {marcando && (
            <div className="banda-marcando">
              {marcando === 'salida' ? 'Tocá el mapa donde está el punto de salida' : 'Tocá el mapa donde va esta dirección'}
              <button type="button" onClick={() => setMarcando(null)}>
                Cancelar
              </button>
            </div>
          )}
          <Mapa
            centro={localidad?.centroide ?? null}
            salida={salida}
            paradas={paradas}
            resultado={paso === 'ruta' ? resultado : null}
            repartidores={repartidores}
            soloRepartidor={soloRepartidor}
            seleccionada={seleccionada}
            marcando={!!marcando}
            onClickMapa={clickMapa}
            onSeleccionar={(id) => {
              setSeleccionada(id)
              if (paso === 'config') setPaso('direcciones')
            }}
            onMoverParada={ubicarAMano}
            onElegirCandidato={elegirCandidato}
            onMoverSalida={(p) => salida && setSalida({ ...salida, ...p })}
          />
        </div>
      </main>

      {mostrarBienvenida && (
        <Bienvenida
          desdeAyuda={ayudaAbierta}
          onEmpezar={() => cerrarBienvenida(ayudaAbierta ? { apagada: false, vistas: [] } : {})}
          onSaltar={() => cerrarBienvenida(ayudaAbierta ? {} : { apagada: true })}
          onEjemplo={() => {
            cerrarBienvenida(ayudaAbierta ? { apagada: false, vistas: [] } : {})
            cargarEjemplo()
          }}
        />
      )}
      {cargandoEjemplo && <div className="cargando-ejemplo">Cargando el ejemplo…</div>}
      {dialogo}

      <button type="button" className="alternar-vista" onClick={() => setVistaMapa((v) => !v)}>
        {vistaMapa ? 'Ver lista' : 'Ver mapa'}
      </button>
    </div>
    </GuiaContexto.Provider>
  )
}
