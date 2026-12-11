/*
 * @Description: 可编辑单元格组合函数
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

import { getCurrentScope, onScopeDispose, ref } from 'vue'
import type { DataTableRowKey } from '../tableSurfaceTypes'
import type { DataRecord, TableColumn } from '../types'
import { flattenTableColumns } from '../helpers'
import { cloneData } from '../../../utils/data'
import {
  isTableColumnEditable,
  resolveTableColumnRules,
  validateTableRule,
} from './tableValidation'

/**
 * 单元格编辑配置选项
 */
export interface CellEditOptions {
  data: () => DataRecord[]
  rowKey: (row: DataRecord) => DataTableRowKey
  onSave?: (
    rowData: DataRecord,
    rowIndex: number,
    columnKey: string,
    originalKey?: DataTableRowKey
  ) => unknown
  /** 列配置（用于提取校验规则） */
  columns?: () => TableColumn[]
}

function createCellKey(rowKey: DataTableRowKey, columnKey: string): string {
  const rowKeyText = String(rowKey)
  return `${typeof rowKey}:${rowKeyText.length}:${rowKeyText}|${columnKey.length}:${columnKey}`
}

/**
 * 可编辑单元格组合函数，提供表格单元格的编辑功能
 */
export function useCellEdit(options: CellEditOptions) {
  let revision = 0
  const editingCell = ref<{
    rowKey: DataTableRowKey | null
    columnKey: string | null
  }>({
    rowKey: null,
    columnKey: null,
  })
  const editingData = ref<Record<string, unknown>>({})
  const isSaving = ref(false)
  /** 当前单元格校验错误 */
  const cellValidationError = ref<string | null>(null)
  const invalidate = () => {
    revision++
    editingCell.value = { rowKey: null, columnKey: null }
    editingData.value = {}
    cellValidationError.value = null
  }
  // 公开 hook 可独立使用，不能只依赖 tableManager 结束异步编辑会话。
  if (getCurrentScope()) onScopeDispose(invalidate)

  /**
   * 检查指定单元格是否正在编辑状态
   */
  const isEditingCell = (rowKey: DataTableRowKey, columnKey: string) => {
    return (
      editingCell.value.rowKey === rowKey &&
      editingCell.value.columnKey === columnKey
    )
  }

  /**
   * 根据rowKey实时查找最新的行数据
   */
  const findRowData = (rowKey: DataTableRowKey) => {
    const currentData = options.data()
    if (!currentData || !Array.isArray(currentData)) {
      return null
    }
    return currentData.find(row => options.rowKey(row) === rowKey)
  }

  /**
   * 开始编辑指定单元格，将原值存储到编辑缓存中
   */
  const startEditCell = (rowKey: DataTableRowKey, columnKey: string) => {
    const rowData = findRowData(rowKey)
    if (!rowData || !columnKey || isSaving.value) return false

    if (!canEditCell(columnKey, rowData, options.data().indexOf(rowData)))
      return false
    revision++
    editingCell.value = { rowKey, columnKey }
    editingData.value = {
      [createCellKey(rowKey, columnKey)]: cloneData(rowData[columnKey]),
    }
    cellValidationError.value = null
    return true
  }

  /**
   * 校验当前编辑单元格
   */
  const findColumn = (columnKey: string) =>
    flattenTableColumns(options.columns?.() ?? []).find(
      column => String(column.key) === columnKey
    )

  const canEditCell = (key: string, row: DataRecord, index: number) => {
    const column = findColumn(key)
    return column ? isTableColumnEditable(column, row, index) : !options.columns
  }

  const validateCell = async (): Promise<boolean> => {
    const expectedRevision = revision
    cellValidationError.value = null
    const { rowKey, columnKey } = editingCell.value
    if (rowKey === null || columnKey === null) return true

    const col = findColumn(columnKey)
    if (!col) return !options.columns
    const original = findRowData(rowKey)
    if (
      !original ||
      !isTableColumnEditable(col, original, options.data().indexOf(original))
    )
      return false

    const cellKey = createCellKey(rowKey, columnKey)
    const value = editingData.value[cellKey]
    const label = col.title || columnKey
    const source = { ...findRowData(rowKey), [columnKey]: value }

    const results = await Promise.all(
      resolveTableColumnRules(col).map(rule =>
        validateTableRule(rule, value, label, source, columnKey)
      )
    )
    if (revision !== expectedRevision) return false
    const firstError = results.find(Boolean)
    if (firstError) {
      cellValidationError.value = firstError
      return false
    }
    return true
  }

  const ownsSave = (
    rows: DataRecord[],
    index: number,
    original: DataRecord | null | undefined,
    expected: number
  ) => revision === expected && index >= 0 && rows[index] === original

  /**
   * 保存当前编辑的单元格，调用保存回调并清理编辑状态
   */
  const saveEditCell = async () => {
    const { rowKey, columnKey } = editingCell.value
    if (rowKey === null || columnKey === null || isSaving.value) return
    const cellKey = createCellKey(rowKey, columnKey)
    const newValue = cloneData(editingData.value[cellKey])
    const expectedRevision = revision
    const original = findRowData(rowKey)
    isSaving.value = true
    try {
      if (!(await validateCell())) return
      const currentData = options.data()
      const rowIndex = currentData.findIndex(
        row => options.rowKey(row) === rowKey
      )
      if (!ownsSave(currentData, rowIndex, original, expectedRevision)) return
      if (!canEditCell(columnKey, currentData[rowIndex], rowIndex)) return
      const updatedData = { ...currentData[rowIndex], [columnKey]: newValue }
      await options.onSave?.(
        cloneData(updatedData),
        rowIndex,
        columnKey,
        rowKey
      )
      if (revision !== expectedRevision) return
      editingCell.value = { rowKey: null, columnKey: null }
      editingData.value = {}
      return { updatedData, rowIndex, columnKey }
    } finally {
      isSaving.value = false
    }
  }

  /**
   * 取消当前单元格编辑，清理编辑状态和缓存数据
   */
  const cancelEditCell = () => {
    const { rowKey, columnKey } = editingCell.value
    if (isSaving.value) return
    revision++
    if (rowKey !== null && columnKey !== null)
      delete editingData.value[createCellKey(rowKey, columnKey)]
    editingCell.value = { rowKey: null, columnKey: null }
    cellValidationError.value = null
  }

  /**
   * 获取指定单元格的编辑中数值
   */
  const getEditingCellValue = (rowKey: DataTableRowKey, columnKey: string) => {
    return editingData.value[createCellKey(rowKey, columnKey)]
  }

  /**
   * 更新指定单元格的编辑中数值
   */
  const updateEditingCellValue = (
    rowKey: DataTableRowKey,
    columnKey: string,
    value: unknown
  ) => {
    if (!isEditingCell(rowKey, columnKey) || isSaving.value) return
    const source = findRowData(rowKey)
    if (
      !source ||
      !canEditCell(columnKey, source, options.data().indexOf(source))
    )
      return
    revision++
    editingData.value[createCellKey(rowKey, columnKey)] = cloneData(value)
  }

  return {
    editingCell,
    editingData,
    isSaving,
    isEditingCell,
    startEditCell,
    saveEditCell,
    cancelEditCell,
    validateCell,
    cellValidationError,
    getEditingCellValue,
    updateEditingCellValue,
    findRowData,
    invalidate,
  }
}
