<template>
  <v-container
    fluid
    class="files-page"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <input
      ref="fileInput"
      type="file"
      multiple
      accept=".gcode,.3mf,.bgcode"
      style="display: none"
      @change="handleFileSelect"
    />

    <!-- Dropping files anywhere on the page uploads them to the open folder -->
    <div v-if="isDragging" class="drop-overlay" data-testid="files-drop-overlay">
      <div class="drop-overlay-box">
        <v-icon size="48" color="primary">cloud_upload</v-icon>
        <div class="text-h6">
          {{ t('files.upload.dropHere', { folder: currentFolder || t('files.folders.allFiles') }) }}
        </div>
      </div>
    </div>

    <v-card elevation="2">
      <!-- Toolbar: title, search, filters, upload, refresh, more -->
      <div class="files-toolbar">
        <div class="d-flex align-baseline ga-2 mr-auto">
          <span class="text-h6">{{ t('files.title') }}</span>
          <span v-if="totalCount > 0" class="text-body-2 text-medium-emphasis">{{ t('files.count', totalCount) }}</span>
        </div>
        <v-text-field
          v-model="searchQuery"
          prepend-inner-icon="search"
          :placeholder="t('files.search')"
          variant="outlined"
          density="compact"
          hide-details
          clearable
          class="files-search"
        />
        <v-menu v-model="filtersOpen" :close-on-content-click="false" location="bottom end">
          <template #activator="{ props }">
            <v-btn v-bind="props" variant="outlined" data-testid="file-filters-button">
              <v-icon start>filter_list</v-icon>
              {{ t('files.filters.title') }}
              <v-badge
                v-if="activeFilterCount"
                :content="activeFilterCount"
                color="primary"
                inline
                class="ml-1"
              />
            </v-btn>
          </template>
          <v-card class="pa-4 files-filter-panel" data-testid="file-filters">
            <div v-for="key in FILE_FILTER_KEYS" :key="key" class="mb-4">
              <div class="text-overline text-medium-emphasis">{{ t(`files.filters.${ key }`) }}</div>
              <v-chip-group
                v-model="filters[key]"
                multiple
                column
                selected-class="text-primary"
                :data-testid="`file-filter-${ key }`"
              >
                <v-chip
                  v-for="option in filterItems[key]"
                  :key="option.value"
                  :value="option.value"
                  variant="outlined"
                  filter
                  size="small"
                >
                  {{ option.title }}
                </v-chip>
              </v-chip-group>
              <div v-if="!filterItems[key].length" class="text-caption text-medium-emphasis">
                {{ t('files.filters.noValues') }}
              </div>
            </div>
            <v-divider class="mb-3" />
            <div class="d-flex align-center">
              <v-btn variant="text" size="small" :disabled="!activeFilterCount" @click="clearFilters">
                {{ t('files.filters.clear') }}
              </v-btn>
              <v-spacer />
              <v-btn color="primary" size="small" @click="filtersOpen = false">
                {{ t('files.filters.show', { n: filteredFiles.length }) }}
              </v-btn>
            </div>
          </v-card>
        </v-menu>
        <v-btn color="primary" :loading="uploading" data-testid="files-upload" @click="fileInput?.click()">
          <v-icon start>upload</v-icon>
          {{ t('files.upload.button') }}
          <v-tooltip activator="parent" location="bottom">{{ t('files.upload.hint') }}</v-tooltip>
        </v-btn>
        <v-btn icon="refresh" variant="text" :loading="loading" :aria-label="t('files.refresh')" @click="loadFiles">
          <v-icon>refresh</v-icon>
          <v-tooltip activator="parent" location="bottom">{{ t('files.refresh') }}</v-tooltip>
        </v-btn>
        <v-menu location="bottom end">
          <template #activator="{ props }">
            <v-btn v-bind="props" icon variant="text" :aria-label="t('files.moreActions')" data-testid="files-more">
              <v-icon>more_vert</v-icon>
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item prepend-icon="create_new_folder" :title="t('files.folders.new')" @click="createFolder" />
            <template v-if="currentFolder">
              <v-list-item
                prepend-icon="drive_file_rename_outline"
                :title="t('files.folders.rename')"
                data-testid="folder-rename"
                @click="renameCurrentFolder"
              />
              <v-list-item
                prepend-icon="folder_delete"
                :title="t('files.folders.delete')"
                base-color="error"
                data-testid="folder-delete"
                @click="deleteCurrentFolder"
              />
            </template>
            <v-divider class="my-1" />
            <v-list-item
              prepend-icon="delete_forever"
              base-color="error"
              :disabled="!filteredFiles.length || bulkDeleting"
              :title="t(searchQuery || hasFileFilters(filters) ? 'files.bulk.deleteAllMatching' : currentFolder ? 'files.bulk.deleteAllInFolder' : 'files.bulk.deleteAll', { n: filteredFiles.length })"
              data-testid="bulk-delete-all"
              @click="deleteAllShownFiles"
            />
          </v-list>
        </v-menu>
      </div>

      <!-- Upload progress, only while uploading -->
      <div v-if="uploadProgress.length > 0" class="px-4 pb-3 d-flex flex-column ga-1">
        <v-progress-linear
          v-for="(progress, index) in uploadProgress"
          :key="index"
          :model-value="progress.percent"
          :color="progress.error ? 'error' : 'primary'"
          height="18"
          rounded
        >
          <template #default>
            <div class="text-caption">
              {{ progress.fileName }} - {{ progress.error || `${progress.percent}%` }}
            </div>
          </template>
        </v-progress-linear>
      </div>

      <!-- Active filters, only when there are some -->
      <div v-if="activeFilterCount" class="px-4 pb-3 d-flex align-center flex-wrap ga-2" data-testid="file-filters-active">
        <template v-for="key in FILE_FILTER_KEYS" :key="key">
          <v-chip
            v-for="value in filters[key]"
            :key="`${ key }-${ value }`"
            size="small"
            color="primary"
            variant="tonal"
            closable
            @click:close="removeFilter(key, value)"
          >
            <span class="text-medium-emphasis mr-1">{{ t(`files.filters.${ key }`) }}:</span>
            {{ key === 'plates' ? t(`files.filters.plates_${ value }`) : value }}
          </v-chip>
        </template>
        <v-btn variant="text" size="small" data-testid="file-filters-clear" @click="clearFilters">
          {{ t('files.filters.clear') }}
        </v-btn>
      </div>

      <v-divider />

      <!-- Selection bar replaces the folder line while files are selected -->
      <div v-if="selectedIds.length > 0" class="files-bar files-bulk-bar" data-testid="files-bulk-bar">
        <span class="font-weight-medium text-primary">{{ t('files.bulk.selected', selectedIds.length) }}</span>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          :disabled="bulkDeleting"
          data-testid="bulk-move-selected"
          @click="openMoveDialog"
        >
          <v-icon start>drive_file_move</v-icon>
          {{ t('files.move.move') }}
        </v-btn>
        <v-btn
          size="small"
          variant="tonal"
          color="error"
          :disabled="bulkDeleting"
          :loading="bulkDeleting && bulkMode === 'selected'"
          data-testid="bulk-delete-selected"
          @click="deleteSelectedFiles"
        >
          <v-icon start>delete_sweep</v-icon>
          {{ t('files.actions.delete') }}
        </v-btn>
        <v-spacer />
        <v-btn variant="text" size="small" :disabled="bulkDeleting" @click="selectedIds = []">
          {{ t('files.bulk.clearSelection') }}
        </v-btn>
      </div>

      <!-- Folder path, sub-folders and sort on one line -->
      <div v-else class="files-bar" data-testid="folder-bar">
        <div class="d-flex align-center flex-wrap ga-1">
          <v-icon size="small" class="mr-1 text-medium-emphasis">folder_open</v-icon>
          <template v-for="(crumb, idx) in breadcrumbs" :key="crumb.path">
            <span v-if="idx > 0" class="text-medium-emphasis">/</span>
            <!-- The current folder is plain text, so its name can be selected and copied -->
            <span
              v-if="crumb.path === currentFolder"
              class="px-1 text-body-2 font-weight-medium current-folder"
              data-testid="folder-current"
            >
              {{ crumb.name }}
            </span>
            <v-btn v-else size="small" variant="text" color="primary" class="px-1 text-none" @click="openFolder(crumb.path)">
              {{ crumb.name }}
            </v-btn>
          </template>
        </div>
        <v-btn
          v-for="folder in subFolders"
          :key="folder.path"
          size="small"
          variant="outlined"
          class="text-none"
          @click="openFolder(folder.path)"
        >
          <v-icon start color="primary">folder</v-icon>
          {{ folder.name }}
          <span class="ml-1 text-medium-emphasis">{{ folder.fileCount }}</span>
        </v-btn>
        <v-btn size="small" variant="tonal" data-testid="folder-create" @click="createFolder">
          <v-icon start>create_new_folder</v-icon>
          {{ t('files.folders.newShort') }}
        </v-btn>
        <v-spacer />
        <v-select
          v-model="sortChoice"
          :items="sortChoices"
          :label="t('files.sort.label')"
          density="compact"
          variant="outlined"
          hide-details
          class="files-sort"
          data-testid="files-sort"
        />
      </div>

      <v-progress-linear
        v-if="bulkDeleting"
        :model-value="bulkProgress.total ? (bulkProgress.done / bulkProgress.total) * 100 : 0"
        color="error"
        height="20"
      >
        <template #default>
          <div class="text-caption">
            {{ t('files.bulk.progress', { done: bulkProgress.done, total: bulkProgress.total }) }}
          </div>
        </template>
      </v-progress-linear>

      <v-divider />

      <v-data-table
        v-model="selectedIds"
        :headers="headers"
        :items="sortedFiles"
        :loading="loading"
        item-value="fileStorageId"
        show-select
        class="files-table"
        :loading-text="t('files.loading')"
        :no-data-text="searchQuery || activeFilterCount ? t('files.noMatches') : t('files.noData')"
        :items-per-page="25"
      >
        <template #item.thumbnail="{ item }">
          <FileThumbnailCell :file-storage-id="item.fileStorageId" :thumbnails="item.thumbnails || []"/>
        </template>

        <!-- File: name, then slicer, printer model, size, date and folder -->
        <template #item.fileName="{ item }">
          <div class="py-2">
            <div class="text-body-2 font-weight-medium file-name">
              {{ item.metadata?._originalFileName || item.fileName }}
            </div>
            <div class="d-flex flex-wrap align-center ga-1 text-caption text-medium-emphasis mt-1">
              <v-chip
                v-if="getSlicerInfo(item.metadata)"
                size="x-small"
                variant="tonal"
                label
                :color="getSlicerInfo(item.metadata)!.color"
                data-testid="file-slicer"
              >
                {{ getSlicerInfo(item.metadata)!.name }}
                <v-tooltip activator="parent" location="top">
                  {{ [getSlicerInfo(item.metadata)!.name, getSlicerInfo(item.metadata)!.version].filter(Boolean).join(' ') }}
                </v-tooltip>
              </v-chip>
              <v-chip
                v-if="item.fileFormat === '3mf' && item.metadata?.hasGcode === false"
                color="warning"
                size="x-small"
                variant="tonal"
                label
              >
                {{ t('files.notSliced') }}
                <v-tooltip activator="parent" location="top">{{ t('files.notSlicedHint') }}</v-tooltip>
              </v-chip>
              <template v-if="item.metadata?.printerModel">
                <span>{{ item.metadata.printerModel }}</span><span>·</span>
              </template>
              <span>{{ item.fileFormat.toUpperCase() }} {{ formatFileSize(item.fileSize) }}</span>
              <span>·</span>
              <span>
                {{ formatRelativeTime(item.createdAt) }}
                <v-tooltip activator="parent" location="top">{{ formatDate(item.createdAt) }}</v-tooltip>
              </span>
              <template v-if="folderOf(item) !== currentFolder">
                <span>·</span>
                <v-icon size="x-small">folder</v-icon>
                <span>{{ folderOf(item) || t('files.folders.allFiles') }}</span>
              </template>
            </div>
          </div>
        </template>

        <!-- Filament: colors, then material -->
        <template #item.material="{ item }">
          <div
            v-if="item.metadata?.filamentColors?.length"
            class="d-flex flex-wrap ga-1 mb-1"
            data-testid="filament-colors"
          >
            <v-tooltip
              v-for="(color, idx) in item.metadata.filamentColors"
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
            {{ fileFacets(item).material.join(' · ') || '-' }}
          </div>
        </template>

        <!-- Print: time and grams, then temperatures and plates -->
        <template #item.printTime="{ item }">
          <div v-if="item.metadata?.gcodePrintTimeSeconds || fileTotalGrams(item) !== null" class="print-cell">
            <div class="text-body-2 font-weight-medium">
              <template v-if="item.metadata?.gcodePrintTimeSeconds">{{ formatDuration(item.metadata.gcodePrintTimeSeconds) }}</template>
              <template v-if="item.metadata?.gcodePrintTimeSeconds && fileTotalGrams(item) !== null"> · </template>
              <template v-if="fileTotalGrams(item) !== null">
                {{ fileTotalGrams(item)!.toFixed(1) }} g
                <v-tooltip v-if="Array.isArray(item.metadata?.filamentUsedGrams)" activator="parent" location="top">
                  {{ item.metadata!.filamentUsedGrams.map((g: number | null) => (g != null ? g.toFixed(1) : '-') + ' g').join(' + ') }}
                </v-tooltip>
              </template>
            </div>
            <div class="text-caption text-medium-emphasis">
              <template v-if="item.metadata?.nozzleTemperature || item.metadata?.bedTemperature">
                {{ item.metadata?.nozzleTemperature ?? '-' }}° / {{ item.metadata?.bedTemperature ?? '-' }}° ·
              </template>
              {{ t('files.platesCount', Number(item.metadata?.totalPlates ?? 1)) }}
            </div>
          </div>
          <span v-else class="text-caption text-medium-emphasis">
            {{ item.fileFormat === '3mf' && item.metadata?.hasGcode === false ? t('files.sliceFirst') : t('files.notAnalyzed') }}
          </span>
        </template>

        <!-- Actions: queue, and the rest in a menu -->
        <template #item.actions="{ item }">
          <div class="d-flex align-center justify-end ga-1">
            <v-btn
              icon
              size="small"
              variant="tonal"
              color="primary"
              :disabled="item.fileFormat === '3mf' && item.metadata?.hasGcode === false"
              :aria-label="t('files.actions.addToQueue')"
              data-testid="file-queue"
              @click="openQueueDialog(item)"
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
                  :loading="analyzingFiles.has(item.fileStorageId) || downloadingFiles.has(item.fileStorageId)"
                  :aria-label="t('files.moreActions')"
                  data-testid="file-more"
                >
                  <v-icon>more_vert</v-icon>
                </v-btn>
              </template>
              <v-list density="compact">
                <v-list-item prepend-icon="visibility" :title="t('files.actions.viewDetails')" @click="viewFile(item)" />
                <v-list-item prepend-icon="analytics" :title="t('files.actions.analyze')" @click="analyzeFile(item)" />
                <v-list-item prepend-icon="download" :title="t('files.actions.download')" @click="downloadFile(item)" />
                <v-list-item prepend-icon="drive_file_move" :title="t('files.move.move')" @click="moveOneFile(item)" />
                <v-divider class="my-1" />
                <v-list-item
                  prepend-icon="delete"
                  base-color="error"
                  :title="t('files.actions.delete')"
                  @click="deleteFile(item)"
                />
              </v-list>
            </v-menu>
          </div>
        </template>
      </v-data-table>
    </v-card>

    <FileDetailsDialog
      v-model="detailsDialog"
      :file="selectedFile"
    />

    <v-dialog v-model="moveDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('files.move.title', selectedIds.length) }}</v-card-title>
        <v-card-text>
          <v-combobox
            v-model="moveTarget"
            :items="folderPaths"
            :label="t('files.move.destination')"
            :hint="t('files.move.hint')"
            persistent-hint
            clearable
            autofocus
            data-testid="move-target"
            @keyup.enter="moveSelectedFiles"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="moveDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" :loading="moving" data-testid="move-confirm" @click="moveSelectedFiles">{{ t('files.move.move') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <QueueFileDialog
      v-model="queueDialog"
      :file="selectedFileForQueue"
    />
  </v-container>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  FileStorageService,
  type FileMetadata,
  type VirtualDirectory
} from '@/backend/file-storage.service'
import {
  ROOT_FOLDER,
  allFolderPaths,
  childFolders,
  folderBreadcrumbs,
  folderName,
  folderOf,
  isInFolder,
  joinFolder,
  parentFolder,
  validateFolderName
} from '@/utils/virtual-folders.util'
import { usePrinterStore } from '@/store/printer.store'
import { useSnackbar } from '@/shared/snackbar.composable'
import { formatFileSize } from '@/utils/file-size.util'
import { formatDate, formatRelativeTime, formatDuration } from '@/utils/date-time.utils'
import { getSlicerInfo } from '@/shared/slicer-info.util'
import {
  FILE_FILTER_KEYS,
  FILE_SORTS,
  fileFacets,
  isFileSort,
  sortFiles,
  type FileSort,
  fileFilterOptions,
  fileFiltersFromQuery,
  fileFiltersToQuery,
  fileTotalGrams,
  hasFileFilters,
  matchesFileFilters,
  type FileFilterKey,
  type FileFilters
} from '@/utils/file-filters.util'
import { useRoute, useRouter } from 'vue-router'
import FileDetailsDialog from './FileDetailsDialog.vue'
import QueueFileDialog from './QueueFileDialog.vue'

const { t } = useI18n()
const snackbar = useSnackbar()
const printerStore = usePrinterStore()

const files = ref<FileMetadata[]>([])
const loading = ref(false)
const searchQuery = ref('')
const detailsDialog = ref(false)
const selectedFile = ref<FileMetadata | null>(null)
const queueDialog = ref(false)
const selectedFileForQueue = ref<FileMetadata | null>(null)
const uploading = ref(false)
const isDragging = ref(false)
const dragDepth = ref(0)
const uploadProgress = ref<
  Array<{ fileName: string; percent: number; error?: string }>
>([])
const fileInput = ref<HTMLInputElement | null>(null)
const analyzingFiles = ref<Set<string>>(new Set())
const selectedIds = ref<string[]>([])
const bulkDeleting = ref(false)
const bulkMode = ref<'selected' | 'all' | null>(null)
const bulkProgress = ref({ done: 0, total: 0 })

// Four blocks instead of one column per value; sorting is done by the "Sort by" select
const headers = computed(() => [
  { title: '', key: 'thumbnail', sortable: false, width: '72px' },
  { title: t('files.headers.file'), key: 'fileName', sortable: false },
  { title: t('files.headers.filament'), key: 'material', sortable: false, width: '170px' },
  { title: t('files.headers.print'), key: 'printTime', sortable: false, width: '200px' },
  { title: t('files.headers.actions'), key: 'actions', sortable: false, align: 'end' as const, width: '110px' }
])

const totalCount = computed(() => files.value.length)

const directories = ref<VirtualDirectory[]>([])
const currentFolder = ref(ROOT_FOLDER)
const moveDialog = ref(false)
const moveTarget = ref<string | null>(null)
const moving = ref(false)

const filePaths = computed(() => files.value.map(folderOf))
const folderPaths = computed(() => allFolderPaths(filePaths.value, directories.value.map((d) => d.path)))
const subFolders = computed(() => childFolders(currentFolder.value, folderPaths.value, filePaths.value))
const breadcrumbs = computed(() => folderBreadcrumbs(currentFolder.value))

// Filters, kept in the address so they survive a reload (?material=PLA&model=U1)
const route = useRoute()
const router = useRouter()
const filters = reactive<FileFilters>(fileFiltersFromQuery(route.query))
const filterOptions = computed(() => fileFilterOptions(files.value))
const filterItems = computed(() =>
  Object.fromEntries(
    FILE_FILTER_KEYS.map((key) => [
      key,
      // Selected values stay in the list even when no file has them any more
      [
        ...filterOptions.value[key],
        ...(filters[key] as string[])
          .filter((value) => !filterOptions.value[key].some((o) => o.value === value))
          .map((value) => ({ value, count: 0 }))
      ].map((option) => ({
        value: option.value,
        title: `${ key === 'plates' ? t(`files.filters.plates_${ option.value }`) : option.value } (${ option.count })`
      }))
    ])
  ) as Record<FileFilterKey, Array<{ value: string; title: string }>>
)
const clearFilters = () => {
  for (const key of FILE_FILTER_KEYS) filters[key] = []
}
const removeFilter = (key: FileFilterKey, value: string) => {
  filters[key] = (filters[key] as string[]).filter((v) => v !== value) as any
}
const filtersOpen = ref(false)
const activeFilterCount = computed(() => FILE_FILTER_KEYS.reduce((n, key) => n + filters[key].length, 0))

// Sort, kept in the address with the filters (?sort=time)
const sortChoice = ref<FileSort>(isFileSort(route.query.sort) ? route.query.sort : 'created')
const sortChoices = computed(() => FILE_SORTS.map((value) => ({ value, title: t(`files.sort.${ value }`) })))
const sortedFiles = computed(() => sortFiles(filteredFiles.value, sortChoice.value))
watch(sortChoice, (value) => {
  const query = { ...route.query }
  if (value === 'created') delete query.sort
  else query.sort = value
  router.replace({ query }).catch(() => undefined)
})
watch(
  () => FILE_FILTER_KEYS.map((key) => filters[key].join('\u0000')).join('|'),
  () => {
    selectedIds.value = []
    router.replace({ query: fileFiltersToQuery(route.query, filters) }).catch(() => undefined)
  }
)

// Without a search or filter only the files directly in the current folder are shown;
// a search or filter also looks inside its sub-folders.
const filesInView = computed(() =>
  searchQuery.value || hasFileFilters(filters)
    ? files.value.filter((file) => isInFolder(folderOf(file), currentFolder.value))
    : files.value.filter((file) => folderOf(file) === currentFolder.value)
)

const filteredFiles = computed(() => {
  const filtered = hasFileFilters(filters)
    ? filesInView.value.filter((file) => matchesFileFilters(file, filters))
    : filesInView.value
  if (!searchQuery.value) {
    return filtered
  }
  const query = searchQuery.value.toLowerCase()
  return filtered.filter(
    (file) =>
      file.fileName.toLowerCase().includes(query) ||
      file.fileHash.toLowerCase().includes(query) ||
      file.fileStorageId.toLowerCase().includes(query)
  )
})

onMounted(async () => {
  await loadFiles()
  await printerStore.loadPrinters()
})

const loadFiles = async () => {
  loading.value = true
  try {
    const [response] = await Promise.all([FileStorageService.listFiles(), loadDirectories()])
    files.value = response.files
  } catch (error) {
    console.error('Failed to load files:', error)
    snackbar.error(t('files.loadFailed'))
  } finally {
    loading.value = false
  }
}

const loadDirectories = async () => {
  try {
    directories.value = (await FileStorageService.listVirtualDirectories()).directories
  } catch (error) {
    // Servers without virtual directory support: folders only come from file paths
    console.debug('Failed to load virtual directories:', error)
    directories.value = []
  }
}

const openFolder = (path: string) => {
  currentFolder.value = path
  selectedIds.value = []
}

const askFolderName = (message: string, current = ''): string | null => {
  const name = prompt(message, current)
  if (name === null) return null
  const error = validateFolderName(name)
  if (error) {
    snackbar.error(error)
    return null
  }
  return name.trim()
}

const createFolder = async () => {
  const name = askFolderName(currentFolder.value ? t('files.folders.promptNewInside', { folder: currentFolder.value }) : t('files.folders.promptNew'))
  if (!name) return
  const path = joinFolder(currentFolder.value, name)
  if (folderPaths.value.includes(path)) {
    snackbar.error(t('files.folders.alreadyExists', { path }))
    return
  }
  try {
    await FileStorageService.createVirtualDirectory(path)
    await loadDirectories()
    snackbar.info(t('files.folders.created', { path }))
  } catch (error) {
    console.error('Failed to create folder:', error)
    snackbar.error(t('files.folders.createFailed'))
  }
}

const renameCurrentFolder = async () => {
  const from = currentFolder.value
  const name = askFolderName(t('files.folders.promptRename', { folder: from }), folderName(from))
  if (!name || name === folderName(from)) return
  const to = joinFolder(parentFolder(from), name)
  try {
    const result = await FileStorageService.renameVirtualDirectory(from, to)
    currentFolder.value = to
    await loadFiles()
    snackbar.info(t('files.folders.renamed', { path: to, n: result.movedFiles }, result.movedFiles))
  } catch (error: any) {
    console.error('Failed to rename folder:', error)
    snackbar.error(error?.response?.status === 409 ? t('files.folders.alreadyExists', { path: to }) : t('files.folders.renameFailed'))
  }
}

const deleteCurrentFolder = async () => {
  const folder = currentFolder.value
  const fileCount = files.value.filter((file) => isInFolder(folderOf(file), folder)).length
  if (fileCount > 0) {
    snackbar.error(t('files.folders.notEmpty', { folder, n: fileCount }, fileCount))
    return
  }
  if (!confirm(t('files.folders.confirmDelete', { folder }))) return

  const marker = directories.value.find((d) => d.path === folder)
  try {
    if (marker) {
      await FileStorageService.deleteVirtualDirectory(marker.markerId)
    }
    openFolder(parentFolder(folder))
    await loadDirectories()
    snackbar.info(t('files.folders.deleted', { folder }))
  } catch (error) {
    console.error('Failed to delete folder:', error)
    snackbar.error(t('files.folders.deleteFailed'))
  }
}

// Moving one file from its menu uses the move dialog with only that file selected
const movingOne = ref(false)
const moveOneFile = (file: FileMetadata) => {
  selectedIds.value = [file.fileStorageId]
  movingOne.value = true
  openMoveDialog()
}
watch(moveDialog, (open) => {
  if (!open && movingOne.value) {
    movingOne.value = false
    selectedIds.value = []
  }
})

const openMoveDialog = () => {
  moveTarget.value = currentFolder.value || null
  moveDialog.value = true
}

const moveSelectedFiles = async () => {
  const ids = [...selectedIds.value]
  if (ids.length === 0 || moving.value) return

  const target = (moveTarget.value ?? '').trim().replace(/^\/+|\/+$/g, '')
  const invalid = target ? target.split('/').map(validateFolderName).find((e) => e) : null
  if (invalid) {
    snackbar.error(invalid)
    return
  }

  moving.value = true
  try {
    const result = await FileStorageService.moveFiles(ids, target)
    moveDialog.value = false
    selectedIds.value = []
    await loadFiles()
    const destination = target || t('files.folders.allFiles')
    if (result.failedCount > 0) {
      snackbar.error(t('files.move.movedWithFailures', { n: result.successCount, destination, failed: result.failedCount }))
    } else {
      snackbar.info(t('files.move.moved', { n: result.successCount, destination }, result.successCount))
    }
  } catch (error) {
    console.error('Failed to move files:', error)
    snackbar.error(t('files.move.failed'))
  } finally {
    moving.value = false
  }
}

const viewFile = (file: FileMetadata) => {
  selectedFile.value = file
  detailsDialog.value = true
}

const deleteFile = async (file: FileMetadata) => {
  if (!confirm(t('files.confirmDelete', { name: file.metadata?._originalFileName || file.fileName }))) {
    return
  }

  try {
    await FileStorageService.deleteFile(file.fileStorageId)
    snackbar.info(t('files.deleted'))
    await loadFiles()
  } catch (error) {
    console.error('Failed to delete file:', error)
    snackbar.error(t('files.deleteFailed'))
  }
}

const BULK_DELETE_CONCURRENCY = 4

const deleteFilesInBulk = async (ids: string[]) => {
  if (ids.length === 0) return

  bulkDeleting.value = true
  bulkProgress.value = { done: 0, total: ids.length }
  const failed: string[] = []
  const queue = [...ids]

  const worker = async () => {
    while (queue.length > 0) {
      const id = queue.shift()!
      try {
        await FileStorageService.deleteFile(id)
      } catch (error) {
        console.error(`Failed to delete file ${id}:`, error)
        failed.push(id)
      } finally {
        bulkProgress.value.done++
      }
    }
  }

  try {
    await Promise.all(
      Array.from({ length: Math.min(BULK_DELETE_CONCURRENCY, ids.length) }, worker)
    )
  } finally {
    bulkDeleting.value = false
    bulkMode.value = null
  }

  const deleted = ids.length - failed.length
  if (failed.length === 0) {
    snackbar.info(t('files.bulk.deleted', { n: deleted }, deleted))
  } else {
    snackbar.error(t('files.bulk.deletedWithFailures', { n: deleted, failed: failed.length }))
  }

  // Keep only the failed ones selected so they can be retried
  selectedIds.value = failed
  await loadFiles()
}

const deleteSelectedFiles = async () => {
  const ids = [...selectedIds.value]
  if (ids.length === 0) return
  if (!confirm(t('files.bulk.confirmSelected', { n: ids.length }, ids.length))) {
    return
  }
  bulkMode.value = 'selected'
  await deleteFilesInBulk(ids)
}

const deleteAllShownFiles = async () => {
  const ids = filteredFiles.value.map((f) => f.fileStorageId)
  if (ids.length === 0) return
  // With a search or filters only what is shown is deleted, and the question says what that is
  const matching = [searchQuery.value, ...FILE_FILTER_KEYS.flatMap((key) => filters[key] as string[])]
    .filter(Boolean)
    .join(', ')
  const question = matching
    ? t('files.bulk.confirmMatching', { n: ids.length, query: matching })
    : currentFolder.value
      ? t('files.bulk.confirmFolder', { n: ids.length, folder: currentFolder.value })
      : t('files.bulk.confirmAll', { n: ids.length })
  if (!confirm(question)) {
    return
  }
  bulkMode.value = 'all'
  await deleteFilesInBulk(ids)
}

const downloadingFiles = ref<Set<string>>(new Set())

const downloadFile = async (file: FileMetadata) => {
  if (downloadingFiles.value.has(file.fileStorageId)) {
    return
  }

  downloadingFiles.value.add(file.fileStorageId)
  try {
    await FileStorageService.downloadFile(
      file.fileStorageId,
      file.metadata?._originalFileName || file.fileName
    )
  } catch (error) {
    console.error('Failed to download file:', error)
    snackbar.error(t('files.downloadFailed'))
  } finally {
    downloadingFiles.value.delete(file.fileStorageId)
  }
}

const analyzeFile = async (file: FileMetadata) => {
  if (analyzingFiles.value.has(file.fileStorageId)) {
    return
  }

  analyzingFiles.value.add(file.fileStorageId)

  try {
    const result = await FileStorageService.analyzeFile(file.fileStorageId)
    snackbar.info(t('files.analysisComplete', { n: result.thumbnailCount }, result.thumbnailCount))

    await loadFiles()
  } catch (error) {
    console.error('Failed to analyze file:', error)
    snackbar.error(t('files.analyzeFailed'))
  } finally {
    analyzingFiles.value.delete(file.fileStorageId)
  }
}

const handleDragOver = (e: DragEvent) => {
  if (isFileDrag(e)) e.preventDefault()
}

const isFileDrag = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')

const handleDragEnter = (e: DragEvent) => {
  if (!isFileDrag(e)) return
  e.preventDefault()
  dragDepth.value++
  if (dragDepth.value === 1) {
    isDragging.value = true
  }
}

const handleDragLeave = (e: DragEvent) => {
  if (!isFileDrag(e)) return
  e.preventDefault()
  dragDepth.value = Math.max(0, dragDepth.value - 1)
  if (dragDepth.value === 0) {
    isDragging.value = false
  }
}

const handleDrop = async (e: DragEvent) => {
  if (!isFileDrag(e)) return
  e.preventDefault()
  dragDepth.value = 0
  isDragging.value = false
  const droppedFiles = Array.from(e.dataTransfer?.files || [])
  await uploadFiles(droppedFiles)
}

const handleFileSelect = async (e: Event) => {
  const target = e.target as HTMLInputElement
  const selectedFiles = Array.from(target.files || [])
  await uploadFiles(selectedFiles)

  if (fileInput.value) {
    fileInput.value.value = ''
  }
}

const uploadFiles = async (filesToUpload: File[]) => {
  if (filesToUpload.length === 0) return

  uploading.value = true
  uploadProgress.value = filesToUpload.map((f) => ({
    fileName: f.name,
    percent: 0
  }))

  for (let i = 0; i < filesToUpload.length; i++) {
    const file = filesToUpload[i]
    try {
      // Upload to the file upload endpoint using service
      const uploaded = await FileStorageService.uploadFile(file)
      if (currentFolder.value && uploaded?.fileStorageId) {
        await FileStorageService.moveFiles([uploaded.fileStorageId], currentFolder.value)
      }

      uploadProgress.value[i].percent = 100
      snackbar.info(t('files.upload.uploaded', { name: file.name }))
    } catch (error) {
      console.error(`Failed to upload ${file.name}:`, error)
      uploadProgress.value[i].error = t('files.upload.failedShort')
      uploadProgress.value[i].percent = 100
      snackbar.error(t('files.upload.failed', { name: file.name }))
    }
  }

  uploading.value = false

  // Reload files after upload
  setTimeout(() => {
    uploadProgress.value = []
    loadFiles()
  }, 2000)
}

const openQueueDialog = (file: FileMetadata) => {
  selectedFileForQueue.value = file
  queueDialog.value = true
}
</script>

<style scoped>
.files-page {
  position: relative;
}

.files-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 14px 16px;
}

.files-search {
  flex: 0 1 300px;
  min-width: 200px;
}

.files-filter-panel {
  width: min(480px, calc(100vw - 32px));
}

.files-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 16px;
  min-height: 60px;
}

.files-bulk-bar {
  background: rgba(var(--v-theme-primary), 0.1);
}

.files-sort {
  flex: 0 0 220px;
}

.file-name {
  overflow-wrap: anywhere;
  user-select: text;
}

.drop-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  place-items: center;
  background: rgba(var(--v-theme-background), 0.75);
  pointer-events: none;
}

.drop-overlay-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 48px;
  border: 2px dashed rgb(var(--v-theme-primary));
  border-radius: 16px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-primary));
}

.file-filter {
  min-width: 170px;
  max-width: 260px;
}

.current-folder {
  user-select: text;
  cursor: text;
}

.files-table {
  background-color: transparent;
}

.filament-color-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid rgba(var(--v-border-color), 0.6);
}

.upload-drop-zone {
  transition: all 0.3s ease;
  border: 2px dashed transparent;
}

.upload-drop-zone.drag-over {
  border-color: rgb(var(--v-theme-primary));
  background-color: rgba(var(--v-theme-primary), 0.05);
  transform: scale(1.01);
}
</style>
