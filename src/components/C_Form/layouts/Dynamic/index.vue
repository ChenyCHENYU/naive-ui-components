<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 表单组件 - 动态表单组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->

<template>
  <div class="c-form-dynamic">
    <!-- 动态控制面板 -->
    <div
      v-if="showControls && isDynamicStateAvailable"
      class="dynamic-controls"
    >
      <LayoutCard
        title="动态表单控制"
        :bordered="false"
      >
        <template #header-extra>
          <ElBadge
            :value="dynamicFieldsCount"
            type="warning"
          >
            <C_Icon
              :name="'mdi:layers'"
              :size="16"
            />
          </ElBadge>
        </template>

        <div class="c-form-layout-actions">
          <ElSpace>
            <ElButton
              :size="nativeSize(controlSize) ?? 'small'"
              type="primary"
              :disabled="!canAddMoreFields"
              @click="handleAddField"
            >
              <template #icon>
                <C_Icon
                  :name="'mdi:plus'"
                  :size="14"
                />
              </template>
              添加字段 ({{ dynamicFieldsCount }}/{{ maxFields }})
            </ElButton>

            <ElButton
              :size="nativeSize(controlSize) ?? 'small'"
              type="warning"
              :disabled="dynamicFieldsCount === 0"
              @click="handleRemoveField"
            >
              <template #icon>
                <C_Icon
                  :name="'mdi:minus'"
                  :size="14"
                />
              </template>
              移除字段
            </ElButton>

            <ElButton
              :size="nativeSize(controlSize) ?? 'small'"
              type="danger"
              :disabled="dynamicFieldsCount === 0"
              @click="handleClearFields"
            >
              <template #icon>
                <C_Icon
                  :name="'mdi:delete-sweep'"
                  :size="14"
                />
              </template>
              清空动态
            </ElButton>
          </ElSpace>

          <!-- 最大字段数配置 -->
          <div class="max-fields-config">
            <span>最大字段数:</span>
            <ElInputNumber
              :model-value="maxFields"
              @update:model-value="handleMaxFieldsChange"
              :min="5"
              :max="50"
              :size="nativeSize(controlSize) ?? 'small'"
              style="width: 100px"
            />
          </div>
        </div>

        <!-- 状态信息 -->
        <div class="dynamic-stats">
          <ElSpace>
            <ElTag type="info">总字段: {{ totalFieldsCount }}</ElTag>
            <ElTag type="warning">动态: {{ dynamicFieldsCount }}</ElTag>
          </ElSpace>
        </div>
      </LayoutCard>
    </div>

    <!-- 状态不可用时的提示 -->
    <div
      v-else-if="showControls && !isDynamicStateAvailable"
      class="dynamic-controls-fallback"
    >
      <LayoutCard
        title="动态表单控制 (静态模式)"
        :bordered="false"
      >
        <ElAlert
          type="info"
          show-icon
        >
          当前为静态模式，如需动态功能请在父组件中提供动态表单状态。
        </ElAlert>
      </LayoutCard>
    </div>

    <!-- 表单项渲染区域 -->
    <div class="dynamic-form-items">
      <div
        class="dynamic-grid"
        :style="{
          gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          gap: `${gridGutter}px`,
        }"
      >
        <div
          v-for="(item, index) in formItems"
          :key="getItemKey(item, index)"
          :style="{
            gridColumn: `span ${Math.min(gridCols, getItemSpan(index))}`,
          }"
        >
          <div
            class="dynamic-item-wrapper"
            :class="{ 'is-dynamic-field': isDynamicField(item) }"
          >
            <component :is="item" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import {
    ElAlert,
    ElBadge,
    ElButton,
    ElInputNumber,
    ElSpace,
    ElTag,
  } from 'element-plus'
  import LayoutCard from '../LayoutCard.vue'
  import { nativeSize } from '../../../../adapters/element-plus/fieldProps'
  import { computed, inject, type VNode } from 'vue'
  import type {
    DynamicFieldConfig,
    LayoutConfig,
    FormOption,
  } from '../../types'
  import {
    DYNAMIC_FORM_STATE_KEY,
    type DynamicFormStateType,
  } from '../../composables/useDynamicFormState'
  import C_Icon from '../../../C_Icon/index.vue'
  import { fieldNodeKey, fieldNodePath } from '../fieldNode'

  /* ================= 接口定义 ================= */
  interface Props {
    controlSize?: 'small' | 'medium' | 'large'
    formItems: VNode[]
    layoutConfig?: LayoutConfig
    options?: FormOption[]
    dynamicFormState?: DynamicFormStateType | null
  }

  /* ================= 组件配置 ================= */
  const props = withDefaults(defineProps<Props>(), {
    layoutConfig: () => ({}),
    options: () => [],
    dynamicFormState: null,
  })

  const emit = defineEmits<{
    'field-add': [fieldConfig: DynamicFieldConfig]
    'field-remove': [fieldId: string]
    'fields-clear': []
  }>()

  /* ================= 状态管理 ================= */
  const injectedDynamicState = inject<DynamicFormStateType | null>(
    DYNAMIC_FORM_STATE_KEY,
    null
  )

  const dynamicState = computed(
    () => props.dynamicFormState || injectedDynamicState
  )
  const isDynamicStateAvailable = computed(() => !!dynamicState.value)

  /* ================= 计算属性 ================= */
  const gridCols = computed(() => props.layoutConfig?.dynamic?.grid?.cols ?? 24)
  const gridGutter = computed(
    () => props.layoutConfig?.dynamic?.grid?.gutter ?? 16
  )
  const showControls = computed(
    () => props.layoutConfig?.dynamic?.controls?.showControls !== false
  )

  const maxFields = computed(() => {
    return (
      dynamicState.value?.state.config.maxFields ??
      props.layoutConfig?.dynamic?.dynamic?.maxFields ??
      50
    )
  })

  const dynamicFieldsCount = computed(
    () => dynamicState.value?.dynamicFieldsCount.value ?? 0
  )
  const canAddMoreFields = computed(
    () => dynamicState.value?.canAddMoreFields.value ?? false
  )
  const totalFieldsCount = computed(() => props.formItems.length)

  const handleAddField = (): void => {
    const field = dynamicState.value?.addField()
    if (field) emit('field-add', field)
  }

  const handleRemoveField = (): void => {
    const field = dynamicState.value?.removeField()
    if (field) emit('field-remove', field.prop)
  }

  const handleClearFields = (): void => {
    const removedCount = dynamicState.value?.clearDynamicFields() ?? 0
    if (removedCount > 0) emit('fields-clear')
  }

  const handleMaxFieldsChange = (value: number | null | undefined): void => {
    if (value !== null) dynamicState.value?.updateConfig({ maxFields: value })
  }

  /* ================= 工具方法 ================= */
  const getItemKey = (item: VNode, index: number) =>
    fieldNodeKey(item, `dynamic-item-${index}`)

  const getItemSpan = (index: number): number => {
    const span = props.options?.[index]?.layout?.span
    return typeof span === 'number' && span > 0 && span <= gridCols.value
      ? span
      : Math.min(12, gridCols.value)
  }

  const isDynamicField = (item: VNode): boolean => {
    if (!dynamicState.value) return false
    const fieldId = fieldNodePath(item) ?? item.key?.toString() ?? ''
    return dynamicState.value.state.dynamicFields.some(
      field => field.prop === fieldId
    )
  }

  /* ================= 对外暴露 ================= */
  defineExpose({
    addField: () => dynamicState.value?.addField(),
    removeField: () => dynamicState.value?.removeField(),
    clearAllDynamic: () => dynamicState.value?.clearDynamicFields(),
    isDynamicStateAvailable,
    dynamicState,
  })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
