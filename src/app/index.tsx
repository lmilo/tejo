import { Archivo_500Medium, Archivo_700Bold, useFonts } from '@expo-google-fonts/archivo'
import { Canvas, LinearGradient, Rect, vec } from '@shopify/react-native-skia'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useState } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'

import { iniciarAudio, liberarAudio, reproducir } from '@/game/audio'
import { canchaDelDia } from '@/game/cancha'
import { porcentajeDeAcierto } from '@/game/estadisticas'
import { leerProgreso, yaJugoHoy, type Progreso } from '@/game/progreso'
import { NOMBRE_REGLA } from '@/game/puntaje'
import { NOMBRE_AMBIENTE, PALETAS, c, tipografia } from '@/theme/tokens'

const textoPuntos = (n: number) => `${n} ${n === 1 ? 'punto' : 'puntos'}`

/**
 * `fila` se guarda como texto con los símbolos del share (compartir.ts). En pantalla
 * no hay emojis: cada símbolo se dibuja como un punto del color de su jugada.
 */
const COLOR_SIMBOLO: Record<string, string> = {
  '🟠': '#E8863A',
  '🟡': '#F2C14E',
  '🔴': '#D9503F',
  '🟤': '#8A5A3C',
  '⚪': '#E6E1D8',
  '⬛': '#3A3F47',
}

function FilaResultados({ fila }: { fila: string }) {
  return (
    <View style={styles.resultadoFila}>
      {Array.from(fila.replace(/\s/g, '')).map((simbolo, i) => (
        <View
          key={i}
          style={[styles.resultadoPunto, { backgroundColor: COLOR_SIMBOLO[simbolo] ?? '#3A3F47' }]}
        />
      ))}
    </View>
  )
}

/**
 * Menú. Existe para separar los dos modos, que es lo que hace que la cancha del día
 * valga algo: si desde la partida se pudiera pedir "otra cancha" indefinidamente, el
 * reto diario sería una cancha más entre infinitas y nadie volvería mañana.
 *
 * - **Cancha del día**: la misma para todos, un intento, se comparte.
 * - **Modo libre**: práctica sin límite, canchas al azar.
 */
export default function Menu() {
  const [fuentesListas] = useFonts({ Archivo_500Medium, Archivo_700Bold })
  const { width, height } = useWindowDimensions()
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  /**
   * Generar la cancha cuesta hasta 529 simulaciones de vuelo completas: en el cuerpo
   * del componente eso corría en cada render, y encima es impura (`new Date()`), que
   * con el React Compiler activado es justo lo que no hay que poner en el render.
   * Se calcula una vez y se refresca al volver, que además cubre el cruce de medianoche.
   */
  const [hoy, setHoy] = useState(canchaDelDia)

  // Se relee al volver del juego: si acabás de jugar la del día, el menú lo refleja.
  useFocusEffect(
    useCallback(() => {
      iniciarAudio()
      setHoy(canchaDelDia())
      leerProgreso().then(setProgreso)
      return () => liberarAudio()
    }, []),
  )
  const pal = PALETAS[hoy.ambiente]
  const jugada = progreso ? yaJugoHoy(progreso) : false

  const abrir = useCallback((modo: 'diario' | 'libre') => {
    reproducir('toque')
    router.push({ pathname: '/juego', params: { modo } })
  }, [])

  const ir = useCallback((ruta: '/perfil' | '/tienda') => {
    reproducir('toque')
    router.push(ruta)
  }, [])

  if (!fuentesListas) return <View style={[styles.raiz, { backgroundColor: pal.cieloMedio }]} />

  return (
    <View style={styles.raiz}>
      <StatusBar style="light" />
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(0, height)}
            colors={[pal.cieloAlto, pal.cieloMedio, pal.cieloBajo]}
            positions={[0, 0.5, 1]}
          />
        </Rect>
      </Canvas>

      <View style={styles.contenido}>
        <View style={styles.encabezado}>
          <Text style={styles.titulo}>TEJO</Text>
          <Text style={styles.subtitulo}>Mecha, embocinada y moñona</Text>
        </View>

        <View style={styles.opciones}>
          <Pressable
            style={[styles.tarjeta, jugada && styles.tarjetaJugada]}
            onPress={() => abrir('diario')}
          >
            <Text style={styles.tarjetaEtiqueta}>CANCHA #{hoy.numero}</Text>
            <Text style={styles.tarjetaTitulo}>Cancha del día</Text>
            <Text style={styles.tarjetaDetalle}>
              {NOMBRE_AMBIENTE[hoy.ambiente]} · {hoy.geometria.distancia.toFixed(1).replace('.', ',')} m
              {hoy.regla !== 'ninguna' ? ` · ${NOMBRE_REGLA[hoy.regla]}` : ''}
            </Text>
            {jugada && progreso?.diario ? (
              <View style={styles.resultadoHoy}>
                <FilaResultados fila={progreso.diario.fila} />
                <Text style={styles.resultadoPuntos}>{textoPuntos(progreso.diario.puntaje)}</Text>
              </View>
            ) : (
              <Text style={styles.tarjetaLlamado}>
                {hoy.tejos === 1 ? 'Un tejo, un intento' : `${hoy.tejos} tejos, un intento`}
                {'  ·  suma puntos'}
              </Text>
            )}
          </Pressable>

          <Pressable style={styles.tarjetaSecundaria} onPress={() => abrir('libre')}>
            <Text style={styles.tarjetaTitulo}>Modo libre</Text>
            <Text style={styles.tarjetaDetalle}>Canchas al azar, sin límite · no da puntos</Text>
          </Pressable>
        </View>

        <View style={styles.secundarias}>
          <Pressable style={styles.chip} onPress={() => ir('/perfil')}>
            <Text style={styles.chipTitulo}>Tu juego</Text>
            <Text style={styles.chipDato}>
              {progreso ? `${porcentajeDeAcierto(progreso.stats)}% de acierto` : '—'}
            </Text>
          </Pressable>
          <Pressable style={styles.chip} onPress={() => ir('/tienda')}>
            <Text style={styles.chipTitulo}>Tienda</Text>
            <Text style={styles.chipDato}>{progreso ? textoPuntos(progreso.saldo) : '—'}</Text>
          </Pressable>
        </View>

        <View style={styles.pie}>
          {progreso && progreso.racha > 0 ? (
            <Text style={styles.dato}>
              RACHA {progreso.racha} {progreso.racha === 1 ? 'DÍA' : 'DÍAS'}
              {progreso.mejorDiario > 0 ? `  ·  MEJOR ${progreso.mejorDiario}` : ''}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.nocheProfunda },
  contenido: { flex: 1, paddingHorizontal: 32, paddingTop: 110, paddingBottom: 48 },
  encabezado: { marginBottom: 48 },
  titulo: {
    fontFamily: tipografia.display,
    fontSize: 68,
    letterSpacing: 8,
    color: c.texto,
    lineHeight: 74,
  },
  subtitulo: { fontFamily: tipografia.cuerpo, fontSize: 14, color: c.textoTenue, marginTop: 4 },
  opciones: { gap: 16 },
  tarjeta: {
    borderRadius: 22,
    paddingVertical: 26,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1.5,
    borderColor: c.luz,
  },
  tarjetaJugada: { borderColor: 'rgba(255,255,255,0.18)' },
  tarjetaSecundaria: {
    borderRadius: 22,
    paddingVertical: 22,
    paddingHorizontal: 24,
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  tarjetaEtiqueta: {
    fontFamily: tipografia.cuerpo,
    fontSize: 11,
    letterSpacing: 2.5,
    color: c.luz,
    marginBottom: 6,
  },
  tarjetaTitulo: { fontFamily: tipografia.display, fontSize: 26, color: c.texto },
  tarjetaDetalle: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.textoTenue, marginTop: 4 },
  tarjetaLlamado: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.luz, marginTop: 14 },
  resultadoHoy: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultadoFila: { flexDirection: 'row', gap: 8 },
  resultadoPunto: { width: 22, height: 22, borderRadius: 11 },
  resultadoPuntos: { fontFamily: tipografia.display, fontSize: 18, color: c.texto },
  secundarias: { flexDirection: 'row', gap: 12, marginTop: 18 },
  chip: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  chipTitulo: { fontFamily: tipografia.display, fontSize: 17, color: c.texto },
  chipDato: { fontFamily: tipografia.cuerpo, fontSize: 12, color: c.textoTenue, marginTop: 3 },
  pie: { marginTop: 'auto', gap: 6 },
  dato: { fontFamily: tipografia.cuerpo, fontSize: 11, letterSpacing: 2, color: c.textoTenue },
})
