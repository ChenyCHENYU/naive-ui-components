<template>
  <div
    class="c-data-picker__panel"
    :id="popup ? panelId : undefined"
    :role="popup ? 'dialog' : undefined"
    :aria-label="options.title ?? t('picker.title')"
  >
    <div
      ref="panelContent"
      class="c-data-picker__content"
      :tabindex="inline ? -1 : undefined"
    >
      <div class="c-data-picker__layout">
        <aside
          v-if="options.navigation || $slots.navigation"
          class="c-data-picker__navigation"
        >
          <slot
            name="navigation"
            :filters="filters"
            :submit="submitFilters"
            :loading="list.loading.value"
          >
            <component
              v-if="options.navigation?.render"
              :is="renderNavigation"
            />
            <template v-else>
              <div
                v-if="options.navigation?.title"
                class="c-data-picker__navigation-title"
                >{{ options.navigation.title }}</div
              >
              <ElButton
                text
                :disabled="confirming || options.disabled || options.readonly"
                @click="navigate(undefined)"
                >{{ t('picker.allCategories') }}</ElButton
              >
              <C_Tree
                v-if="options.navigation"
                :density="densityValue"
                :data="[...options.navigation.options]"
                key-field="key"
                label-field="label"
                :selected-keys="navigationKeys"
                :addable="false"
                :refreshable="false"
                :disabled="confirming || options.disabled || options.readonly"
                @node-select="(_node, keys) => navigate(keys[0])"
              />
            </template>
          </slot>
        </aside>
        <div class="c-data-picker__main">
          <slot
            v-if="opened"
            name="query"
            :initial-values="initialValues"
            :submit="submitFilters"
            :loading="list.loading.value"
          >
            <component
              v-if="!hideSearch"
              :is="inline ? 'div' : 'form'"
              class="c-data-picker__search"
              @submit.stop.prevent="query"
            >
              <ElInput
                v-model="searchDraft"
                :size="controlSize"
                :placeholder="t('picker.searchPlaceholder')"
                :aria-label="t('picker.searchLabel')"
                @keydown.enter="searchOnEnter"
                clearable
              />
              <ElButton
                :native-type="inline ? 'button' : 'submit'"
                :size="controlSize"
                :loading="list.loading.value"
                type="primary"
                @click="inline && query()"
              >
                <template #icon
                  ><span
                    class="i-mdi:magnify w-4 h-4"
                    aria-hidden="true"
                /></template>
                {{ t('picker.search') }}
              </ElButton>
            </component>
          </slot>
          <PickerBatchPaste
            v-if="batchPaste.enabled.value"
            :state="batchPaste"
            :source="source"
            :size="controlSize"
            :confirming="confirming"
            :batch-id="`${panelId}-batch`"
          />
          <div
            v-if="list.status.value === 'error'"
            class="c-data-picker__error"
            role="alert"
          >
            {{ t('picker.loadFailed') }}
            <ElButton
              :size="controlSize"
              @click="list.reload"
            >
              <template #icon
                ><span
                  class="i-mdi:refresh w-4 h-4"
                  aria-hidden="true"
              /></template>
              {{ t('common.retry') }}
            </ElButton>
          </div>
          <C_Table
            v-else-if="opened"
            :ref="captureTable"
            :data="rows"
            :columns="columns"
            :row-key="source.rowKey"
            :loading="list.loading.value"
            :config="tableConfig"
            :row-props="keyboard.rowProps"
            @selection-change="selectPage"
          />
        </div>
        <aside
          v-if="$slots.selected"
          class="c-data-picker__selected-panel"
        >
          <slot
            name="selected"
            :items="selectedItems"
            :remove="remove"
            :move="move"
            :disabled="confirming"
          />
        </aside>
      </div>
      <div
        v-if="selectionError"
        role="alert"
        class="c-data-picker__error"
        >{{
          t(
            selectionError.kind === 'invalid'
              ? 'picker.selectionInvalid'
              : 'picker.selectionFailed'
          )
        }}</div
      >
      <div
        v-if="history.enabled.value"
        class="c-data-picker__history"
      >
        <div v-if="history.recent.value.length"
          ><span>{{ t('picker.recent') }}</span>
          <ElButton
            v-for="item in history.recent.value"
            :key="typeof item.value + ':' + item.value"
            size="small"
            :disabled="confirming"
            @click="chooseHistory(item.value)"
            >{{ item.label }}</ElButton
          >
        </div>
        <div v-if="options.history?.favorites && history.favorites.value.length"
          ><span>{{ t('picker.favorites') }}</span>
          <span
            v-for="item in history.favorites.value"
            :key="typeof item.value + ':' + item.value"
            class="c-data-picker__favorite"
          >
            <ElButton
              size="small"
              :disabled="confirming"
              @click="chooseHistory(item.value)"
              >{{ item.label }}</ElButton
            >
            <ElButton
              size="small"
              :disabled="confirming"
              :aria-label="`${t('picker.removeFavorite')} ${item.label}`"
              @click="state.removeFavorite(item.value)"
              >×</ElButton
            >
          </span>
        </div>
        <ElButton
          v-if="options.history?.favorites"
          text
          :disabled="!state.canFavorite.value"
          @click="state.favoriteSelection"
          >{{ t('picker.favorite') }}</ElButton
        >
      </div>
      <div class="c-data-picker__result-bar">
        <div
          class="c-data-picker__selection"
          aria-live="polite"
        >
          <span v-if="total !== null">{{
            t('picker.total', { count: total })
          }}</span>
          <span>{{ t('picker.selected', { count: selectedCount }) }}</span>
          <ElTag
            v-for="item in $slots.selected ? [] : selected"
            :key="`${typeof item.value}:${item.value}`"
            size="small"
            closable
            :title="item.label"
            @close="remove(item.value)"
            >{{ item.label }}</ElTag
          >
          <span v-if="!$slots.selected && selectedCount > selected.length">{{
            t('picker.moreSelected', { count: selectedCount - selected.length })
          }}</span>
        </div>
        <nav
          v-if="total !== null && total > pageSize"
          class="c-data-picker__pagination"
          :aria-label="t('picker.pagination')"
        >
          <ElPagination
            v-model:current-page="page"
            :page-size="pageSize"
            :total="total"
            :pager-count="5"
            :size="controlSize"
          />
        </nav>
      </div>
    </div>
    <div
      v-if="options.showActions !== false"
      class="c-data-picker__footer"
    >
      <div class="c-data-picker__actions">
        <ElButton
          :size="controlSize"
          @click="emit('dismiss')"
        >
          <template #icon
            ><span
              class="i-mdi:close w-4 h-4"
              aria-hidden="true"
          /></template>
          {{ t('common.cancel') }}
        </ElButton>
        <ElButton
          type="primary"
          :size="controlSize"
          :disabled="!canConfirm"
          :loading="confirming"
          @click="emit('confirm')"
        >
          <template #icon
            ><span
              class="i-mdi:check w-4 h-4"
              aria-hidden="true"
          /></template>
          {{ t('common.confirm') }}
        </ElButton>
      </div>
    </div>
  </div>
</template>
<script
  setup
  lang="ts"
  generic="T extends object, F extends object = Record<string, unknown>"
>
  import {
    computed,
    defineAsyncComponent,
    h,
    inject,
    provide,
    shallowRef,
  } from 'vue'
  import { ElButton, ElInput, ElPagination, ElTag } from 'element-plus'
  import type { TableInstance } from '../C_Table/types'
  import type { useDataPicker } from './data'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { COMPONENT_LOCALE_KEY } from '../../context'
  import {
    resolveComponentDensity,
    type ComponentDensity,
  } from '../../core/density'
  import type { DataPickerProps, DataPickerValue } from './types'
  import { getPickerRowKey } from './source'
  import { usePickerKeyboard } from './usePickerKeyboard'
  import PickerBatchPaste from './PickerBatchPaste.vue'
  const props = defineProps<{
    state: ReturnType<typeof useDataPicker<T, F>>
    options: Readonly<DataPickerProps<T, F>>
    densityValue: ComponentDensity
    inline: boolean
    popup: boolean
    hideSearch?: boolean
    panelId: string
  }>()
  const emit = defineEmits<{ confirm: []; dismiss: [] }>()
  const { t } = useComponentLocale(() => props.options.locale)
  const inheritedLocale = inject(COMPONENT_LOCALE_KEY, {})
  const scopedMessages = computed(() => ({
    ...inheritedLocale.messages,
    ...props.options.locale?.messages,
  }))
  // 只转交当前会话的语言层级；不能把普通 messages 升格为全局 t，压过后代自己的消息。
  provide(COMPONENT_LOCALE_KEY, {
    get locale() {
      return props.options.locale?.locale ?? inheritedLocale.locale
    },
    get messages() {
      return scopedMessages.value
    },
    get t() {
      return props.options.locale?.t ?? inheritedLocale.t
    },
  })
  const density = computed(() => resolveComponentDensity(props.densityValue))
  const controlSize = computed(() =>
    density.value.size === 'medium' ? 'default' : density.value.size
  )
  const {
    opened,
    page,
    pageSize,
    searchDraft,
    batchPaste,
    query,
    submitFilters,
    list,
    rows,
    total,
    selected,
    selectedItems,
    move,
    selectedCount,
    canConfirm,
    columns,
    tableConfig,
    remove,
    confirming,
    selectionError,
    history,
    chooseHistory,
    navigate,
    filters,
  } = props.state
  const immediateSelection = () =>
    props.popup && !!props.options.commitOnSelect && !props.options.multiple
  const selectedRow = props.state.isRowSelected
  const selectPage = (keys: DataPickerValue[], selectedRows: T[]) => {
    if (
      props.state.selectPage(keys, selectedRows) &&
      immediateSelection() &&
      selectedCount.value > 0
    )
      emit('confirm')
  }
  const keyboard = usePickerKeyboard({
    rows: () => rows.value,
    loading: () => list.loading.value,
    enabled: () => props.popup && opened.value,
    key: row => getPickerRowKey(props.options.source, row),
    selectable: props.state.canSelectRow,
    selected: selectedRow,
    immediate: immediateSelection,
    reveal: props.state.scrollToRow,
    choose: row => {
      if (!props.state.canSelectRow(row)) return
      if (immediateSelection() && selectedRow(row)) emit('confirm')
      else props.state.activateRow(row)
    },
  })
  const source = computed(() => props.options.source)
  const initialValues = computed(() => props.options.initialValues)
  const panelContent = shallowRef<HTMLElement | null>(null)
  const C_Table = defineAsyncComponent({
    loader: () => import('../C_Table/index.vue'),
    loadingComponent: () => h('div', { role: 'status' }, t('table.loading')),
    errorComponent: () => h('div', { role: 'alert' }, t('picker.loadFailed')),
  })
  const C_Tree = defineAsyncComponent(() => import('../C_Tree/index.vue'))
  const captureTable = (instance: unknown) => {
    // Async loading/error views also receive refs. Only the real selection API owns restoration.
    const ready =
      instance !== null &&
      typeof instance === 'object' &&
      ['clearSelection', 'selectRow', 'unselectRow'].every(
        method => typeof Reflect.get(instance, method) === 'function'
      )
    props.state.setTable(ready ? (instance as TableInstance<T>) : null)
  }
  function searchOnEnter(event: Event | KeyboardEvent) {
    if (!(event instanceof KeyboardEvent) || !props.inline || event.isComposing)
      return
    event.preventDefault()
    event.stopPropagation()
    query()
  }
  const renderNavigation = () =>
    props.options.navigation?.render?.({
      value: navigationKeys.value[0],
      select: navigate,
      disabled:
        confirming.value ||
        !!props.options.disabled ||
        !!props.options.readonly,
      density: props.densityValue,
    })
  const navigationKeys = computed(() => {
    const field = props.options.navigation?.field
    const value =
      field && filters.value ? Reflect.get(filters.value, field) : undefined
    return typeof value === 'string' || typeof value === 'number' ? [value] : []
  })
  defineExpose({
    navigate: (direction: 1 | -1, origin: HTMLElement) => {
      if (keyboard.navigate(direction, origin) === false)
        panelContent.value?.focus()
    },
    focus: () => {
      const first = panelContent.value?.querySelector<HTMLInputElement>(
        'input:not([type="hidden"])'
      )
      ;(first ?? panelContent.value)?.focus()
    },
  })
</script>

<style scoped lang="scss">
  @use './panel.scss';
</style>
