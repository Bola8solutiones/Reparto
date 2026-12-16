import { createContext, useContext, type ReactNode } from 'react'
import { ORDEN_AYUDAS, type IdAyuda } from '../lib/guia'

interface ContextoGuia {
  /** El globito que corresponde mostrar ahora (uno solo a la vez). */
  actual: IdAyuda | null
  entendido: (id: IdAyuda) => void
  apagar: () => void
}

export const GuiaContexto = createContext<ContextoGuia>({ actual: null, entendido: () => {}, apagar: () => {} })

/** Globito de ayuda: se muestra solo si es el que corresponde en este momento. */
export function Ayuda({ id, titulo, children }: { id: IdAyuda; titulo: string; children: ReactNode }) {
  const g = useContext(GuiaContexto)
  if (g.actual !== id) return null
  const numero = ORDEN_AYUDAS.indexOf(id) + 1
  return (
    <div className="ayuda" role="note">
      <div className="ayuda-cabecera">
        <strong>💡 {titulo}</strong>
        <span className="ayuda-numero">
          {numero} de {ORDEN_AYUDAS.length}
        </span>
      </div>
      <div className="ayuda-texto">{children}</div>
      <div className="ayuda-botones">
        <button type="button" className="link" onClick={g.apagar}>
          No mostrar más ayuda
        </button>
        <button type="button" className="primario" onClick={() => g.entendido(id)}>
          Entendido
        </button>
      </div>
    </div>
  )
}

interface PropsBienvenida {
  /** Abierta desde el botón "?" (ya no es la primera vez). */
  desdeAyuda: boolean
  onEmpezar: () => void
  onEjemplo: () => void
  onSaltar: () => void
}

export function Bienvenida({ desdeAyuda, onEmpezar, onEjemplo, onSaltar }: PropsBienvenida) {
  return (
    <div className="dialogo-fondo" onMouseDown={(e) => e.target === e.currentTarget && onSaltar()}>
      <div className="dialogo bienvenida" role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo">
        <h2 id="bienvenida-titulo">{desdeAyuda ? 'Ayuda' : '¡Bienvenido a Reparto! 👋'}</h2>
        <p>
          Cargás las direcciones de entrega y la app arma el mejor recorrido para cada repartidor, listo para mandar
          por WhatsApp.
        </p>
        <ol className="bienvenida-pasos">
          <li>
            <strong>Configurar:</strong> localidad, punto de salida y repartidores.
          </li>
          <li>
            <strong>Direcciones:</strong> tipeadas, pegadas o desde un Excel.
          </li>
          <li>
            <strong>Ruta:</strong> la app calcula el recorrido y se lo mandás a cada uno.
          </li>
        </ol>
        <p className="tenue chico">
          {desdeAyuda
            ? 'Podés volver a ver las ayudas de cada paso, o probar con un reparto de ejemplo.'
            : 'Te voy a ir mostrando una ayuda corta en cada paso. ¿Querés probar primero con un reparto de ejemplo en Bahía Blanca?'}
        </p>
        <div className="dialogo-botones">
          <button type="button" onClick={onSaltar}>
            {desdeAyuda ? 'Cerrar' : 'Ya sé usarla'}
          </button>
          <button type="button" onClick={onEjemplo}>
            Probar con un ejemplo
          </button>
          <button type="button" className="primario" onClick={onEmpezar} autoFocus>
            {desdeAyuda ? 'Ver las ayudas de nuevo' : 'Empezar'}
          </button>
        </div>
      </div>
    </div>
  )
}
