import { ImageFormat, drawAsImage } from '@shopify/react-native-skia'
import type { ReactElement } from 'react'

/**
 * Convierte la tarjeta en un PNG y abre el selector de compartir.
 *
 * `expo-sharing` y `expo-file-system` son módulos nativos: en un development build
 * que no los tenga compilados, importarlos arriba del archivo revienta la pantalla
 * entera. Por eso se cargan a mano y tarde, igual que el audio, y si no están la
 * función devuelve false para que quien llama caiga al compartir de texto.
 */

type ModuloArchivos = {
  cacheDirectory: string | null
  writeAsStringAsync: (uri: string, contenido: string, opciones: { encoding: string }) => Promise<void>
}

type ModuloCompartir = {
  isAvailableAsync: () => Promise<boolean>
  shareAsync: (uri: string, opciones?: Record<string, string>) => Promise<void>
}

let archivos: ModuloArchivos | null | undefined
let compartir: ModuloCompartir | null | undefined

function cargar(): { archivos: ModuloArchivos; compartir: ModuloCompartir } | null {
  if (archivos === undefined) {
    try {
      archivos = require('expo-file-system/legacy') as ModuloArchivos
    } catch {
      archivos = null
    }
  }
  if (compartir === undefined) {
    try {
      compartir = require('expo-sharing') as ModuloCompartir
    } catch {
      compartir = null
    }
  }
  return archivos && compartir ? { archivos, compartir } : null
}

/**
 * Cada paso avisa si falla. Un catch mudo acá deja el síntoma "sigue saliendo texto"
 * sin ninguna pista de por qué, y las causas posibles son cuatro y muy distintas:
 * módulo ausente del build, fuentes sin cargar, render fallido o escritura fallida.
 */
export async function compartirComoImagen(
  tarjeta: ReactElement,
  ancho: number,
  alto: number,
  nombre: string,
): Promise<boolean> {
  const modulos = cargar()
  if (!modulos) {
    console.warn('[tejo/share] faltan expo-sharing o expo-file-system en este build')
    return false
  }
  if (!modulos.archivos.cacheDirectory) {
    console.warn('[tejo/share] sin directorio de caché disponible')
    return false
  }

  try {
    if (!(await modulos.compartir.isAvailableAsync())) {
      console.warn('[tejo/share] el sistema no ofrece compartir archivos')
      return false
    }
  } catch (e) {
    console.warn('[tejo/share] isAvailableAsync falló', e)
    return false
  }

  let base64: string
  try {
    const imagen = await drawAsImage(tarjeta, { width: ancho, height: alto })
    if (!imagen) {
      console.warn('[tejo/share] drawAsImage devolvió null')
      return false
    }
    base64 = imagen.encodeToBase64(ImageFormat.PNG, 100)
    if (!base64) {
      console.warn('[tejo/share] la imagen quedó vacía al codificar')
      return false
    }
  } catch (e) {
    console.warn('[tejo/share] no se pudo dibujar la tarjeta', e)
    return false
  }

  const uri = `${modulos.archivos.cacheDirectory}${nombre}.png`
  try {
    await modulos.archivos.writeAsStringAsync(uri, base64, { encoding: 'base64' })
  } catch (e) {
    console.warn('[tejo/share] no se pudo escribir el archivo', uri, e)
    return false
  }

  try {
    await modulos.compartir.shareAsync(uri, {
      mimeType: 'image/png',
      dialogTitle: 'Compartir tu ronda',
    })
    return true
  } catch (e) {
    console.warn('[tejo/share] el selector de compartir falló', e)
    return false
  }
}
