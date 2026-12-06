// `node scripts/run.mjs afiche-fondos`: prepara los fondos fijos del afiche P4 «Próximo partido» desde los
// originales de `docs/diseno/plantillas/` (que no entran a la imagen Docker) y los deja en
// `src/assets/cards/` (se commitean): escalados al tamaño exacto de cada formato con un acercamiento de 1,02
// centrado (plan de jornadas, §5.1) y en JPEG de calidad 90. Vuelve a correrlo si cambia un fondo, y sube la
// revisión `afiche` en `DESIGN_REVISION` (`src/features/share/lib/cards.ts`).
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { SHARE_FORMATS } from '@/features/share/lib/cards'

const SOURCES = {
  vertical: 'p4-afiche_4x5_v1.png',
  historia: 'p4-afiche_9x16_v1.png',
} as const

const ZOOM = 1.02

async function main() {
  const outDir = path.resolve('src', 'assets', 'cards')
  await mkdir(outDir, { recursive: true })
  for (const [format, file] of Object.entries(SOURCES) as [keyof typeof SOURCES, string][]) {
    const { width, height } = SHARE_FORMATS[format]
    const zoomed = { width: Math.round(width * ZOOM), height: Math.round(height * ZOOM) }
    const scaled = await sharp(path.resolve('docs', 'diseno', 'plantillas', file))
      .resize({ ...zoomed, fit: 'cover', kernel: 'lanczos3' })
      .toBuffer()
    const target = path.join(outDir, `p4-afiche-${format}.jpg`)
    const info = await sharp(scaled)
      .extract({
        left: Math.floor((zoomed.width - width) / 2),
        top: Math.floor((zoomed.height - height) / 2),
        width,
        height,
      })
      .flatten({ background: '#0b0b0c' })
      .jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toFile(target)
    console.log(`${format}: ${info.width}×${info.height}, ${Math.round(info.size / 1024)} KB → ${target}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
