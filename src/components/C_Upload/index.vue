<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-27
 * @Description: 增强型上传组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-upload"
    :style="themeStyle"
  >
    <!-- 上传区域 -->
    <UploadArea
      ref="uploadAreaRef"
      :accept="props.accept"
      :multiple="props.multiple"
      :directory="props.directory"
      :disabled="props.disabled"
      :draggable="props.draggable"
      :pasteable="props.pasteable"
      :tip="props.tip"
      @files="handleFiles"
    >
      <slot name="area" />
    </UploadArea>

    <!-- 总进度条 -->
    <div
      v-if="showTotalProgress"
      class="c-upload__total-progress"
    >
      <div class="c-upload__total-label">
        <span>{{ t('upload.totalProgress') }}</span>
        <span>{{ totalPercent }}%</span>
      </div>
      <NProgress
        :percentage="totalPercent"
        :height="6"
        :border-radius="3"
        :show-indicator="false"
        status="success"
      />
    </div>

    <!-- 图片预览模式 -->
    <ImagePreview
      v-if="props.listType === 'image'"
      :file-list="fileList"
      :disabled="props.disabled"
      @remove="handleRemove"
      @retry="handleRetry"
    />

    <!-- 文件列表模式 -->
    <FileList
      v-else-if="props.showFileList && fileList.length > 0"
      :file-list="fileList"
      :show-thumbnail="props.showThumbnail"
      :disabled="props.disabled"
      @remove="handleRemove"
      @retry="handleRetry"
    />
  </div>
</template>

<script setup lang="ts">
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { useUploadLocale } from './locale'
  import { ref, computed, watch } from 'vue'
  import { NProgress } from 'naive-ui'
  import type {
    UploadProps,
    UploadExpose,
    UploadEmits,
    UploadFileItem,
  } from './types'
  import { DEFAULT_CHUNK_SIZE, DEFAULT_CONCURRENCY } from './constants'
  import { useUploadCore } from './composables/useUploadCore'
  import UploadArea from './components/UploadArea.vue'
  import FileList from './components/FileList.vue'
  import ImagePreview from './components/ImagePreview.vue'

  const themeStyle = useComponentTheme()
  const { t } = useUploadLocale()

  const props = withDefaults(defineProps<UploadProps>(), {
    action: '',
    headers: () => ({}),
    data: () => ({}),
    multiple: false,
    directory: false,
    accept: '',
    maxSize: 0,
    maxCount: 0,
    disabled: false,
    draggable: true,
    pasteable: false,
    chunked: false,
    chunkSize: DEFAULT_CHUNK_SIZE,
    concurrency: DEFAULT_CONCURRENCY,
    showFileList: true,
    listType: 'text',
    showThumbnail: true,
    tip: '',
    defaultFileList: () => [],
  })

  const emit = defineEmits<UploadEmits>()

  const uploadAreaRef = ref<InstanceType<typeof UploadArea>>()

  const {
    fileList,
    totalPercent,
    addFiles,
    removeFile,
    replaceFileList,
    startUpload,
    pauseAll,
    resumeAll,
    retryFile,
    processFile,
    getSuccessList,
  } = useUploadCore(props)

  // ─── 是否显示总进度 ──────────────────────────

  const showTotalProgress = computed(() => {
    return fileList.value.some(
      f =>
        f.status === 'uploading' ||
        f.status === 'hashing' ||
        f.status === 'validating'
    )
  })

  const snapshotFile = (file: UploadFileItem): UploadFileItem => ({ ...file })
  const snapshotList = (): UploadFileItem[] => fileList.value.map(snapshotFile)

  // ─── 文件接收处理 ─────────────────────────────

  /** 处理接收到的文件 */
  function handleFiles(files: File[]) {
    if (props.disabled) return
    const list = fileList.value
    // 单选限制一次输入；显式目录模式仍接收一批文件。
    const selected =
      props.multiple || props.directory ? files : files.slice(0, 1)
    const maxCount = Math.trunc(Number(props.maxCount))
    const available = maxCount > 0 ? maxCount - list.length : selected.length
    if (selected.length > available) emit('exceed', files, snapshotList())
    if (available <= 0 || fileList.value !== list) return

    const items = addFiles(
      selected.length > available ? selected.slice(0, available) : selected
    )
    for (const item of items) {
      previousStates.set(item.uid, {
        status: item.status,
        percent: item.percent,
      })
    }

    // 自动上传
    items.forEach(file => void processFile(file))
  }

  // ─── 移除 & 重试 ─────────────────────────────

  /** 移除文件 */
  function handleRemove(uid: string) {
    if (props.disabled) return
    const list = fileList.value
    const file = list.find(f => f.uid === uid)
    if (file) {
      emit('remove', snapshotFile(file))
      // remove 监听器可以同步换单，旧 uid 不应删除新列表中的附件。
      if (list === fileList.value) removeFile(uid)
    }
  }

  /** 重试上传 */
  function handleRetry(uid: string) {
    if (props.disabled) return
    retryFile(uid)
  }

  // ─── 监听文件状态变化触发事件 ─────────────────

  type UploadState = Pick<UploadFileItem, 'status' | 'percent'>
  const previousStates = new Map<string, UploadState>(
    fileList.value.map(file => [
      file.uid,
      { status: file.status, percent: file.percent },
    ])
  )
  let finishEmitted = false

  // 状态事件允许同步换单，旧监听任务必须在下一次读写前确认列表身份。
  function publishFileTransition(list: UploadFileItem[], file: UploadFileItem) {
    const previous = previousStates.get(file.uid)
    if (!previous) return true
    if (previous.percent !== file.percent) {
      emit('progress', snapshotFile(file), file.percent)
      if (list !== fileList.value) return false
    }
    if (previous.status !== file.status) {
      switch (file.status) {
        case 'success':
        case 'instant':
          emit('success', snapshotFile(file), file.response)
          break
        case 'error':
          emit(
            'error',
            snapshotFile(file),
            new Error(file.error || t('upload.status.error'))
          )
          break
      }
    }
    return list === fileList.value
  }

  watch(
    fileList,
    list => {
      const currentUids = new Set(list.map(file => file.uid))
      previousStates.forEach((_state, uid) => {
        if (!currentUids.has(uid)) previousStates.delete(uid)
      })

      for (const file of list) {
        if (!publishFileTransition(list, file)) return
        previousStates.set(file.uid, {
          status: file.status,
          percent: file.percent,
        })
      }

      // 检查是否全部完成
      const allDone =
        list.length > 0 &&
        list.every(
          f =>
            f.status === 'success' ||
            f.status === 'instant' ||
            f.status === 'error'
        )
      const finishedNow = allDone && !finishEmitted
      finishEmitted = allDone
      if (finishedNow) emit('finish', snapshotList())
      if (list !== fileList.value) return
      // 传递新快照，让自定义队列同步暂停、恢复、进度及最终状态。
      emit('change', snapshotList())
    },
    { deep: true }
  )

  // ─── Expose ──────────────────────────────────

  function replaceAttachments(files: readonly UploadFileItem[]) {
    uploadAreaRef.value?.invalidatePendingInput()
    previousStates.clear()
    // 回显附件属于新记录，不能算作刚完成的上传。
    finishEmitted = true
    replaceFileList(files)
  }

  defineExpose<UploadExpose>({
    selectFiles: () => uploadAreaRef.value?.triggerSelect(),
    startUpload: () => {
      if (!props.disabled) startUpload()
    },
    pauseAll,
    resumeAll: () => {
      if (!props.disabled) resumeAll()
    },
    clearAll: () => replaceAttachments([]),
    replaceFileList: replaceAttachments,
    removeFile: handleRemove,
    retryFile: handleRetry,
    getFileList: snapshotList,
    getSuccessList: () => getSuccessList().map(snapshotFile),
    /** 总体进度 */
    get totalPercent() {
      return totalPercent.value
    },
  })
</script>

<style scoped lang="scss">
  .c-upload {
    --c-upload-progress-bg: var(--c-bg-body, var(--c-theme-bg-body, #fff));
    --c-upload-progress-border: var(--c-border, var(--c-theme-border, #e5e7eb));
    --c-upload-progress-radius: 8px;
    --c-upload-label-color: var(--c-text-3, var(--c-theme-text-3, #999));
    --c-upload-label-size: 12px;

    width: 100%;

    &__total-progress {
      margin-top: 12px;
      padding: 8px 12px;
      border-radius: var(--c-upload-progress-radius);
      background: var(--c-upload-progress-bg);
      border: 1px solid var(--c-upload-progress-border);
    }

    &__total-label {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
      font-size: var(--c-upload-label-size);
      color: var(--c-upload-label-color);
    }
  }
</style>
