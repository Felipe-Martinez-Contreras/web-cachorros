'use client' // Cliente: cierra las hojas y menús emergentes cuando cambia la ruta (navegar no cierra un popover).

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

/** Cierra los `popover` con estos `id` al cambiar de ruta: el sitio y el panel conservan su marco al navegar. */
export function ClosePopoversOnNavigate({ ids }: { ids: string[] }) {
  const pathname = usePathname()
  const shown = useRef(pathname)
  const key = ids.join(' ')
  useEffect(() => {
    // Solo al cambiar de ruta, no al montar: el popover es nativo y se puede abrir antes de que React tome el
    // control (el HTML llega completo); cerrarlo al hidratar perdía ese toque.
    if (shown.current === pathname) return
    shown.current = pathname
    for (const id of key.split(' ')) {
      const popover = document.getElementById(id)
      if (popover?.matches(':popover-open')) popover.hidePopover()
    }
  }, [pathname, key])
  return null
}
