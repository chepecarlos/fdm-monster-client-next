<template>
  <div class="text-center">
    <v-menu
      v-model="menu"
      :close-on-content-click="false"
      location="bottom"
      width="600"
    >
      <template #activator="{ props }">
        <v-tooltip location="bottom" :text="t('queueMenu.tooltip', { n: queueCount })">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              :color="queueCount ? 'primary' : ''"
              variant="tonal"
              class="mr-2"
              v-bind="mergeProps(props, tooltipProps)"
            >
              <v-icon>queue</v-icon>
              <span class="d-none d-lg-inline ml-2">{{ t('queueMenu.tooltip', { n: queueCount }) }}</span>
              <v-badge
                v-if="queueCount > 0"
                :content="queueCount"
                color="primary"
                inline
                class="ml-2 d-lg-none"
              />
            </v-btn>
          </template>
        </v-tooltip>
      </template>

      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2">queue</v-icon>
          {{ t('queueMenu.title') }}
          <v-spacer />
          <v-chip size="small" color="primary">{{ t('queueMenu.plates', { n: totalPlates }) }}</v-chip>
        </v-card-title>

        <v-divider />

        <v-card-text v-if="isLoading" class="text-center py-8">
          <v-progress-circular indeterminate color="primary" />
          <p class="text-body-2 mt-4">{{ t('queueMenu.loading') }}</p>
        </v-card-text>

        <v-card-text v-else-if="error" class="text-center py-8">
          <v-icon size="64" color="error" class="mb-4">error</v-icon>
          <h3 class="text-h6 mb-2">{{ t('queueMenu.loadFailed') }}</h3>
          <p class="text-body-2 text-medium-emphasis">{{ error }}</p>
        </v-card-text>

        <v-card-text v-else-if="queueCount === 0" class="text-center py-8">
          <v-icon size="64" color="surface-variant" class="mb-4">inbox</v-icon>
          <h3 class="text-h6 mb-2">{{ t('queueMenu.empty') }}</h3>
          <p class="text-body-2 text-medium-emphasis">
            {{ t('queueMenu.emptyHint') }}
          </p>
        </v-card-text>

        <v-list v-else class="queue-list" style="max-height: 400px; overflow-y: auto">
          <v-list-item
            v-for="plate in plates"
            :key="plate.jobId"
            lines="two"
          >
            <template #prepend>
              <v-badge
                :content="`${plate.totalQueued}x`"
                color="primary"
                location="bottom end"
                class="mr-4"
              >
                <FileThumbnailCell :file-storage-id="plate.fileStorageId" :thumbnails="plate.thumbnails" />
              </v-badge>
            </template>

            <v-list-item-title>
              {{ plate.fileName }}
            </v-list-item-title>

            <FilamentColorDots :colors="plate.filamentColors" class="my-1" />

            <v-list-item-subtitle>
              <span v-if="plate.estimatedTimeSeconds" class="mr-2" data-testid="queue-time">
                <v-icon size="x-small">schedule</v-icon> {{ formatDuration(plate.estimatedTimeSeconds) }}
              </span>
              <span v-if="plate.filamentGrams" class="mr-2" data-testid="queue-grams">
                <v-icon size="x-small">scale</v-icon> {{ plate.filamentGrams.toFixed(1) }} g
              </span>
              <span v-if="plate.filamentTypes.length" class="mr-2" data-testid="queue-types">
                {{ plate.filamentTypes.join(', ') }}
              </span>
              <span>{{ t('queueMenu.queued', { n: plate.totalQueued }) }}</span>
              <br />
              <span class="text-caption">
                {{ t('queueMenu.printers') }}: {{ printerList(plate.printers) }}
              </span>
            </v-list-item-subtitle>

            <template #append>
              <div class="d-flex align-center ga-2">

                <!-- Submit button with printer selection -->
                <v-menu v-if="plate.printers.length > 0">
                  <template #activator="{ props }">
                    <v-btn
                      v-bind="props"
                      size="small"
                      icon
                      variant="tonal"
                      color="success"
                    >
                      <v-icon>play_arrow</v-icon>
                    </v-btn>
                  </template>

                  <v-list density="compact" min-width="200">
                    <v-list-subheader>{{ t('queueMenu.submitTo') }}</v-list-subheader>
                    <v-list-item
                      v-for="printer in plate.printers"
                      :key="printer.printerId"
                      @click="submitJobToPrinter(printer.jobId, printer.printerId, plate.fileName, printer.printerName)"
                    >
                      <template #prepend>
                        <v-icon size="small">print</v-icon>
                      </template>
                      <v-list-item-title>
                        {{ printer.printerName }}
                        <span v-if="printer.count > 1" class="text-medium-emphasis">({{ printer.count }}x)</span>
                      </v-list-item-title>
                    </v-list-item>
                  </v-list>
                </v-menu>
              </div>
            </template>
          </v-list-item>
        </v-list>

        <v-divider v-if="queueCount > 0" />

        <v-card-actions>
          <v-btn
            size="small"
            variant="text"
            prepend-icon="inventory"
            :to="{ name: RouteNames.PrintJobs, query: { tab: 'queue' } }"
            @click="menu = false"
          >
            {{ t('queueMenu.totalJobs', { n: totalJobs }) }}
          </v-btn>
          <v-spacer />
          <v-btn
            variant="text"
            @click="menu = false"
          >
            {{ t('common.close') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-menu>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, mergeProps } from "vue";
import { useGlobalQueueQuery } from '@/queries/global-queue.query'
import { useQueueSubmit } from '@/shared/queue-submit.composable'
import { useSnackbar } from '@/shared/snackbar.composable'
import { formatDuration } from '@/utils/date-time.utils'
import { RouteNames } from '@/router/route-names'
import FilamentColorDots from '@/components/Generic/Filament/FilamentColorDots.vue'
import FileThumbnailCell from '@/components/Files/FileThumbnailCell.vue'

const { t } = useI18n()

const menu = ref(false)
const snackbar = useSnackbar()

const { data: queueData, isLoading, error: queryError, refetch } = useGlobalQueueQuery()

const queueCount = computed(() => queueData.value?.totalJobs || 0)
const totalPlates = computed(() => queueData.value?.totalPlates || 0)
const totalJobs = computed(() => queueData.value?.totalJobs || 0)
const plates = computed(() => queueData.value?.plates || [])

// "MK4s (3x), Lihua": every printer once, with its number of copies
const printerList = (printers: Array<{ printerName?: string; count: number }>) =>
  printers.map((p) => (p.count > 1 ? `${p.printerName} (${p.count}x)` : p.printerName)).join(', ')
const error = computed(() => queryError.value?.message || null)

const { submitQueuedJob } = useQueueSubmit()

const submitJobToPrinter = async (jobId: number, printerId: number, fileName: string, printerName?: string) => {
  try {
    const submitted = await submitQueuedJob(jobId, printerId, fileName, printerName)
    if (!submitted) return
    snackbar.info(t('queueMenu.submitted'))
    await refetch()
  } catch (err: any) {
    console.error('Failed to submit job:', err)
    snackbar.error(err?.response?.data?.message || err?.message || t('queueMenu.submitFailed'))
  }
}
</script>

<style scoped>
.queue-list :deep(.v-list-item) {
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}

.queue-list :deep(.v-list-item:last-child) {
  border-bottom: none;
}
</style>
