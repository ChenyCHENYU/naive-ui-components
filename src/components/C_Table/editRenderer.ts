import { h, createVNode, nextTick, type VNodeChild } from 'vue'
import type { TableColumn, ColumnWithKey, DataRecord } from './types'
import { EDIT_COMPONENTS } from './editComponents'
import { C_Select, C_AutoComplete } from '../../internal/sourceControls'
import { resolveSingleTemporalInput } from '../../core/temporalField'
import { nativeSize } from '../../adapters/element-plus/fieldProps'
import { bindElementTemporalField } from '../../adapters/element-plus/temporalField'

export interface EditComponentContext {
  size?: 'small' | 'medium' | 'large'
  busy?: boolean
}

function resolveEditProps(
  column: TableColumn,
  value: unknown,
  onUpdate: (value: unknown) => void,
  context: EditComponentContext
) {
  const col = column as ColumnWithKey
  const attrs = { ...column.editProps }
  const { valueMode, showButton, parse, format } = attrs
  delete attrs.source
  delete attrs.onSelect
  delete attrs.rules
  delete attrs.valueMode
  delete attrs.showButton
  delete attrs.parse
  delete attrs.format
  const props = {
    placeholder: `请输入${col.title ?? ''}`,
    style: { width: '100%' },
    ...attrs,
    size: nativeSize(attrs.size ?? context.size),
    disabled: isDisabled(column, context),
    modelValue: value,
    'onUpdate:modelValue': onUpdate,
  }
  if (column.editType === 'date') {
    return {
      ...props,
      type: 'date',
      ...bindElementTemporalField(
        resolveSingleTemporalInput(value, valueMode ?? 'timestamp'),
        { ...attrs, format },
        'yyyy-MM-dd',
        onUpdate
      ),
    }
  }
  if (column.editType === 'number') {
    return {
      ...props,
      controls: showButton,
      formatter:
        typeof format === 'function'
          ? (value: string) => format(Number(value))
          : undefined,
      parser: parse ? (value: string) => String(parse(value) ?? '') : undefined,
    }
  }
  return column.editType === 'textarea'
    ? { ...props, type: 'textarea', rows: attrs.rows ?? 3 }
    : props
}

function isDisabled(column: TableColumn, context: EditComponentContext) {
  return (
    context.busy || column.editProps?.disabled || column.editProps?.readonly
  )
}

function usesSourceEditor(column: TableColumn) {
  return Boolean(
    column.editProps?.source ||
    column.editType === 'autocomplete' ||
    column.editType === 'select'
  )
}

function renderSourceEditor(
  column: TableColumn,
  value: unknown,
  onUpdate: (value: unknown) => void,
  row: DataRecord,
  index: number,
  context: EditComponentContext
) {
  const attrs = { ...column.editProps }
  const { source, onSelect } = attrs
  delete attrs.source
  delete attrs.onSelect
  delete attrs.rules
  return createVNode(
    column.editType === 'autocomplete' ? C_AutoComplete : C_Select,
    {
      ...attrs,
      source: typeof source === 'function' ? source(row, index) : source,
      modelValue: value,
      size: attrs.size ?? context.size,
      disabled: isDisabled(column, context),
      'onUpdate:modelValue': onUpdate,
      onSelect: async (record: object | object[] | null) => {
        await nextTick()
        onSelect?.(record, row, index)
      },
    }
  )
}

/** 行、单元格与弹窗共享编辑控件；旧的 size/busy 调用形态继续有效。 */
export function renderEditComponent(
  column: TableColumn,
  value: unknown,
  onUpdate: (value: unknown) => void,
  row: DataRecord = {},
  index = 0,
  ...controls: [
    size?: EditComponentContext['size'] | EditComponentContext,
    busy?: boolean,
  ]
): VNodeChild {
  const [size, busy = false] = controls
  const context = typeof size === 'object' ? size : { size, busy }
  if (column.editRender)
    return column.editRender(value, row, index, {
      onUpdate,
      size: context.size,
      disabled: isDisabled(column, context),
    })
  if (usesSourceEditor(column))
    return renderSourceEditor(column, value, onUpdate, row, index, context)
  const componentProps = resolveEditProps(column, value, onUpdate, context)
  const Component =
    EDIT_COMPONENTS[column.editType || 'input'] || EDIT_COMPONENTS.input
  return h(Component, componentProps)
}
