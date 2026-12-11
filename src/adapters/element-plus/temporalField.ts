import { formatLocalTime, parseLocalTime } from '../../utils/localTime'
import { toElementDateFormat } from '../../components/C_Date/dateUtils'
export type ElementTemporalInput =
  | { mode: 'formatted'; value: string | string[] | null }
  | { mode: 'timestamp'; value: number | number[] | null }

function toPickerDate(value: string | number, format: string) {
  const timestamp =
    typeof value === 'number' ? value : parseLocalTime(value, format)
  return timestamp === null ? null : new Date(timestamp)
}

function toPickerModel(value: ElementTemporalInput['value'], format: string) {
  if (value === null) return null
  if (!Array.isArray(value)) return toPickerDate(value, format)
  const range = value.map(part => toPickerDate(part, format))
  return range.every(part => part !== null) ? range : null
}

function disabledDate(attrs?: Record<string, unknown>) {
  const legacy = attrs?.isDateDisabled ?? attrs?.['is-date-disabled']
  if (attrs?.disabledDate !== undefined || typeof legacy !== 'function')
    return {}
  return { disabledDate: (date: Date) => legacy(date.getTime()) }
}

/** 控件始终读写本地 Date，保留字段的既有原始值协议。 */
export function bindElementTemporalField(
  field: ElementTemporalInput,
  attrs: Record<string, unknown> | undefined,
  defaultFormat: string,
  update: (value: unknown) => void
) {
  const displayFormat =
    typeof attrs?.format === 'string' ? attrs.format : defaultFormat
  const businessFormat =
    typeof attrs?.valueFormat === 'string' ? attrs.valueFormat : defaultFormat
  const fromDate = (date: Date) =>
    field.mode === 'formatted'
      ? formatLocalTime(date.getTime(), businessFormat)
      : date.getTime()
  return {
    format: toElementDateFormat(displayFormat),
    valueFormat: undefined,
    modelValue: toPickerModel(field.value, businessFormat),
    ...disabledDate(attrs),
    'onUpdate:modelValue': (value: unknown) => {
      if (value instanceof Date) update(fromDate(value))
      else if (
        Array.isArray(value) &&
        value.every(item => item instanceof Date)
      )
        update(value.map(fromDate))
      else if (value === null || value === undefined || value === '')
        update(null)
    },
  }
}
