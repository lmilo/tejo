/**
 * Todo lo que se ajusta para que el juego "se sienta bien" vive aquí.
 * El mundo se simula en metros y segundos reales; la proyección a pantalla
 * (ver camara.ts) es artística, no física — ahí se decide cómo se ve.
 */

// --- Mundo real ---
export const GRAVEDAD = 9.81

/** Distancia del jugador al centro del cajón. La cancha reglamentaria son 18-19.5 m. */
export const DISTANCIA_CAJON = 18
/** Inclinación de la arcilla respecto al suelo. */
export const INCLINACION_CAJON = (38 * Math.PI) / 180

/**
 * El cajón y sus piezas van a ~1.5x de la medida real (cajón de 1 m, bocín de 11 cm).
 * Acertarle a un bocín de 11 cm a 18 m es fiel y es injugable con el dedo: la ventana
 * de acierto quedaría por debajo de la resolución del arrastre. Se escala el objetivo,
 * no se acorta la cancha, para que la sensación de distancia se conserve.
 */
export const ANCHO_CAJON = 1.4
/** Medida sobre la pendiente, no en proyección horizontal. */
export const LARGO_CAJON = 1.4

export const RADIO_BOCIN = 0.15
export const RADIO_TEJO = 0.09
export const RADIO_MECHA = 0.09
/** Las mechas van sobre el borde exterior del bocín, no dentro. */
export const RADIO_ANILLO_MECHAS = 0.24
export const MECHAS_POR_CANCHA = 4

export const ALTURA_LANZAMIENTO = 1.4

// --- Lanzamiento ---
/**
 * Elevación fija: el jugador controla distancia y dirección, no ángulo.
 * Dos grados de libertad es lo que un control de un dedo maneja bien; tres lo
 * vuelven impreciso.
 */
export const ELEVACION = (38 * Math.PI) / 180

/**
 * El arrastre se mapea a DÓNDE va a caer el tejo, no a cuánta fuerza lleva.
 * El alcance es hipersensible a la potencia (±1% de fuerza son ±25 cm a 18 m),
 * así que mapear fuerza directamente daría un control imposible de dosificar.
 * Mapeando distancia el control es lineal y el jugador puede corregir.
 */
export const DISTANCIA_MIN = 16.2
export const DISTANCIA_MAX = 19.8
/** Desviación lateral en el punto de caída, en metros, en el extremo del arrastre. */
export const DESVIO_LATERAL_MAX = 0.9

/** Recorrido del arrastre, en unidades lógicas, que cubre todo el rango de distancia. */
export const ARRASTRE_MAX = 420
/** Recorrido lateral que cubre todo el rango de desvío. */
export const ARRASTRE_LATERAL_MAX = 300
/** Por debajo de esto el arrastre se ignora: evita lanzar por un toque accidental. */
export const ARRASTRE_MIN = 24

// --- Viento ---
/** Aceleración lateral en m/s². Con ~1.85 s de vuelo, el máximo desvía unos 35 cm. */
export const VIENTO_MAX = 0.2

// --- Ronda ---
export const TEJOS_POR_RONDA = 3

// --- Simulación ---
export const PASO_FIJO = 1 / 120
/** Corta la simulación si algo sale mal: nunca un bucle infinito en el hilo de UI. */
export const TIEMPO_MAX_VUELO = 8

// --- Espacio lógico de dibujo ---
/** El juego dibuja siempre en 1000 unidades de ancho; la altura sale del aspect real. */
export const ANCHO_LOGICO = 1000
