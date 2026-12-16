export const COLORES_REPARTIDOR = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#c026d3',
  '#65a30d',
  '#b45309',
  '#475569',
]

export const colorRepartidor = (indice: number) => COLORES_REPARTIDOR[indice % COLORES_REPARTIDOR.length]

export const COLOR_ESTADO = {
  pendiente: '#94a3b8',
  buscando: '#94a3b8',
  ok: '#16a34a',
  dudosa: '#d97706',
  no_encontrada: '#dc2626',
} as const

/** Para buscar sin importar tildes ni mayúsculas. */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
