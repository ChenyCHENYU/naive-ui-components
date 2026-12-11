<template>
  <div class="c-progress-arcs">
    <svg viewBox="0 0 100 100">
      <defs>
        <linearGradient
          v-for="arc in gradients"
          :id="arc.gradient"
          :key="arc.gradient"
        >
          <stop
            v-for="(color, index) in arc.stops"
            :key="index"
            :offset="index / Math.max(1, arc.stops.length - 1)"
            :stop-color="color"
          />
        </linearGradient>
      </defs>
      <g
        v-for="arc in arcs"
        :key="arc.index"
        :role="multiple ? 'progressbar' : undefined"
        :aria-valuemin="multiple ? 0 : undefined"
        :aria-valuemax="multiple ? 100 : undefined"
        :aria-valuenow="multiple ? arc.value : undefined"
        fill="none"
        :stroke-width="arc.stroke"
        stroke-linecap="round"
      >
        <circle
          class="c-progress-arcs__rail"
          cx="50"
          cy="50"
          pathLength="100"
          :r="arc.radius"
          :stroke="arc.rail"
          :stroke-dasharray="`${arc.track} 100`"
          :transform="`rotate(${arc.origin + railOffset} 50 50)`"
          :style="arc.railStyle"
        />
        <circle
          v-if="arc.value > 0"
          cx="50"
          cy="50"
          pathLength="100"
          :r="arc.radius"
          :stroke="arc.fill"
          :stroke-dasharray="`${(arc.track * arc.value) / 100} 100`"
          :transform="`rotate(${arc.origin + fillOffset} 50 50)`"
        />
      </g>
    </svg>
    <div
      v-if="$slots.default"
      class="c-progress-arcs__indicator"
    >
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, useId } from 'vue'
  import type { ProgressProps } from './types'

  const props = defineProps<{
    values: readonly number[]
    colors: readonly (string | { stops: string[] })[]
    railColor?: ProgressProps['railColor']
    railStyle?: ProgressProps['railStyle']
    strokeWidth: number
    circleGap: number
    gap: number
    railOffset: number
    fillOffset: number
    accent: string
    multiple: boolean
  }>()
  const id = useId()

  // Element Progress 原生覆盖普通线形和环形。多轨、渐变和自定义缺口在这一层绘制。
  const arcs = computed(() => {
    const count = props.values.length
    const gap = Math.min(Math.max(0, props.circleGap), 24 / count)
    const stroke = Math.max(
      0,
      Math.min(props.strokeWidth, (49 - gap * (count - 1)) / count)
    )
    const gapDegree = Math.max(0, Math.min(props.gap, 360))
    const track = 100 - gapDegree / 3.6

    return props.values.map((value, index) => {
      const paint = props.colors[index] ?? props.colors[0]
      const stops = typeof paint === 'object' ? paint.stops : []
      const gradient = `${id}-gradient-${index}`
      return {
        index,
        value,
        radius: 50 - stroke / 2 - (stroke + gap) * index,
        stroke,
        track,
        origin: 90 + gapDegree / 2,
        rail: styleAt(props.railColor, index),
        railStyle: styleAt(props.railStyle, index),
        fill: stops.length
          ? `url(#${gradient})`
          : typeof paint === 'string'
            ? paint
            : props.accent,
        gradient,
        stops,
      }
    })
  })
  const gradients = computed(() => arcs.value.filter(arc => arc.stops.length))

  function styleAt<T>(value: T | T[] | undefined, index: number) {
    return Array.isArray(value) ? value[index] : value
  }
</script>

<style scoped>
  .c-progress-arcs {
    display: inline-grid;
    position: relative;
    width: var(--c-progress-circle-width, 126px);
    max-width: 100%;
  }

  .c-progress-arcs svg {
    width: 100%;
  }

  .c-progress-arcs__rail:not([stroke]) {
    stroke: var(--c-progress-rail);
  }

  .c-progress-arcs__indicator {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }
</style>
