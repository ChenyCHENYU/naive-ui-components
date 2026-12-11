<template>
  <ActionMenu
    v-if="entries.length"
    :options="options"
    @select="select"
  >
    <ElButton
      :class="['actions-overflow', 'action-button', `action-button--${size}`]"
      :size="toElementButtonSize(size)"
      :auto-insert-space="false"
      aria-haspopup="menu"
    >
      <span class="action-button__content">
        <component :is="renderMoreIcon" />
        {{ t('common.more') }}
      </span>
    </ElButton>
  </ActionMenu>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, watch } from 'vue'
  import { ElButton } from 'element-plus'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { renderActionIcon } from './actionIcon'
  import { SMALL_ACTION_ICON_SIZE } from './presets'
  import { toElementButtonSize } from './elementButton'
  import ActionMenu from './ActionMenu.vue'
  import type { ActionButtonSize, ActionEntry } from './types'

  const props = defineProps<{
    anchor?: HTMLElement
    threshold: number
    entries: readonly ActionEntry[]
    size: ActionButtonSize
    resolve: (entry: ActionEntry) => {
      label: string
      icon: string
      disabled: boolean
    }
  }>()
  const emit = defineEmits<{
    narrow: [narrow: boolean]
    select: [entry: ActionEntry]
  }>()
  const { t } = useComponentLocale()
  const renderMoreIcon = () =>
    renderActionIcon(
      'mdi:dots-horizontal',
      props.size === 'small' ? SMALL_ACTION_ICON_SIZE : 14
    )

  watch(
    () => [props.anchor, props.threshold] as const,
    ([element, threshold], _, onCleanup) => {
      emit('narrow', false)
      if (!element) return
      const measure = () => {
        const { width } = element.getBoundingClientRect()
        if (width > 0) emit('narrow', width < threshold)
      }
      measure()
      if (typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      onCleanup(() => observer.disconnect())
    },
    { immediate: true, flush: 'post' }
  )
  onBeforeUnmount(() => emit('narrow', false))

  const options = computed(() =>
    props.entries.map(entry => {
      const { label, icon, disabled } = props.resolve(entry)
      return {
        key: entry.renderKey,
        label,
        disabled,
        icon,
      }
    })
  )
  function select(key: string | number) {
    const entry = props.entries.find(item => item.renderKey === key)
    if (entry) emit('select', entry)
  }
</script>
