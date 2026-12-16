import Papa from 'papaparse'

export interface Tabla {
  encabezados: string[]
  filas: string[][]
}

const texto = (v: unknown) => (v == null ? '' : String(v).trim())

/** Lee CSV o Excel y devuelve encabezados + filas como texto. */
export async function leerArchivo(archivo: File): Promise<Tabla> {
  const nombre = archivo.name.toLowerCase()
  let filas: string[][]
  if (nombre.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser')
    const datos = await readSheet(archivo)
    filas = datos.map((fila) => fila.map(texto))
  } else if (nombre.endsWith('.csv') || nombre.endsWith('.txt')) {
    const contenido = await archivo.text()
    const res = Papa.parse<string[]>(contenido, { skipEmptyLines: true })
    filas = res.data.map((fila) => fila.map(texto))
  } else {
    throw new Error('Formato no soportado. Usá un Excel (.xlsx) o un CSV.')
  }
  filas = filas.filter((f) => f.some(Boolean))
  if (!filas.length) throw new Error('El archivo está vacío.')

  // Si la primera fila parece un encabezado (sin números de calle), la usamos como títulos.
  const primera = filas[0]
  const pareceEncabezado = primera.every((c) => !/\d/.test(c)) && filas.length > 1
  const ancho = Math.max(...filas.map((f) => f.length))
  const encabezados = pareceEncabezado
    ? Array.from({ length: ancho }, (_, i) => primera[i] || `Columna ${i + 1}`)
    : Array.from({ length: ancho }, (_, i) => `Columna ${i + 1}`)
  return { encabezados, filas: pareceEncabezado ? filas.slice(1) : filas }
}

/** Adivina qué columnas tienen la dirección y cuál un dato extra (nombre, observaciones). */
export function adivinarColumnas(t: Tabla): { direccion: number[]; detalle: number | null } {
  const norm = t.encabezados.map((h) => h.toLowerCase())
  const dir = norm.findIndex((h) => /direc|domic|calle|address/.test(h))
  const altura = norm.findIndex((h) => /altura|n[uú]mero|^nro|^n°/.test(h))
  const detalle = norm.findIndex((h) => /nombre|cliente|destinat|obs|nota|referencia/.test(h))
  if (dir >= 0) return { direccion: altura >= 0 && altura !== dir ? [dir, altura] : [dir], detalle: detalle >= 0 ? detalle : null }
  // Sin encabezado reconocible: la columna con más celdas tipo "texto + número".
  let mejor = 0
  let puntaje = -1
  for (let c = 0; c < t.encabezados.length; c++) {
    const p = t.filas.filter((f) => /[a-záéíóúñ]{3,}.*\d/i.test(f[c] ?? '')).length
    if (p > puntaje) {
      puntaje = p
      mejor = c
    }
  }
  return { direccion: [mejor], detalle: null }
}

/** Texto pegado: una dirección por renglón. */
export function leerPegado(contenido: string): string[] {
  return contenido
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:\d+[.)-]\s+|[-•*]\s+)/, '').trim())
    .filter(Boolean)
}
