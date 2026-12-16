// Reparte paradas entre repartidores y ordena cada recorrido.
// Trabaja con una matriz de distancias por calle: índice 0 = punto de salida, 1..n = paradas.
//
// Modos:
//  - 'paquetes':  cada repartidor lleva casi la misma cantidad de entregas (diferencia máx. 1).
//  - 'km':        se busca que todos recorran distancias parecidas (minimiza el recorrido más largo).
//  - 'eficiente': la menor distancia sumando a todos, aunque quede desparejo.
//
// Método: arranque por "barrido" angular alrededor del depósito + búsqueda local
// (2-opt, or-opt, mover y canjear paradas entre repartidores) + perturbaciones
// mientras quede tiempo. Es una heurística: da muy buenos resultados en segundos,
// no garantiza el óptimo matemático.
import type { LatLon, ModoReparto } from '../types'

export interface EntradaOptimizador {
  distancias: number[][]
  /** Coordenadas en el mismo orden que la matriz (solo para armar el arranque). */
  puntos: LatLon[]
  vehiculos: number
  vuelve: boolean
  modo: ModoReparto
  tiempoMaxMs?: number
}

const FIN = -1
const EPS = 1e-6

/** Generador pseudoaleatorio con semilla: mismo resultado si se recalcula con los mismos datos. */
function azar(semilla: number) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function optimizar(e: EntradaOptimizador): number[][] {
  const D = e.distancias
  const n = D.length - 1
  const K = Math.max(1, Math.min(e.vehiculos, Math.max(n, 1)))
  if (n === 0) return Array.from({ length: e.vehiculos }, () => [])

  const arco = (u: number, v: number) => (v === FIN ? (e.vuelve ? D[u][0] : 0) : D[u][v])

  const costoRuta = (r: number[]) => {
    if (r.length === 0) return 0
    let c = D[0][r[0]]
    for (let i = 0; i < r.length - 1; i++) c += D[r[i]][r[i + 1]]
    return c + arco(r[r.length - 1], FIN)
  }

  const minimo = e.modo === 'paquetes' ? Math.floor(n / K) : 0
  const maximo = e.modo === 'paquetes' ? Math.ceil(n / K) : n

  /** Valor a minimizar. Opcionalmente reemplaza el costo de dos recorridos (para probar un cambio sin copiar). */
  const objetivo = (costos: number[], a = -1, ca = 0, b = -1, cb = 0) => {
    let suma = 0
    let mayor = 0
    for (let k = 0; k < costos.length; k++) {
      const c = k === a ? ca : k === b ? cb : costos[k]
      suma += c
      if (c > mayor) mayor = c
    }
    return e.modo === 'km' ? mayor + 0.1 * suma : suma
  }

  // ---------- Mejoras dentro de un mismo recorrido ----------

  /** 2-opt para calles de una mano: invierte tramos usando sumas acumuladas en ambos sentidos. */
  function dosOpt(r: number[]): boolean {
    const L = r.length
    if (L < 3) return false
    let mejoro = false
    let sigue = true
    while (sigue) {
      sigue = false
      const ida = new Float64Array(L)
      const vuelta = new Float64Array(L)
      for (let k = 1; k < L; k++) {
        ida[k] = ida[k - 1] + D[r[k - 1]][r[k]]
        vuelta[k] = vuelta[k - 1] + D[r[k]][r[k - 1]]
      }
      busqueda: for (let i = 0; i < L - 1; i++) {
        const prev = i === 0 ? 0 : r[i - 1]
        for (let j = i + 1; j < L; j++) {
          const next = j === L - 1 ? FIN : r[j + 1]
          const delta =
            arco(prev, r[j]) +
            arco(r[i], next) -
            arco(prev, r[i]) -
            arco(r[j], next) +
            (vuelta[j] - vuelta[i]) -
            (ida[j] - ida[i])
          if (delta < -EPS) {
            const tramo = r.slice(i, j + 1).reverse()
            r.splice(i, tramo.length, ...tramo)
            sigue = mejoro = true
            break busqueda
          }
        }
      }
    }
    return mejoro
  }

  /** Or-opt: mueve tramos de 1 a 3 paradas a otra posición del mismo recorrido. */
  function orOpt(r: number[]): boolean {
    let mejoro = false
    let sigue = true
    while (sigue) {
      sigue = false
      const L = r.length
      busqueda: for (let largo = 1; largo <= 3; largo++) {
        for (let i = 0; i + largo <= L; i++) {
          const primero = r[i]
          const ultimo = r[i + largo - 1]
          const prev = i === 0 ? 0 : r[i - 1]
          const next = i + largo === L ? FIN : r[i + largo]
          const ahorro = arco(prev, primero) + arco(ultimo, next) - arco(prev, next)
          const resto = [...r.slice(0, i), ...r.slice(i + largo)]
          for (let j = 0; j <= resto.length; j++) {
            if (j === i) continue
            const u = j === 0 ? 0 : resto[j - 1]
            const w = j === resto.length ? FIN : resto[j]
            const costo = arco(u, primero) + arco(ultimo, w) - arco(u, w)
            if (costo - ahorro < -EPS) {
              const tramo = r.slice(i, i + largo)
              resto.splice(j, 0, ...tramo)
              r.splice(0, r.length, ...resto)
              sigue = mejoro = true
              break busqueda
            }
          }
        }
      }
    }
    return mejoro
  }

  function pulirRuta(r: number[]) {
    let vueltas = 0
    while (vueltas++ < 20 && (dosOpt(r) || orOpt(r))) {
      /* repetir hasta que no mejore */
    }
  }

  // ---------- Mejoras entre recorridos ----------

  function moverEntreRutas(rutas: number[][], costos: number[]): boolean {
    const obj = objetivo(costos)
    for (let a = 0; a < rutas.length; a++) {
      const ra = rutas[a]
      if (ra.length <= minimo) continue
      for (let i = 0; i < ra.length; i++) {
        const v = ra[i]
        const prev = i === 0 ? 0 : ra[i - 1]
        const next = i === ra.length - 1 ? FIN : ra[i + 1]
        const nuevoA = costos[a] + arco(prev, next) - arco(prev, v) - arco(v, next)
        for (let b = 0; b < rutas.length; b++) {
          if (b === a || rutas[b].length >= maximo) continue
          const rb = rutas[b]
          for (let j = 0; j <= rb.length; j++) {
            const u = j === 0 ? 0 : rb[j - 1]
            const w = j === rb.length ? FIN : rb[j]
            const nuevoB = costos[b] + arco(u, v) + arco(v, w) - arco(u, w)
            if (objetivo(costos, a, nuevoA, b, nuevoB) < obj - EPS) {
              ra.splice(i, 1)
              rb.splice(j, 0, v)
              costos[a] = costoRuta(ra)
              costos[b] = costoRuta(rb)
              return true
            }
          }
        }
      }
    }
    return false
  }

  function canjearEntreRutas(rutas: number[][], costos: number[]): boolean {
    const obj = objetivo(costos)
    for (let a = 0; a < rutas.length; a++) {
      const ra = rutas[a]
      for (let b = a + 1; b < rutas.length; b++) {
        const rb = rutas[b]
        for (let i = 0; i < ra.length; i++) {
          const v = ra[i]
          const pa = i === 0 ? 0 : ra[i - 1]
          const na = i === ra.length - 1 ? FIN : ra[i + 1]
          const sinV = costos[a] - arco(pa, v) - arco(v, na)
          for (let j = 0; j < rb.length; j++) {
            const w = rb[j]
            const pb = j === 0 ? 0 : rb[j - 1]
            const nb = j === rb.length - 1 ? FIN : rb[j + 1]
            const nuevoA = sinV + arco(pa, w) + arco(w, na)
            const nuevoB = costos[b] - arco(pb, w) - arco(w, nb) + arco(pb, v) + arco(v, nb)
            if (objetivo(costos, a, nuevoA, b, nuevoB) < obj - EPS) {
              ra[i] = w
              rb[j] = v
              costos[a] = costoRuta(ra)
              costos[b] = costoRuta(rb)
              return true
            }
          }
        }
      }
    }
    return false
  }

  function busquedaLocal(rutas: number[][]): number[] {
    rutas.forEach(pulirRuta)
    const costos = rutas.map(costoRuta)
    let vueltas = 0
    while (vueltas++ < 5000) {
      if (rutas.length > 1 && (moverEntreRutas(rutas, costos) || canjearEntreRutas(rutas, costos))) continue
      // Tras los cambios entre recorridos, reordenar cada uno y seguir si algo mejoró.
      let algo = false
      rutas.forEach((r, k) => {
        const antes = costos[k]
        pulirRuta(r)
        costos[k] = costoRuta(r)
        if (costos[k] < antes - EPS) algo = true
      })
      if (!algo) break
    }
    return costos
  }

  // ---------- Arranques ----------

  /** Orden de visita "vecino más cercano" desde el depósito. */
  function vecinoMasCercano(paradas: number[]): number[] {
    const quedan = new Set(paradas)
    const ruta: number[] = []
    let actual = 0
    while (quedan.size) {
      let mejor = -1
      let mejorD = Infinity
      for (const p of quedan) {
        if (D[actual][p] < mejorD) {
          mejorD = D[actual][p]
          mejor = p
        }
      }
      ruta.push(mejor)
      quedan.delete(mejor)
      actual = mejor
    }
    return ruta
  }

  const deposito = e.puntos[0]
  const porAngulo = Array.from({ length: n }, (_, k) => k + 1).sort((p, q) => {
    const ap = Math.atan2(e.puntos[p].lat - deposito.lat, e.puntos[p].lon - deposito.lon)
    const aq = Math.atan2(e.puntos[q].lat - deposito.lat, e.puntos[q].lon - deposito.lon)
    return ap - aq
  })

  /** Barrido: corta la lista ordenada por ángulo en K grupos parejos, empezando en `inicio`. */
  function barrido(inicio: number): number[][] {
    const rotado = [...porAngulo.slice(inicio), ...porAngulo.slice(0, inicio)]
    const rutas: number[][] = []
    let pos = 0
    for (let k = 0; k < K; k++) {
      const tam = Math.floor(n / K) + (k < n % K ? 1 : 0)
      rutas.push(vecinoMasCercano(rotado.slice(pos, pos + tam)))
      pos += tam
    }
    return rutas
  }

  /** Perturbación: saca algunas paradas al azar y las reinserta en el mejor lugar posible. */
  function perturbar(rutas: number[][], rnd: () => number): number[][] {
    const copia = rutas.map((r) => r.slice())
    const cuantas = Math.max(2, Math.round(n * 0.15))
    const sacadas: number[] = []
    for (let t = 0; t < cuantas; t++) {
      const conParadas = copia.filter((r) => r.length > minimo)
      if (!conParadas.length) break
      const r = conParadas[Math.floor(rnd() * conParadas.length)]
      sacadas.push(...r.splice(Math.floor(rnd() * r.length), 1))
    }
    for (const v of sacadas) {
      let mejor = { k: 0, j: 0, c: Infinity }
      copia.forEach((r, k) => {
        if (r.length >= maximo) return
        for (let j = 0; j <= r.length; j++) {
          const u = j === 0 ? 0 : r[j - 1]
          const w = j === r.length ? FIN : r[j]
          const c = arco(u, v) + arco(v, w) - arco(u, w)
          if (c < mejor.c) mejor = { k, j, c }
        }
      })
      copia[mejor.k].splice(mejor.j, 0, v)
    }
    return copia
  }

  const limite = performance.now() + (e.tiempoMaxMs ?? 2500)
  const rnd = azar(n * 7919 + K * 104729)
  let mejorRutas: number[][] = []
  let mejorObj = Infinity

  const evaluar = (rutas: number[][]) => {
    const costos = busquedaLocal(rutas)
    const obj = objetivo(costos)
    if (obj < mejorObj - EPS) {
      mejorObj = obj
      mejorRutas = rutas.map((r) => r.slice())
    }
  }

  // Varios arranques con distinto ángulo de corte.
  const arranques = K === 1 ? 1 : Math.min(8, n)
  for (let s = 0; s < arranques; s++) {
    evaluar(barrido(Math.floor((s * n) / arranques)))
    if (performance.now() > limite) break
  }
  // Con el tiempo restante, perturbar la mejor solución y volver a mejorar.
  let intentos = 0
  while (performance.now() < limite && intentos++ < 300) {
    evaluar(perturbar(mejorRutas, rnd))
  }

  // Siempre devolver un recorrido por vehículo pedido (algunos pueden quedar vacíos).
  while (mejorRutas.length < e.vehiculos) mejorRutas.push([])
  return mejorRutas
}
