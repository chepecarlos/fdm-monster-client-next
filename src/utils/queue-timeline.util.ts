/**
 * Plans the next hours of every printer for the queue timeline: the current print ends on its own, while a queued
 * job needs someone to send it. With the night counted, a job that would start at night waits for the morning.
 * Times are epoch milliseconds; night hours are minutes of the local day.
 */

const MINUTE = 60 * 1000
const DAY_MINUTES = 24 * 60

export const DEFAULT_NIGHT_START_MINUTE = 23 * 60
export const DEFAULT_NIGHT_END_MINUTE = 7 * 60
/** Used for a queued job without a time estimate, so it still takes room on the timeline */
export const UNKNOWN_JOB_MINUTES = 60

export interface Night {
  startMinute: number
  endMinute: number
}

export type PrinterNow =
  | { kind: 'printing' | 'paused'; fileName: string; leftMinutes: number | null; progress: number | null }
  | { kind: 'idle' }
  | { kind: 'offline' }

export interface TimelineQueueJob {
  jobId: number
  fileName: string
  queuePosition: number
  minutes: number | null
  grams?: number | null
  colors?: string[] | null
}

export type TimelineBlock =
  | { kind: 'current' | 'paused'; start: number; end: number; fileName: string; progress: number | null; estimated: boolean }
  | { kind: 'offline'; start: number; end: number }
  | {
      kind: 'queued'
      start: number
      end: number
      job: TimelineQueueJob
      position: number
      /** The first job of an idle printer: it starts as soon as someone sends it */
      waitsForSend: boolean
      estimated: boolean
      /** The printer does not respond: drawn from now, but it cannot really start */
      offline: boolean
    }
  /** Idle time at night: between two jobs (waiting for the morning) or after the last one ("tail") */
  | { kind: 'night-gap'; start: number; end: number; tail: boolean; nightStart: number }

export interface PrinterPlan {
  blocks: TimelineBlock[]
  /** When the printer has nothing left to do, null when it cannot be known (offline) */
  freeAt: number | null
  /** Idle night minutes until `until` */
  idleNightMinutes: number
}

const minuteOfDay = (t: number) => {
  const d = new Date(t)
  return d.getHours() * 60 + d.getMinutes()
}

/** The next moment at or after t whose local time is the given minute of the day */
export function nextMinuteOfDay(t: number, minute: number) {
  const d = new Date(t)
  d.setHours(Math.floor(minute / 60), minute % 60, 0, 0)
  if (d.getTime() < t) d.setDate(d.getDate() + 1)
  return d.getTime()
}

export function isNight(t: number, night: Night) {
  const { startMinute: s, endMinute: e } = night
  if (s === e) return false
  const m = minuteOfDay(t)
  return s > e ? m >= s || m < e : m >= s && m < e
}

/** When the night that contains t, or the next one, ends */
export const nightEndAfter = (t: number, night: Night) => nextMinuteOfDay(t, night.endMinute)

/** t itself at night, else the start of the next night */
export const nightStartFrom = (t: number, night: Night) => (isNight(t, night) ? t : nextMinuteOfDay(t, night.startMinute))

/** Below this completion the time printed so far (heating, first layer) says little about the time left */
const RELIABLE_COMPLETION = 5

/**
 * Minutes left of a print, best source first:
 * 1. The slicer's estimate of the file minus the time printed so far. OctoPrint's own guess without a G-code
 *    analysis extrapolates from the first layers and climbs for hours (a 6h23m print shown as 19 h).
 * 2. The printer's own time left.
 * 3. A proportion of the time printed so far (Klipper), once enough is printed to tell the pace.
 * 4. The file estimate scaled by the progress, or the proportion this early, when nothing better exists.
 */
export function estimateLeftMinutes(
  printTimeLeft?: number | null,
  printTime?: number | null,
  completion?: number | null,
  fileSeconds?: number | null
) {
  const done = Math.min(Math.max(completion ?? 0, 0), 100)
  if (fileSeconds && fileSeconds > 0 && printTime != null) {
    const left = fileSeconds - printTime
    // Past the slicer estimate (a slow printer, a pause) the printer knows better
    if (left > 0) return { minutes: left / 60, estimated: true }
  }
  if (printTimeLeft && printTimeLeft > 0) return { minutes: printTimeLeft / 60, estimated: false }
  const proportional = () => (printTime! * (100 - done)) / done / 60
  if (printTime && done >= RELIABLE_COMPLETION && done < 100) return { minutes: proportional(), estimated: true }
  if (fileSeconds && fileSeconds > 0) return { minutes: (fileSeconds * (100 - done)) / 100 / 60, estimated: true }
  if (printTime && done > 1 && done < 100) return { minutes: proportional(), estimated: true }
  return { minutes: null, estimated: true }
}

export function planPrinter(
  now: number,
  printerNow: PrinterNow,
  queue: TimelineQueueJob[],
  options: { countNight: boolean; night: Night; until: number }
): PrinterPlan {
  const { countNight, night, until } = options
  const blocks: TimelineBlock[] = []
  const offline = printerNow.kind === 'offline'
  if (offline && !queue.length) {
    return { blocks: [{ kind: 'offline', start: now, end: until }], freeAt: null, idleNightMinutes: 0 }
  }

  let t = now
  if (printerNow.kind === 'printing' || printerNow.kind === 'paused') {
    const end = now + (printerNow.leftMinutes ?? UNKNOWN_JOB_MINUTES) * MINUTE
    blocks.push({
      kind: printerNow.kind === 'printing' ? 'current' : 'paused',
      start: now,
      end,
      fileName: printerNow.fileName,
      progress: printerNow.progress,
      estimated: printerNow.leftMinutes === null
    })
    t = end
  }

  const nightOverlap = (start: number, end: number) => {
    const from = Math.max(start, now)
    const to = Math.min(end, until)
    return to > from ? (to - from) / MINUTE : 0
  }

  let idleNightMinutes = 0
  const sorted = [...queue].sort((a, b) => a.queuePosition - b.queuePosition)
  sorted.forEach((job, index) => {
    let start = t
    if (countNight && isNight(start, night)) {
      const wake = nightEndAfter(start, night)
      blocks.push({ kind: 'night-gap', start, end: wake, tail: false, nightStart: start })
      if (!offline) idleNightMinutes += nightOverlap(start, wake)
      start = wake
    }
    const end = start + (job.minutes ?? UNKNOWN_JOB_MINUTES) * MINUTE
    blocks.push({
      kind: 'queued',
      start,
      end,
      job,
      position: index + 1,
      waitsForSend: index === 0 && printerNow.kind === 'idle',
      estimated: job.minutes === null,
      offline
    })
    t = end
  })

  // An offline printer shows what it has queued, but when it gets free is unknown
  if (offline) return { blocks, freeAt: null, idleNightMinutes }

  if (countNight && night.startMinute !== night.endMinute) {
    const nightStart = nightStartFrom(t, night)
    const wake = nightEndAfter(nightStart, night)
    blocks.push({ kind: 'night-gap', start: t, end: wake, tail: true, nightStart })
    idleNightMinutes += nightOverlap(nightStart, wake)
  }

  return { blocks, freeAt: t, idleNightMinutes }
}

/** The night bands between two moments, for shading the timeline */
export function nightBands(from: number, until: number, night: Night) {
  const bands: { start: number; end: number }[] = []
  if (night.startMinute === night.endMinute) return bands
  let t = nightStartFrom(from - DAY_MINUTES * MINUTE, night)
  while (t < until) {
    const end = nightEndAfter(t + MINUTE, night)
    if (end > from) bands.push({ start: Math.max(t, from), end: Math.min(end, until) })
    t = nextMinuteOfDay(end, night.startMinute)
  }
  return bands
}

// ---------- Past: what each printer printed ----------

export type PastResult = 'completed' | 'failed' | 'cancelled' | 'unknown' | 'printing'

/** A print job as the history needs it (a subset of the print job DTO) */
export interface PastJobInput {
  id: number
  printerId: number | null
  fileName: string
  status: string
  statusReason?: string | null
  startedAt: string | Date | null
  endedAt: string | Date | null
  updatedAt?: string | Date | null
  metadata?: { gcodePrintTimeSeconds?: number | null; filamentUsedGrams?: number | null; totalFilamentUsedGrams?: number | null } | null
  filamentColors?: string[] | null
  fileStorageId?: string | null
  matchedFileStorageId?: string | null
}

export interface PastBlock {
  kind: 'past'
  start: number
  end: number
  jobId: number
  fileName: string
  result: PastResult
  /** The printer never reported the end: it is estimated (slicer time, next job or last update) */
  estimated: boolean
  /** Slicer estimate of the whole print in seconds */
  estimateSeconds: number | null
  grams: number | null
  colors: string[] | null
  /** Stored file to print it again; null when the file is no longer in File Storage */
  fileStorageId: string | null
}

/** Jobs that end within this time are leftovers (a print cancelled right away, an old event storm): not drawn */
export const MIN_PAST_JOB_MS = 60 * 1000

export function pastResult(status: string, reason?: string | null): PastResult {
  if (status === 'COMPLETED') return 'completed'
  if (status === 'CANCELLED') return 'cancelled'
  if (status === 'PRINTING') return 'printing'
  if (status === 'FAILED') return /cancel/i.test(reason ?? '') ? 'cancelled' : 'failed'
  return 'unknown'
}

const time = (value: string | Date | null | undefined) => (value ? new Date(value).getTime() : null)

/**
 * Blocks of a printer between `from` and `now`, oldest first. A block never runs into the next one: a job whose end
 * was missed ends at the latest when the next job of that printer started.
 */
export function pastBlocks(jobs: PastJobInput[], printerId: number, from: number, now: number): PastBlock[] {
  const own = jobs
    .filter((job) => job.printerId === printerId && job.startedAt && job.status !== 'QUEUED' && job.status !== 'PENDING')
    .map((job) => ({ job, start: time(job.startedAt)! }))
    .sort((a, b) => a.start - b.start)

  const blocks: PastBlock[] = []
  own.forEach(({ job, start }, index) => {
    const result = pastResult(job.status, job.statusReason)
    const estimateSeconds = job.metadata?.gcodePrintTimeSeconds ?? null
    const ended = time(job.endedAt)
    let end: number
    let estimated = false
    if (result === 'printing') {
      end = now
    } else if (ended) {
      end = ended
    } else {
      estimated = true
      end = estimateSeconds ? start + estimateSeconds * 1000 : (time(job.updatedAt) ?? start)
    }
    const next = own[index + 1]
    if (next && next.start < end) {
      end = next.start
      if (result !== 'printing') estimated = true
    }
    end = Math.min(end, now)
    if (end - start < MIN_PAST_JOB_MS && result !== 'printing') return
    if (end <= from || start >= now) return
    blocks.push({
      kind: 'past',
      start,
      end,
      jobId: job.id,
      fileName: job.fileName,
      result,
      estimated,
      estimateSeconds,
      grams: job.metadata?.totalFilamentUsedGrams ?? job.metadata?.filamentUsedGrams ?? null,
      colors: job.filamentColors ?? null,
      fileStorageId: job.fileStorageId ?? job.matchedFileStorageId ?? null
    })
  })
  return blocks
}

export interface PastSummary {
  /** Minutes printed between `from` and `now` (every printer) */
  printedMinutes: number
  completed: number
  failed: number
  /** Minutes the printers stood still between `from` and `now` (every printer) */
  idleMinutes: number
}

export function pastSummary(blocksByPrinter: PastBlock[][], from: number, now: number): PastSummary {
  let printed = 0
  let completed = 0
  let failed = 0
  for (const blocks of blocksByPrinter) {
    for (const block of blocks) {
      printed += Math.min(block.end, now) - Math.max(block.start, from)
      if (block.result === 'completed') completed++
      if (block.result === 'failed' || block.result === 'cancelled') failed++
    }
  }
  const total = blocksByPrinter.length * (now - from)
  return {
    printedMinutes: printed / MINUTE,
    completed,
    failed,
    idleMinutes: Math.max(0, total - printed) / MINUTE
  }
}
