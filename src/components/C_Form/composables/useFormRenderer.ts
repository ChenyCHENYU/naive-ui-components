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
  withDirectives,
  type VNode,
  type ComputedRef,
  type Component,
  type Ref,
  type Slots,
  type InjectionKey,
} from 'vue'
import type { FormItemInstance } from 'element-plus'

import type { FormOption, FormModel, OptionItem } from '../types'
import type { ResolvedFormConfig } from './useFormConfig'
import { getDataPath, parseDataPath, setDataPath } from '../../../utils/data'
import {
  getInputAttributes,
  numberInputDescription,
  resolveNumberInputProps,
} from '../numberInput'
import { resolveSingleTemporalInput } from '../../../core/temporalField'
import {
  bindElementTemporalField,
  type ElementTemporalInput,
} from '../../../adapters/element-plus/temporalField'
import {
  hierarchyFieldProps,
  isFieldTeleported,
  nativeSize,
} from '../../../adapters/element-plus/fieldProps'
import { useComponentLocale } from '../../../composables/useComponentLocale'
import { createFieldSourceResolver } from '../../../composables/resolveFieldSource'
import { flattenOptionItems } from '../../../core/options'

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
  setFormItemRef?: (field: string, instance: FormItemInstance | null) => void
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

/** 自定义渲染器保留既有值协议，原生控件统一在这个边界使用 modelValue。 */
function modelFieldProps(props: RendererProps) {
  const { value, 'onUpdate:value': update, ...nativeProps } = props
  return {
    ...nativeProps,
    modelValue: value,
    'onUpdate:modelValue': (next: unknown) => {
      if (Array.isArray(update)) update.forEach(handler => handler(next))
      else update?.(next)
    },
  }
}

function elementFieldProps(props: RendererProps) {
  return { ...modelFieldProps(props), size: nativeSize(props.size) }
}

function inputProps(props: RendererProps) {
  const { inputProps, ...controlProps } = props
  const native = getInputAttributes(inputProps) ?? {}
  return {
    ...native,
    ariaLabel: native['aria-label'],
    ...elementFieldProps(controlProps),
  }
}

function temporalInput(
  value: unknown,
  mode: ElementTemporalInput['mode'],
  range: boolean
): ElementTemporalInput {
  if (!Array.isArray(value)) return resolveSingleTemporalInput(value, mode)
  if (value.length === 0 || (range && value.length !== 2))
    return { mode, value: null }
  return mode === 'formatted'
    ? {
        mode,
        value: value.every(part => typeof part === 'string') ? value : null,
      }
    : {
        mode,
        value: value.every(part => Number.isFinite(part)) ? value : null,
      }
}

// Vue 的复选框模型宽松比较原始值，按类型区分 false / "false" 和 0 / "0"。
const choiceKey = (value: unknown) => `${typeof value}:${String(value)}`

function choiceGroupProps(props: RendererProps, choices: FieldOptions = []) {
  const native = elementFieldProps(props)
  const { modelValue } = native
  const values = new Map<string, unknown>(
    choices.map(choice => [choiceKey(choice.value), choice.value])
  )
  const selected = Array.isArray(modelValue) ? modelValue : [modelValue]
  for (const value of selected) values.set(choiceKey(value), value)
  return {
    ...native,
    modelValue: Array.isArray(modelValue)
      ? modelValue.map(choiceKey)
      : modelValue == null
        ? modelValue
        : choiceKey(modelValue),
    'onUpdate:modelValue': (next: string | string[]) => {
      native['onUpdate:modelValue'](
        Array.isArray(next)
          ? next.map(key => values.get(key))
          : values.get(next)
      )
    },
  }
}

const legacyRanges = new Set([
  'date-range',
  'datetime-range',
  'month-range',
  'year-range',
  'quarter-range',
])
const dateFormats: Record<string, string> = {
  datetime: 'yyyy-MM-dd HH:mm:ss',
  datetimerange: 'yyyy-MM-dd HH:mm:ss',
  month: 'yyyy-MM',
  months: 'yyyy-MM',
  monthrange: 'yyyy-MM',
  year: 'yyyy',
  years: 'yyyy',
  yearrange: 'yyyy',
  quarter: "yyyy-'Q'Q",
  quarters: "yyyy-'Q'Q",
  quarterrange: "yyyy-'Q'Q",
}

function temporalProps(props: RendererProps, item: FormOption) {
  const native = elementFieldProps(props)
  const legacyType = typeof props.type === 'string' ? props.type : 'date'
  const type =
    item.type === 'daterange'
      ? 'daterange'
      : legacyRanges.has(legacyType)
        ? legacyType.replace('-', '')
        : legacyType
  const range =
    item.type === 'timePicker' ? props.isRange === true : type.endsWith('range')
  const format =
    item.type === 'timePicker'
      ? 'HH:mm:ss'
      : (dateFormats[type] ?? 'yyyy-MM-dd')
  return {
    ...native,
    ...bindElementTemporalField(
      temporalInput(props.value, item.valueMode ?? 'timestamp', range),
      props,
      format,
      native['onUpdate:modelValue']
    ),
    type: item.type === 'timePicker' ? undefined : type,
  }
}

/* =================== 渲染器工厂 =================== */

/** 根据组件映射表構建内置渲染器集合 */
function buildRenderers(C: ComponentMap): Record<string, FormRenderer> {
  const staticSelections = new WeakMap<
    FieldOptions,
    ComputedRef<Map<unknown, unknown>>
  >()
  function selectProps(props: RendererProps, item: FormOption) {
    const model = {
      ...modelFieldProps(props),
      teleported: isFieldTeleported(props),
    }
    const options = item.children ?? EMPTY_OPTIONS
    if (item.source) return { ...model, options }
    let index = staticSelections.get(options)
    if (!index) {
      index = computed(() => {
        const selected = new Map<unknown, unknown>()
        for (const option of flattenOptionItems(options as OptionItem[]))
          if (!selected.has(option.value)) selected.set(option.value, option)
        return selected
      })
      staticSelections.set(options, index)
    }
    const selectedOption = index
    const update = props['onUpdate:value']
    return {
      ...model,
      options,
      'onUpdate:modelValue': (value: unknown) => {
        const selected = Array.isArray(value)
          ? value.map(entry => selectedOption.value.get(entry))
          : (selectedOption.value.get(value) ?? null)
        if (Array.isArray(update))
          update.forEach(handler => handler(value, selected))
        else update?.(value, selected)
      },
    }
  }

  return {
    input: props => h(C.ElInput, inputProps(props)),
    textarea: props => h(C.ElInput, inputProps(props)),
    inputNumber: ({ inputProps, showButton, ...props }, item, config) =>
      withDirectives(
        h(C.ElInputNumber, {
          ...elementFieldProps(props),
          ...resolveNumberInputProps(
            { ...props, inputProps, showButton },
            item,
            config.density
          ),
        }),
        [[numberInputDescription, getInputAttributes(inputProps)]]
      ),
    switch: ({ checkedValue, uncheckedValue, ...props }) =>
      h(C.ElSwitch, {
        ...elementFieldProps(props),
        activeValue: props.activeValue ?? checkedValue,
        inactiveValue: props.inactiveValue ?? uncheckedValue,
      }),
    slider: props => h(C.ElSlider, elementFieldProps(props)),
    rate: props =>
      h(
        C.ElRate,
        mergeProps(
          elementFieldProps(props),
          typeof props.size === 'number'
            ? { style: { '--el-rate-icon-size': `${props.size}px` } }
            : {}
        )
      ),
    datePicker: (props, item) => h(C.ElDatePicker, temporalProps(props, item)),
    daterange: (props, item) => h(C.ElDatePicker, temporalProps(props, item)),
    timePicker: (props, item) => h(C.ElTimePicker, temporalProps(props, item)),
    cascader: (props, item) =>
      h(C.ElCascader, {
        ...elementFieldProps(props),
        ...hierarchyFieldProps(false, item.children ?? [], props),
      }),
    treeSelect: (props, item) =>
      h(C.ElTreeSelect, {
        ...elementFieldProps(props),
        ...hierarchyFieldProps(true, item.children ?? [], props),
      }),
    colorPicker: props => h(C.ElColorPicker, elementFieldProps(props)),

    select: (props, item) => h(C.C_Select, selectProps(props, item)),
    autocomplete: props => h(C.C_AutoComplete, modelFieldProps(props)),

    checkbox: (props, item) =>
      h(C.ElCheckboxGroup, choiceGroupProps(props, item.children), {
        default: () =>
          item.children?.map(child =>
            h(C.ElCheckbox, {
              value: choiceKey(child.value),
              label: child.label,
              disabled: child.disabled,
              key: choiceKey(child.value),
            })
          ) ?? [],
      }),

    radio: (props, item) =>
      h(C.ElRadioGroup, choiceGroupProps(props, item.children), {
        default: () =>
          item.children?.map(child =>
            h(
              C.ElRadio,
              {
                value: choiceKey(child.value),
                disabled: child.disabled,
                key: choiceKey(child.value),
              },
              () => child.label
            )
          ) ?? [],
      }),

    upload: (baseProps, item, config, context) => {
      const {
        modelValue,
        'onUpdate:modelValue': update,
        ...uploadProps
      } = modelFieldProps(baseProps)
      return h(
        C.ElUpload,
        {
          ...uploadProps,
          fileList: Array.isArray(modelValue) ? modelValue : [],
          'onUpdate:fileList': update,
        },
        {
          default: () =>
            context.slots?.uploadClick?.() ||
            h(
              C.ElButton,
              {
                type: 'primary',
                size: nativeSize(item.attrs?.size ?? config.size),
                disabled: baseProps.disabled === true,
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

  /** 局部加载提示与字段校验反馈同时呈现。 */
  function renderOptionsError(item: FormOption): VNode | null {
    if (opts.getOptionsError?.(item.prop) == null) return null
    const retry = item.optionsState?.retry
    const loading =
      asyncLoadingMap.value[item.prop] || item.optionsState?.loading
    return h('div', { role: 'alert', class: 'c-form-option-error' }, [
      t('options.failed'),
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
      if (
        renderer === builtInRenderers[item.type] &&
        baseProps.validateEvent === undefined
      )
        baseProps.validateEvent = !config.value.validateOnChange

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
          C.ElTooltip,
          { trigger: 'hover', content: item.help },
          {
            default: () =>
              h('span', {
                style: 'cursor:help;opacity:0.5;font-size:14px',
                textContent: 'ⓘ',
              }),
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
      const control = computed(() => renderFormItem(item))

      return h(
        C.ElFormItem,
        {
          label: typeof label === 'string' ? label : undefined,
          prop: item.prop,
          class: 'c-form-field',
          key: item.prop,
          labelWidth: !label ? 0 : undefined,
          required: isRequired,
          ref: (instance: FormItemInstance | null) =>
            setFormItemRef?.(item.prop, instance),
        },
        {
          ...(typeof label !== 'string' && label ? { label: () => label } : {}),
          default: () => control.value,
        }
      )
    })
  )

  return { renderFormItem, formItems, getBaseProps }
}
