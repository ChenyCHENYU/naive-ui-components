<template>
  <div
    class="c-auto-complete"
    :class="status ? `c-auto-complete--${status}` : undefined"
    :style="componentTheme"
    @keydown.esc.capture="remote.close"
  >
    <ElAutocomplete
      ref="input"
      v-bind="nativeAttributes"
      :model-value="text"
      :fetch-suggestions="fetchSuggestions"
      :debounce="0"
      highlight-first-item
      :disabled="blocked"
      :clearable="clearable"
      :placeholder="placeholder"
      :size="resolvedSize"
      @update:model-value="update"
      @select="selectRow"
      @focus="focus"
      @blur="blur"
      @clear="remote.close"
    >
      <template
        v-for="(_, name) in forwardedSlots"
        #[name]="slotProps"
      >
        <slot
          :name="name"
          v-bind="slotProps ?? {}"
        />
      </template>
      <template #default="{ item }">
        <slot
          name="default"
          :item="item.row"
        >
          <RenderSuggestion :entry="item" />
        </slot>
      </template>
      <template
        v-if="disabledEntries.length || $slots.footer"
        #footer
      >
        <div
          v-for="entry in disabledEntries"
          :key="entry.key"
          class="c-auto-complete__disabled"
          aria-disabled="true"
        >
          <RenderSuggestion :entry="entry" />
        </div>
        <slot name="footer" />
      </template>
      <template
        v-if="source || loading || $slots.suffix"
        #suffix
      >
        <slot name="suffix" />
        <span
          v-if="loading"
          role="status"
          >{{ t('common.loading') }}</span
        >
        <OptionStatus
          :style="componentTheme"
          v-if="source"
          compact
          :active="remote.active.value"
          :loading="remote.loading.value"
          :error="remote.error.value"
          :has-more="remote.hasMore.value"
          :locale="locale"
          @retry="remote.retry"
          @more="remote.loadMore"
        />
      </template>
    </ElAutocomplete>
    <div
      v-if="
        focused && mayShow && !suggestions.length && (source || $slots.empty)
      "
      class="c-auto-complete__empty"
    >
      <slot name="empty">
        <OptionStatus
          :style="componentTheme"
          :active="remote.active.value"
          :loading="remote.loading.value"
          :error="remote.error.value"
          :has-more="false"
          :incomplete="
            remote.search.value.trim().length < remote.minChars.value
          "
          :min-chars="remote.minChars.value"
          empty
          :locale="locale"
          @retry="remote.retry"
        />
      </slot>
    </div>
  </div>
</template>

<script
  setup
  lang="ts"
  generic="
    R extends object = never,
    F extends object = Record<string, unknown>,
    S extends string | AutoCompleteOptionItem = Extract<
      R,
      AutoCompleteOptionItem
    >
  "
>
  import {
    computed,
    ref,
    toRaw,
    useAttrs,
    useSlots,
    useTemplateRef,
    watch,
  } from 'vue'
  import { ElAutocomplete, type AutocompleteInstance } from 'element-plus'
  import { useRemoteOptions } from '../../composables/useRemoteOptions'
  import { resolveComponentDensity } from '../../core/density'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import OptionStatus from '../../internal/OptionStatus.vue'
  import type { AutoCompleteOptionItem, AutoCompleteProps } from './types'

  defineOptions({ name: 'C_AutoComplete', inheritAttrs: false })
  // 文本建议只有 value/label；纯对象和远程建议仍把原行类型交给使用方。
  type SuggestionRow = R | (S extends string ? AutoCompleteOptionItem : S)
  type SuggestionsProps = Omit<
    AutoCompleteProps<R, F>,
    'options' | 'renderLabel'
  > & {
    options?: readonly S[]
    renderLabel?: (row: NoInfer<SuggestionRow>) => import('vue').VNodeChild
  }
  const props = withDefaults(defineProps<SuggestionsProps>(), {
    filterable: true,
  })
  const emit = defineEmits<{
    'update:modelValue': [value: string]
    select: [row: SuggestionRow]
  }>()
  const attrs = useAttrs()
  const nativeAttributes = computed<Record<string, unknown>>(() => ({
    ...props.inputProps,
    ...attrs,
  }))
  const slots = useSlots()
  const forwardedSlots = computed(() =>
    Object.fromEntries(
      Object.entries(slots).filter(
        ([name]) => !['suffix', 'empty', 'default', 'footer'].includes(name)
      )
    )
  )
  const input = useTemplateRef<AutocompleteInstance>('input')
  const text = ref(props.modelValue ?? '')
  const focused = ref(false)
  const blocked = computed(() => props.disabled || props.readonly)
  const mayShow = computed(() => !blocked.value && props.getShow?.() !== false)
  const remote = useRemoteOptions({
    source: () => props.source,
    disabled: blocked,
  })
  const componentTheme = useElementComponentTheme()
  const { t } = useComponentLocale(() => props.locale)
  const density = useComponentDensity(() => props.density)
  const resolvedSize = computed(() => {
    const size =
      props.size ??
      (density.value ? resolveComponentDensity(density.value).size : undefined)
    return size === 'medium' ? 'default' : size === 'tiny' ? 'small' : size
  })
  const localEntries = computed(() =>
    (props.options ?? []).map(option =>
      typeof option === 'string'
        ? {
            key: option,
            value: option,
            label: option,
            row: { value: option, label: option } as SuggestionRow,
            disabled: false,
          }
        : {
            key: option.value,
            value: option.value,
            label: option.label ?? option.value,
            row: option as SuggestionRow,
            disabled: Boolean(option.disabled),
          }
    )
  )
  const remoteEntries = computed(() => {
    const { source } = props
    return source
      ? remote.rows.value.map(row => {
          const value = source.value(row)
          const label = source.label(row)
          return {
            key: JSON.stringify([typeof value, value]),
            label,
            value: label,
            row,
            disabled: false,
          }
        })
      : []
  })
  const entries = computed(() => {
    if (props.source) return remoteEntries.value
    const query = text.value.toLocaleLowerCase()
    return props.filterable
      ? localEntries.value.filter(option =>
          option.label.toLocaleLowerCase().includes(query)
        )
      : localEntries.value
  })
  const suggestions = computed(() =>
    entries.value.filter(entry => !entry.disabled)
  )
  // Element 的 Autocomplete 没有禁选项协议。只把可选项交给原生导航。
  const disabledEntries = computed(() =>
    entries.value.filter(entry => entry.disabled)
  )
  type Entry = (typeof entries.value)[number]
  const RenderSuggestion = ({ entry }: { entry: Entry }) =>
    props.renderLabel ? props.renderLabel(entry.row) : entry.label
  function fetchSuggestions(
    query: string,
    callback: (results: Entry[]) => void
  ) {
    if (!mayShow.value || !focused.value) {
      callback([])
      return
    }
    if (props.source) {
      remote.setSearch(query)
      remote.open()
    }
    callback(suggestions.value)
  }
  function update(value: string | number) {
    if (blocked.value) return
    text.value = String(value)
    emit('update:modelValue', text.value)
  }
  function selectRow(selection: unknown) {
    const options = props.source ? remoteEntries.value : localEntries.value
    const entry = options.find(option => option === toRaw(selection))
    if (blocked.value || !entry || entry.disabled) return
    remote.close()
    emit('select', entry.row)
  }
  function focus() {
    focused.value = true
  }
  function blur() {
    focused.value = false
    remote.close()
  }
  watch(mayShow, show => {
    if (!show) {
      input.value?.close()
      remote.close()
    }
  })
  // 搜索由来源控制；分页与异步响应更新原生列表，输入值继续单独管理。
  watch(suggestions, () => {
    if (props.source && mayShow.value && focused.value && remote.active.value)
      void input.value?.getData(text.value)
  })
  watch(
    () => props.modelValue,
    value => {
      text.value = value ?? ''
      remote.setSearch(text.value)
    }
  )
  defineExpose({
    focus: () => input.value?.focus(),
    blur: () => input.value?.blur(),
  })
</script>

<style lang="scss">
  @use '../../styles/option-status';
  .c-auto-complete {
    min-width: 0;
    width: 100%;
    position: relative;

    > .el-autocomplete {
      width: 100%;
    }
  }
  .c-auto-complete--error {
    --c-auto-complete-border: var(--c-error, var(--c-theme-error));
  }
  .c-auto-complete--warning {
    --c-auto-complete-border: var(--c-warning, var(--c-theme-warning));
  }
  .c-auto-complete--error,
  .c-auto-complete--warning {
    --el-input-border-color: var(--c-auto-complete-border);
    --el-input-focus-border-color: var(--c-auto-complete-border);
  }
  .c-auto-complete__empty {
    position: absolute;
    inset: calc(100% + 4px) 0 auto;
    z-index: 1;
    border: 1px solid var(--c-border, var(--c-theme-border));
    border-radius: var(--c-radius, var(--c-theme-radius));
    background: var(--c-bg-surface, var(--c-theme-bg-surface));
    box-shadow: var(--c-shadow-sm, var(--c-theme-shadow-sm));
  }
  .c-auto-complete__disabled {
    color: var(--el-text-color-disabled);
  }
</style>
