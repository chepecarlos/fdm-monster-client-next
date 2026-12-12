<template>
  <div class="d-flex align-center justify-end ga-1">
    <v-btn
      icon
      size="small"
      variant="tonal"
      color="primary"
      :disabled="file.fileFormat === '3mf' && file.metadata?.hasGcode === false"
      :aria-label="t('files.actions.addToQueue')"
      data-testid="file-queue"
      @click="emit('queue')"
    >
      <v-icon>add_to_queue</v-icon>
      <v-tooltip activator="parent" location="top">{{ t('files.actions.addToQueue') }}</v-tooltip>
    </v-btn>
    <v-menu location="bottom end">
      <template #activator="{ props }">
        <v-btn
          v-bind="props"
          icon
          size="small"
          variant="text"
          :loading="busy"
          :aria-label="t('files.moreActions')"
          data-testid="file-more"
        >
          <v-icon>more_vert</v-icon>
        </v-btn>
      </template>
      <v-list density="compact">
        <v-list-item prepend-icon="visibility" :title="t('files.actions.viewDetails')" @click="emit('details')" />
        <v-list-item prepend-icon="analytics" :title="t('files.actions.analyze')" @click="emit('analyze')" />
        <v-list-item prepend-icon="download" :title="t('files.actions.download')" @click="emit('download')" />
        <v-list-item prepend-icon="drive_file_move" :title="t('files.move.move')" @click="emit('move')" />
        <v-divider class="my-1" />
        <v-list-item
          prepend-icon="delete"
          base-color="error"
          :title="t('files.actions.delete')"
          @click="emit('delete')"
        />
      </v-list>
    </v-menu>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { FileMetadata } from '@/backend/file-storage.service'

/** Queue button of a stored file and a menu with its other actions */
defineProps<{
  file: FileMetadata
  /** Analyzing or downloading: shows the menu button loading */
  busy?: boolean
}>()

const emit = defineEmits<{
  queue: []
  details: []
  analyze: []
  download: []
  move: []
  delete: []
}>()

const { t } = useI18n()
</script>
