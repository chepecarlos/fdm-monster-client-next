import { afterEach, describe, expect, it } from 'vitest'
import { applyTimeFormatPreference, formatClock, formatMinuteOfDay, timeFormatPreference } from '@/shared/time-format'

const afternoon = new Date(2026, 11, 16, 17, 24)

describe('time format', () => {
  afterEach(() => applyTimeFormatPreference(null))

  it('follows the language when automatic', () => {
    expect(timeFormatPreference.value).toBeNull()
    expect(formatClock(afternoon, 'es')).toBe('17:24')
    expect(formatClock(afternoon, 'en-US')).toMatch(/^05:24\sPM$/)
  })

  it('forces 12 hours', () => {
    applyTimeFormatPreference('12h')
    expect(formatClock(afternoon, 'en-US')).toMatch(/^5:24\sPM$/)
    expect(formatClock(afternoon, 'es')).toMatch(/^5:24\s?p/)
    expect(localStorage.getItem('fdmm.timeFormat')).toBe('12h')
  })

  it('forces 24 hours, midnight as 00', () => {
    applyTimeFormatPreference('24h')
    expect(formatClock(afternoon, 'en-US')).toBe('17:24')
    expect(formatMinuteOfDay(0, 'en-US')).toBe('00:00')
  })

  it('ignores unknown values and clears the cache', () => {
    applyTimeFormatPreference('12h')
    applyTimeFormatPreference('am/pm')
    expect(timeFormatPreference.value).toBeNull()
    expect(localStorage.getItem('fdmm.timeFormat')).toBeNull()
  })

  it('formats a minute of the day', () => {
    applyTimeFormatPreference('12h')
    expect(formatMinuteOfDay(23 * 60, 'en-US')).toMatch(/^11:00\sPM$/)
  })
})
