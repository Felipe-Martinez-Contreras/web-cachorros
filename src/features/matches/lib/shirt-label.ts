/** Ordinales de las series adultas («Segunda» → «2ª»). */
const ORDINALS: Record<string, string> = {
  primera: '1ª',
  segunda: '2ª',
  tercera: '3ª',
  cuarta: '4ª',
}

/**
 * Lo que va sobre la camiseta naranja de «Nuestras series» (docs/diseno/maqueta-portada): el número de la
 * serie («Senior 35» → «35», «Sub 17» → «17»), su ordinal («Tercera» → «3ª») o, si no tiene, una sigla de tres
 * letras («Juvenil» → «JUV»). La serie de honor va con la camiseta lisa, como en la maqueta.
 */
export function seriesShirtLabel(name: string): string {
  const number = name.match(/\d+/)
  if (number) return number[0]
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean)
  for (const word of words) {
    const ordinal = ORDINALS[word]
    if (ordinal) return ordinal
  }
  if (words.includes('honor')) return ''
  return (words[0] ?? '').slice(0, 3).toUpperCase()
}
