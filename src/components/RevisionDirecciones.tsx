import { useState } from 'react'
import type { Candidato, EstadoParada, Parada } from '../types'
import { formatoKm } from '../lib/geo'

interface Props {
  paradas: Parada[]
  seleccionada: string | null
  marcando: string | null
  onSeleccionar: (id: string) => void
  onCorregir: (id: string, texto: string) => void
  onElegirCandidato: (id: string, c: Candidato) => void
  onConfirmar: (id: string) => void
  onMarcar: (id: string) => void
  onEliminar: (id: string) => void
  onEliminarTodas: () => void
}

const TEXTO_ESTADO: Record<EstadoParada, string> = {
  pendiente: 'En espera',
  buscando: 'Buscando…',
  ok: 'Encontrada',
  dudosa: 'Revisar',
  no_encontrada: 'No encontrada',
}

const ORDEN: Record<EstadoParada, number> = { no_encontrada: 0, dudosa: 1, buscando: 2, pendiente: 3, ok: 4 }

type Filtro = 'todas' | 'revisar'

export function RevisionDirecciones(p: Props) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [editando, setEditando] = useState<string | null>(null)
  const [texto, setTexto] = useState('')

  const cuenta = (e: EstadoParada[]) => p.paradas.filter((x) => e.includes(x.estado)).length
  const aRevisar = cuenta(['dudosa', 'no_encontrada'])
  const enCurso = cuenta(['pendiente', 'buscando'])

  // Las que necesitan atención arriba; dentro de cada grupo, el orden de carga.
  const lista = p.paradas
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => filtro === 'todas' || x.estado === 'dudosa' || x.estado === 'no_encontrada')
    .sort((a, b) => ORDEN[a.x.estado] - ORDEN[b.x.estado] || a.i - b.i)

  if (!p.paradas.length) return <p className="tenue vacio-lista">Todavía no cargaste direcciones.</p>

  return (
    <section>
      <div className="resumen-estados">
        <span>
          <b>{p.paradas.length}</b> direcciones
        </span>
        <span className="estado-ok">✓ {cuenta(['ok'])}</span>
        {aRevisar > 0 && <span className="estado-dudosa">⚠ {aRevisar} para revisar</span>}
        {enCurso > 0 && <span className="tenue">buscando {enCurso}…</span>}
        <span className="crece" />
        <div className="segmentado chico">
          <button className={filtro === 'todas' ? 'activa' : ''} onClick={() => setFiltro('todas')}>
            Todas
          </button>
          <button className={filtro === 'revisar' ? 'activa' : ''} onClick={() => setFiltro('revisar')}>
            A revisar
          </button>
        </div>
      </div>

      <ul className="paradas">
        {lista.map(({ x, i }) => (
          <li
            key={x.id}
            className={`parada estado-${x.estado} ${p.seleccionada === x.id ? 'seleccionada' : ''}`}
            onClick={() => p.onSeleccionar(x.id)}
          >
            <div className="parada-cabecera">
              <span className="numero">{i + 1}</span>
              <div className="crece">
                <div className="parada-texto">{x.original}</div>
                {x.detalle && <div className="tenue chico">{x.detalle}</div>}
                {x.etiqueta && x.estado !== 'no_encontrada' && (
                  <div className="chico encontrada">
                    → {x.etiqueta}
                    {x.fuente === 'osm' && <span className="tenue"> (OpenStreetMap)</span>}
                    {x.fuente === 'manual' && <span className="tenue"> (marcada a mano)</span>}
                  </div>
                )}
              </div>
              <span className={`insignia insignia-${x.estado}`}>{TEXTO_ESTADO[x.estado]}</span>
            </div>

            {x.motivo && (x.estado === 'dudosa' || x.estado === 'no_encontrada') && <p className="motivo">{x.motivo}</p>}

            {x.estado === 'dudosa' && x.candidatos && x.candidatos.length > 1 && (
              <div className="candidatos">
                <span className="tenue chico">Opciones (también marcadas en el mapa con su letra):</span>
                {x.candidatos.map((c, k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      p.onElegirCandidato(x.id, c)
                    }}
                  >
                    <b className="letra">{'ABCDEFGH'[k]}</b> {c.etiqueta}{' '}
                    <span className="tenue">· a {formatoKm(c.distanciaCentro)} del centro</span>
                  </button>
                ))}
              </div>
            )}

            {editando === x.id ? (
              <form
                className="fila"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault()
                  if (texto.trim()) p.onCorregir(x.id, texto.trim())
                  setEditando(null)
                }}
              >
                <input value={texto} autoFocus onChange={(e) => setTexto(e.target.value)} />
                <button type="submit" className="primario">
                  Buscar
                </button>
                <button type="button" onClick={() => setEditando(null)}>
                  Cancelar
                </button>
              </form>
            ) : (
              <div className="acciones" onClick={(e) => e.stopPropagation()}>
                {x.estado === 'dudosa' && (
                  <button type="button" onClick={() => p.onConfirmar(x.id)}>
                    Está bien así
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditando(x.id)
                    setTexto(x.busqueda)
                  }}
                >
                  Corregir texto
                </button>
                <button
                  type="button"
                  className={p.marcando === x.id ? 'activo' : ''}
                  onClick={() => p.onMarcar(x.id)}
                >
                  {p.marcando === x.id ? 'Tocá el mapa…' : 'Marcar en mapa'}
                </button>
                <button type="button" className="link peligro" onClick={() => p.onEliminar(x.id)}>
                  Quitar
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="link peligro chico" onClick={p.onEliminarTodas}>
        Borrar todas las direcciones
      </button>
    </section>
  )
}
