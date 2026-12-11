<!--
 * @Description: 列设置面板 — 搜索、拖拽排序、可见性、固定列、列宽调整
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 -->

<template>
  <div class="column-management-tab">
    <!-- 搜索框和列宽调整开关 -->
    <div class="search-row">
      <ElInput
        v-model="searchText"
        placeholder="搜索列名..."
        clearable
        class="search-input"
      >
        <template #prefix>
          <C_Icon name="mdi:magnify" />
        </template>
      </ElInput>

      <div class="resizable-control">
        <C_Icon
          name="mdi:arrow-split-vertical"
          size="14"
          :title="
            enableResizable ? '开启后可拖拽列边界调整宽度' : '允许调整列宽'
          "
        />
        <span :style="{ fontSize: '12px', marginLeft: '4px' }"> 列宽调整 </span>
        <ElSwitch
          v-model="enableResizable"
          size="small"
          style="margin-left: 6px"
          @update:model-value="value => handleResizableChange(value === true)"
        />
      </div>
    </div>

    <!-- 顶部操作栏：统计信息和快捷操作按钮 -->
    <div class="top-actions-bar">
      <div class="stats-info">
        <span
          class="column-secondary"
          :style="{ fontSize: '13px' }"
        >
          已选 {{ visibleCount }} / 总共 {{ totalCount }} 列
        </span>
      </div>
      <div class="quick-actions">
        <ElSpace :size="6">
          <ElButton
            size="small"
            @click="selectAll"
          >
            全选
          </ElButton>
          <ElButton
            size="small"
            @click="selectNone"
          >
            全不选
          </ElButton>
          <ElButton
            size="small"
            @click="resetColumns"
          >
            重置
          </ElButton>
        </ElSpace>
      </div>
    </div>

    <!-- 列列表 -->
    <div
      ref="listRef"
      class="column-list"
    >
      <div
        v-for="(column, index) in filteredColumns"
        :key="column.key"
        class="column-item"
        :class="{
          disabled: column.key === '_actions',
          'fixed-left': column.fixed === 'left',
          'fixed-right': column.fixed === 'right',
        }"
        :draggable="column.key !== '_actions'"
        @dragstart="handleDragStart(index, $event)"
        @dragover="handleDragOver(index, $event)"
        @dragend="handleDragEnd"
        @drop="handleDrop(index)"
      >
        <div class="column-info">
          <div class="column-controls">
            <C_Icon
              name="mdi:drag"
              size="16"
              class="drag-handle"
              :class="{ disabled: column.key === '_actions' }"
            />
            <ElCheckbox
              :model-value="column.visible !== false"
              :disabled="column.key === '_actions'"
              @update:model-value="
                (value: unknown) =>
                  toggleColumnVisibility(index, value === true)
              "
            />
          </div>
          <div class="column-details">
            <ElSpace
              align="center"
              :size="6"
            >
              <span
                class="column-title"
                :style="{ fontSize: '13px' }"
              >
                {{ column.title || column.key }}
              </span>
              <ElTag
                v-if="column.fixed === 'left'"
                size="small"
                type="info"
              >
                左固定
              </ElTag>
              <ElTag
                v-if="column.fixed === 'right'"
                size="small"
                type="warning"
              >
                右固定
              </ElTag>
            </ElSpace>
            <span
              class="column-secondary"
              :style="{ fontSize: '11px' }"
            >
              {{ column.key }}
            </span>
          </div>
        </div>
        <div class="column-actions">
          <div class="drag-controls">
            <C_Icon
              name="mdi:chevron-up"
              size="14"
              title="上移"
              :clickable="index !== 0"
              :class="{ disabled: index === 0 }"
              @click="index !== 0 && moveColumn(index, index - 1)"
            />
            <C_Icon
              name="mdi:chevron-down"
              size="14"
              title="下移"
              :clickable="index !== filteredColumns.length - 1"
              :class="{ disabled: index === filteredColumns.length - 1 }"
              @click="
                index !== filteredColumns.length - 1 &&
                moveColumn(index, index + 1)
              "
            />
          </div>
          <OptionMenu
            :options="getFixedOptions(column)"
            @select="(value: string) => handleFixedSelect(index, value)"
          >
            <C_Icon
              name="mdi:pin"
              size="14"
              title="固定列"
              clickable
              :style="{
                color: column.fixed
                  ? 'var(--c-primary, var(--c-theme-primary))'
                  : undefined,
              }"
            />
          </OptionMenu>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref, computed, watch } from 'vue'
  import {
    ElInput,
    ElSwitch,
    ElSpace,
    ElButton,
    ElCheckbox,
    ElTag,
  } from 'element-plus'
  import OptionMenu from '../../../../adapters/element-plus/OptionMenu.vue'
  import C_Icon from '../../../C_Icon/index.vue'
  import type { TableColumn } from '../../types'
  import { getFixedOptions, isSpecialColumn } from './data'
  import { flattenTableColumns } from '../../helpers'
  import { cloneTableColumns } from './persistence'

  defineOptions({ name: 'ColumnSettings' })

  /* ================= Props & Emits ================= */

  const props = defineProps<{
    columns: TableColumn[]
  }>()
  const emit = defineEmits<{
    change: [columns: TableColumn[]]
    reset: []
  }>()

  /* ================= 响应式状态 ================= */

  const localColumns = ref<TableColumn[]>([])
  const searchText = ref('')
  const listRef = ref<HTMLElement>()
  const draggedIndex = ref<number | null>(null)
  const dragOverIndex = ref<number | null>(null)
  const enableResizable = ref(false)

  watch(
    () => props.columns,
    columns => {
      localColumns.value = cloneTableColumns(flattenTableColumns(columns))
      enableResizable.value = localColumns.value.some(
        col => col.resizable === true
      )
      draggedIndex.value = null
      dragOverIndex.value = null
    },
    { deep: true, immediate: true }
  )

  /* ================= 计算属性 ================= */

  const filteredColumns = computed(() => {
    const manageable = localColumns.value.filter(column => column.key != null)
    if (!searchText.value) return manageable
    const search = searchText.value.toLowerCase()
    return manageable.filter(
      col =>
        String(col.title ?? '')
          .toLowerCase()
          .includes(search) ||
        String(col.key ?? '')
          .toLowerCase()
          .includes(search)
    )
  })

  const visibleCount = computed(
    () =>
      localColumns.value.filter(col => col.key != null && col.visible !== false)
        .length
  )
  const totalCount = computed(
    () => localColumns.value.filter(col => col.key != null).length
  )

  /* ================= 批量操作 ================= */

  const setAllColumnsVisible = (visible: boolean) => {
    localColumns.value.forEach(col => {
      if (col.key != null && col.key !== '_actions') col.visible = visible
    })
    applyChanges()
  }

  const selectAll = () => setAllColumnsVisible(true)
  const selectNone = () => setAllColumnsVisible(false)

  /* ================= 列属性更新 ================= */

  const findOriginalIndex = (filteredIndex: number): number => {
    const column = filteredColumns.value[filteredIndex]
    return localColumns.value.findIndex(col => col.key === column.key)
  }

  const updateColumnProperty = (
    index: number,
    updater: (col: TableColumn) => void
  ) => {
    const originalIndex = findOriginalIndex(index)
    if (originalIndex !== -1) {
      updater(localColumns.value[originalIndex])
      applyChanges()
    }
  }

  const toggleColumnVisibility = (index: number, visible: boolean) => {
    updateColumnProperty(index, col => {
      col.visible = visible
    })
  }

  const handleFixedSelect = (index: number, value: string) => {
    updateColumnProperty(index, col => {
      col.fixed = value === 'none' ? undefined : (value as 'left' | 'right')
    })
  }

  const applyChanges = () => {
    emit('change', [...localColumns.value])
  }

  const resetColumns = () => emit('reset')

  /* ================= 列宽调整 ================= */

  const handleResizableChange = (value: boolean) => {
    localColumns.value.forEach(col => {
      if (col.key != null && !isSpecialColumn(col)) {
        col.resizable = value
      }
    })
    applyChanges()
  }

  /* ================= 拖拽排序 ================= */

  const parentByKey = computed(() => {
    const owners = new Map<string | number, TableColumn[]>()
    const visit = (columns: TableColumn[]) => {
      for (const column of columns) {
        if (column.type === 'group') visit(column.children)
        else if (column.key != null) owners.set(column.key, columns)
      }
    }
    visit(props.columns)
    return owners
  })

  // 分组结构由调用方定义，列设置只允许同一组内排序。
  const moveColumn = (fromIndex: number, toIndex: number) => {
    const from = filteredColumns.value[fromIndex]
    const to = filteredColumns.value[toIndex]
    if (
      !from ||
      !to ||
      from.key == null ||
      to.key == null ||
      parentByKey.value.get(from.key) !== parentByKey.value.get(to.key)
    )
      return
    const originalFromIndex = findOriginalIndex(fromIndex)
    const originalToIndex = findOriginalIndex(toIndex)
    if (originalFromIndex !== -1 && originalToIndex !== -1) {
      const [movedColumn] = localColumns.value.splice(originalFromIndex, 1)
      localColumns.value.splice(originalToIndex, 0, movedColumn)
      applyChanges()
    }
  }

  const handleDragStart = (index: number, event: DragEvent) => {
    const column = filteredColumns.value[index]
    if (column.key === '_actions') {
      event.preventDefault()
      return
    }
    draggedIndex.value = index
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (index: number, event: DragEvent) => {
    event.preventDefault()
    if (
      draggedIndex.value === null ||
      filteredColumns.value[index].key === '_actions'
    )
      return
    dragOverIndex.value = index
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (toIndex: number) => {
    if (
      draggedIndex.value === null ||
      filteredColumns.value[toIndex].key === '_actions'
    )
      return
    moveColumn(draggedIndex.value, toIndex)
    draggedIndex.value = null
    dragOverIndex.value = null
  }

  const handleDragEnd = () => {
    draggedIndex.value = null
    dragOverIndex.value = null
  }
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
