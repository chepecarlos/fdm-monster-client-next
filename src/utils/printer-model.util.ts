// Compare the model set on a printer with the slicer's printerModel of a file.
// "COREONE", "Prusa CORE One" and "Core One" are the same machine; "COREONEMMU3" is another one.
export function normalizePrinterModel(model?: string | null): string {
  return (model ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^(original)?prusa/, '')
}

export type ModelMatch = 'match' | 'mismatch' | 'unknown'

export function matchPrinterModel(printerModel?: string | null, fileModel?: string | null): ModelMatch {
  const printer = normalizePrinterModel(printerModel)
  const file = normalizePrinterModel(fileModel)
  if (!printer || !file) return 'unknown'
  return printer === file ? 'match' : 'mismatch'
}
