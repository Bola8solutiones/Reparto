// Guía de primer uso: qué ayudas ya vio cada persona (se guarda en su navegador).

export type IdAyuda = 'localidad' | 'salida' | 'repartidores' | 'cargar' | 'revisar' | 'modos' | 'enviar'

/** Orden en que aparecen los globitos. */
export const ORDEN_AYUDAS: IdAyuda[] = ['localidad', 'salida', 'repartidores', 'cargar', 'revisar', 'modos', 'enviar']

export interface EstadoGuia {
  /** Ya pasó por el cartel de bienvenida. */
  bienvenidaVista: boolean
  /** Eligió "Ya sé usarla" o "No mostrar más ayuda". */
  apagada: boolean
  /** Globitos ya cerrados con "Entendido". */
  vistas: IdAyuda[]
}

const CLAVE = 'reparto:guia'

export const GUIA_INICIAL: EstadoGuia = { bienvenidaVista: false, apagada: false, vistas: [] }

export function cargarGuia(): EstadoGuia {
  try {
    return { ...GUIA_INICIAL, ...(JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<EstadoGuia>) }
  } catch {
    return GUIA_INICIAL
  }
}

export function guardarGuia(e: EstadoGuia) {
  localStorage.setItem(CLAVE, JSON.stringify(e))
}
