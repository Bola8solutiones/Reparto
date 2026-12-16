// Reparto de muestra en Bahía Blanca, para probar la app sin cargar datos reales.
// Las direcciones se buscan en vivo, igual que las reales. Dos tienen errores a propósito:
// "Ohiggins 200" (falta el apóstrofo: se corrige) y "Calle Falsa 123" (no existe).
import type { PuntoSalida, Repartidor } from '../types'
import type { NuevaDireccion } from '../components/CargaDirecciones'

export const EJEMPLO_PROVINCIA = '06' // Buenos Aires
export const EJEMPLO_LOCALIDAD = '06056010' // Bahía Blanca

export const EJEMPLO_SALIDA: PuntoSalida = {
  lat: -38.728,
  lon: -62.2864,
  etiqueta: 'Depósito de ejemplo · Don Bosco 1600',
}

export const EJEMPLO_REPARTIDORES: Repartidor[] = [
  { id: 'ejemplo-juan', nombre: 'Juan (ejemplo)', activo: true },
  { id: 'ejemplo-ana', nombre: 'Ana (ejemplo)', activo: true },
]

export const EJEMPLO_DIRECCIONES: NuevaDireccion[] = [
  { texto: 'Alsina 150', detalle: 'Pedido 101 · María' },
  { texto: 'San Martin 300 piso 3 dto A', detalle: 'Pedido 102 · Carlos' },
  { texto: 'Chiclana 450', detalle: 'Pedido 103' },
  { texto: 'Ohiggins 200', detalle: 'Pedido 104 · Lucía' },
  { texto: 'Zelarrayan 800', detalle: 'Pedido 105' },
  { texto: 'Estomba 650', detalle: 'Pedido 106 · Jorge' },
  { texto: 'Brown 900, timbre roto', detalle: 'Pedido 107' },
  { texto: 'Sarmiento 1100', detalle: 'Pedido 108 · Sofía' },
  { texto: 'Vieytes 700', detalle: 'Pedido 109' },
  { texto: 'Las Heras 450', detalle: 'Pedido 110 · Martín' },
  { texto: 'Rondeau 500', detalle: 'Pedido 111' },
  { texto: 'Calle Falsa 123', detalle: 'Pedido 112' },
]
