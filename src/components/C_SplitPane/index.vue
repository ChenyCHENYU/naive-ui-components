<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-16
 * @Description: 分割面板组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    ref="containerRef"
    class="c-split-pane"
    :style="themeStyle"
    :class="[
      `c-split-pane--${direction}`,
      {
        'c-split-pane--dragging': isDragging,
        'c-split-pane--disabled': disabled,
        'c-split-pane--collapsed-first': isFirstCollapsed,
        'c-split-pane--collapsed-second': isSecondCollapsed,
      },
    ]"
  >
    <!-- 首面板 -->
    <div
      ref="firstPanelRef"
      class="split-panel split-panel--first"
      :id="firstPanelId"
      :style="firstPanelStyle"
      :aria-hidden="isFirstCollapsed || undefined"
      :inert="isFirstCollapsed"
    >
      <div class="split-panel__content">
        <slot
          name="first"
          :size="panelSize"
          :collapsed="isFirstCollapsed"
        />
      </div>
    </div>

    <!-- 分割线手柄 -->
    <div
      class="split-gutter"
      :style="gutterStyle"
      @pointerdown="handlePointerDown($event, separatorRef)"
      @dblclick="handleDoubleClick"
    >
      <div
        ref="controlsRef"
        class="split-gutter__controls"
        :class="{
          'split-gutter__controls--with-collapse':
            showCollapseButton && collapsible,
        }"
      >
        <div
          ref="separatorRef"
          class="split-gutter__visual"
          role="separator"
          :aria-orientation="
            direction === 'horizontal' ? 'vertical' : 'horizontal'
          "
          :aria-valuenow="panelSize"
          :aria-valuemin="isFirstCollapsed ? 0 : bounds.min"
          :aria-valuemax="isSecondCollapsed ? 100 : bounds.max"
          :aria-disabled="disabled || undefined"
          :aria-controls="firstPanelId"
          :aria-label="ariaLabel ?? t('split.resize')"
          :tabindex="disabled ? -1 : 0"
          @keydown="handleKeyDown"
        >
          <div
            class="split-gutter__dots"
            aria-hidden="true"
          >
            <span
              v-for="i in 3"
              :key="i"
              class="split-gutter__dot"
            />
          </div>
        </div>

        <button
          v-if="showCollapseButton && collapsible"
          class="split-gutter__collapse-btn split-gutter__collapse-btn--first"
          type="button"
          :disabled="disabled"
          :aria-label="
            isFirstCollapsed ? t('split.expandFirst') : t('split.collapseFirst')
          "
          :aria-expanded="!isFirstCollapsed"
          :aria-controls="firstPanelId"
          :title="
            isFirstCollapsed ? t('split.expandFirst') : t('split.collapseFirst')
          "
          @click.stop="toggleFromButton($event, 'first')"
          @pointerdown.stop
          @dblclick.stop
        >
          <svg
            class="split-gutter__chevron"
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <path d="m9.5 4.5-3.5 3.5 3.5 3.5" />
          </svg>
        </button>

        <button
          v-if="showCollapseButton && collapsible"
          class="split-gutter__collapse-btn split-gutter__collapse-btn--second"
          type="button"
          :disabled="disabled"
          :aria-label="
            isSecondCollapsed
              ? t('split.expandSecond')
              : t('split.collapseSecond')
          "
          :aria-expanded="!isSecondCollapsed"
          :aria-controls="secondPanelId"
          :title="
            isSecondCollapsed
              ? t('split.expandSecond')
              : t('split.collapseSecond')
          "
          @click.stop="toggleFromButton($event, 'second')"
          @pointerdown.stop
          @dblclick.stop
        >
          <svg
            class="split-gutter__chevron"
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
          >
            <path d="m9.5 4.5-3.5 3.5 3.5 3.5" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 第二面板 -->
    <div
      ref="secondPanelRef"
      class="split-panel split-panel--second"
      :id="secondPanelId"
      :style="secondPanelStyle"
      :aria-hidden="isSecondCollapsed || undefined"
      :inert="isSecondCollapsed"
    >
      <div class="split-panel__content">
        <slot
          name="second"
          :size="100 - panelSize"
          :collapsed="isSecondCollapsed"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { ref, computed, nextTick, toRef, useId, watch } from 'vue'
  import { useSplitMotion } from './composables/useSplitMotion'
  import { useSplitResize } from './composables/useSplitResize'
  import type {
    SplitPaneProps,
    SplitPaneEmits,
    SplitPaneExpose,
    PanelInfo,
    CollapseTarget,
  } from './types'

  defineOptions({ name: 'C_SplitPane' })
  const themeStyle = useElementComponentTheme()

  const { t } = useComponentLocale()
  const props = withDefaults(defineProps<SplitPaneProps>(), {
    direction: 'horizontal',
    defaultSize: 50,
    minSize: 0,
    minFirstSize: 0,
    minSecondSize: 0,
    maxSize: 100,
    disabled: false,
    collapsible: true,
    showCollapseButton: true,
    gutterSize: 6,
    step: 2,
  })

  const emit = defineEmits<SplitPaneEmits>()
  defineSlots<{
    first(props: PanelInfo): unknown
    second(props: PanelInfo): unknown
  }>()
  const panelId = useId()
  const firstPanelId = `split-${panelId}-first`
  const secondPanelId = `split-${panelId}-second`

  const containerRef = ref<HTMLElement | null>(null)
  const controlsRef = ref<HTMLElement | null>(null)
  const separatorRef = ref<HTMLElement | null>(null)
  const firstPanelRef = ref<HTMLElement | null>(null)
  const secondPanelRef = ref<HTMLElement | null>(null)
  const { animatePanes, interruptMotion, revealControls, stopMotion } =
    useSplitMotion(firstPanelRef, secondPanelRef, controlsRef)

  const {
    panelSize,
    bounds,
    gutterSize,
    isDragging,
    collapsedTarget,
    isFirstCollapsed,
    isSecondCollapsed,
    handlePointerDown,
    handleDoubleClick,
    handleKeyDown,
    collapse,
    expand,
    toggle,
    resetSize,
    setSize,
    getPanelInfo,
  } = useSplitResize({
    containerRef,
    direction: toRef(props, 'direction'),
    size: toRef(props, 'size'),
    defaultSize: toRef(props, 'defaultSize'),
    minSize: toRef(props, 'minSize'),
    maxSize: toRef(props, 'maxSize'),
    minFirstSize: toRef(props, 'minFirstSize'),
    minSecondSize: toRef(props, 'minSecondSize'),
    gutterSize: toRef(props, 'gutterSize'),
    disabled: toRef(props, 'disabled'),
    collapsible: toRef(props, 'collapsible'),
    step: toRef(props, 'step'),
    interruptMotion,
    onUpdateSize: size => emit('update:size', size),
    onResize: (first, second) => emit('resize', first, second),
    onCollapse: target => emit('collapse', target),
    onExpand: target => emit('expand', target),
    onDragStart: size => emit('drag-start', size),
    onDragEnd: size => emit('drag-end', size),
  })

  function toggleFromButton(event: MouseEvent, target: CollapseTarget) {
    const button = event.currentTarget as HTMLButtonElement
    button.focus({ preventScroll: true })
    toggle(target)
  }

  // 只过渡折叠状态。拖动直接更新尺寸，松手后再检查控件是否需要露出。
  watch(
    [panelSize, collapsedTarget, isDragging],
    ([size, target, dragging], [previous, before, wasDragging]) => {
      if (dragging) return
      if (!wasDragging && target !== before && animatePanes(previous, size))
        return
      stopMotion()
      void nextTick(revealControls)
    }
  )

  /* ─── 计算样式 ──────────────────────────────── */
  // Flex divides the remaining space after the non-shrinking gutter. A collapsed
  // panel has a literal zero basis, so no negative calc() can affect nested tables.
  const firstPanelStyle = computed(() => ({ flex: `${panelSize.value} 1 0px` }))
  const secondPanelStyle = computed(() => ({
    flex: `${100 - panelSize.value} 1 0px`,
  }))
  const gutterStyle = computed(() =>
    props.direction === 'horizontal'
      ? { width: `${gutterSize.value}px` }
      : { height: `${gutterSize.value}px` }
  )

  /* ─── 暴露方法 ──────────────────────────────── */
  defineExpose<SplitPaneExpose>({
    collapse,
    expand,
    toggle,
    resetSize,
    getPanelInfo,
    setSize,
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
