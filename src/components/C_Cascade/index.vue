<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-05-28
 * @Description: 级联选择组件
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div class="c-cascade">
    <ElSelect
      v-for="index in levels"
      :key="index"
      :model-value="selectedValues[index]"
      :options="levelOptions[index]"
      clearable
      :empty-values="emptyValues"
      :value-on-clear="null"
      :placeholder="placeholders[index]"
      :size="resolvedSize"
      :disabled="isLevelLocked(index)"
      @update:model-value="handleChange(index, $event)"
      class="c-cascade__level"
    />
  </div>
</template>

<script lang="ts" setup>
  import { ref, computed, watch } from 'vue'
  import { ElSelect } from 'element-plus'
  import {
    normalizeCascadeSelection,
    projectCascadeLevels,
  } from './cascadeSelection'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import { resolveComponentDensity } from '../../core/density'
  import type { CascadeProps, CascadeValue } from './types'

  defineOptions({ name: 'C_Cascade' })

  const props = withDefaults(defineProps<CascadeProps>(), {
    placeholders: () => ['请选择', '请选择', '请选择'],
  })

  const emit = defineEmits<{
    'update:modelValue': [value: CascadeValue]
    change: [value: CascadeValue]
  }>()

  const density = useComponentDensity(() => props.density)
  const resolvedSize = computed(() => {
    const size =
      props.size ??
      (density.value ? resolveComponentDensity(density.value).size : undefined)
    return size === 'medium' ? 'default' : size
  })

  const levels = [0, 1, 2]
  const emptyValues = [null, undefined]
  const selectedValues = ref<(string | number | null)[]>([null, null, null])

  const projected = computed(() =>
    projectCascadeLevels(props.data, selectedValues.value)
  )

  const levelOptions = computed(() =>
    projected.value.map(({ options }) =>
      options.map(item => ({
        label: item.label,
        value: item.value,
      }))
    )
  )

  const isLevelLocked = (index: number) =>
    props.disabled ||
    props.readonly ||
    (index > 0 && !projected.value[index - 1]?.selected)

  const handleChange = (index: number, value: unknown) => {
    if (isLevelLocked(index)) return
    if (
      value !== null &&
      typeof value !== 'string' &&
      typeof value !== 'number'
    )
      return
    // 候选数据更新后，已打开的选择器可能仍发出上一组选项的键。
    if (
      value !== null &&
      !projected.value[index]?.options.some(item => item.value === value)
    )
      return
    selectedValues.value[index] = value
    selectedValues.value.splice(
      index + 1,
      levels.length - index - 1,
      ...Array(levels.length - index - 1).fill(null)
    )
    emitValue()
  }

  const getSelectedItem = (index: number) => {
    const item = projected.value[index]?.selected
    return item ? { label: item.label, value: item.value } : null
  }

  const emitValue = () => {
    const result: CascadeValue = {
      primary: getSelectedItem(0),
      secondary: getSelectedItem(1),
      tertiary: getSelectedItem(2),
    }
    emit('update:modelValue', result)
    emit('change', result)
  }

  watch(
    () => [props.modelValue, props.data] as const,
    ([modelValue, data]) => {
      selectedValues.value = normalizeCascadeSelection(
        data,
        modelValue,
        selectedValues.value
      )
    },
    { immediate: true, deep: true }
  )
</script>

<style scoped lang="scss">
  .c-cascade {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    .c-cascade__level {
      min-width: 0;
      flex: 1 1 120px;
    }
  }
</style>
