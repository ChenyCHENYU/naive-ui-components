<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 表单组件 - 网格表单组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->

<template>
  <div
    ref="rootRef"
    class="c-grid-layout"
  >
    <!-- 配置面板 -->
    <LayoutCard
      v-if="showConfigPanel"
      :bordered="false"
      class="config-panel"
    >
      <template #header>
        <div class="config-header">
          <C_Icon
            :name="'mdi:view-grid'"
            :size="18"
          />
          <span>网格配置</span>
        </div>
      </template>

      <div class="config-controls">
        <div
          v-for="control in configControls"
          :key="control.key"
          class="config-item"
        >
          <span class="config-label">{{ control.label }}:</span>
          <component
            :is="control.component"
            :model-value="control.value"
            v-bind="control.props"
            @update:model-value="control.update"
          />
        </div>
      </div>
    </LayoutCard>

    <!-- 网格容器 -->
    <div
      :style="gridStyle"
      class="grid-container"
    >
      <div
        v-for="(item, index) in formItems"
        :key="getItemKey(item, index)"
        :style="getItemStyle(index)"
        class="grid-item"
      >
        <div class="item-wrapper">
          <component :is="item" />
        </div>
      </div>
    </div>

    <!-- 统计信息 -->
    <ElAlert
      v-if="showStats"
      type="info"
      :show-icon="false"
      class="grid-stats"
    >
      <template #title>
        <C_Icon
          :name="'mdi:information-outline'"
          :size="16"
        />
        网格信息
      </template>
      {{ statsText }}
    </ElAlert>
  </div>
</template>

<script setup lang="ts">
  import { ElAlert, ElInputNumber, ElSwitch } from 'element-plus'
  import LayoutCard from '../LayoutCard.vue'
  import { nativeSize } from '../../../../adapters/element-plus/fieldProps'
  import {
    ref,
    reactive,
    computed,
    watch,
    type Component,
    type VNode,
  } from 'vue'
  import type { GridLayoutConfig, FormOption } from '../../types'
  import C_Icon from '../../../C_Icon/index.vue'
  import { useGridWidth } from './useGridWidth'
  import { fieldNodeKey } from '../fieldNode'

  /* ================= 类型定义 ================= */

  type GridConfig = GridLayoutConfig

  interface Props {
    controlSize?: 'small' | 'medium' | 'large'
    formItems: VNode[]
    layoutConfig?: { grid?: GridConfig }
    options?: FormOption[]
  }

  /* ================= 组件属性 ================= */

  const props = withDefaults(defineProps<Props>(), {
    layoutConfig: () => ({}),
    options: () => [],
  })

  /* ================= 响应式状态 ================= */

  const internalConfig = reactive({
    cols: 24,
    gutter: 16,
    responsive: true,
  })

  /* ================= 计算属性 ================= */

  const gridConfig = computed(() => props.layoutConfig?.grid || {})
  const showConfigPanel = computed(() => gridConfig.value.showConfigPanel)
  const showStats = computed(() => gridConfig.value.showStats)

  /* 生效的配置（内部配置优先） */
  const effectiveConfig = computed(() => ({
    cols: showConfigPanel.value
      ? internalConfig.cols
      : (gridConfig.value.cols ?? 24),
    gutter: showConfigPanel.value
      ? internalConfig.gutter
      : (gridConfig.value.gutter ?? 16),
    responsive: showConfigPanel.value
      ? internalConfig.responsive
      : (gridConfig.value.responsive ?? true),
  }))

  const rootRef = ref<HTMLElement | null>(null)
  const width = useGridWidth(rootRef, () => effectiveConfig.value.responsive)
  const minimumWidth = computed(() => {
    const value = gridConfig.value.minItemWidth
    return effectiveConfig.value.responsive &&
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value > 0
      ? value
      : 0
  })

  /* 间距不能耗尽所有轨道；根据列数与容器宽度取上限。 */
  const xGap = computed(() => {
    const gap = gridConfig.value.xGap ?? effectiveConfig.value.gutter
    return effectiveConfig.value.responsive && width.value > 0
      ? Math.min(gap, width.value / Math.max(1, effectiveConfig.value.cols))
      : gap
  })

  /* 网格属性 */
  const gridProps = computed(() => ({
    cols: effectiveConfig.value.cols,
    xGap: xGap.value,
    yGap:
      gridConfig.value.yGap ??
      gridConfig.value.yGutter ??
      effectiveConfig.value.gutter,
  }))

  const gridStyle = computed(() => ({
    display: 'grid',
    gridTemplateColumns: `repeat(${gridProps.value.cols}, minmax(0, 1fr))`,
    columnGap: `${gridProps.value.xGap}px`,
    rowGap: `${gridProps.value.yGap}px`,
  }))

  /* 配置控件定义 */
  const configControls = computed<
    Array<{
      key: string
      label: string
      component: Component
      value: number | boolean
      update: (value: unknown) => void
      props: Record<string, unknown>
    }>
  >(() => [
    {
      key: 'cols',
      label: '列数',
      component: ElInputNumber,
      value: internalConfig.cols,
      update: (value: unknown) => {
        if (typeof value === 'number') internalConfig.cols = value
      },
      props: {
        min: 1,
        max: 48,
        size: nativeSize(props.controlSize) ?? 'small',
      },
    },
    {
      key: 'gutter',
      label: '间距',
      component: ElInputNumber,
      value: internalConfig.gutter,
      update: (value: unknown) => {
        if (typeof value === 'number') internalConfig.gutter = value
      },
      props: {
        min: 0,
        max: 48,
        size: nativeSize(props.controlSize) ?? 'small',
      },
    },
    {
      key: 'responsive',
      label: '响应式',
      component: ElSwitch,
      value: internalConfig.responsive,
      update: (value: unknown) => {
        if (typeof value === 'boolean') internalConfig.responsive = value
      },
      props: { size: nativeSize(props.controlSize) ?? 'small' },
    },
  ])

  /* 统计文本 */
  const statsText = computed(
    () =>
      `列数: ${effectiveConfig.value.cols} | 间距: ${effectiveConfig.value.gutter}px | 项目: ${props.formItems.length}个`
  )

  /* ================= 核心方法 ================= */

  /**
   * 获取表单项key
   */
  const getItemKey = (item: VNode, index: number) =>
    fieldNodeKey(item, `grid-item-${index}`)

  /**
   * 获取布局属性值
   */
  const getLayoutValue = (index: number, key: 'span' | 'offset' | 'suffix') => {
    const option = props.options?.[index]?.layout
    return option?.[key] ?? option?.grid?.[key]
  }

  /**
   * 获取默认span值
   */
  const getDefaultSpan = (): number => {
    const { cols } = effectiveConfig.value
    if (minimumWidth.value && width.value > 0) {
      const itemsPerRow = Math.max(
        1,
        Math.min(
          cols,
          Math.floor(
            (width.value + xGap.value) / (minimumWidth.value + xGap.value)
          )
        )
      )
      return Math.ceil(cols / itemsPerRow)
    }
    return cols <= 12 ? cols : cols <= 24 ? 12 : 8
  }

  /** 仅使用公开 CSS grid 轨道/间距预算，保留字段的原始列跨度。 */
  const expandSpan = (span: number): number => {
    if (!minimumWidth.value || width.value <= 0) return span
    const { cols } = effectiveConfig.value
    const minimumSpan = Math.ceil(
      (cols * (minimumWidth.value + xGap.value)) / (width.value + xGap.value)
    )
    return Math.min(cols, Math.max(span, minimumSpan))
  }

  /**
   * 获取网格项属性
   */
  const getItemProps = (index: number) => {
    const span = getLayoutValue(index, 'span')
    const offset = getLayoutValue(index, 'offset')
    const suffix = getLayoutValue(index, 'suffix')

    return {
      span:
        typeof span === 'number' &&
        span > 0 &&
        span <= effectiveConfig.value.cols
          ? expandSpan(span)
          : getDefaultSpan(),
      offset:
        typeof offset === 'number' &&
        offset >= 0 &&
        offset < effectiveConfig.value.cols
          ? offset
          : 0,
      suffix: Boolean(suffix),
    }
  }

  function getItemStyle(index: number) {
    const item = getItemProps(index)
    const { cols, xGap } = gridProps.value
    const span = Math.min(item.span + item.offset, cols)
    const anchored = item.suffix && index === props.formItems.length - 1
    const start = anchored ? cols + 1 - span : `span ${span}`
    const trackWidth = `(100% - ${(span - 1) * xGap}px) / ${span}`
    return {
      gridColumn: `${start} / span ${span}`,
      marginInlineStart: item.offset
        ? `calc((${trackWidth} + ${xGap}px) * ${item.offset})`
        : undefined,
    }
  }

  /* ================= 监听器 ================= */

  /* 同步外部配置 */
  watch(
    gridConfig,
    config => {
      if (config.cols !== undefined) internalConfig.cols = config.cols
      if (config.gutter !== undefined) internalConfig.gutter = config.gutter
      if (config.responsive !== undefined)
        internalConfig.responsive = config.responsive
    },
    { immediate: true }
  )

  /* ================= 暴露接口 ================= */

  defineExpose({
    updateGridConfig: (config: Partial<GridConfig>) =>
      Object.assign(internalConfig, config),
    getCurrentConfig: () => ({ ...effectiveConfig.value }),
    getGridInfo: () => ({
      ...effectiveConfig.value,
      itemCount: props.formItems.length,
    }),
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
