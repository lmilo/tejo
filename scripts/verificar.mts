/**
 * Casos frontera de física, cámara, reglas y generación de canchas. Todo corre sin
 * React ni Skia: si algo se rompe acá, se rompe antes de que exista un pixel.
 *
 *   npm run verificar
 */
import {
  ARRASTRE_LATERAL_MAX,
  ARRASTRE_MAX,
  DISTANCIA_MAX,
  DISTANCIA_MIN,
  RADIO_ANILLO_MECHAS,
  VIENTO_MAX,
} from '../src/game/constantes.ts'
import { canchaDelDia, generarCancha, tieneSolucion } from '../src/game/cancha.ts'
import { proyectar, progresoVisual, sueloEn } from '../src/game/camara.ts'
import { GEOMETRIA_BASE, bordeCajon, type Geometria } from '../src/game/geometria.ts'
import {
  arrastreALanzamiento,
  avanzar,
  distanciaAlBocin,
  clasificarImpacto,
  detectarImpacto,
  estadoInicial,
  golpeaObstaculo,
  simularVuelo,
} from '../src/game/fisica.ts'
import { franjasDeOclusion, obstaculosOrdenados } from '../src/game/oclusion.ts'
import {
  ESTADISTICAS_VACIAS,
  TOPE_RANKING,
  porcentajeDeAcierto,
  porcentajeEnCajon,
  promedioPorCancha,
  puestoEnRanking,
  sumarRonda,
  ubicarEnRanking,
  type PartidaGuardada,
} from '../src/game/estadisticas.ts'
import {
  CATALOGO,
  EQUIPADOS_INICIALES,
  comprar,
  equipar,
  estaComprado,
  porCategoria,
  proximaMeta,
  puedeComprar,
} from '../src/game/tienda.ts'
import { PROGRESO_INICIAL, cerrarRonda } from '../src/game/progreso.ts'
import { evaluar, puntajeRonda, resolverMano } from '../src/game/puntaje.ts'
import { filaDeResultados, textoParaCompartir } from '../src/game/compartir.ts'
import { ayudaSegunProgreso, cerrarDiario, yaJugoHoy } from '../src/game/progreso.ts'
import type { Cancha, Lanzamiento, Mecha, Obstaculo } from '../src/game/tipos.ts'

let pasados = 0
let fallidos = 0

function ok(nombre: string, condicion: boolean, detalle = '') {
  if (condicion) pasados++
  else {
    fallidos++
    console.error(`  FALLA  ${nombre}${detalle ? ` — ${detalle}` : ''}`)
  }
}

function grupo(nombre: string) {
  console.log(`\n${nombre}`)
}

const GEO = GEOMETRIA_BASE
const sinMechas: Mecha[] = []
const sinObstaculos: Obstaculo[] = []
const centro = { u: 0, v: GEO.largo / 2 }
const mecha = (u: number, v: number, dorada = false): Mecha => ({
  punto: { u, v },
  detonada: false,
  dorada,
})
const canchaCon = (extra: Partial<Cancha>): Cancha => ({
  numero: 1,
  mechas: [],
  viento: 0,
  geometria: GEO,
  ambiente: 'noche',
  disposicion: 'anillo',
  regla: 'ninguna',
  obstaculos: [],
  tejos: 3,
  ...extra,
})

// --- Física ---
grupo('Física del lanzamiento')

{
  const { resultado } = simularVuelo(GEO.distancia, 0, 0, sinMechas, sinObstaculos, GEO)
  ok('apuntar al centro embocina', resultado.tipo === 'cajon' && resultado.enBocin)
  if (resultado.tipo === 'cajon') {
    const error = Math.hypot(resultado.punto.u - centro.u, resultado.punto.v - centro.v)
    ok('el error al centro es menor a 5 cm', error < 0.05, `${(error * 100).toFixed(1)} cm`)
  }
}

{
  const corto = simularVuelo(DISTANCIA_MIN, 0, 0, sinMechas, sinObstaculos, GEO)
  ok('el mínimo del arrastre se queda corto', corto.resultado.tipo === 'corto')
  const largo = simularVuelo(DISTANCIA_MAX, 0, 0, sinMechas, sinObstaculos, GEO)
  ok('el máximo del arrastre se pasa', largo.resultado.tipo === 'largo')
  const fuera = simularVuelo(GEO.distancia, GEO.ancho, 0, sinMechas, sinObstaculos, GEO)
  ok('un desvío mayor al ancho cae fuera', fuera.resultado.tipo === 'fuera')
  const { tiempoVuelo } = simularVuelo(GEO.distancia, 0, 0, sinMechas, sinObstaculos, GEO)
  ok('el vuelo dura entre 1.5 y 2.5 s', tiempoVuelo > 1.5 && tiempoVuelo < 2.5, `${tiempoVuelo.toFixed(2)} s`)
}

// --- Precisión de la previsualización ---
grupo('Precisión de la previsualización')

{
  /**
   * Un tiro que se pasa cruza el plano del cajón POR ENCIMA del borde, así que sus
   * dos últimos puntos están en el aire. Interpolar ahí "dónde cruza el suelo" es
   * extrapolar: la marca se dibujaba 441 px lejos del tejo, debajo del cajón,
   * mientras el disco se iba por arriba. El impacto tiene que traer el punto.
   */
  const largo = simularVuelo(DISTANCIA_MAX, 0, 0, sinMechas, sinObstaculos, GEO).resultado
  ok('un tiro pasado se clasifica como largo', largo.tipo === 'largo')
  ok('y trae el punto donde cruzó el plano', largo.tipo === 'largo' && largo.punto !== undefined)
  if (largo.tipo === 'largo' && largo.punto) {
    ok('el punto queda más allá del borde del cajón', largo.punto.v > GEO.largo, `v=${largo.punto.v.toFixed(2)}`)
    ok('pero no absurdamente lejos', largo.punto.v < GEO.largo * 3, `v=${largo.punto.v.toFixed(2)}`)
  }

  // La mano se decide por cercanía al bocín: un largo por poco tiene que quedar
  // mejor rankeado que uno que se fue a la loma.
  const apenas = simularVuelo(18.7, 0, 0, sinMechas, sinObstaculos, GEO).resultado
  const lejos = simularVuelo(DISTANCIA_MAX, 0, 0, sinMechas, sinObstaculos, GEO).resultado
  if (apenas.tipo === 'largo' && lejos.tipo === 'largo') {
    ok('pasarse por poco puntúa mejor que pasarse por mucho',
      distanciaAlBocin(apenas, GEO) < distanciaAlBocin(lejos, GEO))
  }
}

{
  /**
   * La previsualización y el vuelo real comparten código pero pueden correr con
   * pasos distintos. La integración incluye el término 1/2·a·dt², que con aceleración
   * constante la vuelve exacta: el punto de caída no puede depender del paso. Si
   * alguien vuelve a Euler simple, este caso lo delata.
   */
  function caidaConPaso(paso: number, viento: number) {
    const e = estadoInicial(GEO.distancia, 0, GEO)
    for (let i = 0; i < 5000; i++) {
      const antes = { x: e.pos.x, y: e.pos.y, z: e.pos.z }
      avanzar(e, viento, paso)
      const impacto = detectarImpacto(antes, e.pos, [], [], GEO)
      if (impacto) return impacto
    }
    return null
  }

  for (const viento of [0, VIENTO_MAX]) {
    const fino = caidaConPaso(1 / 480, viento)
    const grueso = caidaConPaso(1 / 120, viento)
    const previo = caidaConPaso(1 / 30, viento)

    ok(`los tres pasos coinciden en el tipo de impacto (viento ${viento})`,
      fino?.tipo === grueso?.tipo && grueso?.tipo === previo?.tipo)

    if (fino?.tipo === 'cajon' && grueso?.tipo === 'cajon' && previo?.tipo === 'cajon') {
      const dGrueso = Math.hypot(fino.punto.u - grueso.punto.u, fino.punto.v - grueso.punto.v)
      const dPrevio = Math.hypot(fino.punto.u - previo.punto.u, fino.punto.v - previo.punto.v)
      ok(`el paso de simulación no mueve la caída más de 1 cm (viento ${viento})`,
        dGrueso < 0.01, `${(dGrueso * 100).toFixed(2)} cm`)
      // Con el paso grueso del preview el margen es mayor, pero tiene que ser chico
      // igual: es lo que decide si la marca cae donde el tejo termina de verdad.
      ok(`el paso del preview no mueve la caída más de 3 cm (viento ${viento})`,
        dPrevio < 0.03, `${(dPrevio * 100).toFixed(2)} cm`)
    }
  }
}

// --- Geometría variable ---
grupo('Geometría variable')

for (const distancia of [16.5, 18, 20]) {
  for (const grados of [32, 38, 46]) {
    const geo: Geometria = { ...GEO, distancia, inclinacion: (grados * Math.PI) / 180 }
    const { resultado } = simularVuelo(distancia, 0, 0, sinMechas, sinObstaculos, geo)
    ok(
      `apuntar al centro embocina a ${distancia} m con ${grados}°`,
      resultado.tipo === 'cajon' && resultado.enBocin,
      `dio ${resultado.tipo}`,
    )
  }
}

{
  const lejos: Geometria = { ...GEO, distancia: 20 }
  const l = arrastreALanzamiento(0, ARRASTRE_MAX / 2, ARRASTRE_MAX, ARRASTRE_LATERAL_MAX, lejos)
  ok('el arrastre se recentra con la cancha', Math.abs(l.distancia - 20) < 0.01, `${l.distancia.toFixed(2)} m`)
}

// --- Viento ---
grupo('Viento')

{
  const sin = simularVuelo(GEO.distancia, 0, 0, sinMechas, sinObstaculos, GEO)
  const con = simularVuelo(GEO.distancia, 0, VIENTO_MAX, sinMechas, sinObstaculos, GEO)
  if (sin.resultado.tipo === 'cajon' && con.resultado.tipo === 'cajon') {
    const desvio = con.resultado.punto.u - sin.resultado.punto.u
    ok('el viento máximo desvía entre 15 y 60 cm', desvio > 0.15 && desvio < 0.6, `${(desvio * 100).toFixed(0)} cm`)
    ok('el viento positivo desvía a la derecha', desvio > 0)
  } else ok('el viento máximo no saca el tejo del cajón', false)
}

// --- Obstáculos ---
grupo('Obstáculos')

{
  const poste: Obstaculo = { tipo: 'poste', z: 9, u: 0, ancho: 0.4, alto: 6 }
  const derecho = simularVuelo(GEO.distancia, 0, 0, sinMechas, [poste], GEO)
  ok('un poste al centro bloquea el tiro recto', derecho.resultado.tipo === 'obstaculo')

  const rodeando = simularVuelo(GEO.distancia, 0.7, 0, sinMechas, [poste], GEO)
  ok('rodeando el poste el tejo pasa', rodeando.resultado.tipo === 'cajon')

  const bajo: Obstaculo = { tipo: 'poste', z: 9, u: 0, ancho: 0.4, alto: 1 }
  const porEncima = simularVuelo(GEO.distancia, 0, 0, sinMechas, [bajo], GEO)
  ok('un poste bajo no alcanza la parábola', porEncima.resultado.tipo === 'cajon')

  // Un travesaño a la altura del arco corta el tiro; movido, no.
  const viga: Obstaculo = { tipo: 'viga', z: 9, altura: 4.9, grosor: 0.3 }
  const chocaViga = simularVuelo(GEO.distancia, 0, 0, sinMechas, [viga], GEO)
  ok('un travesaño en el arco lo corta', chocaViga.resultado.tipo === 'obstaculo', `dio ${chocaViga.resultado.tipo}`)

  const vigaAlta: Obstaculo = { tipo: 'viga', z: 9, altura: 12, grosor: 0.3 }
  const pasaDebajo = simularVuelo(GEO.distancia, 0, 0, sinMechas, [vigaAlta], GEO)
  ok('un travesaño muy alto deja pasar por debajo', pasaDebajo.resultado.tipo === 'cajon')

  // El cruce se interpola: a 120 Hz el tejo avanza ~11 cm por paso.
  const fino: Obstaculo = { tipo: 'poste', z: 9, u: 0, ancho: 0.05, alto: 6 }
  const golpe = golpeaObstaculo({ x: 0, y: 3, z: 8.9 }, { x: 0, y: 3, z: 9.1 }, [fino])
  ok('el cruce del obstáculo se interpola entre pasos', golpe === 0)

  const noGolpe = golpeaObstaculo({ x: 2, y: 3, z: 8.9 }, { x: 2, y: 3, z: 9.1 }, [fino])
  ok('pasar al lado no cuenta como golpe', noGolpe === -1)
}

// --- Oclusión: el tejo detrás de los palos ---
grupo('Oclusión')

{
  const poste = (z: number): Obstaculo => ({ tipo: 'poste', z, u: 0, ancho: 0.3, alto: 5 })

  /**
   * La propiedad que sostiene todo el truco: las franjas cubren la recta de
   * profundidad entera, sin huecos ni solapes. Un hueco haría desaparecer el tejo en
   * pleno vuelo; un solape lo dibujaría dos veces, una delante y otra detrás del palo.
   */
  function exactamenteUna(franjas: { zMax: number; zMin: number }[], z: number) {
    return franjas.filter((f) => z > f.zMin && z <= f.zMax).length
  }

  for (const obstaculos of [[], [poste(9)], [poste(9), poste(13)], [poste(13), poste(9)]]) {
    const franjas = franjasDeOclusion(obstaculos)
    ok(
      `hay una franja más que obstáculos (${obstaculos.length})`,
      franjas.length === obstaculos.length + 1,
    )

    let malos = 0
    // Se barre todo el vuelo posible, incluidos los bordes exactos de cada palo.
    const zs = [-5, 0, 0.001, 8.999, 9, 9.001, 12.999, 13, 13.001, 18, 25, 1000]
    for (const z of zs) if (exactamenteUna(franjas, z) !== 1) malos++
    ok(`exactamente una copia visible a cualquier profundidad (${obstaculos.length} palos)`, malos === 0, `${malos} profundidades mal cubiertas`)
  }

  {
    // El orden importa: se pinta de lejos a cerca para que los de adelante tapen.
    const ordenados = obstaculosOrdenados([poste(9), poste(15), poste(12)])
    ok('los obstáculos se ordenan de lejos a cerca', ordenados.map((o) => o.z).join() === '15,12,9')

    const franjas = franjasDeOclusion([poste(9), poste(15), poste(12)])
    ok('la primera franja cubre lo más lejano', franjas[0].zMax === Infinity && franjas[0].zMin === 15)
    ok('la última franja cubre lo más cercano', franjas[3].zMin === -Infinity && franjas[3].zMax === 9)
    ok('el tejo antes del palo más lejano queda detrás', 16 > franjas[0].zMin && 16 <= franjas[0].zMax)
    ok('el tejo ya pasado el más cercano queda delante', 5 > franjas[3].zMin && 5 <= franjas[3].zMax)
  }

  {
    // Sin obstáculos hay una sola capa y siempre se ve.
    const franjas = franjasDeOclusion([])
    ok('sin obstáculos el tejo se ve siempre', exactamenteUna(franjas, 7) === 1 && exactamenteUna(franjas, 19) === 1)
  }
}

// --- Clasificación e impactos ---
grupo('Clasificación de impactos')

{
  const mechas = [mecha(RADIO_ANILLO_MECHAS, centro.v), mecha(-RADIO_ANILLO_MECHAS, centro.v)]
  const enMecha = clasificarImpacto({ u: RADIO_ANILLO_MECHAS, v: centro.v }, mechas, GEO)
  ok('pegarle a una mecha la detona', enMecha.tipo === 'cajon' && enMecha.mechasDetonadas.length === 1)

  const enCentro = clasificarImpacto(centro, mechas, GEO)
  ok('embocinar al centro no detona mechas', enCentro.tipo === 'cajon' && enCentro.mechasDetonadas.length === 0)
  ok('embocinar al centro cuenta como bocín', enCentro.tipo === 'cajon' && enCentro.enBocin)

  const fuera = clasificarImpacto({ u: GEO.radioBocin * 1.2, v: centro.v }, mechas, GEO)
  ok('pasado el bocín ya no embocina', fuera.tipo === 'cajon' && !fuera.enBocin)

  const ya = clasificarImpacto({ u: RADIO_ANILLO_MECHAS, v: centro.v }, [
    { punto: { u: RADIO_ANILLO_MECHAS, v: centro.v }, detonada: true, dorada: false },
  ], GEO)
  ok('una mecha ya detonada no vuelve a contar', ya.tipo === 'cajon' && ya.mechasDetonadas.length === 0)
}

// --- Puntaje y reglas del día ---
grupo('Puntaje y reglas del día')

{
  const mechas = [mecha(RADIO_ANILLO_MECHAS, centro.v)]
  const base = canchaCon({ mechas })
  const golpeMecha = clasificarImpacto({ u: RADIO_ANILLO_MECHAS, v: centro.v }, mechas, GEO)

  ok('mecha vale 3', evaluar(golpeMecha, base).puntos === 3)
  ok('embocinada vale 6', evaluar(clasificarImpacto(centro, mechas, GEO), base).puntos === 6)

  const cercaDeAmbos = { u: GEO.radioBocin * 0.95, v: centro.v }
  const monona = evaluar(clasificarImpacto(cercaDeAmbos, mechas, GEO), base)
  ok('moñona suma bocín más mecha', monona.jugada === 'monona' && monona.puntos === 9, `${monona.puntos}`)

  ok('caer en la arcilla vale 0', evaluar(clasificarImpacto({ u: 0.6, v: 0.2 }, mechas, GEO), base).puntos === 0)
  ok('quedarse corto vale 0', evaluar({ tipo: 'corto', distanciaFaltante: 2 }, base).puntos === 0)
  ok('pegarle a un palo vale 0', evaluar({ tipo: 'obstaculo', indice: 0, punto: { x: 0, y: 3, z: 9 } }, base).puntos === 0)

  const dobles = canchaCon({ mechas, regla: 'mechas-dobles' })
  ok('con mechas dobles la mecha vale 6', evaluar(golpeMecha, dobles).puntos === 6)
  ok('con mechas dobles el bocín vale 3', evaluar(clasificarImpacto(centro, mechas, GEO), dobles).puntos === 3)

  const fina = canchaCon({ mechas, regla: 'punteria-fina' })
  ok('con puntería fina el bocín vale 10', evaluar(clasificarImpacto(centro, mechas, GEO), fina).puntos === 10)

  const unTejo = canchaCon({ mechas, regla: 'un-tejo' })
  ok('con un solo tejo el puntaje va al triple', evaluar(golpeMecha, unTejo).puntos === 9)

  const racha = canchaCon({ mechas, regla: 'racha' })
  ok('sin racha previa la mecha vale 3', evaluar(golpeMecha, racha, { racha: 0 }).puntos === 3)
  ok('con dos aciertos seguidos la mecha triplica', evaluar(golpeMecha, racha, { racha: 2 }).puntos === 9)

  const doradas = [mecha(RADIO_ANILLO_MECHAS, centro.v, true)]
  const dorada = canchaCon({ mechas: doradas, regla: 'mecha-dorada' })
  const golpeDorada = clasificarImpacto({ u: RADIO_ANILLO_MECHAS, v: centro.v }, doradas, GEO)
  ok('la mecha dorada vale el triple', evaluar(golpeDorada, dorada).puntos === 9)
}

{
  const base = canchaCon({})
  const enCajon = (u: number): Lanzamiento => evaluar(clasificarImpacto({ u, v: centro.v }, [], GEO), base)
  const ronda = [enCajon(0.5), enCajon(0.3), enCajon(0.62)]
  ok('la mano se la lleva el más cercano al bocín', resolverMano(ronda) === 1)
  ok('la mano suma 1 a la ronda', puntajeRonda(ronda) === 1)
  ok('sin tejos en el cajón no hay mano', resolverMano([evaluar({ tipo: 'largo' }, base)]) === -1)
}

// --- Generación de canchas ---
grupo('Generación de canchas')

{
  const a = canchaDelDia(new Date(2026, 7, 30))
  const b = canchaDelDia(new Date(2026, 7, 30))
  const c2 = canchaDelDia(new Date(2026, 7, 31))
  ok('la misma fecha da la misma cancha', JSON.stringify(a) === JSON.stringify(b))
  ok('otra fecha da otra cancha', JSON.stringify(a) !== JSON.stringify(c2))
  ok('el número de cancha avanza de a uno', c2.numero === a.numero + 1)
}

{
  // Un año entero de canchas: todas tienen que ser jugables y coherentes.
  const total = 365
  let sinSolucion = 0
  let fueraDeCajon = 0
  let obstaculosMalUbicados = 0
  const ambientes = new Set<string>()
  const reglas = new Set<string>()
  const disposiciones = new Set<string>()
  let conObstaculos = 0

  for (let i = 0; i < total; i++) {
    const fecha = new Date(2026, 0, 1 + i)
    const cancha = canchaDelDia(fecha)
    ambientes.add(cancha.ambiente)
    reglas.add(cancha.regla)
    disposiciones.add(cancha.disposicion)
    if (cancha.obstaculos.length > 0) conObstaculos++

    if (!tieneSolucion(cancha)) sinSolucion++

    const geo = cancha.geometria
    for (const m of cancha.mechas) {
      if (Math.abs(m.punto.u) >= geo.ancho / 2 || m.punto.v <= 0 || m.punto.v >= geo.largo) {
        fueraDeCajon++
      }
    }
    for (const o of cancha.obstaculos) {
      if (o.z < 5 || o.z > geo.distancia - 4) obstaculosMalUbicados++
    }
  }

  ok('las 365 canchas del año tienen solución', sinSolucion === 0, `${sinSolucion} imposibles`)
  ok('todas las mechas caen dentro del cajón', fueraDeCajon === 0, `${fueraDeCajon} fuera`)
  ok('ningún obstáculo queda encima del cajón ni en la mano', obstaculosMalUbicados === 0, `${obstaculosMalUbicados} mal ubicados`)
  ok('salen los 5 ambientes a lo largo del año', ambientes.size === 5, `${ambientes.size}: ${[...ambientes]}`)
  ok('salen las 6 reglas a lo largo del año', reglas.size === 6, `${reglas.size}: ${[...reglas]}`)
  ok('salen las 5 disposiciones a lo largo del año', disposiciones.size === 5, `${disposiciones.size}`)
  ok('hay canchas con obstáculos y canchas sin ellos', conObstaculos > 20 && conObstaculos < total - 20, `${conObstaculos} de ${total}`)
}

{
  const cancha = generarCancha(20260830, 1)
  ok('el viento está dentro del rango', Math.abs(cancha.viento) <= VIENTO_MAX * 1.4)
  ok('la cancha trae al menos una mecha', cancha.mechas.length >= 1)
  ok('la regla un-tejo deja un solo tejo', generarCancha(1, 1).regla !== 'un-tejo' || generarCancha(1, 1).tejos === 1)
}

// --- Control ---
grupo('Control')

{
  const min = arrastreALanzamiento(0, 0, ARRASTRE_MAX, ARRASTRE_LATERAL_MAX, GEO)
  const max = arrastreALanzamiento(0, ARRASTRE_MAX, ARRASTRE_MAX, ARRASTRE_LATERAL_MAX, GEO)
  ok('sin arrastre se apunta al mínimo', Math.abs(min.distancia - DISTANCIA_MIN) < 1e-9)
  ok('el arrastre completo apunta al máximo', Math.abs(max.distancia - DISTANCIA_MAX) < 1e-9)
  const pasado = arrastreALanzamiento(0, ARRASTRE_MAX * 3, ARRASTRE_MAX, ARRASTRE_LATERAL_MAX, GEO)
  ok('pasarse de arrastre no dispara más lejos', pasado.distancia === max.distancia)
  const izquierda = arrastreALanzamiento(200, 200, ARRASTRE_MAX, ARRASTRE_LATERAL_MAX, GEO)
  ok('arrastrar a la derecha apunta a la izquierda', izquierda.desvio < 0)
}

// --- Cámara ---
grupo('Cámara')

{
  const ALTO = 1778
  ok('el lanzamiento se proyecta abajo', sueloEn(0, ALTO, GEO) > ALTO * 0.8)
  ok('el cajón se proyecta arriba', sueloEn(GEO.distancia, ALTO, GEO) < ALTO * 0.4)
  ok('el progreso visual arranca en 0', progresoVisual(0, GEO) === 0)
  ok('el progreso visual llega a 1 en el cajón', Math.abs(progresoVisual(GEO.distancia, GEO) - 1) < 1e-9)

  // El encuadre tiene que aguantar cualquier cancha, no solo la de 18 m.
  for (const distancia of [16.5, 18, 20]) {
    const geo: Geometria = { ...GEO, distancia }
    const { puntos } = simularVuelo(distancia, 0, 0, sinMechas, sinObstaculos, geo)
    const ys = puntos.map((p) => proyectar(p, ALTO, geo).y)
    const masAlto = Math.min(...ys)
    const masBajo = Math.max(...ys)
    ok(`la parábola cabe en pantalla a ${distancia} m`, masAlto > 0 && masBajo < ALTO, `y ${masAlto.toFixed(0)}..${masBajo.toFixed(0)}`)

    const ultimo = ys[ys.length - 1]
    ok(`el impacto cae sobre el cajón dibujado a ${distancia} m`, Math.abs(ultimo - sueloEn(distancia, ALTO, geo)) < ALTO * 0.12)
  }

  // El cajón se dibuja siempre en el mismo lugar aunque cambie la distancia.
  const cerca = sueloEn(16.5, ALTO, { ...GEO, distancia: 16.5 })
  const lejos = sueloEn(20, ALTO, { ...GEO, distancia: 20 })
  ok('el encuadre del cajón no se mueve con la distancia', Math.abs(cerca - lejos) < 1)
  ok('el borde del cajón queda antes del centro', bordeCajon(GEO) < GEO.distancia)
}

// --- Progreso y cancha del día ---
grupo('Progreso y cancha del día')

{
  const vacio = { rondas: 0, mejorRonda: 0, racha: 0, mejorRacha: 0, diario: null }
  const hoy = new Date(2026, 7, 30)
  const ayer = new Date(2026, 7, 29)
  const anteayer = new Date(2026, 7, 28)

  ok('sin partidas no jugó hoy', !yaJugoHoy(vacio, hoy))

  const jugado = cerrarDiario(vacio, 12, '🔴 🟡 ⚪', hoy)
  ok('tras jugar queda marcado el día', yaJugoHoy(jugado, hoy))
  ok('la primera partida arranca la racha en 1', jugado.racha === 1)
  ok('guarda el puntaje del día', jugado.diario?.puntaje === 12)
  ok('guarda la fila para compartir sin rejugar', jugado.diario?.fila === '🔴 🟡 ⚪')

  // Día seguido: la racha sube.
  const deAyer = cerrarDiario(vacio, 5, '', ayer)
  const seguido = cerrarDiario(deAyer, 9, '', hoy)
  ok('jugar dos días seguidos sube la racha', seguido.racha === 2)
  ok('la mejor racha queda registrada', seguido.mejorRacha === 2)

  // Hueco: la racha se corta.
  const deAnteayer = cerrarDiario(vacio, 5, '', anteayer)
  const conHueco = cerrarDiario(deAnteayer, 7, '', hoy)
  ok('saltarse un día corta la racha', conHueco.racha === 1)
  ok('pero la mejor racha no se pierde', conHueco.mejorRacha === 1)

  ok('el día de ayer no cuenta como jugado hoy', !yaJugoHoy(deAyer, hoy))

  /**
   * Cerrar dos veces el mismo día tiene que ser inofensivo. Pasa de verdad: el tejo
   * extra por anuncio reabre la ronda ya cerrada, y al terminarla se vuelve a cerrar
   * el diario. Sin idempotencia, el jugador ve un anuncio para sumar un punto y
   * pierde la racha que venía cuidando hace semanas.
   */
  const conRacha = cerrarDiario(cerrarDiario(vacio, 5, '', ayer), 9, '', hoy)
  ok('antes del doble cierre la racha va en 2', conRacha.racha === 2)
  const recerrado = cerrarDiario(conRacha, 14, '🔴 🟡 ⚪ 🟠', hoy)
  ok('volver a cerrar el mismo día no reinicia la racha', recerrado.racha === 2, `quedó en ${recerrado.racha}`)
  ok('volver a cerrar el mismo día sí actualiza el puntaje', recerrado.diario?.puntaje === 14)
  ok('y actualiza la fila para compartir', recerrado.diario?.fila === '🔴 🟡 ⚪ 🟠')
  ok('no baja el puntaje si el segundo cierre es peor', cerrarDiario(recerrado, 3, '', hoy).diario?.puntaje === 14)
  ok('la ayuda arranca completa', ayudaSegunProgreso(0) === 1)
  ok('la ayuda se recorta con las rondas', ayudaSegunProgreso(5) < 1)
  ok('la ayuda tiene piso', ayudaSegunProgreso(99) === 0.25)
}

// --- Estadísticas y ranking ---
grupo('Estadísticas y ranking')

{
  const mechas = [mecha(RADIO_ANILLO_MECHAS, centro.v)]
  const base = canchaCon({ mechas })
  const golpe = (u: number) => evaluar(clasificarImpacto({ u, v: centro.v }, mechas, GEO), base)
  const fallo = () => evaluar({ tipo: 'corto', distanciaFaltante: 2 }, base)

  const ronda = [golpe(RADIO_ANILLO_MECHAS), golpe(0), fallo()]
  const st = sumarRonda(ESTADISTICAS_VACIAS, ronda, puntajeRonda(ronda), false)

  ok('cuenta los tejos lanzados, no solo los buenos', st.tejosLanzados === 3)
  ok('cuenta los que quedaron en el cajón', st.tejosEnCajon === 2, `${st.tejosEnCajon}`)
  ok('cuenta las mechas', st.mechas === 1)
  ok('cuenta las embocinadas', st.embocinadas === 1)
  ok('suma una cancha jugada', st.canchasJugadas === 1)
  ok('no suma día si no fue la del día', st.diasJugados === 0)
  ok('suma día si fue la del día', sumarRonda(ESTADISTICAS_VACIAS, ronda, 9, true).diasJugados === 1)

  ok('el porcentaje en cajón sale sobre lanzados', porcentajeEnCajon(st) === 67, `${porcentajeEnCajon(st)}`)
  ok('el porcentaje de acierto solo cuenta jugadas que puntúan', porcentajeDeAcierto(st) === 67)
  ok('sin tejos lanzados el porcentaje es 0 y no NaN', porcentajeEnCajon(ESTADISTICAS_VACIAS) === 0)
  ok('el promedio por cancha no divide por cero', promedioPorCancha(ESTADISTICAS_VACIAS) === 0)
}

{
  const partida = (dia: number, puntaje: number): PartidaGuardada => ({
    dia,
    puntaje,
    modo: 'libre',
    numero: 0,
    jugadas: [],
    ambiente: 'noche',
    regla: 'ninguna',
    distancia: 18,
  })

  let ranking: PartidaGuardada[] = []
  for (let i = 0; i < 15; i++) ranking = ubicarEnRanking(ranking, partida(20260101 + i, i + 1))

  ok('el ranking se recorta al tope', ranking.length === TOPE_RANKING, `${ranking.length}`)
  ok('queda ordenado de mayor a menor', ranking[0].puntaje === 15 && ranking[9].puntaje === 6)
  ok('una partida peor que todas no entra', ubicarEnRanking(ranking, partida(20260201, 1)).length === TOPE_RANKING)
  ok('y no desplaza a nadie', ubicarEnRanking(ranking, partida(20260201, 1))[9].puntaje === 6)
  ok('una partida de 0 no entra al ranking', ubicarEnRanking(ranking, partida(20260201, 0)).length === TOPE_RANKING)

  // En empate gana la más vieja: el ranking no debe bailar con cada repetición.
  const conEmpate = ubicarEnRanking([partida(20260101, 10)], partida(20260505, 10))
  ok('en empate manda la más antigua', conEmpate[0].dia === 20260101)

  ok('un puntaje altísimo entra primero', puestoEnRanking(ranking, 99) === 0)
  ok('un puntaje bajo no entra', puestoEnRanking(ranking, 1) === -1)
  ok('un puntaje de 0 nunca entra', puestoEnRanking(ranking, 0) === -1)
}

// --- Tienda ---
grupo('Tienda')

{
  ok('lo gratuito ya viene desbloqueado', estaComprado([], 'barrio') && estaComprado([], 'acero'))
  ok('lo pago no', !estaComprado([], 'paramo'))
  ok('sin saldo no se puede comprar', !puedeComprar(10, [], 'paramo'))
  ok('con saldo sí', puedeComprar(500, [], 'paramo'))
  ok('lo ya comprado no se vuelve a comprar', !puedeComprar(9999, ['paramo'], 'paramo'))

  const precio = CATALOGO.find((o) => o.id === 'paramo')!.precio
  const compra = comprar(precio + 50, [], EQUIPADOS_INICIALES, 'paramo')
  ok('la compra descuenta el precio exacto', compra.ok && compra.saldo === 50, `saldo ${compra.saldo}`)
  ok('deja el objeto comprado', compra.comprados.includes('paramo'))
  ok('y lo equipa solo', compra.equipados.cancha === 'paramo')
  ok('sin tocar las otras categorías', compra.equipados.tejo === 'acero' && compra.equipados.explosion === 'polvora')

  const falla = comprar(1, [], EQUIPADOS_INICIALES, 'bogota')
  ok('una compra sin saldo no cambia nada', !falla.ok && falla.saldo === 1 && falla.comprados.length === 0)

  // Equipar es por categoría: comprar un tejo no puede descolocar la cancha.
  const conTejo = comprar(999, ['paramo'], { ...EQUIPADOS_INICIALES, cancha: 'paramo' }, 'oro')
  ok('comprar un tejo no cambia la cancha equipada', conTejo.equipados.cancha === 'paramo')
  ok('y sí cambia el tejo', conTejo.equipados.tejo === 'oro')

  ok('no se puede equipar lo que no se compró', equipar(EQUIPADOS_INICIALES, [], 'oro').tejo === 'acero')
  ok('sí lo comprado', equipar(EQUIPADOS_INICIALES, ['oro'], 'oro').tejo === 'oro')

  const meta = proximaMeta(0, [])
  ok('la próxima meta es lo más barato que falta', meta?.objeto.precio === 60, `${meta?.objeto.precio}`)
  ok('y dice cuánto falta', meta?.falta === 60)
  ok('con todo comprado no hay meta', proximaMeta(0, CATALOGO.map((o) => o.id)) === null)

  for (const categoria of ['cancha', 'tejo', 'explosion'] as const) {
    const objetos = porCategoria(categoria)
    ok(`la categoría ${categoria} tiene una opción gratis`, objetos.some((o) => o.precio === 0))
    ok(`y sus precios suben`, objetos.every((o, i, a) => i === 0 || o.precio > a[i - 1].precio))
  }
  ok('ningún id se repite entre categorías', new Set(CATALOGO.map((o) => o.id)).size === CATALOGO.length)
}

// --- Cierre de ronda ---
grupo('Cierre de ronda')

{
  const mechas = [mecha(RADIO_ANILLO_MECHAS, centro.v)]
  const cancha = canchaCon({ mechas })
  const golpe = evaluar(clasificarImpacto({ u: RADIO_ANILLO_MECHAS, v: centro.v }, mechas, GEO), cancha)
  const ronda = [golpe, golpe, golpe]
  const total = puntajeRonda(ronda)
  const hoy = new Date(2026, 8, 2)

  const datos = { lanzamientos: ronda, puntaje: total, cancha, esDiario: false, continuacion: false, fila: '', fecha: hoy }
  const p1 = cerrarRonda(PROGRESO_INICIAL, datos)

  ok('el modo libre NO suma al saldo', p1.saldo === 0, `${p1.saldo}`)
  ok('cuenta la cancha jugada', p1.stats.canchasJugadas === 1)
  ok('el récord libre se actualiza', p1.mejorLibre === total)
  ok('el récord diario NO se toca en modo libre', p1.mejorDiario === 0)
  ok('la partida entra al ranking', p1.ranking.length === 1 && p1.ranking[0].puntaje === total)

  // El tejo extra reabre la MISMA cancha: no puede contar como ronda nueva.
  const p2 = cerrarRonda(p1, { ...datos, continuacion: true, puntaje: total + 3 })
  ok('una continuación no suma otra cancha', p2.stats.canchasJugadas === 1, `${p2.stats.canchasJugadas}`)
  ok('una continuación no vuelve a pagar el saldo', p2.saldo === 0, `${p2.saldo}`)
  ok('pero sí puede mejorar el récord', p2.mejorLibre === total + 3)

  const diario = cerrarRonda(PROGRESO_INICIAL, { ...datos, esDiario: true, fila: '🔴 🔴 🔴' })
  ok('la del día actualiza su propio récord', diario.mejorDiario === total)
  ok('la del día arranca la racha', diario.racha === 1)
  ok('y guarda el resultado para compartir', diario.diario?.fila === '🔴 🔴 🔴')
  ok('la del día cuenta como día jugado', diario.stats.diasJugados === 1)
  ok('y ES la que paga el saldo', diario.saldo === total, `${diario.saldo} vs ${total}`)

  // Lo que hace que el reto diario importe: no se puede farmear en libre.
  let farmeo = PROGRESO_INICIAL
  for (let i = 0; i < 50; i++) farmeo = cerrarRonda(farmeo, datos)
  ok('cincuenta rondas libres no dan un solo punto de tienda', farmeo.saldo === 0, `${farmeo.saldo}`)
  ok('pero sí cuentan para las estadísticas', farmeo.stats.canchasJugadas === 50)
}

// --- Texto para compartir ---
grupo('Texto para compartir')

{
  const mechas = [mecha(RADIO_ANILLO_MECHAS, centro.v)]
  const base = canchaCon({ mechas, numero: 142, ambiente: 'niebla', regla: 'mechas-dobles' })
  const golpe = (u: number) => evaluar(clasificarImpacto({ u, v: centro.v }, mechas, GEO), base)
  const ronda = [golpe(RADIO_ANILLO_MECHAS), golpe(0.55), golpe(0)]

  const texto = textoParaCompartir(base, ronda)
  ok('el share nombra la cancha', texto.includes('#142'))
  ok('el share lleva el puntaje', texto.includes(String(puntajeRonda(ronda))))
  ok('el share nombra la regla del día', texto.includes('Noche de mechas'))
  ok('el share dice la distancia', texto.includes('18,0 m'))
  ok('la fila tiene un símbolo por tejo', [...filaDeResultados(ronda)].length >= 3)

  // Lo que NO puede decir: si el share resolviera la cancha, nadie la jugaría.
  const revelador = ['u:', 'v:', 'mecha en', String(RADIO_ANILLO_MECHAS)]
  ok('el share no revela dónde están las mechas', revelador.every((x) => !texto.includes(x)))

  const libre = canchaCon({ mechas, numero: 0 })
  ok('en modo libre no inventa número de cancha', !textoParaCompartir(libre, ronda).includes('#'))

  console.log('\n  ── así se ve ──')
  console.log(texto.split('\n').map((l) => `  │ ${l}`).join('\n'))
  console.log('  ───────────────')
}

// --- Encuadre en distintas pantallas ---
grupo('Encuadre en distintas pantallas')

{
  // El arco se mide en píxeles por metro y el suelo en fracción del alto: si la
  // compresión no acompaña al formato, una pantalla más cuadrada corta el tejo.
  const formatos: [string, number][] = [
    ['4:3', 1333],
    ['16:9', 1778],
    ['19.5:9', 2167],
    ['20:9', 2222],
  ]
  for (const [nombre, alto] of formatos) {
    let peor = Infinity
    for (const distancia of [16.5, 18, 20]) {
      const geo: Geometria = { ...GEO, distancia }
      const { puntos } = simularVuelo(distancia, 0, 0, sinMechas, sinObstaculos, geo)
      peor = Math.min(peor, ...puntos.map((p) => proyectar(p, alto, geo).y))
    }
    ok(`el arco cabe en pantalla ${nombre}`, peor > 0, `apex ${peor.toFixed(0)}`)
  }
}

console.log(`\n${pasados} pasados, ${fallidos} fallidos\n`)
process.exit(fallidos > 0 ? 1 : 0)
