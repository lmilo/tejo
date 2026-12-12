import { Archivo_500Medium, Archivo_700Bold, useFonts } from '@expo-google-fonts/archivo'
import { Canvas, Group, useFont } from '@shopify/react-native-skia'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS, useFrameCallback, useSharedValue } from 'react-native-reanimated'

import {
  alCambiarRecompensado,
  iniciarAnuncios,
  intersticialEntreRondas,
  verRecompensado,
} from '@/game/anuncios'
import { iniciarAudio, liberarAudio, reproducir } from '@/game/audio'
import { proyectarCajon } from '@/game/camara'
import { canchaDelDia, canchaLibre } from '@/game/cancha'
import { paletaExplosion, paletaTejo } from '@/game/tienda'
import { filaDeResultados, textoParaCompartir } from '@/game/compartir'
import { compartirComoImagen } from '@/game/compartirImagen'
import {
  ALTURA_LANZAMIENTO,
  ANCHO_LOGICO,
  LARGO_CAJON,
  ARRASTRE_LATERAL_MAX,
  ARRASTRE_MAX,
  ARRASTRE_MIN,
  PASO_FIJO,
} from '@/game/constantes'
import {
  arrastreALanzamiento,
  avanzar,
  detectarImpacto,
  puntoCajonAMundo,
  velocidadInicial,
} from '@/game/fisica'
import type { Geometria } from '@/game/geometria'
import {
  ayudaSegunProgreso,
  cerrarRonda,
  guardarProgreso,
  leerProgreso,
  type Progreso,
} from '@/game/progreso'
import { puestoEnRanking } from '@/game/estadisticas'
import {
  CONTEXTO_INICIAL,
  DETALLE_REGLA,
  NOMBRE_JUGADA,
  NOMBRE_REGLA,
  evaluar,
  puntajeRonda,
  resolverMano,
  siguienteContexto,
  type Contexto,
} from '@/game/puntaje'
import type { Cancha, Lanzamiento, Mecha, Obstaculo, PuntoCajon, ResultadoImpacto } from '@/game/tipos'
import { Escenario } from '@/render/Escenario'
import { Explosion, useExplosion, useShake } from '@/render/Explosion'
import { ALTO_TARJETA, ANCHO_TARJETA, TarjetaShare } from '@/render/TarjetaShare'
import { TejoConOclusion } from '@/render/TejoConOclusion'
import { Trayectoria } from '@/render/Trayectoria'
import { NOMBRE_AMBIENTE, c, tipografia } from '@/theme/tokens'

const PAUSA_RESOLUCION = 1100

export default function Juego() {
  const { modo } = useLocalSearchParams<{ modo?: string }>()
  const esDiario = modo === 'diario'

  const [fuentesListas] = useFonts({ Archivo_500Medium, Archivo_700Bold })
  const { width, height } = useWindowDimensions()

  const escala = width / ANCHO_LOGICO
  const altoLogico = height / escala

  const [cancha, setCancha] = useState<Cancha>(() => (esDiario ? canchaDelDia() : canchaLibre()))
  const [lanzamientos, setLanzamientos] = useState<Lanzamiento[]>([])
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [terminada, setTerminada] = useState(false)
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  /** Tejo de más ganado con un anuncio recompensado. Uno por cancha, no más. */
  const [tejosExtra, setTejosExtra] = useState(0)
  /**
   * Se decide ANTES de guardar el progreso. Comparar contra `progreso.mejorRonda` en
   * el render no sirve: para entonces el récord ya se actualizó con este mismo
   * puntaje, así que empatar el récord viejo también anunciaba uno nuevo.
   */
  const [esRecord, setEsRecord] = useState(false)
  const [recompensadoListo, setRecompensadoListo] = useState(false)
  /** Puesto que alcanzó esta ronda en el ranking, o -1 si no entró. */
  const [puesto, setPuesto] = useState(-1)
  const contexto = useRef<Contexto>(CONTEXTO_INICIAL)
  const resolviendo = useRef(false)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const geo = cancha.geometria

  const arrastreX = useSharedValue(0)
  const arrastreY = useSharedValue(0)
  const apuntando = useSharedValue(false)
  const volando = useSharedValue(false)
  const tejoVisible = useSharedValue(true)
  /**
   * Si se puede lanzar, visto desde el hilo de UI. `terminada` y `resolviendo` viven
   * en React y el gesto no los ve: sin esto, entre tejo y tejo —y con la ronda ya
   * cerrada— el jugador podía seguir tirando de más.
   */
  const habilitado = useSharedValue(true)

  const posX = useSharedValue(0)
  const posY = useSharedValue(ALTURA_LANZAMIENTO)
  const posZ = useSharedValue(0)
  const giro = useSharedValue(0)
  const velX = useSharedValue(0)
  const velY = useSharedValue(0)
  const velZ = useSharedValue(0)

  const mechasSV = useSharedValue<Mecha[]>(cancha.mechas)
  const obstaculosSV = useSharedValue<Obstaculo[]>(cancha.obstaculos)
  const geoSV = useSharedValue<Geometria>(cancha.geometria)
  const vientoSV = useSharedValue(cancha.viento)

  const explosion = useExplosion()
  const shake = useShake(explosion)

  // La tarjeta se dibuja fuera de pantalla con Skia, que necesita la tipografía
  // cargada como SkFont: el nombre de familia de React Native no le sirve.
  const negra = require('@expo-google-fonts/archivo/900Black/Archivo_900Black.ttf')
  const media = require('@expo-google-fonts/archivo/500Medium/Archivo_500Medium.ttf')
  const fuenteTitulo = useFont(negra, 64)
  const fuenteNumero = useFont(negra, 150)
  const fuenteTexto = useFont(media, 34)
  const fuenteEtiqueta = useFont(media, 28)

  useEffect(() => {
    leerProgreso().then((p) => {
      setProgreso(p)
      // La cancha se generó antes de saber qué decorado tiene equipado el jugador.
      if (!esDiario) setCancha((c0) => ({ ...c0, decorado: p.equipados.cancha }))
    })
  }, [esDiario])

  // Salir durante la pausa de resolución dejaba el timeout corriendo contra una
  // pantalla ya desmontada: la etiqueta del HUD es un botón y está viva en esa pausa.
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current)
    },
    [],
  )

  useEffect(() => {
    iniciarAudio()
    iniciarAnuncios()
    return liberarAudio
  }, [])

  // El anuncio puede cargar después de que se pintó el fin de ronda: sin suscripción,
  // el botón no aparecía nunca porque no había más renders.
  useEffect(() => alCambiarRecompensado(setRecompensadoListo), [])

  const puntaje = useMemo(() => puntajeRonda(lanzamientos), [lanzamientos])
  const tejosTotales = cancha.tejos + tejosExtra
  const restantes = tejosTotales - lanzamientos.length
  const ayuda = useMemo(() => ayudaSegunProgreso(progreso?.rondas ?? 0), [progreso?.rondas])

  /**
   * Dónde va a caer el tejo se muestra siempre en modo libre y nunca en la cancha
   * del día. Antes dependía de un contador de rondas guardado en disco: a partir de
   * la quinta partida desaparecía para siempre, en los dos modos, sin que el juego
   * lo dijera. Atarlo al modo es una regla que el jugador puede entender sin que
   * nadie se la explique: en libre se practica, en la del día te la jugás.
   */
  const mostrarCaida = useSharedValue(!esDiario)
  useEffect(() => {
    mostrarCaida.value = !esDiario
  }, [esDiario, mostrarCaida])

  const impactos = useMemo<PuntoCajon[]>(
    () =>
      lanzamientos
        .map((l) => (l.resultado.tipo === 'cajon' ? l.resultado.punto : null))
        .filter((p): p is PuntoCajon => p !== null),
    [lanzamientos],
  )

  const mostrarInstruccion = !terminada && lanzamientos.length === 0 && mensaje === null

  const volverAApuntar = useCallback(() => {
    posX.value = 0
    posY.value = ALTURA_LANZAMIENTO
    posZ.value = 0
    giro.value = 0
    tejoVisible.value = true
    habilitado.value = true
    resolviendo.current = false
    setMensaje(null)
  }, [giro, habilitado, posX, posY, posZ, tejoVisible])

  /** Solo existe en modo libre: la cancha del día es una y se juega una vez. */
  const otraCancha = useCallback(async () => {
    reproducir('toque')
    // Entre rondas y solo acá: un intersticial en medio de una partida, o al volver
    // a la cancha del día, es la forma más rápida de perder al jugador.
    await intersticialEntreRondas()

    const siguiente = { ...canchaLibre(), decorado: progreso?.equipados.cancha }
    setCancha(siguiente)
    mechasSV.value = siguiente.mechas
    obstaculosSV.value = siguiente.obstaculos
    geoSV.value = siguiente.geometria
    vientoSV.value = siguiente.viento
    setLanzamientos([])
    setTerminada(false)
    setTejosExtra(0)
    setEsRecord(false)
    setPuesto(-1)
    contexto.current = CONTEXTO_INICIAL
    volverAApuntar()
  }, [geoSV, mechasSV, obstaculosSV, progreso?.equipados.cancha, vientoSV, volverAApuntar])

  /**
   * Un tejo más a cambio de ver un anuncio. Es lo único que se le ofrece al jugador
   * en la cancha del día, y solo cuando ya terminó: nunca se le interrumpe la partida.
   */
  const tejoExtra = useCallback(async () => {
    reproducir('toque')
    const ganado = await verRecompensado()
    if (!ganado) {
      // Tocar un botón y que no pase nada es peor que no tener el botón.
      setMensaje('No se pudo cargar el anuncio')
      return
    }
    setTejosExtra(1)
    setTerminada(false)
    volverAApuntar()
  }, [volverAApuntar])

  const compartir = useCallback(async () => {
    reproducir('toque')
    const texto = textoParaCompartir(cancha, lanzamientos)

    // Primero la imagen; si el build no trae los módulos nativos, queda el texto.
    if (!fuenteTitulo || !fuenteNumero || !fuenteTexto || !fuenteEtiqueta) {
      console.warn('[tejo/share] tipografías de la tarjeta sin cargar, se comparte texto')
    }

    if (fuenteTitulo && fuenteNumero && fuenteTexto && fuenteEtiqueta) {
      const listo = await compartirComoImagen(
        <TarjetaShare
          cancha={cancha}
          lanzamientos={lanzamientos}
          fuenteTitulo={fuenteTitulo}
          fuenteNumero={fuenteNumero}
          fuenteTexto={fuenteTexto}
          fuenteEtiqueta={fuenteEtiqueta}
        />,
        ANCHO_TARJETA,
        ALTO_TARJETA,
        cancha.numero > 0 ? `tejo-cancha-${cancha.numero}` : 'tejo-ronda',
      )
      if (listo) return
    }

    try {
      await Share.share({ message: texto })
    } catch {
      // Si el usuario cancela el selector no hay nada que hacer.
    }
  }, [cancha, fuenteEtiqueta, fuenteNumero, fuenteTexto, fuenteTitulo, lanzamientos])

  const salir = useCallback(() => {
    reproducir('toque')
    router.back()
  }, [])

  const resolverImpacto = useCallback(
    (resultado: ResultadoImpacto) => {
      if (resolviendo.current) return
      resolviendo.current = true
      habilitado.value = false

      const lanzamiento = evaluar(resultado, cancha, contexto.current)
      contexto.current = siguienteContexto(contexto.current, lanzamiento)

      if (lanzamiento.jugada === 'monona' || lanzamiento.jugada === 'mecha') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
        reproducir('arcilla', 0.5)
        reproducir('explosion')
      } else if (lanzamiento.jugada === 'embocinada') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        reproducir('metal')
        reproducir('arcilla', 0.45)
      } else if (resultado.tipo === 'obstaculo') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)
        reproducir('metal', 0.35)
      } else if (resultado.tipo === 'cajon') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        reproducir('arcilla')
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        reproducir('arcilla', 0.4)
      }

      if (resultado.tipo === 'cajon') {
        const mundo = puntoCajonAMundo(resultado.punto, geo)
        posX.value = mundo.x
        posY.value = mundo.y
        posZ.value = mundo.z

        if (resultado.mechasDetonadas.length > 0) {
          const enPantalla = proyectarCajon(resultado.punto, altoLogico, geo)
          explosion.detonar(enPantalla.x, enPantalla.y)

          const apagadas = cancha.mechas.map((m, i) =>
            resultado.mechasDetonadas.includes(i) ? { ...m, detonada: true } : m,
          )
          setCancha((c0) => ({ ...c0, mechas: apagadas }))
          mechasSV.value = apagadas
        }
      } else {
        tejoVisible.value = false
      }

      setMensaje(mensajeDe(lanzamiento, resultado))

      const siguientes = [...lanzamientos, lanzamiento]
      setLanzamientos(siguientes)

      // Guardado en una ref para poder cancelarlo: salir durante la pausa dejaba el
      // timeout corriendo contra una pantalla ya desmontada.
      temporizador.current = setTimeout(() => {
        temporizador.current = null

        if (siguientes.length < tejosTotales) {
          volverAApuntar()
          return
        }

        const total = puntajeRonda(siguientes)
        const recordPrevio = progreso ? (esDiario ? progreso.mejorDiario : progreso.mejorLibre) : 0
        setEsRecord(total > 0 && progreso !== null && total > recordPrevio)
        setPuesto(progreso ? puestoEnRanking(progreso.ranking, total) : -1)
        setTerminada(true)
        resolviendo.current = false
        // No se rehabilita: la ronda se cerró y solo la reabre "otra cancha".

        if (!progreso) return
        const actualizado = cerrarRonda(progreso, {
          lanzamientos: siguientes,
          puntaje: total,
          cancha,
          esDiario,
          // El tejo extra reabre la misma cancha: no es una ronda nueva y no puede
          // contar doble ni en el progreso ni en el saldo.
          continuacion: tejosExtra > 0,
          fila: filaDeResultados(siguientes),
        })
        // Fuera del updater de React: los updaters tienen que ser puros, y este
        // escribía a disco cada vez que React los evaluaba.
        setProgreso(actualizado)
        guardarProgreso(actualizado)
      }, PAUSA_RESOLUCION)
    },
    [
      altoLogico,
      cancha,
      esDiario,
      explosion,
      geo,
      habilitado,
      lanzamientos,
      mechasSV,
      posX,
      posY,
      posZ,
      progreso,
      tejoVisible,
      tejosExtra,
      tejosTotales,
      volverAApuntar,
    ],
  )

  useFrameCallback((info) => {
    'worklet'
    if (!volando.value) return

    const dt = Math.min((info.timeSincePreviousFrame ?? 16) / 1000, 0.05)
    let restante = dt

    while (restante > 0) {
      const paso = Math.min(PASO_FIJO, restante)
      restante -= paso

      const antes = { x: posX.value, y: posY.value, z: posZ.value }
      const e = {
        pos: { x: posX.value, y: posY.value, z: posZ.value },
        vel: { x: velX.value, y: velY.value, z: velZ.value },
        giro: giro.value,
      }
      avanzar(e, vientoSV.value, paso)

      posX.value = e.pos.x
      posY.value = e.pos.y
      posZ.value = e.pos.z
      velX.value = e.vel.x
      velY.value = e.vel.y
      velZ.value = e.vel.z
      giro.value = e.giro

      const impacto = detectarImpacto(antes, e.pos, mechasSV.value, obstaculosSV.value, geoSV.value)
      if (impacto) {
        volando.value = false
        runOnJS(resolverImpacto)(impacto)
        return
      }
    }
  }, true)

  const lanzar = useCallback(
    (dx: number, dy: number) => {
      const { distancia, desvio } = arrastreALanzamiento(
        dx,
        dy,
        ARRASTRE_MAX,
        ARRASTRE_LATERAL_MAX,
        geo,
      )
      const v = velocidadInicial(distancia, desvio, geo)
      posX.value = 0
      posY.value = ALTURA_LANZAMIENTO
      posZ.value = 0
      velX.value = v.x
      velY.value = v.y
      velZ.value = v.z
      giro.value = 0
      tejoVisible.value = true
      volando.value = true
      habilitado.value = false
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
      reproducir('vuelo')
    },
    [geo, giro, habilitado, posX, posY, posZ, tejoVisible, velX, velY, velZ, volando],
  )

  const gesto = useMemo(
    () =>
      Gesture.Pan()
        .onBegin(() => {
          'worklet'
          if (!habilitado.value) return
          arrastreX.value = 0
          arrastreY.value = 0
          apuntando.value = true
        })
        .onUpdate((e) => {
          'worklet'
          if (!habilitado.value) return
          arrastreX.value = e.translationX / escala
          arrastreY.value = e.translationY / escala
        })
        .onEnd(() => {
          'worklet'
          if (!habilitado.value) return
          apuntando.value = false
          const largo = Math.hypot(arrastreX.value, arrastreY.value)
          if (largo < ARRASTRE_MIN) return
          // Se apaga ACÁ, en el hilo de UI, antes del salto a JS: entre que se encola
          // el runOnJS y corre `lanzar` pasa al menos un frame, y en esa ventana un
          // segundo toque pasaba la guarda y pisaba el vuelo en curso.
          habilitado.value = false
          runOnJS(lanzar)(arrastreX.value, arrastreY.value)
        })
        .onFinalize(() => {
          'worklet'
          apuntando.value = false
        }),
    [apuntando, arrastreX, arrastreY, escala, habilitado, lanzar],
  )

  if (!fuentesListas) return <View style={styles.cargando} />

  return (
    <View style={styles.raiz}>
      <StatusBar style="light" />
      <GestureDetector gesture={gesto}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Group transform={[{ scale: escala }]}>
            <Group transform={shake}>
              <Escenario alto={altoLogico} cancha={cancha} impactos={impactos} />
              <Trayectoria
                arrastreX={arrastreX}
                arrastreY={arrastreY}
                apuntando={apuntando}
                viento={cancha.viento}
                alto={altoLogico}
                geo={geo}
                obstaculos={cancha.obstaculos}
                ayuda={esDiario ? ayuda : 1}
                mostrarCaida={mostrarCaida}
              />
              <TejoConOclusion
                x={posX}
                y={posY}
                z={posZ}
                giro={giro}
                visible={tejoVisible}
                alto={altoLogico}
                geo={geo}
                obstaculos={cancha.obstaculos}
                paleta={paletaTejo(progreso?.equipados.tejo ?? 'acero')}
              />
            </Group>
            <Explosion
              explosion={explosion}
              alto={altoLogico}
              paleta={paletaExplosion(progreso?.equipados.explosion ?? 'polvora')}
            />
          </Group>
        </Canvas>
      </GestureDetector>

      <View style={styles.hudSuperior} pointerEvents="box-none">
        <View>
          <Pressable onPress={salir} hitSlop={16}>
            <Text style={styles.etiqueta}>{esDiario ? `CANCHA #${cancha.numero}` : 'MODO LIBRE'}</Text>
          </Pressable>
          <Text style={styles.puntaje}>{puntaje}</Text>
        </View>
        <View style={styles.derecha}>
          <Text style={styles.etiqueta}>{NOMBRE_AMBIENTE[cancha.ambiente].toUpperCase()}</Text>
          <Text style={styles.distancia}>{textoDistancia(geo.distancia)}</Text>
          <Text style={styles.viento}>viento {textoViento(cancha.viento)}</Text>
          <View style={styles.tejosRestantes}>
            {Array.from({ length: tejosTotales }).map((_, i) => (
              <View key={i} style={[styles.punto, i >= restantes && styles.puntoGastado]} />
            ))}
          </View>
        </View>
      </View>

      {cancha.regla !== 'ninguna' ? (
        <View style={styles.regla} pointerEvents="none">
          <Text style={styles.reglaNombre}>{NOMBRE_REGLA[cancha.regla].toUpperCase()}</Text>
          <Text style={styles.reglaDetalle}>{DETALLE_REGLA[cancha.regla]}</Text>
        </View>
      ) : null}

      {mensaje ? (
        <View style={styles.centro} pointerEvents="none">
          <Text style={styles.mensaje}>{mensaje}</Text>
        </View>
      ) : null}

      {terminada ? (
        <View style={styles.finRonda}>
          <Text style={styles.etiqueta}>{esDiario ? `CANCHA #${cancha.numero}` : 'RONDA'}</Text>
          <Text style={styles.puntajeFinal}>{puntaje}</Text>
          <Text style={styles.detalleFin}>{detalleRonda(lanzamientos)}</Text>
          {esRecord ? (
            <Text style={styles.record}>NUEVO RÉCORD</Text>
          ) : puesto >= 0 ? (
            <Text style={styles.record}>{puesto + 1}º ENTRE TUS MEJORES</Text>
          ) : null}
          {esDiario && progreso && progreso.racha > 1 ? (
            <Text style={styles.record}>{progreso.racha} DÍAS SEGUIDOS</Text>
          ) : null}
          {esDiario && ayuda > 0.25 ? (
            <Text style={styles.avisoAyuda}>
              {ayuda >= 1
                ? 'En la cancha del día la ayuda se va recortando'
                : 'Cada día se ve menos trayectoria'}
            </Text>
          ) : null}

          <View style={styles.botones}>
            <Pressable style={styles.boton} onPress={compartir}>
              <Text style={styles.textoBoton}>COMPARTIR</Text>
            </Pressable>
            {tejosExtra === 0 && recompensadoListo ? (
              <Pressable style={styles.botonSecundario} onPress={tejoExtra}>
                <Text style={styles.textoBotonSecundario}>UN TEJO MÁS</Text>
              </Pressable>
            ) : null}
            {esDiario ? (
              <Pressable style={styles.botonSecundario} onPress={salir}>
                <Text style={styles.textoBotonSecundario}>VOLVER</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.botonSecundario} onPress={otraCancha}>
                <Text style={styles.textoBotonSecundario}>OTRA CANCHA</Text>
              </Pressable>
            )}
          </View>

          {esDiario ? (
            <Text style={styles.avisoAyuda}>La cancha de mañana sale a medianoche</Text>
          ) : null}
        </View>
      ) : mostrarInstruccion ? (
        <View style={styles.pie} pointerEvents="none">
          <Text style={styles.instruccion}>Arrastra hacia abajo y suelta</Text>
        </View>
      ) : null}
    </View>
  )
}

function mensajeDe(l: Lanzamiento, r: ResultadoImpacto): string {
  if (l.jugada !== 'nada') return `${NOMBRE_JUGADA[l.jugada]}  +${l.puntos}`
  if (r.tipo === 'obstaculo') return 'Le pegó al palo'
  if (r.tipo === 'corto') return `Corto por ${distancia(r.distanciaFaltante)}`
  if (r.tipo === 'largo') {
    return r.punto ? `Se pasó por ${distancia(r.punto.v - LARGO_CAJON)}` : 'Se pasó'
  }
  return `A ${distancia(l.distanciaBocin)} del bocín`
}

/**
 * Fallar tiene que enseñar algo. Con la previsualización recortada, saber por cuánto
 * te pasaste es la diferencia entre corregir el próximo tejo y tirar a ver qué sale.
 */
function distancia(metros: number): string {
  const m = Math.abs(metros)
  return m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`
}

function detalleRonda(lanzamientos: Lanzamiento[]): string {
  const mano = resolverMano(lanzamientos)
  return lanzamientos
    .map((l, i) =>
      l.jugada !== 'nada'
        ? NOMBRE_JUGADA[l.jugada]
        : i === mano
          ? 'Mano'
          : l.resultado.tipo === 'cajon'
            ? 'Arcilla'
            : l.resultado.tipo === 'obstaculo'
              ? 'Palo'
              : l.resultado.tipo === 'corto'
                ? 'Corto'
                : 'Largo',
    )
    .join('  ·  ')
}

function textoDistancia(metros: number): string {
  return `${metros.toFixed(1).replace('.', ',')} m`
}

function textoViento(viento: number): string {
  const fuerza = Math.round(Math.abs(viento) * 50)
  if (fuerza === 0) return 'calma'
  return viento > 0 ? `${fuerza} ›` : `‹ ${fuerza}`
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.nocheProfunda },
  cargando: { flex: 1, backgroundColor: c.nocheProfunda },
  hudSuperior: {
    position: 'absolute',
    top: 64,
    left: 28,
    right: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  derecha: { alignItems: 'flex-end' },
  etiqueta: { fontFamily: tipografia.cuerpo, fontSize: 11, letterSpacing: 2.5, color: c.textoTenue },
  puntaje: { fontFamily: tipografia.display, fontSize: 52, color: c.texto, lineHeight: 58 },
  distancia: { fontFamily: tipografia.display, fontSize: 30, color: c.texto, lineHeight: 36 },
  viento: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.luz, lineHeight: 18 },
  tejosRestantes: { flexDirection: 'row', gap: 7, marginTop: 10 },
  punto: { width: 11, height: 11, borderRadius: 6, backgroundColor: c.metal },
  puntoGastado: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: c.metalOscuro },
  regla: { position: 'absolute', top: 152, left: 28, right: 28 },
  reglaNombre: { fontFamily: tipografia.display, fontSize: 13, letterSpacing: 2.2, color: c.luz },
  reglaDetalle: { fontFamily: tipografia.cuerpo, fontSize: 12, color: c.textoTenue, marginTop: 2 },
  centro: { position: 'absolute', top: '38%', left: 0, right: 0, alignItems: 'center' },
  mensaje: { fontFamily: tipografia.display, fontSize: 40, color: c.luz, letterSpacing: 0.5 },
  pie: { position: 'absolute', bottom: 56, left: 0, right: 0, alignItems: 'center' },
  instruccion: { fontFamily: tipografia.cuerpo, fontSize: 15, color: c.textoTenue },
  finRonda: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    backgroundColor: 'rgba(7,13,20,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  puntajeFinal: { fontFamily: tipografia.display, fontSize: 96, color: c.luz, lineHeight: 104 },
  detalleFin: { fontFamily: tipografia.cuerpo, fontSize: 15, color: c.textoTenue },
  record: { fontFamily: tipografia.display, fontSize: 13, letterSpacing: 2.5, color: c.luz, marginTop: 12 },
  avisoAyuda: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.textoTenue, marginTop: 10 },
  // Uno abajo del otro y del mismo ancho: en fila quedaban desparejos y el
  // secundario se leía como un apéndice del primario.
  botones: { marginTop: 26, gap: 12, width: 260 },
  boton: {
    paddingVertical: 16,
    borderRadius: 999,
    backgroundColor: c.luz,
    alignItems: 'center',
  },
  textoBoton: { fontFamily: tipografia.display, fontSize: 14, letterSpacing: 2, color: c.nocheProfunda },
  botonSecundario: {
    paddingVertical: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: c.textoTenue,
    alignItems: 'center',
  },
  textoBotonSecundario: { fontFamily: tipografia.display, fontSize: 14, letterSpacing: 2, color: c.texto },
})
