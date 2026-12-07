import 'server-only'
import { proxySql } from '@/db/proxy-client'

/**
 * Páginas de Historia que solo existen con contenido: sin registros responden 404 real desde `proxy.ts`
 * (igual que las secciones ocultas) y vuelven solas al cargar el primero en el panel. Es la misma regla con
 * que `/historia` las enlaza y el sitemap las lista: que la tabla tenga al menos un registro.
 */
export const CONTENT_PAGES = {
  '/historia/salon-de-la-fama': 'hall_of_fame',
  '/historia/camisetas': 'historic_kits',
} as const

export type ContentPage = keyof typeof CONTENT_PAGES

export function isContentPage(pathname: string): pathname is ContentPage {
  return Object.hasOwn(CONTENT_PAGES, pathname)
}

/** Si la página tiene algo que mostrar. Una sola consulta por la tabla de la página. */
export async function contentPageHasContent(pathname: ContentPage): Promise<boolean> {
  const table = CONTENT_PAGES[pathname]
  const rows = await proxySql<{ found: boolean }[]>`select exists (select 1 from ${proxySql(table)}) as found`
  return rows[0]?.found ?? false
}
