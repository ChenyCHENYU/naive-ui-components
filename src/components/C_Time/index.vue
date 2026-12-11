<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-05-29
 * @Description: 时间选择器 — 薄 UI 壳，逻辑由 useTimeSelection 驱动
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-time-wrapper"
    :style="themeStyle"
  >
    <!-- 时间段选择模式 -->
    <div
      v-if="mode === 'range'"
      class="time-range-container"
      @change.capture="checkEndInput"
    >
      <ElTimePicker
        :placeholder="startPlaceholder"
        v-bind="startPicker.nativeAttrs.value"
        :model-value="startPicker.date.value"
        :disabled="startTimeDisabled"
        @update:model-value="startPicker.commit"
      />
      <span class="range-separator">至</span>
      <ElTimePicker
        class="c-time-end-picker"
        :placeholder="endPlaceholder"
        v-bind="endPicker.nativeAttrs.value"
        :model-value="endPicker.date.value"
        :disabled="endTimeDisabled"
        @update:model-value="endPicker.commit"
      />
    </div>

    <!-- 单个时间选择模式 -->
    <div
      v-else
      class="time-single-container"
    >
      <ElTimePicker
        :placeholder="placeholder"
        v-bind="singlePicker.nativeAttrs.value"
        :model-value="singlePicker.date.value"
        :disabled="singleTimeDisabled"
        @update:model-value="singlePicker.commit"
      />
    </div>
  </div>
</template>

<script
  lang="ts"
  setup
  generic="
    M extends TimeMode | undefined = 'range',
    V extends TemporalValueMode = 'timestamp'
  "
>
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { computed, type Ref } from 'vue'
  import { ElTimePicker } from 'element-plus'
  import { useElementTimePicker } from './elementTimePicker'
  import { useTimeSelection } from './composables/useTimeSelection'
  import { parseLocalTime } from '../../utils/localTime'
  import type { TemporalValueMode } from '../../core/temporalField'
  import type {
    TimeRuntimeProps,
    TimeEmits,
    TimeMode,
    TimeExpose,
  } from './types'

  defineOptions({ name: 'C_Time' })
  const themeStyle = useElementComponentTheme()

  const props = withDefaults(defineProps<TimeRuntimeProps<M, V>>(), {
    startPlaceholder: '请选择开始时间',
    endPlaceholder: '请选择结束时间',
    placeholder: '请选择时间',
    format: 'HH:mm',
    useHours: true,
    useMinutes: true,
    useSeconds: false,
    hourStep: 1,
    minuteStep: 30,
    secondStep: 1,
    startTimeProps: () => ({}),
    endTimeProps: () => ({}),
    attrs: () => ({}),
    defaultStartTime: null,
    defaultEndTime: null,
    defaultSingleTime: null,
    enableTimeRestriction: false,
    clearable: undefined,
  })

  const emit = defineEmits<TimeEmits<M, V>>()
  const mode = computed(() => props.mode ?? 'range')

  const {
    startTime,
    endTime,
    singleTime,
    startTimeDisabled,
    endTimeDisabled,
    singleTimeDisabled,
    mergedStartAttrs,
    mergedEndAttrs,
    mergedAttrs,
    isEndHourDisabled,
    isEndMinuteDisabled,
    isEndSecondDisabled,
    isEndValueInvalid,
    handleStartTimeChange,
    handleEndTimeChange,
    handleSingleTimeChange,
    reset,
  } = useTimeSelection(
    props,
    // 引擎按当前 mode 生成对应值；桥接层保留公开事件的模式推导。
    emit as Parameters<typeof useTimeSelection>[1]
  )

  const startPicker = useElementTimePicker(
    mergedStartAttrs,
    startTime,
    handleStartTimeChange
  )
  const endPicker = useElementTimePicker(
    mergedEndAttrs,
    endTime,
    handleEndTimeChange,
    {
      hour: hour => props.enableTimeRestriction && isEndHourDisabled(hour),
      minute: (minute, hour) =>
        props.enableTimeRestriction && isEndMinuteDisabled(minute, hour),
      second: (second, minute, hour) =>
        props.enableTimeRestriction &&
        isEndSecondDisabled(second, minute, hour),
    }
  )
  const singlePicker = useElementTimePicker(
    mergedAttrs,
    singleTime,
    handleSingleTimeChange
  )

  function checkEndInput(event: Event) {
    const input = event.target
    if (
      !props.enableTimeRestriction ||
      !(input instanceof HTMLInputElement) ||
      !input.closest('.c-time-end-picker')
    )
      return
    // 原生面板拒绝无效输入时不会派发更新；组件仍保留旧的清空结束时间语义。
    const value = parseLocalTime(input.value, mergedEndAttrs.value.format)
    if (value !== null && isEndValueInvalid(value)) handleEndTimeChange(value)
  }

  defineExpose({
    reset,
    startTime,
    endTime,
    singleTime,
  } satisfies {
    [K in keyof TimeExpose]: TimeExpose[K] | Ref<TimeExpose[K]>
  })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
