/*
 * @Description: C_Form 渲染引擎 Composable — 统一组件注册表 + formItems 生成
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

import {
  computed,
  getCurrentInstance,
  h,
  inject,
  mergeProps,
  shallowReactive,
  type VNode,
  type ComputedRef,
  type Component,
  type Ref,
  type Slots,
  type InjectionKey,
} from 'vue'
import type { FormItemInst } from 'naive-ui'

import type { FormOption, FormModel, OptionItem } from '../types'
import type { ResolvedFormConfig } from './useFormConfig'
import { getDataPath, parseDataPath, setDataPath } from '../../../utils/data'
import { resolveNumberInputProps } from '../numberInput'
import { bindTemporalField } from '../../../core/temporalField'
import { useComponentLocale } from '../../../composables/useComponentLocale'
import { createFieldSourceResolver } from '../../../composables/resolveFieldSource'
import {
  createOptionValueBinder,
  createOptionValueBinding,
  needsOptionValueBinding,
} from '../../../core/options'
import { shouldSummarizeSelectTags } from '../../../core/selectPresentation'

type FieldOptions = NonNullable<FormOption['children']>

/* =================== 组件映射类型 =================== */

export type ComponentMap = Record<string, Component>

export type RendererProps = Record<string, unknown> & {
  'onUpdate:value'?: (value: unknown, selected?: unknown) => void
}

export interface FormRendererContext {
  slots?: Readonly<Slots>
  components: ComponentMap
  /** 提交主字段及同一次操作生成的关联字段。返回是否已写入。 */
  commitValue?: (
    value: unknown,
    relatedFields: (previousValue: unknown) => FormModel | undefined
  ) => boolean
}

/* =================== 渲染器类型 =================== */

export type FormRenderer = (
  baseProps: RendererProps,
  item: FormOption,
  config: ResolvedFormConfig,
  context: FormRendererContext
) => VNode | null

/** A renderer collection owned by one application or explicitly shared scope. */
export interface FormRendererRegistry {
  get(type: string): FormRenderer | undefined
  register(type: string, renderer: FormRenderer): () => boolean
  unregister(type: string, renderer?: FormRenderer): boolean
}

export const FORM_RENDERER_REGISTRY_KEY: InjectionKey<FormRendererRegistry> =
  Symbol('c-form-renderer-registry')

/** Create an isolated, reactive registry without copying legacy registrations. */
export function createFormRendererRegistry(
  initial: Readonly<Record<string, FormRenderer>> = {}
): FormRendererRegistry {
  const entries = shallowReactive(new Map<string, { renderer: FormRenderer }>())
  const registry: FormRendererRegistry = {
    get: type => entries.get(type)?.renderer,
    register: (type, renderer) => {
      if (!type.trim()) throw new TypeError('[C_Form] renderer type 不能为空')
      if (typeof renderer !== 'function') {
        throw new TypeError(`[C_Form] renderer ${type} 必须是函数`)
      }
      const entry = { renderer }
      entries.set(type, entry)
      // A disposer owns this registration, even if the same function is registered again.
      return () => entries.get(type) === entry && entries.delete(type)
    },
    unregister: (type, renderer) => {
      const entry = entries.get(type)
      if (!entry || (renderer && entry.renderer !== renderer)) return false
      return entries.delete(type)
    },
  }
  Object.entries(initial).forEach(([type, renderer]) => {
    registry.register(type, renderer)
  })
  return registry
}

/* =================== 渲染器参数 =================== */

export interface UseFormRendererOptions {
  formModel: FormModel
  visibleOptions: ComputedRef<FormOption[]>
  config: ComputedRef<ResolvedFormConfig>
  handleFieldChange: (field: string) => void
  setFields?: (fields: FormModel) => void
  componentMap: ComponentMap
  instanceSlots?: Readonly<Slots>
  asyncOptionsCache: Ref<Record<string, FieldOptions>>
  asyncLoadingMap: Ref<Record<string, boolean>>
  getOptionsError?: (field: string) => unknown
  reloadOptions?: (field: string) => Promise<void>
  renderers?: ComputedRef<Record<string, FormRenderer> | undefined>
  /** Overrides application injection. An isolated registry never reads legacy globals. */
  registry?: FormRendererRegistry
  setFormItemRef?: (field: string, instance: FormItemInst | null) => void
  onError?: (error: unknown, field: string) => void
}

/* =================== 帮助工具 =================== */

/** 解析字段级 disabled/readonly（字段级 > 全局级） */
function resolveFieldFlag(
  flag: boolean | ((model: FormModel) => boolean) | undefined,
  globalFlag: boolean,
  formModel: FormModel
): boolean {
  if (flag === undefined) return globalFlag
  return typeof flag === 'function' ? flag(formModel) : flag
}

/** 显式字符串模式复用字段原有的受控更新与校验。 */
function temporalProps(props: RendererProps, item: FormOption) {
  if (item.valueMode !== 'formatted') return props
  const { value, 'onUpdate:value': updateValue, ...nativeProps } = props
  return mergeProps(
    nativeProps,
    bindTemporalField({ mode: 'formatted', value }, updateValue)
  )
}

/** 来源控件使用 modelValue，保留字段原有的观察者和校验回写。 */
function modelFieldProps(props: RendererProps) {
  const { value, 'onUpdate:value': update, ...nativeProps } = props
  return { ...nativeProps, modelValue: value, 'onUpdate:modelValue': update }
}

/* =================== 渲染器工厂 =================== */

/** 根据组件映射表構建内置渲染器集合 */
function buildRenderers(C: ComponentMap): Record<string, FormRenderer> {
  return {
    input: props => h(C.NInput, { ...props }),
    textarea: props => h(C.NInput, { ...props, type: 'textarea' }),
    inputNumber: (props, item, config) =>
      h(C.NInputNumber, resolveNumberInputProps(props, item, config.density)),
    switch: props => h(C.NSwitch, { ...props }),
    slider: props => h(C.NSlider, { ...props }),
    rate: props => h(C.NRate, { ...props }),
    datePicker: (props, item) => h(C.NDatePicker, temporalProps(props, item)),
    daterange: (props, item) =>
      h(C.NDatePicker, { ...temporalProps(props, item), type: 'daterange' }),
    timePicker: (props, item) => h(C.NTimePicker, temporalProps(props, item)),
    cascader: (props, item) =>
      h(C.NCascader, { ...props, options: item.children }),
    treeSelect: (props, item) =>
      h(C.NTreeSelect, { ...props, options: item.children }),
    colorPicker: props => h(C.NColorPicker, { ...props }),

    select: (props, item) =>
      item.source ? h(C.C_Select, modelFieldProps(props)) : h(C.NSelect, props),
    autocomplete: props => h(C.C_AutoComplete, modelFieldProps(props)),

    checkbox: (baseProps, item) =>
      h(
        C.NCheckboxGroup,
        { ...baseProps },
        {
          default: () =>
            h(
              C.NSpace,
              {},
              {
                default: () =>
                  item.children?.map(child =>
                    h(C.NCheckbox, {
                      value: child.value,
                      label: child.label,
                      disabled: child.disabled,
                      key: String(child.value),
                    })
                  ) || [],
              }
            ),
        }
      ),

    radio: (baseProps, item) =>
      h(
        C.NRadioGroup,
        { ...baseProps },
        {
          default: () =>
            h(
              C.NSpace,
              {},
              {
                default: () =>
                  item.children?.map(child =>
                    h(
                      C.NRadio,
                      {
                        value: child.value,
                        disabled: child.disabled,
                        key: String(child.value),
                      },
                      { default: () => child.label }
                    )
                  ) || [],
              }
            ),
        }
      ),

    upload: (baseProps, item, config, context) => {
      const uploadProps = { ...baseProps }
      const { value } = uploadProps
      const updateValue = uploadProps['onUpdate:value']
      delete uploadProps.value
      delete uploadProps['onUpdate:value']
      return h(
        C.NUpload,
        {
          ...uploadProps,
          fileList: Array.isArray(value) ? value : [],
          'onUpdate:fileList': (fileList: unknown[]) => updateValue?.(fileList),
        },
        {
          default: () =>
            context.slots?.uploadClick?.() ||
            h(
              C.NButton,
              {
                type: 'primary',
                size: item.attrs?.size ?? config.size,
                disabled: uploadProps.disabled === true,
              },
              { default: () => '选择文件' }
            ),
          tip: () => context.slots?.uploadTip?.() || null,
        }
      )
    },

    editor: baseProps => {
      const editorProps = { ...baseProps }
      const { value } = editorProps
      const updateValue = editorProps['onUpdate:value']
      delete editorProps.value
      delete editorProps['onUpdate:value']
      return h(C.C_Editor, {
        ...editorProps,
        modelValue: typeof value === 'string' ? value : '',
        'onUpdate:modelValue': (nextValue: string) => updateValue?.(nextValue),
      })
    },
  }
}

/** Compatibility scope for consumers that have not installed/provided an app registry. */
const legacyRendererRegistry = createFormRendererRegistry()

/**
 * Register a legacy process-wide renderer, used only without an isolated registry.
 * @deprecated Prefer createFormRendererRegistry and application injection.
 */
export function registerRenderer(
  type: string,
  renderer: FormRenderer
): () => boolean {
  return legacyRendererRegistry.register(type, renderer)
}

/**
 * Remove a legacy process-wide renderer, optionally checking its function identity.
 * @deprecated Prefer an application-owned FormRendererRegistry.
 */
export function unregisterRenderer(
  type: string,
  renderer?: FormRenderer
): boolean {
  return legacyRendererRegistry.unregister(type, renderer)
}

/* =================== 带选项类型集合 =================== */

const OPTION_TYPES = new Set([
  'select',
  'checkbox',
  'radio',
  'cascader',
  'treeSelect',
])
const EMPTY_OPTIONS: OptionItem[] = []
/** Rate 的 size 是数字、Upload 无 size；只向接受标准尺寸的控件补默认值。 */
const SIZED_FIELD_TYPES = new Set([
  'input',
  'autocomplete',
  'textarea',
  'inputNumber',
  'select',
  'checkbox',
  'radio',
  'switch',
  'datePicker',
  'daterange',
  'timePicker',
  'cascader',
  'treeSelect',
  'colorPicker',
])
const NATIVE_READONLY_TYPES = new Set([
  'input',
  'textarea',
  'inputNumber',
  'rate',
  'editor',
])

/* =================== Composable =================== */

/**
 * 渲染引擎 Composable — 生成 formItems VNode 数组
 *
 * v0.8.0 增强：
 * - 字段级 disabled / readonly
 * - help / tooltip label 渲染
 * - asyncOptions 远程选项合并
 * - loading 占位
 */
export function useFormRenderer(opts: UseFormRendererOptions) {
  const {
    formModel,
    visibleOptions,
    config,
    handleFieldChange,
    setFields,
    componentMap,
    instanceSlots,
    asyncOptionsCache,
    asyncLoadingMap,
    renderers: instanceRenderers,
    setFormItemRef,
    onError,
  } = opts

  const C = componentMap
  const { t } = useComponentLocale(() => config.value.locale)
  const resolveFieldSource = createFieldSourceResolver(() => formModel)
  const builtInRenderers = buildRenderers(C)
  const injectedRegistry = getCurrentInstance()
    ? inject(FORM_RENDERER_REGISTRY_KEY, undefined)
    : undefined
  const registry = opts.registry ?? injectedRegistry ?? legacyRendererRegistry
  const selectOptionsCache = new WeakMap<
    FieldOptions,
    ComputedRef<{
      hasBooleans: boolean
      bind: ComputedRef<ReturnType<typeof createOptionValueBinder>>
    }>
  >()

  const getRenderer = (type: string): FormRenderer | undefined =>
    instanceRenderers?.value?.[type] ??
    registry.get(type) ??
    builtInRenderers[type]

  /* ===== 基础 Props 生成 ===== */

  const getBaseProps = (item: FormOption): RendererProps => {
    const disabled = resolveFieldFlag(
      item.disabled,
      config.value.disabled,
      formModel
    )
    const readonly = resolveFieldFlag(
      item.readonly,
      config.value.readonly,
      formModel
    )
    const supportsReadonly = NATIVE_READONLY_TYPES.has(item.type)
    const baseProps: RendererProps = {
      ...(SIZED_FIELD_TYPES.has(item.type)
        ? { size: item.attrs?.size ?? config.value.size }
        : {}),
      value: getDataPath(formModel, item.prop),
      'onUpdate:value': (value: unknown) => {
        if (!isWritable(item)) return
        setDataPath(formModel, item.prop, value)
        handleFieldChange(item.prop)
      },
      disabled: disabled || (readonly && !supportsReadonly),
      readonly: readonly || (item.type === 'rate' && disabled),
    }

    if (item.type === 'textarea') {
      baseProps.type = 'textarea'
    }

    if (item.placeholder) {
      baseProps.placeholder = item.placeholder
    }

    return baseProps
  }

  function isWritable(item: FormOption): boolean {
    return (
      !resolveFieldFlag(item.disabled, config.value.disabled, formModel) &&
      !resolveFieldFlag(item.readonly, config.value.readonly, formModel)
    )
  }

  function resolveCommitValue(
    item: FormOption
  ): FormRendererContext['commitValue'] {
    if (!setFields) return
    return (value, relatedFields) => {
      if (!isWritable(item)) return false
      const patch = relatedFields(getDataPath(formModel, item.prop))
      // Check every related path before mutating the model.
      parseDataPath(item.prop)
      if (patch) Object.keys(patch).forEach(parseDataPath)
      setFields({ ...patch, [item.prop]: value })
      return true
    }
  }

  /* ===== 选项合并（静态 children + asyncOptions 缓存） ===== */

  /** 合并静态 children 与 asyncOptions 缓存 */
  function resolveChildren(item: FormOption): FieldOptions {
    if (
      Object.prototype.hasOwnProperty.call(asyncOptionsCache.value, item.prop)
    ) {
      return asyncOptionsCache.value[item.prop] ?? []
    }
    const nativeOptions = item.attrs?.options
    if (
      (item.type === 'select' ||
        item.type === 'cascader' ||
        item.type === 'treeSelect') &&
      Array.isArray(nativeOptions)
    )
      return nativeOptions as FieldOptions
    return item.children ?? EMPTY_OPTIONS
  }

  function resolveEffectiveItem(item: FormOption): FormOption {
    if (!OPTION_TYPES.has(item.type)) return item
    return { ...item, children: resolveChildren(item) }
  }

  function applyLoadingState(
    item: FormOption,
    props: RendererProps
  ): RendererProps {
    if (
      (item.type === 'select' || item.type === 'treeSelect') &&
      (asyncLoadingMap.value[item.prop] || item.optionsState?.loading)
    ) {
      props.loading = true
    }
    return props
  }

  /* ===== 表单项控件渲染 ===== */

  function applyOptionValues(baseProps: RendererProps, item: FormOption): void {
    const select = item.type === 'select'
    const options = item.children ?? EMPTY_OPTIONS
    if (select) {
      baseProps.options = options
      if (
        shouldSummarizeSelectTags(baseProps.multiple, baseProps.maxTagCount)
      ) {
        baseProps.maxTagCount = 1
        baseProps.class = [baseProps.class, 'c-select--bounded']
      }
    }
    const binding = select
      ? bindSelectOptions(options, baseProps.value)
      : needsOptionValueBinding(options, baseProps.value)
        ? createOptionValueBinding(options, baseProps.value)
        : undefined
    if (!binding) return
    const update = baseProps['onUpdate:value']
    baseProps.value = binding.value
    baseProps['onUpdate:value'] = (value, selected?: unknown) => {
      const decoded = binding.decode(
        value as Parameters<typeof binding.decode>[0],
        select ? selected : undefined
      )
      if (Array.isArray(update))
        update.forEach(handler => handler(decoded, selected))
      else update?.(decoded, selected)
    }
    item.children = binding.options as OptionItem[]
    if (select) {
      baseProps.options = item.children
      baseProps.fallbackOption = binding.resolveFallbackOption(
        baseProps.fallbackOption
      )
    }
  }

  function bindSelectOptions(options: FieldOptions, value: unknown) {
    let entry = selectOptionsCache.get(options)
    if (!entry) {
      entry = computed(() => ({
        hasBooleans: needsOptionValueBinding(options, undefined),
        bind: computed(() => createOptionValueBinder(options)),
      }))
      selectOptionsCache.set(options, entry)
    }
    const { hasBooleans, bind } = entry.value
    return hasBooleans || needsOptionValueBinding(undefined, value)
      ? bind.value(value)
      : undefined
  }

  /** 局部加载提示放在控件下方，不覆盖 NFormItem 的校验反馈插槽。 */
  function renderOptionsError(item: FormOption): VNode | null {
    if (opts.getOptionsError?.(item.prop) == null) return null
    const retry = item.optionsState?.retry
    const loading =
      asyncLoadingMap.value[item.prop] || item.optionsState?.loading
    return h('div', { role: 'alert', class: 'c-form-option-error' }, [
      t('options.failed'),
      // Naive 按钮卸载会清除父 FormItem 校验；辅助重试用原生按钮，不参与字段校验生命周期。
      retry || item.asyncOptions
        ? h(
            'button',
            {
              type: 'button',
              class: 'c-form-option-retry',
              disabled: loading,
              'aria-busy': loading || undefined,
              onClick: () => {
                void Promise.resolve()
                  .then(() =>
                    retry ? retry() : opts.reloadOptions?.(item.prop)
                  )
                  .catch(() => undefined)
              },
            },
            t('common.retry')
          )
        : null,
    ])
  }

  /** 异步字段保持稳定容器，状态切换不重建输入控件或丢失焦点。 */
  function renderOptionsState(
    item: FormOption,
    control: VNode | null
  ): VNode | null {
    if (!OPTION_TYPES.has(item.type)) return control
    if (!item.asyncOptions && !item.optionsState) return control
    return h(
      'div',
      {
        class: 'c-form-option-state',
        'aria-busy': Boolean(
          asyncLoadingMap.value[item.prop] || item.optionsState?.loading
        ),
      },
      [control, renderOptionsError(item)]
    )
  }

  /** 来源按当前模型取依赖条件，原生选项属性继续保留给非来源控件。 */
  function applySourceProps(item: FormOption, props: RendererProps): void {
    if (item.source) {
      props.source = resolveFieldSource(item.prop, item.source)
    }
    if (item.type === 'select' && item.source) props.options = item.children
    if (item.type === 'autocomplete') props.options ??= item.children
  }

  const renderFormItem = (item: FormOption): VNode | null => {
    try {
      /* 对带选项的控件，合并异步/静态选项 */
      const effectiveItem = resolveEffectiveItem(item)
      const renderer = getRenderer(effectiveItem.type)
      if (!renderer) {
        onError?.(
          new TypeError(`[C_Form] 未支持的组件类型: ${effectiveItem.type}`),
          effectiveItem.prop
        )
        return null
      }

      const baseProps = applyLoadingState(
        effectiveItem,
        mergeProps(
          effectiveItem.attrs ?? {},
          getBaseProps(effectiveItem)
        ) as RendererProps
      )
      applySourceProps(effectiveItem, baseProps)

      // 通用选项值只在内置控件边界转换，模型与提交值保持原始类型。
      if (
        ['select', 'checkbox', 'radio'].includes(item.type) &&
        !item.source &&
        renderer === builtInRenderers[item.type]
      )
        applyOptionValues(baseProps, effectiveItem)

      const control = renderer(baseProps, effectiveItem, config.value, {
        slots: instanceSlots,
        components: C,
        commitValue:
          renderer !== builtInRenderers[item.type]
            ? resolveCommitValue(effectiveItem)
            : undefined,
      })
      return renderOptionsState(item, control)
    } catch (error) {
      onError?.(error, item.prop)
      return null
    }
  }

  /* ===== Label 渲染（支持 help tooltip） ===== */

  /** 渲染带 help tooltip 的 label，若无 help 则返回纯文本 */
  function renderLabel(item: FormOption): VNode | string | undefined {
    if (!item.label) return undefined

    if (!item.help) return item.label

    return h(
      'span',
      { style: 'display:inline-flex;align-items:center;gap:4px' },
      [
        item.label,
        h(
          C.NTooltip,
          { trigger: 'hover' },
          {
            trigger: () =>
              h('span', {
                style: 'cursor:help;opacity:0.5;font-size:14px',
                textContent: 'ⓘ',
              }),
            default: () => item.help,
          }
        ),
      ]
    )
  }

  /* ===== formItems VNode[] ===== */

  const formItems = computed(() =>
    visibleOptions.value.map(item => {
      const isRequired = Boolean(
        item.required || item.rules?.some(rule => rule.required)
      )
      const label = renderLabel(item)

      return h(
        C.NFormItem,
        {
          label: typeof label === 'string' ? label : undefined,
          path: item.prop,
          class: 'c-form-field',
          key: item.prop,
          required: isRequired,
          ref: (instance: FormItemInst | null) =>
            setFormItemRef?.(item.prop, instance),
        },
        {
          ...(typeof label !== 'string' && label ? { label: () => label } : {}),
          default: () => renderFormItem(item),
        }
      )
    })
  )

  return { renderFormItem, formItems, getBaseProps }
}
