/*
 * @Description: C_Table 组件库入口
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

export { default as C_Table } from './index.vue'
export { resolveComponentDensity } from '../../core/density'
export type { ComponentDensity } from '../../core/density'

/* ================= 类型导出 ================= */
export type {
  TableColumn,
  TableInstance,
  TableManagerApi,
  TableProps,
  TableRowKey,
  TableRowKeyIssue,
  StrictTableColumn,
  NormalTableColumn,
  GroupTableColumn,
  EditProps,
  TableFormRule,
  BuiltInTableColumn,
  CustomAction,
  InlineTableAction,
  ApiFunction,
  RenderFunction,
  RowAction,
  TableEmits,
  DataRecord,
  MaybeRefLike,
  EditMode,
  ParentChildLinkMode,
  UseTableExpandOptions,
  UseTableExpandReturn,
  ChildSelectionState,
  PaginationConfig,
  SelectOption,
  SimpleTableActions,
  ColumnWithKey,
} from './types'

export {
  defineTableColumns,
  defineTableConfig,
  validateTableRowKeys,
} from './helpers'

/* ================= 组合式函数导出 ================= */
export { useTableColumns } from './composables/useTableColumns'
export { useTableManager } from './composables/useTableManager'
export { useTableExpand } from './composables/useTableExpand'
export { useDynamicRows } from './composables/useDynamicRow'
export type {
  DynamicRowsOptions,
  DynamicRowsReturn,
} from './composables/useDynamicRow'
export { useTableActions } from './composables/useTableActions'
export { usePagination } from './composables/usePagination'
export { useRowEdit } from './composables/useRowEdit'
export { useCellEdit } from './composables/useCellEdit'
export { useModalEdit } from './composables/useModalEdit'
export {
  resolveConfig,
  createEditModeChecker,
} from './composables/useTableConfig'
export type {
  CrudBinding,
  TableConfig,
  VirtualScrollConfig,
  SummaryConfig,
  ColumnDragConfig,
  TreeConfig,
  ErrorConfig,
  BatchActionsConfig,
  EditConfig,
  ExpandConfig,
  SelectionConfig as TableSelectionConfig,
  ToolbarConfig,
  DisplayConfig,
} from './composables/useTableConfig'
export {
  usePrintWatermark,
  printPresets,
} from './composables/usePrintWatermark'
export type {
  PrintWatermarkOptions,
  PrintConfig as TablePrintConfig,
  CaptureConfig as TableCaptureConfig,
  WatermarkConfig as TableWatermarkConfig,
} from './composables/usePrintWatermark'

/* ================= 新功能导出 ================= */
export {
  useTableGlobalConfig,
  mergeGlobalConfig,
  applyFormatter,
  TABLE_GLOBAL_CONFIG_KEY,
} from './composables/useTableGlobalConfig'
export type {
  TableGlobalConfig,
  ColumnFormatter,
  FormatterConfig,
  FormatterType,
} from './composables/useTableGlobalConfig'

export { useRowDrag } from './composables/useRowDrag'
export type {
  RowDragConfig,
  UseRowDragOptions,
  UseRowDragReturn,
} from './composables/useRowDrag'

export { useCrossPageSelection } from './composables/useCrossPageSelection'
export type {
  CrossPageSelectionConfig,
  UseCrossPageSelectionOptions,
  UseCrossPageSelectionReturn,
} from './composables/useCrossPageSelection'

export { exportTableData } from './composables/useTableExport'
export type { ExportConfig } from './composables/useTableExport'
export type {
  TableExportScope,
  TableMatchingExportContext,
} from './exportTypes'
export { useTableQuery } from './composables/useTableQuery'
export type {
  TableQueryContext,
  TableQueryResult,
  UseTableQueryOptions,
} from './composables/useTableQuery'

export type { ColumnStatus } from './columnPresentation'

export {
  createTableSelectEditor,
  createTableAutoCompleteEditor,
} from './editors'
export type { TableEditorContext } from './editors'
