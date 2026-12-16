import { useEffect, useRef, useState } from 'react'
import type { Candidato, Localidad } from '../types'
import { sugerencias } from '../services/geocodificar'

interface Props {
  localidad: Localidad
  placeholder?: string
  textoBoton?: string
  /** El usuario eligió una sugerencia (dirección ya ubicada). */
  onElegir: (texto: string, c: Candidato) => void
  /** El usuario confirmó texto libre sin elegir sugerencia. */
  onTexto: (texto: string) => void
  autoFocus?: boolean
}

export function BuscadorDireccion({ localidad, placeholder, textoBoton = 'Agregar', onElegir, onTexto, autoFocus }: Props) {
  const [texto, setTexto] = useState('')
  const [lista, setLista] = useState<Candidato[]>([])
  const [activa, setActiva] = useState(-1)
  const [abierta, setAbierta] = useState(false)
  const consulta = useRef(0)

  useEffect(() => {
    const id = ++consulta.current
    if (texto.trim().length < 4) {
      setLista([])
      return
    }
    const t = setTimeout(async () => {
      const res = await sugerencias(texto, localidad)
      if (id === consulta.current) {
        setLista(res)
        setActiva(-1)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [texto, localidad])

  const limpiar = () => {
    setTexto('')
    setLista([])
    setAbierta(false)
  }

  const confirmar = () => {
    if (activa >= 0 && lista[activa]) {
      onElegir(texto, lista[activa])
    } else if (texto.trim()) {
      onTexto(texto.trim())
    } else return
    limpiar()
  }

  return (
    <div className="buscador">
      <div className="fila">
        <input
          value={texto}
          autoFocus={autoFocus}
          placeholder={placeholder ?? 'Ej.: Belgrano 1234'}
          onChange={(e) => {
            setTexto(e.target.value)
            setAbierta(true)
          }}
          onFocus={() => setAbierta(true)}
          onBlur={() => setTimeout(() => setAbierta(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiva((a) => Math.min(a + 1, lista.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiva((a) => Math.max(a - 1, -1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              confirmar()
            } else if (e.key === 'Escape') setAbierta(false)
          }}
        />
        <button type="button" className="primario" onClick={confirmar} disabled={!texto.trim()}>
          {textoBoton}
        </button>
      </div>
      {abierta && lista.length > 0 && (
        <ul className="sugerencias" role="listbox">
          {lista.map((c, i) => (
            <li
              key={`${c.lat},${c.lon}`}
              role="option"
              aria-selected={i === activa}
              className={i === activa ? 'activa' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                onElegir(texto, c)
                limpiar()
              }}
            >
              {c.etiqueta}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
