import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import { getSlicerInfo } from '@/shared/slicer-info.util'

/** Filters of File Storage; every list is "any of" and the lists are combined ("and") */
export interface FileFilters {
  slicer: string[]
  material: string[]
  model: string[]
  plates: PlatesFilter[]
}

export type PlatesFilter = 'single' | 'multiple'
export const FILE_FILTER_KEYS = ['slicer', 'material', 'model', 'plates'] as const
export type FileFilterKey = (typeof FILE_FILTER_KEYS)[number]

export const emptyFileFilters = (): FileFilters => ({ slicer: [], material: [], model: [], plates: [] })

interface FileWithMetadata {
  metadata?: Record<string, any> | null
}

/** The values of a file for every filter */
export function fileFacets(file: FileWithMetadata): Record<FileFilterKey, string[]> {
  const metadata = file.metadata ?? {}
  const slicer = getSlicerInfo(metadata)?.name
  const types = ([] as unknown[]).concat(metadata.filamentType ?? [])
  const materials = [
    ...new Set(
      types
        .flatMap((type) => String(type ?? '').split(';'))
        .map((type) => type.trim().toUpperCase())
        .filter(Boolean)
    )
  ]
  const model = String(metadata.printerModel ?? '').trim()
  const plates = Number(metadata.totalPlates ?? 1) > 1 ? 'multiple' : 'single'
  return {
    slicer: slicer ? [slicer] : [],
    material: materials,
    model: model ? [model] : [],
    plates: [plates]
  }
}

export function hasFileFilters(filters: FileFilters) {
  return FILE_FILTER_KEYS.some((key) => filters[key].length > 0)
}

export function matchesFileFilters(file: FileWithMetadata, filters: FileFilters) {
  const facets = fileFacets(file)
  return FILE_FILTER_KEYS.every(
    (key) => !filters[key].length || facets[key].some((value) => (filters[key] as string[]).includes(value))
  )
}

export interface FileFilterOption {
  value: string
  count: number
}

/** The values found in the files for every filter, with how many files have them, most used first */
export function fileFilterOptions(files: FileWithMetadata[]): Record<FileFilterKey, FileFilterOption[]> {
  const counts = Object.fromEntries(FILE_FILTER_KEYS.map((key) => [key, new Map<string, number>()])) as Record<
    FileFilterKey,
    Map<string, number>
  >
  for (const file of files) {
    const facets = fileFacets(file)
    for (const key of FILE_FILTER_KEYS) {
      for (const value of facets[key]) counts[key].set(value, (counts[key].get(value) ?? 0) + 1)
    }
  }
  return Object.fromEntries(
    FILE_FILTER_KEYS.map((key) => [
      key,
      [...counts[key].entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    ])
  ) as Record<FileFilterKey, FileFilterOption[]>
}

/** Filters from the address (?slicer=PrusaSlicer&material=PLA&material=PETG) */
export function fileFiltersFromQuery(query: LocationQuery): FileFilters {
  const filters = emptyFileFilters()
  for (const key of FILE_FILTER_KEYS) {
    const raw = ([] as unknown[]).concat(query[key] ?? [])
    const values = raw.filter((value): value is string => typeof value === 'string' && value.length > 0)
    filters[key] = (key === 'plates' ? values.filter((v) => v === 'single' || v === 'multiple') : values) as any
  }
  return filters
}

/** The address with the filters, keeping its other parameters */
export function fileFiltersToQuery(query: LocationQuery, filters: FileFilters): LocationQueryRaw {
  const next: LocationQueryRaw = { ...query }
  for (const key of FILE_FILTER_KEYS) {
    if (filters[key].length) next[key] = [...filters[key]]
    else delete next[key]
  }
  return next
}

/** Total grams of a file (sum of every filament for multi-material files) */
export function fileTotalGrams(file: FileWithMetadata): number | null {
  const metadata = file.metadata ?? {}
  if (typeof metadata.totalFilamentUsedGrams === 'number') return metadata.totalFilamentUsedGrams
  const grams = metadata.filamentUsedGrams
  if (Array.isArray(grams)) return grams.reduce((sum: number, g) => sum + (Number(g) || 0), 0)
  return typeof grams === 'number' ? grams : null
}

export const FILE_SORTS = ['created', 'name', 'time', 'grams', 'model', 'plates'] as const
export type FileSort = (typeof FILE_SORTS)[number]
export const isFileSort = (value: unknown): value is FileSort => FILE_SORTS.includes(value as FileSort)

interface SortableFile extends FileWithMetadata {
  fileName: string
  createdAt: string | Date
}

/**
 * Files sorted for File Storage: newest first, by name, or the longest / heaviest / most plates first; files without
 * the value go last. Model sorts alphabetically.
 */
export function sortFiles<T extends SortableFile>(files: T[], sort: FileSort): T[] {
  const name = (f: T) => String(f.metadata?._originalFileName || f.fileName)
  const newest = (a: T, b: T) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  const desc = (value: (f: T) => number | null | undefined) => (a: T, b: T) =>
    (value(b) ?? -1) - (value(a) ?? -1) || newest(a, b)
  const compare: Record<FileSort, (a: T, b: T) => number> = {
    created: newest,
    name: (a, b) => name(a).localeCompare(name(b), undefined, { numeric: true, sensitivity: 'base' }),
    time: desc((f) => f.metadata?.gcodePrintTimeSeconds),
    grams: desc((f) => fileTotalGrams(f)),
    plates: desc((f) => Number(f.metadata?.totalPlates ?? 1)),
    model: (a, b) => {
      const ma = String(a.metadata?.printerModel ?? '')
      const mb = String(b.metadata?.printerModel ?? '')
      if (!ma !== !mb) return ma ? -1 : 1
      return ma.localeCompare(mb) || newest(a, b)
    }
  }
  return [...files].sort(compare[sort])
}
