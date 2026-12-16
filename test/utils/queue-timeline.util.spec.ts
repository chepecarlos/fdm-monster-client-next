import { describe, expect, it } from 'vitest'
import {
  estimateLeftMinutes,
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

  it('uses the file estimate right after the start, while the printer has no time left yet', () => {
    // A 6h23m print at 0.67 %, still heating: not the 1-hour placeholder
    const { minutes, estimated } = estimateLeftMinutes(null, 120, 0.67, 22992)
    expect(Math.round(minutes!)).toBe(381)
    expect(estimated).toBe(true)
    // Once enough is printed, the real pace wins over the file estimate
    expect(estimateLeftMinutes(null, 3600, 25, 99999)).toEqual({ minutes: 180, estimated: true })
    // The printer's own time left always wins
    expect(estimateLeftMinutes(600, 120, 0.67, 22992)).toEqual({ minutes: 10, estimated: false })
  })

  it('lists the night bands of a range', () => {
    expect(nightBands(at(14, 2), at(15, 12), night)).toEqual([
      { start: at(14, 2), end: at(14, 7) },
      { start: at(14, 23), end: at(15, 7) }
    ])
  })
})
