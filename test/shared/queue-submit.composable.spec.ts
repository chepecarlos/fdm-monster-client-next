import { beforeEach, describe, expect, it, vi } from 'vitest'

const getFilamentMapping = vi.fn()
const submitToPrinter = vi.fn()
const handleAsync = vi.fn()

vi.mock('@/backend/print-queue.service', () => ({
  PrintQueueService: { getFilamentMapping, submitToPrinter }
}))
vi.mock('@/shared/dialog.composable', () => ({
  useDialog: () => ({ handleAsync })
}))
const invalidateGlobalQueue = vi.fn(async () => undefined)
vi.mock('@/queries/global-queue.query', () => ({
  useInvalidateGlobalQueue: () => invalidateGlobalQueue
}))
const settingsStore = { filamentSettings: {} as Record<string, unknown> }
vi.mock('@/store/settings.store', () => ({
  useSettingsStore: () => settingsStore
}))

const { useQueueSubmit } = await import('@/shared/queue-submit.composable')
const { defaultFilamentSettings } = await import('@/shared/filament-check.util')

const u1Mapping = {
  supported: true,
  machineType: 'Snapmaker U1',
  loaded: [],
  required: [{ tool: 2, color: '#FF0008', type: 'PLA', grams: 1.16 }],
  suggested: [{ tool: 2, head: 2 }]
}

describe('useQueueSubmit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    submitToPrinter.mockResolvedValue({})
    settingsStore.filamentSettings = { ...defaultFilamentSettings }
  })

  it('submits directly to printers without filament mapping', async () => {
    getFilamentMapping.mockResolvedValue({ supported: false })

    const submitted = await useQueueSubmit().submitQueuedJob(5, 1, 'a.gcode')
    expect(invalidateGlobalQueue).toHaveBeenCalled()

    expect(submitted).toBe(true)
    expect(handleAsync).not.toHaveBeenCalled()
    expect(submitToPrinter).toHaveBeenCalledWith(5, 1, undefined)
  })

  it('asks for the tool heads on a U1 and submits the chosen map', async () => {
    getFilamentMapping.mockResolvedValue(u1Mapping)
    const filamentMap = { mapTable: [[2, 3]], bedLevel: true, flowCalibrate: true, timelapse: false }
    handleAsync.mockResolvedValue({ filamentMap })

    const submitted = await useQueueSubmit().submitQueuedJob(5, 6, 'aranna.gcode', 'Lihua')

    expect(submitted).toBe(true)
    expect(handleAsync).toHaveBeenCalledWith({
      jobId: 5,
      printerId: 6,
      fileName: 'aranna.gcode',
      printerName: 'Lihua',
      mapping: u1Mapping
    })
    expect(submitToPrinter).toHaveBeenCalledWith(5, 6, filamentMap)
  })

  it('does not submit when the dialog is cancelled', async () => {
    getFilamentMapping.mockResolvedValue(u1Mapping)
    handleAsync.mockResolvedValue(undefined)

    expect(await useQueueSubmit().submitQueuedJob(5, 6, 'aranna.gcode')).toBe(false)
    expect(submitToPrinter).not.toHaveBeenCalled()
  })

  it('does not submit when the mapping cannot be read', async () => {
    getFilamentMapping.mockRejectedValue({ response: { data: { message: 'timeout of 10000ms exceeded' } } })

    await expect(useQueueSubmit().submitQueuedJob(5, 6, 'aranna.gcode')).rejects.toThrow(
      /nothing was sent.*timeout of 10000ms exceeded/
    )
    expect(submitToPrinter).not.toHaveBeenCalled()
  })

  it('explains when the printer is already printing', async () => {
    getFilamentMapping.mockResolvedValue({ supported: false })
    submitToPrinter.mockRejectedValue({ response: { status: 409, data: { message: 'Printer 6 is already printing' } } })

    await expect(useQueueSubmit().submitQueuedJob(5, 6, 'a.gcode')).rejects.toThrow(/already printing/)
  })

  it('explains a 3MF project without sliced G-code and sends nothing', async () => {
    getFilamentMapping.mockRejectedValue({
      response: { status: 400, data: { error: 'project.3mf is a 3MF project without sliced G-code. Slice it' } }
    })

    await expect(useQueueSubmit().submitQueuedJob(5, 6, 'project.3mf')).rejects.toThrow(/without sliced G-code, nothing was sent/)
    expect(submitToPrinter).not.toHaveBeenCalled()
  })

  describe('with the filament dialog only for warnings', () => {
    const loadedU1 = {
      ...u1Mapping,
      loaded: [{ head: 2, loaded: true, type: 'PLA', color: '#D72D2D', vendor: null }]
    }

    beforeEach(() => {
      settingsStore.filamentSettings = { ...defaultFilamentSettings, reviewMode: 'warnings' }
    })

    it('prints a matching U1 job with the suggested tool heads', async () => {
      getFilamentMapping.mockResolvedValue(loadedU1)

      const submitted = await useQueueSubmit().submitQueuedJob(5, 6, 'aranna.gcode')

      expect(submitted).toBe(true)
      expect(handleAsync).not.toHaveBeenCalled()
      expect(submitToPrinter).toHaveBeenCalledWith(5, 6, {
        mapTable: [[2, 2]],
        bedLevel: true,
        flowCalibrate: true,
        timelapse: false
      })
    })

    it('shows the dialog when a filament does not match', async () => {
      getFilamentMapping.mockResolvedValue({
        ...loadedU1,
        loaded: [{ head: 2, loaded: true, type: 'PETG', color: '#D72D2D', vendor: null }]
      })
      handleAsync.mockResolvedValue(undefined)

      const submitted = await useQueueSubmit().submitQueuedJob(5, 6, 'aranna.gcode')

      expect(submitted).toBe(false)
      expect(handleAsync).toHaveBeenCalled()
      expect(submitToPrinter).not.toHaveBeenCalled()
    })

    it('prints a matching OctoPrint job as it is', async () => {
      getFilamentMapping.mockResolvedValue({
        ...loadedU1,
        mode: 'check',
        loaded: [{ head: 2, loaded: true, type: 'PLA', color: '#D72D2D', vendor: null, remainingGrams: 500 }]
      })

      await useQueueSubmit().submitQueuedJob(5, 3, 'pokebola.gcode')

      expect(handleAsync).not.toHaveBeenCalled()
      expect(submitToPrinter).toHaveBeenCalledWith(5, 3, undefined)
    })
  })
})
