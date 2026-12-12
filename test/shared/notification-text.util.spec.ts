import { describe, expect, it } from 'vitest'
import { setI18nLanguage } from '@/plugins/i18n'
import { formatDuration, notificationText } from '@/shared/notification-text.util'

describe('notificationText', () => {
  it('translates a failed submission and says where the job went', async () => {
    await setI18nLanguage('es')
    const text = notificationText({
      code: 'submitFailed',
      message: 'server text',
      params: { fileName: 'Roca.gcode', printerName: 'CoreOne Jinshi', reason: 'Upload timed out', requeuedAt: 2 }
    })
    expect(text.title).toBe('Falló el envío a CoreOne Jinshi')
    expect(text.detail).toBe('Roca.gcode: Upload timed out. Volvió a la cola (posición 2).')

    const failed = notificationText({
      code: 'submitFailed',
      message: 'server text',
      params: { fileName: 'Roca.gcode', printerName: 'MK4s', reason: 'HTTP 409', requeuedAt: null }
    })
    expect(failed.detail).toContain('FALLIDO')
  })

  it('translates finished, paused and recovered prints', async () => {
    await setI18nLanguage('es')
    expect(
      notificationText({
        code: 'printFinished',
        message: '',
        params: { fileName: 'Caja.gcode', printerName: 'MK4s', durationSeconds: 7500 }
      })
    ).toEqual({ title: 'Terminó en MK4s', detail: 'Caja.gcode. Duró 2 h 05 min.' })
    expect(
      notificationText({ code: 'printPaused', message: '', params: { fileName: null, printerName: 'Lihua (U1)' } }).detail
    ).toContain('La impresión: puede ser falta de filamento')
    expect(
      notificationText({
        code: 'submitRecovered',
        message: '',
        params: { fileName: 'Caja.gcode', printerName: 'MK4s', startedByServer: true }
      }).detail
    ).toContain('FDM Monster inició la impresión.')
  })

  it('formats durations', () => {
    expect(formatDuration(30)).toBe('1 min')
    expect(formatDuration(45 * 60)).toBe('45 min')
    expect(formatDuration(3600)).toBe('1 h 00 min')
  })

  it('shows the server text for unknown codes', async () => {
    await setI18nLanguage('en')
    expect(notificationText({ code: 'somethingNew', message: 'Something new happened', params: {} })).toEqual({
      title: 'Something new happened',
      detail: ''
    })
  })
})
