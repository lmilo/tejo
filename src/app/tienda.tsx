import { Archivo_500Medium, Archivo_700Bold, useFonts } from '@expo-google-fonts/archivo'
import { Canvas, Circle, LinearGradient, RadialGradient, Rect, vec } from '@shopify/react-native-skia'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { reproducir } from '@/game/audio'
import { guardarProgreso, leerProgreso, type Progreso } from '@/game/progreso'
import {
  DETALLE_CATEGORIA,
  NOMBRE_CATEGORIA,
  comprar,
  equipar,
  estaComprado,
  paletaCancha,
  paletaExplosion,
  paletaTejo,
  porCategoria,
  proximaMeta,
  type Categoria,
  type Objeto,
} from '@/game/tienda'
import { c, tipografia } from '@/theme/tokens'

/**
 * Tienda de objetos. Todo es cosmético: nada de lo que se vende acá cambia la física,
 * la puntuación ni la dificultad.
 *
 * Cada objeto se muestra dibujado como se va a ver en el juego, no con un ícono. Lo
 * que se compra es una apariencia; hay que poder verla antes de gastar los puntos.
 */
const CATEGORIAS: Categoria[] = ['cancha', 'tejo', 'explosion']

export default function Tienda() {
  const [fuentesListas] = useFonts({ Archivo_500Medium, Archivo_700Bold })
  const [progreso, setProgreso] = useState<Progreso | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useFocusEffect(
    useCallback(() => {
      leerProgreso().then(setProgreso)
    }, []),
  )

  const volver = useCallback(() => {
    reproducir('toque')
    router.back()
  }, [])

  const actuar = useCallback(
    (objeto: Objeto) => {
      if (!progreso) return

      if (estaComprado(progreso.comprados, objeto.id)) {
        reproducir('toque')
        const actualizado = {
          ...progreso,
          equipados: equipar(progreso.equipados, progreso.comprados, objeto.id),
        }
        setProgreso(actualizado)
        guardarProgreso(actualizado)
        setAviso(null)
        return
      }

      const r = comprar(progreso.saldo, progreso.comprados, progreso.equipados, objeto.id)
      if (!r.ok) {
        setAviso(`Te faltan ${objeto.precio - progreso.saldo} puntos para ${objeto.nombre}`)
        return
      }
      reproducir('metal')
      const actualizado = {
        ...progreso,
        saldo: r.saldo,
        comprados: r.comprados,
        equipados: r.equipados,
      }
      setProgreso(actualizado)
      guardarProgreso(actualizado)
      setAviso(null)
    },
    [progreso],
  )

  if (!fuentesListas || !progreso) return <View style={styles.raiz} />

  const meta = proximaMeta(progreso.saldo, progreso.comprados)

  return (
    <View style={styles.raiz}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.contenido}>
        <Pressable onPress={volver} hitSlop={16}>
          <Text style={styles.volver}>‹ VOLVER</Text>
        </Pressable>

        <View style={styles.encabezado}>
          <View>
            <Text style={styles.titulo}>Tienda</Text>
            <Text style={styles.subtitulo}>Se paga jugando la cancha del día</Text>
          </View>
          <View style={styles.saldo}>
            <Text style={styles.saldoValor}>{progreso.saldo}</Text>
            <Text style={styles.saldoEtiqueta}>PUNTOS</Text>
          </View>
        </View>

        {meta ? (
          <Text style={styles.meta}>
            {meta.falta > 0
              ? `Te faltan ${meta.falta} puntos para ${meta.objeto.nombre}`
              : `Ya puedes llevarte ${meta.objeto.nombre}`}
          </Text>
        ) : (
          <Text style={styles.meta}>Compraste todo. Respeto.</Text>
        )}

        {aviso ? <Text style={styles.aviso}>{aviso}</Text> : null}

        {CATEGORIAS.map((categoria) => (
          <View key={categoria} style={styles.seccion}>
            <Text style={styles.tituloSeccion}>{NOMBRE_CATEGORIA[categoria].toUpperCase()}</Text>
            <Text style={styles.detalleSeccion}>{DETALLE_CATEGORIA[categoria]}</Text>
            {porCategoria(categoria).map((objeto) => (
              <Tarjeta
                key={objeto.id}
                objeto={objeto}
                comprado={estaComprado(progreso.comprados, objeto.id)}
                equipado={progreso.equipados[categoria] === objeto.id}
                alcanza={progreso.saldo >= objeto.precio}
                onPress={() => actuar(objeto)}
              />
            ))}
          </View>
        ))}

        <Text style={styles.nota}>
          El modo libre no da puntos: es para practicar. Los puntos salen de la cancha
          del día, uno por día, y por eso vale la pena volver.
        </Text>
      </ScrollView>
    </View>
  )
}

/** Cada categoría se previsualiza como se ve en el juego, no con un ícono genérico. */
function Muestra({ objeto }: { objeto: Objeto }) {
  if (objeto.categoria === 'cancha') {
    const pal = paletaCancha(objeto.id)
    return (
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={200} height={120}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(0, 120)}
            colors={[pal.cieloAlto, pal.cieloMedio, pal.cieloBajo]}
          />
        </Rect>
        <Rect x={0} y={72} width={200} height={48} color={pal.arcilla} />
      </Canvas>
    )
  }

  if (objeto.categoria === 'tejo') {
    const pal = paletaTejo(objeto.id)
    return (
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={200} height={120} color={c.nocheProfunda} />
        <Circle cx={39} cy={32} r={20}>
          <RadialGradient
            c={vec(32, 24)}
            r={38}
            colors={[pal.brillo, pal.medio, pal.oscuro]}
            positions={[0, 0.45, 1]}
          />
        </Circle>
      </Canvas>
    )
  }

  const pal = paletaExplosion(objeto.id)
  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={200} height={120} color={c.nocheProfunda} />
      <Circle cx={39} cy={28} r={22} style="stroke" strokeWidth={4} color={pal.anillo} />
      <Circle cx={39} cy={28} r={8} color={pal.chispa} />
    </Canvas>
  )
}

function Tarjeta({
  objeto,
  comprado,
  equipado,
  alcanza,
  onPress,
}: {
  objeto: Objeto
  comprado: boolean
  equipado: boolean
  alcanza: boolean
  onPress: () => void
}) {
  return (
    <Pressable style={[styles.tarjeta, equipado && styles.tarjetaEquipada]} onPress={onPress}>
      <View style={styles.muestra}>
        <Muestra objeto={objeto} />
      </View>

      <View style={styles.tarjetaCuerpo}>
        <Text style={styles.tarjetaNombre}>{objeto.nombre}</Text>
        <Text style={styles.tarjetaDetalle}>{objeto.detalle}</Text>
      </View>

      <View style={styles.tarjetaAccion}>
        {equipado ? (
          <Text style={styles.enUso}>EN USO</Text>
        ) : comprado ? (
          <Text style={styles.usar}>USAR</Text>
        ) : (
          <Text style={[styles.precio, !alcanza && styles.precioLejos]}>{objeto.precio}</Text>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: c.nocheProfunda },
  contenido: { paddingHorizontal: 28, paddingTop: 72, paddingBottom: 56 },
  volver: { fontFamily: tipografia.cuerpo, fontSize: 12, letterSpacing: 2, color: c.textoTenue },
  encabezado: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 14,
  },
  titulo: { fontFamily: tipografia.display, fontSize: 40, color: c.texto },
  subtitulo: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.textoTenue, marginTop: 2 },
  saldo: { alignItems: 'flex-end' },
  saldoValor: { fontFamily: tipografia.display, fontSize: 34, color: c.luz },
  saldoEtiqueta: { fontFamily: tipografia.cuerpo, fontSize: 10, letterSpacing: 2, color: c.textoTenue },
  meta: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.textoTenue, marginTop: 18 },
  aviso: { fontFamily: tipografia.cuerpo, fontSize: 13, color: c.mechaRoja, marginTop: 10 },
  seccion: { marginTop: 28 },
  tituloSeccion: {
    fontFamily: tipografia.cuerpo,
    fontSize: 11,
    letterSpacing: 2.5,
    color: c.luz,
  },
  detalleSeccion: {
    fontFamily: tipografia.cuerpo,
    fontSize: 12,
    color: c.textoTenue,
    marginTop: 2,
    marginBottom: 12,
  },
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 18,
    marginBottom: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  tarjetaEquipada: { borderColor: c.luz },
  muestra: { width: 72, height: 52, borderRadius: 10, overflow: 'hidden' },
  tarjetaCuerpo: { flex: 1 },
  tarjetaNombre: { fontFamily: tipografia.display, fontSize: 17, color: c.texto },
  tarjetaDetalle: { fontFamily: tipografia.cuerpo, fontSize: 12, color: c.textoTenue, marginTop: 2 },
  tarjetaAccion: { minWidth: 58, alignItems: 'flex-end' },
  enUso: { fontFamily: tipografia.cuerpo, fontSize: 11, letterSpacing: 1.6, color: c.luz },
  usar: { fontFamily: tipografia.cuerpo, fontSize: 11, letterSpacing: 1.6, color: c.texto },
  precio: { fontFamily: tipografia.display, fontSize: 20, color: c.texto },
  precioLejos: { color: c.metalOscuro },
  nota: {
    fontFamily: tipografia.cuerpo,
    fontSize: 12,
    color: c.textoTenue,
    marginTop: 26,
    lineHeight: 18,
  },
})
