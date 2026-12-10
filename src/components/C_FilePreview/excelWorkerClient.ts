import { loadExcelSheets, resolveExcelPreviewCells } from './data'
import type {
  ExcelWorkerReply,
  ExcelWorkerTask,
  InteractiveExcelSheet,
} from './excelWorkerProtocol'
import type { FilePreviewLimits } from './types'

interface PendingTask {
  input: ExcelWorkerTask
  signal: AbortSignal
  resolve: (value: ExcelWorkerReply) => void
  reject: (error: unknown) => void
}

class WorkerUnavailable extends Error {}

const cancelled = () => new DOMException('已取消 Excel 预览', 'AbortError')

function startExcelWorker() {
  try {
    return new Worker(new URL('./excel-preview.worker.js', import.meta.url), {
      type: 'module',
    })
  } catch {
    throw new WorkerUnavailable('无法启动 Excel 预览后台解析')
  }
}

function createExcelWorkerClient(scope: AbortSignal) {
  const worker = startExcelWorker()
  let active: PendingTask | undefined
  let waiting: PendingTask | undefined
  let stopped: { reason: unknown } | undefined

  function close(reason: unknown = cancelled()) {
    if (stopped) return
    stopped = { reason }
    scope.removeEventListener('abort', abort)
    worker.terminate()
    active?.reject(reason)
    waiting?.reject(reason)
    active = undefined
    waiting = undefined
  }

  function abort() {
    close(scope.reason ?? cancelled())
  }

  function send(task: PendingTask) {
    if (task.signal.aborted) {
      task.reject(task.signal.reason ?? cancelled())
      return
    }
    active = task
    try {
      // File/Blob 是不可变数据，由 worker 读取文件字节。
      worker.postMessage(task.input)
    } catch {
      close(new WorkerUnavailable('无法向 Excel 预览后台传递文件'))
    }
  }

  worker.addEventListener(
    'message',
    ({ data }: MessageEvent<ExcelWorkerReply>) => {
      const task = active
      if (!task) return
      active = undefined
      if (task.signal.aborted) task.reject(task.signal.reason ?? cancelled())
      else if (data.type === 'failed') task.reject(new Error(data.message))
      else task.resolve(data)

      const next = waiting
      waiting = undefined
      if (next) send(next)
    }
  )
  const handleUnavailable = (event: Event) => {
    event.preventDefault()
    close(new WorkerUnavailable('Excel 预览后台解析不可用'))
  }
  worker.addEventListener('error', handleUnavailable)
  worker.addEventListener('messageerror', handleUnavailable)
  scope.addEventListener('abort', abort, { once: true })

  return {
    close: () => close(),
    run(input: ExcelWorkerTask, signal: AbortSignal) {
      return new Promise<ExcelWorkerReply>((resolve, reject) => {
        if (stopped || signal.aborted) {
          reject(stopped?.reason ?? signal.reason ?? cancelled())
          return
        }
        const task = { input, signal, resolve, reject }
        if (active) {
          // 快速切换时最多保留一个待解析的工作表，中间选项不会排队阻塞最后一次选择。
          waiting?.reject(cancelled())
          waiting = task
        } else send(task)
      })
    },
  }
}

interface ExcelPreviewWorkbook {
  sheets: InteractiveExcelSheet[]
  close?: () => void
}

/** 组件在支持时启用本地 worker，编程接口的同步工作表读取方式不变。 */
export async function loadInteractiveExcel(
  file: File,
  limits: FilePreviewLimits | undefined,
  signal: AbortSignal
): Promise<ExcelPreviewWorkbook> {
  signal.throwIfAborted()
  if (typeof Worker !== 'undefined') {
    const maxCells = resolveExcelPreviewCells(file.size, limits)
    let client: ReturnType<typeof createExcelWorkerClient> | undefined
    try {
      const session = createExcelWorkerClient(signal)
      client = session
      const opened = await session.run({ type: 'open', file, maxCells }, signal)
      if (opened.type !== 'opened') throw new Error('工作簿预览响应无效')
      const { first, sheetNames } = opened
      const sheets = sheetNames.map((name, index): InteractiveExcelSheet => {
        const emptySheet = { name, merges: [], data: [], columns: [] }
        if (index === 0) {
          if (!('error' in first)) return { ...emptySheet, ...first }
          return {
            ...emptySheet,
            load() {
              throw new Error(first.error)
            },
          }
        }
        return {
          ...emptySheet,
          async loadInBackground(signal) {
            const result = await session.run({ type: 'project', index }, signal)
            if (result.type !== 'projected')
              throw new Error('工作表预览响应无效')
            return result.result
          },
        }
      })
      return { sheets, close: session.close }
    } catch (error) {
      client?.close()
      signal.throwIfAborted()
      if (!(error instanceof WorkerUnavailable)) throw error
    }
  }

  const result = await loadExcelSheets(file, limits)
  signal.throwIfAborted()
  return result
}
