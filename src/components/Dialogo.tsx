import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export type RespuestaDialogo = 'aceptar' | 'alternativa' | 'cancelar'

export interface OpcionesDialogo {
  titulo: string
  mensaje?: ReactNode
  textoAceptar?: string
  textoCancelar?: string
  /** Botón intermedio opcional (ej.: "Solo destildar"). */
  textoAlternativa?: string
  /** Pinta el botón principal en rojo (acciones que borran algo). */
  peligro?: boolean
}

/** Cartel de confirmación con el diseño de la app. `preguntar` devuelve qué botón se tocó. */
export function useDialogo() {
  const [abierto, setAbierto] = useState<OpcionesDialogo | null>(null)
  const resolver = useRef<((r: RespuestaDialogo) => void) | null>(null)

  const preguntar = useCallback((op: OpcionesDialogo) => {
    resolver.current?.('cancelar')
    setAbierto(op)
    return new Promise<RespuestaDialogo>((res) => {
      resolver.current = res
    })
  }, [])

  const responder = useCallback((r: RespuestaDialogo) => {
    resolver.current?.(r)
    resolver.current = null
    setAbierto(null)
  }, [])

  const dialogo = abierto ? <Dialogo op={abierto} onResponder={responder} /> : null
  return { preguntar, dialogo }
}

function Dialogo({ op, onResponder }: { op: OpcionesDialogo; onResponder: (r: RespuestaDialogo) => void }) {
  const principal = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    principal.current?.focus()
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onResponder('cancelar')
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onResponder])

  return (
    <div className="dialogo-fondo" onMouseDown={(e) => e.target === e.currentTarget && onResponder('cancelar')}>
      <div className="dialogo" role="alertdialog" aria-modal="true" aria-labelledby="dialogo-titulo">
        <h2 id="dialogo-titulo">{op.titulo}</h2>
        {op.mensaje && <div className="dialogo-mensaje">{op.mensaje}</div>}
        <div className="dialogo-botones">
          <button type="button" onClick={() => onResponder('cancelar')}>
            {op.textoCancelar ?? 'Cancelar'}
          </button>
          {op.textoAlternativa && (
            <button type="button" onClick={() => onResponder('alternativa')}>
              {op.textoAlternativa}
            </button>
          )}
          <button
            type="button"
            ref={principal}
            className={op.peligro ? 'primario peligro' : 'primario'}
            onClick={() => onResponder('aceptar')}
          >
            {op.textoAceptar ?? 'Aceptar'}
          </button>
        </div>
      </div>
    </div>
  )
}
