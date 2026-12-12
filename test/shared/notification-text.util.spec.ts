import { describe, expect, it } from 'vitest'
import { setI18nLanguage } from '@/plugins/i18n'
import { notificationText } from '@/shared/notification-text.util'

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

  it('shows the server text for unknown codes', async () => {
    await setI18nLanguage('en')
    expect(notificationText({ code: 'somethingNew', message: 'Something new happened', params: {} })).toEqual({
      title: 'Something new happened',
      detail: ''
    })
  })
})
