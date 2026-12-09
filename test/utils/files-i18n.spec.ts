import { afterEach, describe, expect, it } from 'vitest'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { formatDate, formatRelativeTime } from '@/utils/date-time.utils'
import { folderBreadcrumbs, validateFolderName } from '@/utils/virtual-folders.util'

describe('Files texts follow the active language', () => {
  afterEach(async () => {
    await setI18nLanguage('en')
  })

  it('uses singular and plural forms', async () => {
    const { t } = i18n.global
    expect(t('files.count', 1)).toBe('1 file')
    expect(t('files.count', 3)).toBe('3 files')

    await setI18nLanguage('es')
    expect(t('files.count', 1)).toBe('1 archivo')
    expect(t('files.count', 0)).toBe('0 archivos')
    expect(t('files.folders.renamed', { path: 'Navidad', n: 2 }, 2)).toBe('Renombrada a Navidad (2 archivos)')
  })

  it('translates relative times, dates and folder helpers', async () => {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)
    expect(formatRelativeTime(tenMinutesAgo)).toBe('10m ago')
    expect(folderBreadcrumbs('')[0].name).toBe('All files')

    await setI18nLanguage('es')
    expect(formatRelativeTime(tenMinutesAgo)).toBe('hace 10 min')
    expect(folderBreadcrumbs('')[0].name).toBe('Todos los archivos')
    expect(validateFolderName('  ')).toBe('El nombre de la carpeta no puede estar vacío')
    // Day before month in Spanish
    expect(formatDate('2026-12-31T15:30:00')).toMatch(/^31\/12\/2026/)
  })
})
