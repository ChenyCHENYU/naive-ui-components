import { readExcelWorkbook } from './excel'
import { getExcelMergeAnchors } from './excelMergeAnchors'
import type {
  ExcelProjection,
  ExcelWorkerReply,
  ExcelWorkerTask,
} from './excelWorkerProtocol'
import type { ExcelSheet } from './types'

let sheets: ExcelSheet[] = []

function projectSheet(index: number): ExcelProjection {
  const sheet = sheets[index]
  if (!sheet) throw new Error('找不到工作表')
  const projection = sheet.load?.() ?? sheet
  return {
    data: projection.data,
    columns: projection.columns,
    mergeAnchors: getExcelMergeAnchors(projection, sheet.merges),
  }
}

function projectFirstSheet() {
  try {
    return projectSheet(0)
  } catch (cause) {
    return { error: errorMessage(cause) }
  }
}

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : 'Excel 解析失败'
}

// 同一预览只保留一个 worker 内的工作簿。主线程只收到元数据和实际打开的表。
self.onmessage = async ({ data: task }: MessageEvent<ExcelWorkerTask>) => {
  const reply = (message: ExcelWorkerReply) => self.postMessage(message)
  try {
    if (task.type === 'open') {
      const { sheets: openedSheets } = readExcelWorkbook(
        await task.file.arrayBuffer(),
        task.maxCells
      )
      sheets = openedSheets
      reply({
        type: 'opened',
        sheetNames: sheets.map(sheet => sheet.name),
        first: projectFirstSheet(),
      })
      return
    }

    reply({ type: 'projected', result: projectSheet(task.index) })
  } catch (cause) {
    reply({ type: 'failed', message: errorMessage(cause) })
  }
}
