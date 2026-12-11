<template>
  <div
    class="c-select-field"
    :style="componentTheme"
  >
    <component
      :is="virtualScroll ? ElSelectV2 : ElSelect"
      ref="select"
      v-bind="{ ...inputProps, ...$attrs }"
      class="c-select"
      :class="statusClass"
      :model-value="modelValue"
      :options="nativeOptions"
      :multiple="multiple"
      :collapse-tags="collapseTags"
      :max-collapse-tags="typeof maxTagCount === 'number' ? maxTagCount : 1"
      collapse-tags-tooltip
      :filterable="filterable ?? Boolean(source)"
      :remote="remoteEnabled"
      :remote-method="search"
      :debounce="source ? 0 : undefined"
      :automatic-dropdown="show === true"
      :allow-create="tag"
      :clearable="clearable"
      :empty-values="emptyValues"
      :value-on-clear="null"
      :disabled="blocked"
      :loading="loading || remote.loading.value"
      :size="resolvedSize"
      :placeholder="placeholder"
      @update:model-value="update"
      @visible-change="updateShow"
      @input="onNativeInput"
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
      <template #label="item">
        <slot
          name="label"
          v-bind="item"
          >{{ currentLabel(item.value) }}</slot
        >
      </template>
      <template
        v-if="source || $slots.action || $slots.footer"
        #footer
      >
        <OptionStatus
          :style="componentTheme"
          v-if="source"
          :active="remote.active.value"
          :loading="remote.loading.value"
          :error="remote.error.value"
          :has-more="remote.hasMore.value"
          :incomplete="
            remote.search.value.trim().length < remote.minChars.value
          "
          :min-chars="remote.minChars.value"
          :locale="locale"
          @retry="remote.retry"
          @more="remote.loadMore"
        />
        <slot name="footer" />
        <slot name="action" />
      </template>
      <template
        v-if="source || $slots.empty"
        #empty
      >
        <slot name="empty">
          <OptionStatus
            :style="componentTheme"
            :active="remote.active.value"
            :loading="false"
            :error="null"
            :has-more="false"
            :empty="
              !remote.loading.value && remote.error.value == null && !incomplete
            "
            :locale="locale"
          />
        </slot>
      </template>
    </component>
  </div>
</template>

<script
  setup
  lang="ts"
  generic="
    V extends SelectValue = SelectValue,
    M extends boolean = false,
    T extends boolean = false,
    R extends object = SelectOptionItem<V>,
    F extends object = Record<string, unknown>
  "
>
  import {
    computed,
    nextTick,
    onMounted,
    useAttrs,
    useSlots,
    useTemplateRef,
    watch,
  } from 'vue'
  import {
    ElSelect,
    ElSelectV2,
    type SelectInstance,
    type SelectV2Instance,
  } from 'element-plus'
  import { flattenOptionItems } from '../../core/options'
  import type {
    SelectModelValue,
    SelectProps,
    SelectValue,
    SelectOptionItem,
    SelectOptionNode,
    SelectSelection,
  } from './types'
  import { useRemoteOptions } from '../../composables/useRemoteOptions'
  import { resolveComponentDensity } from '../../core/density'
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import OptionStatus from '../../internal/OptionStatus.vue'

  defineOptions({ name: 'C_Select', inheritAttrs: false })
  const props = withDefaults(defineProps<SelectProps<V, M, T, R, F>>(), {
    virtualScroll: true,
    filterable: undefined,
    remote: undefined,
    show: undefined,
    fallbackOption: undefined,
  })
  const emit = defineEmits<{
    'update:modelValue': [value: SelectModelValue<V, M, T>]
    'update:show': [show: boolean]
    search: [query: string]
    select: [selection: SelectSelection<R, M>]
  }>()
  const attrs = useAttrs()
  const emptyValues = [null, undefined]
  const slots = useSlots()
  const forwardedSlots = computed(() =>
    Object.fromEntries(
      Object.entries(slots).filter(
        ([name]) => !['action', 'footer', 'empty', 'label'].includes(name)
      )
    )
  )
  const select = useTemplateRef<SelectInstance | SelectV2Instance>('select')
  const blocked = computed(() => props.disabled || props.readonly)
  const collapseTags = computed(
    () => props.multiple && props.maxTagCount !== 'responsive'
  )
  const selectedValues = computed(
    () =>
      (Array.isArray(props.modelValue)
        ? props.modelValue
        : props.modelValue == null
          ? []
          : [props.modelValue]) as V[]
  )
  const remote = useRemoteOptions({
    source: () => props.source,
    values: selectedValues,
    disabled: blocked,
  })
  const componentTheme = useElementComponentTheme()
  const remoteEnabled = computed(() => Boolean(props.source || props.remote))
  const incomplete = computed(
    () => remote.search.value.trim().length < remote.minChars.value
  )
  const statusClass = computed(() => {
    const status =
      props.status ?? (remote.error.value != null ? 'error' : undefined)
    return status ? `c-select--${status}` : undefined
  })
  const density = useComponentDensity(() => props.density)
  const resolvedSize = computed(() => {
    const size =
      props.size ??
      (density.value ? resolveComponentDensity(density.value).size : undefined)
    return size === 'medium' ? 'default' : size === 'tiny' ? 'small' : size
  })
  const resolvedOptions = computed<readonly SelectOptionNode<V>[] | undefined>(
    () =>
      props.source
        ? remote.available.value.map(row => ({
            value: props.source!.value(row),
            label: props.source!.label(row),
          }))
        : props.options
  )
  const nativeOptions = computed(() => {
    const options = resolvedOptions.value ?? []
    const leaf = (item: SelectOptionItem<V>) => ({
      value: item.value,
      label: item.label,
      disabled: item.disabled,
    })
    return options.map(item =>
      item.type === 'group' &&
      'children' in item &&
      Array.isArray(item.children)
        ? {
            label: item.label,
            // SelectV2 checks values for duplicate identities at the top level,
            // including nonselectable groups. A symbol cannot collide with a leaf.
            value: Symbol(item.label),
            options: item.children.map(leaf),
          }
        : leaf(item as SelectOptionItem<V>)
    )
  })
  const localRows = computed(() => {
    const rows = props.options ? flattenOptionItems(props.options) : []
    const index = new Map<V, SelectOptionItem<V>>()
    // 本地重复值沿用原先 find 的首项语义；远程实体身份仍由 source 单独校验。
    for (const row of rows)
      if ('value' in row && !index.has(row.value)) index.set(row.value, row)
    return index
  })
  // 原生选择器会缓存标签，业务候选变更后以当前来源与回显记录为准。
  function currentLabel(value: V) {
    const { source } = props
    const row = source ? remote.rowFor(value) : undefined
    if (source && row) return source.label(row)
    const label = localRows.value.get(value)?.label
    if (label !== undefined) return label
    const { fallbackOption } = props
    if (fallbackOption === false) return ''
    return fallbackOption?.(value)?.label ?? String(value)
  }
  function updateShow(show: boolean) {
    if (show && !blocked.value) remote.open()
    else remote.close()
    emit('update:show', show)
  }
  function search(query: string) {
    if (props.source) remote.setSearch(query)
    else {
      const handler = attrs.remoteMethod ?? attrs['remote-method']
      if (typeof handler === 'function') handler(query)
    }
    emit('search', query)
  }
  function onNativeInput(event: Event) {
    if (!remoteEnabled.value && event.target instanceof HTMLInputElement)
      emit('search', event.target.value)
  }
  function syncVisibility() {
    if (props.show && !blocked.value) {
      remote.open()
      select.value?.focus()
    } else if (props.show === false || blocked.value) {
      remote.close()
      select.value?.blur()
    }
  }
  onMounted(() => void nextTick(syncVisibility))
  watch([() => props.show, blocked], syncVisibility, { flush: 'post' })

  function update(value: unknown): void {
    if (blocked.value) return
    const candidates = Array.isArray(value)
      ? value
      : value == null
        ? []
        : [value]
    const values = candidates.filter(
      (entry): entry is V =>
        typeof entry === 'string' ||
        typeof entry === 'number' ||
        typeof entry === 'boolean'
    )
    const rows = values.flatMap(value => {
      const row = props.source
        ? remote.rowFor(value)
        : localRows.value.get(value)
      return row ? [row as R] : []
    })
    remote.retain(values)
    emit(
      'update:modelValue',
      (props.multiple ? values : (values[0] ?? null)) as SelectModelValue<
        V,
        M,
        T
      >
    )
    emit(
      'select',
      (props.multiple ? rows : (rows[0] ?? null)) as SelectSelection<R, M>
    )
  }

  defineExpose({
    focus: () => select.value?.focus(),
    blur: () => select.value?.blur(),
  })
</script>

<style lang="scss">
  @use './index.scss';
</style>
