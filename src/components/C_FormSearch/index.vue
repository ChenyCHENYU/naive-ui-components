<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-10
 * @Description: 表单搜索组件（薄 UI 壳 — 逻辑由 composable 驱动）
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
-->
<template>
  <NCard
    class="form-search-card"
    :class="density && `form-search-card--${density}`"
    :style="densityStyle"
    :bordered="bordered"
  >
    <NForm
      class="form-search"
      :class="{
        'form-search--grid': gridLayout,
        'form-search--compact-grid': compactGridLayout,
      }"
      :model="formParams"
      ref="formRef"
      :size="resolvedSize"
      :label-placement="config?.labelPlacement || 'top'"
      :label-width="labelWidth"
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
          <NFormItem
            class="form-item-input"
            v-if="item.type !== 'spacer'"
            :path="item.prop"
            :rule="item.rules"
            :show-feedback="!!item.rules?.length"
            feedback-style="min-height: 0; overflow-wrap: anywhere"
            :label="item.label"
            :show-label="!!item.label"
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
                <NInput
                  v-bind="item.attrs"
                  :clearable="item.attrs?.clearable !== false"
                  :size="fieldSize(item)"
                  :value="inputValue(item.prop)"
                  @update:value="value => setFieldValue(item.prop, value)"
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
                      <NIcon
                        size="14"
                        aria-hidden="true"
                      >
                        <div class="i-mdi:close" />
                      </NIcon>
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
                :size="fieldSize(item)"
                :disabled="fieldDisabled(item)"
                :readonly="fieldReadonly(item)"
                @update:model-value="value => setFieldValue(item.prop, value)"
              />

              <C_Select
                v-if="item.type === 'select' && item.source"
                v-bind="item.attrs"
                :model-value="sourceValue(item.prop)"
                :source="fieldSource(item)"
                :placeholder="item.placeholder || t('search.selectPlaceholder')"
                :clearable="item.attrs?.clearable !== false"
                :size="fieldSize(item)"
                :disabled="fieldDisabled(item) || fieldReadonly(item)"
                @update:model-value="value => setFieldValue(item.prop, value)"
              />

              <NSelect
                v-if="item.type === 'select' && !item.source"
                v-bind="selectTagPresentation(item)"
                :value="selectBinding(item).value"
                @update:value="
                  (value, selected) => setSelectValue(item, value, selected)
                "
                :placeholder="item.placeholder || t('search.selectPlaceholder')"
                :clearable="item.attrs?.clearable !== false"
                :size="fieldSize(item)"
                :options="selectBinding(item).options"
                :fallback-option="selectFallback(item)"
                :loading="
                  item.optionsState?.loading === true ||
                  item.attrs?.loading === true
                "
                :disabled="fieldDisabled(item) || fieldReadonly(item)"
                :status="selectStatus(item)"
              >
                <template #empty>
                  <div
                    v-if="item.optionsState?.error != null"
                    role="alert"
                    class="form-search-option-error"
                  >
                    选项加载失败
                    <NButton
                      v-if="item.optionsState?.retry"
                      text
                      size="small"
                      @click="retryOptions(item)"
                      >重试</NButton
                    >
                  </div>
                </template>
                <template #action>
                  <div
                    v-if="
                      item.optionsState?.error != null &&
                      selectBinding(item).options?.length
                    "
                    role="alert"
                    class="form-search-option-error"
                  >
                    选项加载失败，保留已有选项
                    <NButton
                      v-if="item.optionsState?.retry"
                      text
                      size="small"
                      @click="retryOptions(item)"
                      >重试</NButton
                    >
                  </div>
                </template>
              </NSelect>

              <div
                v-if="item.type === 'treeSelect' || item.type === 'cascader'"
                class="form-search-hierarchy"
              >
                <component
                  :is="item.type === 'treeSelect' ? NTreeSelect : NCascader"
                  v-bind="item.attrs"
                  :value="hierarchyValue(item.prop)"
                  :options="fieldOptions(item)"
                  :placeholder="item.placeholder"
                  :clearable="item.attrs?.clearable !== false"
                  :size="fieldSize(item)"
                  :disabled="fieldDisabled(item) || fieldReadonly(item)"
                  :loading="
                    item.optionsState?.loading === true ||
                    item.attrs?.loading === true
                  "
                  :status="selectStatus(item)"
                  @update:value="
                    (value: unknown) => setFieldValue(item.prop, value)
                  "
                />
                <div
                  v-if="item.optionsState?.error != null"
                  class="form-search-option-error"
                  role="alert"
                >
                  {{ t('options.failed') }}
                  <NButton
                    v-if="item.optionsState.retry"
                    text
                    size="small"
                    @click="retryOptions(item)"
                    >{{ t('common.retry') }}</NButton
                  >
                </div>
              </div>

              <NInputNumber
                v-if="item.type === 'number'"
                v-bind="item.attrs"
                :value="numberValue(item.prop)"
                @update:value="value => setFieldValue(item.prop, value)"
                :size="fieldSize(item)"
                :placeholder="item.placeholder"
                :show-button="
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
                <NInputNumber
                  v-for="endpoint in [0, 1] as const"
                  :key="endpoint"
                  v-bind="item.attrs"
                  :value="numberRangeValue(item.prop, endpoint)"
                  @update:value="
                    value => setNumberRangeValue(item.prop, endpoint, value)
                  "
                  :size="fieldSize(item)"
                  :placeholder="item.placeholder"
                  :show-button="false"
                  :disabled="fieldDisabled(item)"
                  :readonly="fieldReadonly(item)"
                  :input-props="rangeInputProps(item, endpoint)"
                />
              </div>

              <NDatePicker
                v-if="
                  item.type === 'date-range' ||
                  item.type === 'date' ||
                  item.type === 'month'
                "
                :size="resolvedSize"
                v-bind="dateBinding(item)"
              />
              <NTimePicker
                v-if="item.type === 'time'"
                :size="resolvedSize"
                v-bind="timeBinding(item)"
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
          </NFormItem>
        </div>
      </div>

      <div class="form-search-item-box form-search-actions">
        <NFormItem
          class="form-item-input"
          :show-feedback="false"
          :show-label="hasTopLabels"
          label=" "
        >
          <NSpace
            class="form-search-action-buttons"
            justify="end"
            align="center"
            :size="density ? densityTokens.gap : 8"
          >
            <SearchFieldSettingsControl
              v-if="fieldSettings.enabled.value"
              :fields="fieldSettings.choices.value"
              :value="fieldSettings.keys.value"
              :size="resolvedSize"
              :locale="config?.locale"
              @update="fieldSettings.update"
              @reset="fieldSettings.reset"
            />
            <NPopover
              v-if="hiddenActiveCount"
              v-model:show="hiddenConditionsOpen"
              :style="componentTheme"
              trigger="click"
              placement="bottom-end"
              :show-arrow="false"
            >
              <template #trigger>
                <NButton
                  class="form-search-hidden-trigger"
                  tertiary
                  :size="resolvedSize"
                  :aria-label="`查看隐藏条件（${hiddenActiveCount} 项）`"
                  :aria-expanded="hiddenConditionsOpen"
                  :aria-controls="
                    hiddenConditionsOpen ? hiddenConditionsId : undefined
                  "
                  @keydown.esc="closeHiddenConditions"
                >
                  <template #icon>
                    <span
                      class="i-mdi:filter-variant w-4 h-4"
                      aria-hidden="true"
                    />
                  </template>
                  隐藏 {{ hiddenActiveCount }} 项
                </NButton>
              </template>
              <div
                :id="hiddenConditionsId"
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
            </NPopover>

            <NTooltip trigger="hover">
              <template #trigger>
                <NButton
                  class="form-search-icon-button"
                  type="primary"
                  :size="resolvedSize"
                  aria-label="搜索"
                  attr-type="submit"
                  :loading="loading || searching"
                >
                  <template #icon>
                    <div class="i-mdi:search w-4 h-4" />
                  </template>
                </NButton>
              </template>
              搜索
            </NTooltip>

            <NTooltip trigger="hover">
              <template #trigger>
                <NButton
                  class="form-search-icon-button"
                  :size="resolvedSize"
                  aria-label="重置"
                  :disabled="resetBlocked"
                  @click="resetFn"
                >
                  <template #icon>
                    <div class="i-mdi:refresh w-4 h-4" />
                  </template>
                </NButton>
              </template>
              重置
            </NTooltip>

            <NTooltip
              v-if="hasExpandButton"
              trigger="hover"
            >
              <template #trigger>
                <NButton
                  class="form-search-icon-button"
                  :size="resolvedSize"
                  :aria-label="expanded ? '收起搜索条件' : '展开搜索条件'"
                  :aria-expanded="expanded"
                  @click="toggleFold"
                >
                  <template #icon>
                    <div
                      :class="
                        expanded
                          ? 'i-mdi:chevron-up w-4 h-4'
                          : 'i-mdi:chevron-down w-4 h-4'
                      "
                    />
                  </template>
                </NButton>
              </template>
              {{ expanded ? '收起' : '展开' }}
            </NTooltip>
            <slot
              v-if="!actionsSlotIsField"
              name="actions"
            />
          </NSpace>
          <span
            class="form-search-hidden-count"
            role="status"
          >
            {{ hiddenActiveCount ? `${hiddenActiveCount} 项隐藏条件生效` : '' }}
          </span>
        </NFormItem>
      </div>
    </NForm>
  </NCard>
</template>

<script setup lang="ts" generic="T extends object = SearchFormParams">
  import {
    computed,
    defineAsyncComponent,
    mergeProps,
    ref,
    useId,
    watch,
    readonly,
    type ComputedRef,
    type CSSProperties,
    type Ref,
    type VNodeChild,
  } from 'vue'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { createFieldSourceResolver } from '../../composables/resolveFieldSource'
  import { useComponentLocale } from '../../component-config'
  import { resolveComponentDensity } from '../../core/density'
  import { shouldSummarizeSelectTags } from '../../core/selectPresentation'
  import { useFormGlobalConfig } from '../C_Form/composables/useFormConfig'
  import {
    NCard,
    NForm,
    NFormItem,
    NInput,
    NInputNumber,
    NSelect,
    NSpace,
    NButton,
    NPopover,
    NTooltip,
    NIcon,
  } from 'naive-ui'
  import { useSearchState } from './composables/useSearchState'
  import { useSearchHistoryNavigation } from './composables/useSearchHistoryNavigation'
  import { normalizeSearchFieldValue, isSearchFieldLocked } from './fieldValue'
  import { resolveSearchDateInput } from './dateRange'
  import {
    bindTemporalField,
    resolveSingleTemporalInput,
  } from '../../core/temporalField'
  import { createOptionValueBinder } from '../../core/options'
  import type { SelectModelValue, SelectValue } from '../C_Select/types'
  import { C_Select, C_AutoComplete } from '../../internal/sourceControls'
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

  const NDatePicker = defineAsyncComponent(
    () => import('../../internal/naive-fields/date-picker')
  )
  const NTimePicker = defineAsyncComponent(
    () => import('../../internal/naive-fields/time-picker')
  )
  const NTreeSelect = defineAsyncComponent(
    () => import('../../internal/naive-fields/tree-select')
  )
  const NCascader = defineAsyncComponent(
    () => import('../../internal/naive-fields/cascader')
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
  const componentTheme = useComponentTheme()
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
  watch(hiddenActiveCount, count => {
    if (!count) hiddenConditionsOpen.value = false
  })
  const closeHiddenConditions = (event: KeyboardEvent) => {
    if (!hiddenConditionsOpen.value) return
    event.stopPropagation()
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
    if (Array.isArray(item.attrs?.options))
      return item.attrs.options as SearchOptionItem[]
    if (item.list !== undefined) return item.list
    return undefined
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
  const selectTagPresentation = (item: SearchFormItem<T>) =>
    shouldSummarizeSelectTags(item.attrs?.multiple, item.attrs?.maxTagCount)
      ? mergeProps(item.attrs ?? {}, {
          class: 'c-select--bounded',
          maxTagCount: 1,
        })
      : item.attrs

  type SelectBinding = ReturnType<ReturnType<typeof createOptionValueBinder>>
  const selectBindings = new WeakMap<
    SearchFormItem<T>,
    ComputedRef<SelectBinding>
  >()
  const selectBinding = (item: SearchFormItem<T>): SelectBinding => {
    let binding = selectBindings.get(item)
    if (!binding) {
      // 分别订阅选项来源和当前值，选中项变化时复用同一份原生选项。
      const bindOptions = computed(() =>
        createOptionValueBinder(fieldOptions(item))
      )
      binding = computed(() =>
        bindOptions.value(
          (formParams.value as Record<string, unknown>)[item.prop]
        )
      )
      selectBindings.set(item, binding)
    }
    return binding.value
  }

  const selectFallback = (
    item: SearchFormItem<T>
  ): import('naive-ui').SelectProps['fallbackOption'] => {
    return selectBinding(item).resolveFallbackOption(item.attrs?.fallbackOption)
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

  const setSelectValue = (
    item: SearchFormItem<T>,
    value: string | number | Array<string | number> | null,
    selected?: unknown
  ): void => {
    setFieldValue(item.prop, selectBinding(item).decode(value, selected))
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
    value: number | null
  ) => {
    const range: [number | null, number | null] = [
      numberRangeValue(field, 0),
      numberRangeValue(field, 1),
    ]
    range[endpoint] = value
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
  const rangeInputProps = (item: SearchFormItem<T>, endpoint: 0 | 1) => {
    const native = item.attrs?.inputProps
    const supplied = native && typeof native === 'object' ? native : {}
    return {
      'aria-label': `${item.label || item.prop}${endpoint === 0 ? '起始值' : '结束值'}`,
      ...supplied,
    }
  }
  const fieldSize = (item: SearchFormItem<T>): 'small' | 'medium' | 'large' => {
    const size = item.attrs?.size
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
      format: date.format,
      valueFormat: date.format,
      clearable: true,
      ...item.attrs,
      ...bindTemporalField(date, value => setFieldValue(field, value)),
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
      format: 'HH:mm',
      valueFormat: 'HH:mm',
      clearable: true,
      ...item.attrs,
      ...bindTemporalField<string | null, number | null>(input, value =>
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
