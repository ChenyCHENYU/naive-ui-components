import { useComponentColorMode } from '../../../composables/useComponentTheme'
import {
  ref,
  computed,
  watch,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  nextTick,
  toValue,
  type MaybeRefOrGetter,
} from 'vue'
import type {
  GlobalSearchCommandItem,
  GlobalSearchOptions,
  HistoryItem,
  SearchMenuItem,
} from '../types'
import { useCommandSearch } from './useCommandSearch'
import {
  createMenuSearchIndex,
  formatSearchMenuPath,
  searchMenuIndex,
} from './searchIndex'

type StoredHistoryItem = (
  { menuKey: string; query?: never } | { menuKey: null; query: string }
) & {
  timestamp: number
}

/** 兼容旧版纯文本记录和旧版菜单快照，仅保留可重新验证的键。 */
function decodeHistoryItem(item: unknown): StoredHistoryItem[] {
  const record = typeof item === 'string' ? { query: item } : item
  if (!record || typeof record !== 'object') return []
  const { query, menuKey, menuItem, timestamp } = record as Record<
    string,
    unknown
  >
  const key =
    typeof menuKey === 'string'
      ? menuKey
      : (menuItem as { key?: unknown } | null)?.key
  const time = Number.isFinite(timestamp) ? (timestamp as number) : 0
  if (typeof key === 'string') return [{ menuKey: key, timestamp: time }]
  if (typeof query !== 'string' || !query.trim()) return []
  return [{ query: query.slice(0, 200), menuKey: null, timestamp: time }]
}

/**
 * 全局搜索逻辑 — 管理菜单搜索、历史记录、键盘导航
 *
 * 已解耦：不依赖任何项目级 store / router，
 * 所有外部数据通过 options 注入。
 */
export function useGlobalSearch(
  options: MaybeRefOrGetter<GlobalSearchOptions>,
  onCommandSelect?: (source: string, item: GlobalSearchCommandItem) => void
) {
  const getOptions = () => toValue(options)
  const getMenuItems = () => getOptions().menuItems()
  const storageKey = computed(
    () => getOptions().storageKey ?? 'robot-search-history'
  )
  const historyLimit = computed(() =>
    Math.min(100, Math.max(0, Math.trunc(getOptions().maxHistory ?? 10)))
  )
  const displayHistoryLimit = computed(() =>
    Math.min(
      historyLimit.value,
      Math.max(0, Math.trunc(getOptions().maxDisplayHistory ?? 5))
    )
  )

  // ==================== 响应式状态 ====================
  const showDialog = ref(false)
  const searchValue = ref('')
  const selectedIndex = ref(0)
  const searchInputRef = ref<HTMLInputElement>()
  const searchHistory = ref<StoredHistoryItem[]>([])
  const isComposing = ref(false)

  // ==================== 计算属性 ====================
  const colorMode = useComponentColorMode(() => {
    const explicit = getOptions().isDark?.()
    return explicit === undefined ? undefined : explicit ? 'dark' : 'light'
  })
  const isDark = computed(() => colorMode.value === 'dark')
  const menuIndex = computed(() => createMenuSearchIndex(getMenuItems()))

  const filteredMenuItems = computed(() => {
    if (!searchValue.value.trim()) return []
    const index = menuIndex.value
    const { search, matchMode } = getOptions()
    if (!search) return searchMenuIndex(index, searchValue.value, matchMode)
    // 自定义排序/模糊算法只负责匹配，不能把旧权限范围外的菜单重新带入结果。
    const seen = new Set<string>()
    return search(
      searchValue.value,
      index.entries.map(entry => entry.item)
    ).flatMap(item => {
      const current = index.byKey.get(item.key)
      if (!current || seen.has(item.key)) return []
      seen.add(item.key)
      return [current]
    })
  })

  const visibleHistory = computed(() => {
    const result: { item: HistoryItem; sourceIndex: number }[] = []
    for (const [sourceIndex, record] of searchHistory.value.entries()) {
      if (result.length >= displayHistoryLimit.value) break
      const { menuKey, query, timestamp } = record
      const menuItem =
        menuKey === null ? null : menuIndex.value.byKey.get(menuKey)
      const label = menuItem?.label ?? query
      if (menuItem === undefined || label === undefined) continue
      result.push({
        item: { query: label, menuItem, timestamp },
        sourceIndex,
      })
    }
    return result
  })
  const displayHistory = computed(() =>
    visibleHistory.value.map(({ item }) => item)
  )
  const commands = useCommandSearch(
    () => getOptions().commands,
    () => (showDialog.value && !isComposing.value ? searchValue.value : '')
  )
  const commandGroups = computed(() => {
    let start = filteredMenuItems.value.length
    return commands.groups.value.map(group => {
      const indexed = { ...group, start }
      start += group.items.length
      return indexed
    })
  })
  const commandEntries = computed(() =>
    commandGroups.value.flatMap(group =>
      group.items.map(item => ({ source: group.key, item }))
    )
  )
  const resultCount = computed(
    () => filteredMenuItems.value.length + commandEntries.value.length
  )
  const hasResults = computed(() => resultCount.value > 0)
  const hasContent = computed(
    () => Boolean(searchValue.value.trim()) || displayHistory.value.length > 0
  )
  const activeItemCount = computed(() =>
    searchValue.value.trim() ? resultCount.value : displayHistory.value.length
  )

  // ==================== 工具函数 ====================
  const getItemClasses = (index: number, isHistory: boolean) => [
    'robot-result-item',
    isHistory && 'robot-history-item',
    { 'robot-result-item-selected': selectedIndex.value === index },
  ]

  const highlightMatch = (
    text: string,
    search: string
  ): Array<{ text: string; matched: boolean }> => {
    if (!search) return [{ text, matched: false }]
    const terms =
      getOptions().matchMode === 'tokens'
        ? search
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .sort((a, b) => b.length - a.length)
        : [search]
    if (!terms.length) return [{ text, matched: false }]
    const regex = new RegExp(
      `(${terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
      'gi'
    )
    return text
      .split(regex)
      .filter(Boolean)
      .map(part => ({
        text: part,
        matched: terms.some(
          term => part.toLocaleLowerCase() === term.toLocaleLowerCase()
        ),
      }))
  }

  const formatMenuPath = (key: string): string =>
    menuIndex.value.paths.get(key) ?? formatSearchMenuPath(key)

  // ==================== 搜索历史管理 ====================
  const persistHistory = () => {
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(
        storageKey.value,
        JSON.stringify(searchHistory.value)
      )
    } catch {
      // Storage can be unavailable or full; search remains usable in memory.
    }
  }

  const addToHistory = (menuItem: SearchMenuItem) => {
    if (!menuItem.label.trim()) return
    const filtered = searchHistory.value.filter(
      item => item.menuKey !== menuItem.key
    )
    searchHistory.value = [
      { menuKey: menuItem.key, timestamp: Date.now() },
      ...filtered,
    ].slice(0, historyLimit.value)
    persistHistory()
  }

  const loadHistory = () => {
    searchHistory.value = []
    if (typeof localStorage === 'undefined') return
    try {
      const saved = localStorage.getItem(storageKey.value)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (!Array.isArray(parsed)) return
        searchHistory.value = parsed
          .flatMap(decodeHistoryItem)
          .slice(0, historyLimit.value)
      }
    } catch {
      searchHistory.value = []
    }
  }

  const clearHistory = () => {
    searchHistory.value = []
    if (typeof localStorage === 'undefined') return
    try {
      localStorage.removeItem(storageKey.value)
    } catch {
      // Keep the in-memory state cleared when storage is unavailable.
    }
  }

  const removeHistoryItem = (index: number) => {
    const entry = visibleHistory.value[index]
    if (!entry) return
    searchHistory.value.splice(entry.sourceIndex, 1)
    persistHistory()
    selectedIndex.value = Math.max(
      0,
      Math.min(selectedIndex.value, displayHistory.value.length - 1)
    )
  }

  // ==================== 对话框控制 ====================
  let opener: HTMLElement | null = null
  let focusVersion = 0
  let active = false
  const openDialog = async () => {
    if (!active) return
    if (
      !showDialog.value &&
      typeof document !== 'undefined' &&
      typeof HTMLElement !== 'undefined'
    )
      opener =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
    const version = ++focusVersion
    showDialog.value = true
    searchValue.value = ''
    selectedIndex.value = 0
    isComposing.value = false
    await nextTick()
    if (active && version === focusVersion && showDialog.value)
      searchInputRef.value?.focus()
  }

  const closeDialog = () => {
    const wasOpen = showDialog.value
    const previous = opener
    opener = null
    const version = ++focusVersion
    showDialog.value = false
    searchValue.value = ''
    selectedIndex.value = 0
    isComposing.value = false
    if (wasOpen)
      void nextTick(() => {
        if (active && version === focusVersion && previous?.isConnected)
          previous.focus({ preventScroll: true })
      })
  }

  // ==================== 选择项目 ====================
  const selectHistoryItem = (historyItem: HistoryItem) => {
    if (historyItem.menuItem) {
      const menuItem = menuIndex.value.byKey.get(historyItem.menuItem.key)
      if (!menuItem) return
      getOptions().onSelect?.(menuItem.key, !!menuItem.children?.length)
      closeDialog()
    } else {
      searchValue.value = historyItem.query
      selectedIndex.value = 0
    }
  }

  const selectItem = (item: SearchMenuItem) => {
    const menuItem = menuIndex.value.byKey.get(item.key)
    if (!menuItem) return
    addToHistory(menuItem)
    getOptions().onSelect?.(menuItem.key, !!menuItem.children?.length)
    closeDialog()
  }

  const selectCommand = (source: string, item: GlobalSearchCommandItem) => {
    // The rendered item must still belong to the current query and scope.
    if (
      !showDialog.value ||
      !commandEntries.value.some(
        entry => entry.source === source && entry.item === item
      )
    )
      return
    const callback = getOptions().commands?.onSelect
    closeDialog()
    callback?.(source, item)
    onCommandSelect?.(source, item)
  }

  // ==================== 键盘导航 ====================
  const ignoresNavigation = (event?: KeyboardEvent) =>
    isComposing.value ||
    Boolean(
      event &&
      (event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey)
    )

  const handleEnter = (event?: KeyboardEvent) => {
    if (ignoresNavigation(event)) return
    selectedIndex.value = Math.max(
      0,
      Math.min(selectedIndex.value, activeItemCount.value - 1)
    )
    const isHistoryMode =
      !searchValue.value.trim() && displayHistory.value.length > 0
    if (isHistoryMode) {
      const historyItem = displayHistory.value[selectedIndex.value]
      if (historyItem) {
        event?.preventDefault()
        selectHistoryItem(historyItem)
      }
      return
    }
    const menuItem = filteredMenuItems.value[selectedIndex.value]
    if (menuItem) {
      event?.preventDefault()
      selectItem(menuItem)
      return
    }
    const command =
      commandEntries.value[selectedIndex.value - filteredMenuItems.value.length]
    if (command) {
      event?.preventDefault()
      selectCommand(command.source, command.item)
    }
  }

  const focusNext = (event?: KeyboardEvent) => {
    if (ignoresNavigation(event)) return
    event?.preventDefault()
    selectedIndex.value = Math.max(
      0,
      Math.min(selectedIndex.value + 1, activeItemCount.value - 1)
    )
  }

  const focusPrev = (event?: KeyboardEvent) => {
    if (ignoresNavigation(event)) return
    event?.preventDefault()
    selectedIndex.value = Math.max(
      0,
      Math.min(selectedIndex.value - 1, activeItemCount.value - 1)
    )
  }

  const containDialogFocus = (event: KeyboardEvent) => {
    const dialog = searchInputRef.value?.closest('[role="dialog"]')
    if (!dialog) return
    const targets = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]'
      )
    ).filter(
      element =>
        element.tabIndex >= 0 &&
        !element.matches(':disabled') &&
        !element.closest('[hidden], [inert]')
    )
    const first = targets[0]
    const last = targets[targets.length - 1]
    const boundary = event.shiftKey ? first : last
    if (!boundary || document.activeElement !== boundary) return
    event.preventDefault()
    ;(event.shiftKey ? last : first)?.focus()
  }

  const handleDialogKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Tab' && !event.defaultPrevented && !event.isComposing) {
      containDialogFocus(event)
      return
    }
    if (event.key !== 'Escape' || ignoresNavigation(event)) return
    event.preventDefault()
    closeDialog()
  }
  const handleInputKeydown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') focusNext(event)
    else if (event.key === 'ArrowUp') focusPrev(event)
    else if (event.key === 'Enter') handleEnter(event)
    else handleDialogKeydown(event)
  }

  // ==================== 监听器和生命周期 ====================
  watch(searchValue, () => {
    selectedIndex.value = 0
  })
  watch(activeItemCount, count => {
    selectedIndex.value = Math.max(0, Math.min(selectedIndex.value, count - 1))
  })
  watch(storageKey, loadHistory)

  const handleKeydown = (e: KeyboardEvent) => {
    if (
      !active ||
      e.defaultPrevented ||
      e.isComposing ||
      e.keyCode === 229 ||
      isComposing.value
    )
      return
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault()
      void openDialog()
    }
  }

  const activate = () => {
    if (active) return
    active = true
    document.addEventListener('keydown', handleKeydown)
  }
  const deactivate = () => {
    if (!active) return
    active = false
    document.removeEventListener('keydown', handleKeydown)
    closeDialog()
  }
  onMounted(() => {
    loadHistory()
    activate()
  })
  onActivated(activate)
  onDeactivated(deactivate)
  onUnmounted(deactivate)

  return {
    showDialog,
    searchValue,
    selectedIndex,
    searchInputRef,
    isDark,
    filteredMenuItems,
    commandGroups,
    commandEnabled: commands.enabled,
    commandLoading: commands.loading,
    commandFailed: commands.failed,
    retryCommands: commands.retry,
    selectCommand,
    resultCount,
    displayHistory,
    hasResults,
    hasContent,
    getItemClasses,
    highlightMatch,
    formatMenuPath,
    clearHistory,
    removeHistoryItem,
    openDialog,
    closeDialog,
    selectHistoryItem,
    selectItem,
    handleEnter,
    focusNext,
    focusPrev,
    handleInputKeydown,
    handleDialogKeydown,
    handleCompositionStart: () => {
      isComposing.value = true
    },
    handleCompositionEnd: () => {
      isComposing.value = false
    },
  }
}
