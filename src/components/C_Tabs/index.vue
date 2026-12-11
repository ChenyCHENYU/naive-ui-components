<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-09-14
 * @FilePath: \naive-ui-components\src\components\C_Tabs\index.vue
 * @Description: 数据驱动的统一紧凑标签页组件
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
-->
<template>
  <ElTabs
    ref="tabsRef"
    :model-value="nativeActiveName"
    class="c-tabs"
    :class="[
      `is-${type}`,
      `is-size-${size}`,
      { 'is-tabs-only': tabsOnly, 'is-static': !animated },
    ]"
    :style="{ '--c-tabs-justify': justifyContent }"
    :type="type === 'card' ? 'card' : ''"
    :tab-position="type === 'segment' ? 'top' : placement"
    :closable="closable"
    :addable="addable"
    :before-leave="handleNativeLeave"
    @tab-remove="handleClose"
    @tab-add="emit('add')"
    @keydown.capture="handleTabKeydown"
    @vue:updated="syncTablist"
  >
    <ElTabPane
      v-for="item in items"
      :key="item.key"
      :name="itemId(item)"
      :disabled="item.disabled"
      :closable="item.closable ?? closable"
      :lazy="displayDirective !== 'show'"
      :class="paneClass"
      :style="paneStyle"
      :id="tabsOnly ? undefined : panelId(item)"
      :role="tabsOnly ? undefined : 'tabpanel'"
      :aria-labelledby="tabsOnly ? undefined : tabId(item)"
    >
      <template #label>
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
            <ElBadge
              v-if="item.badge !== undefined"
              class="c-tabs__badge"
              :value="item.badge"
              :type="badgeType(item)"
              :max="Infinity"
            />
          </span>
        </slot>
      </template>

      <template
        v-if="
          !tabsOnly && (displayDirective !== 'if' || activeValue === item.key)
        "
      >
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
    </ElTabPane>
  </ElTabs>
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
  import { ElBadge, ElTabPane, ElTabs, type BadgeProps } from 'element-plus'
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

  function tablist(): HTMLElement | undefined {
    return tabsRef.value?.$el?.querySelector('[role="tablist"]')
  }

  function tabElements(list: HTMLElement) {
    return Array.from(list.children).filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.getAttribute('role') === 'tab'
    )
  }

  function syncTablist() {
    const nav = tablist()
    if (!nav) return
    nav.setAttribute(
      'aria-orientation',
      vertical.value ? 'vertical' : 'horizontal'
    )
    if (props.ariaLabel) nav.setAttribute('aria-label', props.ariaLabel)
    else nav.removeAttribute('aria-label')
    // Element 生成导航节点与焦点。只在本实例补充其公共 API 无法设置的关联属性。
    const focusedKey = activeValue.value ?? enabledItems.value[0]?.key
    tabElements(nav).forEach((tab, index) => {
      const item = props.items[index]
      if (!item) return
      tab.id = tabId(item)
      tab.setAttribute('aria-disabled', String(!!item.disabled))
      tab.tabIndex = !item.disabled && item.key === focusedKey ? 0 : -1
      const target = props.tabsOnly ? item.panelId : panelId(item)
      if (target) tab.setAttribute('aria-controls', target)
      else tab.removeAttribute('aria-controls')
    })
  }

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
  const namedItems = computed(
    () => new Map(props.items.map(item => [itemId(item), item]))
  )
  const nativeActiveName = computed(() => {
    const active = props.items.find(item => item.key === activeValue.value)
    return active ? itemId(active) : `${instanceId}-empty`
  })

  function badgeType(item: TabsItem): BadgeProps['type'] {
    if (item.badgeType === 'error') return 'danger'
    return item.badgeType === 'default' ? 'info' : (item.badgeType ?? 'info')
  }

  async function requestTab(target: TabsItem, origin?: HTMLElement) {
    const current = activeValue.value
    if (
      target.key === current ||
      !(await handleBeforeLeave(target.key, current))
    )
      return
    activeValue.value = target.key
    if (origin) {
      await nextTick()
      focusAcceptedTab(origin, target)
    }
  }

  function handleNativeLeave(target: TabsValue) {
    // 外部值驱动原生激活；用户触发统一等业务守卫，受控值未接受时不改变原生选中项。
    if (target === nativeActiveName.value) return true
    const item = namedItems.value.get(String(target))
    if (item) void requestTab(item)
    return false
  }

  function handleClose(name: TabsValue) {
    const item = namedItems.value.get(String(name))
    if (item) emit('close', item.key)
  }

  watchPostEffect(syncTablist)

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

  function handleTabKeydown(event: KeyboardEvent) {
    const list = tablist()
    const tab = event.target
    if (!list || !(tab instanceof HTMLElement) || event.defaultPrevented) return
    const item = props.items[tabElements(list).indexOf(tab)]
    if (!item || item.disabled) return
    const target = keyTarget(event.key, item, tab)
    if (!target) {
      if (event.key.startsWith('Arrow')) event.stopPropagation()
      return
    }
    event.preventDefault()
    event.stopPropagation()
    void requestTab(target, tab)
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
