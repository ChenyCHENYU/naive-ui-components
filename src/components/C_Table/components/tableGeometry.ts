import type { CSSProperties } from 'vue'
import type { DataTableColumn, DataTableRowKey } from '../tableSurfaceTypes'

interface ColumnCell {
  column: DataTableColumn
  key: DataTableRowKey
  start: number
  end: number
  rowSpan?: number
  width?: number
  fixed?: 'left' | 'right'
}

function numericWidth(width: string | number | undefined) {
  if (typeof width === 'number') return width
  return width && /^\d+(\.\d+)?(px)?$/.test(width)
    ? Number.parseFloat(width)
    : undefined
}

/** Translate declarative numeric geometry into CSS lengths. */
export function columnWidth(value: number | string | undefined) {
  return typeof value === 'number' ? `${value}px` : value
}

/** A heading may span adjacent leaves within its group; the body retains every leaf. */
function addLeafHeading(
  row: ColumnCell[],
  cell: ColumnCell,
  siblings: DataTableColumn[],
  index: number
) {
  let next = index + 1
  const span =
    'titleColSpan' in cell.column ? cell.column.titleColSpan : undefined
  if (span !== undefined && span > 1 && Number.isFinite(span)) {
    const limit = Math.min(siblings.length, index + Math.trunc(span))
    while (next < limit && !('children' in siblings[next]!)) next++
  }
  const end = cell.start + next - index
  row.push(end === cell.end ? cell : { ...cell, end })
  return next
}

/** Normalize grouped leaf positions and fixed-column offsets once per layout. */
export function tableGeometry(
  columns: DataTableColumn[],
  resizing?: { key: DataTableRowKey; width: number }
) {
  const leaves: ColumnCell[] = []
  const headers: ColumnCell[][] = []
  function visit(
    group: DataTableColumn[],
    depth: number,
    fixed?: ColumnCell['fixed']
  ) {
    const row = headers[depth] ?? (headers[depth] = [])
    let coveredUntil = 0
    group.forEach((column, index) => {
      const cell: ColumnCell = {
        column,
        key: 'key' in column ? column.key : `${column.type}-${depth}-${index}`,
        start: leaves.length,
        end: leaves.length + 1,
        fixed: column.fixed ?? fixed,
        width: numericWidth(column.width ?? column.minWidth),
      }
      if (resizing?.key === cell.key) cell.width = resizing.width
      if ('children' in column && column.children.length) {
        row.push(cell)
        visit(column.children, depth + 1, cell.fixed)
        cell.end = leaves.length
        return
      }
      leaves.push(cell)
      if (index >= coveredUntil)
        coveredUntil = addLeafHeading(row, cell, group, index)
    })
  }
  visit(columns, 0)
  for (const [index, row] of headers.entries()) {
    for (const cell of row) {
      cell.rowSpan =
        leaves[cell.start]?.column === cell.column ? headers.length - index : 1
    }
  }

  const offsets = [0]
  for (const leaf of leaves)
    offsets.push(offsets[offsets.length - 1]! + (leaf.width ?? 0))
  const total = offsets[offsets.length - 1]!
  const widthByKey = new Map(leaves.map(cell => [cell.key, cell.width]))

  function sticky(cell: ColumnCell): CSSProperties | undefined {
    if (cell.fixed === 'left')
      return { position: 'sticky', left: `${offsets[cell.start]}px`, zIndex: 2 }
    if (cell.fixed === 'right')
      return {
        position: 'sticky',
        right: `${total - offsets[cell.end]!}px`,
        zIndex: 2,
      }
  }

  return { leaves, headers, sticky, offsets, widthByKey }
}

export type TableColumnCell = ReturnType<typeof tableGeometry>['leaves'][number]

/** Prefix positions allow oversized rows without scanning on every scroll event. */
export function variableRowOffsets(
  count: number,
  height: (index: number) => number
) {
  const offsets = [0]
  for (let index = 0; index < count; index++)
    offsets.push(offsets[index]! + height(index))
  return offsets
}

/** Locate the visible entry in a variable-height page in logarithmic time. */
export function rowAtOffset(offsets: number[], target: number) {
  let first = 0
  let last = offsets.length - 1
  while (first < last) {
    const middle = Math.floor((first + last + 1) / 2)
    if (offsets[middle]! <= target) first = middle
    else last = middle - 1
  }
  return first
}
