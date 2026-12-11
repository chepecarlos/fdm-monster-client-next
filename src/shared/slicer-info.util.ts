export interface SlicerInfo {
  /** Display name, e.g. "PrusaSlicer", "Snapmaker Orca" */
  name: string
  version: string | null
  /** Vuetify color for the chip */
  color: string
}

const SLICERS: Array<{ match: RegExp; name: string; color: string }> = [
  { match: /snapmaker/i, name: 'Snapmaker Orca', color: 'blue' },
  { match: /bambu\s*studio|bambustudio/i, name: 'Bambu Studio', color: 'green' },
  { match: /orca/i, name: 'OrcaSlicer', color: 'teal' },
  { match: /superslicer/i, name: 'SuperSlicer', color: 'purple' },
  { match: /prusaslicer|prusa\s*slicer/i, name: 'PrusaSlicer', color: 'orange' },
  { match: /cura/i, name: 'Cura', color: 'indigo' },
  { match: /simplify3d/i, name: 'Simplify3D', color: 'brown' }
]

/**
 * Slicer that generated a file, from the analysis metadata ("slicerVersion" is e.g. "Snapmaker Orca 2.4.1";
 * older analyses only kept the first word, "Snapmaker").
 */
export function getSlicerInfo(metadata: Record<string, any> | null | undefined): SlicerInfo | null {
  const text = String(metadata?.slicerVersion || metadata?.generatedBy || metadata?.producer || '').trim()
  if (!text) return null

  const version = text.match(/\d+(?:\.\d+)+/)?.[0] ?? null
  const known = SLICERS.find((slicer) => slicer.match.test(text))
  if (known) return { name: known.name, version, color: known.color }

  const name = text.replace(/[_]+/g, ' ').replace(/\s*v?\d+(?:\.\d+)+.*$/, '').trim() || text
  return { name, version, color: 'grey' }
}
