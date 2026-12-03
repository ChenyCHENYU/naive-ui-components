<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-09-14
 * @FilePath: \naive-ui-components\src\components\C_Tabs\index.vue
 * @Description: 数据驱动的统一紧凑标签页组件
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
-->
<template>
  <NTabs
    ref="tabsRef"
    :value="nativeActiveValue"
    @update:value="handleValueUpdate"
    class="c-tabs"
    :class="[`is-${type}`, { 'is-tabs-only': tabsOnly }]"
    :type="type"
    :size="size"
    :placement="placement"
    :justify-content="justifyContent"
    :animated="animated"
    :closable="closable"
    :addable="addable"
    :on-before-leave="handleBeforeLeave"
    @close="emit('close', $event)"
    @add="emit('add')"
  >
    <NTabPane
      v-for="item in items"
      :key="item.key"
      :name="item.key"
      :disabled="item.disabled"
      :closable="item.closable"
      :display-directive="displayDirective"
      :class="paneClass"
      :style="paneStyle"
      :tab-props="getTabProps(item)"
      :id="tabsOnly ? undefined : panelId(item)"
      :role="tabsOnly ? undefined : 'tabpanel'"
      :aria-labelledby="tabsOnly ? undefined : tabId(item)"
    >
      <template #tab>
        <slot
          name="tab"
          :item="item"
          :active="activeValue === item.key"
        >
          <RenderNode
            v-if="item.renderTab"
            :render="item.renderTab"
            :item="item"
          />
          <span
            v-else
            class="c-tabs__label"
          >
            <C_Icon
              v-if="item.icon"
              class="c-tabs__icon"
              :name="item.icon"
              :size="tabIconSize"
            />
            <span>{{ item.label }}</span>
            <NBadge
              v-if="item.badge !== undefined"
              class="c-tabs__badge"
              :value="item.badge"
              :type="item.badgeType || 'info'"
            />
          </span>
        </slot>
      </template>

      <template v-if="!tabsOnly">
        <slot
          :name="getPaneSlotName(item)"
          :item="item"
          :active="activeValue === item.key"
        >
          <RenderNode
            v-if="item.render"
            :render="item.render"
            :item="item"
          />
          <slot
            v-else
            name="pane"
            :item="item"
            :active="activeValue === item.key"
          />
        </slot>
      </template>
    </NTabPane>
  </NTabs>
</template>

<script setup lang="ts">
  import {
    computed,
    defineComponent,
    ref,
    nextTick,
    useId,
    watch,
    watchPostEffect,
    type ComponentPublicInstance,
    onBeforeUnmount,
    type PropType,
    type VNodeChild,
  } from 'vue'
  import { NBadge, NTabPane, NTabs } from 'naive-ui'
  import C_Icon from '../C_Icon/index.vue'
  import type { CTabsEmits, CTabsProps, TabsItem, TabsValue } from './types'

  defineOptions({ name: 'C_Tabs' })

  const props = withDefaults(defineProps<CTabsProps>(), {
    modelValue: undefined,
    defaultValue: undefined,
    items: () => [],
    type: 'line',
    size: 'small',
    placement: 'top',
    justifyContent: 'start',
    animated: true,
    closable: false,
    addable: false,
    tabsOnly: false,
    displayDirective: 'show:lazy',
    paneClass: undefined,
    paneStyle: undefined,
    beforeChange: undefined,
  })
  const emit = defineEmits<CTabsEmits>()
  const tabsRef = ref<ComponentPublicInstance | null>(null)
  const instanceId = useId()
  const enabledItems = computed(() =>
    props.items.filter(item => !item.disabled)
  )
  const vertical = computed(
    () =>
      props.type !== 'segment' &&
      (props.placement === 'left' || props.placement === 'right')
  )

  function syncTablist() {
    // NTabs 的第一层导航容器持有标签，内容区与它是同级节点。
    const nav: Element | undefined = tabsRef.value?.$el?.firstElementChild
    if (!nav) return
    nav.setAttribute('role', 'tablist')
    nav.setAttribute(
      'aria-orientation',
      vertical.value ? 'vertical' : 'horizontal'
    )
    if (props.ariaLabel) nav.setAttribute('aria-label', props.ariaLabel)
    else nav.removeAttribute('aria-label')
  }
  watchPostEffect(syncTablist)

  const tabIconSize = computed(
    () => ({ small: 14, medium: 16, large: 18 })[props.size]
  )

  type ItemRenderer = (item: TabsItem) => VNodeChild
  const RenderNode = defineComponent({
    name: 'CTabsRenderNode',
    props: {
      render: {
        type: Function as PropType<ItemRenderer>,
        required: true,
      },
      item: {
        type: Object as PropType<TabsItem>,
        required: true,
      },
    },
    setup(renderProps) {
      return () => renderProps.render(renderProps.item)
    },
  })

  const isEnabled = (value: TabsValue | null | undefined): value is TabsValue =>
    value !== null &&
    value !== undefined &&
    props.items.some(item => item.key === value && !item.disabled)
  const fallbackValue = (): TabsValue | null =>
    isEnabled(props.defaultValue)
      ? props.defaultValue
      : (enabledItems.value[0]?.key ?? null)

  const internalValue = ref<TabsValue | null>(fallbackValue())
  let leaveVersion = 0
  let disposed = false

  const activeValue = computed<TabsValue | null>({
    get: () => {
      const value =
        props.modelValue !== undefined ? props.modelValue : internalValue.value
      return value === null || isEnabled(value) ? value : fallbackValue()
    },
    set: value => {
      if (value !== null && !isEnabled(value)) return
      if (activeValue.value === value) return
      if (props.modelValue === undefined) internalValue.value = value
      if (value === null) return
      emit('update:modelValue', value)
      emit(
        'change',
        value,
        props.items.find(item => item.key === value)
      )
    },
  })

  // Naive 的运行时支持显式 null 空态；其历史声明仅列出字符串与数字。
  const nativeActiveValue = computed(
    () => activeValue.value as TabsValue | undefined
  )

  const handleValueUpdate = (value: TabsValue): void => {
    activeValue.value = value
  }

  const handleBeforeLeave = async (
    target: TabsValue,
    current: TabsValue | null
  ): Promise<boolean> => {
    const version = ++leaveVersion
    if (!isEnabled(target)) return false
    try {
      const allowed =
        !props.beforeChange ||
        (await props.beforeChange(target, current ?? null)) !== false
      // 等待守卫期间，标签可能被移除、禁用，当前项也可能已由外部切换。
      return (
        allowed &&
        !disposed &&
        version === leaveVersion &&
        isEnabled(target) &&
        activeValue.value === (current ?? null)
      )
    } catch {
      return false
    }
  }

  const getPaneSlotName = (item: TabsItem): string => `pane-${String(item.key)}`
  const itemId = (item: TabsItem) =>
    `${instanceId}-${typeof item.key}-${encodeURIComponent(String(item.key))}`
  const tabId = (item: TabsItem) => item.tabId ?? `c-tab-${itemId(item)}`
  const panelId = (item: TabsItem) =>
    item.panelId ?? `c-tab-panel-${itemId(item)}`

  function adjacentTab(key: string, item: TabsItem, tab: HTMLElement) {
    const items = enabledItems.value
    if (!items.length) return
    const previous = vertical.value ? 'ArrowUp' : 'ArrowLeft'
    const next = vertical.value ? 'ArrowDown' : 'ArrowRight'
    if (key !== previous && key !== next) return

    const index = items.findIndex(entry => entry.key === item.key)
    const rtl =
      !vertical.value &&
      tab.ownerDocument.defaultView?.getComputedStyle(tab).direction === 'rtl'
    const step = (key === previous ? -1 : 1) * (rtl ? -1 : 1)
    return items[(index + step + items.length) % items.length]
  }

  function keyTarget(key: string, item: TabsItem, tab: HTMLElement) {
    switch (key) {
      case 'Enter':
      case ' ':
        return item
      case 'Home':
        return enabledItems.value[0]
      case 'End':
        return enabledItems.value[enabledItems.value.length - 1]
      default:
        return adjacentTab(key, item, tab)
    }
  }

  function focusAcceptedTab(origin: HTMLElement, item: TabsItem) {
    const document = origin.ownerDocument
    if (activeValue.value !== item.key || document.activeElement !== origin)
      return
    document.getElementById(tabId(item))?.focus({ preventScroll: true })
  }

  async function handleTabKeydown(event: KeyboardEvent, item: TabsItem) {
    if (
      item.disabled ||
      event.target !== event.currentTarget ||
      event.defaultPrevented
    )
      return
    const tab = event.currentTarget as HTMLElement
    const target = keyTarget(event.key, item, tab)
    if (!target) return
    event.preventDefault()
    const current = activeValue.value
    if (
      target.key === current ||
      !(await handleBeforeLeave(target.key, current))
    )
      return
    activeValue.value = target.key
    await nextTick()
    focusAcceptedTab(tab, target)
  }

  function getTabProps(item: TabsItem) {
    const focusedKey = activeValue.value ?? enabledItems.value[0]?.key
    return {
      id: tabId(item),
      role: 'tab',
      'aria-selected': activeValue.value === item.key,
      'aria-disabled': item.disabled || undefined,
      'aria-controls': props.tabsOnly ? item.panelId : panelId(item),
      tabindex: !item.disabled && item.key === focusedKey ? 0 : -1,
      onKeydown: (event: KeyboardEvent) => handleTabKeydown(event, item),
    }
  }

  watch(
    [
      () => props.modelValue,
      () => props.defaultValue,
      () => props.items.map(item => [item.key, item.disabled]),
    ],
    () => {
      const current =
        props.modelValue !== undefined ? props.modelValue : internalValue.value
      if (props.modelValue !== undefined) internalValue.value = props.modelValue
      if (current === null && props.modelValue === null) return
      if (isEnabled(current)) return
      const fallback = fallbackValue()
      if (current === fallback) return
      leaveVersion += 1
      if (props.modelValue === undefined) internalValue.value = fallback
      if (fallback === null) return
      emit('update:modelValue', fallback)
      emit(
        'change',
        fallback,
        props.items.find(item => item.key === fallback)
      )
    },
    { deep: true, immediate: true }
  )

  onBeforeUnmount(() => {
    disposed = true
    leaveVersion += 1
  })

  defineExpose({ activeValue })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
