<!--
 * @Description: 右键菜单组件 — 声明式配置、快捷键标注、嵌套子菜单
 * Copyright (c) 2026 by CHENY, All Rights Reserved 😎.
-->
<template>
  <!-- 遮罩层 -->
  <Teleport to="body">
    <div
      v-if="visible"
      class="c-context-menu-overlay"
      :style="{ zIndex: props.zIndex - 1 }"
      @click="close"
      @contextmenu.prevent="close"
    />

    <!-- 菜单面板 -->
    <div
      v-if="visible"
      ref="menuRef"
      class="c-context-menu"
      :style="menuStyle"
      role="menu"
      tabindex="-1"
      @keydown.escape.stop.prevent="close"
      @keydown.tab="dismissOnTab"
      @keydown.arrow-down.prevent="moveFocus(1, $event)"
      @keydown.arrow-up.prevent="moveFocus(-1, $event)"
      @keydown.home.prevent="focusBoundary('first', $event)"
      @keydown.end.prevent="focusBoundary('last', $event)"
    >
      <ContextMenuItems
        :key="menuVersion"
        :items="props.items"
        :sub-menu-placement="props.subMenuPlacement"
        :z-index="props.zIndex + 1"
        @select="handleSelect"
      />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import {
    computed,
    nextTick,
    onActivated,
    onBeforeUnmount,
    onDeactivated,
    ref,
    watch,
  } from 'vue'
  import ContextMenuItems from './ContextMenuItems.vue'
  import { fitMenuAxis } from './submenuPlacement'
  import {
    DEFAULT_CONTEXT_MENU_PROPS,
    type ContextMenuItem,
    type ContextMenuProps,
  } from './types'

  defineOptions({ name: 'C_ContextMenu', inheritAttrs: false })
  const themeStyle = useComponentTheme()

  const props = withDefaults(defineProps<ContextMenuProps>(), {
    items: () => [],
    minWidth: DEFAULT_CONTEXT_MENU_PROPS.minWidth,
    maxWidth: DEFAULT_CONTEXT_MENU_PROPS.maxWidth,
    subMenuPlacement: DEFAULT_CONTEXT_MENU_PROPS.subMenuPlacement,
    autoClose: DEFAULT_CONTEXT_MENU_PROPS.autoClose,
    disabled: DEFAULT_CONTEXT_MENU_PROPS.disabled,
    zIndex: DEFAULT_CONTEXT_MENU_PROPS.zIndex,
  })

  const emit = defineEmits<{
    (e: 'select', item: ContextMenuItem): void
    (e: 'open', position: { x: number; y: number }): void
    (e: 'close'): void
  }>()

  // ===== 状态 =====
  const visible = ref(false)
  const overlayTheme = useElementOverlayTheme(
    () => themeStyle.value,
    () => visible.value
  )
  const position = ref({ x: 0, y: 0 })
  const menuRef = ref<HTMLElement>()
  let previousFocus: HTMLElement | SVGElement | null = null
  const menuVersion = ref(0)
  let active = true
  const scrollPositions = new Map<EventTarget, [number, number]>()

  /** 只跟踪影响调用位置的祖先；打开前已发生的滚动通知不应关闭新菜单。 */
  const rememberScrollPositions = (x: number, y: number) => {
    scrollPositions.clear()
    const anchor =
      document
        .elementsFromPoint(x, y)
        .find(
          item => !item.closest('.c-context-menu, .c-context-menu-overlay')
        ) ?? null
    let element: Element | null = anchor
    while (element) {
      scrollPositions.set(element, [element.scrollLeft, element.scrollTop])
      element = element.parentElement
    }
    scrollPositions.set(window, [window.scrollX, window.scrollY])
    scrollPositions.set(document, [window.scrollX, window.scrollY])
    return anchor
  }

  const closeOnScroll = (event: Event) => {
    const { target } = event
    const previous = target && scrollPositions.get(target)
    if (!previous) return
    const current =
      target instanceof Element
        ? [target.scrollLeft, target.scrollTop]
        : [window.scrollX, window.scrollY]
    if (current[0] !== previous[0] || current[1] !== previous[1]) close()
  }

  function focusableItems(event?: KeyboardEvent): HTMLElement[] {
    const root = menuRef.value
    const target = event?.target
    const menu =
      target instanceof Element
        ? target.closest<HTMLElement>('[role="menu"]')
        : root
    if (!menu || !root?.contains(menu)) return []
    // 子菜单有自己的导航环；展开后仍不能把其他层级的条目混入当前环。
    return Array.from(
      menu.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])'
      )
    ).filter(item => item.closest('[role="menu"]') === menu)
  }

  function focusBoundary(boundary: 'first' | 'last', event?: KeyboardEvent) {
    const items = focusableItems(event)
    const item = boundary === 'first' ? items[0] : items[items.length - 1]
    const target = item ?? menuRef.value
    target?.focus({ preventScroll: true })
  }

  function moveFocus(delta: number, event: KeyboardEvent) {
    const items = focusableItems(event)
    if (items.length === 0) return
    const index = items.findIndex(item => item === document.activeElement)
    const next =
      index < 0
        ? delta > 0
          ? 0
          : items.length - 1
        : (index + delta + items.length) % items.length
    items[next]?.focus({ preventScroll: true })
  }

  // ===== 菜单定位样式 =====
  const menuStyle = computed(() => ({
    ...overlayTheme.value,
    left: `${position.value.x}px`,
    top: `${position.value.y}px`,
    '--ctx-min-width': `${props.minWidth}px`,
    '--ctx-max-width': `${props.maxWidth}px`,
    zIndex: props.zIndex,
  }))

  // ===== 边界校正 =====
  const adjustPosition = (version: number) => {
    nextTick(() => {
      if (version !== menuVersion.value) return
      const el = menuRef.value
      if (!el) return
      const rect = el.getBoundingClientRect()
      position.value.x = fitMenuAxis(
        position.value.x,
        rect.width,
        window.innerWidth
      )
      position.value.y = fitMenuAxis(
        position.value.y,
        rect.height,
        window.innerHeight
      )
    })
  }

  // ===== 打开/关闭 =====
  const open = (x: number, y: number) => {
    if (!active || props.disabled) return
    const version = ++menuVersion.value
    position.value = {
      x: Number.isFinite(x) ? Math.max(0, x) : 0,
      y: Number.isFinite(y) ? Math.max(0, y) : 0,
    }
    const anchor = rememberScrollPositions(position.value.x, position.value.y)
    if (!visible.value) {
      // WebKit 右键点按钮时可能先把焦点移到 body；从点击位置找回真实触发器。
      const focused =
        document.activeElement === document.body
          ? anchor?.closest(
              'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex], [contenteditable="true"]'
            )
          : document.activeElement
      previousFocus =
        focused instanceof HTMLElement || focused instanceof SVGElement
          ? focused
          : null
    }
    window.addEventListener('resize', close)
    window.addEventListener('scroll', closeOnScroll, true)
    visible.value = true
    if (version !== menuVersion.value) return
    emit('open', { ...position.value })
    adjustPosition(version)

    nextTick(() => {
      if (version === menuVersion.value) focusBoundary('first')
    })
  }

  const resetMenu = () => {
    const version = ++menuVersion.value
    previousFocus = null
    window.removeEventListener('resize', close)
    window.removeEventListener('scroll', closeOnScroll, true)
    scrollPositions.clear()
    visible.value = false
    return version
  }

  const closeMenu = (restoreFocus: boolean) => {
    if (!visible.value) return
    // 关闭事件可以同步打开另一处菜单，旧回调只能恢复自己的触发者。
    const focusTarget = previousFocus
    const version = resetMenu()
    emit('close')
    if (restoreFocus)
      nextTick(() => {
        if (active && version === menuVersion.value && focusTarget?.isConnected)
          focusTarget.focus({ preventScroll: true })
      })
    return version
  }
  const close = () => {
    closeMenu(true)
  }

  function dismissOnTab() {
    const target = previousFocus
    const version = closeMenu(false)
    // 让浏览器从原触发器继续正向或反向 Tab 导航。
    if (version === menuVersion.value && target?.isConnected)
      target.focus({ preventScroll: true })
  }

  // ===== 菜单项选择 =====
  const handleSelect = (item: ContextMenuItem) => {
    if (props.disabled || !visible.value) return
    const version = menuVersion.value
    emit('select', item)
    if (props.autoClose && version === menuVersion.value) close()
  }

  watch(
    () => props.disabled,
    disabled => {
      if (disabled) close()
    },
    { flush: 'sync' }
  )

  onActivated(() => {
    active = true
  })
  onDeactivated(() => {
    // 遮罩传送到 body，缓存页面离开时必须主动关闭。
    active = false
    if (visible.value) closeMenu(false)
    else menuVersion.value++
  })
  onBeforeUnmount(() => {
    active = false
    resetMenu()
  })

  // ===== 暴露 API =====
  defineExpose({
    /** 在指定坐标打开菜单 */
    open,
    /** 关闭菜单 */
    close,
    /** 当前是否可见 */
    visible: computed(() => visible.value),
  })
</script>

<style lang="scss">
  @use './index.scss';
</style>
