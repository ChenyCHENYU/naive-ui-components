<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-07-01
 * @Description: 文件预览组件（PDF/Word/Excel）
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->

<template>
  <div
    class="c-file-preview-wrapper"
    :style="themeStyle"
  >
    <!-- 文件信息卡片模式 -->
    <div
      v-if="props.show === undefined && !autoPreview && !inline"
      class="file-info-card"
    >
      <div class="file-info">
        <div class="file-icon">
          <C_Icon
            :name="fileConfig.icon"
            :size="40"
            :color="fileConfig.color"
          />
        </div>

        <div class="file-details">
          <div class="file-name">
            <ElText
              truncated
              :title="displayFileName"
              style="max-width: 250px"
              >{{ displayFileName }}</ElText
            >
            <ElTag
              :type="tagType"
              size="small"
            >
              {{ fileType.toUpperCase() }}
            </ElTag>
          </div>

          <div class="file-meta">
            <span class="file-size">{{ formatFileSize(fileSize) }}</span>
          </div>
        </div>

        <div class="file-actions">
          <ElButton
            type="primary"
            @click="visible = true"
          >
            <template #icon><C_Icon name="ic:outline-visibility" /></template>
            预览
          </ElButton>

          <ElButton
            plain
            @click="downloadFile"
          >
            <template #icon><C_Icon name="ic:outline-download" /></template>
            下载
          </ElButton>
        </div>
      </div>
    </div>

    <div
      v-if="inline"
      class="c-file-preview-inline"
    >
      <ElResult
        v-if="!hasSource"
        icon="info"
        title="暂无预览文件"
        sub-title="选择文件后即可预览"
      />
      <div
        v-else-if="loading || error"
        class="status-container"
        role="status"
      >
        <div
          v-if="loading"
          v-loading="true"
          class="preview-loading"
          element-loading-text="正在加载文档…"
          aria-label="正在加载文档"
        />
        <ElResult
          v-else
          icon="error"
          title="预览失败"
          :sub-title="error"
          ><template #extra
            ><ElButton
              size="small"
              @click="loadFile"
              >重试</ElButton
            ></template
          ></ElResult
        >
      </div>
      <PdfViewer
        v-else-if="fileType === 'pdf'"
        :pdf-url="pdfUrl"
        :total-pages="pdfTotalPages"
      />
      <WordViewer
        v-else-if="fileType === 'word'"
        :content="wordContent"
        :headings="wordHeadings"
      />
      <ExcelViewer
        v-else-if="fileType === 'excel'"
        :sheets="excelSheets"
        @reload="loadFile"
      />
      <ElResult
        v-else
        icon="warning"
        title="不支持的文件格式"
        sub-title="支持 PDF、DOCX、XLSX 和 XLS 文件"
      />
    </div>
    <!-- 模态框预览 -->
    <ElDialog
      v-if="!inline"
      v-model="visible"
      class="c-file-preview-dialog"
      header-class="c-file-preview-dialog-header"
      body-class="c-file-preview-dialog-body"
      :title="displayFileName"
      :close-on-click-modal="false"
      :show-close="false"
      width="min(1200px, calc(100vw - 24px))"
      align-center
      append-to-body
      destroy-on-close
    >
      <div
        ref="modalContainer"
        class="modal-container"
        :style="themeStyle"
      >
        <!-- 自定义头部 -->
        <div class="modal-header">
          <div class="modal-title">
            <C_Icon
              :name="fileConfig.icon"
              :size="20"
              :color="fileConfig.color"
            />
            <span :title="displayFileName">{{ displayFileName }}</span>
          </div>
          <div class="modal-actions">
            <ElButton
              size="small"
              plain
              @click="downloadFile"
            >
              <template #icon><C_Icon name="ic:outline-download" /></template>
              下载
            </ElButton>
            <ElButton
              size="small"
              plain
              aria-label="关闭预览"
              @click="visible = false"
            >
              <template #icon><C_Icon name="ic:outline-close" /></template>
            </ElButton>
          </div>
        </div>

        <!-- 预览内容 -->
        <div class="modal-content">
          <!-- 文件信息头部 -->
          <div class="preview-header">
            <div class="preview-header-row">
              <div class="preview-meta">
                <ElTag
                  :type="tagType"
                  size="small"
                >
                  <C_Icon
                    class="preview-action-icon"
                    :name="fileConfig.icon"
                  />
                  {{ fileType.toUpperCase() }}
                </ElTag>
                <ElText
                  truncated
                  :title="displayFileName"
                  >{{ displayFileName }}</ElText
                >
                <span class="text-sm text-gray-500">{{
                  formatFileSize(fileSize)
                }}</span>
              </div>

              <div class="flex gap-2">
                <ElButton
                  size="small"
                  plain
                  :disabled="loading"
                  @click="loadFile"
                >
                  <template #icon
                    ><C_Icon name="ic:outline-refresh"
                  /></template>
                  刷新
                </ElButton>
                <ElButton
                  size="small"
                  type="primary"
                  @click="toggleFullscreen"
                >
                  <template #icon>
                    <C_Icon
                      :name="
                        isFullscreen
                          ? 'ic:outline-fullscreen-exit'
                          : 'ic:outline-fullscreen'
                      "
                    />
                  </template>
                  {{ isFullscreen ? '退出全屏' : '全屏' }}
                </ElButton>
              </div>
            </div>
          </div>

          <!-- 预览内容区域 -->
          <div class="preview-content">
            <!-- 加载和错误状态 -->
            <ElResult
              v-if="!hasSource"
              icon="info"
              title="暂无预览文件"
              sub-title="选择文件后即可预览"
            />
            <template v-else-if="loading || error">
              <div class="status-container">
                <div
                  v-if="loading"
                  v-loading="true"
                  class="preview-loading"
                  role="status"
                  :element-loading-text="loadingLabel"
                  :aria-label="loadingLabel"
                />
                <ElResult
                  v-else
                  icon="error"
                  title="预览失败"
                  :sub-title="error"
                >
                  <template #extra>
                    <ElButton @click="loadFile">重试</ElButton>
                  </template>
                </ElResult>
              </div>
            </template>

            <!-- 文件预览 — 委托给子组件 -->
            <template v-else>
              <PdfViewer
                v-if="fileType === 'pdf'"
                :pdf-url="pdfUrl"
                :total-pages="pdfTotalPages"
              />

              <WordViewer
                v-else-if="fileType === 'word'"
                :content="wordContent"
                :headings="wordHeadings"
              />

              <ExcelViewer
                v-else-if="fileType === 'excel'"
                :sheets="excelSheets"
                @reload="loadFile"
              />

              <!-- 不支持的文件类型 -->
              <ElResult
                v-else
                icon="warning"
                title="不支持的文件格式"
                :sub-title="`暂不支持预览 ${fileType.toUpperCase()} 格式文件`"
              />
            </template>
          </div>
        </div>
      </div>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { C_Icon } from '../C_Icon'
  import { computed, ref, toRefs, watch } from 'vue'
  import {
    ElButton,
    ElText,
    ElTag,
    ElDialog,
    ElResult,
    ElLoadingDirective as vLoading,
  } from 'element-plus'
  import { formatFileSize } from './data'
  import PdfViewer from './components/PdfViewer/index.vue'
  import WordViewer from './components/WordViewer/index.vue'
  import ExcelViewer from './components/ExcelViewer/index.vue'
  import type { FilePreviewProps } from './types'
  import { useInteractiveFilePreview } from './composables/useFilePreview'
  import { useFullscreen } from './composables/useFullscreen'

  defineOptions({ name: 'C_FilePreview' })

  const themeStyle = useElementComponentTheme()

  const props = withDefaults(defineProps<FilePreviewProps>(), {
    fileName: '未知文件',
    autoPreview: false,
    inline: false,
    show: undefined,
  })

  const {
    file,
    url,
    fileName: propFileName,
    autoPreview,
    inline,
    previewLimits,
  } = toRefs(props)

  const emit = defineEmits<{
    preview: [file: File | string]
    download: [file: File | string]
    'update:show': [show: boolean]
  }>()

  /* ==================== Composables ==================== */
  const {
    loading,
    error,
    fileSize,
    showModal,
    hasSource,
    pdfUrl,
    pdfTotalPages,
    wordContent,
    wordHeadings,
    excelSheets,
    displayFileName,
    fileType,
    fileConfig,
    loadFile,
    loadPreview,
    downloadFile,
    clearPreview,
  } = useInteractiveFilePreview(
    { file, url, fileName: propFileName, previewLimits },
    emit
  )

  const tagType = computed(() => {
    const type = fileConfig.value.tagType
    if (type === 'default') return 'info'
    return type === 'error' ? 'danger' : type
  })
  const loadingLabel = computed(
    () => `正在加载${fileType.value.toUpperCase()}文件…`
  )

  const visible = computed({
    get: () => props.show ?? showModal.value,
    set: show => {
      if (show === visible.value) return
      if (props.show === undefined) showModal.value = show
      emit('update:show', show)
    },
  })
  const modalContainer = ref<HTMLElement>()
  const { isFullscreen, toggleFullscreen, exitFullscreen } =
    useFullscreen(modalContainer)

  const source = computed(() => [
    file.value,
    url.value,
    propFileName.value,
    props.previewLimits?.maxBytes,
    props.previewLimits?.maxCells,
  ])
  const presentation = computed(() =>
    inline.value ? 'inline' : visible.value ? 'modal' : 'hidden'
  )
  const autoOpen = computed(() => props.show === undefined && autoPreview.value)

  watch(
    [source, presentation, autoOpen],
    ([currentSource, mode, auto], [previousSource, previousMode, wasAuto]) => {
      if (typeof window === 'undefined') return
      const sourceChanged = currentSource !== previousSource
      const modeChanged = mode !== previousMode
      if (modeChanged && previousMode === 'modal') exitFullscreen()
      if (mode === 'hidden') {
        syncHiddenPreview(previousMode, sourceChanged, auto !== wasAuto)
        return
      }
      if (!hasSource.value) return
      if (modeChanged && mode === 'modal') void loadPreview()
      else if (modeChanged || sourceChanged) void loadFile()
    },
    { immediate: true }
  )

  function syncHiddenPreview(
    previousMode: typeof presentation.value | undefined,
    sourceChanged: boolean,
    autoChanged: boolean
  ): void {
    if (
      sourceChanged ||
      previousMode === 'modal' ||
      previousMode === 'inline'
    ) {
      releasePreview(sourceChanged)
    }
    // 自动预览只响应新文件或模式变化，关闭后不重新打开同一文件。
    const autoRequested =
      autoChanged || sourceChanged || previousMode === 'inline'
    if (autoOpen.value && autoRequested && hasSource.value) visible.value = true
  }

  // 释放文档资源后，文件卡片仍可显示已知大小。
  function releasePreview(sourceChanged: boolean): void {
    const knownSize = fileSize.value
    clearPreview()
    fileSize.value = file.value?.size ?? (sourceChanged ? 0 : knownSize)
  }
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
