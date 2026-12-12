<!--
 * @Description: 通用菜单组件 — 基于 NMenu 的树形导航菜单
 *
 * 支持两种数据输入模式：
 * 1. `options` — 直传 NMenu 原生 MenuOption[]（零转换，高级用户）
 * 2. `routes` — 传入路由数据，自动通过内置适配器转换为 MenuOption[]
 *
 * @example 路由模式（推荐）
 * ```vue
 * <C_Menu
 *   :routes="menuData"
 *   :label-formatter="$t"
 *   @select="handleSelect"
 * />
 * ```
 *
 * @example 原生模式
 * ```vue
 * <C_Menu
 *   :options="nMenuOptions"
 *   @select="handleSelect"
 * />
 * ```
 *
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <NMenu
    ref="menuRef"
    :options="mergedOptions"
    :key-field="keyField"
    :children-field="childrenField"
    :disabled-field="disabledField"
    :expanded-keys="expandedKeys"
    :value="activeKey"
    :mode="mode"
    :collapsed="collapsed"
    :collapsed-width="collapsedWidth"
    :icon-size="iconSize"
    :collapsed-icon-size="collapsedIconSize"
    :inverted="inverted"
    :theme-overrides="themeOverrides"
    :dropdown-props="dropdownProps"
    :indent="indent"
    :root-indent="rootIndent"
    :node-props="getNodeProps"
    @update:value="handleMenuClick"
    @update:expanded-keys="onExpandedKeysChange"
  />
</template>

<script
  setup
  lang="ts"
  generic="Options extends MenuOption[] | undefined = undefined"
>
  import {
    ref,
    computed,
    watch,
    nextTick,
    type HTMLAttributes,
    type Ref,
  } from 'vue'
  import { type MenuOption, type MenuInst } from 'naive-ui'
  import { createMenuOptions, type MenuAdapterConfig } from '../_shared/public'
  import type { MenuEmits, MenuProps, MenuKey, MenuSelectionKey } from './types'

  defineOptions({ name: 'C_Menu' })

  const props = withDefaults(defineProps<MenuProps<Options>>(), {
    keyField: 'key',
    childrenField: 'children',
    disabledField: 'disabled',
    mode: 'vertical',
    collapsed: false,
    collapsedWidth: 64,
    collapsedIconSize: 22,
    inverted: false,
    indent: 24,
    rootIndent: 16,
    dropdownProps: () => ({
      placement: 'right-start' as const,
      trigger: 'hover' as const,
      arrowStyle: { color: 'var(--n-color)' },
    }),
    defaultExpandedKeys: () => [],
  })

  const emit = defineEmits<MenuEmits<Options>>()

  const menuRef: Ref<MenuInst | null> = ref<MenuInst | null>(null)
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

  // 跟随 NMenu 的原生字段映射，预取和展开使用同一套节点身份。
  function menuKey(item: MenuOption) {
    const key = item[props.keyField] ?? item.name
    return typeof key === 'string' || typeof key === 'number' ? key : undefined
  }

  function menuChildren(item: MenuOption): MenuOption[] | undefined {
    const children = item[props.childrenField]
    return Array.isArray(children) ? children : undefined
  }

  /** 从 MenuOption[] 中查找所有祖先 key */
  const findParentKeys = (
    items: MenuOption[],
    targetKey: MenuKey,
    parentKeys: MenuKey[] = []
  ): MenuKey[] => {
    for (const item of items) {
      const children = menuChildren(item)
      if (children?.length) {
        const key = menuKey(item)
        const currentKeys =
          key === undefined ? parentKeys : [...parentKeys, key]
        if (children.some(child => menuKey(child) === targetKey)) {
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

  // NMenu 的 nodeProps 只传入当前节点。在配置变化时收集可预取的叶子，继承祖先禁用状态。
  const intentKeys = computed(() => {
    const keys = new Set<MenuKey>()
    const collect = (options: MenuOption[]) => {
      for (const item of options) {
        if (item[props.disabledField]) continue
        const children = menuChildren(item)
        if (children?.length) collect(children)
        else {
          const key = menuKey(item)
          if (key !== undefined) keys.add(key)
        }
      }
    }
    collect(mergedOptions.value)
    return keys
  })

  const getNodeProps = (option: MenuOption): HTMLAttributes => {
    const key = menuKey(option)
    if (key === undefined || !intentKeys.value.has(key)) return {}
    const notifyIntent = () => emit('intent', key as MenuSelectionKey<Options>)
    return { onPointerenter: notifyIntent, onFocusin: notifyIntent }
  }

  const onExpandedKeysChange = (keys: MenuKey[]) => {
    expandedKeys.value = keys
  }

  // ====== 暴露方法 ======
  const showOption = (key: MenuKey) => menuRef.value?.showOption(key)
  defineExpose({ showOption, menuRef })

  // ====== 路由跟踪 ======

  watch(
    [activeKey, mergedOptions, () => props.keyField, () => props.childrenField],
    ([newKey]) => {
      if (newKey === null || newKey === undefined) return
      const newKeys = computeExpandedKeys(newKey)
      expandedKeys.value = Array.from(
        new Set([...expandedKeys.value, ...newKeys])
      )
      nextTick(() => menuRef.value?.showOption(newKey))
    },
    { immediate: true }
  )
</script>
