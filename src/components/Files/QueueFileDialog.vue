<template>
  <v-dialog
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    max-width="600"
    scrollable
  >
    <v-card v-if="file">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2">add_to_queue</v-icon>
        {{ t('files.queue.title') }}
        <v-spacer />
        <v-btn
          icon="close"
          variant="text"
          @click="$emit('update:modelValue', false)"
        />
      </v-card-title>

      <div class="px-6 pb-3">
        <div class="text-truncate" :title="file.metadata?._originalFileName || file.fileName">
          <strong>{{ t('files.queue.file') }}:</strong>
          {{ file.metadata?._originalFileName || file.fileName }}
        </div>
        <v-text-field
          v-if="showSearch"
          v-model="search"
          :placeholder="t('files.queue.search')"
          prepend-inner-icon="search"
          density="compact"
          variant="outlined"
          clearable
          hide-details
          autofocus
          class="mt-3"
          data-testid="queue-printer-search"
        />
      </div>

      <v-divider />

      <!-- Only the printer list scrolls: the title, the search and the queue button always stay visible -->
      <v-card-text>
        <v-alert
          type="info"
          variant="tonal"
          class="mb-4"
        >
          {{ t('files.queue.selectHint') }}
        </v-alert>

        <v-list density="compact">
          <v-list-item
            v-for="printer in visiblePrinters"
            :key="printer.id"
            @click="togglePrinterSelection(printer.id)"
          >
            <template #prepend>
              <v-checkbox
                :model-value="selectedPrinters.includes(printer.id)"
                density="compact"
                hide-details
                class="mr-2"
                @click.stop="togglePrinterSelection(printer.id)"
              />
            </template>
            <v-list-item-title>
              {{ printer.name }}
            </v-list-item-title>
            <v-list-item-subtitle>
              {{ printerSubtitle(printer) }}
            </v-list-item-subtitle>
            <template #append>
              <v-chip
                v-if="modelMatch(printer) === 'match'"
                color="success"
                size="small"
                variant="tonal"
                prepend-icon="check"
                data-testid="queue-model-match"
              >
                {{ t('files.queue.matches') }}
                <v-tooltip activator="parent" location="top">
                  {{ t('files.queue.matchesTooltip', { model: fileModel }) }}
                </v-tooltip>
              </v-chip>
              <v-chip
                v-else-if="modelMatch(printer) === 'mismatch'"
                color="warning"
                size="small"
                variant="tonal"
                prepend-icon="warning"
                data-testid="queue-model-mismatch"
              >
                {{ t('files.queue.fileFor', { model: fileModel }) }}
                <v-tooltip activator="parent" location="top">
                  {{ t('files.queue.fileForTooltip', { model: fileModel, printer: printer.printerModel }) }}
                </v-tooltip>
              </v-chip>
            </template>
          </v-list-item>
        </v-list>

        <div
          v-if="availablePrinters.length && !visiblePrinters.length"
          class="text-medium-emphasis text-center py-4"
        >
          {{ t('files.queue.noMatches', { search }) }}
        </div>

        <v-alert
          v-if="availablePrinters.length === 0"
          type="warning"
          variant="tonal"
        >
          {{ t('files.queue.noPrinters') }}
        </v-alert>
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-spacer />
        <v-btn
          color="grey"
          variant="text"
          @click="$emit('update:modelValue', false)"
        >
          {{ t('common.cancel') }}
        </v-btn>
        <v-btn
          color="primary"
          variant="elevated"
          :disabled="selectedPrinters.length === 0"
          @click="queueToSelectedPrinters"
          :loading="queuing"
        >
          {{ t('files.queue.queueTo', selectedPrinters.length) }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import { ref, computed, watch } from 'vue'
import type { FileMetadata } from '@/backend/file-storage.service'
import { PrintQueueService } from '@/backend/print-queue.service'
import { usePrinterStore } from '@/store/printer.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import { getPrinterTypeName } from '@/shared/printer-types.constants'
import { useInvalidateGlobalQueue } from '@/queries/global-queue.query'
import { filterPrinters } from '@/utils/printer-search.util'
import { matchPrinterModel } from '@/utils/printer-model.util'
import type { PrinterDto } from '@/models/printers/printer.model'

interface Props {
  modelValue: boolean
  file: Pick<FileMetadata, 'fileStorageId' | 'fileName' | 'metadata'> | null
  // Printers checked when the dialog opens (print a past job again on its printer)
  preselectPrinterIds?: number[]
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void
  (e: 'queued'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const { t } = useI18n()
const snackbar = useSnackbar()
const printerStore = usePrinterStore()
const invalidateGlobalQueue = useInvalidateGlobalQueue()

const selectedPrinters = ref<number[]>([])
const queuing = ref(false)

const availablePrinters = computed(() => {
  return printerStore.printers.filter((p) => p.enabled)
})

// Search by printer name or type, ignoring case and accents. Only shown when the list gets long.
const SEARCH_FROM = 6
const search = ref<string | null>('')
const showSearch = computed(() => availablePrinters.value.length >= SEARCH_FROM)
const visiblePrinters = computed(() =>
  filterPrinters(availablePrinters.value, search.value, (p) => printerSubtitle(p))
)

// Machine the file was sliced for, compared with the model set on each printer
const fileModel = computed(() => String(props.file?.metadata?.printerModel ?? '').trim())
const modelMatch = (printer: PrinterDto) => matchPrinterModel(printer.printerModel, fileModel.value)
function printerSubtitle(printer: PrinterDto) {
  const type = getPrinterTypeName(printer.printerType)
  return printer.printerModel ? `${printer.printerModel} · ${type}` : type
}

// Reset selections and search when dialog opens with a new file
watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      selectedPrinters.value = (props.preselectPrinterIds ?? []).filter((id) =>
        availablePrinters.value.some((p) => p.id === id)
      )
      search.value = ''
    }
  }
)

const togglePrinterSelection = (printerId: number) => {
  const index = selectedPrinters.value.indexOf(printerId)
  if (index > -1) {
    selectedPrinters.value.splice(index, 1)
  } else {
    selectedPrinters.value.push(printerId)
  }
}

const queueToSelectedPrinters = async () => {
  if (!props.file || selectedPrinters.value.length === 0) {
    return
  }

  queuing.value = true
  let successCount = 0
  let failCount = 0

  try {
    for (const printerId of selectedPrinters.value) {
      try {
        await PrintQueueService.createJobFromFile(
          printerId,
          props.file.fileStorageId
        )
        successCount++
      } catch (error) {
        console.error(`Failed to queue to printer ${printerId}:`, error)
        failCount++
      }
    }

    if (successCount > 0) {
      snackbar.info(t('files.queue.queued', successCount))
      await invalidateGlobalQueue()
      emit('queued')
    }
    if (failCount > 0) {
      snackbar.error(t('files.queue.someFailed', { n: failCount }))
    }

    emit('update:modelValue', false)
  } catch (error) {
    console.error('Failed to queue file:', error)
    snackbar.error(t('files.queue.failed'))
  } finally {
    queuing.value = false
  }
}
</script>
