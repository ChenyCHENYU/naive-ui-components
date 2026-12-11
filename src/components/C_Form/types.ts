import type { OptionsState } from '../../core/options'
import type { OptionSource, OptionValue } from '../../core/optionSource'
export type { OptionsState } from '../../core/options'
/*
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2025-06-01
 * @Description: 表单相关类型 - 统一管理所有表单相关的类型定义
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2025 by CHENY, All Rights Reserved.
 */

import type {
  VNode,
  DefineComponent,
  CSSProperties,
  ComputedRef,
  DeepReadonly,
} from 'vue'
import type {
  FormInstance as ElementFormInstance,
  FormItemRule,
  UploadFile,
} from 'element-plus'
import type { FormValidationRule } from './utils/formValidation'

export type MaybePromise<T> = T | Promise<T>

export type FormRecord = Record<string, unknown>

type AtomicFormValue =
  | string
  | number
  | boolean
  | bigint
  | symbol
  | null
  | undefined
  | Date
  | RegExp
  | File
  | Blob

/**
 * 最多展开五次子模型，保留六层字段路径及递归业务模型支持。
 * 每层引用独立别名，避免 TypeScript 5.8 方差检查递归路径自身时栈溢出。
 */
type FieldPathChild<T> =
  NonNullable<T> extends AtomicFormValue
    ? never
    : NonNullable<T> extends readonly (infer Item)[]
      ? NonNullable<Item> extends AtomicFormValue
        ? never
        : NonNullable<Item> extends object
          ? NonNullable<Item>
          : never
      : NonNullable<T> extends object
        ? NonNullable<T>
        : never

type FieldPathStep<
  T extends object,
  Children extends { [K in keyof T]: string },
> = {
  [K in Extract<keyof T, string>]: NonNullable<T[K]> extends AtomicFormValue
    ? K
    : NonNullable<T[K]> extends readonly (infer Item)[]
      ? NonNullable<Item> extends AtomicFormValue
        ? K | `${K}.${number}`
        : NonNullable<Item> extends object
          ? K | `${K}.${number}` | `${K}.${number}.${Children[K]}`
          : K
      : NonNullable<T[K]> extends object
        ? K | `${K}.${Children[K]}`
        : K
}[Extract<keyof T, string>]

type NestedFieldPath0<T extends object> = Extract<keyof T, string>

type NestedFieldPath1<T extends object> = FieldPathStep<
  T,
  { [K in keyof T]: NestedFieldPath0<FieldPathChild<T[K]>> }
>

type NestedFieldPath2<T extends object> = FieldPathStep<
  T,
  { [K in keyof T]: NestedFieldPath1<FieldPathChild<T[K]>> }
>

type NestedFieldPath3<T extends object> = FieldPathStep<
  T,
  { [K in keyof T]: NestedFieldPath2<FieldPathChild<T[K]>> }
>

type NestedFieldPath4<T extends object> = FieldPathStep<
  T,
  { [K in keyof T]: NestedFieldPath3<FieldPathChild<T[K]>> }
>

type NestedFieldPath5<T extends object> = FieldPathStep<
  T,
  { [K in keyof T]: NestedFieldPath4<FieldPathChild<T[K]>> }
>

export type FieldPath<T extends object = FormRecord> = keyof T extends never
  ? string
  : string extends keyof T
    ? string
    : NestedFieldPath5<T>

type NestedFieldPathValue<
  T,
  P extends string,
> = T extends readonly (infer Item)[]
  ? P extends `${number}.${infer Rest}`
    ? NestedFieldPathValue<NonNullable<Item>, Rest>
    : P extends `${number}`
      ? Item
      : unknown
  : P extends keyof T
    ? T[P]
    : P extends `${infer K}.${infer Rest}`
      ? K extends keyof T
        ? NestedFieldPathValue<NonNullable<T[K]>, Rest>
        : unknown
      : unknown

export type FieldPathValue<
  T extends object,
  P extends string,
> = NestedFieldPathValue<T, P>

/**
 * 表单模式
 * @description create = 新建（空白表单），edit = 编辑（回填已有数据 + 脏检查）
 */
export type FormMode = 'create' | 'edit'

/**
 * 支持的布局类型
 * @description 定义表单支持的所有布局模式
 */
export type LayoutType =
  | 'default'
  | 'inline'
  | 'grid'
  | 'card'
  | 'tabs'
  | 'steps'
  | 'dynamic'
  | 'custom'

/**
 * 标签位置类型
 * @description 表单标签的显示位置
 */
export type LabelPlacement = 'left' | 'top'

/**
 * 支持的表单控件类型
 * @description 所有支持的表单输入控件类型
 */
export type ComponentType =
  | 'input'
  | 'textarea'
  | 'inputNumber'
  | 'select'
  | 'autocomplete'
  | 'checkbox'
  | 'radio'
  | 'switch'
  | 'slider'
  | 'rate'
  | 'datePicker'
  | 'daterange'
  | 'timePicker'
  | 'cascader'
  | 'treeSelect'
  | 'colorPicker'
  | 'upload'
  | 'editor'

/**
 * 选项项接口
 * @description 用于 select、checkbox、radio 等组件的选项配置
 */
export interface OptionItem {
  value: string | number | boolean
  label: string
  disabled?: boolean
  [key: string]: unknown
}

export interface AsyncOptionsContext {
  field: string
  reason: 'initialize' | 'dependency' | 'manual'
  signal: AbortSignal
}

export interface FormErrorContext {
  source: 'initialize' | 'async-options' | 'callback' | 'render' | 'submit'
  field?: string
}

/** 组件卸载时取消当前提交，业务请求可直接使用 signal。 */
export interface FormSubmitContext {
  signal: AbortSignal
}

/* =================== 布局配置类型 =================== */

/**
 * 标签页配置接口
 * @description 用于标签页布局的单个标签页配置
 */
export interface TabConfig {
  key: string
  title: string
  description?: string
  disabled?: boolean
  icon?: string
  closable?: boolean
}

/**
 * 步骤配置接口
 * @description 用于步骤布局的单个步骤配置
 */
export interface StepConfig {
  key: string
  title: string
  description?: string
  disabled?: boolean
  icon?: string
  required?: boolean
}

/**
 * 分组配置接口
 * @description 用于卡片布局和自定义布局的分组配置
 */
export interface GroupConfig {
  key: string
  title: string
  description?: string
  icon?: string
  color?: string
  collapsible?: boolean
  collapsed?: boolean
  defaultExpanded?: boolean
}

/**
 * 动态字段配置接口
 * @description 用于动态布局的字段配置
 */
export interface DynamicFieldConfig {
  id: string
  type: ComponentType | string
  prop: string
  label: string
  /** 初始显隐；创建后由控制器的切换方法管理运行态，allFields.show 为当前值。 */
  visible: boolean
  removable: boolean
  created: number
  placeholder?: string
  layout?: { span?: number }
  rules?: readonly FormValidationRule[]
}

/**
 * 表单项布局配置
 * @description 单个表单项的布局相关配置
 */
export interface ItemLayoutConfig {
  span?: number
  offset?: number
  width?: string | number
  group?: string
  tab?: string
  step?: string
  dynamic?: boolean
  customRender?: boolean
  enhanced?: boolean
  class?: string
  style?: CSSProperties | Record<string, unknown>
  hidden?: boolean
  suffix?: boolean
  /** Legacy nested grid attributes; top-level layout values take precedence. */
  grid?: { span?: number; offset?: number; suffix?: boolean }
}

/**
 * 网格布局配置
 * @description 网格布局的详细配置选项
 */
export interface GridLayoutConfig {
  cols?: number
  /** 可选的字段最小宽度（包含 label）；responsive=false 时不自动扩展。 */
  minItemWidth?: number
  gutter?: number
  yGutter?: number
  xGap?: number
  yGap?: number
  responsive?: boolean
  showConfigPanel?: boolean
  showStats?: boolean
}

/**
 * 内联布局配置
 * @description 内联布局的详细配置选项
 */
export interface InlineLayoutConfig {
  gap?: number
  rowGap?: number
  itemWidth?: number
  align?: 'start' | 'center' | 'end' | 'baseline' | 'stretch'
  wrap?: 'nowrap' | 'wrap' | 'wrap-reverse'
}

/**
 * 卡片布局配置
 * @description 卡片布局的详细配置选项
 */
export interface CardLayoutConfig {
  groups?: GroupConfig[]
  spacing?: number
  bordered?: boolean
  direction?: 'vertical' | 'horizontal'
  showLayoutConfig?: boolean
  showActionPanel?: boolean
  showProgress?: boolean
}

/**
 * 标签页布局配置
 * @description 标签页布局的详细配置选项
 */
export interface TabsLayoutConfig {
  tabs?: TabConfig[]
  type?: 'line' | 'card' | 'segment'
  size?: 'small' | 'medium' | 'large'
  placement?: 'top' | 'right' | 'bottom' | 'left'
  defaultTab?: string
  animated?: boolean
  closable?: boolean
  addable?: boolean
  showTabHeader?: boolean
  showActions?: boolean
  showCount?: boolean
  validateBeforeSwitch?: boolean
}

/**
 * 步骤布局配置
 * @description 步骤布局的详细配置选项
 */
export interface StepsLayoutConfig {
  steps?: StepConfig[]
  vertical?: boolean
  size?: 'small' | 'medium'
  defaultStep?: number
  showStepHeader?: boolean
  validateBeforeNext?: boolean
  prevButtonText?: string
  nextButtonText?: string
}

/**
 * 动态布局配置
 * @description 动态布局的详细配置选项
 */
export interface DynamicLayoutConfig {
  grid?: {
    cols?: number
    gutter?: number
  }
  controls?: {
    showControls?: boolean
    showItemControls?: boolean
    showStats?: boolean
  }
  dynamic?: {
    allowAdd?: boolean
    allowRemove?: boolean
    allowToggle?: boolean
    maxFields?: number
  }
}

/**
 * 自定义渲染布局配置
 * @description 自定义渲染布局的详细配置选项
 */
export interface CustomLayoutConfig {
  groups?: GroupConfig[]
  rendering?: {
    mode?: 'basic' | 'enhanced'
    animations?: boolean
    tooltips?: boolean
  }
  display?: {
    showIntro?: boolean
    showModeSwitch?: boolean
    showGroupActions?: boolean
    showStats?: boolean
  }
}

/**
 * 完整布局配置
 * @description 包含所有布局类型的配置选项
 */
export interface LayoutConfig {
  type?: LayoutType
  grid?: GridLayoutConfig
  inline?: InlineLayoutConfig
  card?: CardLayoutConfig
  tabs?: TabsLayoutConfig
  steps?: StepsLayoutConfig
  dynamic?: DynamicLayoutConfig
  custom?: CustomLayoutConfig
}

/* =================== 表单配置类型 =================== */

/**
 * 表单配置项接口
 * @description 单个表单项的完整配置
 */
interface FormOptionBase<T extends object, O extends object = OptionItem> {
  id?: string
  type: ComponentType | string
  label?: string
  placeholder?: string
  rules?: readonly FormValidationRule[]
  attrs?: Record<string, unknown>
  /** datePicker、daterange、timePicker 的模型值类型。默认保持时间戳。 */
  valueMode?: 'timestamp' | 'formatted'
  /** 外部受控选项状态；仅呈现，不触发或订阅外部数据源。 */
  optionsState?: OptionsState
  /** select/autocomplete 共用远程来源，可按当前模型派生依赖条件。 */
  source?:
    | OptionSource<object, OptionValue, object>
    | ((model: Readonly<T>) => OptionSource<object, OptionValue, object>)
  children?: O[]
  show?: boolean
  layout?: ItemLayoutConfig
  help?: string
  required?: boolean
  dependsOn?: FieldPath<T> | FieldPath<T>[]
  showWhen?: (formModel: FormModel<T>) => boolean
  /** 自定义/虚拟控件准备并返回真实焦点目标；由表单校验状态后执行 focus。 */
  focusTarget?: (context: {
    field: FieldPath<T>
    element: HTMLElement | null
    model: FormModel<T>
    signal: AbortSignal
  }) => MaybePromise<HTMLElement | null>

  /* ===== v0.8.0 新增 ===== */

  /** 字段级禁用（优先级高于全局 config.disabled） */
  disabled?: boolean | ((formModel: FormModel<T>) => boolean)
  /** 字段级只读（优先级高于全局 config.readonly） */
  readonly?: boolean | ((formModel: FormModel<T>) => boolean)

  /** 异步数据源：select / cascader / treeSelect / checkbox / radio 的远程选项加载 */
  asyncOptions?: (
    formModel: FormModel<T>,
    context?: AsyncOptionsContext
  ) => Promise<readonly O[]>

  /** 联动校验规则：根据表单数据动态返回校验规则 */
  rulesWhen?: (formModel: FormModel<T>) => readonly FormValidationRule[]

  /** 跨字段校验：需要引用多个字段值的验证函数，返回错误消息或 null */
  crossFieldValidator?: (formModel: FormModel<T>) => MaybePromise<string | null>
}

/** 树选择沿用原生节点；空模型与索引模型继续使用动态字段契约。 */
type FormOptionControl<T extends object> = keyof T extends never
  ? FormOptionBase<T, OptionItem | FormTreeOption>
  : string extends keyof T
    ? FormOptionBase<T, OptionItem | FormTreeOption>
    : | FormOptionBase<T>
      | (FormOptionBase<T, FormTreeOption> & { type: 'treeSelect' })

/** 树选项允许通过字段映射读取业务记录，并保留节点自身的数据。 */
export interface FormTreeOption {
  key?: string | number
  value?: string | number | boolean
  label?: string
  disabled?: boolean
  children?: FormTreeOption[]
  [field: string]: unknown
}

/** 字段名与初值、联动返回值关联；未声明业务模型时保持动态表单的宽松契约。 */
export type FormOption<T extends object = FormRecord> = FormOptionControl<T> &
  {
    [P in FieldPath<T>]: {
      prop: P
      value?: FieldPathValue<T, P>
      /** 联动赋值：其他字段变化时自动计算本字段的值。 */
      valueWhen?: (formModel: FormModel<T>) => FieldPathValue<T, P>
    }
  }[FieldPath<T>]

/* =================== 组件 Props 类型 =================== */

/**
 * 布局组件通用 Props
 * @description 所有布局组件的通用属性接口
 */
export interface LayoutProps {
  formItems: VNode[]
  layoutConfig?: LayoutConfig
  options?: FormOption[]
}

/* =================== 事件类型定义 =================== */

/**
 * 表单提交事件参数
 */
export interface SubmitEventPayload<T extends object = FormRecord> {
  model: FormModel<T>
  form: ElementFormInstance
}

/**
 * 文件上传相关事件参数
 */
export interface UploadEventPayload {
  file: UploadFile
  fileList: UploadFile[]
  event?: Event
}

/* =================== 组件实例类型 =================== */

/**
 * C_Form 组件实例暴露的方法
 * @description 表单组件实例对外暴露的所有方法
 */
export interface FormInstance<T extends object = FormRecord> {
  validate(): Promise<void>
  /** 展开字段所在区域并聚焦可用控件；隐藏、只读、禁用或切换被阻止时返回 false。 */
  revealField(field: string): Promise<boolean>
  validateField(field: FieldPath<T> | FieldPath<T>[]): Promise<void>
  validateStep(step: number | string): Promise<boolean>
  validateTab(tabKey: string): Promise<boolean>
  validateDynamicFields(): Promise<boolean>
  validateCustomGroup(groupKey: string): Promise<boolean>
  clearValidation(field?: FieldPath<T> | FieldPath<T>[]): void
  getModel(): FormModel<T>
  setFields(fields: Partial<FormModel<T>>): void
  resetFields(): void
  setFieldValue<P extends FieldPath<T>>(
    field: P,
    value: FieldPathValue<T, P>,
    shouldValidate?: boolean
  ): Promise<void>
  getFieldValue<P extends FieldPath<T>>(field: P): FieldPathValue<T, P>
  setFieldsValue(
    fields: Partial<FormModel<T>>,
    shouldValidate?: boolean
  ): Promise<void>
  formRef: ElementFormInstance | null
  formModel: FormModel<T>
  initialize(): void
  layoutType: LayoutType
  shouldShowDefaultActions: boolean

  /* ===== v0.8.0 脏检查 API ===== */
  /** 表单是否被修改过 */
  isDirty: boolean
  /** 获取被修改的字段列表 */
  getChangedFields(): FieldPath<T>[]
  /** 检查某字段是否被修改 */
  isFieldDirty(field: FieldPath<T>): boolean
  /** 将当前值设为初始快照（常用于编辑模式加载数据后） */
  markAsClean(): void
  /** 字段异步选项的 loading 状态 */
  asyncLoadingMap: Record<string, boolean>
  /** 字段异步选项加载错误 */
  asyncErrorMap: Record<string, unknown>
  /** 当前选项加载错误；不修改模型，不等同于业务校验错误。 */
  getOptionsError(field: FieldPath<T>): unknown
  /** 重新加载全部或指定字段的异步选项 */
  reloadOptions(field?: FieldPath<T>): Promise<void>
  /** 是否正在提交 */
  isSubmitting: boolean
  /** 验证并提交，成功返回 true */
  submit(): Promise<boolean>
}

/** C_Form 默认操作区插槽参数。 */
export interface FormActionSlotProps<T extends object = FormRecord> {
  form: ElementFormInstance | null
  model: FormModel<T>
  validate: FormInstance<T>['validate']
  validateField: FormInstance<T>['validateField']
  reset: FormInstance<T>['resetFields']
  setFields: FormInstance<T>['setFields']
  getModel: FormInstance<T>['getModel']
  clearValidation: FormInstance<T>['clearValidation']
  submit: FormInstance<T>['submit']
  reloadOptions: FormInstance<T>['reloadOptions']
  submitting: boolean
}

/** Tabs 布局操作区插槽参数。 */
export interface FormTabActionsSlotProps {
  currentTab: string
  totalTabs: number
  validateTab: () => Promise<boolean>
  switchToTab: (targetTab: string) => Promise<boolean>
}

/** Steps 布局操作区插槽参数。 */
export interface FormStepActionsSlotProps {
  currentStep: number
  totalSteps: number
  isFirstStep: boolean
  isLastStep: boolean
  nextStep: () => Promise<void>
  previousStep: () => void
  goToStep: (stepIndex: number) => Promise<void>
  /** Validate and submit the complete form, including fields in other steps. */
  submit: () => Promise<boolean>
  submitting: boolean
}

/** C_Form 对外公开的具名插槽。 */
export interface FormSlots<T extends object = FormRecord> {
  /** Field-specific named slots are intentionally open-ended. */
  [slotName: string]: ((props: any) => unknown) | undefined
  action?: (props: FormActionSlotProps<T>) => unknown
  /** 增加业务按钮，保留组件默认的提交、重置和加载管理。 */
  'action-extra'?: (props: FormActionSlotProps<T>) => unknown
  'tab-actions'?: (props: FormTabActionsSlotProps) => unknown
  'step-actions'?: (props: FormStepActionsSlotProps) => unknown
}

/* =================== 布局组件类型 =================== */

/**
 * 布局组件定义类型
 */
export type LayoutComponent = DefineComponent<LayoutProps>

/* =================== 工具类型 =================== */

/**
 * 表单数据模型类型（泛型）
 */
export type FormModel<T extends object = FormRecord> = T

/**
 * 表单验证规则映射
 */
export type FormRulesMap = Record<string, FormItemRule[]>

/**
 * 字段值变化回调
 */
export type FieldChangeCallback = (
  field: string,
  value: unknown,
  formModel: FormModel
) => void

/**
 * 渲染模式类型
 */
export type RenderMode = 'basic' | 'enhanced'

/**
 * 对齐方式类型
 */
export type AlignType = 'start' | 'center' | 'end'

/**
 * 步骤尺寸类型
 */
export type StepSize = 'small' | 'medium'

/**
 * 标签页位置类型
 */
export type TabsPlacement = 'top' | 'right' | 'bottom' | 'left'

/**
 * 动态表单配置接口
 */
export interface DynamicFormConfig {
  maxFields: number
  autoSave: boolean
  enableSort: boolean
  showControls: boolean
  showItemControls: boolean
}

/**
 * 动态表单状态接口
 */
export interface DynamicFormState {
  config: DynamicFormConfig
  baseFields: FormOption[]
  dynamicFields: DynamicFieldConfig[]
  hiddenFieldIds: Set<string>
  fieldCounter: number
  isInitialized: boolean
}

/**
 * 动态表单状态控制器
 * @description 为组合式函数提供稳定的公共返回类型，避免声明文件泄漏依赖库内部类型
 */
export interface DynamicFormController {
  state: DeepReadonly<DynamicFormState>
  allFields: ComputedRef<FormOption[]>
  visibleFields: ComputedRef<FormOption[]>
  dynamicFieldsCount: ComputedRef<number>
  hiddenFieldsCount: ComputedRef<number>
  canAddMoreFields: ComputedRef<boolean>
  allVisible: ComputedRef<boolean>
  FIELD_TYPE_OPTIONS: ReadonlyArray<{
    label: string
    value: ComponentType
  }>
  addField(config?: Partial<DynamicFieldConfig>): DynamicFieldConfig | null
  removeField(index?: number): DynamicFieldConfig | null
  clearDynamicFields(): number
  /** 按 prop 切换基础或动态字段；返回切换后的可见性，未知 prop 返回 false。 */
  toggleFieldVisibility(fieldId: string): boolean
  /** 统一切换基础与动态字段；返回切换后是否全部可见。 */
  toggleAllVisibility(): boolean
  updateConfig(config: Partial<DynamicFormConfig>): void
  exportConfig(): string
  initialize(
    baseFields: FormOption[],
    config?: Partial<DynamicFormConfig>
  ): void
}
