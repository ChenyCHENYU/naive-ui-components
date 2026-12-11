<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-05-28
 * @Description: 日期选择器组件
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div class="inline-block">
    <ElDatePicker
      v-if="mode !== 'smart-range'"
      v-bind="pickerAttrs()"
      :model-value="pickerModel"
      :type="mode"
      :placeholder="
        placeholder || (mode === 'datetime' ? '请选择日期时间' : '请选择日期')
      "
      :start-placeholder="
        startPlaceholder ||
        (mode === 'datetimerange' ? '开始日期时间' : '开始日期')
      "
      :end-placeholder="
        endPlaceholder ||
        (mode === 'datetimerange' ? '结束日期时间' : '结束日期')
      "
      :disabled="disabled"
      :readonly="readonly"
      :size="resolvedSize"
      :format="pickerFormat"
      :value-format="undefined"
      :clearable="clearable"
      :disabled-date="basicDisabledDate"
      @update:model-value="updatePicker"
    />

    <div
      v-else
      class="flex gap-2.5 items-center"
    >
      <ElDatePicker
        class="flex-1"
        v-bind="startDateProps"
        :model-value="startPickerModel"
        type="date"
        :placeholder="
          startDateProps.placeholder ?? (startPlaceholder || '请选择开始日期')
        "
        :size="toElementSize(startDateProps.size ?? resolvedSize)"
        :format="
          toElementDateFormat(startDateProps.format ?? resolvedDisplayFormat)
        "
        :value-format="undefined"
        :clearable="startDateProps.clearable ?? clearable"
        :disabled="disabled || startDateProps.disabled === true"
        :readonly="readonly || startDateProps.readonly === true"
        :disabled-date="smartStartDisabledDate"
        @update:model-value="updateSmartStart"
      />
      <ElDatePicker
        class="flex-1"
        v-bind="endDateProps"
        :model-value="endPickerModel"
        type="date"
        :placeholder="
          endDateProps.placeholder ?? (endPlaceholder || '请选择结束日期')
        "
        :size="toElementSize(endDateProps.size ?? resolvedSize)"
        :format="
          toElementDateFormat(endDateProps.format ?? resolvedDisplayFormat)
        "
        :value-format="undefined"
        :clearable="endDateProps.clearable ?? clearable"
        :disabled="endDateDisabled || endDateProps.disabled === true"
        :readonly="readonly || endDateProps.readonly === true"
        :disabled-date="endDisabledDate"
        @update:model-value="updateSmartEnd"
      />
    </div>
  </div>
</template>

<script lang="ts" setup generic="M extends DatePickerMode | undefined = 'date'">
  import { ref, watch, computed, useAttrs } from 'vue'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import { resolveComponentDensity } from '../../core/density'
  import { ElDatePicker } from 'element-plus'
  import { formatLocalTime, parseLocalTime } from '../../utils/localTime'
  import { localDayStart, toElementDateFormat } from './dateUtils'
  import type {
    DateRuntimeProps,
    DatePickerMode,
    DateModelValue,
    DateRangeValue,
    DateValue,
    DateEmits,
    DateExpose,
    DateEndpointProps,
  } from './types'

  defineOptions({ name: 'C_Date' })

  const props = withDefaults(defineProps<DateRuntimeProps<M>>(), {
    placeholder: '',
    startPlaceholder: '',
    endPlaceholder: '',
    disabled: false,
    clearable: true,
    disabledBeforeToday: false,
    disabledAfterToday: false,
    startDateProps: () => ({}),
    endDateProps: () => ({}),
    singleDate: null,
    singleDateTime: null,
    dateRange: null,
    dateTimeRange: null,
    smartRange: null,
  })

  const emits = defineEmits<DateEmits<M>>()
  const attrs = useAttrs()
  const density = useComponentDensity()
  // 未设置区域密度时，让宿主的表单继续决定控件尺寸。
  const resolvedSize = computed(() =>
    toElementSize(
      props.size ??
        (density.value
          ? resolveComponentDensity(density.value).size
          : undefined)
    )
  )
  const mode = computed(() => props.mode ?? 'date')
  function pickerAttrs() {
    const native = { ...attrs }
    delete native.class
    delete native.style
    delete native.isDateDisabled
    delete native['is-date-disabled']
    return native
  }

  function toElementSize(size?: 'small' | 'medium' | 'default' | 'large' | '') {
    return size === 'medium' ? 'default' : size
  }

  /** 模式分支确定值形状；类型转换仅留在包的事件桥接边界。 */
  const modeValue = (value: DateModelValue): DateModelValue<M> =>
    value as DateModelValue<M>

  const resolvedValueFormat = computed(() => {
    if (props.valueFormat) return props.valueFormat
    return mode.value.includes('datetime')
      ? 'yyyy-MM-dd HH:mm:ss'
      : 'yyyy-MM-dd'
  })

  const resolvedDisplayFormat = computed(
    () =>
      props.format ??
      (mode.value.includes('datetime') ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd')
  )
  const pickerFormat = computed(() =>
    toElementDateFormat(resolvedDisplayFormat.value)
  )

  function toNativeDate(value: DateValue) {
    if (value === null) return null
    const timestamp = parseLocalTime(value, resolvedValueFormat.value)
    return timestamp === null ? null : new Date(timestamp)
  }

  function fromNativeDate(value: Date) {
    return formatLocalTime(value.getTime(), resolvedValueFormat.value)
  }

  /** 标准模型优先，保留各旧双向绑定及其原有通知顺序。 */
  function bindDateValue<V extends DateModelValue>(
    readLegacy: () => V,
    updateLegacy: (value: V) => void
  ) {
    return computed<V>({
      get: () =>
        props.modelValue === undefined ? readLegacy() : (props.modelValue as V),
      set: value => {
        emits('update:modelValue', modeValue(value))
        updateLegacy(value)
        emits('change', modeValue(value))
      },
    })
  }

  const singleDateModel = bindDateValue(
    () => props.singleDate ?? null,
    value => emits('update:singleDate', value)
  )
  const singleDateTimeModel = bindDateValue(
    () => props.singleDateTime ?? null,
    value => emits('update:singleDateTime', value)
  )
  const dateRangeModel = bindDateValue(
    () => props.dateRange ?? null,
    value => emits('update:dateRange', value)
  )
  const dateTimeRangeModel = bindDateValue(
    () => props.dateTimeRange ?? null,
    value => emits('update:dateTimeRange', value)
  )

  const pickerModel = computed(() => {
    switch (mode.value) {
      case 'date':
        return toNativeDate(singleDateModel.value)
      case 'datetime':
        return toNativeDate(singleDateTimeModel.value)
      case 'daterange':
        return toNativeRange(dateRangeModel.value)
      case 'datetimerange':
        return toNativeRange(dateTimeRangeModel.value)
      default:
        return null
    }
  })

  function toNativeRange(value: DateRangeValue) {
    if (value === null) return null
    const start = toNativeDate(value[0])
    const end = toNativeDate(value[1])
    return start && end ? [start, end] : null
  }

  function updatePicker(value: unknown) {
    if (props.disabled || props.readonly) return
    switch (mode.value) {
      case 'date':
        singleDateModel.value =
          value instanceof Date ? fromNativeDate(value) : null
        break
      case 'datetime':
        singleDateTimeModel.value =
          value instanceof Date ? fromNativeDate(value) : null
        break
      case 'daterange':
        dateRangeModel.value = fromNativeRange(value)
        break
      case 'datetimerange':
        dateTimeRangeModel.value = fromNativeRange(value)
        break
    }
  }

  function fromNativeRange(value: unknown): DateRangeValue {
    if (!Array.isArray(value) || value.length !== 2) return null
    const [start, end] = value
    if (!(start instanceof Date) || !(end instanceof Date)) return null
    const startValue = fromNativeDate(start)
    const endValue = fromNativeDate(end)
    return startValue === null || endValue === null
      ? null
      : [startValue, endValue]
  }

  // —— smart-range：两个独立 ref（prop 名为 smartRange，start/endDate 无命名冲突）——
  const startDate = ref<DateValue>(null)
  const endDate = ref<DateValue>(null)
  const startPickerModel = computed(() => toNativeDate(startDate.value))
  const endPickerModel = computed(() => toNativeDate(endDate.value))
  const endDateDisabled = computed(
    () => props.disabled || startDate.value === null
  )
  const smartRangeValue = computed(() =>
    props.modelValue === undefined
      ? props.smartRange
      : (props.modelValue as DateRangeValue)
  )
  const startDay = computed(() => {
    if (startDate.value === null) return null
    const timestamp = parseLocalTime(startDate.value, resolvedValueFormat.value)
    return timestamp === null ? null : localDayStart(timestamp)
  })
  let awaitingClear = false

  watch(
    [mode, smartRangeValue],
    ([nextMode, value], [previousMode]) => {
      // 父组件回写刚发出的 null 时保留待补全的开始日期。
      const isClearEcho =
        awaitingClear && previousMode === nextMode && value === null
      awaitingClear = false
      if (nextMode !== 'smart-range' || isClearEcho) return
      startDate.value = value?.[0] ?? null
      endDate.value = value?.[1] ?? null
    },
    { immediate: true, deep: true }
  )

  function publishSmartRange() {
    const start = startDate.value
    const end = endDate.value
    const value: DateRangeValue =
      start !== null && end !== null ? [start, end] : null
    awaitingClear =
      value === null && start !== null && smartRangeValue.value != null
    emits('update:modelValue', modeValue(value))
    emits('update:smartRange', value)
    emits('change', modeValue(value))
  }

  function updateSmartStart(value: unknown) {
    if (smartEndpointLocked(props.startDateProps)) return
    const start = value instanceof Date ? value.getTime() : null
    if (value instanceof Date && smartStartDisabledDate(value, 'input')) return
    startDate.value = value instanceof Date ? fromNativeDate(value) : null
    const end = endPickerModel.value?.getTime() ?? null
    if (!isOrderedRange(start, end)) endDate.value = null
    publishSmartRange()
  }

  function updateSmartEnd(value: unknown) {
    if (endDateDisabled.value || smartEndpointLocked(props.endDateProps)) return
    if (value instanceof Date && endDisabledDate(value, 'input')) return
    endDate.value = value instanceof Date ? fromNativeDate(value) : null
    publishSmartRange()
  }

  function smartEndpointLocked(endpoint: DateEndpointProps): boolean {
    return (
      props.disabled ||
      props.readonly ||
      endpoint.disabled === true ||
      endpoint.readonly === true
    )
  }

  function isOrderedRange(start: number | null, end: number | null): boolean {
    return (
      start !== null &&
      end !== null &&
      localDayStart(end) >= localDayStart(start)
    )
  }

  const singleDisabledDate = (value: Date): boolean => {
    if (!props.disabledBeforeToday && !props.disabledAfterToday) return false
    const today = localDayStart(Date.now())
    const day = localDayStart(value.getTime())
    return (
      (props.disabledBeforeToday && day < today) ||
      (props.disabledAfterToday && day > today)
    )
  }

  function customDisabledDate(
    value: Date,
    endpoint: DateEndpointProps,
    source: 'date' | 'input' = 'date'
  ): boolean {
    const legacy = endpoint.isDateDisabled ?? endpoint['is-date-disabled']
    const native = endpoint.disabledDate ?? endpoint['disabled-date']
    if (native) return native(value) === true
    if (!legacy && props.disabledDate) return props.disabledDate(value) === true
    return legacyDisabledDate(
      legacy ?? attrs.isDateDisabled ?? attrs['is-date-disabled'],
      value,
      source
    )
  }

  function legacyDisabledDate(
    disabledDate: unknown,
    value: Date,
    source: 'date' | 'input'
  ): boolean {
    return (
      typeof disabledDate === 'function' &&
      disabledDate(value.getTime(), {
        type: source,
        ...(source === 'date' && {
          year: value.getFullYear(),
          month: value.getMonth() + 1,
          date: value.getDate(),
        }),
      }) === true
    )
  }

  const basicDisabledDate = (value: Date) =>
    singleDisabledDate(value) || customDisabledDate(value, {})

  const smartStartDisabledDate = (
    value: Date,
    source: 'date' | 'input' = 'date'
  ) =>
    singleDisabledDate(value) ||
    customDisabledDate(value, props.startDateProps, source)

  const endDisabledDate = (
    value: Date,
    source: 'date' | 'input' = 'date'
  ): boolean => {
    const start = startDay.value
    return (
      start === null ||
      localDayStart(value.getTime()) < start ||
      singleDisabledDate(value) ||
      customDisabledDate(value, props.endDateProps, source)
    )
  }

  // clearAll：emit 驱动父组件清空同名绑定，同时重置 smart-range 内部 ref
  defineExpose<DateExpose>({
    clearAll: () => {
      awaitingClear = false
      startDate.value = null
      endDate.value = null
      emits('update:modelValue', modeValue(null))
      emits('update:singleDate', null)
      emits('update:singleDateTime', null)
      emits('update:dateRange', null)
      emits('update:dateTimeRange', null)
      emits('update:smartRange', null)
      emits('change', modeValue(null))
    },
  })
</script>
