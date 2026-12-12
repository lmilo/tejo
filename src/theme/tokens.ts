/**
 * El tejo se juega de noche, con una luz cálida sobre la cancha y el resto en penumbra.
 * Esa es toda la dirección de arte: un cono de luz sobre arcilla húmeda. Da contraste,
 * concentra la mirada en el cajón y hace que la explosión resalte contra el fondo.
 *
 * Ningún color se escribe suelto en un componente: si hace falta uno nuevo, entra acá.
 */
export const c = {
  noche: '#0F1A24',
  nocheProfunda: '#070D14',
  penumbra: '#16283F',

  arcilla: '#7A4530',
  arcillaHumeda: '#5C3223',
  arcillaClara: '#96583D',
  madera: '#3E2A20',
  maderaClara: '#54392B',

  metal: '#B9C3CC',
  metalOscuro: '#6E7A85',
  metalBrillo: '#EEF3F7',

  mechaPapel: '#F2E4C9',
  mechaSombra: '#C9B694',
  mechaRoja: '#E8455A',

  luz: '#FFD166',
  oro: '#C9962E',
  luzTenue: 'rgba(255, 209, 102, 0.18)',
  flash: '#FFF8E7',

  obstaculoClaro: '#E8DCC8',
  obstaculoOscuro: '#3A2418',
  obstaculoBorde: '#1B1008',

  texto: '#F5F2EC',
  textoTenue: 'rgba(245, 242, 236, 0.55)',
} as const

export const tipografia = {
  display: 'Archivo_700Bold',
  cuerpo: 'Archivo_500Medium',
} as const

/**
 * Paletas por ambiente. La hora y el clima del día cambian el juego entero: no es
 * un filtro de color encima, cada ambiente redefine el cielo, la luz que cae sobre
 * la cancha y el tinte de la arcilla.
 */
export type Paleta = {
  cieloAlto: string
  cieloMedio: string
  cieloBajo: string
  luzHalo: string
  luz: string
  arcilla: string
  arcillaHumeda: string
  arcillaClara: string
  velo: string
  /** Opacidad del velo atmosférico sobre el fondo: la niebla tapa, la luna no. */
  velado: number
}

export const PALETAS = {
  noche: {
    cieloAlto: '#070D14',
    cieloMedio: '#0F1A24',
    cieloBajo: '#16283F',
    luzHalo: 'rgba(255, 209, 102, 0.18)',
    luz: '#FFD166',
    arcilla: '#7A4530',
    arcillaHumeda: '#5C3223',
    arcillaClara: '#96583D',
    velo: '#0F1A24',
    velado: 0,
  },
  atardecer: {
    cieloAlto: '#2B1B3D',
    cieloMedio: '#7A3B4A',
    cieloBajo: '#E07A47',
    luzHalo: 'rgba(255, 160, 90, 0.22)',
    luz: '#FFB347',
    arcilla: '#8A4A2E',
    arcillaHumeda: '#66301C',
    arcillaClara: '#AE6540',
    velo: '#7A3B4A',
    velado: 0.08,
  },
  luna: {
    cieloAlto: '#050A16',
    cieloMedio: '#0B1733',
    cieloBajo: '#1F3A63',
    luzHalo: 'rgba(190, 220, 255, 0.20)',
    luz: '#BEDCFF',
    arcilla: '#5E4738',
    arcillaHumeda: '#3F2E24',
    arcillaClara: '#7C6050',
    velo: '#0B1733',
    velado: 0.05,
  },
  lluvia: {
    cieloAlto: '#060B10',
    cieloMedio: '#0D1720',
    cieloBajo: '#1B2C38',
    luzHalo: 'rgba(200, 225, 235, 0.16)',
    luz: '#CFE3EA',
    // Arcilla mojada: más oscura y más saturada, como se ve de verdad bajo el agua.
    arcilla: '#5E3324',
    arcillaHumeda: '#402014',
    arcillaClara: '#7A452F',
    velo: '#0D1720',
    velado: 0.12,
  },
  niebla: {
    cieloAlto: '#1B2028',
    cieloMedio: '#2E3742',
    cieloBajo: '#4A5560',
    luzHalo: 'rgba(220, 225, 230, 0.20)',
    luz: '#DCE1E6',
    arcilla: '#6B4939',
    arcillaHumeda: '#513528',
    arcillaClara: '#856353',
    velo: '#7C8791',
    velado: 0.42,
  },
} as const satisfies Record<string, Paleta>

/**
 * Canchas comprables. Son paletas con nombre propio, no filtros de color: cada una
 * tiene que sentirse otro lugar. Aplican en modo libre; la cancha del día conserva
 * su ambiente sorteado para que siga siendo el mismo reto para todos.
 */
export const CANCHAS = {
  barrio: {
    cieloAlto: '#070D14',
    cieloMedio: '#0F1A24',
    cieloBajo: '#16283F',
    luzHalo: 'rgba(255, 209, 102, 0.18)',
    luz: '#FFD166',
    arcilla: '#7A4530',
    arcillaHumeda: '#5C3223',
    arcillaClara: '#96583D',
    velo: '#0F1A24',
    velado: 0,
  },
  paramo: {
    cieloAlto: '#0A1620',
    cieloMedio: '#16323F',
    cieloBajo: '#2E5A63',
    luzHalo: 'rgba(180, 230, 235, 0.20)',
    luz: '#B4E6EB',
    arcilla: '#5A4438',
    arcillaHumeda: '#3B2C25',
    arcillaClara: '#7A6050',
    velo: '#8FA5AB',
    velado: 0.3,
  },
  llano: {
    cieloAlto: '#3A1F2E',
    cieloMedio: '#8C3D30',
    cieloBajo: '#E8873C',
    luzHalo: 'rgba(255, 170, 90, 0.24)',
    luz: '#FFC46B',
    arcilla: '#8E4A2A',
    arcillaHumeda: '#6A3018',
    arcillaClara: '#B36B3C',
    velo: '#8C3D30',
    velado: 0.06,
  },
  cafetero: {
    cieloAlto: '#0B1A14',
    cieloMedio: '#183828',
    cieloBajo: '#2F6647',
    luzHalo: 'rgba(220, 245, 200, 0.20)',
    luz: '#D8F0AE',
    arcilla: '#6B4A2E',
    arcillaHumeda: '#452D1B',
    arcillaClara: '#8C6742',
    velo: '#183828',
    velado: 0.05,
  },
  caribe: {
    cieloAlto: '#08202E',
    cieloMedio: '#0F4257',
    cieloBajo: '#2E8FA8',
    luzHalo: 'rgba(255, 235, 180, 0.24)',
    luz: '#FFE9A8',
    arcilla: '#A06A3C',
    arcillaHumeda: '#774823',
    arcillaClara: '#C79263',
    velo: '#0F4257',
    velado: 0.04,
  },
  bogota: {
    cieloAlto: '#05070F',
    cieloMedio: '#0D1226',
    cieloBajo: '#221B3D',
    luzHalo: 'rgba(200, 180, 255, 0.20)',
    luz: '#C8B4FF',
    arcilla: '#5E4636',
    arcillaHumeda: '#3A2A20',
    arcillaClara: '#7D6250',
    velo: '#0D1226',
    velado: 0.08,
  },
} as const satisfies Record<string, Paleta>

/**
 * Tejos comprables. Solo cambian los tres tonos del disco: el brillo del reflejo, el
 * cuerpo y el canto. La silueta no se toca — es información de juego, no decoración.
 */
export type PaletaTejo = { brillo: string; medio: string; oscuro: string }

export const TEJOS = {
  acero: { brillo: '#EEF3F7', medio: '#B9C3CC', oscuro: '#5E6A75' },
  bronce: { brillo: '#F5D9A0', medio: '#C08B3E', oscuro: '#6E4A18' },
  cobre: { brillo: '#F7C9A8', medio: '#C0703E', oscuro: '#6B3618' },
  piedra: { brillo: '#DCD6CB', medio: '#9A9185', oscuro: '#4E4840' },
  oro: { brillo: '#FFF0BC', medio: '#E0B23C', oscuro: '#8A6410' },
  obsidiana: { brillo: '#9FA8C4', medio: '#3B4157', oscuro: '#14161F' },
} as const satisfies Record<string, PaletaTejo>

/**
 * Colores del estallido. El flash queda siempre casi blanco: es el golpe de luz y
 * teñirlo le quita fuerza. Lo que cambia son el anillo, las chispas y el resplandor.
 */
export type PaletaExplosion = { anillo: string; chispa: string; halo: string }

export const EXPLOSIONES = {
  polvora: { anillo: '#FFD166', chispa: '#FFF8E7', halo: 'rgba(255, 209, 102, 0.32)' },
  esmeralda: { anillo: '#4ADE80', chispa: '#EAFFF1', halo: 'rgba(74, 222, 128, 0.32)' },
  zafiro: { anillo: '#60A5FA', chispa: '#EAF3FF', halo: 'rgba(96, 165, 250, 0.32)' },
  fucsia: { anillo: '#F472B6', chispa: '#FFEAF5', halo: 'rgba(244, 114, 182, 0.32)' },
  ceniza: { anillo: '#E2E8F0', chispa: '#FFFFFF', halo: 'rgba(226, 232, 240, 0.28)' },
} as const satisfies Record<string, PaletaExplosion>

export const NOMBRE_AMBIENTE = {
  noche: 'Noche cerrada',
  atardecer: 'Atardecer',
  luna: 'Luna llena',
  lluvia: 'Lluvia',
  niebla: 'Neblina',
} as const
