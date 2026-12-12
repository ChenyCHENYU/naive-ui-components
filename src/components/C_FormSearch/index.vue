<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-10
 * @Description: 表单搜索组件（薄 UI 壳 — 逻辑由 composable 驱动）
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <ElCard
    class="form-search-card"
    :style="densityStyle"
    :class="[
      density && `form-search-card--${density}`,
      { 'form-search-card--borderless': !bordered },
    ]"
    shadow="never"
  >
    <ElForm
      class="form-search"
      :class="{
        'form-search--grid': gridLayout,
        'form-search--compact-grid': compactGridLayout,
      }"
      :model="formParams"
      ref="formRef"
      :size="nativeSize(resolvedSize)"
      :label-position="config?.labelPlacement || 'top'"
      :label-width="labelWidth"
      :validate-on-rule-change="false"
      @submit.prevent="searchFn"
    >
      <div
        ref="layoutRoot"
        class="form-search-layout"
        :style="layoutStyle"
      >
        <div
          class="form-search-item-box"
          :class="{
            'form-search-item-box--small':
              item.type !== 'custom' && fieldSize(item) === 'small',
          }"
          v-for="(item, index) of availableFields"
          v-show="expanded || index < foldThreshold"
          :key="item.prop || index"
          :style="fieldStyle(item)"
        >
          <ElFormItem
            class="form-item-input"
            v-if="item.type !== 'spacer'"
            :prop="item.prop"
            :rules="item.rules"
            :label="item.label"
          >
            <template v-if="mountedControls.has(item.prop || index)">
              <div
                v-if="item.type === 'input'"
                class="form-search-input-control"
                @focusout="historyNavigation.focusout"
                @keydown="
                  event =>
                    historyNavigation.keydown(
                      event,
                      item.prop,
                      Boolean(item.hisList?.length) &&
                        !isSearchFieldLocked(item)
                    )
                "
              >
                <ElInput
                  v-bind="item.attrs"
                  :clearable="item.attrs?.clearable !== false"
                  :size="nativeSize(fieldSize(item))"
                  :model-value="inputValue(item.prop) ?? ''"
                  @update:model-value="value => setFieldValue(item.prop, value)"
                  :placeholder="item.placeholder"
                  :disabled="fieldDisabled(item)"
                  :readonly="fieldReadonly(item)"
                  @focus="historyNavigation.focus(item.prop)"
                />

                <div
                  class="input-history"
                  v-if="
                    item.isFocus &&
                    item.hisList?.length &&
                    !isSearchFieldLocked(item)
                  "
                  role="group"
                  :aria-label="t('search.inputHistory')"
                >
                  <div
                    class="history-item"
                    v-for="(hisValue, hisIndex) of item.hisList"
                    :key="hisValue"
                  >
                    <button
                      class="history-text"
                      type="button"
                      @click="
                        historyNavigation.select($event, hisValue, item.prop)
                      "
                      >{{ hisValue }}</button
                    >
                    <button
                      class="delete-icon"
                      type="button"
                      :aria-label="
                        t('search.removeHistoryItem', { value: hisValue })
                      "
                      @click="
                        historyNavigation.remove($event, item.prop, hisIndex)
                      "
                    >
                      <span
                        class="i-mdi:close"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <div class="history-footer">
                    <button
                      class="clear-all"
                      type="button"
                      @click="historyNavigation.clear($event, item.prop)"
                    >
                      {{ t('search.clearHistory') }}
                    </button>
                  </div>
                </div>
              </div>

              <C_AutoComplete
                v-if="item.type === 'autocomplete'"
                v-bind="item.attrs"
                :model-value="inputValue(item.prop)"
                :source="fieldSource(item)"
                :placeholder="item.placeholder"
                :size="nativeSize(fieldSize(item))"
                :disabled="fieldDisabled(item)"
                :readonly="fieldReadonly(item)"
                @update:model-value="value => setFieldValue(item.prop, value)"
              />

              <C_Select
                v-if="item.type === 'select'"
                v-bind="item.attrs"
                :model-value="sourceValue(item.prop)"
                :source="fieldSource(item)"
                :options="selectOptions(item)"
                :placeholder="item.placeholder || t('search.selectPlaceholder')"
                :clearable="item.attrs?.clearable !== false"
                :size="fieldSize(item)"
                :loading="
                  item.optionsState?.loading === true ||
                  item.attrs?.loading === true
                "
                :disabled="fieldDisabled(item) || fieldReadonly(item)"
                :status="selectStatus(item)"
                @update:model-value="value => setFieldValue(item.prop, value)"
              >
                <template
                  v-if="item.optionsState?.error != null"
                  #action
                >
                  <div
                    role="alert"
                    class="form-search-option-error"
                  >
                    {{ t('options.failed') }}
                    <ElButton
                      v-if="item.optionsState.retry"
                      link
                      size="small"
                      @click="retryOptions(item)"
                      >{{ t('common.retry') }}</ElButton
                    >
                  </div>
                </template>
              </C_Select>

              <div
                v-if="item.type === 'treeSelect' || item.type === 'cascader'"
                class="form-search-hierarchy"
              >
                <component
                  :is="item.type === 'treeSelect' ? ElTreeSelect : ElCascader"
                  v-bind="{ ...item.attrs, ...hierarchyOptions(item) }"
                  :model-value="hierarchyValue(item.prop)"
                  :placeholder="item.placeholder"
                  :clearable="item.attrs?.clearable !== false"
                  :size="nativeSize(fieldSize(item))"
                  :disabled="fieldDisabled(item) || fieldReadonly(item)"
                  :loading="
                    item.optionsState?.loading === true ||
                    item.attrs?.loading === true
                  "
                  :class="
                    selectStatus(item) && `c-select--${selectStatus(item)}`
                  "
                  @update:model-value="
                    (value: unknown) => setFieldValue(item.prop, value)
                  "
                />
                <div
                  v-if="item.optionsState?.error != null"
                  class="form-search-option-error"
                  role="alert"
                >
                  {{ t('options.failed') }}
                  <ElButton
                    v-if="item.optionsState.retry"
                    link
                    size="small"
                    @click="retryOptions(item)"
                    >{{ t('common.retry') }}</ElButton
                  >
                </div>
              </div>

              <ElInputNumber
                v-if="item.type === 'number'"
                v-bind="item.attrs"
                :model-value="numberValue(item.prop)"
                @update:model-value="value => setFieldValue(item.prop, value)"
                :size="nativeSize(fieldSize(item))"
                :placeholder="item.placeholder"
                :controls="
                  item.attrs?.showButton === undefined
                    ? density !== 'compact'
                    : item.attrs.showButton === true
                "
                :disabled="fieldDisabled(item)"
                :readonly="fieldReadonly(item)"
              />

              <div
                v-if="item.type === 'number-range'"
                class="form-search-number-range"
              >
                <ElInputNumber
                  v-for="endpoint in [0, 1] as const"
                  :key="endpoint"
                  v-bind="item.attrs"
                  :model-value="numberRangeValue(item.prop, endpoint)"
                  @update:model-value="
                    value => setNumberRangeValue(item.prop, endpoint, value)
                  "
                  :size="nativeSize(fieldSize(item))"
                  :placeholder="item.placeholder"
                  :controls="false"
                  :disabled="fieldDisabled(item)"
                  :readonly="fieldReadonly(item)"
                  :aria-label="rangeInputLabel(item, endpoint)"
                />
              </div>

              <ElDatePicker
                v-if="
                  item.type === 'date-range' ||
                  item.type === 'date' ||
                  item.type === 'month'
                "
                v-bind="dateBinding(item)"
                :size="nativeSize(fieldSize(item))"
              />
              <ElTimePicker
                v-if="item.type === 'time'"
                v-bind="timeBinding(item)"
                :size="nativeSize(fieldSize(item))"
              />

              <slot
                v-if="item.type === 'custom'"
                :name="item.slot || item.prop"
                v-bind="fieldContext(item)"
              >
                <SearchCustomField
                  v-if="item.render"
                  :render="customRender(item)"
                  :context="fieldContext(item)"
                />
              </slot>
            </template>
          </ElFormItem>
        </div>
      </div>

      <div class="form-search-item-box form-search-actions">
        <ElFormItem
          class="form-item-input"
          :label="hasTopLabels ? ' ' : undefined"
        >
          <div
            class="form-search-action-buttons"
            :style="{
              '--c-search-actions-gap': `${density ? densityTokens.gap : 8}px`,
              '--c-search-action-size': actionSize,
            }"
          >
            <SearchFieldSettingsControl
              v-if="fieldSettings.enabled.value"
              :fields="fieldSettings.choices.value"
              :value="fieldSettings.keys.value"
              :size="nativeSize(resolvedSize)"
              :locale="config?.locale"
              @update="fieldSettings.update"
              @reset="fieldSettings.reset"
            />
            <ElPopover
              v-if="hiddenActiveCount"
              :visible="hiddenConditionsOpen"
              trigger="click"
              placement="bottom-end"
              :show-arrow="false"
            >
              <template #reference>
                <span
                  v-click-outside:[hiddenConditionsPanel]="hideHiddenConditions"
                  class="form-search-action-anchor"
                >
                  <ElButton
                    class="form-search-hidden-trigger"
                    plain
                    :size="nativeSize(resolvedSize)"
                    :aria-label="`查看隐藏条件（${hiddenActiveCount} 项）`"
                    :aria-expanded="hiddenConditionsOpen"
                    :aria-controls="
                      hiddenConditionsOpen ? hiddenConditionsId : undefined
                    "
                    @keydown.esc="closeHiddenConditions"
                    @click="hiddenConditionsOpen = !hiddenConditionsOpen"
                  >
                    <span
                      class="i-mdi:filter-variant w-4 h-4"
                      aria-hidden="true"
                    />
                    隐藏 {{ hiddenActiveCount }} 项
                  </ElButton>
                </span>
              </template>
              <div
                :id="hiddenConditionsId"
                ref="hiddenConditionsPanel"
                class="form-search-hidden-panel"
                role="region"
                aria-label="隐藏条件"
              >
                <strong>隐藏条件</strong>
                <p>隐藏只影响显示，已填写的值会保留。</p>
                <ul>
                  <li
                    v-for="field in hiddenActiveFields"
                    :key="field.prop"
                  >
                    <span>{{ field.label || '未命名条件' }}</span>
                    <small>{{
                      field.fixed
                        ? '固定'
                        : field.show === false
                          ? '隐藏'
                          : '已折叠'
                    }}</small>
                  </li>
                </ul>
              </div>
            </ElPopover>

            <ElTooltip
              content="搜索"
              trigger="hover"
            >
              <template #default>
                <ElButton
                  class="form-search-icon-button"
                  type="primary"
                  :size="nativeSize(resolvedSize)"
                  aria-label="搜索"
                  native-type="submit"
                  :loading="loading || searching"
                >
                  <span
                    class="i-mdi:search w-4 h-4"
                    aria-hidden="true"
                  />
                </ElButton>
              </template>
            </ElTooltip>

            <ElTooltip
              content="重置"
              trigger="hover"
            >
              <template #default>
                <ElButton
                  class="form-search-icon-button"
                  :size="nativeSize(resolvedSize)"
                  aria-label="重置"
                  :disabled="resetBlocked"
                  @click="resetFn"
                >
                  <span
                    class="i-mdi:refresh w-4 h-4"
                    aria-hidden="true"
                  />
                </ElButton>
              </template>
            </ElTooltip>

            <ElTooltip
              v-if="hasExpandButton"
              :content="expanded ? '收起' : '展开'"
              trigger="hover"
            >
              <template #default>
                <span class="form-search-action-anchor">
                  <ElButton
                    class="form-search-icon-button"
                    :size="nativeSize(resolvedSize)"
                    :aria-label="expanded ? '收起搜索条件' : '展开搜索条件'"
                    :aria-expanded="expanded"
                    @click="toggleFold"
                  >
                    <span
                      :class="
                        expanded
                          ? 'i-mdi:chevron-up w-4 h-4'
                          : 'i-mdi:chevron-down w-4 h-4'
                      "
                      aria-hidden="true"
                    />
                  </ElButton>
                </span>
              </template>
            </ElTooltip>
            <slot
              v-if="!actionsSlotIsField"
              name="actions"
            />
          </div>
          <span
            class="form-search-hidden-count"
            role="status"
          >
            {{ hiddenActiveCount ? `${hiddenActiveCount} 项隐藏条件生效` : '' }}
          </span>
        </ElFormItem>
      </div>
    </ElForm>
  </ElCard>
</template>

<script setup lang="ts" generic="T extends object = SearchFormParams">
  import {
    computed,
    defineAsyncComponent,
    ref,
    useId,
    useTemplateRef,
    watch,
    readonly,
    type ComputedRef,
    type CSSProperties,
    type Ref,
    type VNodeChild,
  } from 'vue'
  import { useElementComponentTheme } from '../../adapters/element-plus/theme'
  import { createFieldSourceResolver } from '../../composables/resolveFieldSource'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import { resolveComponentDensity } from '../../core/density'
  import { useFormGlobalConfig } from '../C_Form/composables/useFormConfig'
  import {
    ElCard,
    ElForm,
    ElFormItem,
    ElInput,
    ElInputNumber,
    ElButton,
    ElPopover,
    ElTooltip,
    ClickOutside as vClickOutside,
  } from 'element-plus'
  import { useSearchState } from './composables/useSearchState'
  import { useSearchHistoryNavigation } from './composables/useSearchHistoryNavigation'
  import {
    normalizeSearchFieldValue,
    normalizeSelectOptions,
    isSearchFieldLocked,
  } from './fieldValue'
  import { resolveSearchDateInput } from './dateRange'
  import {
    hierarchyFieldProps,
    nativeFieldOptions,
  } from '../../adapters/element-plus/fieldProps'
  import { bindElementTemporalField } from '../../adapters/element-plus/temporalField'
  import { resolveSingleTemporalInput } from '../../core/temporalField'
  import type {
    SelectModelValue,
    SelectOptionNode,
    SelectValue,
  } from '../C_Select/types'
  import { C_AutoComplete } from '../../internal/sourceControls'
  import { C_Select } from '../C_Select'
  import type { OptionSource, OptionValue } from '../../core/optionSource'
  import { useSearchLayout } from './composables/useSearchLayout'
  import { useSearchFieldSettings } from './composables/useSearchFieldSettings'
  import SearchCustomField, {
    type SearchControlContext,
  } from './SearchCustomField'
  import type {
    FormSearchEmits,
    FormSearchExpose,
    FormSearchRuntimeProps,
    SearchFieldType,
    SearchFormParams,
    SearchFormItem,
    SearchOptionItem,
  } from './types'

  const ElDatePicker = defineAsyncComponent(() =>
    import('element-plus/es/components/date-picker/index.mjs').then(
      module => module.ElDatePicker
    )
  )
  const ElTimePicker = defineAsyncComponent(() =>
    import('element-plus/es/components/time-picker/index.mjs').then(
      module => module.ElTimePicker
    )
  )
  const ElTreeSelect = defineAsyncComponent(() =>
    import('element-plus/es/components/tree-select/index.mjs').then(
      module => module.ElTreeSelect
    )
  )
  const ElCascader = defineAsyncComponent(() =>
    import('element-plus/es/components/cascader/index.mjs').then(
      module => module.ElCascader
    )
  )
  const SearchFieldSettingsControl = defineAsyncComponent(
    () => import('./SearchFieldSettings.vue')
  )

  defineOptions({ name: 'C_FormSearch' })

  const props = withDefaults(defineProps<FormSearchRuntimeProps<T>>(), {
    bordered: true,
    formItemList: () => [],
    formParams: () => ({}) as T,
    loading: false,
  })

  const emits = defineEmits<FormSearchEmits<T>>()
  const { t } = useComponentLocale(() => props.config?.locale)
  const globalFormConfig = useFormGlobalConfig()
  // 搜索只继承密度，不继承业务表单的布局、尺寸、禁用或提交回调。
  const density = computed(
    () => props.config?.density ?? globalFormConfig.density
  )
  const densityTokens = computed(() => resolveComponentDensity(density.value))
  const resolvedSize = computed(() => props.size ?? densityTokens.value.size)
  const componentTheme = useElementComponentTheme()
  const nativeSize = (value: 'small' | 'medium' | 'large') =>
    value === 'medium' ? 'default' : value
  const actionSize = computed(() =>
    resolvedSize.value === 'small'
      ? 'var(--el-component-size-small, 24px)'
      : resolvedSize.value === 'large'
        ? 'var(--el-component-size-large, 40px)'
        : 'var(--el-component-size, 32px)'
  )
  const densityStyle = computed<CSSProperties>(() => {
    if (density.value === undefined) return componentTheme.value
    const { gap, rowGap, padding } = densityTokens.value
    return {
      ...componentTheme.value,
      '--c-search-gap': `${gap}px`,
      '--c-search-row-gap': `${rowGap}px`,
      '--c-search-padding': `${padding}px`,
      '--c-search-field-width':
        density.value === 'compact' ? '208px' : undefined,
    }
  })

  const fieldSettings = useSearchFieldSettings(props, keys =>
    emits('update:visibleFields', keys)
  )

  const {
    formRef,
    formParams,
    appliedParams,
    hasUnappliedChanges,
    hiddenActiveFields,
    hiddenActiveCount,
    expanded,
    searching,
    resetBlocked,
    availableFields,
    foldThreshold,
    hasExpandButton,
    history,
    searchFn,
    resetFn,
    applyPreset,
    toggleFold,
    syncFields,
    syncModel,
  } = useSearchState(emits, {
    formItemList: fieldSettings.fields.value,
    formParams: props.modelValue ?? props.formParams,
    config: () => props.config,
    loading: () => props.loading,
    onApplied: params => emits('applied', params),
    historyOptions: () => ({
      storageKey: props.formSearchInputHistoryString,
      maxItems: props.config?.historyMaxItems,
    }),
  })
  const historyNavigation = useSearchHistoryNavigation(history)
  const deferredControlTypes = new Set<SearchFieldType>([
    'input',
    'select',
    'number',
    'number-range',
    'date',
    'date-range',
    'month',
    'time',
  ])
  const canDeferControl = (item: SearchFormItem<T>) =>
    deferredControlTypes.has(item.type) &&
    !item.source &&
    !item.optionsState &&
    (!item.attrs || Object.keys(item.attrs).length === 0)
  // 表单项持续注册校验。仅推迟内置控件首次挂载，按模板键和类型保留已挂载的实例。
  const mountedControls = computed(
    (previous?: ReadonlyMap<string | number, SearchFieldType>) => {
      const next = new Map<string | number, SearchFieldType>()
      const visibleCount = expanded.value ? Infinity : foldThreshold.value
      for (const [index, item] of availableFields.value.entries()) {
        const key = item.prop || index
        if (
          index < visibleCount ||
          previous?.get(key) === item.type ||
          !canDeferControl(item)
        )
          next.set(key, item.type)
      }
      return next
    }
  )
  const hiddenConditionsId = `form-search-hidden-${useId()}`
  const hiddenConditionsOpen = ref(false)
  const hiddenConditionsPanel = useTemplateRef<HTMLElement>(
    'hiddenConditionsPanel'
  )
  watch(hiddenActiveCount, count => {
    if (!count) hiddenConditionsOpen.value = false
  })
  const closeHiddenConditions = (event: KeyboardEvent) => {
    if (!hiddenConditionsOpen.value) return
    event.stopPropagation()
    hideHiddenConditions()
  }
  function hideHiddenConditions() {
    hiddenConditionsOpen.value = false
  }

  const gridLayout = computed(() => props.config?.layout === 'grid')
  const compactGridLayout = computed(
    () =>
      gridLayout.value &&
      density.value === 'compact' &&
      props.config?.labelPlacement === 'left'
  )
  const labelWidth = computed(
    () =>
      props.config?.labelWidth ??
      (gridLayout.value && props.config?.labelPlacement === 'left'
        ? 'auto'
        : undefined)
  )
  // Existing custom fields can already claim their own slot by prop or name.
  const actionsSlotIsField = computed(() =>
    props.formItemList.some(
      item => item.type === 'custom' && (item.slot || item.prop) === 'actions'
    )
  )
  const hasTopLabels = computed(
    () =>
      props.config?.labelPlacement !== 'left' &&
      availableFields.value.some(item => !!item.label)
  )
  const {
    root: layoutRoot,
    style: layoutStyle,
    fieldStyle,
  } = useSearchLayout(() => ({
    enabled: gridLayout.value,
    minWidth:
      props.config?.fieldMinWidth ?? (density.value === 'compact' ? 208 : 260),
    gap:
      compactGridLayout.value || density.value === undefined
        ? 32
        : densityTokens.value.gap,
    columns: props.config?.columns,
  }))
  const fieldOptions = (
    item: SearchFormItem<T>
  ): SearchOptionItem[] | undefined => {
    const options = nativeFieldOptions(item.type, item.attrs)
    return options ? (options as SearchOptionItem[]) : item.list
  }
  const hierarchyValue = (
    field: string
  ): string | number | Array<string | number> | null => {
    const value = (formParams.value as Record<string, unknown>)[field]
    if (Array.isArray(value))
      return value.filter(
        (entry): entry is string | number =>
          typeof entry === 'string' || typeof entry === 'number'
      )
    return typeof value === 'string' || typeof value === 'number' ? value : null
  }
  const optionDefinitions = new WeakMap<
    SearchFormItem<T>,
    ComputedRef<SelectOptionNode[]>
  >()
  function selectOptions(item: SearchFormItem<T>): SelectOptionNode[] {
    const cached = optionDefinitions.get(item)
    if (cached) return cached.value
    const options = computed(() =>
      normalizeSelectOptions(fieldOptions(item) ?? [])
    )
    optionDefinitions.set(item, options)
    return options.value
  }
  function hierarchyOptions(item: SearchFormItem<T>) {
    return hierarchyFieldProps(
      item.type === 'treeSelect',
      fieldOptions(item),
      item.attrs
    )
  }

  const inputValue = (field: string): string | null => {
    const value = (formParams.value as Record<string, unknown>)[field]
    return typeof value === 'string' ? value : null
  }
  const sourceValue = (field: string) =>
    (
      formParams.value as Record<
        string,
        SelectModelValue<SelectValue, boolean, boolean>
      >
    )[field]
  const resolveFieldSource = createFieldSourceResolver(() => formParams.value)
  const fieldSource = (item: SearchFormItem<T>) => {
    // 泛型模型与旧动态模型在同一渲染出口汇合，来源的行类型由组件或字段助手保留。
    const source = item.source as
      | OptionSource<object, OptionValue, object>
      | ((model: Readonly<T>) => OptionSource<object, OptionValue, object>)
      | undefined
    return resolveFieldSource(item.prop, source)
  }

  const setFieldValue = (field: string, value: unknown): void => {
    const item = availableFields.value.find(item => item.prop === field)
    const values = formParams.value as Record<string, unknown>
    if (item && !isSearchFieldLocked(item))
      values[field] = normalizeSearchFieldValue(item, value, values[field])
  }

  const numberValue = (field: string): number | null => {
    const value = (formParams.value as Record<string, unknown>)[field]
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const numberRangeValue = (field: string, endpoint: 0 | 1): number | null => {
    const range = (formParams.value as Record<string, unknown>)[field]
    const value = Array.isArray(range) ? range[endpoint] : null
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const setNumberRangeValue = (
    field: string,
    endpoint: 0 | 1,
    value: number | null | undefined
  ) => {
    const range: [number | null, number | null] = [
      numberRangeValue(field, 0),
      numberRangeValue(field, 1),
    ]
    range[endpoint] = value ?? null
    setFieldValue(field, range.every(part => part === null) ? null : range)
  }
  const fieldDisabled = (item: SearchFormItem<T>): boolean =>
    !!(item.fixed || item.disabled || item.attrs?.disabled === true)
  const fieldReadonly = (item: SearchFormItem<T>): boolean =>
    !!(item.readonly || item.attrs?.readonly === true)
  const selectStatus = (
    item: SearchFormItem<T>
  ): 'error' | 'warning' | undefined => {
    if (item.optionsState?.error != null) return 'error'
    const status = item.attrs?.status
    return status === 'error' || status === 'warning' ? status : undefined
  }
  const retryOptions = (item: SearchFormItem<T>): void => {
    void Promise.resolve()
      .then(() => item.optionsState?.retry?.())
      .catch(() => undefined)
  }
  const rangeInputLabel = (item: SearchFormItem<T>, endpoint: 0 | 1) => {
    const native = item.attrs?.inputProps
    const supplied =
      native && typeof native === 'object'
        ? Reflect.get(native, 'aria-label')
        : undefined
    return typeof supplied === 'string'
      ? supplied
      : `${item.label || item.prop}${endpoint === 0 ? '起始值' : '结束值'}`
  }
  const fieldSize = (item: SearchFormItem<T>): 'small' | 'medium' | 'large' => {
    const size = item.attrs?.size
    if (size === 'default') return 'medium'
    return size === 'small' || size === 'medium' || size === 'large'
      ? size
      : resolvedSize.value
  }
  const fieldContext = (item: SearchFormItem<T>): SearchControlContext => ({
    value: (readonly(formParams.value) as Record<string, unknown>)[item.prop],
    model: readonly(formParams.value),
    prop: item.prop,
    disabled: fieldDisabled(item),
    readonly: fieldReadonly(item),
    size: fieldSize(item),
    updateValue: value => setFieldValue(item.prop, value),
  })
  // 泛型业务模型在声明层保留；运行时出口只依赖统一受控字段协议。
  const customRender = (item: SearchFormItem<T>) =>
    item.render as unknown as (context: SearchControlContext) => VNodeChild
  const dateBinding = (item: SearchFormItem<T>) => {
    const field = item.prop
    const date = resolveSearchDateInput(
      item,
      (formParams.value as Record<string, unknown>)[field]
    )
    return {
      type: date.type,
      placeholder: item.placeholder,
      startPlaceholder: t('search.startTime'),
      endPlaceholder: t('search.endTime'),
      clearable: true,
      ...item.attrs,
      ...bindElementTemporalField(date, item.attrs, date.format, value =>
        setFieldValue(field, value)
      ),
      disabled: fieldDisabled(item),
      readonly: fieldReadonly(item),
    }
  }
  const timeBinding = (item: SearchFormItem<T>) => {
    const field = item.prop
    const input = resolveSingleTemporalInput(
      (formParams.value as Record<string, unknown>)[field],
      item.valueMode
    )
    return {
      placeholder: item.placeholder,
      clearable: true,
      ...item.attrs,
      ...bindElementTemporalField(input, item.attrs, 'HH:mm', value =>
        setFieldValue(field, value)
      ),
      disabled: fieldDisabled(item) || fieldReadonly(item),
    }
  }

  watch(fieldSettings.fields, syncFields, { deep: true })
  watch(() => props.modelValue ?? props.formParams, syncModel, { deep: true })

  defineExpose({
    visibleFields: fieldSettings.keys,
    formRef,
    formParams,
    appliedParams,
    hasUnappliedChanges,
    hiddenActiveCount,
    searchFn,
    cleanFn: resetFn,
    applyPreset,
    changeFoldState: toggleFold,
  } satisfies {
    [K in keyof FormSearchExpose<T>]:
      FormSearchExpose<T>[K] | Ref<FormSearchExpose<T>[K]>
  })
</script>

<style lang="scss" scoped>
  @use './index.scss';
</style>
