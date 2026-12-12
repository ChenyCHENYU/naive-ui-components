<template>
  <div
    class="c-data-picker"
    :style="componentTheme"
  >
    <component
      :is="renderTrigger"
      v-if="props.showTrigger !== false && (!popover || fullModal)"
    />
    <span
      v-if="labels.status.value === 'error'"
      class="c-data-picker__label-error"
      role="status"
      >{{ t('picker.labelFailed') }}
      <NButton
        text
        size="tiny"
        @click="labels.reload"
      >
        <template #icon
          ><span
            class="i-mdi:refresh w-4 h-4"
            aria-hidden="true"
        /></template>
        {{ t('common.retry') }}
      </NButton></span
    >
    <component
      v-if="!inline || opened"
      :is="surfaceComponent"
      v-bind="surfaceProps"
    >
      <template
        v-if="popover && !fullModal"
        #trigger
        ><component :is="renderTrigger"
      /></template>
      <PickerPanel
        v-if="opened"
        ref="panelRef"
        :state="state"
        :options="props"
        :density-value="resolvedDensity"
        :inline="inline || (popover && !fullModal)"
        :popup="popover && !fullModal"
        :hide-search="popover && !fullModal && !$slots.trigger"
        :panel-id="panelId"
        @confirm="commit"
        @dismiss="dismiss"
        @keydown="panelKeydown"
      >
        <template
          v-if="$slots.query"
          #query="context"
          ><slot
            name="query"
            v-bind="context"
        /></template>
        <template
          v-if="$slots.navigation"
          #navigation="context"
          ><slot
            name="navigation"
            v-bind="context"
        /></template>
        <template
          v-if="$slots.selected"
          #selected="context"
        >
          <slot
            name="selected"
            v-bind="context"
          />
        </template>
      </PickerPanel>
    </component>
  </div>
</template>
<script
  setup
  lang="ts"
  generic="
    T extends object,
    TFilters extends object = Record<string, unknown>,
    M extends boolean = boolean,
    V extends DataPickerValue = DataPickerValue
  "
>
  import {
    computed,
    h,
    nextTick,
    onDeactivated,
    onScopeDispose,
    shallowRef,
    useId,
    watch,
    type Component,
  } from 'vue'
  import { NButton, NCard, NInput, NModal, NPopover, NTag } from 'naive-ui'
  import type { TableInstance } from '../C_Table/types'
  import { resolveComponentDensity } from '../../core/density'
  import { useFormGlobalConfig } from '../C_Form/composables/useFormConfig'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import type {
    DataPickerProps,
    DataPickerEmits,
    DataPickerSelectionContext,
    DataPickerValue,
  } from './types'
  import { useDataPicker } from './data'
  import PickerPanel from './PickerPanel.vue'
  defineOptions({ name: 'C_DataPicker' })
  const props = withDefaults(
    defineProps<DataPickerProps<T, TFilters, M, V>>(),
    {
      pageSize: 20,
      showTrigger: true,
      showActions: true,
    }
  )
  const emit = defineEmits<DataPickerEmits<T, M, V>>()
  // 内核按 multiple 生成值，并在来源边界校验编码；公开事件保留这两个类型。
  const emitToHost = emit as <E extends keyof DataPickerEmits<T>>(
    event: E,
    ...args: DataPickerEmits<T>[E]
  ) => void
  const slots = defineSlots<{
    selected?(props: DataPickerSelectionContext<T>): unknown
    trigger?(props: {
      open: () => void
      disabled: boolean
      opened: boolean
      display: string
    }): unknown
    query?(props: {
      initialValues: TFilters | undefined
      submit: (filters: TFilters) => void
      loading: boolean
    }): unknown
    navigation?(props: {
      filters: Readonly<TFilters> | undefined
      submit: (filters: TFilters) => void
      loading: boolean
    }): unknown
  }>()
  const tableRef = shallowRef<TableInstance<T> | null>(null)
  const panelRef = shallowRef<{
    focus: () => void
    navigate: (direction: 1 | -1, origin: HTMLElement) => void
  } | null>(null)
  const triggerRoot = shallowRef<HTMLElement | null>(null)
  const panelId = useId()
  const inline = computed(() => props.presentation === 'inline')
  const popover = computed(() => props.presentation === 'popover')
  const blocked = computed(() => props.disabled || props.readonly)
  const fullModal = shallowRef(false)
  const surfaceComponent = computed<Component>(() =>
    popover.value && !fullModal.value ? NPopover : inline.value ? NCard : NModal
  )
  const globalFormConfig = useFormGlobalConfig()
  const componentTheme = useComponentTheme()
  const inheritedDensity = useComponentDensity(() => props.density)
  const resolvedDensity = computed(
    () => inheritedDensity.value ?? globalFormConfig.density ?? 'compact'
  )
  const density = computed(() => resolveComponentDensity(resolvedDensity.value))
  const { t } = useComponentLocale(() => props.locale)
  const state = useDataPicker(
    props,
    emitToHost,
    tableRef,
    () => resolvedDensity.value,
    () => popover.value && !fullModal.value
  )
  const { opened, close, confirm, clear, searchDraft, query, labels, display } =
    state
  let opening: { trigger: HTMLElement | null; pending: boolean } | undefined
  let suppressFocusOpen = false
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  watch(opened, active => {
    if (active) return
    clearTimeout(searchTimer)
    searchTimer = undefined
    fullModal.value = false
  })
  onScopeDispose(() => {
    opening = undefined
    clearTimeout(searchTimer)
  })
  onDeactivated(() => (opening = undefined))
  function open(event?: Event) {
    if (opened.value || blocked.value) return
    const trigger = event?.currentTarget ?? globalThis.document?.activeElement
    const owner = {
      trigger:
        typeof HTMLElement !== 'undefined' && trigger instanceof HTMLElement
          ? trigger
          : null,
      pending: state.isPublishingSelection(),
    }
    opening = owner
    const begin = () => {
      if (opening !== owner) return
      owner.pending = false
      fullModal.value = false
      state.open()
      if (opened.value && inline.value)
        void nextTick(() => {
          if (opening === owner && opened.value) panelRef.value?.focus()
        })
    }
    // 确认回调重开时，等本次 v-model 回写真正抵达后再创建新草稿。
    if (owner.pending) void nextTick(begin)
    else begin()
  }
  function finishSurface(restoreFocus: boolean) {
    fullModal.value = false
    const owner = opening
    if (!restoreFocus || !owner || owner.pending) {
      opening = undefined
      return
    }
    void nextTick(() => {
      if (opening !== owner) return
      opening = undefined
      const target = owner.trigger?.isConnected
        ? owner.trigger
        : triggerRoot.value?.querySelector<HTMLElement>('input, button')
      suppressFocusOpen = true
      target?.focus()
      queueMicrotask(() => {
        suppressFocusOpen = false
      })
    })
  }
  function dismiss(restoreFocus = true) {
    const cancelled = opened.value
    const owner = opening
    clearTimeout(searchTimer)
    searchTimer = undefined
    close()
    if (opening === owner) finishSurface(restoreFocus)
    if (cancelled) emit('cancel')
  }
  async function commit() {
    const owner = opening
    const accepted = await confirm()
    // 确认已关闭旧草稿；select 回调可能已打开下一轮。
    if (accepted && opening === owner) finishSurface(true)
    return accepted
  }
  function quickSearch(value: string) {
    if (blocked.value) return
    open()
    searchDraft.value = value
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      searchTimer = undefined
      if (opened.value && value.length >= state.searchOptions.value.minChars)
        query()
    }, state.searchOptions.value.debounce)
  }
  function fullOpen() {
    if (blocked.value) return
    clearTimeout(searchTimer)
    searchTimer = undefined
    open()
    if (searchDraft.value !== state.search.value) query()
    fullModal.value = true
  }
  function onQuickFocus() {
    if (suppressFocusOpen) {
      suppressFocusOpen = false
      return
    }
    open()
  }
  function onQuickKey(event: KeyboardEvent) {
    if (blocked.value || event.defaultPrevented || event.isComposing) return
    if (event.key === 'Escape') {
      if (!opened.value) return
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const origin = event.target
      event.preventDefault()
      open()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      void nextTick(() => {
        if (origin instanceof HTMLElement)
          panelRef.value?.navigate(direction, origin)
      })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      clearTimeout(searchTimer)
      searchTimer = undefined
      open()
      query()
    }
  }
  const tagLimit = computed(() => {
    const limit = props.maxTagCount
    return props.multiple &&
      limit !== undefined &&
      Number.isFinite(limit) &&
      limit >= 0
      ? Math.trunc(limit)
      : undefined
  })
  const showValueTags = computed(
    () =>
      !opened.value &&
      tagLimit.value !== undefined &&
      state.committedItems.value.length > 0
  )
  const renderQuickInput = () =>
    h(NInput, {
      key: 'input',
      value: opened.value
        ? searchDraft.value
        : showValueTags.value
          ? ''
          : display.value,
      placeholder: props.placeholder ?? t('picker.quickSearch'),
      size: density.value.size,
      disabled: props.disabled,
      readonly: props.readonly,
      inputProps: {
        'aria-label': props.title ?? t('picker.title'),
        'aria-expanded': opened.value,
        'aria-haspopup': 'dialog',
        'aria-controls': opened.value ? panelId : undefined,
      },
      'onUpdate:value': quickSearch,
      onFocus: onQuickFocus,
      onClick: () => open(),
      onKeydown: onQuickKey,
    })
  const renderOpenButton = () =>
    h(
      NButton,
      {
        key: 'open',
        class: 'c-data-picker__open',
        size: density.value.size,
        disabled: props.disabled,
        'aria-readonly': props.readonly,
        'aria-expanded': inline.value ? opened.value : undefined,
        'aria-controls': inline.value && opened.value ? panelId : undefined,
        title: display.value,
        onClick: (event: MouseEvent) =>
          inline.value && opened.value ? dismiss() : open(event),
      },
      () => [
        h(
          'span',
          {
            class: !display.value ? 'c-data-picker__placeholder' : undefined,
          },
          display.value || (props.placeholder ?? t('picker.placeholder'))
        ),
        h('span', {
          class: 'i-mdi:magnify w-4 h-4 shrink-0',
          'aria-hidden': 'true',
        }),
      ]
    )

  const renderValueTags = () => {
    const items = state.committedItems.value
    const limit = tagLimit.value ?? 0
    return h('div', { key: 'tags', class: 'c-data-picker__value-tags' }, [
      ...items.slice(0, limit).map(item =>
        h(
          NTag,
          {
            key: `${typeof item.value}:${item.value}`,
            class: 'c-data-picker__value-tag',
            size: 'small',
            closable: !blocked.value,
            title: item.label,
            onClose: (event: MouseEvent) => {
              event.preventDefault()
              event.stopPropagation()
              state.removeCommitted(item.value)
            },
          },
          () => item.label
        )
      ),
      ...(items.length > limit
        ? [
            h(
              'span',
              { class: 'c-data-picker__tag-count', title: display.value },
              `+${items.length - limit}`
            ),
          ]
        : []),
    ])
  }

  const renderTrigger = () => {
    if (slots.trigger)
      return slots.trigger({
        open,
        disabled: !!blocked.value,
        opened: opened.value,
        display: display.value,
      })
    const input = popover.value ? renderQuickInput() : renderOpenButton()
    const nodes = [input]
    if (popover.value && showValueTags.value) nodes.unshift(renderValueTags())
    if (popover.value)
      nodes.push(
        h(
          NButton,
          {
            key: 'more',
            class: 'c-data-picker__more',
            size: density.value.size,
            disabled: blocked.value,
            onClick: fullOpen,
          },
          () => t('picker.more')
        )
      )
    if (
      props.clearable &&
      props.modelValue != null &&
      (!Array.isArray(props.modelValue) || props.modelValue.length)
    )
      nodes.push(
        h(
          NButton,
          {
            key: 'clear',
            class: 'c-data-picker__clear',
            size: density.value.size,
            disabled: blocked.value,
            'aria-label': t('picker.clear'),
            onClick: clear,
          },
          () =>
            h('span', { class: 'i-mdi:close w-4 h-4', 'aria-hidden': 'true' })
        )
      )
    return h(
      'div',
      { class: 'c-data-picker__trigger', ref: triggerRoot },
      nodes
    )
  }
  function panelKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.stopPropagation()
    // 让输入法优先取消组词，同时避免外层弹窗关闭选择会话。
    if (event.isComposing) return
    event.preventDefault()
    dismiss()
  }
  const popupWidth = computed(() => {
    const width = props.popup?.width
    return width === 'trigger' ||
      (typeof width === 'number' && Number.isFinite(width) && width > 0)
      ? width
      : 640
  })
  const clickOutside = (event: MouseEvent) => {
    if (
      event.target instanceof Node &&
      triggerRoot.value?.contains(event.target)
    )
      return
    // 点到其他控件时，焦点由本次点击决定。
    dismiss(false)
  }
  const inlineTitle = computed(() =>
    props.showActions === false && props.showTrigger === false
      ? undefined
      : (props.title ?? t('picker.title'))
  )
  const surfaceProps = computed(() => {
    const title = props.title ?? t('picker.title')
    if (popover.value && !fullModal.value)
      return {
        show: opened.value,
        trigger: 'manual',
        placement: props.popup?.placement ?? 'bottom-start',
        showArrow: false,
        width: popupWidth.value,
        to: props.popup?.to,
        style: {
          ...componentTheme.value,
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: 'calc(100vh - 24px)',
          overflow: 'auto',
        },
        onClickoutside: clickOutside,
        onKeydown: panelKeydown,
      }
    if (inline.value)
      return {
        id: panelId,
        class: 'c-data-picker__inline',
        role: 'region',
        'aria-label': title,
        title: inlineTitle.value,
        size: 'small',
        style: componentTheme.value,
        onKeydown: panelKeydown,
      }
    return {
      show: opened.value,
      preset: 'card',
      class: 'c-data-picker__modal',
      title,
      'aria-label': title,
      style: {
        ...componentTheme.value,
        width: `min(${slots.selected ? 1160 : 960}px, calc(100vw - 24px))`,
      },
      'onUpdate:show': (show: boolean) => {
        if (!show) dismiss()
      },
    }
  })
  defineExpose({
    open,
    close: () => dismiss(),
    reset: state.reset,
    confirm: commit,
  })
</script>
<style scoped lang="scss">
  @use './index.scss';
</style>
