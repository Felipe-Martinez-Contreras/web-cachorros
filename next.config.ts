import type { NextConfig } from 'next'
import { isSectionHidden } from './src/config/secciones'
import { CSP_HEADER, publicCsp } from './src/lib/csp'

const nextConfig: NextConfig = {
  output: 'standalone',
  cacheComponents: true,
  poweredByHeader: false,
  // Sin optimizador de imágenes en runtime (especificación 2.7): las variantes se generan al subir.
  images: { unoptimized: true },
  serverExternalPackages: ['pino', 'postgres', 'sharp'],
  // Las tarjetas para redes leen sus fuentes TTF y los fondos del afiche en runtime (trampa 8): deben llegar al
  // output standalone.
  outputFileTracingIncludes: {
    '/api/share/**': ['./src/assets/fonts/og/*.ttf', './src/assets/cards/*.jpg'],
  },
  // CSP del sitio público (9.3), obligatoria, fija y compatible con la caché. El panel lleva la suya, con nonce, desde
  // proxy.ts: por eso se excluye aquí. /media (los PDF llevan su propia CSP `sandbox`) y /api (JSON, imágenes y
  // archivos, no páginas) tampoco la llevan.
  // Secciones fusionadas (simplificación del sitio): 301, como pide la especificación para las URL que
  // cambian. `permanent` daría 308. El código de esas páginas vive ahora en /galeria y /socios. Con socios
  // oculta (`src/config/secciones.ts`), /apoya-al-club no redirige a un 404: responde 404 directamente.
  async redirects() {
    return [
      { source: '/videos', destination: '/galeria?vista=videos', statusCode: 301 },
      ...(isSectionHidden('socios')
        ? []
        : [{ source: '/apoya-al-club', destination: '/socios', statusCode: 301 as const }]),
    ]
  },
  async headers() {
    return [
      {
        source: '/((?!admin|media/|api/).*)',
        headers: [{ key: CSP_HEADER, value: publicCsp({ dev: process.env.NODE_ENV === 'development' }) }],
      },
    ]
  },
  experimental: {
    // El CSS (≈ 9 KB comprimido) viaja dentro del HTML: se ahorra una petición que bloqueaba el primer
    // pintado ≈ 0,7 s en una red 4G lenta (medido en la Fase 1; ver docs/fases/fase-1.md).
    inlineCss: true,
  },
}

export default nextConfig
