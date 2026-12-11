<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 进度条组件
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <div
    class="c-progress"
    :class="{
      'c-progress--line': mode === 'line',
      'c-progress--motion': animated,
    }"
    :style="theme"
    :role="mode === 'multiple-circle' ? 'group' : 'progressbar'"
    :aria-valuenow="mode === 'multiple-circle' ? undefined : values[0]"
    :aria-valuemin="mode === 'multiple-circle' ? undefined : 0"
    :aria-valuemax="mode === 'multiple-circle' ? undefined : 100"
  >
    <div
      v-if="mode === 'line'"
      class="c-progress__track"
      :style="trackStyle"
    >
      <ElProgress
        role="presentation"
        :percentage="values[0]"
        :stroke-width="height ?? strokeWidth"
        :color="getLineColor(colors[0]) || accent"
        :show-text="false"
        :text-inside="indicatorPlacement === 'inside'"
        :striped="animated"
        :striped-flow="animated"
      >
        <template
          v-if="showIndicator && indicatorPlacement === 'inside'"
          #default
        >
          <slot name="indicator">{{ values[0] }}{{ unit }}</slot>
        </template>
      </ElProgress>
    </div>
    <span
      v-if="
        mode === 'line' && showIndicator && indicatorPlacement === 'outside'
      "
      class="c-progress__indicator"
      :style="indicatorStyle"
    >
      <slot name="indicator">
        <span
          v-if="statusIcon"
          :class="statusIcon"
          :aria-label="status"
          role="img"
        />
        <template v-else>{{ values[0] }}{{ unit }}</template>
      </slot>
    </span>
    <ProgressArcs
      v-else-if="mode !== 'line' && useCustomArcs"
      :values
      :colors
      :rail-color
      :rail-style
      :stroke-width
      :gap="gapDegree ?? (mode === 'dashboard' ? 90 : 0)"
      :circle-gap="circleGap ?? 1"
      :rail-offset="gapOffsetDegree ?? 0"
      :fill-offset="offsetDegree ?? 0"
      :accent
      :multiple="mode === 'multiple-circle'"
    >
      <template
        v-if="showIndicator && (mode !== 'multiple-circle' || $slots.indicator)"
        #default
      >
        <span
          class="c-progress__indicator"
          :style="indicatorStyle"
        >
          <slot name="indicator">
            <span
              v-if="statusIcon"
              :class="statusIcon"
              :aria-label="status"
              role="img"
            />
            <template v-else>{{ values[0] }}{{ unit }}</template>
          </slot>
        </span>
      </template>
    </ProgressArcs>
    <ElProgress
      v-else-if="mode !== 'line'"
      class="c-progress__native-circle"
      role="presentation"
      :type="mode === 'dashboard' ? 'dashboard' : 'circle'"
      :percentage="values[0]"
      :stroke-width
      :color="getLineColor(colors[0]) || accent"
      :show-text="showIndicator"
      :style="indicatorStyle"
      :format="formatValue"
    >
      <template
        v-if="showIndicator && ($slots.indicator || statusIcon)"
        #default
      >
        <slot name="indicator">
          <span
            :class="statusIcon"
            :aria-label="status"
            role="img"
          />
        </slot>
      </template>
    </ElProgress>
  </div>
</template>

<script lang="ts" setup>
  import {
    ref,
    computed,
    watch,
    onActivated,
    onDeactivated,
    onMounted,
    onBeforeUnmount,
  } from 'vue'
  import { ElProgress } from 'element-plus'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import ProgressArcs from './ProgressArcs.vue'

  defineOptions({ name: 'C_Progress' })

  import type { ProgressProps } from './types'

  const props = withDefaults(defineProps<ProgressProps>(), {
    percentage: 0,
    isAnimation: false,
    time: 3000,
    indicatorPlacement: 'outside',
    showIndicator: true,
    status: 'default',
    strokeWidth: 7,
    unit: '%',
  })

  const theme = useElementComponentTheme()
  const active = ref(true)
  const reducedMotion = ref(false)
  const animated = computed(
    () => props.isAnimation && active.value && !reducedMotion.value
  )
  const p = ref<number | number[]>(
    props.isAnimation && props.type !== 'multiple-circle'
      ? 0
      : Array.isArray(props.percentage)
        ? [...props.percentage]
        : props.percentage
  )

  const mode = computed(() => props.type ?? 'line')
  const colors = computed(() => asArray(props.color))
  const values = computed(() => {
    const percent = asArray(p.value)
    const selected = mode.value === 'multiple-circle' ? percent : [percent[0]]
    return selected.map(value =>
      Number.isFinite(value) ? Math.max(0, Math.min(value, 100)) : 0
    )
  })
  const statusIcons = {
    success: 'i-mdi:check-circle',
    error: 'i-mdi:close-circle',
    warning: 'i-mdi:alert-circle',
    info: 'i-mdi:information',
  }
  const statusIcon = computed(() =>
    props.status === 'default' ? undefined : statusIcons[props.status]
  )
  const accent = computed(() => {
    const role = props.status === 'default' ? 'primary' : props.status
    return `var(--c-${role}, var(--c-theme-${role}))`
  })
  const indicatorStyle = computed(() => ({
    '--c-progress-indicator': props.indicatorTextColor,
    '--c-progress-accent': statusIcon.value ? accent.value : undefined,
  }))
  const useCustomArcs = computed(
    () =>
      mode.value === 'multiple-circle' ||
      props.gapDegree !== undefined ||
      Boolean(props.offsetDegree || props.gapOffsetDegree) ||
      Boolean(props.railColor || props.railStyle) ||
      typeof colors.value[0] === 'object'
  )
  const trackStyle = computed(() => [
    {
      '--c-progress-radius': toLength(props.borderRadius),
      '--c-progress-fill-radius': toLength(props.fillBorderRadius),
      '--c-progress-indicator': props.indicatorTextColor,
      backgroundColor: asArray(props.railColor)[0],
    },
    asArray(props.railStyle)[0],
  ])

  function asArray<T>(value: T | T[] | undefined): T[] {
    return Array.isArray(value) ? value : value === undefined ? [] : [value]
  }

  function toLength(value: string | number | undefined) {
    return typeof value === 'number' ? `${value}px` : value
  }

  function getLineColor(color: (typeof colors.value)[number] | undefined) {
    return typeof color === 'object'
      ? `linear-gradient(to right, ${color.stops.join(', ')})`
      : color
  }

  function formatValue(value: number) {
    return `${value}${props.unit}`
  }

  let mounted = false
  let animationFrame: number | null = null

  function cancelAnimation() {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame)
    animationFrame = null
  }

  function animateTo(targetValue: number, duration: number) {
    const current = Array.isArray(p.value) ? p.value[0] : p.value
    const startValue = Number.isFinite(current) ? current : 0
    if (startValue === targetValue) return
    const startTime = performance.now()

    function tick(now: number) {
      const progress = Math.min(Math.max((now - startTime) / duration, 0), 1)
      // 只在过渡帧取整；结束值必须保留调用方给定的小数精度。
      p.value =
        progress === 1
          ? targetValue
          : Math.round(startValue + (targetValue - startValue) * progress)
      if (progress < 1) animationFrame = requestAnimationFrame(tick)
      else animationFrame = null
    }

    animationFrame = requestAnimationFrame(tick)
  }

  function syncProgress() {
    cancelAnimation()
    const target = props.percentage
    if (props.type === 'multiple-circle') {
      p.value = Array.isArray(target) ? [...target] : [target]
      return
    }

    const rawValue = Array.isArray(target) ? target[0] : target
    const targetValue = Number.isFinite(rawValue) ? rawValue : 0
    const duration = Number.isFinite(props.time) ? Math.max(0, props.time) : 0
    if (!animated.value || duration === 0) {
      p.value = targetValue
      return
    }

    animateTo(targetValue, duration)
  }

  watch(
    [() => props.percentage, () => props.type, () => props.time],
    () => {
      if (mounted) syncProgress()
    },
    { deep: true }
  )

  onMounted(() => {
    mounted = true
    watch(
      () => props.isAnimation,
      (enabled, _, onCleanup) => {
        // 仅动画实例订阅系统偏好，切换偏好时立即结算正在播放的进度。
        const media = enabled
          ? window.matchMedia?.('(prefers-reduced-motion: reduce)')
          : undefined
        const update = () => {
          reducedMotion.value = media?.matches ?? false
          syncProgress()
        }
        media?.addEventListener?.('change', update)
        onCleanup(() => media?.removeEventListener?.('change', update))
        update()
      },
      { immediate: true }
    )
  })
  onDeactivated(() => {
    active.value = false
    syncProgress()
  })
  onActivated(() => {
    if (!active.value) {
      active.value = true
      syncProgress()
    }
  })
  onBeforeUnmount(() => {
    mounted = false
    cancelAnimation()
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
