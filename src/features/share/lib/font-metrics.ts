// Anchos reales de los glifos de una fuente TTF (tablas `cmap`, `hmtx`, `hhea` y `head`), sin dependencias:
// con esto un texto de una tarjeta se mide igual que lo dibuja Satori y se elige el tamaño mayor que cabe en
// su zona (`fitText`). No lee el *kerning* (casi siempre negativo): la medida queda un poco holgada, del lado
// seguro.

export type FontMetrics = {
  unitsPerEm: number
  /** Avance de un carácter en unidades de la fuente (el del glifo `.notdef` si la fuente no lo tiene). */
  advance: (codePoint: number) => number
}

type Tables = Map<string, { offset: number; length: number }>

function readTables(view: DataView): Tables {
  const count = view.getUint16(4)
  const tables: Tables = new Map()
  for (let index = 0; index < count; index++) {
    const record = 12 + index * 16
    const tag = String.fromCharCode(
      view.getUint8(record),
      view.getUint8(record + 1),
      view.getUint8(record + 2),
      view.getUint8(record + 3),
    )
    tables.set(tag, { offset: view.getUint32(record + 8), length: view.getUint32(record + 12) })
  }
  return tables
}

function table(tables: Tables, tag: string): number {
  const found = tables.get(tag)
  if (!found) throw new Error(`La fuente no tiene la tabla «${tag}»`)
  return found.offset
}

/** Glifo de un carácter según una subtabla `cmap` de formato 4 (BMP) o 12 (Unicode completo). */
function cmapLookup(view: DataView, subtable: number): (codePoint: number) => number {
  const format = view.getUint16(subtable)
  if (format === 12) {
    const groups = view.getUint32(subtable + 12)
    return (codePoint) => {
      for (let index = 0; index < groups; index++) {
        const group = subtable + 16 + index * 12
        const start = view.getUint32(group)
        const end = view.getUint32(group + 4)
        if (codePoint >= start && codePoint <= end) return view.getUint32(group + 8) + codePoint - start
      }
      return 0
    }
  }
  if (format !== 4) throw new Error(`Formato de cmap no soportado: ${format}`)
  const segments = view.getUint16(subtable + 6) / 2
  const endCodes = subtable + 14
  const startCodes = endCodes + segments * 2 + 2
  const deltas = startCodes + segments * 2
  const rangeOffsets = deltas + segments * 2
  return (codePoint) => {
    if (codePoint > 0xffff) return 0
    for (let index = 0; index < segments; index++) {
      if (view.getUint16(endCodes + index * 2) < codePoint) continue
      const start = view.getUint16(startCodes + index * 2)
      if (start > codePoint) return 0
      const delta = view.getInt16(deltas + index * 2)
      const rangeAt = rangeOffsets + index * 2
      const rangeOffset = view.getUint16(rangeAt)
      if (rangeOffset === 0) return (codePoint + delta) & 0xffff
      const glyph = view.getUint16(rangeAt + rangeOffset + 2 * (codePoint - start))
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff
    }
    return 0
  }
}

/** Métricas horizontales de una fuente TrueType u OpenType (con contornos TrueType o CFF). */
export function readFontMetrics(bytes: Uint8Array): FontMetrics {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tables = readTables(view)
  const unitsPerEm = view.getUint16(table(tables, 'head') + 18)
  const longMetrics = view.getUint16(table(tables, 'hhea') + 34)
  const hmtx = table(tables, 'hmtx')
  const cmap = table(tables, 'cmap')
  const subtables = view.getUint16(cmap + 2)
  let best: { score: number; offset: number } | null = null
  for (let index = 0; index < subtables; index++) {
    const record = cmap + 4 + index * 8
    const platform = view.getUint16(record)
    const encoding = view.getUint16(record + 2)
    const offset = cmap + view.getUint32(record + 4)
    const format = view.getUint16(offset)
    // Unicode completo primero; después el BMP de Windows o de Unicode.
    const score =
      format === 12 && (platform === 3 || platform === 0)
        ? 3
        : format === 4 && platform === 3 && encoding === 1
          ? 2
          : format === 4 && platform === 0
            ? 1
            : 0
    if (score > 0 && (!best || score > best.score)) best = { score, offset }
  }
  if (!best) throw new Error('La fuente no tiene un cmap Unicode')
  const glyphOf = cmapLookup(view, best.offset)
  const advanceOf = (glyph: number) => view.getUint16(hmtx + Math.min(glyph, longMetrics - 1) * 4)
  const cache = new Map<number, number>()
  return {
    unitsPerEm,
    advance(codePoint) {
      let width = cache.get(codePoint)
      if (width === undefined) {
        width = advanceOf(glyphOf(codePoint))
        cache.set(codePoint, width)
      }
      return width
    },
  }
}

/** Ancho de un texto en em, con `letterSpacing` (em) entre cada par de caracteres, como lo aplica Satori. */
export function textWidthEm(text: string, metrics: FontMetrics, letterSpacing = 0): number {
  let units = 0
  let count = 0
  for (const char of text) {
    units += metrics.advance(char.codePointAt(0) ?? 32)
    count++
  }
  return units / metrics.unitsPerEm + letterSpacing * Math.max(0, count - 1)
}

export type FitOptions = {
  /** Caja disponible, en px. */
  width: number
  height: number
  /** Líneas permitidas (se parte solo en los espacios). */
  maxLines?: number
  /** Alto de línea, en múltiplos del tamaño de letra. */
  lineHeight?: number
  /** Tamaño máximo (por defecto, el que llena el alto con una línea). */
  maxSize?: number
  /** Tamaño mínimo: si ni así cabe, se devuelve con `fits: false`. */
  minSize: number
  /** Espaciado entre letras, en em. */
  letterSpacing?: number
}

export type FitResult = { size: number; lines: string[]; fits: boolean }

/** Reparte las palabras en líneas de hasta `maxWidth` em (codicioso); una palabra más larga queda sola. */
function wrap(words: readonly string[], maxWidth: number, metrics: FontMetrics, spacing: number): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && textWidthEm(candidate, metrics, spacing) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

/**
 * El tamaño de letra mayor con el que `text` cabe entero en la caja (ancho y alto, en `maxLines` líneas
 * como máximo), y cómo se reparte en líneas. Prefiere menos líneas a igual tamaño. Las líneas se dibujan
 * tal cual (una `div` por línea): así Satori no vuelve a partirlas distinto.
 */
export function fitText(text: string, metrics: FontMetrics, options: FitOptions): FitResult {
  const { width, height, maxLines = 1, lineHeight = 1, minSize, letterSpacing = 0 } = options
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (words.length === 0) return { size: minSize, lines: [], fits: true }
  const top = Math.min(options.maxSize ?? Number.POSITIVE_INFINITY, height / lineHeight)
  for (let size = top; size >= minSize; size *= 0.97) {
    const lines = wrap(words, width / size, metrics, letterSpacing)
    const widest = Math.max(...lines.map((line) => textWidthEm(line, metrics, letterSpacing)))
    if (lines.length <= maxLines && widest * size <= width && lines.length * size * lineHeight <= height)
      return { size: Math.floor(size), lines, fits: true }
  }
  const lines = wrap(words, width / minSize, metrics, letterSpacing)
  return { size: minSize, lines: lines.slice(0, maxLines), fits: false }
}
