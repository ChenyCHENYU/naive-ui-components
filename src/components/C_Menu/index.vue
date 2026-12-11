<template>
  <RenderMenu />
</template>

<script
  setup
  lang="ts"
  generic="Options extends MenuOption[] | undefined = undefined"
>
  import {
    ref,
    h,
    defineComponent,
    computed,
    watch,
    nextTick,
    type HTMLAttributes,
    type Ref,
  } from 'vue'
  import { ElMenu, type MenuInstance } from 'element-plus'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { useElementOverlayTheme } from '../../adapters/element-plus/theme'
  import { renderMenuNodes, menuIndex } from './MenuNodes'
  import { createMenuOptions, type MenuAdapterConfig } from '../_shared/public'
  import type {
    MenuEmits,
    MenuProps,
    MenuKey,
    MenuOption,
    MenuSelectionKey,
  } from './types'

  defineOptions({ name: 'C_Menu' })

  const props = withDefaults(defineProps<MenuProps<Options>>(), {
    mode: 'vertical',
    collapsed: false,
    collapsedWidth: 64,
    collapsedIconSize: 22,
    inverted: false,
    indent: 24,
    rootIndent: 16,
    defaultExpandedKeys: () => [],
  })

  const emit = defineEmits<MenuEmits<Options>>()

  const menuRef: Ref<MenuInstance | null> = ref<MenuInstance | null>(null)
  const internalExpandedKeys = ref<MenuKey[]>([...props.defaultExpandedKeys])
  const sameKeys = (left: MenuKey[], right: MenuKey[]) =>
    left.length === right.length &&
    left.every((key, index) => key === right[index])
  const expandedKeys = computed({
    get: () => props.expandedKeys ?? internalExpandedKeys.value,
    set: (keys: MenuKey[]) => {
      if (sameKeys(expandedKeys.value, keys)) return
      internalExpandedKeys.value = keys
      emit('update:expandedKeys', keys as MenuSelectionKey<Options>[])
    },
  })

  const activeKey = computed(() =>
    props.modelValue !== undefined ? props.modelValue : (props.value ?? null)
  )

  // ====== 数据合成 ======

  /** 合并后的最终 MenuOption[] */
  const mergedOptions = computed<MenuOption[]>(() => {
    // 优先使用 options 直传模式
    if (props.options) return props.options

    // routes 模式 → 适配器转换
    if (props.routes) {
      const config: MenuAdapterConfig = {
        ...props.adapterConfig,
        ...(props.labelFormatter && { labelFormatter: props.labelFormatter }),
      }
      return createMenuOptions(props.routes, config)
    }

    return []
  })

  // ====== 展开逻辑 ======

  /** 从 MenuOption[] 中查找所有祖先 key */
  const findParentKeys = (
    items: MenuOption[],
    targetKey: MenuKey,
    parentKeys: MenuKey[] = []
  ): MenuKey[] => {
    for (const item of items) {
      const children = item.children as MenuOption[] | undefined
      if (children?.length) {
        const currentKeys =
          typeof item.key === 'string' || typeof item.key === 'number'
            ? [...parentKeys, item.key]
            : parentKeys
        if (children.some(child => child.key === targetKey)) {
          return currentKeys
        }
        const result = findParentKeys(children, targetKey, currentKeys)
        if (result.length > 0) return result
      }
    }
    return []
  }

  /** 通过路径段推导展开 key + 查找祖先 key */
  const computeExpandedKeys = (path: MenuKey): Set<MenuKey> => {
    const segments =
      typeof path === 'string' ? path.split('/').filter(Boolean) : []
    const keys = new Set<MenuKey>()
    let currentPath = ''
    segments.forEach(segment => {
      currentPath += `/${segment}`
      keys.add(currentPath)
    })
    findParentKeys(mergedOptions.value, path).forEach(key => keys.add(key))
    return keys
  }

  // ====== 事件处理 ======

  const handleMenuClick = (key: MenuKey) => {
    if (key === null || key === undefined) return
    if (key !== activeKey.value) {
      emit('update:modelValue', key as MenuSelectionKey<Options>)
      emit('update:value', key as MenuSelectionKey<Options>)
    }
    emit('select', key as MenuSelectionKey<Options>)
  }

  /** 在点击前暴露鼠标/键盘导航意图，供宿主安全预取目标路由。 */
  const getNodeProps = (
    option: MenuOption
  ): Pick<HTMLAttributes, 'onPointerenter' | 'onFocusin'> => {
    const notifyIntent = () => {
      if (
        (typeof option.key === 'string' || typeof option.key === 'number') &&
        !option.children?.length
      ) {
        emit('intent', option.key as MenuSelectionKey<Options>)
      }
    }
    return {
      onPointerenter: notifyIntent,
      onFocusin: notifyIntent,
    }
  }

  const optionIndexes = computed(() => {
    const options = new Map<string, MenuOption>()
    const pending = [...mergedOptions.value]
    while (pending.length) {
      const option = pending.pop()!
      if (option.show === false) continue
      if (option.key !== undefined) options.set(menuIndex(option.key), option)
      if (option.children) pending.push(...option.children)
    }
    return options
  })
  const activeIndex = computed(() =>
    activeKey.value == null ? '' : menuIndex(activeKey.value)
  )
  const nativeOpenKeys = computed(() =>
    expandedKeys.value.map(menuIndex).filter(index => {
      const option = optionIndexes.value.get(index)
      return option?.type !== 'group' && Boolean(option?.children?.length)
    })
  )
  const theme = useComponentTheme()
  const menuStyle = computed(() => {
    const overrides = props.themeOverrides
    const text =
      overrides?.itemTextColor ?? 'var(--c-text-2, var(--c-theme-text-2))'
    const accent =
      overrides?.itemTextColorActive ??
      overrides?.common?.primaryColor ??
      'var(--c-primary, var(--c-theme-primary))'
    const active =
      overrides?.itemColorActive ??
      'var(--c-bg-active, var(--c-theme-bg-active))'
    return {
      ...theme.value,
      '--el-menu-base-level-padding': `${props.rootIndent}px`,
      '--el-menu-level-padding': `${props.indent}px`,
      '--c-menu-collapsed-width': `${props.collapsedWidth}px`,
      '--el-menu-bg-color': props.inverted
        ? (overrides?.colorInverted ??
          'var(--c-bg-surface, var(--c-theme-bg-surface))')
        : (overrides?.color ?? 'var(--c-bg-card, var(--c-theme-bg-card))'),
      '--el-menu-text-color': text,
      '--el-menu-active-color': accent,
      '--el-menu-hover-text-color': overrides?.itemTextColorHover ?? text,
      '--el-menu-hover-bg-color':
        overrides?.itemColorHover ?? 'var(--c-theme-bg-hover)',
      '--el-menu-item-font-size': overrides?.fontSize,
      '--el-menu-item-height': overrides?.itemHeight,
      '--el-menu-sub-item-height': overrides?.itemHeight,
      '--el-menu-horizontal-sub-item-height': overrides?.itemHeight,
      '--c-menu-radius': overrides?.borderRadius ?? 'var(--c-theme-radius)',
      '--c-menu-divider': overrides?.dividerColor ?? 'var(--c-theme-border)',
      '--c-menu-group': overrides?.groupTextColor,
      '--c-menu-active-bg': active,
      '--c-menu-active-hover-bg': overrides?.itemColorActiveHover ?? active,
      '--c-menu-collapsed-active-bg':
        overrides?.itemColorActiveCollapsed ?? active,
      '--c-menu-active-hover': overrides?.itemTextColorActiveHover ?? accent,
      '--c-menu-child-active': overrides?.itemTextColorChildActive ?? accent,
      '--c-menu-child-active-hover':
        overrides?.itemTextColorChildActiveHover ?? accent,
      '--c-menu-icon': overrides?.itemIconColor,
      '--c-menu-icon-hover': overrides?.itemIconColorHover,
      '--c-menu-icon-active': overrides?.itemIconColorActive,
      '--c-menu-icon-active-hover': overrides?.itemIconColorActiveHover,
      '--c-menu-icon-child': overrides?.itemIconColorChildActive,
      '--c-menu-icon-child-hover': overrides?.itemIconColorChildActiveHover,
      '--c-menu-icon-collapsed': overrides?.itemIconColorCollapsed,
      '--c-menu-arrow': overrides?.arrowColor,
      '--c-menu-arrow-hover': overrides?.arrowColorHover,
      '--c-menu-arrow-child':
        overrides?.arrowColorChildActive ?? overrides?.arrowColorActive,
      '--c-menu-arrow-child-hover':
        overrides?.arrowColorChildActiveHover ??
        overrides?.arrowColorActiveHover,
    }
  })
  const popperStyle = useElementOverlayTheme(
    () => ({
      ...menuStyle.value,
      '--el-border-radius-base':
        props.themeOverrides?.peers?.Tooltip?.borderRadius,
    }),
    () => props.mode === 'horizontal' || props.collapsed
  )

  const onNativeSelect = (index: string) => {
    const key = optionIndexes.value.get(index)?.key
    if (key !== undefined) handleMenuClick(key)
  }
  // ElMenu owns its immediate interaction state. Reconcile after a controlled
  // consumer accepts or declines the emitted change.
  const nativeOpened = new Set<string>()
  let syncing = false
  const syncNative = () => {
    const menu = menuRef.value
    if (!menu || props.collapsed || props.mode !== 'vertical') {
      nativeOpened.clear()
      return
    }
    const expected = new Set(nativeOpenKeys.value)
    syncing = true
    try {
      for (const index of nativeOpened) {
        if (!expected.has(index)) {
          menu.close(index)
          nativeOpened.delete(index)
        }
      }
      for (const index of expected)
        if (!nativeOpened.has(index)) {
          menu.open(index)
          nativeOpened.add(index)
        }
    } finally {
      syncing = false
    }
  }
  const onNativeOpen = (index: string) => {
    if (props.collapsed || props.mode !== 'vertical') return
    nativeOpened.add(index)
    const key = optionIndexes.value.get(index)?.key
    if (!syncing && key !== undefined) {
      expandedKeys.value = [...new Set([...expandedKeys.value, key])]
      void nextTick(syncNative)
    }
  }
  const onNativeClose = (index: string) => {
    if (props.collapsed || props.mode !== 'vertical') return
    nativeOpened.delete(index)
    const key = optionIndexes.value.get(index)?.key
    if (!syncing && key !== undefined) {
      expandedKeys.value = expandedKeys.value.filter(value => value !== key)
      void nextTick(syncNative)
    }
  }
  watch(
    [nativeOpenKeys, () => props.collapsed, () => props.mode, menuRef],
    syncNative,
    { flush: 'post' }
  )

  const RenderMenu = defineComponent({
    setup: () => () =>
      h(
        ElMenu,
        {
          ref: menuRef,
          class: 'c-menu',
          style: menuStyle.value,
          defaultActive: activeIndex.value,
          defaultOpeneds: nativeOpenKeys.value,
          mode: props.mode,
          collapse: props.mode === 'vertical' && props.collapsed,
          menuTrigger: props.dropdownProps?.trigger,
          popperOffset: props.dropdownProps?.popperOffset,
          popperStyle: popperStyle.value,
          onSelect: onNativeSelect,
          onOpen: onNativeOpen,
          onClose: onNativeClose,
        },
        {
          default: () =>
            renderMenuNodes({
              options: mergedOptions.value,
              iconSize: props.collapsed
                ? props.collapsedIconSize
                : (props.iconSize ?? 16),
              dropdown: props.dropdownProps,
              getNodeProps,
            }),
        }
      ),
  })

  const showOption = (key: MenuKey) => {
    expandedKeys.value = [
      ...new Set([...expandedKeys.value, ...computeExpandedKeys(key)]),
    ]
    void nextTick(() => {
      const nodes = menuRef.value?.$el?.querySelectorAll(
        '[data-c-menu-node]'
      ) as NodeListOf<HTMLElement> | undefined
      for (const node of nodes ?? []) {
        if (node.dataset.cMenuNode !== menuIndex(key)) continue
        node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        break
      }
    })
  }
  defineExpose({ showOption, menuRef })

  watch(
    [activeKey, mergedOptions],
    ([key]) => {
      if (key != null) showOption(key)
    },
    { immediate: true }
  )
</script>

<style scoped lang="scss">
  .c-menu {
    border-inline-end: 0;

    &.el-menu--collapse {
      width: var(--c-menu-collapsed-width);
    }

    :deep(.c-menu-icon) {
      display: inline-flex;
      flex: 0 0 auto;
      width: 1em;
      margin-inline-end: 8px;
      align-items: center;
      justify-content: center;
    }

    :deep(.c-menu-content) {
      display: contents;
    }

    :deep(.c-menu-extra) {
      margin-inline-start: auto;
    }

    :deep(.el-menu-item),
    :deep(.el-sub-menu__title) {
      border-radius: var(--c-menu-radius);
    }

    :deep(.el-menu-item-group__title) {
      color: var(--c-menu-group, var(--c-theme-text-3));
    }

    :deep(.el-menu-item.is-active) {
      background: var(--c-menu-active-bg);
    }

    :deep(.el-menu-item.is-active:hover) {
      color: var(--c-menu-active-hover);
      background: var(--c-menu-active-hover-bg);
    }

    &.el-menu--collapse :deep(.el-menu-item.is-active) {
      background: var(--c-menu-collapsed-active-bg);
    }

    :deep(.el-sub-menu.is-active > .el-sub-menu__title) {
      color: var(--c-menu-child-active);
    }

    :deep(.el-sub-menu.is-active > .el-sub-menu__title:hover) {
      color: var(--c-menu-child-active-hover);
    }

    :deep(.c-menu-icon) {
      color: var(--c-menu-icon, currentColor);
    }
    :deep(.el-menu-item:hover .c-menu-icon) {
      color: var(--c-menu-icon-hover, currentColor);
    }
    :deep(.el-menu-item.is-active .c-menu-icon) {
      color: var(--c-menu-icon-active, currentColor);
    }
    :deep(.el-menu-item.is-active:hover .c-menu-icon) {
      color: var(--c-menu-icon-active-hover, currentColor);
    }
    :deep(.el-sub-menu.is-active > .el-sub-menu__title .c-menu-icon) {
      color: var(--c-menu-icon-child, currentColor);
    }
    :deep(.el-sub-menu.is-active > .el-sub-menu__title:hover .c-menu-icon) {
      color: var(--c-menu-icon-child-hover, currentColor);
    }
    &.el-menu--collapse :deep(.el-menu-item:not(.is-active) .c-menu-icon) {
      color: var(--c-menu-icon-collapsed, currentColor);
    }

    :deep(.el-sub-menu__icon-arrow) {
      color: var(--c-menu-arrow, currentColor);
    }
    :deep(.el-sub-menu__title:hover .el-sub-menu__icon-arrow) {
      color: var(--c-menu-arrow-hover, currentColor);
    }
    :deep(
      .el-sub-menu.is-active > .el-sub-menu__title .el-sub-menu__icon-arrow
    ) {
      color: var(--c-menu-arrow-child, currentColor);
    }
    :deep(
      .el-sub-menu.is-active
        > .el-sub-menu__title:hover
        .el-sub-menu__icon-arrow
    ) {
      color: var(--c-menu-arrow-child-hover, currentColor);
    }

    :deep(.c-menu-divider) {
      margin: 6px 12px;
      border-block-start: 1px solid var(--c-menu-divider);
      list-style: none;
    }
  }
</style>
