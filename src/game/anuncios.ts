/**
 * Publicidad.
 *
 * Dos reglas de producto que el código hace cumplir, no la buena intención:
 *
 * 1. **Nunca un intersticial que interrumpa una partida.** Solo entre rondas del modo
 *    libre y con frecuencia limitada. Es la causa número uno de reseñas de una estrella
 *    en juegos casuales.
 * 2. **La cancha del día no lleva intersticiales.** Es el reto que trae de vuelta al
 *    jugador: cobrarle con un anuncio por volver es la forma más rápida de que no vuelva.
 *    Ahí solo hay recompensado, y solo si él lo pide.
 *
 * Como el resto de módulos nativos, se carga tarde y con require: en un build sin la
 * librería el juego corre sin anuncios en vez de no correr.
 */

/** Una de cada cuántas rondas del modo libre muestra intersticial. */
const CADA_CUANTAS_RONDAS = 4

/**
 * Los IDs reales solo entran cuando la variable está puesta, que es lo que hace el
 * perfil de producción en eas.json. En desarrollo siempre son los de prueba: pedir
 * anuncios reales desde un build de desarrollo es lo que hace que Google suspenda
 * la cuenta de AdMob.
 */
const REALES = process.env.EXPO_PUBLIC_ADS_REALES === '1'

/**
 * Los bloques reales llegan por variable de entorno, no hardcodeados.
 *
 * Antes acá había dos placeholders con ceros. Como el perfil de producción activa
 * EXPO_PUBLIC_ADS_REALES, el AAB salía pidiendo anuncios con un ID inválido: nunca
 * cargaba nada, el botón de recompensado no aparecía jamás y no había ingresos —
 * y nada en el juego lo delataba. Ahora, si falta el ID, se avisa fuerte y se
 * cae a no pedir anuncios en vez de pedirlos mal.
 */
const IDS_REALES = {
  intersticial: process.env.EXPO_PUBLIC_ADMOB_INTERSTICIAL ?? '',
  recompensado: process.env.EXPO_PUBLIC_ADMOB_RECOMPENSADO ?? '',
}

function bloqueValido(id: string): boolean {
  return id.startsWith('ca-app-pub-') && !id.includes('0000000000')
}

function idDe(tipo: 'intersticial' | 'recompensado', m: Modulo): string | null {
  if (!REALES) return tipo === 'intersticial' ? m.TestIds.INTERSTITIAL : m.TestIds.REWARDED
  const id = IDS_REALES[tipo]
  if (!bloqueValido(id)) {
    console.error(`[tejo/ads] falta el bloque real de ${tipo}: no se piden anuncios`)
    return null
  }
  return id
}

type Modulo = {
  default: () => { initialize: () => Promise<unknown> }
  InterstitialAd: {
    createForAdRequest: (id: string) => Anuncio
  }
  RewardedAd: {
    createForAdRequest: (id: string) => Anuncio
  }
  AdEventType: { LOADED: string; CLOSED: string; ERROR: string }
  RewardedAdEventType: { LOADED: string; EARNED_REWARD: string }
  TestIds: { INTERSTITIAL: string; REWARDED: string }
}

type Anuncio = {
  load: () => void
  show: () => Promise<void>
  addAdEventListener: (evento: string, cb: (...args: unknown[]) => void) => () => void
}

let modulo: Modulo | null | undefined
let intersticial: Anuncio | null = null
let recompensado: Anuncio | null = null
let intersticialListo = false
let recompensadoListo = false
let rondasDesdeAnuncio = 0
let iniciado = false
/** Los unsubscribe de cada anuncio: sin soltarlos, cada recarga deja listeners vivos. */
let soltarIntersticial: (() => void)[] = []
let soltarRecompensado: (() => void)[] = []

/**
 * Quién quiere enterarse de que hay recompensado listo.
 *
 * `recompensadoListo` lo cambia un callback nativo, así que React no se entera solo:
 * si el anuncio terminaba de cargar después de pintar el fin de ronda, el botón no
 * aparecía nunca porque no había más renders.
 */
const oyentes = new Set<(listo: boolean) => void>()

function avisar(): void {
  const listo = hayRecompensado()
  oyentes.forEach((f) => f(listo))
}

export function alCambiarRecompensado(f: (listo: boolean) => void): () => void {
  oyentes.add(f)
  f(hayRecompensado())
  return () => {
    oyentes.delete(f)
  }
}

function cargar(): Modulo | null {
  if (modulo !== undefined) return modulo
  try {
    modulo = require('react-native-google-mobile-ads') as Modulo
  } catch {
    modulo = null
    console.warn('[tejo/ads] la librería de anuncios no está en este build')
  }
  return modulo
}

export function iniciarAnuncios(): void {
  // Sin esta guarda, cada montaje de la pantalla creaba anuncios nuevos con sus
  // listeners y descartaba los viejos sin soltarlos.
  if (iniciado) return
  const m = cargar()
  if (!m) return
  iniciado = true

  try {
    m.default().initialize()
    precargarIntersticial()
    precargarRecompensado()
  } catch (e) {
    console.warn('[tejo/ads] no se pudo inicializar', e)
  }
}

function precargarIntersticial(): void {
  const m = cargar()
  if (!m) return
  const id = idDe('intersticial', m)
  if (!id) return

  try {
    soltarIntersticial.forEach((soltar) => soltar())
    intersticial = m.InterstitialAd.createForAdRequest(id)
    intersticialListo = false
    soltarIntersticial = [
      intersticial.addAdEventListener(m.AdEventType.LOADED, () => {
        intersticialListo = true
      }),
      intersticial.addAdEventListener(m.AdEventType.ERROR, () => {
        intersticialListo = false
      }),
    ]
    intersticial.load()
  } catch {
    intersticial = null
  }
}

function precargarRecompensado(): void {
  const m = cargar()
  if (!m) return
  const id = idDe('recompensado', m)
  if (!id) return

  try {
    soltarRecompensado.forEach((soltar) => soltar())
    recompensado = m.RewardedAd.createForAdRequest(id)
    recompensadoListo = false
    avisar()
    soltarRecompensado = [
      recompensado.addAdEventListener(m.RewardedAdEventType.LOADED, () => {
        recompensadoListo = true
        avisar()
      }),
      recompensado.addAdEventListener(m.AdEventType.ERROR, () => {
        recompensadoListo = false
        avisar()
      }),
    ]
    recompensado.load()
  } catch {
    recompensado = null
    avisar()
  }
}

/**
 * Se llama al cerrar una ronda del modo libre. Devuelve si se mostró algo, aunque
 * quien llama no debería hacer nada distinto: el juego sigue igual con o sin anuncio.
 */
export async function intersticialEntreRondas(): Promise<boolean> {
  rondasDesdeAnuncio++
  if (rondasDesdeAnuncio < CADA_CUANTAS_RONDAS) return false
  if (!intersticial || !intersticialListo) return false

  try {
    rondasDesdeAnuncio = 0
    await intersticial.show()
    precargarIntersticial()
    return true
  } catch {
    precargarIntersticial()
    return false
  }
}

/** Hay un recompensado listo para ofrecer. Sin esto no se muestra el botón. */
export function hayRecompensado(): boolean {
  return recompensadoListo && recompensado !== null
}

/**
 * Muestra el recompensado y resuelve si el jugador se ganó el premio.
 * Cerrarlo antes de tiempo no cuenta: eso lo decide Google, no nosotros.
 */
export async function verRecompensado(): Promise<boolean> {
  const m = cargar()
  if (!m || !recompensado || !recompensadoListo) return false

  return new Promise<boolean>((resolver) => {
    let ganado = false
    const quitarPremio = recompensado!.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => {
      ganado = true
    })
    const quitarCierre = recompensado!.addAdEventListener(m.AdEventType.CLOSED, () => {
      quitarPremio()
      quitarCierre()
      precargarRecompensado()
      resolver(ganado)
    })

    recompensado!.show().catch(() => {
      quitarPremio()
      quitarCierre()
      precargarRecompensado()
      resolver(false)
    })
  })
}
