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
      row.push(cell)
      if ('children' in column && column.children.length) {
        visit(column.children, depth + 1, cell.fixed)
        cell.end = leaves.length
      } else leaves.push(cell)
    })
  }
  visit(columns, 0)
  for (const [index, row] of headers.entries()) {
    for (const cell of row) {
      cell.rowSpan = leaves[cell.start] === cell ? headers.length - index : 1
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
