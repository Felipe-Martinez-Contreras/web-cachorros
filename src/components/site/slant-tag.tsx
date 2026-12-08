import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/**
 * Etiqueta inclinada naranja (paralelogramo, `tag-slant` en globals.css): la categoría de una noticia o la
 * serie de un partido, como en la portada de bvb.de.
 */
export function SlantTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('tag-slant', className)}>{children}</span>
}
