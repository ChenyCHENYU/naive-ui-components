import type { HTMLAttributes, VNodeChild } from 'vue'

export type DataTableRowKey = string | number
export type SortOrder = 'ascend' | 'descend' | false
type Compare<T> = (left: T, right: T) => number
type Sorter<T> =
  | boolean
  | 'default'
  | Compare<T>
  | {
      multiple: number
      compare?: Compare<T> | 'default'
    }
type FilterValue = string | number
type FilterSelection = FilterValue | FilterValue[] | null
type CellPlacement = 'left' | 'center' | 'right'
type TableRow = Record<string, unknown>

export type DataTableFilterState = Record<string, FilterSelection | undefined>
export interface DataTableSortState {
  columnKey: DataTableRowKey
  order: SortOrder
  sorter?: Sorter<TableRow>
}

interface ColumnGeometry<T> {
  fixed?: 'left' | 'right'
  width?: number | string
  minWidth?: number | string
  maxWidth?: number | string
  className?: string
  align?: CellPlacement
  titleAlign?: CellPlacement
  ellipsis?:
    | boolean
    | { tooltip?: boolean | Record<string, unknown>; [key: string]: unknown }
  ellipsisComponent?: 'ellipsis' | 'performant-ellipsis'
  allowExport?: boolean
  cellProps?: (row: T, index: number) => HTMLAttributes
  resizable?: boolean
}

export interface DataTableBaseColumn<T = TableRow> extends ColumnGeometry<T> {
  key: DataTableRowKey
  title?: string | ((column: DataTableBaseColumn<T>) => VNodeChild)
  type?: never
  titleColSpan?: number
  tree?: boolean
  sorter?: Sorter<T>
  defaultSortOrder?: SortOrder
  sortOrder?: SortOrder
  customNextSortOrder?: (order: SortOrder) => SortOrder
  filter?: boolean | 'default' | ((value: FilterValue, row: T) => boolean)
  filterOptions?: Array<{ label: string; value: FilterValue }>
  filterOptionValues?: FilterValue[] | null
  filterOptionValue?: FilterValue | null
  filterMode?: 'or' | 'and'
  defaultFilterOptionValues?: FilterValue[] | null
  defaultFilterOptionValue?: FilterValue | null
  filterMultiple?: boolean
  render?: (row: T, index: number) => VNodeChild
  renderFilter?: (props: { active: boolean; show: boolean }) => VNodeChild
  renderFilterIcon?: (props: { active: boolean; show: boolean }) => VNodeChild
  renderSorter?: (props: { order: SortOrder }) => VNodeChild
  renderSorterIcon?: (props: { order: SortOrder }) => VNodeChild
  renderFilterMenu?: (actions: { hide: () => void }) => VNodeChild
  colSpan?: (row: T, index: number) => number
  rowSpan?: (row: T, index: number) => number
}

interface DataTableGroup<T> extends ColumnGeometry<T> {
  type?: never
  key: DataTableRowKey
  title?: string | ((column: DataTableGroup<T>) => VNodeChild)
  children: DataTableColumn<T>[]
}
interface DataTableSelection<T> extends ColumnGeometry<T> {
  type: 'selection'
  multiple?: boolean
  disabled?: (row: T) => boolean
  options?: Array<
    | 'all'
    | 'none'
    | {
        label: string
        key: DataTableRowKey
        onSelect: (rows: T[]) => void
      }
  >
}
interface DataTableExpansion<T> extends ColumnGeometry<T> {
  type: 'expand'
  title?: string | ((column: DataTableExpansion<T>) => VNodeChild)
  renderExpand: (row: T, index: number) => VNodeChild
  expandable?: (row: T) => boolean
}
export type DataTableColumn<T = TableRow> =
  | DataTableBaseColumn<T>
  | DataTableGroup<T>
  | DataTableSelection<T>
  | DataTableExpansion<T>

export type DataTableCreateSummary<T = TableRow> = (
  rows: T[]
) => SummaryRow | SummaryRow[]
export type SummaryRow = Record<
  string,
  { value?: VNodeChild; colSpan?: number; rowSpan?: number }
>
export type TableLayout = 'auto' | 'fixed'
export type TableThemeOverrides = Record<string, string | number | undefined>
export type TableResize = (
  width: number,
  limitedWidth: number,
  column: DataTableBaseColumn,
  getWidth: (key: DataTableRowKey) => number | undefined
) => void
export interface TableScrollOptions extends ScrollToOptions {
  key?: DataTableRowKey
  index?: number
  position?: 'top' | 'bottom'
}
export interface DataTableInst {
  page: (page: number) => void
  sort: (key: DataTableRowKey, order: SortOrder) => void
  filter: (filters: DataTableFilterState | null) => void
  clearSorter: () => void
  clearFilters: () => void
  scrollTo: (options: TableScrollOptions) => void
}
export interface TablePaginationInfo {
  itemCount?: number
  startIndex: number
  endIndex: number
  page: number
  pageSize: number
  pageCount: number
}
export interface PaginationProps {
  page?: number
  defaultPage?: number
  pageSize?: number
  defaultPageSize?: number
  itemCount?: number
  pageCount?: number
  pageSizes?: Array<number | { label: string; value: number }>
  size?: 'small' | 'medium' | 'large'
  simple?: boolean
  disabled?: boolean
  showSizePicker?: boolean
  showQuickJumper?: boolean
  showQuickJumpDropdown?: boolean
  pageSlot?: number
  prefix?: (info: TablePaginationInfo) => VNodeChild
  suffix?: (info: TablePaginationInfo) => VNodeChild
  onUpdatePage?: (page: number) => void
  onUpdatePageSize?: (size: number) => void
  'onUpdate:page'?: (page: number) => void
  'onUpdate:pageSize'?: (size: number) => void
}
