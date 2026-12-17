import { describe, expect, it } from 'vitest'
import {
  estimateLeftMinutes,
  pastBlocks,
  pastSummary,
  isNight,
  nightBands,
  planPrinter,
  UNKNOWN_JOB_MINUTES
} from '@/utils/queue-timeline.util'

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime()
const night = { startMinute: 23 * 60, endMinute: 7 * 60 }
const job = (queuePosition: number, minutes: number | null) => ({ jobId: queuePosition + 1, fileName: `j${ queuePosition }.gcode`, queuePosition, minutes })

describe('queue timeline', () => {
  it('knows when it is night, also across midnight', () => {
    expect(isNight(at(14, 23, 30), night)).toBe(true)
    expect(isNight(at(15, 6, 59), night)).toBe(true)
    expect(isNight(at(15, 7, 0), night)).toBe(false)
    expect(isNight(at(14, 14, 0), { startMinute: 600, endMinute: 600 })).toBe(false)
  })

  it('queues jobs after the current print', () => {
    const plan = planPrinter(at(14, 14), { kind: 'printing', fileName: 'a', leftMinutes: 60, progress: 50 }, [job(1, 30), job(0, 120)],
      { countNight: false, night, until: at(15, 14) })

    expect(plan.blocks.map((b) => b.kind)).toEqual(['current', 'queued', 'queued'])
    expect(plan.blocks[1]).toMatchObject({ start: at(14, 15), end: at(14, 17), position: 1, waitsForSend: false })
    expect(plan.freeAt).toBe(at(14, 17, 30))
  })

  it('makes a job that would start at night wait for the morning', () => {
    const plan = planPrinter(at(14, 20), { kind: 'printing', fileName: 'a', leftMinutes: 4 * 60, progress: 10 }, [job(0, 90)],
      { countNight: true, night, until: at(16, 0) })

    expect(plan.blocks[1]).toMatchObject({ kind: 'night-gap', start: at(15, 0), end: at(15, 7), tail: false })
    expect(plan.blocks[2]).toMatchObject({ kind: 'queued', start: at(15, 7), end: at(15, 8, 30) })
    // 7 h waiting in the first night, the next night only counts until midnight
    expect(plan.idleNightMinutes).toBe(7 * 60 + 60)
  })

  it('marks the first job of an idle printer as waiting to be sent and keeps the night after it', () => {
    const plan = planPrinter(at(14, 14), { kind: 'idle' }, [job(0, null)], { countNight: true, night, until: at(15, 14) })

    expect(plan.blocks[0]).toMatchObject({ kind: 'queued', waitsForSend: true, estimated: true })
    expect(plan.blocks[0].end - plan.blocks[0].start).toBe(UNKNOWN_JOB_MINUTES * 60 * 1000)
    expect(plan.blocks[1]).toMatchObject({ kind: 'night-gap', tail: true, start: at(14, 15), nightStart: at(14, 23), end: at(15, 7) })
    expect(plan.idleNightMinutes).toBe(8 * 60)
  })

  it('shows the queue of an offline printer from now, without a time it gets free', () => {
    const plan = planPrinter(at(14, 14), { kind: 'offline' }, [job(0, 30)], { countNight: true, night, until: at(15, 14) })
    expect(plan.freeAt).toBeNull()
    expect(plan.idleNightMinutes).toBe(0)
    expect(plan.blocks).toEqual([
      expect.objectContaining({ kind: 'queued', start: at(14, 14), end: at(14, 14, 30), offline: true, waitsForSend: false })
    ])
  })

  it('marks an offline printer without queue as offline', () => {
    const plan = planPrinter(at(14, 14), { kind: 'offline' }, [], { countNight: true, night, until: at(15, 14) })
    expect(plan.blocks).toEqual([{ kind: 'offline', start: at(14, 14), end: at(15, 14) }])
  })

  it('estimates the time left of a Klipper print from its progress', () => {
    expect(estimateLeftMinutes(600, 100, 50)).toEqual({ minutes: 10, estimated: false })
    expect(estimateLeftMinutes(null, 3600, 25)).toEqual({ minutes: 180, estimated: true })
    expect(estimateLeftMinutes(null, null, 0)).toEqual({ minutes: null, estimated: true })
  })

  it('prefers the slicer estimate over a printer guess that climbs (OctoPrint without analysis)', () => {
    // Maomao: Llama 6h23m (22992 s), 903 s printed, OctoPrint says 70941 s left
    const { minutes, estimated } = estimateLeftMinutes(70941, 903, 1.09, 22992)
    expect(Math.round(minutes!)).toBe(368)
    expect(estimated).toBe(true)
    // Past the slicer estimate, the printer's own time left
    expect(estimateLeftMinutes(600, 23000, 98, 22992)).toEqual({ minutes: 10, estimated: false })
    // No time printed yet: the file estimate scaled by the progress
    expect(Math.round(estimateLeftMinutes(null, null, 0, 22992).minutes!)).toBe(383)
  })

  it('lists the night bands of a range', () => {
    expect(nightBands(at(14, 2), at(15, 12), night)).toEqual([
      { start: at(14, 2), end: at(14, 7) },
      { start: at(14, 23), end: at(15, 7) }
    ])
  })
})

describe('past blocks', () => {
  const H = 60 * 60 * 1000
  const now = Date.UTC(2026, 11, 17, 18, 0)
  const iso = (t: number) => new Date(t).toISOString()
  const job = (id: number, start: number, end: number | null, status = 'COMPLETED', extra: object = {}) => ({
    id,
    printerId: 6,
    fileName: `f${id}.gcode`,
    status,
    startedAt: iso(start),
    endedAt: end === null ? null : iso(end),
    ...extra
  })

  it('draws the jobs of one printer, oldest first, with their result', () => {
    const blocks = pastBlocks(
      [
        job(2, now - 3 * H, now - 2 * H, 'FAILED', { statusReason: 'Cancelled' }),
        job(1, now - 6 * H, now - 5 * H),
        job(3, now - H, null, 'PRINTING'),
        { ...job(4, now - 4 * H, now - 3.5 * H), printerId: 5 }
      ],
      6,
      now - 12 * H,
      now
    )
    expect(blocks.map((b) => [b.jobId, b.result])).toEqual([
      [1, 'completed'],
      [2, 'cancelled'],
      [3, 'printing']
    ])
    expect(blocks[2].end).toBe(now)
  })

  it('estimates a missed end from the slicer time, up to the next job', () => {
    const [missed, cut] = pastBlocks(
      [
        job(1, now - 10 * H, null, 'UNKNOWN', { metadata: { gcodePrintTimeSeconds: 2 * 3600 } }),
        job(2, now - 5 * H, null, 'UNKNOWN', { metadata: { gcodePrintTimeSeconds: 8 * 3600 } }),
        job(3, now - 3 * H, now - 2 * H)
      ],
      6,
      now - 12 * H,
      now
    )
    expect(missed.end).toBe(now - 8 * H)
    expect(missed.estimated).toBe(true)
    expect(cut.end).toBe(now - 3 * H)
  })

  it('skips leftovers of less than a minute and jobs outside the range', () => {
    const blocks = pastBlocks(
      [job(1, now - 2 * H, now - 2 * H + 5000, 'FAILED'), job(2, now - 30 * H, now - 28 * H)],
      6,
      now - 12 * H,
      now
    )
    expect(blocks).toEqual([])
  })

  it('offers the stored file to print again, also when it was matched by name', () => {
    const [own, matched, none] = pastBlocks(
      [
        job(1, now - 6 * H, now - 5 * H, 'COMPLETED', { fileStorageId: 'a' }),
        job(2, now - 4 * H, now - 3 * H, 'COMPLETED', { matchedFileStorageId: 'b' }),
        job(3, now - 2 * H, now - H)
      ],
      6,
      now - 12 * H,
      now
    )
    expect([own.fileStorageId, matched.fileStorageId, none.fileStorageId]).toEqual(['a', 'b', null])
  })

  it('sums printed and idle time', () => {
    const from = now - 10 * H
    const blocks = pastBlocks([job(1, now - 12 * H, now - 8 * H), job(2, now - 4 * H, now - 2 * H, 'FAILED')], 6, from, now)
    const summary = pastSummary([blocks, []], from, now)
    expect(summary.printedMinutes).toBe(4 * 60)
    expect(summary.idleMinutes).toBe(16 * 60)
    expect(summary).toMatchObject({ completed: 1, failed: 1 })
  })
})
