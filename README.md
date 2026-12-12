# Tejo

Juego de tejo para Android. Apuntás, calibrás la distancia y soltás: el tejo cae en la
arcilla y, con suerte, revienta una mecha.

Primero de los cuatro juegos planteados en `../juegos/`.

## Estado

Vertical slice jugable: física, control de arrastre, cajón con bocín y mechas, reglas
completas de puntaje, ronda de tres tejos y la explosión con sus seis capas. Falta
probarlo en un teléfono real, que es lo que cierra el hito 1 — y lo que va a decir
cuánto hay que mover de `constantes.ts` y de los parámetros de `Explosion.tsx`.

| Hito | Estado |
|---|---|
| 1 · Vertical slice | Construido, **sin probar en dispositivo** |
| 2 · La sensación | Parcial: haptics y previsualización sí; falta calibrar en mano |
| 3 · Reglas | Completo y verificado |
| 4 · Arte | Base puesta: noche, arcilla, bocín, mechas, tejo metálico |
| 5 · La explosión | Construida, **sin ver en pantalla** |
| 6 · Cancha del día | El generador existe; falta la pantalla y la persistencia |
| 7 · Share | Tarjeta PNG + texto de respaldo |
| 8 · Publicación | Icono, AdMob y privacidad listos; falta ficha y AAB |

## Correr

Skia no funciona en Expo Go: hace falta un development build.

```bash
npm install
npx eas build --profile development --platform android   # una vez
npm start                                                 # después, siempre
```

## Comandos

```bash
npm run verificar   # 119 casos frontera + chequeo de orden de worklets
npm run sonidos     # regenera los efectos de sonido
npm run iconos      # regenera los iconos de la app
```

## Verificar

```bash
npm run verificar
```

119 casos frontera de física, cámara, reglas, cancha, oclusión, progreso y share. Corren en Node sin React
ni Skia: si algo se rompe ahí, se rompe antes de que exista un pixel.

## Cómo está armado

```
src/game/     Lógica pura, sin React ni Skia. Es lo que se verifica.
  constantes  Todo lo que se ajusta para que el juego se sienta bien
  fisica      Parábola, viento, colisión con la pendiente del cajón
  camara      Proyección 2.5D artística (no es una cámara física)
  cancha      Generación por semilla — la del día sale de la fecha
  puntaje     Reglas reales del tejo
src/render/   Componentes Skia. Solo dibujan.
  Escenario   Noche, cancha, cajón, bocín, mechas — estático, se arma una vez
  Tejo        Disco metálico con reflejo que gira
  Trayectoria Previsualización: simula el mismo vuelo que va a ocurrir
  Explosion   Flash, anillo, chispas con estela, humo y sacudida
src/app/      Pantallas (expo-router)
```

Dos decisiones que explican casi todo el código:

**El arrastre mapea a distancia, no a fuerza.** El alcance es hipersensible a la
potencia —un 1% de fuerza son 25 cm a 18 m— así que mapear fuerza daría un control
imposible de dosificar. Mapeando distancia, el control es lineal.

**La proyección es artística, no física.** Con perspectiva real, 18 m de cancha hacen
que el tejo salga gigante y la parábola se vaya de pantalla. `camara.ts` decide
directamente dónde queda cada cosa; el mundo se sigue simulando en metros reales.

**El cajón va a ~1.5x del tamaño real.** Acertarle a un bocín de 11 cm a 18 m es fiel y
es injugable con el dedo. Se escala el objetivo, no se acorta la cancha.

## Pendiente antes de publicar

1. **App de AdMob.** Crear la app en AdMob y reemplazar en `app.json` el `androidAppId`
   de prueba, y en `src/game/anuncios.ts` los dos bloques de `IDS_REALES`. Con los IDs de
   prueba puestos, en producción no se sirve un solo anuncio.
2. **Hospedar la política.** `PRIVACIDAD.md` tiene que quedar en una URL pública para
   poder pegarla en la ficha de Play.
3. **Ficha de tienda.** Gráfico destacado 1024×500, capturas, descripción corta y larga.
4. **Cuestionario de contenido y Data Safety.** Declarar el identificador de publicidad,
   que es lo único que la app comparte.
5. **AAB de producción** con `eas build --profile production`, que ya lleva
   `EXPO_PUBLIC_ADS_REALES=1` para activar los anuncios reales.
