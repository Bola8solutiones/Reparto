// Corre el optimizador en segundo plano para que la pantalla no se congele.
import { optimizar, type EntradaOptimizador } from './optimizador'

self.onmessage = (ev: MessageEvent<EntradaOptimizador>) => {
  try {
    self.postMessage({ ok: true, rutas: optimizar(ev.data) })
  } catch (e) {
    self.postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
