import { Archivo_500Medium, Archivo_700Bold, useFonts } from '@expo-google-fonts/archivo'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { reproducir } from '@/game/audio'
import {
  porcentajeDeAcierto,
  porcentajeEnCajon,
  promedioPorCancha,
  type PartidaGuardada,
} from '@/game/estadisticas'
import { leerProgreso, type Progreso } from '@/game/progreso'
import { NOMBRE_JUGADA, NOMBRE_REGLA } from '@/game/puntaje'
import { NOMBRE_AMBIENTE, c, tipografia } from '@/theme/tokens'

/**
 * Historia del jugador: en qué anda, qué tan bueno es y sus mejores partidas.
 *
 * Antes el juego solo mostraba un récord y una racha, que no cuentan nada. El dato
 * que más importa acá es el porcentaje de acierto: es el único que dice si estás
 * mejorando, porque el puntaje depende también de la cancha que te tocó.
 */
export default function Perfil() {
  const [fuentesListas] = useFonts({ Archivo_500Medium, Archivo_700Bold })
  const [progreso, setProgreso] = useState<Progreso | null>(null)

  useFocusEffect(
    useCallback(() => {
      leerProgreso().then(setProgreso)
    }, []),
  )

  const volver = useCallback(() => {
    reproducir('toque')
    router.back()
  }, [])

  if (!fuentesListas || !progreso) return <View style={styles.raiz} />

  const s = progreso.stats

  return (
    <View style={styles.raiz}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.contenido}>
        <Pressable onPress={volver} hitSlop={16}>
          <Text style={styles.volver}>‹ VOLVER</Text>
        </Pressable>

        <Text style={styles.titulo}>Tu juego</Text>

        <View style={styles.destacados}>
          <Destacado valor={`${porcentajeDeAcierto(s)}%`} etiqueta="ACIERTO" />
          <Destacado valor={String(s.canchasJugadas)} etiqueta="CANCHAS" />
          <Destacado valor={String(progreso.mejorDiario || progreso.mejorLibre)} etiqueta="MEJOR" />
        </View>

        <Seccion titulo="Punteria">
          <Fila etiqueta="Tejos lanzados" valor={s.tejosLanzados} />
          <Fila etiqueta="Quedaron en el cajón" valor={`${s.tejosEnCajon}  (${porcentajeEnCajon(s)}%)`} />
          <Fila etiqueta="Mechas reventadas" valor={s.mechas} />
          <Fila etiqueta="Embocinadas" valor={s.embocinadas} />
          <Fila etiqueta="Moñonas" valor={s.mononas} destacar />
        </Seccion>

        <Seccion titulo="Constancia">
          <Fila etiqueta="Canchas jugadas" valor={s.canchasJugadas} />
          <Fila etiqueta="Días con la del día" valor={s.diasJugados} />
          <Fila etiqueta="Racha actual" valor={progreso.racha} />
          <Fila etiqueta="Mejor racha" valor={progreso.mejorRacha} />
          <Fila etiqueta="Promedio por cancha" valor={promedioPorCancha(s)} />
        </Seccion>

        <Seccion titulo="Récords">
          <Fila etiqueta="Mejor en la cancha del día" valor={progreso.mejorDiario} />
          <Fila etiqueta="Mejor en modo libre" valor={progreso.mejorLibre} />
          <Fila etiqueta="Puntos de por vida" valor={s.puntosDeVida} />
        </Seccion>

        <Text style={styles.tituloSeccion}>TUS MEJORES PARTIDAS</Text>
        {progreso.ranking.length === 0 ? (
          <Text style={styles.vacio}>Todavía no hay ninguna. Anda a jugar.</Text>
        ) : (
          progreso.ranking.map((p, i) => <Partida key={`${p.dia}-${i}`} puesto={i + 1} partida={p} />)
        )}
      </ScrollView>
    </View>
  )
}

function Destacado({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  return (
    <View style={styles.destacado}>
      <Text style={styles.destacadoValor}>{valor}</Text>
      <Text style={styles.destacadoEtiqueta}>{etiqueta}</Text>
    </View>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={styles.seccion}>
      <Text style={styles.tituloSeccion}>{titulo.toUpperCase()}</Text>
      {children}
    </View>
  )
}

function Fila({
  etiqueta,
  valor,
  destacar,
}: {
  etiqueta: string
  valor: number | string
  destacar?: boolean
}) {
  return (
    <View style={styles.fila}>
      <Text style={styles.filaEtiqueta}>{etiqueta}</Text>
      <Text style={[styles.filaValor, destacar && styles.filaValorFuerte]}>{valor}</Text>
    </View>
  )
}

/** Cada partida del ranking dice qué se hizo en ella, no solo cuánto se sacó. */
function Partida({ puesto, partida }: { puesto: number; partida: PartidaGuardada }) {
  const jugadas = partida.jugadas
    .map((j) => (j === 'nada' ? '—' : NOMBRE_JUGADA[j]))
    .join('  ·  ')
  const contexto = [
    partida.modo === 'diario' ? `Cancha #${partida.numero}` : 'Libre',
    NOMBRE_AMBIENTE[partida.ambiente],
    `${partida.distancia.toFixed(1).replace('.', ',')} m`,
  ]
  if (partida.regla !== 'ninguna') contexto.push(NOMBRE_REGLA[partida.regla])

  return (
    <View style={styles.partida}>
      <Text style={styles.puesto}>{puesto}</Text>
      <View style={styles.partidaCuerpo}>
        <Text style={styles.partidaJugadas}>{jugadas || '—'}</Text>
        <Text style={styles.partidaContexto}>{contexto.join('  ·  ')}</Text>
      </View>
      <Text style={styles.partidaPuntaje}>{partida.puntaje}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.nocheProfunda },
  contenido: { paddingHorizontal: 28, paddingTop: 72, paddingBottom: 56 },
  volver: { fontFamily: tipografia.cuerpo, fontSize: 12, letterSpacing: 2, color: c.textoTenue },
  titulo: {
    fontFamily: tipografia.display,
    fontSize: 40,
    color: c.texto,
    marginTop: 14,
    marginBottom: 26,
  },
  destacados: { flexDirection: 'row', gap: 12, marginBottom: 34 },
  destacado: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 18,
    paddingVertical: 18,
    alignItems: 'center',
  },
  destacadoValor: { fontFamily: tipografia.display, fontSize: 30, color: c.luz },
  destacadoEtiqueta: {
    fontFamily: tipografia.cuerpo,
    fontSize: 10,
    letterSpacing: 1.8,
    color: c.textoTenue,
    marginTop: 4,
  },
  seccion: { marginBottom: 30 },
  tituloSeccion: {
    fontFamily: tipografia.cuerpo,
    fontSize: 11,
    letterSpacing: 2.5,
    color: c.textoTenue,
    marginBottom: 12,
  },
  fila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  filaEtiqueta: { fontFamily: tipografia.cuerpo, fontSize: 14, color: c.texto },
  filaValor: { fontFamily: tipografia.display, fontSize: 16, color: c.texto },
  filaValorFuerte: { color: c.luz },
  vacio: { fontFamily: tipografia.cuerpo, fontSize: 14, color: c.textoTenue },
  partida: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  puesto: { fontFamily: tipografia.display, fontSize: 18, color: c.textoTenue, width: 26 },
  partidaCuerpo: { flex: 1 },
  partidaJugadas: { fontFamily: tipografia.cuerpo, fontSize: 14, color: c.texto },
  partidaContexto: { fontFamily: tipografia.cuerpo, fontSize: 11, color: c.textoTenue, marginTop: 3 },
  partidaPuntaje: { fontFamily: tipografia.display, fontSize: 26, color: c.luz },
})
