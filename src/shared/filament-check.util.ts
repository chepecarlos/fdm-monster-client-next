import type { FilamentSlot, LoadedFilament } from '@/backend/print-queue.service'

/** Colors closer than this ("redmean" distance) are treated as the same filament color */
export const SAME_COLOR_DISTANCE = 150

function rgb(color: string): [number, number, number] {
  const hex = color.replace('#', '')
  return [0, 2, 4].map((i) => Number.parseInt(hex.substring(i, i + 2), 16)) as [number, number, number]
}

export function colorDistance(a: string | null, b: string | null): number {
  if (!a || !b) return 0
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const rMean = (r1 + r2) / 2
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return Math.sqrt((2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db)
}

const tokens = (material: string) => material.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean)

/**
 * Spoolman materials are often more specific than the slicer type ("Hyper PLA Plus", "PLA PLUS" for "PLA"):
 * the same material when every word of the slicer type is in the spool material, or the other way round.
 */
export function sameMaterial(fileType: string, spoolMaterial: string): boolean {
  const file = tokens(fileType)
  const spool = tokens(spoolMaterial)
  return file.every((t) => spool.includes(t)) || spool.every((t) => file.includes(t))
}

export type FilamentCheckWarning =
  | { key: 'noSpool' }
  | { key: 'typeMismatch'; expected: string; loaded: string }
  | { key: 'colorMismatch' }
  | { key: 'notEnough'; needed: string; remaining: string }

/**
 * Warnings for a filament of the file against the spool selected in the same tool (OctoPrint + Spoolman).
 * Unknown values (no color, no remaining weight) never warn.
 */
export function checkFilament(slot: FilamentSlot, tool: LoadedFilament | undefined): FilamentCheckWarning[] {
  if (!tool?.loaded) return [{ key: 'noSpool' }]

  const warnings: FilamentCheckWarning[] = []
  if (slot.type && tool.type && !sameMaterial(slot.type, tool.type)) {
    warnings.push({ key: 'typeMismatch', expected: slot.type, loaded: tool.type })
  }
  if (colorDistance(slot.color, tool.color) > SAME_COLOR_DISTANCE) {
    warnings.push({ key: 'colorMismatch' })
  }
  const remaining = tool.remainingGrams
  if (slot.grams && remaining !== null && remaining !== undefined && remaining < slot.grams) {
    warnings.push({ key: 'notEnough', needed: slot.grams.toFixed(1), remaining: remaining.toFixed(1) })
  }
  return warnings
}
