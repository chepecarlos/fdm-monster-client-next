<template>
  <div class="py-2">
    <div class="text-body-2 font-weight-medium stored-file-name">
      {{ file.metadata?._originalFileName || file.fileName }}
    </div>
    <div class="d-flex flex-wrap align-center ga-1 text-caption text-medium-emphasis mt-1">
      <v-chip
        v-if="getSlicerInfo(file.metadata)"
        size="x-small"
        variant="tonal"
        label
        :color="getSlicerInfo(file.metadata)!.color"
        data-testid="file-slicer"
      >
        {{ getSlicerInfo(file.metadata)!.name }}
        <v-tooltip activator="parent" location="top">
          {{ [getSlicerInfo(file.metadata)!.name, getSlicerInfo(file.metadata)!.version].filter(Boolean).join(' ') }}
        </v-tooltip>
      </v-chip>
      <v-chip
        v-if="file.fileFormat === '3mf' && file.metadata?.hasGcode === false"
        color="warning"
        size="x-small"
        variant="tonal"
        label
      >
        {{ t('files.notSliced') }}
        <v-tooltip activator="parent" location="top">{{ t('files.notSlicedHint') }}</v-tooltip>
      </v-chip>
      <template v-if="file.metadata?.printerModel">
        <span>{{ file.metadata.printerModel }}</span><span>·</span>
      </template>
      <span>{{ file.fileFormat.toUpperCase() }} {{ formatFileSize(file.fileSize) }}</span>
      <span>·</span>
      <span>
        {{ formatRelativeTime(file.createdAt) }}
        <v-tooltip activator="parent" location="top">{{ formatDate(file.createdAt) }}</v-tooltip>
      </span>
      <template v-if="folderOf(file) !== currentFolder">
        <span>·</span>
        <v-icon size="x-small">folder</v-icon>
        <span>{{ folderOf(file) || t('files.folders.allFiles') }}</span>
      </template>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { FileMetadata } from '@/backend/file-storage.service'
import { getSlicerInfo } from '@/shared/slicer-info.util'
import { formatFileSize } from '@/utils/file-size.util'
import { formatDate, formatRelativeTime } from '@/utils/date-time.utils'
import { folderOf } from '@/utils/virtual-folders.util'

/** Name of a stored file with where it comes from: slicer, printer model, size, date and folder */
defineProps<{
  file: FileMetadata
  /** The folder shown: the folder of the file is only written when it is another one */
  currentFolder: string
}>()

const { t } = useI18n()
</script>

<style scoped>
.stored-file-name {
  overflow-wrap: anywhere;
  user-select: text;
}
</style>
