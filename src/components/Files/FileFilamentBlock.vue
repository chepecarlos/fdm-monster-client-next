<template>
  <div>
    <div
      v-if="file.metadata?.filamentColors?.length"
      class="d-flex flex-wrap ga-1 mb-1"
      data-testid="filament-colors"
    >
      <v-tooltip
        v-for="(color, idx) in file.metadata.filamentColors"
        :key="idx"
        :text="color"
        location="top"
      >
        <template #activator="{ props }">
          <span
            v-bind="props"
            class="filament-color-dot"
            :style="{ backgroundColor: color }"
            :aria-label="t('files.filamentColor', { color })"
          />
        </template>
      </v-tooltip>
    </div>
    <div class="text-body-2">
      {{ fileFacets(file).material.join(' · ') || '-' }}
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useI18n } from 'vue-i18n'
import type { FileMetadata } from '@/backend/file-storage.service'
import { fileFacets } from '@/utils/file-filters.util'

/** Filament colors and materials of a stored file */
defineProps<{ file: FileMetadata }>()

const { t } = useI18n()
</script>

<style scoped>
.filament-color-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(var(--v-border-color), 0.6);
}
</style>
