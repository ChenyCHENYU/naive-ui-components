<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 表单组件 - 自定义布局组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->

<template>
  <div class="custom-layout">
    <!-- 顶部工具栏 -->
    <LayoutCard
      :bordered="false"
      class="toolbar-card"
    >
      <div class="toolbar-content">
        <!-- 模式切换 -->
        <div class="mode-section">
          <span class="section-label">自定义模式:</span>
          <ElButtonGroup>
            <ElButton
              :type="isDesignMode ? 'primary' : 'default'"
              @click="isDesignMode = true"
              :size="nativeSize(controlSize) ?? 'small'"
            >
              🎨 设计模式
            </ElButton>
            <ElButton
              :type="!isDesignMode ? 'primary' : 'default'"
              @click="isDesignMode = false"
              :size="nativeSize(controlSize) ?? 'small'"
            >
              📝 填写模式
            </ElButton>
          </ElButtonGroup>
        </div>

        <!-- 统计信息 -->
        <div class="stats-section">
          <div class="stat-item">
            <div class="stat-value">{{ customAreas.length }}</div>
            <div class="stat-label">自定义区域</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">{{ totalFieldsCount }}</div>
            <div class="stat-label">字段总数</div>
          </div>
        </div>

        <!-- 操作按钮 -->
        <div class="actions-section">
          <template v-if="isDesignMode">
            <ElButton
              plain
              @click="handleSaveLayout"
              :size="nativeSize(controlSize) ?? 'small'"
            >
              💾 保存布局
            </ElButton>
            <ElButton
              plain
              @click="handleResetLayout"
              :size="nativeSize(controlSize) ?? 'small'"
            >
              🔄 重置布局
            </ElButton>
          </template>
          <template v-else>
            <ElButton
              plain
              @click="handleExportData"
              :size="nativeSize(controlSize) ?? 'small'"
            >
              📊 导出数据
            </ElButton>
          </template>
        </div>
      </div>
    </LayoutCard>

    <!-- 设计模式工具面板 -->
    <LayoutCard
      v-if="isDesignMode"
      class="design-panel"
      title="🎨 设计工具"
    >
      <div class="design-tools">
        <div class="tool-group">
          <span class="group-label">添加区域:</span>
          <ElButton
            @click="addArea('horizontal')"
            :size="nativeSize(controlSize) ?? 'small'"
          >
            ➡️ 水平区域
          </ElButton>
          <ElButton
            @click="addArea('vertical')"
            :size="nativeSize(controlSize) ?? 'small'"
          >
            ⬇️ 垂直区域
          </ElButton>
          <ElButton
            @click="addArea('grid')"
            :size="nativeSize(controlSize) ?? 'small'"
          >
            ⚏ 网格区域
          </ElButton>
        </div>
      </div>
    </LayoutCard>

    <!-- 主画布区域 -->
    <div
      class="layout-canvas"
      :class="{ 'design-mode': isDesignMode }"
    >
      <!-- 设计模式 -->
      <template v-if="isDesignMode">
        <div
          class="canvas-hint"
          v-if="customAreas.length === 0"
        >
          <div class="hint-content">
            <h3>🎨 开始自定义你的布局</h3>
            <p>点击上方按钮添加区域</p>
          </div>
        </div>

        <!-- 区域列表 -->
        <div
          v-else
          class="areas-container"
        >
          <div
            v-for="area in customAreas"
            :key="area.id"
            class="custom-area"
            :class="`area-${area.type}`"
          >
            <div class="area-header">
              <div class="area-info">
                <ElInput
                  v-if="editingTitleId === area.id"
                  v-model="area.title"
                  :size="nativeSize(controlSize) ?? 'small'"
                  @blur="editingTitleId = ''"
                  @keyup.enter="editingTitleId = ''"
                  class="title-input"
                />
                <span
                  v-else
                  class="area-title"
                  @click="editingTitleId = area.id"
                >
                  {{ area.title }}
                </span>
                <ElTag :size="nativeSize(controlSize) ?? 'small'"
                  >{{ area.fields.length }} 字段</ElTag
                >
              </div>
              <div class="area-controls">
                <ElButton
                  text
                  @click="deleteArea(area.id)"
                  size="small"
                  type="danger"
                  title="删除区域"
                >
                  🗑️
                </ElButton>
              </div>
            </div>

            <!-- 字段容器（可拖入） -->
            <VueDraggable
              v-model="area.fields"
              class="area-fields"
              :group="{ name: 'form-fields', pull: true, put: true }"
              :animation="200"
              ghost-class="field-ghost"
              item-key="id"
            >
              <div
                v-for="field in area.fields"
                :key="field.id"
                class="field-item"
              >
                <div class="field-preview">
                  <span class="drag-handle">⠿</span>
                  <span class="field-label">{{
                    field.label || field.prop
                  }}</span>
                  <span class="field-type">{{
                    getFieldTypeName(field.type)
                  }}</span>
                  <ElButton
                    text
                    size="small"
                    type="danger"
                    @click="removeFieldFromArea(area.id, field.id)"
                    title="移出字段"
                  >
                    ✕
                  </ElButton>
                </div>
              </div>
            </VueDraggable>

            <div
              class="area-drop-zone"
              v-if="area.fields.length === 0"
            >
              从下方字段池拖拽字段到这里
            </div>
          </div>
        </div>

        <!-- 字段池（可拖出） -->
        <LayoutCard
          class="field-pool"
          title="📦 可用字段"
        >
          <VueDraggable
            v-model="availableFields"
            class="pool-fields-grid"
            :group="{ name: 'form-fields', pull: 'clone', put: true }"
            :animation="200"
            :sort="false"
            ghost-class="field-ghost"
            item-key="id"
            :clone="cloneField"
          >
            <div
              v-for="field in availableFields"
              :key="field.id"
              class="pool-field"
            >
              <span class="drag-handle">⠿</span>
              <span class="field-name">{{ field.label || field.prop }}</span>
              <span class="field-type-tag">{{
                getFieldTypeName(field.type)
              }}</span>
            </div>
          </VueDraggable>
        </LayoutCard>
      </template>

      <!-- 填写模式 -->
      <template v-else>
        <div
          v-if="customAreas.length === 0"
          class="empty-layout"
        >
          <ElEmpty description="尚未设计布局">
            <template #default>
              <ElButton
                @click="isDesignMode = true"
                type="primary"
              >
                🎨 开始设计
              </ElButton>
            </template>
          </ElEmpty>
        </div>

        <div
          v-else
          class="form-container"
        >
          <div class="form-areas">
            <div
              v-for="area in customAreas"
              :key="area.id"
              class="form-area"
              :class="`area-${area.type}`"
            >
              <LayoutCard
                v-if="area.fields.length > 0"
                :title="area.title"
              >
                <div
                  class="area-form-items"
                  :class="`layout-${area.type}`"
                >
                  <component
                    v-for="field in area.fields"
                    :key="field.prop"
                    :is="getFormItemForField(field)"
                  />
                </div>
              </LayoutCard>
              <ElEmpty
                v-else
                description="此区域暂无字段"
              >
                <template #default>
                  <ElButton
                    @click="isDesignMode = true"
                    :size="nativeSize(controlSize) ?? 'small'"
                    plain
                  >
                    🎨 添加字段
                  </ElButton>
                </template>
              </ElEmpty>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
  import {
    ElButton,
    ElButtonGroup,
    ElEmpty,
    ElInput,
    ElTag,
  } from 'element-plus'
  import LayoutCard from '../LayoutCard.vue'
  import { nativeSize } from '../../../../adapters/element-plus/fieldProps'
  import { ref, computed, watch, watchEffect, type VNode } from 'vue'
  import { VueDraggable } from 'vue-draggable-plus'
  import type { FormOption } from '../../types'
  import { fieldNodePath } from '../fieldNode'

  /* 接口定义 */
  interface CustomArea {
    id: string
    title: string
    type: 'horizontal' | 'vertical' | 'grid'
    fields: DraggableFormOption[]
  }

  interface DraggableFormOption extends FormOption {
    id: string
  }

  interface Props {
    controlSize?: 'small' | 'medium' | 'large'
    options?: FormOption[]
    formItems?: VNode[]
    formData?: Record<string, unknown>
  }

  const props = withDefaults(defineProps<Props>(), {
    options: () => [],
    formItems: () => [],
    formData: () => ({}),
  })

  const emit = defineEmits<{
    'fields-change': [fields: FormOption[]]
    'export-data': [
      data: {
        layout: CustomArea[]
        formData: Record<string, unknown>
        timestamp: string
      },
    ]
  }>()

  /* 响应式状态 */
  const isDesignMode = ref(true)
  const customAreas = ref<CustomArea[]>([])
  const availableFields = ref<DraggableFormOption[]>([])
  const editingTitleId = ref<string | number>('')

  /* 计算属性 */
  const allFormOptions = computed<FormOption[]>(() => {
    if (props.options?.length > 0) {
      return props.options
    }

    return props.formItems.flatMap(item => {
      const path = fieldNodePath(item)
      if (!path) return []
      const label: unknown = item.props?.label
      return [
        {
          prop: path,
          label: typeof label === 'string' && label ? label : path,
          type: 'input',
          show: true,
        },
      ]
    })
  })

  const totalFieldsCount = computed(() =>
    customAreas.value.reduce((total, area) => total + area.fields.length, 0)
  )

  /* 工具函数 */
  const generateId = () =>
    `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`

  const getFieldTypeName = (type: string) => {
    const typeMap: Record<string, string> = {
      input: '输入框',
      select: '下拉框',
      radio: '单选框',
      checkbox: '复选框',
      textarea: '文本域',
      date: '日期',
      number: '数字',
    }
    return typeMap[type] || type
  }

  const getFormItemForField = (field: FormOption) => {
    return (
      props.formItems.find(item => fieldNodePath(item) === field.prop) ?? null
    )
  }

  /* 布局操作 */
  const addArea = (type: 'horizontal' | 'vertical' | 'grid') => {
    const area: CustomArea = {
      id: generateId(),
      title: `${type === 'horizontal' ? '水平' : type === 'vertical' ? '垂直' : '网格'}区域`,
      type,
      fields: [],
    }
    customAreas.value.push(area)
  }

  const deleteArea = (areaId: string | number) => {
    const index = customAreas.value.findIndex(area => area.id === areaId)
    if (index !== -1) {
      customAreas.value.splice(index, 1)
    }
  }

  /** 克隆字段（从字段池拖出时使用副本，保证字段池不丢数据） */
  const cloneField = (field: DraggableFormOption) => ({
    ...field,
    id: `${field.prop}-${generateId()}`,
  })

  /** 从指定区域移除字段 */
  const removeFieldFromArea = (
    areaId: string | number,
    fieldId: string | number
  ) => {
    const area = customAreas.value.find(a => a.id === areaId)
    if (area) {
      const idx = area.fields.findIndex(f => f.id === fieldId)
      if (idx !== -1) area.fields.splice(idx, 1)
    }
  }

  const handleSaveLayout = () => {
    const config = JSON.stringify(customAreas.value, null, 2)
    const blob = new Blob([config], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `layout-config-${Date.now()}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleResetLayout = () => {
    customAreas.value = []
  }

  const handleExportData = () => {
    const exportData = {
      layout: customAreas.value,
      formData: props.formData,
      timestamp: new Date().toISOString(),
    }
    emit('export-data', exportData)
  }

  /* 监听器 */
  watchEffect(() => {
    const usedProps = new Set(
      customAreas.value.flatMap(area => area.fields.map(field => field.prop))
    )

    availableFields.value = allFormOptions.value
      .filter(field => !usedProps.has(field.prop))
      .map(field => ({
        ...field,
        id: field.prop,
      }))
  })

  watch(
    () => customAreas.value,
    () => {
      const allFields = customAreas.value.flatMap(area =>
        area.fields.map(field => ({
          ...field,
          id: undefined,
        }))
      )
      emit('fields-change', allFields)
    },
    { deep: true }
  )
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
