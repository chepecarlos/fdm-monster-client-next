/**
 * Distinct filament types of a file, in tool order: "PLA;PLA;PETG" -> ["PLA", "PETG"].
 * Some slicers (Snapmaker Orca) end up stored as a list, ["PETG", "PLA"], which gives the same result.
 */
export function uniqueFilamentTypes(filamentType?: string | string[] | null): string[] {
  if (!filamentType) return []
  const types = ([] as unknown[])
    .concat(filamentType)
    .flatMap((type) => String(type ?? '').split(/[;,]/))
    .map((type) => type.trim())
    .filter(Boolean)
  return [...new Set(types)]
}
