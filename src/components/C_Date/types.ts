import type { DatePickerPropsPublic } from 'element-plus'

export type DatePickerMode =
  'date' | 'datetime' | 'daterange' | 'datetimerange' | 'smart-range'

export type DateValue = string | null
export type DateRangeValue = [string, string] | null
/** 静态 mode 保留单值或范围；动态 mode 使用完整联合类型。 */
export type DateModelValue<
  M extends DatePickerMode | undefined = DatePickerMode,
> = M extends 'date' | 'datetime' | undefined ? DateValue : DateRangeValue

type DateDisabledContext =
  | { type: 'date'; year: number; month: number; date: number }
  | { type: 'input' }
type LegacyDisabledDate = (
  timestamp: number,
  context: DateDisabledContext
) => boolean

/** Element Plus 原生配置，值和模式由 C_Date 管理。 */
export type DateEndpointProps = Omit<
  DatePickerPropsPublic,
  'modelValue' | 'type' | 'valueFormat' | 'size'
> & {
  size?: DatePickerPropsPublic['size'] | 'medium'
  'disabled-date'?: DatePickerPropsPublic['disabledDate']
  /** @deprecated 使用 disabledDate，直接接收 Date。 */
  isDateDisabled?: LegacyDisabledDate
  'is-date-disabled'?: LegacyDisabledDate
}

export interface DateRuntimeProps<
  M extends DatePickerMode | undefined = DatePickerMode,
> {
  modelValue?: DateModelValue<NoInfer<M>>
  mode?: M
  placeholder?: string
  startPlaceholder?: string
  endPlaceholder?: string
  disabled?: boolean
  readonly?: boolean
  size?: 'small' | 'medium' | 'large'
  clearable?: boolean
  format?: string
  disabledBeforeToday?: boolean
  disabledAfterToday?: boolean
  disabledDate?: DatePickerPropsPublic['disabledDate']
  valueFormat?: string
  startDateProps?: DateEndpointProps
  endDateProps?: DateEndpointProps
  /** @deprecated Use modelValue. */
  singleDate?: DateValue
  /** @deprecated Use modelValue. */
  singleDateTime?: DateValue
  /** @deprecated Use modelValue. */
  dateRange?: DateRangeValue
  /** @deprecated Use modelValue. */
  dateTimeRange?: DateRangeValue
  /** @deprecated Use modelValue. */
  smartRange?: DateRangeValue
}

/** 显式模式保留 undefined；省略模式时只允许默认分支的模型。 */
export type DateProps<M extends DatePickerMode | undefined = DatePickerMode> =
  Omit<DateRuntimeProps<M>, 'mode' | 'modelValue'> &
    (
      | { mode: M; modelValue?: DateModelValue<NoInfer<M>> }
      | ('date' extends M
          ? { mode?: undefined; modelValue?: DateValue }
          : never)
    )

export interface DateEmits<
  M extends DatePickerMode | undefined = DatePickerMode,
> {
  'update:modelValue': [value: DateModelValue<M>]
  /** @deprecated Use update:modelValue with mode="date". */
  'update:singleDate': [value: DateValue]
  /** @deprecated Use update:modelValue with mode="datetime". */
  'update:singleDateTime': [value: DateValue]
  /** @deprecated Use update:modelValue with mode="daterange". */
  'update:dateRange': [value: DateRangeValue]
  /** @deprecated Use update:modelValue with mode="datetimerange". */
  'update:dateTimeRange': [value: DateRangeValue]
  /** @deprecated Use update:modelValue with mode="smart-range". */
  'update:smartRange': [value: DateRangeValue]
  change: [value: DateModelValue<M>]
}

export interface DateExpose {
  clearAll: () => void
}
