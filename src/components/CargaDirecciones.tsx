import { useState } from 'react'
import type { Candidato, Localidad } from '../types'
import { BuscadorDireccion } from './BuscadorDireccion'
import { adivinarColumnas, leerArchivo, leerPegado, type Tabla } from '../lib/importar'

export interface NuevaDireccion {
  texto: string
  detalle?: string
}

interface Props {
  localidad: Localidad
  onAgregar: (items: NuevaDireccion[]) => void
  onAgregarUbicada: (texto: string, c: Candidato) => void
}

type Pestaña = 'tipear' | 'pegar' | 'importar'

export function CargaDirecciones({ localidad, onAgregar, onAgregarUbicada }: Props) {
  const [pestaña, setPestaña] = useState<Pestaña>('tipear')
  const [pegado, setPegado] = useState('')
  const [tabla, setTabla] = useState<Tabla | null>(null)
  const [colsDireccion, setColsDireccion] = useState<number[]>([])
  const [colDetalle, setColDetalle] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [nombreArchivo, setNombreArchivo] = useState('')

  const lineas = leerPegado(pegado)

  const abrirArchivo = async (archivo: File | undefined) => {
    if (!archivo) return
    setError('')
    try {
      const t = await leerArchivo(archivo)
      const g = adivinarColumnas(t)
      setTabla(t)
      setColsDireccion(g.direccion)
      setColDetalle(g.detalle)
      setNombreArchivo(archivo.name)
    } catch (e) {
      setTabla(null)
      setError(e instanceof Error ? e.message : 'No se pudo leer el archivo.')
    }
  }

  const filasImport: NuevaDireccion[] = tabla
    ? tabla.filas
        .map((f) => ({
          texto: colsDireccion.map((c) => f[c] ?? '').filter(Boolean).join(' ').trim(),
          detalle: colDetalle != null ? f[colDetalle] || undefined : undefined,
        }))
        .filter((x) => x.texto)
    : []

  return (
    <section>
      <div className="pestañas" role="tablist">
        {(
          [
            ['tipear', 'Tipear'],
            ['pegar', 'Pegar lista'],
            ['importar', 'Importar archivo'],
          ] as const
        ).map(([id, txt]) => (
          <button key={id} role="tab" aria-selected={pestaña === id} className={pestaña === id ? 'activa' : ''} onClick={() => setPestaña(id)}>
            {txt}
          </button>
        ))}
      </div>

      {pestaña === 'tipear' && (
        <>
          <BuscadorDireccion
            localidad={localidad}
            autoFocus
            placeholder="Calle y altura, ej.: Belgrano 1234"
            onElegir={onAgregarUbicada}
            onTexto={(t) => onAgregar([{ texto: t }])}
          />
          <p className="tenue chico">Elegí una sugerencia para que quede bien ubicada de entrada, o tocá Agregar igual.</p>
        </>
      )}

      {pestaña === 'pegar' && (
        <>
          <textarea
            rows={7}
            value={pegado}
            onChange={(e) => setPegado(e.target.value)}
            placeholder={'Una dirección por renglón:\nBelgrano 1234\nSan Martín 560 piso 2 dto B\nAv. Libertad 89, casa con rejas verdes'}
          />
          <button
            type="button"
            className="primario"
            disabled={!lineas.length}
            onClick={() => {
              onAgregar(lineas.map((texto) => ({ texto })))
              setPegado('')
            }}
          >
            Agregar {lineas.length || ''} {lineas.length === 1 ? 'dirección' : 'direcciones'}
          </button>
        </>
      )}

      {pestaña === 'importar' && (
        <>
          <label className="archivo">
            <input type="file" accept=".xlsx,.csv,.txt" onChange={(e) => abrirArchivo(e.target.files?.[0])} />
            <span>{nombreArchivo || 'Elegir Excel (.xlsx) o CSV'}</span>
          </label>
          {error && <p className="aviso error">{error}</p>}
          {tabla && (
            <div className="import-config">
              <p className="chico">
                <strong>¿Qué columna tiene la dirección?</strong> Si la calle y la altura están separadas, tildá las dos.
              </p>
              <div className="columnas">
                {tabla.encabezados.map((h, i) => (
                  <label key={i} className="check">
                    <input
                      type="checkbox"
                      checked={colsDireccion.includes(i)}
                      onChange={(e) =>
                        setColsDireccion((cs) => (e.target.checked ? [...cs, i].sort((a, b) => a - b) : cs.filter((c) => c !== i)))
                      }
                    />
                    {h}
                  </label>
                ))}
              </div>
              <label className="chico">
                Dato extra para el repartidor (nombre, observaciones):
                <select value={colDetalle ?? ''} onChange={(e) => setColDetalle(e.target.value === '' ? null : Number(e.target.value))}>
                  <option value="">Ninguno</option>
                  {tabla.encabezados.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
              <div className="vista-previa">
                {filasImport.slice(0, 4).map((f, i) => (
                  <div key={i}>
                    {f.texto}
                    {f.detalle && <span className="tenue"> · {f.detalle}</span>}
                  </div>
                ))}
                {filasImport.length > 4 && <div className="tenue">… y {filasImport.length - 4} más</div>}
              </div>
              <button
                type="button"
                className="primario"
                disabled={!filasImport.length}
                onClick={() => {
                  onAgregar(filasImport)
                  setTabla(null)
                  setNombreArchivo('')
                }}
              >
                Importar {filasImport.length} direcciones
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
