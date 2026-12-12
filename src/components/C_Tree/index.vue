<template>
  <div
    class="c-tree"
    :class="[
      `c-tree--${density.density}`,
      { 'c-tree--virtual': treeBindings.virtualScroll },
    ]"
    :style="themeStyle"
    :aria-busy="search.loading.value || search.loadingKeys.value.size > 0"
  >
    <div
      v-if="showToolbar"
      class="c-tree-toolbar"
    >
      <div class="toolbar-left">
        <ElInput
          v-if="searchable"
          v-model="currentSearchPattern"
          :size="controlSize"
          :placeholder="searchPlaceholder ?? t('common.search')"
          :aria-label="t('tree.search')"
          clearable
          class="search-input"
          :disabled="Boolean(searchSource && (disabled ?? treeProps?.disabled))"
          @keydown="handleSearchKeydown"
        >
          <template #prefix
            ><C_Icon
              v-bind="treePresetIcon('mdi:magnify')"
              :size="16"
          /></template>
        </ElInput>
      </div>
      <div class="toolbar-right">
        <slot name="toolbar-actions">
          <ElButton
            v-if="addable"
            type="primary"
            :size="controlSize"
            @click="handleAdd()"
          >
            <template #icon
              ><C_Icon
                v-bind="treePresetIcon('mdi:plus')"
                :size="16"
            /></template>
            {{ addText ?? t('common.add') }}
          </ElButton>
          <ElButton
            :size="controlSize"
            :disabled="!data.length"
            :aria-pressed="isAllExpanded"
            @click="toggleExpandAll"
          >
            <template #icon
              ><C_Icon
                v-bind="treePresetIcon('mdi:file-tree')"
                :size="16"
            /></template>
            {{ isAllExpanded ? t('tree.collapseAll') : t('tree.expandAll') }}
          </ElButton>
          <ElButton
            v-if="refreshable"
            :size="controlSize"
            @click="handleRefresh"
          >
            <template #icon
              ><C_Icon
                v-bind="treePresetIcon('mdi:refresh')"
                :size="16"
            /></template>
            {{ t('common.refresh') }}
          </ElButton>
        </slot>
      </div>
    </div>
    <div
      v-if="
        searchSource &&
        currentSearchPattern.trim() &&
        !(disabled ?? treeProps?.disabled)
      "
      class="c-tree-search-status"
      role="status"
      aria-live="polite"
    >
      <span v-if="search.loading.value">{{ t('tree.searchLoading') }}</span>
      <template v-else-if="search.error.value">
        <span>{{ t('tree.searchFailed') }}</span>
        <ElButton
          text
          size="small"
          @click="search.run"
          >{{ t('common.retry') }}</ElButton
        >
      </template>
      <span v-else-if="!search.ready.value">{{
        t('options.minChars', { count: search.minChars.value })
      }}</span>
      <template v-else>
        <span v-if="!search.matches.value.length">{{
          t('tree.searchEmpty')
        }}</span>
        <span v-else-if="search.matchIndex.value < 0">{{
          t('tree.searchCount', { total: search.matches.value.length })
        }}</span>
        <span v-else>{{
          t('tree.searchResults', {
            current: search.matchIndex.value + 1,
            total: search.matches.value.length,
          })
        }}</span>
        <div class="c-tree-search-navigation">
          <ElButton
            text
            size="small"
            :disabled="!search.matches.value.length"
            :aria-label="t('tree.searchPrevious')"
            @click="search.previousMatch"
            >{{ t('tree.searchPrevious') }}</ElButton
          >
          <ElButton
            text
            size="small"
            :disabled="!search.matches.value.length"
            :aria-label="t('tree.searchNext')"
            @click="search.nextMatch"
            >{{ t('tree.searchNext') }}</ElButton
          >
        </div>
      </template>
    </div>
    <div class="c-tree-container">
      <TreeSurface
        ref="treeRef"
        v-bind="treeBindings"
        class="tree-instance"
      >
        <template
          v-if="$slots.empty"
          #empty
          ><slot name="empty"
        /></template>
      </TreeSurface>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends object = TreeNodeData">
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { useComponentLocale } from '../../component-config'
  import { computed } from 'vue'
  import { ElInput, ElButton } from 'element-plus'
  import TreeSurface from './TreeSurface.vue'
  import C_Icon from '../C_Icon/index.vue'
  import { treePresetIcon } from './presetIcons'
  import { useTreeOperations } from './composables/useTreeOperations'
  import type { TreeProps, TreeEmits, TreeSlots, TreeNodeData } from './types'

  defineOptions({ name: 'C_Tree' })
  const { t } = useComponentLocale()
  const props = withDefaults(defineProps<TreeProps<T>>(), {
    mode: 'custom',
    draggable: undefined,
    showLine: undefined,
    defaultExpandAll: undefined,
    searchable: true,
    showToolbar: true,
    addable: true,
    refreshable: true,
    checkable: undefined,
    multiple: undefined,
    cascade: undefined,
    selectable: undefined,
    disabled: undefined,
    virtualScroll: undefined,
    accordion: undefined,
    expandOnClick: undefined,
  })
  const emit = defineEmits<TreeEmits<T>>()
  const slots = defineSlots<TreeSlots<T>>()
  const componentTheme = useComponentTheme()
  const themeStyle = computed(() => ({
    ...componentTheme.value,
    '--c-tree-border': 'var(--c-theme-border)',
    '--c-tree-surface': 'var(--c-theme-bg-muted)',
    '--c-tree-radius': 'var(--c-theme-radius)',
    '--c-tree-text-secondary': 'var(--c-theme-text-2)',
  }))
  const {
    currentSearchPattern,
    search,
    isAllExpanded,
    treeBindings,
    treeRef,
    density,
    toggleExpandAll,
    handleAdd,
    handleRefresh,
    expose,
  } = useTreeOperations(props, emit, slots)
  const controlSize = computed(() =>
    density.value.size === 'medium' ? 'default' : density.value.size
  )
  const handleSearchKeydown = (event: Event) => {
    if (!(event instanceof KeyboardEvent)) return
    if (!props.searchSource || event.key !== 'Enter' || event.isComposing)
      return
    event.preventDefault()
    void (event.shiftKey ? search.previousMatch() : search.nextMatch())
  }
  defineExpose(expose)
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
