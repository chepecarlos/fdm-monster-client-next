<template>
  <div>
    <div v-if="file.metadata?.gcodePrintTimeSeconds || fileTotalGrams(file) !== null" class="print-cell">
      <div class="text-body-2 font-weight-medium">
        <template v-if="file.metadata?.gcodePrintTimeSeconds">{{ formatDuration(file.metadata.gcodePrintTimeSeconds) }}</template>
        <template v-if="file.metadata?.gcodePrintTimeSeconds && fileTotalGrams(file) !== null"> · </template>
        <template v-if="fileTotalGrams(file) !== null">
          {{ fileTotalGrams(file)!.toFixed(1) }} g
          <v-tooltip v-if="Array.isArray(file.metadata?.filamentUsedGrams)" activator="parent" location="top">
            {{ file.metadata!.filamentUsedGrams.map((g: number | null) => (g != null ? g.toFixed(1) : '-') + ' g').join(' + ') }}
          </v-tooltip>
        </template>
      </div>
      <div class="text-caption text-medium-emphasis">
        <template v-if="file.metadata?.nozzleTemperature || file.metadata?.bedTemperature">
          {{ file.metadata?.nozzleTemperature ?? '-' }}° / {{ file.metadata?.bedTemperature ?? '-' }}° ·
        </template>
        {{ t('files.platesCount', Number(file.metadata?.totalPlates ?? 1)) }}
      </div>
    </div>
    <span v-else class="text-caption text-medium-emphasis">
      {{ file.fileFormat === '3mf' && file.metadata?.hasGcode === false ? t('files.sliceFirst') : t('files.notAnalyzed') }}
    </span>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { FileMetadata } from '@/backend/file-storage.service'
import { fileTotalGrams } from '@/utils/file-filters.util'
import { formatDuration } from '@/utils/date-time.utils'

/** Print time and grams of a stored file, with its temperatures and plates */
defineProps<{ file: FileMetadata }>()

const { t } = useI18n()
</script>
