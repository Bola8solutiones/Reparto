# Reparto · Rutas de entrega

App web para armar el recorrido de reparto más eficiente: elegís la localidad, cargás las direcciones y la app reparte las entregas entre los repartidores y ordena cada recorrido.

## Cómo usarla

```
npm install
npm run dev
```

Abrí http://localhost:5173 (funciona también desde el celular).

1. **Configurar:** provincia y localidad, punto de salida (depósito o casa) y repartidores.
2. **Direcciones:** tipear (con sugerencias), pegar una lista o importar Excel/CSV. Cada dirección queda:
   - ✅ **Encontrada**
   - ⚠️ **Revisar** (aparece en varios lugares, queda lejos, o solo se encontró la calle)
   - ❌ **No encontrada**

   Se corrigen eligiendo una opción, editando el texto o marcando el punto en el mapa.
3. **Ruta:** con varios repartidores se elige cómo repartir: parejo por paquetes, parejo por kilómetros o lo más eficiente. El resultado da mapa, orden de paradas, links a Google Maps (por tramos de 10 paradas) y mensaje por WhatsApp para cada repartidor.

Los datos quedan guardados en el navegador.

## Servicios que usa (gratis, sin claves)

| Para qué | Servicio | Archivo |
|---|---|---|
| Provincias, localidades y direcciones | Georef (datos.gob.ar) | `src/services/georef.ts` |
| Respaldo para direcciones | Nominatim (OpenStreetMap) | `src/services/geocodificar.ts` |
| Distancias y recorridos por calle | OSRM, servidor público de demostración | `src/services/rutas.ts` |
| Mapa | OpenStreetMap | `src/components/Mapa.tsx` |

Los servidores públicos de OSRM y Nominatim sirven para uso chico. Antes de publicar la app para otros, hay que cambiarlos por un servidor propio o un servicio pago; cada uno está aislado en su archivo.

## Estructura

- `src/lib/optimizador.ts`: reparto y orden de paradas, con los tres modos. Corre en segundo plano (`optimizador.worker.ts`).
- `src/services/`: conexión con Georef, búsqueda de direcciones y rutas.
- `src/components/`: pantallas y mapa.
