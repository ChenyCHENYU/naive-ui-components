import { createUploadScheduler } from './uploadScheduler'
/**
 * 核心上传逻辑
 */

import { ref, computed, reactive, onBeforeUnmount, toRaw } from 'vue'
import type { UploadFileItem, UploadProps, ChunkProgress } from '../types'
import { DEFAULT_CHUNK_SIZE, DEFAULT_CONCURRENCY } from '../constants'
import { useFileHash } from './useFileHash'
import { useChunkUpload } from './useChunkUpload'
import { useUploadQueue } from './useUploadQueue'

interface PreparedUpload {
  file: File
  /** 首次传输的分片大小，null 表示普通上传。 */
  chunkSize?: number | null
}

/**
 * 核心上传逻辑
 *
 * 统一调度文件校验、hash 计算、秒传检查、分片/普通上传、
 * 进度汇总和状态管理。
 */
export function useUploadCore(props: UploadProps) {
  // ─── 响应式 Props 引用 ────────────────────────

  const action = computed(() => props.action ?? '')
  const headers = computed(() => props.headers ?? {})
  const data = computed(() => props.data ?? {})
  const chunkSize = computed(() => {
    const value = Math.trunc(Number(props.chunkSize))
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_CHUNK_SIZE
  })
  const concurrency = computed(() => {
    const value = Math.trunc(Number(props.concurrency))
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_CONCURRENCY
  })
  const customRequest = computed(() => props.customRequest)
  const instantCheck = computed(() => props.instantCheck)
  const uploadedChunksQuery = computed(() => props.uploadedChunksQuery)
  const mergeChunks = computed(() => props.mergeChunks)

  // ─── 文件列表 ────────────────────────────────

  const fileList = ref<UploadFileItem[]>(
    (props.defaultFileList ?? []).map(file => ({ ...file }))
  )
  const pausedSet = reactive(new Set<string>())
  const operationVersions = new Map<string, symbol>()
  const preparedUploads = new Map<string, PreparedUpload>()
  const ownedObjectUrls = new Set<string>()

  // ─── 子 composable ───────────────────────────

  const { hashing, hashProgress, calculateHash } = useFileHash(chunkSize)

  const scheduler = createUploadScheduler(concurrency)
  const hashControllers = new Map<string, AbortController>()
  const cancelHash = (uid: string) => {
    hashControllers.get(uid)?.abort()
    hashControllers.delete(uid)
  }
  const cancelHashes = () => {
    hashControllers.forEach(controller => controller.abort())
    hashControllers.clear()
  }

  const chunkUploader = useChunkUpload({
    scheduler,
    chunkSize,
    concurrency,
    action,
    headers,
    data,
    customRequest,
    uploadedChunksQuery,
    mergeChunks,
  })

  const uploadQueue = useUploadQueue({
    scheduler,
    concurrency,
    action,
    headers,
    data,
    customRequest,
  })

  // ─── 总进度 ──────────────────────────────────

  const totalPercent = computed(() => {
    const list = fileList.value
    if (list.length === 0) return 0
    const total = list.reduce((sum, f) => sum + f.percent, 0)
    return Math.round(total / list.length)
  })

  // ─── 文件操作 ────────────────────────────────

  /** 生成唯一 ID */
  function generateUid(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `upload-${crypto.randomUUID()}`
      : `upload-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }

  /** 创建缩略图 */
  function createThumbnail(file: File): string | undefined {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file)
      ownedObjectUrls.add(url)
      return url
    }
    return undefined
  }

  /** 添加文件到列表 */
  function addFiles(files: File[]): UploadFileItem[] {
    const items: UploadFileItem[] = []

    for (const file of files) {
      // 数量限制
      if (
        Number.isFinite(props.maxCount) &&
        (props.maxCount ?? 0) > 0 &&
        fileList.value.length + items.length >= Math.trunc(props.maxCount!)
      ) {
        break
      }

      const item: UploadFileItem = {
        uid: generateUid(),
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'pending',
        percent: 0,
        raw: file,
        thumbUrl: createThumbnail(file),
      }

      items.push(item)
    }

    fileList.value.push(...items)
    return items
  }

  /** 更新文件状态 */
  function updateFile(uid: string, patch: Partial<UploadFileItem>) {
    const file = fileList.value.find(f => f.uid === uid)
    if (file) Object.assign(file, patch)
  }

  /** 移除文件 */
  function removeFile(uid: string) {
    cancelHash(uid)
    operationVersions.delete(uid)
    preparedUploads.delete(uid)
    chunkUploader.abortUpload(uid)
    uploadQueue.abort(uid)
    pausedSet.delete(uid)

    const idx = fileList.value.findIndex(f => f.uid === uid)
    if (idx !== -1) {
      const file = fileList.value[idx]
      fileList.value.splice(idx, 1)
      if (
        file.thumbUrl &&
        ownedObjectUrls.has(file.thumbUrl) &&
        !fileList.value.some(item => item.thumbUrl === file.thumbUrl)
      ) {
        revokeOwnedObjectUrl(file.thumbUrl)
      }
    }
  }

  /** 切换记录时先废弃旧任务，再一次性回填新列表。 */
  function replaceFileList(files: readonly UploadFileItem[]) {
    const next = files.map(file => ({ ...file }))
    const retainedUrls = new Set(next.map(file => file.thumbUrl))
    operationVersions.clear()
    preparedUploads.clear()
    scheduler.abortAll()
    cancelHashes()
    chunkUploader.abortAll()
    uploadQueue.abortAll()
    pausedSet.clear()

    ownedObjectUrls.forEach(url => {
      if (!retainedUrls.has(url)) revokeOwnedObjectUrl(url)
    })
    fileList.value = next
  }

  /** 清空所有 */
  function clearAll() {
    replaceFileList([])
  }

  // ─── 上传流程 ────────────────────────────────

  /** 校验单文件 */
  async function validateFile(file: File): Promise<File | null> {
    // 大小校验
    if ((props.maxSize ?? 0) > 0 && file.size > props.maxSize!) {
      return null
    }

    // 自定义 beforeUpload
    if (props.beforeUpload) {
      const result = await props.beforeUpload(file)
      if (result === false) return null
      if (result instanceof File) {
        if ((props.maxSize ?? 0) > 0 && result.size > props.maxSize!)
          return null
        return result
      }
    }

    return file
  }

  function revokeOwnedObjectUrl(url: string | undefined) {
    if (!url || !ownedObjectUrls.has(url)) return
    URL.revokeObjectURL(url)
    ownedObjectUrls.delete(url)
  }

  function isOperationCurrent(uid: string, version: symbol): boolean {
    return (
      operationVersions.get(uid) === version &&
      !pausedSet.has(uid) &&
      fileList.value.some(file => file.uid === uid)
    )
  }

  async function calculateItemHash(item: UploadFileItem, version: symbol) {
    cancelHash(item.uid)
    const controller = new AbortController()
    hashControllers.set(item.uid, controller)
    try {
      return await calculateHash(
        item.raw!,
        percent => {
          if (isOperationCurrent(item.uid, version))
            updateFile(item.uid, { percent })
        },
        controller.signal
      )
    } finally {
      if (hashControllers.get(item.uid) === controller)
        hashControllers.delete(item.uid)
    }
  }

  /** 同一文件的暂停、恢复或传输重试共用预处理结果。 */
  async function prepareUpload(item: UploadFileItem, version: symbol) {
    const { raw } = item
    if (!raw) return
    const prepared = preparedUploads.get(item.uid)
    if (prepared?.file === raw) return prepared

    let preparedFile: File | null
    try {
      preparedFile = await validateFile(raw)
    } catch (error) {
      if (isOperationCurrent(item.uid, version)) {
        updateFile(item.uid, {
          status: 'error',
          error: error instanceof Error ? error.message : '文件校验失败',
        })
      }
      return
    }
    if (!isOperationCurrent(item.uid, version)) return
    if (!preparedFile) {
      updateFile(item.uid, { status: 'error', error: '文件校验未通过' })
      return
    }
    if (preparedFile !== raw) {
      revokeOwnedObjectUrl(item.thumbUrl)
      updateFile(item.uid, {
        raw: preparedFile,
        name: preparedFile.name,
        size: preparedFile.size,
        type: preparedFile.type,
        hash: undefined,
        chunkProgress: undefined,
        thumbUrl: createThumbnail(preparedFile),
      })
    }
    const next: PreparedUpload = { file: preparedFile }
    preparedUploads.set(item.uid, next)
    return next
  }

  /** 上传单个文件 */
  // eslint-disable-next-line complexity -- 单文件状态机集中保证校验、秒传、分片及取消的原子性。
  async function processFile(file: UploadFileItem) {
    // 预处理和传输使用原始 File，列表状态统一通过 updateFile 更新。
    const item = toRaw(file)
    if (!item.raw) return
    const version = Symbol(item.uid)
    operationVersions.set(item.uid, version)
    updateFile(item.uid, { status: 'validating', error: undefined })
    const prepared = await prepareUpload(item, version)
    if (!prepared || !isOperationCurrent(item.uid, version)) return

    if (!customRequest.value && !action.value.trim()) {
      updateFile(item.uid, { status: 'error', error: '未配置上传地址' })
      return
    }

    // 秒传检查（所有模式均支持，只要提供了 instantCheck）
    if (instantCheck.value && !item.hash) {
      updateFile(item.uid, { status: 'hashing' })
      try {
        const hash = await calculateItemHash(item, version)
        if (!isOperationCurrent(item.uid, version)) return
        updateFile(item.uid, { hash })
        const result = await instantCheck.value(hash, item.raw.name)
        if (!isOperationCurrent(item.uid, version)) return
        if (result.exists) {
          updateFile(item.uid, {
            status: 'instant',
            percent: 100,
            url: result.url,
          })
          return
        }
      } catch {
        if (!isOperationCurrent(item.uid, version)) return
        // 秒传检查失败，继续正常上传
      }
    }

    // 已上传索引对应首轮传输的切片范围，配置变更只作用于新传输。
    if (prepared.chunkSize === undefined) {
      const size = chunkSize.value
      prepared.chunkSize =
        props.chunked && prepared.file.size > size ? size : null
    }
    if (prepared.chunkSize !== null) {
      await processChunkedUpload(item, version, prepared.chunkSize)
    } else {
      processNormalUpload(item, version)
    }
  }

  /** 分片上传流程 */
  async function processChunkedUpload(
    item: UploadFileItem,
    version: symbol,
    partSize: number
  ) {
    const file = item.raw!

    // 1. 计算 hash（如果秒传检查已计算则复用）
    let { hash } = item
    if (!hash) {
      updateFile(item.uid, { status: 'hashing' })
      try {
        hash = await calculateItemHash(item, version)
        if (!isOperationCurrent(item.uid, version)) return
        updateFile(item.uid, { hash })
      } catch {
        if (isOperationCurrent(item.uid, version)) {
          updateFile(item.uid, { status: 'error', error: 'Hash 计算失败' })
        }
        return
      }
    }

    // 2. 分片上传
    updateFile(item.uid, { status: 'uploading', percent: 0 })

    await chunkUploader.uploadChunks({
      uid: item.uid,
      file,
      hash,
      partSize,
      onProgress: (progress: ChunkProgress) => {
        if (!isOperationCurrent(item.uid, version)) return
        const percent = Math.round(
          (progress.uploadedBytes / progress.totalBytes) * 100
        )
        updateFile(item.uid, { percent, chunkProgress: progress })
      },
      onSuccess: (response: unknown) => {
        if (!isOperationCurrent(item.uid, version)) return
        updateFile(item.uid, { status: 'success', percent: 100, response })
      },
      onError: (error: Error) => {
        if (!isOperationCurrent(item.uid, version)) return
        updateFile(item.uid, { status: 'error', error: error.message })
      },
      isPaused: () => pausedSet.has(item.uid),
    })
  }

  /** 普通上传 */
  function processNormalUpload(item: UploadFileItem, version: symbol) {
    updateFile(item.uid, { status: 'uploading', percent: 0 })

    uploadQueue.enqueue(
      item,
      (uid, percent) => {
        if (!isOperationCurrent(uid, version)) return
        updateFile(uid, { percent })
      },
      (uid, response) => {
        if (!isOperationCurrent(uid, version)) return
        updateFile(uid, { status: 'success', percent: 100, response })
      },
      (uid, error) => {
        if (!isOperationCurrent(uid, version)) return
        updateFile(uid, { status: 'error', error: error.message })
      }
    )
  }

  /** 开始上传（上传所有 pending 文件） */
  function startUpload() {
    const pending = fileList.value.filter(f => f.status === 'pending')
    pending.forEach(file => void processFile(file))
  }

  /** 暂停所有 */
  function pauseAll() {
    scheduler.abortAll()
    fileList.value.forEach(f => {
      if (
        f.status === 'uploading' ||
        f.status === 'hashing' ||
        f.status === 'validating'
      ) {
        cancelHash(f.uid)
        pausedSet.add(f.uid)
        operationVersions.set(f.uid, Symbol(f.uid))
        chunkUploader.abortUpload(f.uid)
        uploadQueue.abort(f.uid)
        updateFile(f.uid, { status: 'paused' })
      }
    })
  }

  /** 恢复所有 */
  function resumeAll() {
    fileList.value.forEach(f => {
      if (f.status === 'paused') {
        pausedSet.delete(f.uid)
        updateFile(f.uid, { status: 'pending' })
      }
    })
    startUpload()
  }

  /** 重试单个文件 */
  function retryFile(uid: string) {
    const file = fileList.value.find(f => f.uid === uid)
    if (file && file.status === 'error') {
      updateFile(uid, { status: 'pending', percent: 0, error: undefined })
      void processFile(file)
    }
  }

  /** 获取成功列表 */
  function getSuccessList(): UploadFileItem[] {
    return fileList.value.filter(
      f => f.status === 'success' || f.status === 'instant'
    )
  }

  // 清理 ObjectURL
  onBeforeUnmount(() => {
    scheduler.abortAll()
    cancelHashes()
    chunkUploader.abortAll()
    uploadQueue.abortAll()
    operationVersions.clear()
    preparedUploads.clear()
    fileList.value.forEach(f => {
      revokeOwnedObjectUrl(f.thumbUrl)
    })
  })

  return {
    /** 文件列表 */
    fileList,
    replaceFileList,
    /** 总进度 */
    totalPercent,
    /** 正在计算 hash */
    hashing,
    /** hash 进度 */
    hashProgress,

    /** 添加文件 */
    addFiles,
    /** 移除文件 */
    removeFile,
    /** 清空所有 */
    clearAll,
    /** 开始上传 */
    startUpload,
    /** 暂停所有 */
    pauseAll,
    /** 恢复所有 */
    resumeAll,
    /** 重试 */
    retryFile,
    /** 处理单文件 */
    processFile,
    /** 获取成功列表 */
    getSuccessList,
  }
}
