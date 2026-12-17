// Lowercase without accents, so "maomao" finds "Maomão" and "bodega" finds "Bódega"
export const normalizeSearch = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Printers whose name or type name contains the query (case and accents ignored). An empty query keeps them all.
 */
export function filterPrinters<T extends { name: string }>(
  printers: T[],
  query: string | null | undefined,
  typeName: (printer: T) => string = () => ''
): T[] {
  const words = normalizeSearch(query ?? '').split(/\s+/).filter(Boolean)
  if (!words.length) return printers
  return printers.filter((printer) => {
    const text = normalizeSearch(`${printer.name} ${typeName(printer)}`)
    return words.every((word) => text.includes(word))
  })
}
