<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-05-28
 * @Description: 级联选择组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div class="n-cascade-selector">
    <NSelect
      v-for="index in levels"
      :key="index"
      :value="selectedValues[index]"
      :options="levelOptions[index]"
      clearable
      :placeholder="placeholders[index]"
      :size="resolvedSize"
      :disabled="isLevelLocked(index)"
      @update:value="handleChange(index, $event)"
      class="n-select-item"
    />
  </div>
</template>

<script lang="ts" setup>
  import { ref, computed, watch } from 'vue'
  import { NSelect } from 'naive-ui'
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
  const resolvedSize = computed(
    () =>
      props.size ??
      (density.value ? resolveComponentDensity(density.value).size : undefined)
  )

  const levels = [0, 1, 2]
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
  .n-cascade-selector {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    .n-select-item {
      min-width: 0;
      flex: 1 1 120px;
    }
  }
</style>
