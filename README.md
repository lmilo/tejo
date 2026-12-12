# Tejo

El tejo es el deporte colombiano de lanzar un disco de metal contra un cajón de arcilla para reventar mechas de pólvora o embocinarlo en el bocín central. Este es un juego para Android que lo lleva al celular: arrastras, sueltas y el tejo cae en la cancha.

<p align="center">
  <img src="docs/partida.gif" alt="Una partida de tres tejos en la cancha del día" width="270">
</p>

<p align="center">
  <img src="docs/menu.png" alt="Menú" width="180">
  <img src="docs/cancha.png" alt="Cancha del día" width="180">
  <img src="docs/resultado.png" alt="Resultado de la ronda" width="180">
</p>

<details>
<summary>English summary</summary>

Tejo is Colombia's national sport: you throw a metal disc at a clay box to hit gunpowder fuses ("mechas") or land it in the central ring ("bocín"). This is an Android game built with Expo and Skia. Drag down and release to throw; a round is three discs. There is a **daily court** (same for everyone, one attempt, shareable result) and a **free mode** with random courts. Physics, scoring and court generation are pure TypeScript with 188 Vitest cases; the scene is drawn with Skia, no emojis or bitmap art in the UI. Progress is stored locally; the only network use is ads (Google test IDs are still in place). Status: playable and verified on an Android emulator, not yet tuned on a real phone. MIT licensed.

</details>

## Cómo se juega

- **Cancha del día:** la misma para todos, tres tejos, un intento. Suma puntos que se gastan en la tienda y se comparte como texto.
- **Modo libre:** canchas al azar, sin límite, no da puntos.
- Se arrastra hacia abajo para elegir la distancia y se suelta. El viento, los obstáculos y las reglas del día cambian cada cancha.
- Puntaje: mano, mecha, embocinada y moñona, con la mecha dorada valiendo el triple.

## Stack

- Expo SDK 57, React Native 0.86, React 19 con React Compiler, expo-router
- `@shopify/react-native-skia` para toda la escena, `react-native-reanimated` para el vuelo y la explosión
- `expo-audio` con efectos generados por script (`npm run sonidos`)
- `react-native-google-mobile-ads` (IDs de prueba por ahora)
- TypeScript, ESLint (`eslint-config-expo`), Vitest, GitHub Actions

## Correr

Skia no funciona en Expo Go: hace falta un development build.

```bash
npm install
npx expo run:android --port 8093     # compila e instala el build (una vez)
npx expo start --dev-client --port 8093
```

Con el emulador, ejecuta `adb root` **antes** de `expo run:android`, no durante. Si el APK sale solo `arm64-v8a`, compila con `-PreactNativeArchitectures=x86_64`. Hace falta JDK 17 y el SDK de Android.

## Calidad

```bash
npm run typecheck   # tsc --noEmit
npm run lint
npm test            # 188 casos de física, cámara, puntaje, cancha, progreso y share
npm run verificar   # todo lo anterior + orden de worklets
```

La lógica vive en `src/game/` sin React ni Skia, por eso se prueba en Node: si algo se rompe ahí, se rompe antes de que exista un píxel.

## Cómo está armado

```
src/game/     Lógica pura (física, cámara, cancha por semilla, puntaje, progreso, tienda)
src/render/   Componentes Skia: escenario, tejo, trayectoria, explosión
src/app/      Pantallas (expo-router): inicio, juego, perfil, tienda
tests/        Vitest sobre src/game
scripts/      Generadores de íconos y sonidos, calibración de cámara
```

Tres decisiones que explican casi todo el código:

- **El arrastre mapea a distancia, no a fuerza.** El alcance es hipersensible a la potencia (un 1 % de fuerza son 25 cm a 18 m); mapeando distancia el control es lineal.
- **La proyección es artística, no física.** Con perspectiva real, 18 m de cancha harían el tejo gigante y la parábola se iría de pantalla. El mundo se simula en metros reales; `camara.ts` decide dónde se dibuja.
- **El cajón va a ~1,5× del tamaño real.** Acertarle a un bocín de 11 cm a 18 m es fiel e injugable con el dedo: se escala el objetivo, no se acorta la cancha.

## Estado

Honesto:

- Verificado en un emulador Android (API 35, x86_64): partida completa de tres tejos, puntaje, persistencia tras cerrar la app y sin crashes en logcat.
- **No probado en un teléfono real**, así que la sensación del arrastre y los parámetros de `constantes.ts` siguen sin calibrar en mano.
- **Rendimiento:** en el emulador con build de desarrollo, mediana de 32 ms por fotograma (p95 65 ms). El emulador y el modo debug distorsionan la medida; falta medir con un build de release en un teléfono.
- No hay botón de pausa; la reanudación desde el segundo plano a mitad de partida no se probó.
- **AdMob usa IDs de prueba.** Antes de publicar en Play hay que crear la app real, reemplazarlos en `app.json` y `src/game/anuncios.ts`, y declarar el identificador de publicidad (ver `PRIVACIDAD.md`).
- Sin ficha de tienda ni AAB de producción.

## Licencia

MIT. Ver [LICENSE](LICENSE). La política de datos está en [PRIVACIDAD.md](PRIVACIDAD.md).
