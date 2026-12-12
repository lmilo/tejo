import { CANCHAS, EXPLOSIONES, TEJOS } from '@/theme/tokens'

/**
 * Objetos que se compran con los puntos ganados en la cancha del día.
 *
 * Dos reglas de economía que valen más que cualquier catálogo:
 *
 * 1. **Solo paga la cancha del día.** El modo libre no da un punto. Es lo que impide
 *    farmear —jugar cien rondas fáciles para comprarlo todo— y lo que convierte al
 *    reto diario en la única fuente de progreso: volver mañana tiene consecuencia.
 * 2. **Nunca se paga con dinero.** No hay moneda premium ni atajos. Lo único que
 *    compra objetos es haber jugado.
 *
 * Todo lo del catálogo es cosmético. Nada de lo que se vende acá cambia la física,
 * la puntuación ni la dificultad: un jugador nuevo y uno con todo comprado juegan
 * exactamente el mismo juego.
 */
export type Categoria = 'cancha' | 'tejo' | 'explosion'

export type Objeto = {
  id: string
  categoria: Categoria
  nombre: string
  detalle: string
  precio: number
}

export const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  cancha: 'Canchas',
  tejo: 'Tejos',
  explosion: 'Explosiones',
}

export const DETALLE_CATEGORIA: Record<Categoria, string> = {
  cancha: 'Dónde se juega el modo libre',
  tejo: 'Con qué disco lanzas',
  explosion: 'De qué color revienta la mecha',
}

/**
 * Precios calibrados sobre lo que rinde la cancha del día: entre 6 y 15 puntos
 * diarios. El primer objeto cae a la semana, el más caro pide un par de meses de
 * constancia. Si fuera más barato no habría nada que perseguir; más caro, y el
 * jugador deja de creer que va a llegar.
 */
export const CATALOGO: Objeto[] = [
  { id: 'barrio', categoria: 'cancha', nombre: 'Cancha de barrio', detalle: 'La de siempre', precio: 0 },
  { id: 'paramo', categoria: 'cancha', nombre: 'Páramo', detalle: 'Boyacá', precio: 60 },
  { id: 'llano', categoria: 'cancha', nombre: 'Atardecer llanero', detalle: 'Meta', precio: 150 },
  { id: 'cafetero', categoria: 'cancha', nombre: 'Cafetal', detalle: 'Quindío', precio: 280 },
  { id: 'caribe', categoria: 'cancha', nombre: 'Brisa caribe', detalle: 'Atlántico', precio: 450 },
  { id: 'bogota', categoria: 'cancha', nombre: 'Bogotá de noche', detalle: 'Cundinamarca', precio: 700 },

  { id: 'acero', categoria: 'tejo', nombre: 'Acero', detalle: 'El de toda la vida', precio: 0 },
  { id: 'bronce', categoria: 'tejo', nombre: 'Bronce', detalle: 'Pesado y cálido', precio: 80 },
  { id: 'cobre', categoria: 'tejo', nombre: 'Cobre', detalle: 'Rojizo, de mina', precio: 180 },
  { id: 'piedra', categoria: 'tejo', nombre: 'Piedra de río', detalle: 'Como los de antes', precio: 320 },
  { id: 'oro', categoria: 'tejo', nombre: 'Oro viejo', detalle: 'Para presumir', precio: 550 },
  { id: 'obsidiana', categoria: 'tejo', nombre: 'Obsidiana', detalle: 'Negro de volcán', precio: 900 },

  { id: 'polvora', categoria: 'explosion', nombre: 'Pólvora', detalle: 'La de la cancha', precio: 0 },
  { id: 'esmeralda', categoria: 'explosion', nombre: 'Esmeralda', detalle: 'Verde de Muzo', precio: 120 },
  { id: 'zafiro', categoria: 'explosion', nombre: 'Zafiro', detalle: 'Azul eléctrico', precio: 240 },
  { id: 'fucsia', categoria: 'explosion', nombre: 'Fucsia', detalle: 'Imposible de ignorar', precio: 400 },
  { id: 'ceniza', categoria: 'explosion', nombre: 'Ceniza', detalle: 'Blanco seco', precio: 650 },
]

export type Equipados = { cancha: string; tejo: string; explosion: string }

export const EQUIPADOS_INICIALES: Equipados = {
  cancha: 'barrio',
  tejo: 'acero',
  explosion: 'polvora',
}

/** Lo gratuito de cada categoría ya viene puesto y no se puede "perder". */
const GRATUITOS = new Set(CATALOGO.filter((o) => o.precio === 0).map((o) => o.id))

export function buscarObjeto(id: string): Objeto | undefined {
  return CATALOGO.find((o) => o.id === id)
}

export function porCategoria(categoria: Categoria): Objeto[] {
  return CATALOGO.filter((o) => o.categoria === categoria)
}

export function estaComprado(comprados: string[], id: string): boolean {
  return GRATUITOS.has(id) || comprados.includes(id)
}

export function puedeComprar(saldo: number, comprados: string[], id: string): boolean {
  const objeto = buscarObjeto(id)
  if (!objeto || estaComprado(comprados, id)) return false
  return saldo >= objeto.precio
}

export type ResultadoCompra = {
  ok: boolean
  saldo: number
  comprados: string[]
  equipados: Equipados
}

export function comprar(
  saldo: number,
  comprados: string[],
  equipados: Equipados,
  id: string,
): ResultadoCompra {
  const objeto = buscarObjeto(id)
  if (!objeto || estaComprado(comprados, id) || saldo < objeto.precio) {
    return { ok: false, saldo, comprados, equipados }
  }
  return {
    ok: true,
    saldo: saldo - objeto.precio,
    comprados: [...comprados, id],
    // Se equipa sola: nadie compra algo para no usarlo.
    equipados: { ...equipados, [objeto.categoria]: id },
  }
}

export function equipar(equipados: Equipados, comprados: string[], id: string): Equipados {
  const objeto = buscarObjeto(id)
  if (!objeto || !estaComprado(comprados, id)) return equipados
  return { ...equipados, [objeto.categoria]: id }
}

/** Cuánto falta para lo siguiente que puede comprar, para mostrarlo como meta. */
export function proximaMeta(
  saldo: number,
  comprados: string[],
): { objeto: Objeto; falta: number } | null {
  const pendientes = CATALOGO.filter((o) => !estaComprado(comprados, o.id)).sort(
    (a, b) => a.precio - b.precio,
  )
  if (pendientes.length === 0) return null
  return { objeto: pendientes[0], falta: Math.max(0, pendientes[0].precio - saldo) }
}

export function paletaCancha(id: string) {
  return CANCHAS[id as keyof typeof CANCHAS] ?? CANCHAS.barrio
}

export function paletaTejo(id: string) {
  return TEJOS[id as keyof typeof TEJOS] ?? TEJOS.acero
}

export function paletaExplosion(id: string) {
  return EXPLOSIONES[id as keyof typeof EXPLOSIONES] ?? EXPLOSIONES.polvora
}
