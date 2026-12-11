<!--
 * @Description: 路径层级与目录快捷导航；数据、权限与导航写操作由宿主提供。
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->
<template>
  <nav
    ref="rootRef"
    class="c-breadcrumb"
    :class="{ 'is-narrow': availableWidth < 120 }"
    :aria-label="t('breadcrumb.label')"
    :style="themeStyle"
  >
    <ol class="c-breadcrumb__path">
      <li
        v-for="entry in visibleEntries"
        :key="entry.key"
        class="c-breadcrumb__item"
        :class="{
          'is-current': entry.item && isCurrent(entry.item, entry.index),
          'is-overflow': entry.overflow,
        }"
      >
        <span
          v-if="entry.item && isCurrent(entry.item, entry.index)"
          class="c-breadcrumb__current"
          aria-current="page"
          :title="entry.item.label"
        >
          <C_Icon
            v-if="showIcon && entry.item.icon"
            aria-hidden="true"
            :name="entry.item.icon"
            :size="iconSize"
          />
          <span class="c-breadcrumb__label">{{ entry.item.label }}</span>
        </span>
        <template v-else-if="entry.overflow || entry.item?.children?.length">
          <button
            type="button"
            class="c-breadcrumb__trigger"
            :class="{ 'is-open': openKey === entry.key }"
            :disabled="entry.item?.disabled"
            aria-haspopup="tree"
            :aria-expanded="openKey === entry.key"
            :aria-controls="openKey === entry.key ? directoryId : undefined"
            :aria-label="
              entry.overflow ? t('breadcrumb.expandPath') : entry.item?.label
            "
            :title="entry.item?.label"
            @click="togglePanel($event, entry.key)"
            @focusout="openKey === entry.key && handlePanelBlur($event)"
          >
            <C_Icon
              v-if="entry.item && showIcon && entry.item.icon"
              aria-hidden="true"
              :name="entry.item.icon"
              :size="iconSize"
            />
            <span class="c-breadcrumb__label">{{
              entry.overflow ? '…' : entry.item?.label
            }}</span>
            <svg
              v-if="!entry.overflow"
              class="c-breadcrumb__chevron"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m5 6 3 3 3-3"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <ElPopover
            v-if="openKey === entry.key"
            virtual-triggering
            :virtual-ref="anchor"
            :visible="true"
            :placement="panelPlacement"
            :append-to="rootRef ?? undefined"
            :popper-options="popperOptions"
            :persistent="false"
            role="group"
            :show-arrow="false"
            :popper-style="popoverStyle"
            popper-class="c-breadcrumb-popover"
          >
            <!-- 目录树自行管理焦点；Element 浮层只负责定位。 -->
            <section
              :id="directoryId"
              class="c-breadcrumb-panel"
              :style="themeStyle"
              :aria-label="
                entry.overflow ? t('breadcrumb.fullPath') : entry.item?.label
              "
              @keydown.esc.stop.prevent="closePanel(true)"
              @focusin.stop
              @focusout="handlePanelBlur"
            >
              <header class="c-breadcrumb-panel__header">
                <span
                  class="c-breadcrumb-panel__icon"
                  aria-hidden="true"
                  ><svg
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <path
                      d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
                      stroke="currentColor"
                      stroke-width="1.6"
                      stroke-linejoin="round"
                    />
                    <path
                      d="M3 10h18"
                      stroke="currentColor"
                      stroke-width="1.6"
                    /></svg
                ></span>
                <div class="c-breadcrumb-panel__heading"
                  ><h2>{{
                    entry.overflow
                      ? t('breadcrumb.fullPath')
                      : entry.item?.label
                  }}</h2
                  ><small>{{
                    t('breadcrumb.pageCount', {
                      count: countPages(panelItems(entry)),
                    })
                  }}</small></div
                >
              </header>
              <div class="c-breadcrumb-panel__body">
                <BreadcrumbMenu
                  :items="panelItems(entry)"
                  :current-key="currentPath"
                  :show-icon="showIcon"
                  :icon-size="iconSize"
                  @select="selectItem"
                />
              </div>
            </section>
          </ElPopover>
        </template>
        <button
          v-else-if="entry.item"
          type="button"
          class="c-breadcrumb__link"
          :disabled="entry.item.disabled"
          :title="entry.item.label"
          @click="selectItem(entry.item.key)"
        >
          <C_Icon
            v-if="showIcon && entry.item.icon"
            aria-hidden="true"
            :name="entry.item.icon"
            :size="iconSize"
          />
          <span class="c-breadcrumb__label">{{ entry.item.label }}</span>
        </button>
        <span
          class="c-breadcrumb__separator"
          aria-hidden="true"
          >/</span
        >
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
  import {
    computed,
    inject,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    shallowRef,
    useId,
    watch,
  } from 'vue'
  import { routeLocationKey } from 'vue-router'
  import { ElPopover } from 'element-plus'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { C_Icon } from '../C_Icon'
  import BreadcrumbMenu from './BreadcrumbMenu.vue'
  import {
    resolveBreadcrumbItems,
    countBreadcrumbPages as countPages,
  } from './model'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import type { BreadcrumbItem } from '../_shared/public'
  import type { BreadcrumbMenuItem } from './types'

  defineOptions({ name: 'C_Breadcrumb' })
  const props = withDefaults(
    defineProps<{
      /** 手动路径，标签沿用传入值。 */
      items?: readonly BreadcrumbItem[]
      /** 授权后的菜单树；提供时（含空数组）作为目录的唯一数据来源。 */
      menus?: readonly BreadcrumbMenuItem[]
      showIcon?: boolean
      iconSize?: number
      /** 自动路径和菜单标签的翻译函数。 */
      labelFormatter?: (label: string) => string
    }>(),
    { showIcon: true, iconSize: 16 }
  )
  const emit = defineEmits<{ select: [path: string] }>()
  const route = inject(routeLocationKey, undefined)
  const currentPath = computed(() => route?.path ?? '')
  const theme = useElementComponentTheme()
  const { t } = useComponentLocale()
  const directoryId = useId()
  const rootRef = ref<HTMLElement | null>(null)
  const anchor = shallowRef<{
    getBoundingClientRect: () => DOMRect
    contextElement: HTMLButtonElement
  }>()
  const openKey = ref<string | null>(null)
  const panelPlacement = ref<'bottom-start' | 'bottom-end'>('bottom-start')
  const panelWidth = ref(320)
  const availableWidth = ref(Number.POSITIVE_INFINITY)
  // 浮层挂在当前导航下继承局部主题；固定定位不占用面包屑尺寸。
  const popperOptions = { strategy: 'fixed' } as const
  let triggerElement: HTMLButtonElement | null = null
  let resizeObserver: ResizeObserver | undefined
  let disposed = false
  const breadcrumbItems = computed(() =>
    !route && props.items === undefined
      ? []
      : resolveBreadcrumbItems({
          items: props.items,
          menus: props.menus,
          matched: route?.matched ?? [],
          path: currentPath.value,
          formatLabel: props.labelFormatter,
        })
  )
  const themeStyle = computed(() => ({
    ...theme.value,
    '--c-breadcrumb-icon-size': `${props.iconSize}px`,
    '--c-breadcrumb-gap': `${Math.max(Math.round(props.iconSize / 4), 2)}px`,
    '--c-crumb-text': 'var(--c-text-2, var(--c-theme-text-2))',
    '--c-crumb-muted': 'var(--c-text-3, var(--c-theme-text-3))',
    '--c-crumb-current': 'var(--c-text-1, var(--c-theme-text-1))',
    '--c-crumb-primary': 'var(--c-primary, var(--c-theme-primary))',
    '--c-crumb-border': 'var(--c-border, var(--c-theme-border))',
    '--c-crumb-hover': 'var(--c-bg-hover, var(--c-theme-bg-hover))',
  }))
  const popoverStyle = computed(() => ({
    boxSizing: 'border-box' as const,
    width: `${panelWidth.value}px`,
    padding: '0',
    borderRadius: '12px',
    overflow: 'hidden',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'var(--c-crumb-border)',
    background: 'var(--c-bg-surface, var(--c-theme-bg-surface))',
    boxShadow: 'var(--c-shadow-md, var(--c-theme-shadow-md))',
    maxWidth: 'calc(100vw - 24px)',
  }))
  interface PathEntry {
    key: string
    index: number
    item?: BreadcrumbItem
    overflow?: readonly BreadcrumbItem[]
  }
  const visibleEntries = computed<PathEntry[]>(() => {
    const entries = breadcrumbItems.value.map((item, index) => ({
      key: `${index}:${item.key}`,
      index,
      item,
    }))
    if (entries.length < 2) return entries
    const last = entries[entries.length - 1]
    if (availableWidth.value < 260)
      return [
        {
          key: 'overflow',
          index: -1,
          overflow: breadcrumbItems.value.slice(0, -1),
        },
        last,
      ]
    if (availableWidth.value < 360 && entries.length > 2)
      return [
        entries[0],
        {
          key: 'overflow',
          index: -1,
          overflow: breadcrumbItems.value.slice(1, -1),
        },
        last,
      ]
    return entries
  })
  const isCurrent = (item: BreadcrumbItem, index: number): boolean =>
    item.key === currentPath.value ||
    (props.items !== undefined &&
      index === breadcrumbItems.value.length - 1 &&
      !item.children?.length)
  // 完整路径只保留最外层分支，避免祖先各自携带的子树重复展示和计数。
  const overflowItems = computed(() => {
    const covered = new Set<string>()
    const visit = (items: readonly BreadcrumbItem[]): void => {
      for (const item of items) {
        covered.add(item.key)
        if (item.children) visit(item.children)
      }
    }
    for (const item of breadcrumbItems.value) visit(item.children ?? [])
    return breadcrumbItems.value.filter(item => !covered.has(item.key))
  })
  const panelItems = (entry: PathEntry): readonly BreadcrumbItem[] =>
    entry.overflow ? overflowItems.value : (entry.item?.children ?? [])
  /** 依据触发按钮两侧的可用空间对齐，保持浮层在视口内并支持 Escape 恢复焦点。 */
  const alignPanel = (trigger: HTMLButtonElement): void => {
    const viewportWidth = trigger.ownerDocument.documentElement.clientWidth
    if (viewportWidth <= 0) return
    const rect = trigger.getBoundingClientRect()
    const desiredWidth = Math.min(320, Math.max(viewportWidth - 24, 1))
    const startSpace = viewportWidth - rect.left - 12
    const endSpace = rect.right - 12
    const alignStart =
      startSpace >= desiredWidth ||
      (endSpace < desiredWidth && startSpace >= endSpace)
    panelPlacement.value = alignStart ? 'bottom-start' : 'bottom-end'
    panelWidth.value = Math.max(
      Math.min(desiredWidth, alignStart ? startSpace : endSpace),
      1
    )
  }
  const togglePanel = (event: MouseEvent, key: string): void => {
    const trigger = event.currentTarget
    if (!(trigger instanceof HTMLButtonElement) || trigger.disabled) return
    if (openKey.value === key) {
      closePanel()
      return
    }
    triggerElement = trigger
    alignPanel(trigger)
    // 虚拟锚点只交给 Element 定位，真实按钮保留树导航的 ARIA 和焦点管理。
    anchor.value = {
      getBoundingClientRect: () => trigger.getBoundingClientRect(),
      contextElement: trigger,
    }
    openKey.value = key
  }
  const closePanel = (restoreFocus = false): void => {
    openKey.value = null
    anchor.value = undefined
    const trigger = triggerElement
    if (restoreFocus && trigger)
      void nextTick(() => {
        // 选择后可能立即打开另一处面包屑，不抢新面板的焦点。
        if (
          !disposed &&
          openKey.value === null &&
          triggerElement === trigger &&
          trigger.isConnected
        )
          trigger.focus()
      })
  }
  /** 键盘焦点离开浮层时关闭，保留用户的新焦点位置。 */
  const handlePanelBlur = (event: FocusEvent): void => {
    const target = event.relatedTarget
    if (target === triggerElement) return
    const panel = rootRef.value?.querySelector('.c-breadcrumb-panel')
    if (target instanceof Node && panel?.contains(target)) return
    closePanel()
  }
  const selectItem = (key: string): void => {
    closePanel(true)
    if (key !== currentPath.value) emit('select', key)
  }
  watch(openKey, (key, _, onCleanup) => {
    const document = triggerElement?.ownerDocument
    if (key === null || !document) return
    const closeFromOutside = (event: PointerEvent) => {
      const path = event.composedPath()
      const panel = rootRef.value?.querySelector('.c-breadcrumb-panel')
      if (
        (panel && path.includes(panel)) ||
        (triggerElement && path.includes(triggerElement))
      )
        return
      closePanel()
    }
    document.addEventListener('pointerdown', closeFromOutside, true)
    onCleanup(() =>
      document.removeEventListener('pointerdown', closeFromOutside, true)
    )
  })
  watch([() => route?.fullPath, breadcrumbItems], () => closePanel())
  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
      resizeObserver = new ResizeObserver(([entry]) => {
        if (disposed || !entry) return
        if (availableWidth.value !== entry.contentRect.width) closePanel()
        availableWidth.value = entry.contentRect.width
      })
      resizeObserver.observe(rootRef.value)
    }
  })
  onBeforeUnmount(() => {
    disposed = true
    resizeObserver?.disconnect()
    triggerElement = null
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
