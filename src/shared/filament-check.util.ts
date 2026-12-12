import type { FilamentMappingDto, FilamentSlot, LoadedFilament } from '@/backend/print-queue.service'
import type { FilamentSettings } from '@/models/settings/settings.model'

/** Colors closer than this ("redmean" distance) are treated as the same filament color */
export const SAME_COLOR_DISTANCE = 150

export const defaultFilamentSettings: FilamentSettings = {
  reviewMode: 'always',
  colorTolerance: SAME_COLOR_DISTANCE,
  extraGrams: 0,
  checkMaterial: true,
  blockOnWarnings: false
}

/** Start options of the Snapmaker U1 when the filament dialog is not shown */
export const defaultStartFlags = { bedLevel: true, flowCalibrate: true, timelapse: false }

export type FilamentCheckOptions = Pick<FilamentSettings, 'colorTolerance' | 'extraGrams' | 'checkMaterial'>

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
  | { key: 'noFilament' }
  | { key: 'typeMismatch'; expected: string; loaded: string }
  | { key: 'colorMismatch' }
  | { key: 'notEnough'; needed: string; remaining: string }
  | { key: 'sharedHead'; list: string }

/**
 * Warnings for a filament of the file against the spool selected in the same tool (OctoPrint + Spoolman).
 * Unknown values (no color, no remaining weight) never warn.
 */
export function checkFilament(
  slot: FilamentSlot,
  tool: LoadedFilament | undefined,
  options: FilamentCheckOptions = defaultFilamentSettings
): FilamentCheckWarning[] {
  if (!tool?.loaded) return [{ key: 'noSpool' }]

  const warnings: FilamentCheckWarning[] = []
  if (options.checkMaterial && slot.type && tool.type && !sameMaterial(slot.type, tool.type)) {
    warnings.push({ key: 'typeMismatch', expected: slot.type, loaded: tool.type })
  }
  if (colorDistance(slot.color, tool.color) > options.colorTolerance) {
    warnings.push({ key: 'colorMismatch' })
  }
  const remaining = tool.remainingGrams
  if (slot.grams && remaining !== null && remaining !== undefined && remaining < slot.grams + options.extraGrams) {
    warnings.push({ key: 'notEnough', needed: slot.grams.toFixed(1), remaining: remaining.toFixed(1) })
  }
  return warnings
}

export type SupportedFilamentMapping = Extract<FilamentMappingDto, { supported: true }>

export interface FilamentCheckRow {
  slot: FilamentSlot
  /** The spool of the same tool (check) or the selected tool head (remap) */
  tool: LoadedFilament | undefined
  warnings: FilamentCheckWarning[]
}

/** The tool head suggested by the server for every filament of the file (U1) */
export function suggestedHeads(mapping: SupportedFilamentMapping): Record<number, number | null> {
  return Object.fromEntries(mapping.suggested.map((entry) => [entry.tool, entry.head]))
}

/**
 * The warnings of every filament of the file: against the spool of the same tool (check) or against the chosen
 * tool head (remap).
 */
export function filamentCheckRows(
  mapping: SupportedFilamentMapping,
  selectedHeads: Record<number, number | null | undefined>,
  options: FilamentCheckOptions = defaultFilamentSettings
): FilamentCheckRow[] {
  if (mapping.mode === 'check') {
    return mapping.required.map((slot) => {
      const tool = mapping.loaded.find((t) => t.head === slot.tool)
      return { slot, tool, warnings: checkFilament(slot, tool, options) }
    })
  }

  return mapping.required.map((slot) => {
    const headIndex = selectedHeads[slot.tool]
    const head = mapping.loaded.find((h) => h.head === headIndex)
    const warnings: FilamentCheckWarning[] = []
    if (headIndex === null || headIndex === undefined) {
      warnings.push({ key: 'noFilament' })
    } else if (head) {
      if (options.checkMaterial && slot.type && head.type && !sameMaterial(slot.type, head.type)) {
        warnings.push({ key: 'typeMismatch', expected: slot.type, loaded: head.type })
      }
      if (colorDistance(slot.color, head.color) > options.colorTolerance) {
        warnings.push({ key: 'colorMismatch' })
      }
    }
    const sharedWith = mapping.required.filter(
      (other) =>
        other.tool !== slot.tool &&
        headIndex !== null &&
        headIndex !== undefined &&
        selectedHeads[other.tool] === headIndex
    )
    if (sharedWith.length) {
      warnings.push({ key: 'sharedHead', list: sharedWith.map((o) => o.tool + 1).join(', ') })
    }
    return { slot, tool: head, warnings }
  })
}

/** Whether every filament of the file has a tool head (always true when only checking) */
export function allHeadsChosen(
  mapping: SupportedFilamentMapping,
  selectedHeads: Record<number, number | null | undefined>
) {
  return (
    mapping.mode === 'check' ||
    mapping.required.every((slot) => selectedHeads[slot.tool] !== null && selectedHeads[slot.tool] !== undefined)
  )
}

/**
 * Whether the filament dialog has to be shown before printing, following the filament settings. A tool head that
 * could not be chosen automatically, or warnings that block printing, always show it.
 */
export function needsFilamentReview(rows: FilamentCheckRow[], headsChosen: boolean, settings: FilamentSettings) {
  if (!headsChosen || settings.reviewMode === 'always') return true
  const hasWarnings = rows.some((row) => row.warnings.length)
  if (!hasWarnings) return false
  return settings.reviewMode === 'warnings' || settings.blockOnWarnings
}

export interface ReplenishRisk {
  /** Filament of the file (0-based) */
  tool: number
  /** The chosen tool head (0-based) */
  head: number
  /** Other loaded tool heads (0-based) of the same type but another color the printer may continue with */
  others: number[]
}

/**
 * Snapmaker U1 with auto replenish ignoring the color: when a chosen tool head runs out the firmware continues
 * with another loaded head of the same filament type, whatever its color. Lists the filaments where that would
 * change the color.
 */
export function replenishRisks(
  mapping: SupportedFilamentMapping,
  selectedHeads: Record<number, number | null | undefined>,
  colorTolerance = SAME_COLOR_DISTANCE
): ReplenishRisk[] {
  const replenish = mapping.autoReplenish
  if (mapping.mode === 'check' || !replenish?.enabled || !replenish.ignoreColor) return []

  const risks: ReplenishRisk[] = []
  for (const slot of mapping.required) {
    const headIndex = selectedHeads[slot.tool]
    const head = mapping.loaded.find((h) => h.head === headIndex)
    const type = head?.type?.toUpperCase()
    if (!head?.loaded || !type) continue
    // The firmware compares the filament type as it is reported, not the color
    const others = mapping.loaded
      .filter(
        (other) =>
          other.loaded &&
          other.head !== head.head &&
          other.type?.toUpperCase() === type &&
          colorDistance(other.color, head.color) > colorTolerance
      )
      .map((other) => other.head)
    if (others.length) risks.push({ tool: slot.tool, head: head.head, others })
  }
  return risks
}
