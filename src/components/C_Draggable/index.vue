<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-25
 * @Description: 拖拽组件 - 基于 vue-draggable-plus 封装（薄 UI 壳 + useDraggableLayout 引擎）
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-draggable-wrapper"
    :style="themeStyle"
    :class="wrapperClass"
  >
    <VueDraggable
      v-model="internalList"
      v-bind="draggableOptions"
      :class="listClasses"
      :style="listStyles"
      role="list"
      @start="handleStart"
      @end="handleEnd"
      @add="handleAdd"
      @remove="handleRemove"
    >
      <div
        v-for="(item, index) in internalList"
        :key="getItemKey(item, index)"
        :class="getItemClass()"
        :data-index="index"
        role="listitem"
        :tabindex="canReorder ? 0 : undefined"
        :aria-describedby="canReorder ? keyboardInstructions : undefined"
        :aria-keyshortcuts="
          canReorder ? 'Alt+ArrowUp Alt+ArrowDown' : undefined
        "
        @keydown.self="moveWithKeyboard($event, index)"
      >
        <slot
          :item="item"
          :index="index"
          :is-dragging="isDragging"
          :is-disabled="disabled"
        >
          <div class="default-item">
            <div
              v-if="showHandle"
              class="drag-handle"
            >
              <div class="i-mdi:drag-vertical"></div>
            </div>
            <div class="item-content">
              <div class="item-title">{{ getItemTitle(item) }}</div>
              <div
                v-if="getItemDescription(item)"
                class="item-description"
              >
                {{ getItemDescription(item) }}
              </div>
            </div>
          </div>
        </slot>
      </div>
    </VueDraggable>

    <p
      v-if="canReorder"
      :id="keyboardInstructions"
      class="c-draggable-sr-only"
      >{{ t('draggable.keyboard') }}</p
    >
    <p
      v-if="canReorder"
      class="c-draggable-sr-only"
      role="status"
      >{{ announcement }}</p
    >

    <div
      v-if="isEmpty && showEmptyState"
      class="empty-state"
    >
      <slot name="empty">
        <div class="default-empty">
          <div class="empty-icon i-mdi:inbox-outline"></div>
          <p class="empty-text">{{ emptyText }}</p>
        </div>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends object = DraggableItem">
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { computed, nextTick, readonly, ref, useId } from 'vue'
  import { VueDraggable } from 'vue-draggable-plus'
  import { useScopedComponentLocale } from '../_shared/useScopedComponentLocale'
  import { useDraggableLayout } from './composables/useDraggableLayout'
  import type {
    DraggableProps,
    DraggableEmits,
    DraggableItem,
    DraggableSlots,
  } from './types'

  defineOptions({ name: 'C_Draggable' })
  const themeStyle = useElementComponentTheme()
  const { t } = useScopedComponentLocale(
    {
      'draggable.keyboard': '按 Alt 加上箭头或下箭头调整顺序。',
      'draggable.moved': '已将{name}移至第 {position} 项，共 {total} 项。',
    },
    {
      'draggable.keyboard': 'Press Alt+Up or Alt+Down to reorder this item.',
      'draggable.moved': 'Moved {name} to position {position} of {total}.',
    }
  )

  const props = withDefaults(defineProps<DraggableProps<T>>(), {
    modelValue: () => [] as T[],
    disabled: false,
    sort: true,
    animation: 200,
    delay: 0,
    handle: '',
    showHandle: false,
    ghostClass: 'c-draggable-ghost',
    chosenClass: 'c-draggable-chosen',
    dragClass: 'c-draggable-drag',
    wrapperClass: '',
    listClass: '',
    itemClass: '',
    showEmptyState: true,
    emptyText: '暂无数据',
    swapThreshold: 1,
    invertSwap: false,
    direction: 'vertical',
    layout: 'vertical',
    gridColumns: 4,
    gridRows: undefined,
    gap: '8px',
    flexWrap: false,
    justifyContent: 'flex-start',
    alignItems: 'stretch',
    customStyles: () => ({}),
  })

  const emit = defineEmits<DraggableEmits<T>>()
  defineSlots<DraggableSlots<T>>()

  const {
    isDragging,
    internalList,
    isEmpty,
    listClasses,
    listStyles,
    draggableOptions,
    getItemKey,
    getItemTitle,
    getItemDescription,
    getItemClass,
    handleStart,
    handleEnd,
    handleAdd,
    handleRemove,
    addItem,
    removeItem,
    moveItem,
    updateList,
    clear,
    getItem,
    findIndex,
  } = useDraggableLayout(props, emit)

  const keyboardInstructions = useId()
  const announcement = ref('')
  const canReorder = computed(
    () => !props.disabled && props.sort && internalList.value.length > 1
  )

  function keyboardOffset(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return 0
    return event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
  }

  function moveWithKeyboard(event: KeyboardEvent, from: number) {
    const offset = keyboardOffset(event)
    const origin = event.currentTarget
    if (
      !offset ||
      !canReorder.value ||
      isDragging.value ||
      !(origin instanceof HTMLElement)
    )
      return

    event.preventDefault()
    const list = origin.parentElement
    const item = internalList.value[from]
    const to = from + offset
    if (!item || !moveItem(from, to)) return

    void nextTick(() => {
      const current = internalList.value[to]
      const target = list?.children[to]
      if (
        !current ||
        !canReorder.value ||
        !(target instanceof HTMLElement) ||
        !target.isConnected ||
        (current !== item && getItemKey(current, to) !== getItemKey(item, from))
      )
        return

      // 等受控列表确认顺序后定位，宿主主动移动到其他控件时保留其焦点。
      const { activeElement, body } = target.ownerDocument
      if (activeElement === origin || activeElement === body) target.focus()
      announcement.value = t('draggable.moved', {
        name: getItemTitle(current),
        position: to + 1,
        total: internalList.value.length,
      })
    })
  }

  defineExpose({
    isDragging: readonly(isDragging),
    list: readonly(internalList),
    isEmpty: readonly(isEmpty),
    addItem,
    removeItem,
    moveItem,
    updateList,
    clear,
    getItem,
    findIndex,
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
