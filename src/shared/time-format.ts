import { ref } from 'vue'

/**
 * Clock format preference: '12h', '24h', or null for "automatic" (each language's own convention).
 *
 * Like the language, it is stored per user on the server (user profile) so it follows the user across devices,
 * and a copy is kept in localStorage so the app starts with the right format before the profile is loaded.
 */
export type TimeFormat = '12h' | '24h'

const STORAGE_KEY = 'fdmm.timeFormat'

export function isTimeFormat(value: unknown): value is TimeFormat {
  return value === '12h' || value === '24h'
}

function readCached(): TimeFormat | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return isTimeFormat(value) ? value : null
  } catch {
    return null
  }
}

// Reactive, so every time shown on screen re-renders when the format changes
export const timeFormatPreference = ref<TimeFormat | null>(readCached())

export function applyTimeFormatPreference(preference: string | null | undefined) {
  const value = isTimeFormat(preference) ? preference : null
  timeFormatPreference.value = value
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable (private mode): the server profile still has the preference
  }
}

/**
 * Intl options for the hour cycle: forced 12 h / 24 h, or nothing (the locale decides).
 * Pass them along with hour/minute options to toLocaleTimeString / toLocaleString.
 */
export function hourCycleOptions(preference = timeFormatPreference.value): Intl.DateTimeFormatOptions {
  if (preference === '12h') return { hour12: true }
  if (preference === '24h') return { hourCycle: 'h23' }
  return {}
}

/**
 * Hour and minute of a date in the chosen format, e.g. "17:24" or "5:24 p. m.".
 */
export function formatClock(date: Date | number, locale?: string, format = timeFormatPreference.value): string {
  const hour = format === '12h' ? 'numeric' : '2-digit'
  return new Date(date).toLocaleTimeString(locale, { hour, minute: '2-digit', ...hourCycleOptions(format) })
}

/**
 * A minute of the day (0-1439) in the chosen format, e.g. 1380 -> "23:00" or "11:00 p. m.".
 */
export function formatMinuteOfDay(minute: number, locale?: string): string {
  const date = new Date(2000, 0, 1, Math.floor(minute / 60), minute % 60)
  return formatClock(date, locale)
}
