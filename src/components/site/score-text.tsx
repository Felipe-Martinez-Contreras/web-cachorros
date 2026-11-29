import { splitScores } from '@/lib/format'

/** Titular con sus marcadores («1-0») sin cortar entre dos líneas. */
export function ScoreText({ text }: { text: string }) {
  return splitScores(text).map((part, index) =>
    part.score ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: los trozos salen siempre en el mismo orden del texto.
      <span key={index} className="whitespace-nowrap">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  )
}
