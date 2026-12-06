import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { type FontMetrics, readFontMetrics } from './lib/font-metrics'

// Fuentes TTF de las tarjetas (OFL, con su licencia en la misma carpeta). Llegan al standalone por
// `outputFileTracingIncludes` (`next.config.ts`).

export const FONT_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'src', 'assets', 'fonts', 'og')

const metrics = new Map<string, Promise<FontMetrics>>()

/** Métricas de una fuente de la carpeta (se leen una vez por proceso). */
export function fontMetrics(file: string): Promise<FontMetrics> {
  let found = metrics.get(file)
  if (!found) {
    found = readFile(path.join(/* turbopackIgnore: true */ FONT_DIR, file)).then(readFontMetrics)
    // Si falla, el próximo intento vuelve a leerla.
    found.catch(() => metrics.delete(file))
    metrics.set(file, found)
  }
  return found
}
