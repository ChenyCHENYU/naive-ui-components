import type { ExcelSheet } from './types'

export type ExcelMergeAnchor = { rowIndex: number; columnIndex: number }

export interface ExcelProjection extends Pick<ExcelSheet, 'data' | 'columns'> {
  mergeAnchors?: ExcelMergeAnchor[]
}

/** 组件内部按需读取分表，公开 ExcelSheet.load 继续使用同步协议。 */
export interface InteractiveExcelSheet extends ExcelSheet {
  mergeAnchors?: ExcelProjection['mergeAnchors']
  loadInBackground?: (signal: AbortSignal) => Promise<ExcelProjection>
}

export type ExcelWorkerTask =
  | { type: 'open'; file: File; maxCells: number }
  | { type: 'project'; index: number }

export type ExcelWorkerReply =
  | {
      type: 'opened'
      sheetNames: string[]
      first: ExcelProjection | { error: string }
    }
  | { type: 'projected'; result: ExcelProjection }
  | { type: 'failed'; message: string }
