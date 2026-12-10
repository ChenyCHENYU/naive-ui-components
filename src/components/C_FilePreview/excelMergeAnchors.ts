import type { ExcelMergeAnchor, ExcelProjection } from './excelWorkerProtocol'
import type { ExcelSheet } from './types'

/** 使用解析后的锚点保留跨行或跨列的合并范围，排除无效的原始合并记录。 */
export function getExcelMergeAnchors(
  { data, columns }: ExcelProjection,
  merges: ExcelSheet['merges']
): ExcelMergeAnchor[] {
  const seen = new Set<number>()
  return merges.flatMap(({ s }) => {
    const column = columns[s.c]
    const cell = column && data[s.r]?.[column.key]
    const identity = s.r * columns.length + s.c
    if (
      cell?.hidden !== false ||
      ((cell.rowspan ?? 1) <= 1 && (cell.colspan ?? 1) <= 1) ||
      seen.has(identity)
    )
      return []
    seen.add(identity)
    return [{ rowIndex: s.r, columnIndex: s.c }]
  })
}
