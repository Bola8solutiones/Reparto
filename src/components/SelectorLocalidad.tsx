import { useEffect, useMemo, useState } from 'react'
import type { Localidad, Provincia } from '../types'
import { obtenerLocalidades, obtenerProvincias } from '../services/georef'
import { normalizar } from '../lib/colores'

interface Props {
  localidad: Localidad | null
  onCambiar: (l: Localidad) => void
}

export function SelectorLocalidad({ localidad, onCambiar }: Props) {
  const [provincias, setProvincias] = useState<Provincia[]>([])
  const [provinciaId, setProvinciaId] = useState(localidad?.provinciaId ?? '')
  const [localidades, setLocalidades] = useState<Localidad[]>([])
  const [filtro, setFiltro] = useState('')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  const [abierta, setAbierta] = useState(false)

  useEffect(() => {
    obtenerProvincias()
      .then(setProvincias)
      .catch(() => setError('No se pudo cargar la lista de provincias. Revisá la conexión.'))
  }, [])

  useEffect(() => {
    if (!provinciaId) return
    setCargando(true)
    setError('')
    obtenerLocalidades(provinciaId)
      .then(setLocalidades)
      .catch(() => setError('No se pudieron cargar las localidades.'))
      .finally(() => setCargando(false))
  }, [provinciaId])

  const visibles = useMemo(() => {
    const f = normalizar(filtro)
    const lista = f ? localidades.filter((l) => normalizar(l.nombre).includes(f)) : localidades
    // Primero las que empiezan con lo escrito.
    return [...lista]
      .sort((a, b) => Number(!normalizar(a.nombre).startsWith(f)) - Number(!normalizar(b.nombre).startsWith(f)))
      .slice(0, 60)
  }, [filtro, localidades])

  // Nombres repetidos en la provincia: se aclara el departamento.
  const repetidos = useMemo(() => {
    const cuenta = new Map<string, number>()
    localidades.forEach((l) => cuenta.set(l.nombre, (cuenta.get(l.nombre) ?? 0) + 1))
    return cuenta
  }, [localidades])

  return (
    <div className="campo-grupo">
      <label>
        Provincia
        <select
          value={provinciaId}
          onChange={(e) => {
            setProvinciaId(e.target.value)
            setFiltro('')
            setAbierta(true)
          }}
        >
          <option value="">Elegí una provincia…</option>
          {provincias.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      </label>

      {provinciaId && (
        <label>
          Localidad
          <div className="buscador">
            <input
              value={abierta ? filtro : (localidad?.provinciaId === provinciaId ? localidad.nombre : filtro)}
              placeholder={cargando ? 'Cargando localidades…' : 'Escribí para buscar…'}
              disabled={cargando}
              onFocus={() => {
                setAbierta(true)
                setFiltro('')
              }}
              onBlur={() => setTimeout(() => setAbierta(false), 150)}
              onChange={(e) => setFiltro(e.target.value)}
            />
            {abierta && !cargando && (
              <ul className="sugerencias">
                {visibles.length === 0 && <li className="vacio">No hay localidades con ese nombre</li>}
                {visibles.map((l) => (
                  <li
                    key={l.id}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      onCambiar(l)
                      setFiltro('')
                      setAbierta(false)
                    }}
                  >
                    {l.nombre}
                    {(repetidos.get(l.nombre) ?? 0) > 1 || l.departamentoNombre !== l.nombre ? (
                      <span className="tenue"> · {l.departamentoNombre}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </label>
      )}
      {error && <p className="aviso error">{error}</p>}
    </div>
  )
}
