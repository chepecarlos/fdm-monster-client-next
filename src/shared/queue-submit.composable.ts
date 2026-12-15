import { PrintQueueService } from '@/backend/print-queue.service'
import { useInvalidateGlobalQueue } from '@/queries/global-queue.query'
import { i18n } from '@/plugins/i18n'
import { useDialog } from '@/shared/dialog.composable'
import { DialogName } from '@/components/Generic/Dialogs/dialog.constants'
import type { FilamentMapDialogContext, FilamentMapDialogOutput } from '@/components/Generic/Dialogs/dialog.types'
import { useSettingsStore } from '@/store/settings.store'
import {
  allHeadsChosen,
  defaultStartFlags,
  filamentCheckRows,
  needsFilamentReview,
  suggestedHeads
} from '@/shared/filament-check.util'

/**
 * Submits a queued job to a printer. For printers where the tool head of every filament can be chosen
 * (Snapmaker U1), or the loaded spools are known (OctoPrint + Spoolman), the filament dialog is shown first,
 * as the filament settings say (always, only with warnings, or never).
 *
 * @returns false when the user cancelled the dialog
 * @throws when the printer cannot be asked for its filaments (nothing is submitted) or the submit fails
 */
export function useQueueSubmit() {
  const filamentMapDialog = useDialog<DialogName.FilamentMapDialog, FilamentMapDialogContext, FilamentMapDialogOutput | undefined>(
    DialogName.FilamentMapDialog
  )
  const settingsStore = useSettingsStore()
  const invalidateGlobalQueue = useInvalidateGlobalQueue()

  // The server answers 400 for a 3MF project that has no sliced G-code
  function isNotSliced(error: any) {
    const data = error?.response?.data
    return error?.response?.status === 400 && /without sliced G-code/i.test(`${ data?.message ?? '' } ${ data?.error ?? '' }`)
  }

  async function submit(jobId: number, printerId: number, filamentMap?: FilamentMapDialogOutput['filamentMap']) {
    try {
      await PrintQueueService.submitToPrinter(jobId, printerId, filamentMap ?? undefined)
      // The job leaves the queue: the "Queue (N)" count of the top bar must not wait for its next poll
      invalidateGlobalQueue().catch(() => undefined)
    } catch (error: any) {
      if (error?.response?.status === 409 && error.response.data?.code === 'printerNotReady') {
        throw new Error(i18n.global.t('filamentMap.printerNotReady', { state: error.response.data.state }))
      }
      if (error?.response?.status === 409) throw new Error(i18n.global.t('filamentMap.printerBusy'))
      if (isNotSliced(error)) throw new Error(i18n.global.t('filamentMap.notSliced'))
      throw error
    }
  }

  async function submitQueuedJob(
    jobId: number,
    printerId: number,
    fileName: string,
    printerName?: string
  ): Promise<boolean> {
    let mapping
    try {
      mapping = await PrintQueueService.getFilamentMapping(printerId, jobId)
    } catch (error: any) {
      if (isNotSliced(error)) throw new Error(i18n.global.t('filamentMap.notSliced'))
      // Never fall back to a plain submit: on a U1 that would start with the default tool heads.
      // The printer can be busy (bed leveling) or offline; the user can retry in a moment.
      const detail = error?.response?.data?.message || error?.message
      const message = i18n.global.t('filamentMap.readFailed')
      throw new Error(detail ? `${ message } (${ detail })` : message)
    }

    if (mapping?.supported) {
      const settings = settingsStore.filamentSettings
      const heads = suggestedHeads(mapping)
      const rows = filamentCheckRows(mapping, heads, settings)
      if (!needsFilamentReview(rows, allHeadsChosen(mapping, heads), settings)) {
        // Nothing to review: print with the suggested tool heads (U1) or as it is (check)
        const mapTable = mapping.mode === 'check' ? [] : rows.map((row) => [row.slot.tool, heads[row.slot.tool]] as [number, number])
        await submit(jobId, printerId, mapTable.length ? { mapTable, ...defaultStartFlags } : undefined)
        return true
      }

      const output = await filamentMapDialog.handleAsync({ jobId, printerId, fileName, printerName, mapping })
      if (!output) return false
      await submit(jobId, printerId, output.filamentMap ?? undefined)
      return true
    }

    await submit(jobId, printerId)
    return true
  }

  return { submitQueuedJob }
}
