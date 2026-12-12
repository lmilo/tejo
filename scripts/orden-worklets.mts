/**
 * El plugin de worklets convierte las declaraciones de función en asignaciones, así que
 * dentro de un archivo se pierde el hoisting: un worklet que llama a otro declarado más
 * abajo lo captura como undefined y revienta SOLO en el dispositivo. En Node los tests
 * pasan igual, porque ahí no hay transformación.
 *
 * Este chequeo es estático a propósito: es la única forma de atraparlo sin un teléfono.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = process.argv[2] ?? 'src'

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return archivos(ruta)
    return /\.tsx?$/.test(nombre) ? [ruta] : []
  })
}

type Declarada = { nombre: string; posicion: number }

let problemas = 0

for (const ruta of archivos(RAIZ)) {
  const fuente = readFileSync(ruta, 'utf8')

  // Funciones del archivo marcadas como worklet, en sus dos formas.
  const worklets: Declarada[] = []

  const declaracion = /(?:export\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\([^)]*\)[^{]*\{\s*\n?\s*'worklet'/g
  for (let m = declaracion.exec(fuente); m; m = declaracion.exec(fuente)) {
    worklets.push({ nombre: m[1], posicion: m.index })
  }

  // `const f = (...) => { 'worklet' }` sufre exactamente el mismo problema, y encima
  // peor: con `const` no hay hoisting ni siquiera de la declaración.
  const flecha =
    /(?:export\s+)?const\s+(\w+)\s*(?::[^=]*?)?=\s*(?:async\s+)?(?:function\s*\w*\s*)?\([^)]*\)[^{=]*(?:=>\s*)?\{\s*\n?\s*'worklet'/g
  for (let m = flecha.exec(fuente); m; m = flecha.exec(fuente)) {
    worklets.push({ nombre: m[1], posicion: m.index })
  }

  worklets.sort((a, b) => a.posicion - b.posicion)
  if (worklets.length === 0) continue

  const porNombre = new Map(worklets.map((w) => [w.nombre, w.posicion]))

  for (const w of worklets) {
    // Cuerpo de la función: desde su declaración hasta la siguiente del archivo.
    const siguiente = worklets
      .map((o) => o.posicion)
      .filter((p) => p > w.posicion)
      .sort((a, b) => a - b)[0]
    const cuerpo = fuente.slice(w.posicion, siguiente ?? fuente.length)

    const llamadas = /\b(\w+)\s*\(/g
    for (let m = llamadas.exec(cuerpo); m; m = llamadas.exec(cuerpo)) {
      const llamado = m[1]
      if (llamado === w.nombre) continue
      const destino = porNombre.get(llamado)
      if (destino !== undefined && destino > w.posicion) {
        console.error(
          `  FALLA  ${ruta}: el worklet '${w.nombre}' llama a '${llamado}', declarado más abajo`,
        )
        problemas++
      }
    }
  }
}

if (problemas === 0) {
  console.log('\nOrden de worklets correcto en todos los archivos\n')
} else {
  console.error(`\n${problemas} worklet(s) fuera de orden — mové las dependencias arriba\n`)
}
process.exit(problemas > 0 ? 1 : 0)
